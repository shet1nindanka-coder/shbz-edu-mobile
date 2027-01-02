// Native: the picture of a framed board area, drawn by Skia off screen (docs/spec/95-sync-whiteboard.md A1.5) — the device
// half of the mock's `submitRegion`. On the real server Chromium draws it, so no screen ever makes a picture itself; the
// same pair as `encode-on-white`: Skia is in Expo Go and needs no view. `render-board-region.web.ts` does it on a canvas.
// Formulas inside a card are written as their LaTeX source: there is no KaTeX off screen, and the picture is only looked at.
import {
  FilterMode,
  ImageFormat,
  MipmapMode,
  PaintStyle,
  Skia,
  StrokeCap,
  StrokeJoin,
  type SkCanvas,
  type SkImage,
  type SkPaint,
  type SkParagraph,
} from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';

import { REGION_CARD_EDGE, REGION_GRID_LINE, REGION_SHEET, gridLines, textBlocks, textMetrics, type BoardRegionRequest } from './region-layout';

/** The site's stack of its print pages: whichever the system has. */
const FONT_FAMILIES = ['Helvetica Neue', 'Roboto', 'sans-serif'];

let sequence = 0;

function strokePaint(color: string, width: number, opacity = 1): SkPaint {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeCap(StrokeCap.Round);
  paint.setStrokeJoin(StrokeJoin.Round);
  paint.setStrokeWidth(width);
  paint.setColor(Skia.Color(color));
  // After the colour: setting a colour resets the alpha.
  paint.setAlphaf(opacity);
  return paint;
}

async function readImage(uri: string): Promise<SkImage | null> {
  try {
    return Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  } catch {
    return null;
  }
}

function paragraphOf(text: string, size: number, lineHeight: number, color: string, width: number): SkParagraph {
  const paragraph = Skia.ParagraphBuilder.Make({ textStyle: { color: Skia.Color(color), fontFamilies: FONT_FAMILIES, fontSize: size, heightMultiplier: lineHeight, halfLeading: true } })
    .addText(text)
    .build();
  paragraph.layout(width);
  return paragraph;
}

function drawText(canvas: SkCanvas, text: BoardRegionRequest['texts'][number]): void {
  const metrics = textMetrics(text);
  const blocks = textBlocks(text).map((block) => ({
    gap: block.gap,
    paragraph: paragraphOf(block.text, metrics.fontSize, metrics.lineHeight / metrics.fontSize, metrics.color, metrics.contentWidth),
  }));
  if (metrics.card) {
    const height = blocks.reduce((sum, { gap, paragraph }) => sum + gap + paragraph.getHeight(), metrics.padding * 2);
    const card = Skia.RRectXY(Skia.XYWHRect(text.x, text.y, metrics.width, height), metrics.radius, metrics.radius);
    const fill = Skia.Paint();
    fill.setAntiAlias(true);
    fill.setColor(Skia.Color(REGION_SHEET));
    canvas.drawRRect(card, fill);
    canvas.drawRRect(card, strokePaint(REGION_CARD_EDGE, 1));
  }
  let top = text.y + metrics.padding;
  for (const { gap, paragraph } of blocks) {
    paragraph.paint(canvas, text.x + metrics.padding, top + gap);
    top += gap + paragraph.getHeight();
  }
}

/** Draws the area into a PNG in the cache directory; null when the device cannot. */
export async function renderBoardRegion(request: BoardRegionRequest): Promise<{ uri: string; size: number } | null> {
  const images = await Promise.all(request.images.map(async (image) => ({ ...image, picture: await readImage(image.uri) })));
  const surface = Skia.Surface.Make(request.width, request.height);
  if (!surface) return null;
  const canvas = surface.getCanvas();
  canvas.clear(Skia.Color(REGION_SHEET));

  // The world of the board: the layers of the sheet, in its order.
  canvas.save();
  canvas.scale(request.scale, request.scale);
  canvas.translate(-request.box.minX, -request.box.minY);
  const grid = strokePaint(REGION_GRID_LINE, 1);
  const lines = gridLines(request);
  for (const x of lines.x) canvas.drawLine(x, request.box.minY, x, request.box.maxY, grid);
  for (const y of lines.y) canvas.drawLine(request.box.minX, y, request.box.maxX, y, grid);
  for (const { picture, x, y, w, h } of images) {
    if (!picture) continue;
    canvas.drawImageRectOptions(picture, Skia.XYWHRect(0, 0, picture.width(), picture.height()), Skia.XYWHRect(x, y, w, h), FilterMode.Linear, MipmapMode.Linear, null);
  }
  for (const text of request.texts) drawText(canvas, text);
  for (const stroke of request.strokes) {
    const path = Skia.Path.MakeFromSVGString(stroke.d);
    if (path) canvas.drawPath(path, strokePaint(stroke.color, stroke.width, stroke.opacity));
  }
  canvas.restore();
  surface.flush();

  const bytes = surface.makeImageSnapshot().encodeToBytes(ImageFormat.PNG, 100);
  if (bytes.length === 0) return null;
  sequence += 1;
  const file = new File(Paths.cache, `board-region-${Date.now()}-${sequence}.png`);
  await file.write(bytes);
  return { uri: file.uri, size: bytes.length };
}
