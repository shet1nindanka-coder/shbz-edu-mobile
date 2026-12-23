import { processColor } from 'react-native';

/** A colour as a shader's `float4`: `processColor` gives 0xAARRGGBB on every native platform, a shader wants 0 – 1. */
export function toVec4(color: string): [number, number, number, number] {
  const value = processColor(color);
  if (typeof value !== 'number') return [0, 0, 0, 0];
  const n = value >>> 0;
  return [((n >> 16) & 0xff) / 255, ((n >> 8) & 0xff) / 255, (n & 0xff) / 255, ((n >>> 24) & 0xff) / 255];
}
