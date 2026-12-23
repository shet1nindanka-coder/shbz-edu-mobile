// Ported 1:1 from the site (lib/lesson-call-view.ts). Re-port instead of hand-editing; anything the app changes on purpose is marked
// [MOBILE]:
// - `clampView`, `zoomView`, `rotatedBox` and `clampFloating` start with the "worklet" directive: gestures call them on
//   the UI thread (in Node it is a plain string);
// - `callPlatform` and `callLinkAction` are not ported: they serve browsers and links of a web page.
// The app's tile has `video` where the site has `track`: call `pickMainTile` with `{ ...tile, track: tile.video }`.
/*
 * Видеозвонок в браузере — чистые правила показа (тесты: tests/lesson-call-view.test.ts):
 * кто крупно, какое качество просить у видеосервера, приближение и поворот видео, причины сбоев.
 */

export type CallLink = "good" | "poor" | "lost" | "unknown";

export type TileInfo = {
  key: string;
  userId: string;
  self: boolean;
  screen: boolean;
  role: "leader" | "student";
  /** Идёт ли видео; без камеры крупно показываем в последнюю очередь. */
  track?: unknown;
};

export function tileKey(userId: string, screen: boolean) {
  return `${userId}:${screen ? "screen" : "camera"}`;
}

/**
 * Кто крупно: закреплённый → показ экрана → говорящий → тот, кто был крупно → ведущий →
 * собеседник с камерой → любой → я сам. Говорящий закреплённого не вытесняет; себя крупно — только в одиночестве.
 */
export function pickMainTile<T extends TileInfo>(
  tiles: readonly T[],
  state: { pinnedKey: string | null; speakerId: string | null; previousKey: string | null }
): T | null {
  const others = tiles.filter((tile) => !tile.self);
  const pinned = tiles.find((tile) => tile.key === state.pinnedKey);

  return (
    pinned ??
    others.find((tile) => tile.screen) ??
    others.find((tile) => tile.userId === state.speakerId) ??
    others.find((tile) => tile.key === state.previousKey) ??
    others.find((tile) => tile.role === "leader") ??
    others.find((tile) => tile.track) ??
    others[0] ??
    tiles[0] ??
    null
  );
}

/** Говорящий меняется не чаще, чем раз в столько: реплика «угу» не дёргает картинку. */
export const SPEAKER_HOLD_MS = 1_800;

export function nextSpeaker(
  current: { id: string | null; since: number },
  loudest: string | null,
  now: number
): { id: string | null; since: number } {
  // Замолчал — оставляем последнего говорившего.
  if (!loudest || loudest === current.id || (current.id && now - current.since < SPEAKER_HOLD_MS)) {
    return current;
  }

  return { id: loudest, since: now };
}

export type CallQuality = "off" | "low" | "high";

/**
 * Какой размер видео просить для плитки. Размеров два: 360p для маленьких плиток и полный (до
 * 1080p) для крупного видео — на нём читают тетрадь. Третьего, среднего, нет намеренно: он съедал
 * канал отправителя, и до полного размера дело не доходило (замеры 22.12.2026). Полный размер
 * участник отправляет, только пока его кто-то просит (dynacast).
 */
export function tileQuality(input: {
  visible: boolean;
  main: boolean;
  pinned: boolean;
  screen: boolean;
  zoomed: boolean;
  remoteCount: number;
  /** Ширина плитки в пикселях экрана (CSS × devicePixelRatio). */
  widthPx: number;
}): CallQuality {
  if (!input.visible) {
    return "off";
  }

  if (input.main) {
    return input.pinned || input.screen || input.zoomed || input.remoteCount === 1 || input.widthPx > 480 ? "high" : "low";
  }

  // В сетке двое крупных собеседников — ещё не нагрузка, двенадцать полных размеров — уже да.
  return input.widthPx > 640 && input.remoteCount <= 2 ? "high" : "low";
}

/**
 * Полный размер своей камеры под свой интернет: 1080p → 720p → 540p. WebRTC включает крупный слой,
 * только когда канала хватает на его минимум; не хватает — собеседник видел бы одни 360p, где тетрадь
 * не прочитать. Уменьшенный слой проходит в узкий канал.
 */
export const CAMERA_STEPS = [
  { side: 1080, maxBitrate: 2_500_000, needsKbps: 1_500, lowBitrate: 200_000, lowFps: 15 },
  { side: 720, maxBitrate: 1_300_000, needsKbps: 1_100, lowBitrate: 200_000, lowFps: 15 },
  // Канал совсем узкий: ужимаем и маленькую копию, чтобы крупной хватило.
  { side: 540, maxBitrate: 700_000, needsKbps: 0, lowBitrate: 100_000, lowFps: 10 }
] as const;

/** Во сколько раз уменьшать кадр камеры на этой ступени: камера бывает и 720p, увеличивать её нельзя. */
export function cameraScale(step: number, captureSide: number) {
  return Math.max(1, captureSide / CAMERA_STEPS[step].side);
}

export type CameraStepState = { step: number; badChecks: number; goodChecks: number; holdChecks: number };
/**
 * Начинаем с 720p: стартовой оценки канала (1 Мбит/с) на него хватает сразу, а на 1080p — как повезёт,
 * и первые секунды шло бы одно 360p. Канал подтвердился — первая же проверка поднимает до 1080p.
 */
export const CAMERA_STEP_START: CameraStepState = { step: 1, badChecks: 0, goodChecks: 0, holdChecks: 1 };

/**
 * Раз в несколько секунд: крупный слой просят, а он не идёт (или еле ползёт) две проверки подряд —
 * шаг вниз. Канал с запасом держится `holdChecks` проверок — шаг вверх; если наверху снова не
 * пошло, в следующий раз ждём вдвое дольше, чтобы картинка не прыгала туда-сюда.
 */
export function nextCameraStep(
  state: CameraStepState,
  /** availableKbps: null — браузер не сообщает оценку канала (Firefox): поднимаемся на пробу. */
  check: { wanted: boolean; fps: number; availableKbps: number | null }
): CameraStepState {
  if (!check.wanted) {
    return { ...state, badChecks: 0, goodChecks: 0 };
  }

  if (check.fps < 6) {
    if (state.badChecks < 1 || state.step === CAMERA_STEPS.length - 1) {
      return { ...state, badChecks: state.badChecks + 1, goodChecks: 0 };
    }

    // Сразу на ступень, которая проходит в этот канал, а не по одной.
    const { availableKbps } = check;
    const step =
      availableKbps === null
        ? state.step + 1
        : CAMERA_STEPS.findIndex((item, index) => index > state.step && item.needsKbps <= availableKbps);

    return { step, badChecks: 0, goodChecks: 0, holdChecks: Math.min(60, state.holdChecks * 2) };
  }

  if (state.step === 0 || (check.availableKbps !== null && check.availableKbps < CAMERA_STEPS[state.step - 1].needsKbps)) {
    return { ...state, badChecks: 0, goodChecks: 0 };
  }

  return state.goodChecks + 1 >= state.holdChecks
    ? { ...state, step: state.step - 1, badChecks: 0, goodChecks: 0 }
    : { ...state, badChecks: 0, goodChecks: state.goodChecks + 1 };
}

/**
 * Сколько колонок в сетке: плитки как можно крупнее. Мерим по меньшей стороне, а не под 16:9 — с
 * телефонов приходит вертикальное видео. При равенстве — вариант без пустых мест.
 */
export function gridColumns(count: number, width: number, height: number): number {
  let best = 1;
  let bestSide = 0;
  let bestEmpty = 0;

  for (let columns = 1; columns <= Math.max(1, count); columns += 1) {
    const rows = Math.ceil(Math.max(1, count) / columns);
    const side = Math.min(width / columns, height / rows);
    const empty = columns * rows - count;

    if (side > bestSide + 0.5 || (side > bestSide - 0.5 && empty < bestEmpty)) {
      best = columns;
      bestSide = side;
      bestEmpty = empty;
    }
  }

  return best;
}

export type VideoView = { scale: number; x: number; y: number };

export const VIEW_RESET: VideoView = { scale: 1, x: 0, y: 0 };
export const VIEW_MAX_SCALE = 6;

type Size = { width: number; height: number };

/** Сдвиг не уводит видео за край: дальше половины «лишнего» размера не сдвинуть. */
export function clampView(view: VideoView, box: Size): VideoView {
  "worklet"; // [MOBILE]
  const scale = Math.min(VIEW_MAX_SCALE, Math.max(1, view.scale));
  const maxX = (box.width * (scale - 1)) / 2;
  const maxY = (box.height * (scale - 1)) / 2;
  // «+ 0» убирает −0.
  return {
    scale,
    x: Math.min(maxX, Math.max(-maxX, view.x)) + 0,
    y: Math.min(maxY, Math.max(-maxY, view.y)) + 0
  };
}

/** Приблизить в factor раз так, чтобы точка (от центра окна) осталась на месте. */
export function zoomView(view: VideoView, factor: number, point: { x: number; y: number }, box: Size): VideoView {
  "worklet"; // [MOBILE]
  const scale = Math.min(VIEW_MAX_SCALE, Math.max(1, view.scale * factor));
  const ratio = scale / view.scale;

  return clampView({ scale, x: point.x - (point.x - view.x) * ratio, y: point.y - (point.y - view.y) * ratio }, box);
}

/** Размер элемента видео до поворота: повёрнутое на бок вписывается в окно целиком. */
export function rotatedBox(box: Size, rotation: number): Size {
  "worklet"; // [MOBILE]
  return rotation % 180 === 0 ? box : { width: box.height, height: box.width };
}

/**
 * Чья связь виновата, что крупное видео пришло мелким: у меня, у собеседника или всё в порядке.
 * `received` и `sent` — короткая сторона видео: полученного и снятого камерой.
 */
export function weakLink(input: {
  wanted: CallQuality;
  received: number;
  sent: number;
  own: CallLink;
  remote: CallLink;
}): "own" | "remote" | null {
  if (input.own === "poor" || input.own === "lost") {
    return "own";
  }

  if (input.remote === "poor" || input.remote === "lost") {
    return "remote";
  }

  const expected = Math.min(input.sent, input.wanted === "high" ? 1080 : 0);

  // 360 вместо 1080 — заметно; 720 вместо 1080 для тетради ещё хватает.
  return input.received > 0 && expected >= 700 && input.received < expected * 0.6 ? "remote" : null;
}

export type MediaErrorKind = "denied" | "busy" | "missing" | "unsupported" | "other";

export function mediaErrorKind(error: unknown): MediaErrorKind {
  const name = typeof error === "object" && error !== null ? String((error as { name?: unknown }).name ?? "") : "";

  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return "denied";
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "busy";
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return "missing";
    case "TypeError":
    case "DeviceUnsupportedError":
      return "unsupported";
    default:
      return "other";
  }
}

/** Паузы между попытками вернуться в звонок после обрыва — всего около двух минут. */
const REJOIN_DELAYS_MS = [500, 1_500, 3_000, 5_000, 8_000, 12_000, 15_000, 20_000, 25_000, 30_000];

export function rejoinDelay(attempt: number): number | null {
  return REJOIN_DELAYS_MS[attempt] ?? null;
}

export type FloatingBox = { x: number; y: number; width: number };

export const FLOATING_MIN_WIDTH = 200;
const FLOATING_MARGIN = 8;

/** Плавающее окно не шире половины экрана (на телефоне — почти весь) и целиком на экране. */
export function clampFloating(box: FloatingBox, height: number, screen: Size): FloatingBox {
  "worklet"; // [MOBILE]
  const limit = screen.width < 640 ? screen.width - FLOATING_MARGIN * 2 : screen.width / 2;
  const width = Math.round(Math.min(Math.max(box.width, FLOATING_MIN_WIDTH), Math.max(FLOATING_MIN_WIDTH, limit)));
  const maxX = Math.max(FLOATING_MARGIN, screen.width - width - FLOATING_MARGIN);
  const maxY = Math.max(FLOATING_MARGIN, screen.height - height - FLOATING_MARGIN);

  return {
    width,
    x: Math.round(Math.min(maxX, Math.max(FLOATING_MARGIN, box.x))),
    y: Math.round(Math.min(maxY, Math.max(FLOATING_MARGIN, box.y)))
  };
}
