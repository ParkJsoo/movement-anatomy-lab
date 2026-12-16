import { CatmullRomCurve3, MathUtils, Matrix4, Quaternion, Vector3, type Mesh } from 'three';
import { axis, bindBarGrip, center } from './barGrip';
import { armAxis, bindStanding, rad, shoulder, standingBase } from './standingRig';

const stance = 3*rad;
const base = standingBase(stance);
const xAxis = new Vector3(1,0,0);
// Split the overhand grip between the upper arm and forearm. Correct the
// remaining tilt once so both palms share a single horizontal shaft.
// Pivot the radius and hand about the radial head and distal ulna.
// The ulna itself keeps its original alignment with the humerus.
const radialHead = new Vector3(.231,1.032,.072);
const forearmAxis = new Vector3(.240,.813,.117).sub(radialHead).normalize();
const upperTurn = new Quaternion().setFromAxisAngle(armAxis,100*rad);
const pronation = new Quaternion().setFromAxisAngle(forearmAxis,80*rad);
const tilt = new Quaternion().setFromUnitVectors(
  axis.clone().applyQuaternion(pronation).applyQuaternion(upperTurn),new Vector3(-1,0,0));
const alignment = tilt.multiply(upperTurn);
function alignArm(side:number,upper:number,forearm:number) {
  const q = new Quaternion().slerp(alignment,upper).multiply(new Quaternion().slerp(pronation,forearm));
  q.y*=side;
  q.z*=side;
  return new Matrix4().makeRotationFromQuaternion(q);
}
const toElbow = radialHead.clone().sub(shoulder).applyMatrix4(alignArm(1,1,0));
const toGrip = center.clone().sub(radialHead).applyMatrix4(alignArm(1,1,1)).add(toElbow);
const reach = Math.hypot(toGrip.y,toGrip.z);
const neutral = Math.atan2(toGrip.z,-toGrip.y);

// Shin, thigh and trunk pitches from vertical in degrees. The knees move
// back first, then the hips come forward once the shaft has cleared them.
const path = new CatmullRomCurve3([
  new Vector3(11,-65,72.65), new Vector3(6,-57,64), new Vector3(2,-46,58),
  new Vector3(1,-39,48), new Vector3(.5,-30,35), new Vector3(0,-16,18), new Vector3(0,0,0),
],false,'catmullrom');
const barZ = .168;

export function deadliftPose(lift:number) {
  const {x,y,z} = path.getPoint(MathUtils.clamp(lift,0,1)).multiplyScalar(rad);
  const body = base(x,y,z);
  const arm = neutral + Math.asin((body.upper.z-barZ)/reach);
  const lower = toElbow.clone().applyAxisAngle(xAxis,arm).add(body.upper);
  const grip = toGrip.clone().applyAxisAngle(xAxis,arm).add(body.upper);
  // Carry the deltoid around the humeral head along the inclined torso.
  const deltoid = new Vector3(0,body.trunk*.016,0).applyAxisAngle(xAxis,body.trunk);
  return {...body,arm,lower,grip,deltoid,deltoidSpread:body.trunk*.02,head:body.trunk*.80};
}

export function bindDeadlift(meshes:Mesh[]) {
  bindBarGrip(meshes);
  const update = bindStanding(meshes,{
    stance,alignArm,forearmPivot:radialHead,
    // Leave the broad pectoral origins on the rib cage as the arms hang down.
    chestWeight:(x,y,z)=>MathUtils.smoothstep(x-.6*z,.04,.11)*(1-MathUtils.smoothstep(y,1.29,1.33)),
  });
  return (lift:number)=>{
    const pose = deadliftPose(lift);
    const hip = (pose.trunk-pose.thigh)/(98*rad);
    const knee = (pose.shin-pose.thigh)/(99*rad);
    // Normalise against the bend used to fit the atlas shape offsets.
    // A deeper hinge needs less additional hamstring taper. Keep a small
    // thigh adjustment even after the knees have mostly straightened.
    update(pose,{
      glutes:hip*(1+.5*(1-hip)),
      hamstrings:hip-.63*Math.max(0,hip-1)**2,
      quads:knee+.14*hip,
    });
    return pose;
  };
}
