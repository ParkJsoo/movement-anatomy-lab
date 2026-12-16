import { MathUtils, Matrix4, Mesh, Vector3 } from 'three';
import { armAxis, atSide, bindStanding, elbow, rad, shoulder, standingBase } from './fullBody/standingRig';
import { cycle, verticalTravel } from './fullBody/cycle';

const xAxis = new Vector3(1,0,0);
const stance = 5*rad;
const base = standingBase(stance);
export const squatDepth = cycle;

export function squatPose(depth:number) {
  const t = MathUtils.clamp(depth,0,1);
  const shin = 32 * rad * t;
  const thigh = -67 * rad * t;
  const trunk = 31 * rad * t;
  const body = base(shin,thigh,trunk);
  // Raise the arms early to clear the thighs; keep the head more upright.
  const arm = -(12 + 79 * (1 - (1-t)**2)) * rad;
  const lower = elbow.clone().sub(shoulder).applyAxisAngle(xAxis,arm).add(body.upper);
  return {
    ...body, lower, arm, head:trunk * .32, deltoid:new Vector3(0,trunk*.036,0),
  };
}

export const {travel:squatTravel,drag:dragDepth} = verticalTravel(t=>squatPose(t).pelvis.y);

export function bindSquat(meshes:Mesh[]) {
  const update = bindStanding(meshes,{
    stance,
    alignArm:(side,weight)=>new Matrix4().makeRotationAxis(atSide(armAxis,side),90*rad*side*weight),
  });
  return (depth:number) => {
    depth = MathUtils.clamp(depth,0,1);
    const pose = squatPose(depth);
    update(pose,{glutes:depth*(1+.5*(1-depth)),hamstrings:depth,quads:depth});
    return pose;
  };
}
