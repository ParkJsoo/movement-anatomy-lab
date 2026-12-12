import * as T from 'three';

// Local displacement fields fitted to the BodyParts3D 4.0 surfaces in body.glb.
// In atlas mm, Y points proximally and Z anteriorly. These are coefficients of
// a cubic B-spline control grid, not measurements of a person's attachments.
// The fit constrains opposing triangle surfaces in projection, with a smoothness
// penalty on neighbouring displacements and bounds on local distortion.
const insertion = [
  [-0.3578, -0.3292, -0.2652, -0.1504, 0.1916, 1.1903, 3.3989, 3.3806, 2.8591, 1.841],
  [-0.3284, -0.3249, -0.2574, -0.0398, 0.0184, 0.795, 3.6885, 1.9239, 3.9175, 2.6224],
  [-0.2874, -0.2645, -0.3677, -0.0063, -0.0474, 1.4674, 2.2959, 0.9373, 4.5571, 3.4236],
  [-0.263, -0.0436, -0.3093, 0.0276, 0.5858, -0.6267, 0.4351, 1.4372, 3.9299, 4.0818],
  [-0.2662, -0.3769, -0.8345, -0.602, 0.3975, -0.7601, 0.4599, 1.4989, 2.6608, 2.7055],
  [-0.2661, -0.3775, -0.5669, -0.3658, 0.2136, 0.0858, 0.4667, 1.0958, 1.4646, 1.1858],
  [-0.2343, -0.2778, -0.298, -0.153, 0.015, -0.0078, 0.166, 0.5948, 0.9315, 0.469],
  [-0.2124, -0.2595, -0.3422, -0.5208, -0.7053, -0.7146, -0.3497, 0.0419, 0.2845, 0.204],
  [-0.1794, -0.2534, -0.4332, -0.8383, -1.0265, -0.9091, -0.5452, -0.2226, -0.0422, 0.0521],
  [-0.138, -0.252, -0.4475, -0.7593, -0.8928, -0.789, -0.6049, -0.4154, -0.2494, -0.0925],
];
const soleus = [
  [0.5167, 0.6929, 0.8418, 0.9291, 0.9389, 0.8537, 0.6773, 0.4543, 0.2446, 0.1751, 0.1744, 0.2165, 0.4674, 1.0343, 0.828],
  [-0.0393, 0.3511, 0.67, 0.8049, 0.7444, 0.6115, 0.4325, 0.2592, 0.0181, -0.1454, -0.1614, 0.3983, 0.8507, 1.0337, 0.8497],
  [-0.7837, -0.2029, 0.3205, 0.5353, 0.3369, 0.1192, -0.0079, -0.1135, -0.4481, -0.483, -0.3742, 0.6248, 1.0697, 0.8812, 0.5396],
  [-1.7305, -1.2994, -0.6996, -0.37, -0.5705, -1.118, -1.1873, -0.5812, -0.6084, -0.2413, 0.252, 0.6752, 0.8996, 0.6608, 0.3821],
  [-2.6082, -3.3641, -3.4683, -3.5796, -3.1066, -3.2789, -3.0721, -0.7469, -0.179, -0.254, 0.4099, 0.5402, 0.789, 0.6146, 0.4406],
  [-2.9462, -5.7101, -7.2645, -7.1761, -5.9344, -4.8863, -3.5113, -1.2843, -0.3823, -0.3949, 0.2874, 0.6712, 0.4803, 0.3693, 0.2372],
  [-2.6335, -4.4114, -4.6408, -4.3757, -5.7793, -3.8397, -2.2533, -0.9855, -0.2292, -0.2503, 0.2296, 0.1447, -0.4854, -0.0374, -0.0786],
  [-2.392, -2.6934, -2.0063, -1.2557, -2.296, -1.7909, -1.2459, -0.7966, -0.2597, 0.0204, 0.0757, -0.0223, -0.301, 0.181, 0.0355],
  [-1.9563, -1.1998, -0.3793, 0.1381, 0.0436, -0.2566, -0.4801, -0.5368, -0.3729, -0.1014, 0.0479, 0.2566, 0.5105, 0.649, 0.4211],
];
const junction = [
  [0.2034, 0.517, 1.4073, 3.5555, 4.5657, 4.4351, 4.4908],
  [0.8608, 1.0195, 1.4392, 4.0482, 6.7078, 4.438, 4.8488],
  [1.197, 1.6875, 2.7388, 4.6775, 4.879, 2.135, 3.2199],
  [0.408, 0.9945, 2.3336, 3.3891, 3.445, 0.8482, 0.5135],
  [-0.8319, -0.5344, -0.0285, 0.4377, 1.507, 0.8754, 0.0018],
  [-1.7738, -1.381, -0.8388, -0.1626, 0.4915, 1.1552, 0.6123],
];
const heads = [
  [-2.9087, -3.3805, -3.9949, -4.6209, -4.7361, -4.3867, -3.8976],
  [-2.7175, -3.616, -4.8052, -5.3316, -4.6657, -3.9179, -3.3413],
  [-2.4484, -3.6632, -5.0194, -5.0114, -3.9283, -3.2208, -2.7933],
  [-1.9981, -1.9754, -1.8719, -2.0499, -2.3475, -2.3651, -2.3],
  [-1.6582, -1.3667, -1.1959, -0.8331, -1.1981, -1.5848, -1.7988],
  [-1.6907, -1.5647, -1.1796, -0.7123, -0.8991, -1.1657, -1.2811],
  [-1.8159, -1.9601, -1.6764, -1.6189, -1.3958, -1.0807, -0.7507],
  [-1.7907, -2.0969, -2.8428, -3.6974, -2.4352, -0.9826, -0.2668],
  [-1.8487, -2.3438, -3.1227, -3.773, -2.3942, -0.4884, -0.0729],
  [-1.9329, -2.2339, -2.4413, -2.133, -0.9262, -0.071, -0.2025],
  [-1.9171, -1.876, -1.6651, -1.1371, -0.4553, -0.1461, -0.2535],
  [-1.8207, -1.4807, -1.0538, -0.608, -0.3158, -0.2119, -0.1861],
];

// Non-zero basis weights for a clamped uniform cubic spline, including its
// end points. The four active control points start at 'first'.
function weights(value: number, min: number, max: number, count: number) {
  const end = count - 3;
  const u = T.MathUtils.clamp((value - min) / (max - min), 0, 1) * end;
  const first = Math.min(Math.floor(u), end - 1);
  const knot = (i: number) => T.MathUtils.clamp(i, 0, end);
  const w = [1, 0, 0, 0];
  for (let degree = 1; degree <= 3; degree++) {
    let carry = 0;
    for (let i = 0; i < degree; i++) {
      const left = u - knot(first + 1 + i - degree);
      const right = knot(first + 1 + i) - u;
      const scale = w[i] / (left + right);
      w[i] = carry + right * scale;
      carry = left * scale;
    }
    w[degree] = carry;
  }
  return { first, w };
}

function field(grid: number[][], x: number, a: number, b: number, v: number, c: number, d: number) {
  const s = weights(x, a, b, grid.length);
  const t = weights(v, c, d, grid[0].length);
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) sum += s.w[i] * t.w[j] * grid[s.first + i][t.first + j];
  }
  return sum;
}

const { smoothstep } = T.MathUtils;

// The soleus and tendon are fitted together. The muscle correction is fixed
// while the teaching animation changes only the free shaft of the tendon.
export function fitSoleus(original: T.BufferGeometry) {
  const geometry = original.clone();
  const position = geometry.getAttribute('position');
  if (position?.count !== 2674 || geometry.index?.count !== 13254) throw Error('가자미근 표면 버전이 다릅니다.');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) * 1000, y = position.getY(i) * 1000;
    if (y >= 158) continue;
    const offset = (1 - smoothstep(y, 123, 158)) * field(soleus, x, -88, -45, y, 31, 132);
    position.setZ(i, position.getZ(i) - offset / 1000);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// The only isolated components of the original FJ1405 are nine zero-volume
// fragments, each a pair of coincident, oppositely wound triangles.
export const detachedFaces = new Set([
  301, 303, 304, 307, 314, 381, 382, 383, 488, 493, 3365, 3366, 3462, 3463, 3464, 3465, 3542, 3543,
]);

export function fitTendon(points: T.Vector3[]) {
  if (points.length !== 3663) throw Error('아킬레스건 표면 버전이 다릅니다.');
  // Unfold three creases in the heel. Apply the same small correction to
  // every split normal at the same vertex so the tissue stays watertight.
  const adjust = (ids: number[], x: number, y: number, z: number) => {
    const offset = new T.Vector3(x, y, z);
    ids.forEach(i => points[i].add(offset));
  };
  adjust([40, 2052, 2053, 2054], -0.016074, 0.004439, -0.007089);
  adjust([39, 2047, 2048, 2049, 2050, 2051], 0.039817, 0.031577, -0.018679);
  adjust([38, 2042, 2043, 2044, 2045, 2046], -0.000910, 0.003628, 0.004226);
  adjust([51, 2089, 2090, 2091, 2092], -0.018625, -0.033308, 0.009809);
  adjust([74, 2145, 2146, 2147, 2148], 0.004047, 0.012137, -0.007846);
  adjust([77, 2156, 2157, 2158], -0.001700, -0.005195, 0.011361);
  adjust([79, 2163, 2164], 0.000143, 0.002949, 0.002351);
  adjust([78, 2159, 2160, 2161, 2162], -0.002323, -0.015667, 0.013567);
  adjust([165, 2332, 2333, 2334, 2335], 0.001535, -0.000210, 0.003722);
  adjust([167, 2338, 2339, 2340, 2341, 2342], 0.000996, 0.001433, -0.014075);
  const posterior = new T.Vector3(0, 0.55, -1).normalize();
  for (const p of points) {
    const { x, y, z } = p;
    if (y < -8) {
      const d = (1 - smoothstep(y, -27, -8)) * field(insertion, x, -67, -45, y, -55, -30);
      p.addScaledVector(posterior, d);
    } else if (y > 26) {
      p.y += smoothstep(y, 70, 116) * field(heads, x, -101, -39, z, 23, 56);
      const blend = smoothstep(p.y, 26, 48) * (1 - smoothstep(p.y, 62, 89)) * smoothstep(z, 33, 52);
      if (blend) p.z -= blend * field(junction, x, -70, -49, p.y, 31, 80);
    }
  }
}
