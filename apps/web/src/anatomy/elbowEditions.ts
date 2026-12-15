import { elbowSurfaces, precisionSurfaces, tricepsSurfaces } from './surfaceEditions';
import { reviewedPack } from './reviewedPacks';
import { sameIdentity, type MotionIdentity, type MotionSource } from './motion';

// Vertex numbers, paths and insertion landmarks belong to one verified mesh.
// BodyParts3D 4.0, Database Center for Life Science, CC BY 4.0. Distal
// tendon surfaces were rebuilt around a shared reference on the radius.
export interface ElbowEdition {
  manifest: string;
  identity: MotionIdentity;
  count: number;
  insertion?: { path: number[]; corners: number[] };
}

export const legacyPalm: ElbowEdition = {
  manifest: '483ac1454a26a2c0bbd16ad3ca5799d73bdc94e8e6e8bba6562b603bf59faf88',
  identity: {
    clip: 'elbow-wrist-original-bf2c3d8c0dcdb9ca0e1a47826db6af4cb7efa48d504b687517264ba744b63f80',
    asset: 'bp3d4-elbow-e45bf2d031f3a378',
    explanation: 'elbow-flexion-a82d80a4a5709c1eaf8536b503b019216c7df1a79b84a5c3b2d8086dd5266659',
  },
  count: 2552,
};

export const legacyThumb: ElbowEdition = {
  manifest: 'dcdcaf4cbd2b7134cb1f7b73b93e129fdfdc68181883605ac42f268fd11af9c3',
  identity: {
    clip: 'elbow-wrist-thumb-up-9aaf196ac9b282f63a655d4d59247a6e9fc3126b38f9fd1bbc3f72be671f082b',
    asset: 'bp3d4-elbow-39fec68d3a992fc0',
    explanation: 'elbow-flexion-a82d80a4a5709c1eaf8536b503b019216c7df1a79b84a5c3b2d8086dd5266659',
  },
  count: 11863,
};

export const commonPalm: ElbowEdition = {
  manifest: '338a687950139317b92ec7c804d931fadb73d2c231ad000a313bc52e18e56c0a',
  identity: {
    clip: 'elbow-palm-3345843071d097db51679427b9ae3ba0dccb432bea3a0d35659b31838ea1f74f',
    asset: 'bp3d4-elbow-5686a3c9084d9b12',
    explanation: 'elbow-flexion-898cbea796547db5f9b6f9ee6415451a4688e8c4127c89fde3ab49a1f64d7a3d',
  },
  count: 2871,
  insertion: {
    corners: [45, 35, 2667, 2677],
    path: [
      2542, 2540, 2511, 2485, 2495, 2493, 2489, 2488, 2460, 2452, 2451, 2447, 2425, 2407, 2387, 2385,
      2365, 2352, 2349, 2330, 2329, 2328, 2323, 2294, 2236, 2279, 2231, 2225, 2224, 2217, 2216, 2212,
      2207, 2206, 2272, 2256, 2073, 2071, 2061, 2060, 2055, 2048, 2043, 2037, 1928, 1960, 1921, 1915,
      1913, 1903, 1805, 1515, 1510, 1507, 1502, 1402, 1398, 1389, 1371, 1282, 1277, 1275, 1274, 1239,
      1236, 1240, 938, 888, 886, 884, 882, 880, 878, 815, 808, 803, 800, 771, 769, 614,
      612, 229, 216, 205, 202, 199, 17, 2859, 2835, 2811, 2787, 2763, 2739, 2715, 2692, 2673,
      2660, 2647, 2634, 2621, 2608, 2581,
    ],
  },
};

export const commonThumb: ElbowEdition = {
  manifest: 'd67ed226333cfa64eab4b82d9e87b24c5dba1a3f1d966743ff186db0430056be',
  identity: {
    clip: 'elbow-thumb-d400219e65d28e7846f029e626b1c942877efc6ce5651b6b296794f0124db516',
    asset: 'bp3d4-elbow-ce33682b1097d2cc',
    explanation: 'elbow-flexion-898cbea796547db5f9b6f9ee6415451a4688e8c4127c89fde3ab49a1f64d7a3d',
  },
  count: 11413,
  insertion: {
    corners: [10700, 10853, 10827, 10674],
    path: [
      2501, 2499, 2470, 2444, 2454, 2452, 2448, 2447, 2419, 2411, 2410, 2406, 2384, 2366, 2346, 2344,
      2324, 2311, 2308, 2289, 2288, 2287, 2282, 2253, 2195, 2238, 2190, 2184, 2183, 2176, 2175, 2171,
      2166, 2165, 2231, 2215, 2032, 2030, 2020, 2019, 2014, 2007, 2002, 1996, 1887, 1919, 1880, 1874,
      1872, 1862, 1475, 1471, 1481, 1476, 1389, 1359, 1354, 1350, 1343, 1245, 1243, 1201, 899, 913,
      907, 902, 903, 900, 844, 870, 862, 860, 856, 855, 851, 849, 768, 765, 760, 761,
      757, 751, 748, 587, 584, 579, 580, 578, 576, 3311, 3309, 7920, 2670, 7925, 3314, 7922,
      564, 4573, 3297, 4577, 565, 10404, 3696, 10409, 563, 10421, 3701, 7706, 183, 4419, 184, 10139,
      3215, 7553, 2646, 7557, 3219, 178, 7539, 4387, 7534, 3197, 4392, 2640, 4402, 3202, 4398, 163,
      7801, 4563, 7804, 3279, 7796, 4559, 7791, 160, 5116, 3562, 5112, 127, 9527, 3556, 6708, 2725,
      6700, 3053, 6696, 121, 9379, 3518, 9375, 41, 3401, 8470, 25, 8080, 4631, 8083, 3348, 8085,
      4635, 8088, 2679, 8097, 3352, 8094, 16, 7992, 3335, 7995, 2675, 7987, 3331, 7982, 4609, 11,
      3775, 5504, 5488, 5487, 3737, 5480, 3736, 10541, 11411, 11292, 11101, 11047, 10997, 10949, 10903, 10859,
      10821, 10783, 10745,
    ],
  },
};

// Surface fitting preserves the insertion path, its four corners and vertex order.
export const fittedPalm: ElbowEdition = {
  ...commonPalm,
  manifest: 'cfab601d71edd4c57cfb9a0806b576e42a979b29256aeef20b62e1751b301f41',
  identity: {
    ...commonPalm.identity,
    clip: 'elbow-palm-d95b6c0b0ce5bbae27b8163fde68e7417e7bc87f084ac1256c33668798538352',
  },
};

export const fittedThumb: ElbowEdition = {
  ...commonThumb,
  manifest: '20d6cfd9750616d75c1a689c628472454a3d377900742e533cea3b60ff0bda0a',
  identity: {
    ...commonThumb.identity,
    clip: 'elbow-thumb-daccbf87331a0151e7c2fee22d74bdf83d66a8cdf0f2c4dba1a54069080ed01e',
  },
};

type ElbowSurface = (typeof elbowSurfaces | typeof tricepsSurfaces | typeof precisionSurfaces)[number];

function withSurface(base: ElbowEdition, surface: ElbowSurface): ElbowEdition {
  return {
    ...base, manifest: surface.manifest,
    identity: { ...base.identity, clip: surface.clip },
  };
}

export const elbows = [
  { palm: legacyPalm, thumb: legacyThumb },
  { palm: commonPalm, thumb: commonThumb },
  { palm: fittedPalm, thumb: fittedThumb },
  { palm: withSurface(commonPalm, elbowSurfaces[0]), thumb: withSurface(commonThumb, elbowSurfaces[1]) },
  { palm: withSurface(commonPalm, tricepsSurfaces[0]), thumb: withSurface(commonThumb, tricepsSurfaces[1]) },
  { palm: withSurface(commonPalm, precisionSurfaces[0]), thumb: withSurface(commonThumb, precisionSurfaces[1]) },
];

export function palmEdition(identity: MotionIdentity) {
  return elbows.find(pair => sameIdentity(pair.palm.identity, identity))?.palm;
}

export function matchesElbow(source: MotionSource, edition: ElbowEdition) {
  return reviewedPack(source.manifestSha256, edition.manifest) &&
    sameIdentity(source.identity, edition.identity) && source.starts.join(',') === '0,1,48,65,120';
}
