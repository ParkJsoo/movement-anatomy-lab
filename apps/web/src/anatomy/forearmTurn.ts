import { Matrix4, Vector3 } from 'three';
import { center } from './angularSamples';
import type { MotionClip } from './motion';
import { palmEdition } from './elbowEditions';

const fixed = new Set(['FJ3384', 'FJ3362', 'FJ3368', 'FJ3391', 'FJ1477', 'FJ1512', 'FJ1486']);
const muscles = new Set(['FJ1477', 'FJ1512', 'FJ1486', 'FJ1487', 'FJ1478']);
const thumb = 'FJ3327';
const max = 26;

function falloff(value: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return 1 - t * t * (3 - 2 * t);
}

// Pronation from the single palm-up mesh, with elbow flexion fixed at zero.
// Axis and glide fitted to this atlas's radial head and distal ulna. These
// coordinates and the checked limit do not represent a clinical range.
export function createForearmTurn(clip: MotionClip) {
  const sizes = new Map(clip.structures.map(s => [s.id, s.count]));
  const edition = palmEdition(clip.identity);
  if (!edition || clip.frameCount !== 121 ||
      clip.structures.length !== 37 || sizes.size !== 37 || sizes.get(thumb) !== 197 ||
      sizes.get('FJ1478') !== edition.count || sizes.get('FJ1486') !== 848 ||
      sizes.get('FJ1487') !== 6534 || sizes.get('FJ3349') !== 388 ||
      [...fixed].some(id => !sizes.has(id)) ||
      clip.structures.some(s => (s.layer === 'bones') === muscles.has(s.id)))
    throw Error('아래팔 회전용 손바닥 위 자료를 확인해 주세요.');

  // The new cap follows the radius. The old correction indices are valid
  // only on vertices retained from the earlier mesh.
  const replaced = (i: number) => !!edition.insertion && (
    i >= 2552 || i <= 52 || (i >= 54 && i <= 57) || i === 72 || i === 81 || i === 82 ||
    (i >= 98 && i <= 113) || i === 116 || (i >= 152 && i <= 161) || i === 165 || i === 243
  );
  const head = new Vector3(-230.383628, 1030.450657, 70.355052);
  const pivot = new Vector3(-237.752727, 812.389400, 113.225644);
  const axis = head.clone().sub(pivot).normalize();
  const glide = new Vector3(-.077746, -1.482674, -.037980).divideScalar(92.243236);
  const point = new Vector3();
  const base = new Map<string, Float32Array>();
  const weights = new Map<string, Float32Array>();
  for (const { id, count } of clip.structures) {
    const points = new Float32Array(count * 3);
    clip.writeWorldPositions(id, 0, points);
    base.set(id, points);
    if (id !== 'FJ1478' && id !== 'FJ1487') continue;
    const influence = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      point.fromArray(points, 3 * i);
      if (id === 'FJ1487') {
        // Brachioradialis follows the distal radius, with a fixed humeral end.
        influence[i] = falloff(point.y, 860, 1060);
      } else {
        // The distal biceps tendon wraps around the radius. Preserve its
        // insertion patch, fading rotation along and away from the shaft.
        point.sub(head);
        const along = point.dot(axis);
        const radius = point.addScaledVector(axis, -along).length();
        influence[i] = replaced(i) ? 1 : falloff(radius, 10, 20) * falloff(along, -18, -6);
      }
    }
    weights.set(id, influence);
  }
  const corrections = edition.insertion
    ? { ...relief, FJ1478: fitInsertion(weights.get('FJ1478')!, replaced) }
    : relief;
  const wrist = center(base.get(thumb)!);
  const clamp = (angle: number) => {
    if (!Number.isFinite(angle)) throw Error('아래팔 회전 각도를 확인해 주세요.');
    return Math.max(0, Math.min(angle, max));
  };
  const matrix = new Matrix4();
  const offset = new Vector3();
  function turn(degrees: number) {
    matrix.makeRotationAxis(axis, degrees * Math.PI / 180);
    offset.copy(pivot).applyMatrix4(matrix).negate().add(pivot).addScaledVector(glide, degrees);
    return matrix.setPosition(offset);
  }
  return {
    axis, pivot, wrist, min: 0, max,
    handleAt(angle: number) {
      return wrist.clone().applyMatrix4(turn(clamp(angle)));
    },
    write(id: string, angle: number, out: Float32Array) {
      const points = base.get(id), degrees = clamp(angle);
      if (!points || points.length !== out.length) throw Error('아래팔 구조를 확인해 주세요.');
      if (!degrees) return out.set(points);
      if (fixed.has(id)) out.set(points);
      else {
        const influence = weights.get(id);
        const rigid = turn(degrees);
        for (let i = 0; i < points.length; i += 3) {
          const transform = influence ? turn(degrees * influence[i / 3]) : rigid;
          point.fromArray(points, i).applyMatrix4(transform).toArray(out, i);
        }
      }
      const offsets = corrections[id];
      if (offsets) {
        const scale = degrees / (max * 1000);
        for (let j = 0; j < offsets.length; j += 4) {
          const i = 3 * offsets[j];
          for (let k = 0; k < 3; k++) out[i + k] += offsets[j + 1 + k] * scale;
        }
      }
    },
  };
}

// Contact correction field at the endpoint. Each entry gives a vertex
// index and a world-space XYZ offset in thousandths of a model mm. Offline
// fitting constrained separating planes of adjacent triangles and penalised
// differences between neighbouring offsets. Bone attachments were locked.
// Derived from BodyParts3D 4.0 (Database Center for Life Science, CC BY 4.0).
const relief: Record<string, number[]> = {
  FJ1478: [
    12, -28, -16, 58,  26, -8, -5, 16,  33, -8, -5, 18,  38, -12, -7, 25,
    39, -13, -8, 27,  40, -24, -15, 53,  41, -10, -6, 21,  44, -15, -9, 32,
    45, -44, -28, 96,  47, -8, -5, 17,  56, -51, -34, 115,  57, -99, -65, 220,
    60, -10, -8, 25,  62, -7, -5, 16,  63, -10, -8, 25,  64, -16, -12, 39,
    65, -13, -10, 32,  66, -44, -35, 110,  67, -14, -11, 34,  68, -16, -12, 40,
    69, -20, -15, 49,  70, -30, -23, 73,  71, -22, -16, 52,  72, -102, -69, 232,
    73, -19, -15, 48,  76, -41, -32, 104,  77, -72, -57, 182,  78, -37, -29, 92,
    79, -29, -22, 70,  80, -75, -60, 189,  82, -9, -5, 18,  84, -13, -7, 26,
    85, -11, -7, 23,  86, -13, -8, 27,  87, -16, -9, 32,  88, -9, -6, 20,
    89, -13, -7, 26,  90, -12, -7, 24,  91, -15, -8, 30,  93, -9, -5, 19,
    98, -16, -10, 34,  99, -14, -8, 29,  100, -11, -7, 23,  101, -10, -6, 21,
    102, -12, -7, 25,  103, -16, -10, 34,  104, -21, -13, 44,  105, -54, -34, 116,
    106, -32, -20, 69,  107, -25, -15, 51,  108, -24, -14, 50,  109, -39, -23, 80,
    110, -32, -19, 67,  111, -43, -26, 92,  112, -63, -36, 128,  113, -95, -55, 194,
    114, -27, -15, 54,  115, -34, -19, 67,  116, -135, -74, 268,  117, -10, -6, 21,
    118, -307, -194, 636,  119, -13, -9, 30,  121, -7, -5, 17,  122, -15, -11, 35,
    123, -23, -17, 55,  124, -18, -13, 42,  125, -10, -7, 24,  126, -11, -8, 25,
    128, -22, -15, 48,  129, -7, -5, 16,  152, -34, -21, 73,  153, -80, -51, 175,
    154, -71, -45, 154,  155, -50, -31, 107,  156, -70, -44, 151,  157, -92, -58, 199,
    158, -171, -108, 369,  159, -144, -92, 315,  160, -135, -83, 287,  161, -198, -133, 447,
    162, -143, -103, 341,  163, -592, -364, 1255,  164, -543, -318, 1113,  165, -344, -225, 764,
    166, -163, -125, 406,  167, -267, -215, 685,  168, -467, -360, 1171,  169, -408, -257, 839,
    170, -27, -20, 64,  171, -125, -100, 313,  172, -54, -41, 130,  174, -8, -5, 16,
    177, -13, -7, 26,  179, -14, -8, 28,  180, -15, -8, 29,  199, -137, -74, 267,
    200, -434, -238, 860,  201, -524, -309, 1013,  202, -83, -45, 161,  203, -185, -99, 359,
    204, -284, -159, 551,  205, -66, -36, 128,  206, -124, -68, 241,  207, -603, -301, 1154,
    208, -705, -384, 1337,  209, -422, -221, 809,  210, -493, -257, 941,  211, -191, -105, 370,
    212, -327, -200, 659,  213, -42, -23, 81,  214, -167, -106, 349,  215, -43, -24, 84,
    216, -42, -23, 81,  217, -70, -40, 138,  218, -36, -20, 69,  219, -131, -73, 255,
    220, -42, -23, 82,  221, -126, -70, 245,  222, -59, -33, 114,  223, -79, -44, 153,
    224, -70, -39, 136,  225, -84, -47, 164,  226, -29, -18, 61,  227, -23, -13, 45,
    228, -37, -21, 73,  229, -15, -8, 30,  243, -364, -219, 763,  244, -694, -374, 1327,
    245, -502, -285, 1012,  246, -632, -329, 1212,  247, -636, -315, 1217,  602, -22, -12, 43,
    603, -37, -21, 73,  604, -50, -28, 97,  605, -23, -13, 45,  606, -33, -18, 64,
    607, -27, -15, 54,  608, -28, -16, 55,  609, -20, -11, 39,  610, -24, -13, 46,
    611, -20, -11, 38,  612, -11, -6, 21,  613, -11, -6, 21,  615, -13, -7, 25,
  ],
  FJ1486: [
    95, 342, -4, -246,  96, 771, -45, -480,  99, 1720, -137, -988,  102, 699, -37, -444,
    103, 1717, -164, -972,  109, 1441, -113, -833,  110, 573, -2, -423,  113, 561, 1, -420,
    117, 1274, -121, -722,  118, 543, 4, -414,  121, 649, -16, -449,  123, 390, 11, -312,
    126, 254, 40, -268,  132, 487, -46, -276,  133, 442, 54, -445,  134, 320, 23, -285,
    135, 923, -69, -545,  138, 312, 24, -281,  140, 362, 30, -335,  147, 369, 213, -760,
    149, 373, 50, -384,  150, 340, 66, -390,  155, 579, -54, -330,  159, 266, 103, -401,
    164, 477, 326, -1100,  165, 255, 94, -371,  166, 328, 125, -497,  168, 305, 11, -250,
    171, 329, -30, -188,  175, 432, -29, -261,  182, 345, 149, -551,  185, 416, 198, -691,
    191, 198, -16, -115,  197, 558, 368, -1251,  200, 113, 42, -167,  201, 117, 14, -106,
    202, 162, -13, -95,  204, 631, 401, -1361,  205, 657, 340, -1119,  206, 91, 30, -121,
    210, 85, 26, -107,  213, 101, -8, -59,  216, 94, -6, -57,  218, 39, -3, -23,
    219, 35, -3, -20,  220, 101, 26, -85,  221, 324, 260, -835,  225, 91, -1, 4,
    226, 701, 355, -1267,  227, 97, -1, -59,  228, 564, 320, -1060,  231, 495, 299, -974,
    232, 85, 45, -146,  238, 387, 323, -1042,  241, 17, -1, -10,  244, 380, 232, -770,
    246, 44, -1, -17,  247, 524, 230, -950,  249, 357, 155, -639,  252, 340, 266, -868,
    261, 302, 179, -628,  264, 628, 268, -1136,  268, 387, 171, -694,  269, 375, 152, -652,
    272, 366, 149, -638,  276, 266, 151, -545,  279, 522, 223, -943,  283, 322, 140, -583,
    284, 254, 154, -545,  288, 24, -5, 12,  294, 249, 141, -511,  306, 451, 194, -815,
    311, 252, 110, -457,  315, 212, 94, -386,  320, 193, 99, -376,  321, 114, 75, -259,
    328, 19, 8, -28,  349, 197, 85, -353,  355, 20, -4, 13,  359, 29, 15, -53,
    363, 96, 49, -165,  384, 27, 13, -48,  385, 129, 60, -227,  400, 61, 27, -106,
    403, 21, 7, -26,  406, 23, 11, -41,  419, 59, 26, -103,  425, 25, 7, -28,
    444, 37, 17, -64,  451, 35, 10, -42,  460, 55, 22, -87,  488, 22, -4, 13,
    494, 22, -3, 9,  504, 18, 0, -2,  505, 16, 5, -21,
  ],
};

// On the common palm mesh, vertices 0–32 cut the original tendon edges.
// Interpolate rotation weight (thousandths) and endpoint relief (XYZ in
// thousandths of a model mm) at each cut using its position on that edge.
const cutWeights = [
  [985, 0, 0, 0], [994, 0, 0, 0], [864, 0, 0, 0],
  [903, 0, 0, 0], [1000, 0, 0, 0], [1000, 0, 0, 0],
  [1000, 0, 0, 0], [796, 0, 0, 0], [701, -4, -2, 9],
  [612, -99, -54, 197], [604, -129, -71, 255], [965, -450, -284, 974],
  [981, -311, -199, 679], [908, -474, -286, 993], [994, -240, -169, 561],
  [723, -405, -222, 803], [680, -314, -172, 622], [601, -135, -74, 268],
  [606, -143, -78, 282], [730, -412, -227, 818], [881, -479, -283, 988],
  [824, -466, -268, 946], [1000, 0, 0, 0], [1000, 0, 0, 0],
  [646, -15, -9, 31], [611, -23, -13, 45], [609, -27, -15, 55],
  [1000, -45, -32, 107], [1000, -128, -91, 302], [1000, -172, -119, 397],
  [995, -5, -4, 13], [1000, -17, -13, 41], [754, -419, -234, 839],
] as const;

// Each of the 24 vertices around the last ring maps to its nearest adjacent
// cut vertex. The eight intermediate rings run from the fixed cap to the cut.
const cutByColumn = [5, 5, 22, 1, 0, 3, 7, 8, 24, 25, 26, 9, 10, 16, 16, 32, 20, 11, 11, 12, 29, 28, 27, 27];

function fitInsertion(influence: Float32Array, replaced: (index: number) => boolean) {
  const offsets: number[] = [];
  const original = relief.FJ1478;
  for (let j = 0; j < original.length; j += 4) {
    if (!replaced(original[j])) offsets.push(original[j], original[j + 1], original[j + 2], original[j + 3]);
  }
  function blend(vertex: number, cut: number, fraction: number) {
    const [weight, x, y, z] = cutWeights[cut];
    influence[vertex] = 1 + fraction * (weight / 1000 - 1);
    offsets.push(vertex, fraction * x, fraction * y, fraction * z);
  }
  for (let i = 0; i < cutWeights.length; i++) blend(i, i, 1);
  const firstRing = 2679, rings = 8;
  for (let row = 0; row < rings; row++) {
    const start = firstRing + row * cutByColumn.length;
    cutByColumn.forEach((cut, column) => blend(start + column, cut, (row + 1) / (rings + 1)));
  }
  return offsets;
}
