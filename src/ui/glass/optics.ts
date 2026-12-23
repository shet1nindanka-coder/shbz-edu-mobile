// The optics of the liquid glass, ported from Glisse (https://github.com/0kzh/glisse, MIT © Kelvin Zhang):
// how its rim catches the light, how it grows under a finger and springs back. Pure numbers — no React,
// no RN — so the same rules drive the Skia shader, the web fallback and the tests.
//
// Where the system draws Liquid Glass itself (iOS 26, `expo-glass-effect`) none of this is used.

/** How far in from the edge the rim's light reaches, in pt (iOS 26.1 measured at 3x by Glisse). */
export const RIM_WIDTH = 1.22;
/** The fine edge line under the light, in pt. */
export const EDGE_WIDTH = 0.5;

/**
 * How bright the rim is: iOS lifts glass over 50 % grey 0.65 of the way to white on a light page and 0.3 on
 * a dark one; part of that is the backdrop showing through, so white alone is 0.3 / 0.13.
 */
export function rimShine(dark: boolean): number {
  return dark ? 0.13 : 0.3;
}

/**
 * How much a side of the glass faces the light: a key light from the upper left and its echo from the
 * lower right. `nx`, `ny` is the edge's outward normal (y grows downwards): 1 along the lit sides, √2 on
 * the corners they meet at, 0 on the two corners between them.
 */
export function rimFacing(nx: number, ny: number): number {
  return Math.abs(nx + ny);
}

/**
 * The rim's white at `depth` pt in from the edge, for a side facing the light by `facing`
 * (Glisse `rimMap`): brightest at the very edge, gone 1.22 pt in, a little wider on the lit corners.
 */
export function rimLight(facing: number, depth: number, shine: number): number {
  if (depth < 0) return 0;
  const along = depth / (RIM_WIDTH * Math.sqrt(Math.max(1, facing)));
  if (along >= 1) return 0;
  return shine * Math.min(1, facing) ** 1.5 * (1 - along ** 1.5);
}

/**
 * The bevel through which glass bends what is behind it: three tenths of the shorter side, 36 pt at most.
 */
export function bevelWidth(width: number, height: number): number {
  return Math.min(36, 0.3 * Math.max(0, Math.min(width, height)));
}

/**
 * How far a point a share `x` (0 at the rim, 1 at the bevel's inner edge) into the bevel shows what lies
 * further in, as a share of the bevel's width: `bend · (1 − √((2 − x)·x))` — most at the rim, none inside.
 */
export function bevelBend(x: number, bend = 2): number {
  const t = Math.min(1, Math.max(0, x));
  return bend * (1 - Math.sqrt((2 - t) * t));
}

/** A finger makes glass grow until its longer side is this many pt longer (iOS 26's glass button). */
export const TOUCH_GROW = 15;

/** Scale of pressed glass of the given size. Small controls grow more, as a share, than a wide dock. */
export function pressScale(width: number, height: number, grow = TOUCH_GROW): number {
  const longer = Math.max(width, height, 1);
  return 1 + grow / longer;
}

/**
 * A drag pulls pressed glass along its way and squeezes it across (Glisse `press.ts`): the stretch is
 * rubber-banded so a long drag never tears the drop. Returns the [x, y] scale factors on top of the grow.
 */
export function dragStretch(dx: number, dy: number, height: number): [number, number] {
  const length = Math.hypot(dx, dy);
  if (length === 0 || height <= 0) return [1, 1];
  const rubber = 1 - 1 / (1 + length / 60);
  const nx = dx / length;
  const ny = dy / length;
  const stretch = 1 + (6 / height) * rubber * Math.abs(Math.abs(nx) - Math.abs(ny));
  return Math.abs(nx) >= Math.abs(ny) ? [stretch, 1 / stretch] : [1 / stretch, stretch];
}

/** Springs of the touch feel: a firm press, a soft release that overshoots — the glass «flexes». */
export const PRESS_SPRING = { stiffness: 515, damping: 27.3, mass: 1 } as const;
export const RELEASE_SPRING = { stiffness: 250, damping: 11.8, mass: 1 } as const;

/**
 * The light under a finger on interactive glass: a radial glow 180 pt wide, 0.2 white at the finger,
 * 0.07 at 55 % of the way out, gone at the edge.
 */
export const PRESS_GLOW_RADIUS = 180;
export function pressGlow(distance: number, radius = PRESS_GLOW_RADIUS): number {
  if (radius <= 0) return 0;
  const t = distance / radius;
  if (t >= 1) return 0;
  if (t <= 0.55) return 0.2 + (0.07 - 0.2) * (t / 0.55);
  return 0.07 * (1 - (t - 0.55) / 0.45);
}

/** SkSL shared by the glass's shaders: the rounded box and the light on its rim. Every length is in pt. */
const GLASS_SKSL_LIB = `
const float RIM_WIDTH = ${RIM_WIDTH.toFixed(2)};
const float EDGE_WIDTH = ${EDGE_WIDTH.toFixed(2)};

// Signed distance to the rounded box (negative inside) and the nearest edge's outward normal.
float boxDistance(float2 p, float2 halfSize, float r, out float2 normal) {
  float2 q = abs(p) - halfSize + r;
  float2 s = float2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
  if (q.x > 0.0 && q.y > 0.0) {
    normal = normalize(q) * s;
  } else if (q.x > q.y) {
    normal = float2(s.x, 0.0);
  } else {
    normal = float2(0.0, s.y);
  }
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// The rim: a line of light brightest at the very edge of the sides that face the key light.
float rimLight(float depth, float2 normal, float shine) {
  float facing = abs(normal.x + normal.y);
  float along = max(0.0, depth) / (RIM_WIDTH * sqrt(max(1.0, facing)));
  return along < 1.0 ? shine * pow(min(1.0, facing), 1.5) * (1.0 - pow(along, 1.5)) : 0.0;
}

// The fine edge line under the light.
float edgeLine(float depth) {
  return clamp(min(EDGE_WIDTH, depth + 0.5) - max(0.0, depth - 0.5), 0.0, 1.0);
}
`;

/**
 * The Skia shader that paints the glass's own light over its frost: the lit rim, the edge line, a soft
 * glow inside the lit sides, a faint split of colour where the bevel would bend the light, and the glow
 * under a finger. Output is premultiplied. Every length is in pt.
 */
export const GLASS_LIGHT_SKSL = `
uniform float2 size;
uniform float radius;
uniform float shine;
uniform float4 edge;
uniform float bevel;
uniform float dispersion;
uniform float2 press;
uniform float pressAmount;
uniform float pressRadius;
${GLASS_SKSL_LIB}
half4 main(float2 xy) {
  float2 halfSize = size * 0.5;
  float r = min(radius, min(halfSize.x, halfSize.y));
  float2 normal;
  float depth = -boxDistance(xy - halfSize, halfSize, r, normal);
  float cover = clamp(depth + 0.5, 0.0, 1.0);
  if (cover <= 0.0) return half4(0.0);

  float light = rimLight(depth, normal, shine) * cover;
  float line = edge.a * edgeLine(depth) * (1.0 - light);

  // A soft glow inside the lit sides, fading across the bevel.
  float lit = pow(min(1.0, abs(normal.x + normal.y)), 1.5);
  float x = bevel > 0.0 ? clamp(depth / bevel, 0.0, 1.0) : 1.0;
  float glow = shine * 0.28 * lit * (1.0 - x) * (1.0 - x) * cover;

  // Where the bevel bends the light the colours part a little: warm at the rim, cool further in.
  float bend = 1.0 - sqrt((2.0 - x) * x);
  float split = dispersion * 0.05 * bend * cover;
  float3 tintColour = float3(split * (1.0 - x), 0.0, split * x);

  // The light under a finger.
  float d = length(xy - press) / max(pressRadius, 1.0);
  float under = d >= 1.0 ? 0.0 : (d <= 0.55 ? mix(0.2, 0.07, d / 0.55) : 0.07 * (1.0 - (d - 0.55) / 0.45));
  float finger = under * pressAmount * cover;

  float white = light + glow + finger;
  float3 rgb = float3(white) + edge.rgb * line + tintColour;
  float alpha = min(1.0, white + line + split * 0.5);
  return half4(half3(rgb), half(alpha));
}
`;

// --- The lens: glass carried over icons and labels -------------------------------------------------------

/** Room around the content the lens may grow into, in pt (it is wider than the row while it is carried). */
export const LENS_MARGIN = 24;
/** How much the lens magnifies what lies under its middle. */
export const LENS_MAGNIFY = 0.11;
/** How far the bevel shows what lies further in, as a share of its width, at the very rim. */
export const LENS_BEND = 0.72;
/** Blur of what lies under the lens, in pt: in the middle, added at the rim, added at full speed. */
export const LENS_BLUR = { middle: 0.2, rim: 3, speed: 2.4 } as const;
/** The lens's bevel, as a share of its shorter side: narrow, so that a label near the rim can still be read. */
export const LENS_BEVEL = 0.24;
/**
 * The blurred copies of the snapshot the shader mixes (blur sigma in pt, after the sharp one at 0). Made once per
 * snapshot, so a frame costs a few texture reads instead of a blur kernel.
 */
export const LENS_BLUR_LEVELS = [1.4, 4.2] as const;

/**
 * Blur radius under the lens, in pt: next to nothing in the middle of a lens at rest, growing towards the
 * rim and with the speed of the slide. `x` is the way in from the rim across the bevel (0 – 1).
 */
export function lensBlur(x: number, speed: number, amount: number): number {
  const out = 1 - Math.min(1, Math.max(0, x));
  const fast = Math.min(1, Math.max(0, speed));
  return amount * (LENS_BLUR.middle + LENS_BLUR.rim * out * out + LENS_BLUR.speed * fast);
}

/**
 * The lens of the dock and of the segmented control while it is carried: the shader redraws the icons and
 * labels from their snapshot (`content`, one ink — only its coverage is used), so that the glass over
 * them really bends, magnifies and blurs them, on every platform alike. Outside the lens they stay as they
 * are, in the `idle` ink; under it they take the `ink` of the selected item. At `amount` 0 the picture equals
 * the plain row, so the views and the shader swap without a jump.
 */
export const GLASS_LENS_SKSL = `
uniform shader content;
uniform shader soft1;
uniform shader soft2;
uniform float2 center;
uniform float2 halfSize;
uniform float radius;
uniform float amount;
uniform float speed;
uniform float shine;
uniform float4 edge;
uniform float4 fill;
uniform float4 ink;
uniform float4 idle;
${GLASS_SKSL_LIB}
const float BLUR_1 = ${LENS_BLUR_LEVELS[0].toFixed(2)};
const float BLUR_2 = ${LENS_BLUR_LEVELS[1].toFixed(2)};

// Coverage of the content at a point, blurred by r pt: between the two nearest copies.
float soft(float2 p, float r) {
  if (r <= BLUR_1) return mix(content.eval(p).a, soft1.eval(p).a, r / BLUR_1);
  return mix(soft1.eval(p).a, soft2.eval(p).a, clamp((r - BLUR_1) / (BLUR_2 - BLUR_1), 0.0, 1.0));
}

half4 over(half4 top, half4 below) {
  return top + below * (1.0 - top.a);
}

half4 main(float2 xy) {
  float2 normal;
  float2 v = xy - center;
  float r = min(radius, min(halfSize.x, halfSize.y));
  float depth = -boxDistance(v, halfSize, r, normal);
  float cover = clamp(depth + 0.5, 0.0, 1.0);

  float plainA = cover < 1.0 ? content.eval(xy).a : 0.0;
  half4 plain = half4(half3(idle.rgb), 1.0) * half(plainA * idle.a);
  if (cover <= 0.0) return plain;

  float bevel = min(36.0, ${LENS_BEVEL.toFixed(2)} * 2.0 * min(halfSize.x, halfSize.y));
  float x = clamp(depth / bevel, 0.0, 1.0);
  // Glisse's bevel is a quarter circle, infinitely steep at the rim; on a lens this small it tears labels into
  // streaks, so the way out is a parabola.
  float curve = (1.0 - x) * (1.0 - x);
  float bend = amount * bevel * ${LENS_BEND.toFixed(2)} * curve;
  float2 p = center + v / (1.0 + ${LENS_MAGNIFY.toFixed(2)} * amount);
  float blur = amount * (${LENS_BLUR.middle.toFixed(2)} + ${LENS_BLUR.rim.toFixed(2)} * curve + ${LENS_BLUR.speed.toFixed(2)} * speed);

  // Red bends least, blue most: the split of colour at the rim of real glass.
  float a = soft(p - normal * bend, blur);
  float ar = a;
  float ab = a;
  if (bend > 0.4) {
    ar = soft(p - normal * bend * 0.93, blur);
    ab = soft(p - normal * bend * 1.07, blur);
  }
  float mid = (ar + a + ab) / 3.0;
  float3 paper = fill.rgb;
  float3 split = paper * (float3(mid) - float3(ar, a, ab));
  half4 bent = half4(half3(clamp(ink.rgb * float3(ar, a, ab) + split, 0.0, 1.0)), half(mid)) * half(ink.a);

  float light = rimLight(depth, normal, shine * 2.0) * amount;
  float lit = pow(min(1.0, abs(normal.x + normal.y)), 1.5);
  float glow = shine * 0.5 * (0.35 + lit) * (1.0 - x) * (1.0 - x) * amount;
  float line = edge.a * 1.6 * edgeLine(depth) * amount;
  // The far side of a drop of glass is a little darker than its middle: it gives the lens its volume.
  float shade = 0.05 * curve * amount;

  half4 glass = half4(half3(fill.rgb), 1.0) * half(fill.a * amount);
  glass = over(half4(0.0, 0.0, 0.0, half(shade)), glass);
  glass = over(bent, glass);
  glass = over(half4(half3(edge.rgb), 1.0) * half(line), glass);
  float white = min(1.0, light + glow);
  glass = over(half4(half(white)), glass);
  return glass * half(cover) + plain * half(1.0 - cover);
}
`;
