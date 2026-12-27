import { Vector3 } from 'three';

// Local metres in the two pinned atlas GLBs. Display pivots fitted to their
// surfaces, not measured joint centres or a movement prescription.
export const ankle = new Vector3(.070, -.013, .079);
export const knee = new Vector3(.072, .3945, .0745);
export const hip = new Vector3(.0872, .8115, .079);
export const shoulder = new Vector3(.163, 1.316, .076);
export const elbow = new Vector3(.211, 1.042, .072);
export const radialHead = new Vector3(.231,1.032,.072);
export const forearmAxis = new Vector3(.240,.813,.117).sub(radialHead).normalize();
// Pivots fitted to the atlas through the deeper elbow bend of the pull-up.
export const sternum = new Vector3(.014,1.320,.136);
export const acromion = new Vector3(.143,1.348,.067);
export const armLandmarks = {
  hinge:new Vector3(.211,1.0395,.0765),
  hingeAxis:new Vector3(1,-.06,.03).normalize(),
  wrist:new Vector3(.249,.807,.111),
};

// Left hand, mm. The angles belong to the fixed bar grip only.
export const digitPoints: [number,number,number,number,number?,number?][][] = [
  [[285,721.7,141.9,-58],[297.8,689.4,157.5,-51],[305.2,674.5,172.5,-48]],
  [[265.9,724,142,-43],[271.9,687.3,164.2,-83],[275.6,665.3,181.2,-37]],
  [[247.5,727.7,140.6,-26],[248.6,693.1,162.3,-78],[249.2,672.4,180.4,-36]],
  [[233.2,733.7,142.4,-3],[226,706,159.6,-64],[223.5,689,171.5,-41]],
  [[285.7,803.4,131.9,-19,13,3],[301.2,763.2,150.2,-29,-25,-45],[315.2,737.7,157,65,14,-8]],
];
