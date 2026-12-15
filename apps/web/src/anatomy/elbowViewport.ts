import type { Reach, Goal } from './HandTarget';
import { wristFlat } from './wristPath';
import { wristFixed } from './wristPose';
import { jointPixelRatio, jointRenderer } from './jointRenderer';
import * as T from 'three';
import { bindElbowInput } from './elbowInput';
import type { AttachmentGuide } from './attachmentGuide';
import { bounds, projectedPath, type JointPath } from './jointPath';
import type { MotionClip } from './motion';
import { visiblePoint } from './MeshPin';

export type Direction = 'flex' | 'extend';
export type View = 'side' | 'back' | 'oblique' | 'joint';
type XY = {x:number; y:number};
export type Overlay = {
  reach?:{zone:string; tip:XY; goal:XY; avoid?:string};
  pin?:(XY & {left:boolean}); outside:boolean; wrist:XY; pivot:XY; track:string; flex:string; extend:string;
  ticks:(XY & {value:number})[]; labelTicks:boolean;
  guide:XY[]; insertion?:XY[]; focus?:number; flat:boolean; covered:boolean; moving:boolean;
};
type ViewerState = { previewOnly?:boolean; reach?:Reach; guide?:AttachmentGuide; degrees:number; id:string; fade:boolean; preview:Direction | null };
type Events = {
  goal:(value:Goal)=>void;
  change:(degrees:number)=>void; pick:(id:string)=>void; hint:()=>void;
  overlay:(o:Overlay)=>void; lost:()=>void;
};

function surface(clip: Pick<MotionClip,'structures'>, pose: JointPath, id:string, degrees:number) {
  const info = clip.structures.find(s => s.id === id)!;
  const geometry = new T.BufferGeometry();
  const vertices = new Float32Array(info.count * 3);
  pose.write(id, degrees, vertices);
  geometry.setAttribute('position', new T.BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage));
  geometry.setIndex(info.indices);
  geometry.computeVertexNormals();
  return geometry;
}

export type JointView = {yaw:number; pitch:number; offset:T.Vector3; zoom:number; closeUp:boolean; focus?:{id:string; end:number; insertion:boolean}};
export function elbowViewport(host: HTMLElement, clip: Pick<MotionClip,'structures'>, pose: JointPath, initial:ViewerState, events: Events, previous?:JointView, index:0|1=0) {
  const kind = 'kind' in pose ? pose.kind : undefined;
  const turn = kind==='turn';
  const hand = kind==='deviation' || 'limit' in pose;
  const {min,max} = bounds(pose);
  const handle = (degrees:number)=>'handleAt' in pose ? pose.handleAt(degrees) : pose.rotate(pose.wrist,degrees);
  const scene = new T.Scene();
  const renderer = jointRenderer();
  const cpu=renderer.domElement.dataset.render==='cpu';
  renderer.domElement.setAttribute('aria-label',hand ? '오른쪽 손목과 아래팔' : turn ? '오른쪽 아래팔 회전' : index ? '오른쪽 팔꿈치와 엄지가 위에 가까운 아래팔' : '오른쪽 팔꿈치와 손바닥을 위로 향한 아래팔');
  host.prepend(renderer.domElement);
  const camera = new T.OrthographicCamera(-1,1,1,-1,1,5000);
  const key = new T.DirectionalLight(0xfffbf5,2.85);
  const rim = new T.DirectionalLight(0xeaf6ff,1.15);
  scene.add(key, rim, new T.HemisphereLight(0xffffff,0x897770,1.05));
  const meshes = clip.structures.map(({id,layer}) => {
    const mesh = new T.Mesh(surface(clip,pose,id,initial.degrees),
      new T.MeshStandardMaterial({side:T.DoubleSide, roughness:.75}));
    mesh.name = id;
    mesh.userData.base = layer === 'bones' ? 0xe5d6b9 : layer === 'deep' ? 0x9d4a45 : 0xc35d51;
    scene.add(mesh);
    return mesh;
  });
  const fixed = hand ? wristFixed : new Set(['FJ3384','FJ3362','FJ3368',...(turn ? ['FJ3391'] : [])]);
  // Only the two end poses of the moving bones share this camera.
  const ghosts = (initial.reach ? [] : [min,max]).map(deg => {
    const material = new T.MeshLambertMaterial({ color:0x568780, transparent:true, depthWrite:false });
    const group = new T.Group();
    for (const {id,layer} of clip.structures) {
      if (layer === 'bones' && !fixed.has(id))
        group.add(new T.Mesh(surface(clip,pose,id,deg),material));
    }
    scene.add(group);
    return {deg,group,material};
  });
  const boundary:T.Vector3[]=[];
  if (initial.reach) {
    const {tipAt}=initial.reach.pose;
    for (let e=0;e<=75;e++) boundary.push(tipAt(e,0));
    for (let w=1;w<=26;w++) boundary.push(tipAt(75,w));
    for (let e=74;e>=0;e--) boundary.push(tipAt(e,26));
    for (let w=25;w>0;w--) boundary.push(tipAt(0,w));
  }
  let wristAngle:number|undefined;
  let state = initial, rendered = initial.degrees, dragging = false, pending = 0;
  let yaw = 0, pitch = 0, width = 1, height = 1;
  let closeUp = false;
  function jointZoom() {
    // Leave room for the wrist control along the full arc on narrow screens.
    if (hand) return Math.min(2.55,Math.min(width,height)*camera.top*2/height/345);
    return Math.min(2.55, Math.min(width,height) * camera.top * 2 / height / 485);
  }
  const target = pose.pivot.clone();
  let flat = false;
  function align() {
    const direction = new T.Vector3(-Math.cos(yaw)*Math.cos(pitch), Math.sin(pitch), Math.sin(yaw)*Math.cos(pitch));
    camera.position.copy(target).addScaledVector(direction,1800);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    key.position.set(.65,.9,1).applyQuaternion(camera.quaternion);
    rim.position.set(-1,.45,-.45).applyQuaternion(camera.quaternion);
    camera.updateProjectionMatrix();
    flat = 'kind' in pose ? !projectedPath(pose,camera,width,height) :
      'limit' in pose ? wristFlat(pose,camera) : Math.abs(camera.getWorldDirection(new T.Vector3()).x)<.24;
  }
  function project(point:T.Vector3):XY {
    const p = point.clone().project(camera);
    return {x:(p.x+1)*width/2, y:(1-p.y)*height/2};
  }
  function arc(radius:number, from:number, to:number) {

    return Array.from({length:25}, (_,n) => {
      const p = project(pose.pivot.clone().lerp(handle(from+(to-from)*n/24),radius));
      return (n ? 'L' : 'M')+p.x.toFixed(2)+' '+p.y.toFixed(2);
    }).join(' ');
  }
  // Extend the direction indicators beyond the touch target on short arcs.
  function turnArrow(degree:number, sign:number) {
    const p=project(handle(degree)), a=project(handle(min)), b=project(handle(max));
    const dir=new T.Vector2(b.x-a.x,b.y-a.y).normalize().multiplyScalar(sign);
    return 'M'+(p.x+dir.x*30)+' '+(p.y+dir.y*30)+' l'+(dir.x*34)+' '+(dir.y*34);
  }
  let focus:number|undefined;
  const onInsertion=()=>focus===1 && !!state.guide?.insertion;
  const canDrag=()=>focus===undefined && yaw===0 && pitch===0 && !closeUp;
  function visibleGoal(reach:Reach) {
    const goalPoint=project(new T.Vector3(0,reach.goal.y,reach.goal.z));
    if (goalPoint.x<17.99 || goalPoint.y<17.99 || goalPoint.x>width-17.99 || goalPoint.y>height-17.99) return;
    return goalPoint;
  }
  function goalOverlay(reach:Reach) {
    const goalPoint=visibleGoal(reach);
    if (!goalPoint) return;
    const {result}=reach;
    const zone=boundary.map((p,i)=>{
      const {x,y}=project(p);
      return (i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2);
    }).join('')+'Z';
    const avoid=goalPoint.y>132 ? undefined : goalPoint.x<160 ? 'reading' :
      goalPoint.x>width-90 ? 'zoom' : undefined;
    return {zone,tip:project(result.tip),goal:goalPoint,avoid};
  }
  function draw() {
    pending = 0;
    const {degrees,id,fade,preview,reach} = state;
    for (const mesh of meshes) {
      if ((rendered !== degrees || wristAngle!==reach?.result.wrist) && !fixed.has(mesh.name)) {
        const position = mesh.geometry.getAttribute('position');
        if (reach) reach.pose.write(mesh.name,degrees,reach.result.wrist,position.array as Float32Array);
        else pose.write(mesh.name,degrees,position.array as Float32Array);
        position.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
        mesh.geometry.computeBoundingSphere();
      }
      const selected = mesh.name === id;
      const partner=focus===undefined ? undefined : state.guide?.partners[focus];
      const dim = !selected && (fade || (partner!==undefined && mesh.name!==partner));
      mesh.material.color.setHex(selected ? 0x07887b : mesh.userData.base);
      mesh.material.transparent = dim;
      mesh.material.depthWrite = !dim;
      mesh.material.opacity = dim ? (partner && !fade ? .06 : .15) : 1;
    }
    const selected = meshes.find(m=>m.name===id);
    const positions=selected?.geometry.getAttribute('position');
    if (positions && focus!==undefined && state.guide) {
      const indices=state.guide.indices;
      target.fromBufferAttribute(positions,focus===0 ? indices[0] : indices[indices.length-1]);
      align();
    }
    rendered = degrees;
    wristAngle=reach?.result.wrist;
    for (const {group,deg,material} of ghosts) {
      group.visible = ((!state.previewOnly && focus===undefined) || !!preview) && !dragging && Math.abs(deg-degrees) > .01 && (!preview || (preview === 'flex') === (deg === max));
      material.opacity = preview ? .42 : .20;
    }
    renderer.render(scene,camera);
    const guide=positions && state.guide ? state.guide.indices.map(i=>project(new T.Vector3().fromBufferAttribute(positions,i))) : [];
    const visible=selected && !dragging && (!fade || state.previewOnly)
      ? visiblePoint(selected,camera,meshes) : null;
    const point=visible && state.previewOnly && !reach && !kind && !state.guide && !preview
      ? project(visible) : null;
    // Narrow screens already show the name directly under the model. Never
    // draw a leader to a hidden surface or across the wrist control.
    const wrist=project(handle(degrees));
    const pin=point && width>=550 && point.y>=126 && point.y<=height-32 &&
      Math.min(point.x,width-point.x)>215 && Math.abs(point.y-wrist.y)>46
      ? {...point,left:point.x < Math.min(width*.5,wrist.x)} : undefined;
    const padding=(max-min)*.1;
    const radius=1.95;
    events.overlay({
      guide,focus,
      insertion:positions && focus===1 ? state.guide?.insertion?.map(i=>project(new T.Vector3().fromBufferAttribute(positions,i))) : undefined,
      reach:reach && canDrag() ? goalOverlay(reach) : undefined,
      wrist, pin, pivot:project(pose.pivot),
      outside:Math.min(wrist.x,wrist.y,width-wrist.x,height-wrist.y)<24,
      track:arc(1,min,max),
      // Measure on the actual path, not halfway along its screen projection.
      // Use neutral as reference for the two-sided wrist paths.
      ticks:[min,min<0 ? 0 : (min+max)/2,max].map(value=>({...project(handle(value)),value})),
      labelTicks:!kind && !hand && canDrag() && camera.zoom===1 && height>=230,
      flex:turn ? turnArrow(degrees,1) : kind ? arc(radius,Math.min((min+max)/2,degrees+padding),max) : hand ? arc(1.82,Math.min(5,degrees+3),max) : arc(.65,Math.min(53,degrees+5),73),
      extend:turn ? turnArrow(degrees,-1) : kind ? arc(radius,Math.max((min+max)/2,degrees-padding),min) : hand ? arc(1.82,Math.max(-5,degrees-3),min) : arc(.65,Math.max(22,degrees-5),2), flat, moving:dragging,
      covered: !!selected && !dragging && !fade && !visible,
    });
  }
  function schedule() { if (!pending) pending = requestAnimationFrame(draw); }
  function view(preset: View) {
    focus=undefined;
    pitch = 0;
    yaw = preset === 'back' ? -Math.PI/2 : preset === 'oblique' ? .66 : 0;
    target.copy(pose.pivot);
    closeUp = preset === 'joint';
    if (turn) {
      yaw=preset==='back' ? -Math.PI/2 : preset==='oblique' ? .52 : .92;
      pitch=preset==='back' ? 0 : preset==='oblique' ? -.16 : .26;
      target.add(new T.Vector3(0,closeUp?20:177,0));
    } else if (kind==='deviation') {
      yaw=preset==='back' ? -Math.PI/2 : preset==='oblique' ? .85 : Math.PI/2;
      target.add(new T.Vector3(0,closeUp?-55:45,18));
    } else if (hand) target.add(new T.Vector3(0,closeUp?-55:45,18));
    else if (closeUp) target.lerp(handle(37.5),.37);
    else if (initial.reach) target.add(new T.Vector3(0,-18,155));
    else target.add(new T.Vector3(0,-32,110));
    camera.zoom = closeUp ? jointZoom() : 1;
    if (preset==='side' && state.reach) {
      const {y,z}=state.reach.goal;
      camera.zoom=Math.min(1, (camera.right*(1-48/width))/Math.abs(z-target.z),
        (camera.top*(1-48/height))/Math.abs(y-target.y));
    }
    align(); schedule();
  }
  // Track the same material point even across the full elbow arc.
  function inspect(end:number) {
    if (!state.guide) return;
    focus=end;
    closeUp=false;
    if (onInsertion()) {
      // Both reference surfaces must be legible from the same direction.
      yaw=-Math.PI+.36;
      pitch=-.22;
      camera.zoom=14;
    } else camera.zoom=4;
    align(); schedule();
  }
  function zoom(factor:number) {
    closeUp = false;
    camera.zoom = T.MathUtils.clamp(camera.zoom*factor,.65,onInsertion() ? 25 : 4);
    align(); schedule();
  }
  function resolution() {
    const ratio=jointPixelRatio(cpu,dragging,window.devicePixelRatio,width,height);
    renderer.setDrawingBufferSize(width,height,ratio);
  }
  function resize() {
    width = host.clientWidth; height = host.clientHeight;
    if (!width || !height) return;
    const scale = initial.reach ? Math.max(985/height,720/width) : turn ? Math.max(910/height,490/width) : hand ? Math.max(560/height,395/width) : Math.max(865/height, 706/width);
    camera.left = -width*scale/2; camera.right = -camera.left;
    camera.top = height*scale/2; camera.bottom = -camera.top;
    if (closeUp) camera.zoom = jointZoom();
    resolution();
    align(); schedule();
  }
  const input = bindElbowInput(host,{
    goalDrag:initial.reach ? (origin,place)=>{
      if (!canDrag() || !state.reach || !visibleGoal(state.reach)) return null;
      const scale=2*camera.top/height/camera.zoom;
      const {y,z}=place ? {y:target.y-(place.y-height/2)*scale,z:target.z+(place.x-width/2)*scale} : state.reach.goal;
      if (place) events.goal({y,z});
      const anchor=project(new T.Vector3(0,y,z));
      return p=>{
        const dx=T.MathUtils.clamp(p.x-origin.x,18-anchor.x,width-18-anchor.x);
        const dy=T.MathUtils.clamp(p.y-origin.y,18-anchor.y,height-18-anchor.y);
        events.goal({y:y-dy*scale,z:z+dx*scale});
      };
    } : undefined,
    camera,pose,angle:()=>state.degrees, pick:events.pick,
    // A moving camera invalidates the original grab plane. In close-up
    // use the dedicated slider and reserve the entire canvas for orbit.
    get meshes() { return focus===undefined ? meshes : []; },
    setAngle:events.change, sideHint:events.hint,
    dragging(value) {
      dragging = value;
      // Keep the original vertices and pointer coordinates. Limit only
      // the transient framebuffer while the hand is in motion.
      resolution();
      schedule();
    },
    rotate(dx,dy) {
      yaw -= dx*.009;
      pitch = T.MathUtils.clamp(pitch+dy*.009,-1.42,1.42);
      align(); schedule();
    }, zoom,
  });
  function lost(event:Event) { event.preventDefault(); events.lost(); }
  const lossEvent=renderer.domElement.dataset.render==='cpu' ? 'contextlost' : 'webglcontextlost';
  renderer.domElement.addEventListener(lossEvent,lost);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  // A saved close-up follows a landmark on the selected structure. A
  // different selection or hidden guide must not inherit its magnification.
  const landmark=previous?.focus;
  if (previous && (!landmark || (landmark.id===initial.id && initial.guide &&
      (!landmark.insertion || initial.guide.insertion)))) {
    focus=landmark?.end;
    yaw=previous.yaw; pitch=previous.pitch; closeUp=previous.closeUp;
    target.copy(pose.pivot).add(previous.offset);
    camera.zoom=closeUp ? jointZoom() : previous.zoom;
    align(); schedule();
  } else view('side');
  return {
    snapshot:():JointView=>({
      yaw,pitch,closeUp,offset:target.clone().sub(pose.pivot),zoom:camera.zoom,
      focus:focus===undefined ? undefined : {id:state.id,end:focus,insertion:onInsertion()},
    }),
    view, zoom, inspect, cpu:renderer.domElement.dataset.render==='cpu',
    update(next:ViewerState) {
      if (focus!==undefined && (!next.guide || next.id!==state.id)) view('side');
      state=next;
      schedule();
    },
    dispose() {
      input(); observer.disconnect(); cancelAnimationFrame(pending);
      renderer.domElement.removeEventListener(lossEvent,lost);
      scene.traverse(object => {
        if (object instanceof T.Mesh) object.geometry.dispose();
      });
      meshes.forEach(m=>m.material.dispose());
      ghosts.forEach(g=>g.material.dispose());
      renderer.dispose();
      if (renderer instanceof T.WebGLRenderer) renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
