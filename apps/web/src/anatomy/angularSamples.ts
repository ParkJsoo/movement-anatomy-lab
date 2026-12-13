import { Vector3 } from 'three';

export function center(points: Float32Array) {
  const c = new Vector3();
  for (let i = 0; i < points.length; i += 3) {
    c.x += points[i];
    c.y += points[i + 1];
    c.z += points[i + 2];
  }
  return c.multiplyScalar(3 / points.length);
}

// Cubic Hermite through four adjacent angular samples, with nonuniform
// secant weights and one-sided endpoint derivatives. No temporal blending.
// The first values.length angles are increasing and bound the requested degree.
export function interpolate(values: Float32Array[], angles: number[], degree: number, out: Float32Array) {
  let hi = 1;
  while (hi < values.length - 1 && angles[hi] < degree) hi++;
  const a = values[hi - 2], b = values[hi - 1], c = values[hi], d = values[hi + 1];
  const span = angles[hi] - angles[hi - 1], u = (degree - angles[hi - 1]) / span;
  const prev = a ? angles[hi - 1] - angles[hi - 2] : span;
  const next = d ? angles[hi + 1] - angles[hi] : span;
  const left = a ? span / (prev + span) : 0;
  const right = d ? span / (next + span) : 0;
  for (let i = 0; i < out.length; i++) {
    const slope = (c[i] - b[i]) / span;
    const l = a ? left * ((b[i] - a[i]) / prev - slope) : 0;
    const r = d ? right * ((d[i] - c[i]) / next - slope) : 0;
    out[i] = b[i] * (1 - u) + c[i] * u + span * u * (1 - u) * ((1 - u) * l - u * r);
  }
}
