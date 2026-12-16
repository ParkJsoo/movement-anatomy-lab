import { Box3, MathUtils, Matrix4, Mesh, Vector3 } from 'three';
import type { Surface } from './atlas';

// Local metres in the two pinned atlas GLBs. Display pivots fitted to their
// surfaces, not measured joint centres or a prescription for a squat.
const ankle = new Vector3(.070, -.013, .079);
const knee = new Vector3(.072, .3945, .0745);
const hip = new Vector3(.0872, .8115, .079);
const shoulder = new Vector3(.163, 1.316, .076);
const elbow = new Vector3(.211, 1.042, .072);
const neck = new Vector3(0, 1.403, .070);
const xAxis = new Vector3(1,0,0);
const armAxis = elbow.clone().sub(shoulder).normalize();
const zAxis = new Vector3(0,0,1);
const rad = Math.PI / 180;
const smooth = MathUtils.smoothstep;
const atSide = (p:Vector3, side:number) => new Vector3(p.x * side, p.y, p.z);
const stance = 5 * rad;
const spread = (p:Vector3) => p.clone().sub(hip).applyAxisAngle(zAxis, stance).add(hip);
const wideAnkle = spread(ankle);
const wideKnee = spread(knee);

export function squatDepth(phase:number) {
  return (1 - Math.cos(2 * Math.PI * MathUtils.clamp(phase,0,1))) / 2;
}

export function squatPose(depth:number) {
  const t = MathUtils.clamp(depth,0,1);
  const shin = 32 * rad * t;
  const thigh = -67 * rad * t;
  const trunk = 31 * rad * t;
  const foot = new Vector3(wideAnkle.x, ankle.y, ankle.z);
  const leg = wideKnee.clone().sub(wideAnkle).applyAxisAngle(xAxis, shin).add(foot);
  const pelvis = hip.clone().sub(wideKnee).applyAxisAngle(xAxis, thigh).add(leg);
  const torsoPoint = (p:Vector3) => p.clone().sub(hip).applyAxisAngle(xAxis,trunk).add(pelvis);
  // Raise the arms early to clear the thighs; keep the head more upright.
  const arm = -(12 + 79 * (1 - (1-t)**2)) * rad;
  const upper = torsoPoint(shoulder);
  const lower = elbow.clone().sub(shoulder).applyAxisAngle(xAxis,arm).add(upper);
  return {
    foot, leg, pelvis, upper, lower, chin:torsoPoint(neck),
    shin, thigh, trunk, arm, turn:90*rad, forearm:arm, head:trunk * .32,
  };
}

// The pelvis descends nonlinearly even when the joint angles change linearly.
const top = squatPose(0).pelvis.y;
export const squatTravel = top-squatPose(1).pelvis.y;
export function dragDepth(depth:number, displacement:number) {
  if (!displacement) return depth;
  const target = squatPose(depth).pelvis.y - displacement*squatTravel;
  if (target>=top) return 0;
  if (target<=top-squatTravel) return 1;
  let low = 0, high = 1;
  for (let i=0;i<14;i++) {
    const mid = (low+high)/2;
    if (squatPose(mid).pelvis.y>target) low=mid;
    else high=mid;
  }
  return (low+high)/2;
}

type Pose = ReturnType<typeof squatPose>;
// Approximate proximal attachments on the atlas pelvis in rest coordinates.
const anchors = {
  '넙다리두갈래근 긴갈래':[new Vector3(-.063,.758,.043), new Vector3(.063,.760,.040)],
  '반막근':[new Vector3(-.036,.754,.062), new Vector3(.042,.752,.050)],
  '반힘줄근':[new Vector3(-.046,.758,.041), new Vector3(.052,.753,.051)],
};
type Anchor = keyof typeof anchors;
type Joint = 'foot'|'leg'|'pelvis'|'upper'|'lower'|'chin';
type Angle = 'shin'|'thigh'|'trunk'|'arm'|'forearm'|'head';
type Part = Pick<Surface,'area'|'layer'|'side'|'label'>;
const pivots = {foot:ankle,leg:knee,pelvis:hip,upper:shoulder,lower:elbow,chin:neck};

// Each point is rotated around a *shared* pivot. Blending the angle at the
// joint instead of averaging endpoint coordinates preserves the bend radius.
function bindPoint(part:Part, p:Vector3, add:(
  joint:Joint, a:Angle|null, b?:Angle, weight?:number, splay?:number, anchor?:Anchor
)=>void) {
  const {area,layer,label} = part;
  const {y,z} = p;
  const x = Math.abs(p.x);
  const bone = layer==='bone';
  switch (area) {
    case 'ankle-foot':
      if (layer!=='band') return add('foot',null);
      return add('foot',null,'shin',smooth(y,-.025,.125), smooth(y,-.025,.125));
    case 'calf':
      if (bone) return add('foot','shin',undefined,0,1);
      if (y < .12) return add('foot',null,'shin',smooth(y,0,.105),smooth(y,0,.105));
      return add('leg','shin','thigh',label.startsWith('장딴지근') ? smooth(y,.37,.43) : 0,1);
    case 'knee':
      return add('leg','shin','thigh',bone ? .5 : smooth(y,.38,.41),1);
    case 'thigh':
    case 'hip':
      if (bone) return area==='hip' ? add('pelvis','trunk') : add('pelvis','thigh',undefined,0,1);
      if (y>.52 && (label==='반막근' || label==='반힘줄근' || label==='넙다리두갈래근 긴갈래')) {
        return add('pelvis','thigh',undefined,smooth(y,.52,.745),1,label);
      }
      if (y < .565) {
        const front = smooth(z,.065,.108);
        const bend = smooth(y,.25,.52);
        // The quadriceps wrap over the patella rather than folding behind it.
        return add('leg','shin','thigh',bend + front * (.5 - smooth(.38,.25,.52)) *
          (1-smooth(Math.abs(y-.38),0,.13)),1);
      }
      {
        const wide = label.includes('넓은근');
        const weight = wide ? 0 : label==='넙다리곧은근' ? smooth(y,.78,.87)
          : label==='큰볼기근' ? MathUtils.clamp((y-.696)/.206,0,1) : smooth(y,.62,.925);
        return add('pelvis','thigh','trunk',weight,1-weight);
      }
    case 'head': return add('chin','head');
    case 'neck': return add('chin','trunk','head',smooth(y,1.35,1.465));
    case 'upper-back':
      if (label.startsWith('등세모근')) return add('chin','trunk','head',smooth(y,1.35,1.465));
      break;
    case 'chest':
    case 'shoulder':
      if (label==='어깨올림근') return add('chin','trunk','head',smooth(y,1.35,1.465));
      if (!bone && (area==='shoulder' || label.startsWith('큰가슴근'))) {
        const w = label==='어깨세모근 빗장부분' ? Math.max(1-smooth(y,1.257,1.3),smooth(x+z,.24,.30))
          : label==='어깨밑근' ? smooth(x+z,.225,.251)
          : label==='어깨세모근 가시부분' ? MathUtils.clamp((x-y+1.164)/.085,0,1)
          : label==='작은원근' ? MathUtils.clamp((x+z-.206)/.044,0,1)
          : label.startsWith('어깨세모근') ? Math.max(1-smooth(y,1.289,1.343),smooth(x+z,.24,.30))
          : smooth(x,.10,.17)*smooth(y,1.145,1.23);
        return add('upper','trunk','arm',w);
      }
      break;
    case 'upper-arm':
      if (label==='위팔세갈래근 긴갈래' && y>1.115) return add('upper','trunk','arm',1-smooth(y,1.115,1.269));
      if (label==='위팔두갈래근 긴갈래' && y>1.23) return add('upper','trunk','arm',smooth(x,.14,.16));
      if (label==='위팔두갈래근 짧은갈래' && y>1.23) return add('upper','trunk','arm',1-smooth(y,1.288,1.316));
      if (label==='부리위팔근' && y>1.20) return add('upper','trunk','arm',1-smooth(y,1.21,1.301));
      if (!bone && y>1.23) return add('upper','trunk','arm',1-smooth(y,1.305,1.34));
      if (bone) return add('upper','arm');
      // Fall through to the elbow blend for the distal muscle ends.
    case 'elbow':
    case 'forearm':
      if (label==='위팔근' || label==='원엎침근 위팔갈래') {
        return add('lower','arm','forearm',1-smooth(y,1.025,1.053));
      }
      return add('lower','arm','forearm',bone ? 1 : 1-smooth(y,1.011,1.067));
    case 'wrist-hand': return add('lower','forearm');
  }
  return add('pelvis','trunk');
}

// A palette entry is shared across surfaces with the same two joint weights.
function transform(side:number, joint:Joint, a:Angle|null, b:Angle|undefined, weight:number, splay:number, lift:boolean, anchor?:Anchor) {
  const rest = atSide(pivots[joint],side);
  const offset = anchor && anchors[anchor][side<0 ? 0 : 1].clone().sub(rest);
  const shift = new Vector3();
  const axis = atSide(armAxis,side);
  const rotation = new Matrix4(), temp = new Matrix4();
  const target = new Vector3(), pivot = new Vector3();
  const spread = new Matrix4().makeRotationZ(side * stance * splay);
  return {rotation, update(pose:Pose) {
    const start = a ? pose[a] : 0;
    const angle = b ? start + (pose[b]-start)*weight : start;
    rotation.makeRotationX(angle);
    // Turn about the humerus without moving the shoulder or elbow centres.
    if (joint==='upper' || joint==='lower') {
      const turn = pose.turn * side * (joint==='upper' && b==='arm' ? weight : 1);
      temp.makeRotationAxis(axis,turn);
      if (joint==='upper') rotation.multiply(temp);
      else rotation.makeRotationX(pose.arm).multiply(temp).multiply(temp.makeRotationX(angle-pose.arm));
    }
    if (splay) rotation.multiply(spread);
    target.copy(pose[joint]);
    target.x *= side;
    // Route the deltoid over the humeral head as the arm rises.
    if (lift) target.y += pose.trunk*.036*Math.sin(Math.PI*weight);
    // Slide the proximal hamstrings with the pelvis. Rotating the whole
    // muscle around the hip would pull its upper end away from the bone.
    if (offset) {
      shift.copy(offset).applyAxisAngle(xAxis,pose.trunk).sub(pivot.copy(offset).applyMatrix4(rotation));
      target.addScaledVector(shift,weight);
    }
    rotation.setPosition(target.sub(pivot.copy(rest).applyMatrix4(rotation)));
  }};
}

type Palette = Map<string,ReturnType<typeof transform>>;

// Offsets are in atlas rest space. Keep both ends fixed, redistribute the
// bend along the thigh, and taper the belly as the posterior surface stretches.
// Coefficients fit these meshes only. They do not encode force or activation.
function muscleShape(label:string,side:number,p:Vector3) {
  const {y,z} = p;
  const x = p.x*side;
  const zone = (a:number,b:number,c:number,d:number) => smooth(y,a,b)*(1-smooth(y,c,d));
  if (label==='큰볼기근') {
    const w = zone(.697,.766,.86,.902);
    return new Vector3((.086-x)*side*.105,0,(.028-z)*.21).multiplyScalar(w);
  }
  if (label==='반막근' || label==='반힘줄근' || label==='넙다리두갈래근 긴갈래') {
    const w = zone(.425,.595,.685,.745);
    const [cx,cz,k] = label==='반막근' ? [.039,.061,.115] : label==='반힘줄근' ? [.045,.040,.17] : [.094,.044,.165];
    return new Vector3((cx-x)*side,0,cz-z).multiplyScalar(k*w);
  }
  const rectus = label==='넙다리곧은근';
  const medial = label==='안쪽넓은근';
  const lateral = label==='가쪽넓은근';
  if (!rectus && !medial && !lateral && label!=='중간넓은근') return;
  const w = zone(.40,.535,.59,medial ? .705 : .753);
  const dx = lateral ? .001 : medial ? -.001 : -.003;
  const dz = rectus ? .005 : lateral ? .003 : .004;
  const narrow = (rectus ? .045 : medial ? .055 : .025)*w;
  const flatten = rectus ? .075*w : .055*w;
  const cx = lateral ? .132 : medial ? .070 : .11;
  const cz = rectus ? .135 : lateral ? .104 : .12;
  return new Vector3((dx*w+(cx-x)*(narrow+flatten))*side,-.019*w,dz*w+(cz-z)*(narrow-flatten));
}

function bindMesh(mesh:Mesh, palette:Palette) {
  const part = mesh.userData as Part;
  const side = part.side==='right' ? -1 : 1;
  const geometry = mesh.geometry;
  const pos = geometry.getAttribute('position');
  if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal');
  const point = new Vector3();
  const rigid = part.layer==='bone' || part.layer==='disc';
  if (rigid) geometry.computeBoundingSphere();
  // Cache a few angular samples per joint. Interpolating adjacent samples
  // keeps even very short edges continuous without one matrix per vertex.
  type Blend = {start:Matrix4; end:Matrix4; indices:number[]; amounts:number[]};
  const groups = new Map<Matrix4,Blend>();
  const lift = part.label.startsWith('어깨세모근');
  const offsets:Vector3[] = [];
  const steps = 32;
  for (let i=0; i<(rigid ? 1 : pos.count); i++) {
    if (rigid) point.copy(geometry.boundingSphere!.center);
    else point.fromBufferAttribute(pos,i);
    if (!rigid && (part.area==='hip' || part.area==='thigh')) {
      const delta = muscleShape(part.label,side,point);
      if (delta) offsets.push(delta);
    }
    bindPoint(part,point,(joint,a,b,w=0,s=0,anchor)=>{
      function sample(weight:number) {
        const splay = joint==='foot' && b==='shin' ? weight
          : joint==='pelvis' && b==='trunk' ? 1-weight : s;
        const key = [side,joint,a,b,weight,splay,lift,anchor].join('/');
        let entry = palette.get(key);
        if (!entry) {
          entry = transform(side,joint,a,b,weight,splay,lift,anchor);
          palette.set(key,entry);
        }
        return entry.rotation;
      }
      const t = w*steps;
      const lower = rigid ? t : Math.floor(t);
      const start = sample(lower/steps);
      let group = groups.get(start);
      if (!group) {
        group = {start,end:rigid ? start : sample(Math.min(1,(lower+1)/steps)),indices:[],amounts:[]};
        groups.set(start,group);
      }
      group.indices.push(i);
      group.amounts.push(t-lower);
    });
  }
  mesh.matrixAutoUpdate = false;
  if (groups.size===1) {
    const [group] = groups.values();
    if (group.amounts.every(w=>w===0)) return () => {
      mesh.matrix.copy(group.start);
      mesh.matrixWorldNeedsUpdate = true;
    };
  }
  // Keep both raycast bounds in the current pose, including while paused.
  const bounds = geometry.boundingBox = new Box3();
  geometry.computeBoundingSphere();
  const rest = pos.clone(), normals = normal.clone(), other = new Vector3();
  return (depth:number) => {
    // The gluteal surface starts stretching early during the hip bend.
    const shape = part.label==='큰볼기근' ? depth*(1+.5*(1-depth)) : depth;
    bounds.makeEmpty();
    for (const group of groups.values()) {
      for (let j=0; j<group.indices.length; j++) {
        const i = group.indices[j], w = group.amounts[j];
        point.fromBufferAttribute(rest,i);
        if (offsets.length) point.addScaledVector(offsets[i],shape);
        if (w) other.copy(point).applyMatrix4(group.end);
        point.applyMatrix4(group.start);
        if (w) point.lerp(other,w);
        pos.setXYZ(i,point.x,point.y,point.z);
        bounds.expandByPoint(point);
        if (!offsets.length) {
          point.fromBufferAttribute(normals,i).transformDirection(group.start);
          normal.setXYZ(i,point.x,point.y,point.z);
        }
      }
    }
    if (offsets.length) geometry.computeVertexNormals();
    pos.needsUpdate = normal.needsUpdate = true;
    bounds.expandByScalar(1e-6).getBoundingSphere(geometry.boundingSphere!);
  };
}

export function bindSquat(meshes:Mesh[]) {
  const palette:Palette = new Map();
  const apply = meshes.map(m=>bindMesh(m,palette));
  return (depth:number) => {
    depth = MathUtils.clamp(depth,0,1);
    const pose = squatPose(depth);
    for (const entry of palette.values()) entry.update(pose);
    for (const update of apply) update(depth);
    return pose;
  };
}
