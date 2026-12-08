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

half4 main(float2 xy) {
  float2 halfSize = size * 0.5;
  float r = min(radius, min(halfSize.x, halfSize.y));
  float2 normal;
  float depth = -boxDistance(xy - halfSize, halfSize, r, normal);
  float cover = clamp(depth + 0.5, 0.0, 1.0);
  if (cover <= 0.0) return half4(0.0);

  float facing = abs(normal.x + normal.y);
  float lit = pow(min(1.0, facing), 1.5);

  // The rim: a line of light brightest at the very edge.
  float along = max(0.0, depth) / (RIM_WIDTH * sqrt(max(1.0, facing)));
  float light = along < 1.0 ? shine * lit * (1.0 - pow(along, 1.5)) * cover : 0.0;

  // The edge line under the light.
  float lined = clamp(min(EDGE_WIDTH, depth + 0.5) - max(0.0, depth - 0.5), 0.0, 1.0);
  float line = edge.a * lined * (1.0 - light);

  // A soft glow inside the lit sides, fading across the bevel.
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
