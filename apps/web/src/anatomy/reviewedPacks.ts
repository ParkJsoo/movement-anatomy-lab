// Only these repacked manifests have been checked against the original
// landmarks and controls. Never accept a manifest's own claim of equivalence.
// Saved scenes and shared links still require their exact manifest hash.
const rigidPacks = new Map([
  // heel-raise
  ['95667e2ea082d3661083adac68597e80ca9c952d6d944e968736663756acee1e', '2e9c75cf3637cd1cd02ab2191efd944f5121d73cc91b7c17b035a888ea97638d'],
  ['0a22d40c447e170d0b1638a85696eec8e66b9c5f8ca9a63ad48b99a0086585e1', '488e7fb61f06edab924b5df39804879720910a0c8e69c7acfea1b0555a6b973b'],
  // elbow-flexion
  ['338a687950139317b92ec7c804d931fadb73d2c231ad000a313bc52e18e56c0a', '2ae894c6daa038ef58ffd72bb726a5f609632e7e87833826c75e3f36360cae26'],
  ['d67ed226333cfa64eab4b82d9e87b24c5dba1a3f1d966743ff186db0430056be', '990313426c47d32dae434eb481e8bd9eea52fa0cb79d48b2e1ffc7000972f560'],
  // wrist-motion
  ['4d8f41030d81ab8326b17bde1ef38f5a0101a360bd5657bbadb578285976e5e3', '01cef26ef0ac90c74078ed0291f27d3d965033f213f0737a3af236f86093f914'],
  ['ac58f05066228b5b0c90109f4520b44ba9a7476e6772d22a8918433f54969125', '4319ac0b97922a634669a3d88f4ffd5672129f5aea3465621d3aee328b318240'],
]);

export function reviewedPack(actual: string, original: string) {
  return actual === original || (typeof actual === 'string' && actual === rigidPacks.get(original));
}
