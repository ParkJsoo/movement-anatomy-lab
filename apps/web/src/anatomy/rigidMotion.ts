import { Matrix4, Quaternion } from 'three';
import type { Bounds } from './motion';

export const rigidLayout = 'mesh.json order; bones: base XYZ, then frame XYZW quaternion and XYZ translation; others: frame, vertex, XYZ; Float32 little-endian';

export type BonePose = (frame: number, matrix: Matrix4) => void;

// The first frame is the mesh's local coordinate system. Conjugating a
// rotation by the Z-up to Y-up basis change rotates its quaternion vector
// part in exactly the same way as a position: (x, y, z) -> (x, z, -y).
export function readBone(data: DataView, offset: number, components: number, frames: number, limit: number) {
  const base = new Float32Array(components);
  for (let i = 0; i < components; i += 3) {
    base[i] = data.getFloat32(offset, true);
    base[i+1] = data.getFloat32(offset+8, true);
    base[i+2] = -data.getFloat32(offset+4, true);
    offset += 12;
  }
  const q = new Quaternion();
  const pose: BonePose = (frame, matrix) => {
    if (!Number.isInteger(frame) || frame < 0 || frame >= frames) throw Error('없는 뼈 프레임입니다.');
    const p = offset + frame * 28;
    q.set(data.getFloat32(p, true), data.getFloat32(p+8, true), -data.getFloat32(p+4, true), data.getFloat32(p+12, true));
    const x = data.getFloat32(p+16, true), y = data.getFloat32(p+24, true), z = -data.getFloat32(p+20, true);
    if (!(Math.abs(q.lengthSq() - 1) <= 1e-5) ||
        (frame === 0 && (q.w !== 1 || q.x !== 0 || q.y !== 0 || q.z !== 0 || x !== 0 || y !== 0 || z !== 0)))
      throw Error('뼈 회전 또는 시작 자세가 올바르지 않습니다.');
    matrix.makeRotationFromQuaternion(q.normalize()).setPosition(x, y, z);
  };

  // Validate and frame the actual trajectory without expanding it into a
  // frame-by-vertex array. Direct joint controls still need CPU positions.
  const matrix = new Matrix4();
  const bounds: Bounds = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  function transform(frame: number, output?: Float32Array) {
    pose(frame, matrix);
    const m = matrix.elements;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < components; i += 3) {
      const a = base[i], b = base[i+1], c = base[i+2];
      const x = m[0]*a + m[4]*b + m[8]*c + m[12];
      const y = m[1]*a + m[5]*b + m[9]*c + m[13];
      const z = m[2]*a + m[6]*b + m[10]*c + m[14];
      if (output) {
        output[i] = x; output[i+1] = y; output[i+2] = z;
      } else {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
        x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
      }
    }
    if (output) return;
    if (!(Math.min(x0, y0, z0) >= -limit && Math.max(x1, y1, z1) <= limit))
      throw Error('뼈의 좌표가 유효 범위를 벗어났습니다.');
    const [min, max] = bounds;
    min[0] = Math.min(min[0], x0); min[1] = Math.min(min[1], y0); min[2] = Math.min(min[2], z0);
    max[0] = Math.max(max[0], x1); max[1] = Math.max(max[1], y1); max[2] = Math.max(max[2], z1);
  }
  for (let f = 0; f < frames; f++) transform(f);
  return { bounds, pose, transform };
}
