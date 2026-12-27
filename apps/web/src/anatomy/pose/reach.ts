import { Matrix4, Vector2, Vector3 } from 'three';
import { jointCenter, localMatrix, opposite, setAngle, type Joint, type Pose } from './skeleton';

export function reachChain(end:Joint) {
  if (end.part!=='wrist' && end.part!=='ankle') return;
  const bend=end.part==='wrist'?end.parent!.parent!:end.parent!;
  return {bend,base:bend.parent!};
}

// A wrist or ankle handle moves the two upstream segments in the current
// view. Keep depth unconstrained and use the prior pose to break ties.
export function reach(pose:Pose,end:Joint,target:Vector2,project:(point:Vector3)=>Vector2,mirror=false,locked:readonly string[]=[]) {
  const chain=reachChain(end);
  if (!chain || !Number.isFinite(target.x+target.y)) return pose;
  const {base,bend}=chain;
  const parent=new Matrix4();
  for (let j=base.parent;j;j=j.parent) parent.premultiply(localMatrix(j,pose));
  const fixed=end.part==='wrist'?localMatrix(end.parent!,pose):new Matrix4();
  const tip=jointCenter(end,pose).clone().applyMatrix4(fixed);
  const controls:[Joint,number][]=[[bend,0],[base,0],[base,1]];
  const adjust=(q:Pose,j:Joint,i:number,v:number)=>locked.includes(j.id)?q:setAngle(q,j,i,v);
  let inertia=0;
  function loss(q:Pose) {
    const point=tip.clone().applyMatrix4(localMatrix(bend,q)).applyMatrix4(localMatrix(base,q)).applyMatrix4(parent);
    // Prefer nearby solutions for the same projection, especially side-on.
    const travel=controls.reduce((sum,[j,i])=>{
      const key=j.axes[i].key;
      return sum+((q[key]??0)-(pose[key]??0))**2;
    },0);
    return project(point).distanceToSquared(target)+inertia*travel;
  }
  let best=pose, distance=loss(best);
  // Large steps also escape the straight-limb singularity when the user
  // shortens a limb in front view. No unconstrained inverse trig at the limits.
  inertia=.4*Math.min(1,100/Math.max(1,distance));
  for (const step of [24,12,6,3,1]) {
    for(let pass=0;pass<6 && distance>1;pass++) {
      const start=distance;
      // Bend the knee while flexing the hip to shorten a straight leg in profile.
      if (end.part==='ankle') {
        for (const sign of [-1,1]) {
          const k=(best[bend.axes[0].key]??0)+2*sign*step;
          const h=(best[base.axes[1].key]??0)+sign*step;
          const candidate=adjust(adjust(best,bend,0,k),base,1,h);
          const d=loss(candidate);
          if (d<distance) { best=candidate; distance=d; }
        }
      }
      for (const [joint,i] of controls) {
        const current=best[joint.axes[i].key]??0;
        for (const sign of [-1,1]) {
          const next=current+sign*step;
          const candidate=adjust(best,joint,i,next);
          const d=loss(candidate);
          if (d<distance) { best=candidate; distance=d; }
        }
      }
      if (start===distance) break;
    }
  }
  if (mirror && best!==pose) {
    for (const [joint,i] of controls) if (!locked.includes(joint.id) && !locked.includes(opposite(joint).id)) best=setAngle(best,joint,i,best[joint.axes[i].key]??0,true);
  }
  return best;
}
