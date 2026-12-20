import type { Profile } from './armMuscles';

// Right atlas ID, display label and approximate belly axis (mm).
// The corresponding left surface has the M suffix and reflects x.
export const armAxes = {
  FJ1447:['큰가슴근 빗장부분',90,1326,120,181,1257,90],
  FJ1464:['큰가슴근 복장갈비부분',65,1240,184,177,1260,89],
  FJ1446:['큰가슴근 배부분',78,1120,202,170,1262,88],
  FJ1468:['어깨세모근 빗장부분',148,1341,102,186,1226,82],
  FJ1467:['어깨세모근 봉우리부분',166,1340,64,212,1221,72],
  FJ1513:['어깨세모근 가시부분',157,1326,31,206,1228,55],
  FJ1477:['위팔세갈래근 가쪽갈래',213,1053,46,199,1248,45],
  FJ1479:['위팔세갈래근 긴갈래',204,1052,40,151,1262,36],
  FJ1480:['위팔세갈래근 안쪽갈래',202,1053,55,182,1195,57],
  FJ1488:['부리위팔근',183,1188,72,138,1312,99],
  FJ1485:['팔꿈치근',218,975,57,223,1057,47],
  FJ1487:['위팔노근',267,855,110,233,1101,63],
  FJ1505:['뒤침근',220,982,71,238,1050,64],
  FJ1486:['위팔근',208,1032,77,195,1140,79],
  FJ1478:['위팔두갈래근 긴갈래',214,1040,94,175,1250,95],
  FJ1503:['네모엎침근',244,810,109,244,887,109],
  FJ1472:['자쪽손목폄근(일부)',225,830,109,227,1047,55],
  FJ1518:['자쪽손목굽힘근 자갈래',217,843,109,193,1021,64],
  FJ1506:['가시위근',80,1324,19,175,1327,78],
  FJ1508:['작은원근',116,1239,21,183,1307,73],
  FJ1474:['원엎침근 위팔갈래',253,946,90,196,1050,85],
} as const;

export type ArmId = keyof typeof armAxes;
export const armIds = Object.keys(armAxes) as ArmId[];
// Relative change in radius at depth 0, 1 and 0.5 (in that order).
export type Radii = Record<ArmId,[number,number,number]>;

export function armProfiles(radii:Radii):Record<string,Profile> {
  const profiles:Record<string,Profile> = {};
  for (const id of armIds) {
    const [label,...axis] = armAxes[id];
    profiles[label] = [...axis,...radii[id]];
  }
  return profiles;
}
