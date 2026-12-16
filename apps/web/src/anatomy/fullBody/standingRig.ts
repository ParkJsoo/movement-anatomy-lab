import { MathUtils, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { bindSurface } from './bindSurface';
import type { Surface } from '../atlas';

// Local metres in the two pinned atlas GLBs. Display pivots fitted to their
// surfaces, not measured joint centres or a movement prescription.
const ankle = new Vector3(.070, -.013, .079);
const knee = new Vector3(.072, .3945, .0745);
const hip = new Vector3(.0872, .8115, .079);
export const shoulder = new Vector3(.163, 1.316, .076);
export const elbow = new Vector3(.211, 1.042, .072);
const neck = new Vector3(0, 1.403, .070);
const xAxis = new Vector3(1,0,0);
export const armAxis = elbow.clone().sub(shoulder).normalize();
const zAxis = new Vector3(0,0,1);
export const rad = Math.PI / 180;
const smooth = MathUtils.smoothstep;
export const atSide = (p:Vector3, side:number) => new Vector3(p.x * side, p.y, p.z);
export function standingBase(stance:number) {
  const spread = (p:Vector3) => p.clone().sub(hip).applyAxisAngle(zAxis, stance).add(hip);
  const wideAnkle = spread(ankle);
  const wideKnee = spread(knee);
  return (shin:number, thigh:number, trunk:number)=>{
    const foot = new Vector3(wideAnkle.x, ankle.y, ankle.z);
    const leg = wideKnee.clone().sub(wideAnkle).applyAxisAngle(xAxis, shin).add(foot);
    const pelvis = hip.clone().sub(wideKnee).applyAxisAngle(xAxis, thigh).add(leg);
    const torsoPoint = (p:Vector3) => p.clone().sub(hip).applyAxisAngle(xAxis,trunk).add(pelvis);
    return {shin,thigh,trunk,foot,leg,pelvis,upper:torsoPoint(shoulder),chin:torsoPoint(neck)};
  };
}

type Pose = ReturnType<ReturnType<typeof standingBase>> & {arm:number;lower:Vector3;head:number;deltoid:Vector3;deltoidSpread?:number};
type Setup = {
  stance:number;
  footPitch?:number;
  forearmPivot?:Vector3;
  chestWeight?:(x:number,y:number,z:number)=>number;
  // Fixed arm alignment relative to the shoulder, including axial rotation
  // and pronation. The common solver swings the aligned arm as one chain.
  alignArm:(side:number,upper:number,forearm:number)=>Matrix4;
};
type Shape = {glutes:number;hamstrings:number;quads:number};

export function legOrientation({userData:{area,layer}}:Mesh, pose:Pose) {
  if (layer!=='muscle' || (area!=='hip' && area!=='thigh')) return;
  return new Quaternion().setFromAxisAngle(xAxis,area==='thigh' ? pose.thigh : pose.trunk);
}

// Approximate proximal attachments on the atlas pelvis in rest coordinates.
const anchors = {
  '넙다리두갈래근 긴갈래':[new Vector3(-.063,.758,.043), new Vector3(.063,.760,.040)],
  '반막근':[new Vector3(-.036,.754,.062), new Vector3(.042,.752,.050)],
  '반힘줄근':[new Vector3(-.046,.758,.041), new Vector3(.052,.753,.051)],
};
type Anchor = keyof typeof anchors;
type Joint = 'foot'|'leg'|'pelvis'|'upper'|'lower'|'chin';
type Angle = 'shin'|'thigh'|'trunk'|'arm'|'head';
type Part = Pick<Surface,'area'|'layer'|'side'|'label'>;
const pivots = {foot:ankle,leg:knee,pelvis:hip,upper:shoulder,lower:elbow,chin:neck};

// Each point is rotated around a *shared* pivot. Blending the angle at the
// joint instead of averaging endpoint coordinates preserves the bend radius.
function bindPoint<T>(part:Part, p:Vector3, setup:Setup, add:(
  joint:Joint, a:Angle|null, b?:Angle, weight?:number, splay?:number, anchor?:Anchor
)=>T):T {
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
        if (setup.chestWeight && label.startsWith('큰가슴근')) return add('upper','trunk','arm',setup.chestWeight(x,y,z));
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
      if (setup.forearmPivot) {
        // Pronation carries the radial insertions around the ulna. The
        // triceps and brachialis stay on the ulnar side of the joint.
        if (label==='자뼈' || label==='팔꿈치근' || label==='위팔근' || label.startsWith('위팔세갈래근')) {
          return add('lower','arm');
        }
        if (label==='위팔두갈래근 긴갈래') return add('lower','arm',undefined,1-smooth(y,1,1.03));
        if (label==='원엎침근 위팔갈래' || label==='노쪽손목굽힘근') {
          return add('lower','arm',undefined,1-smooth(y,.95,1.04));
        }
      }
      if (label==='위팔근' || label==='원엎침근 위팔갈래') {
        return add('lower','arm',undefined,1-smooth(y,1.025,1.053));
      }
      return add('lower','arm',undefined,bone ? 1 : 1-smooth(y,1.011,1.067));
    case 'wrist-hand': return add('lower','arm',undefined,1);
  }
  return add('pelvis','trunk');
}

// A palette entry is shared across surfaces with the same two joint weights.
function transform({stance,alignArm,forearmPivot,footPitch=0}:Setup, side:number, joint:Joint, a:Angle|null, b:Angle|undefined, weight:number, splay:number, lift:string, anchor?:Anchor) {
  const rest = atSide(joint==='lower' && forearmPivot ? forearmPivot : pivots[joint],side);
  const offset = anchor && anchors[anchor][side<0 ? 0 : 1].clone().sub(rest);
  const shift = new Vector3();
  const alignment = joint==='upper' ? alignArm(side,b==='arm' ? weight : 1,0)
    : joint==='lower' ? alignArm(side,1,weight) : undefined;
  const rotation = new Matrix4();
  const target = new Vector3(), pivot = new Vector3();
  const spread = new Matrix4().makeRotationZ(side * stance * splay);
  return {rotation, update(pose:Pose) {
    const start = a ? pose[a] : footPitch;
    const angle = b ? start + (pose[b]-start)*weight : start;
    rotation.makeRotationX(angle);
    if (alignment) rotation.multiply(alignment);
    if (splay) rotation.multiply(spread);
    target.copy(pose[joint]);
    target.x *= side;
    // Route the deltoid over the humeral head as the arm rises.
    if (lift) {
      const arc = Math.sin(Math.PI*weight);
      target.addScaledVector(pose.deltoid,arc);
      if (pose.deltoidSpread) target.x += side*pose.deltoidSpread*arc*(lift==='어깨세모근 봉우리부분' ? 1 : -.1);
    }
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

function bindMesh(mesh:Mesh, palette:Palette, setup:Setup) {
  const part = mesh.userData as Part;
  const side = part.side==='right' ? -1 : 1;
  const rigid = part.layer==='bone' || part.layer==='disc';
  const lift = part.label.startsWith('어깨세모근') ? part.label : '';
  const steps = 32;
  const update = bindSurface(mesh,{
    rigid,
    offset: part.area==='hip' || part.area==='thigh' ? point=>muscleShape(part.label,side,point) : undefined,
    sample:point=>bindPoint(part,point,setup,(joint,a,b,w=0,s=0,anchor)=>{
      // Adjacent angular samples share matrices across meshes and vertices.
      function sample(weight:number) {
        const splay = joint==='foot' && b==='shin' ? weight
          : joint==='pelvis' && b==='trunk' ? 1-weight : s;
        const key = [side,joint,a,b,weight,splay,lift,anchor].join('/');
        let entry = palette.get(key);
        if (!entry) {
          entry = transform(setup,side,joint,a,b,weight,splay,lift,anchor);
          palette.set(key,entry);
        }
        return entry.rotation;
      }
      const t = w*steps;
      const lower = rigid ? t : Math.floor(t);
      const start = sample(lower/steps);
      return rigid ? {start} : {start,end:sample(Math.min(1,(lower+1)/steps)),mix:t-lower};
    }),
  });
  const key = part.label==='큰볼기근' ? 'glutes' : Object.hasOwn(anchors,part.label) ? 'hamstrings' : 'quads';
  return (shape:Shape)=>update(shape[key]);
}

export function bindStanding(meshes:Mesh[],setup:Setup) {
  const palette:Palette = new Map();
  const apply = meshes.map(m=>bindMesh(m,palette,setup));
  return (pose:Pose,shape:Shape) => {
    for (const entry of palette.values()) entry.update(pose);
    for (const update of apply) update(shape);
  };
}

// Work back from a supported pelvis instead of moving it relative to the
// feet. Bake the stationary leg pose once, leaving arm motion independent.
export function setLegSupport(meshes:Mesh[], stance:number, shin:number, thigh:number, footPitch:number) {
  const legs = meshes.filter(m=>['hip','thigh','knee','calf','ankle-foot'].includes(m.userData.area));
  const pose = standingBase(stance)(shin,thigh,0);
  const shift = hip.clone().sub(pose.pelvis);
  for (const point of [pose.foot,pose.leg,pose.pelvis]) point.add(shift);
  const apply = bindStanding(legs,{stance,footPitch,alignArm:()=>new Matrix4()});
  apply({...pose,arm:0,lower:elbow,head:0,deltoid:new Vector3()},
    {glutes:0,hamstrings:0,quads:(shin-thigh)/(99*rad)});
  return pose.foot;
}
