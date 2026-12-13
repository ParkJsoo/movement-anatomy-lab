import { wristFlat } from './wristPath';
import { wristFixed } from './wristPose';
import { jointRenderer } from './jointRenderer';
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
  wrist:XY; pivot:XY; track:string; flex:string; extend:string;
  guide:XY[]; focus?:number; flat:boolean; covered:boolean; moving:boolean;
};
type ViewerState = { guide?:AttachmentGuide; degrees:number; id:string; fade:boolean; preview:Direction | null };
type Events = {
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

export type JointView = {yaw:number; pitch:number; offset:T.Vector3; zoom:number; closeUp:boolean};
export function elbowViewport(host: HTMLElement, clip: Pick<MotionClip,'structures'>, pose: JointPath, initial:ViewerState, events: Events, previous?:JointView, index:0|1=0) {
  const kind = 'kind' in pose ? pose.kind : undefined;
  const turn = kind==='turn';
  const hand = kind==='deviation' || 'limit' in pose;
  const {min,max} = bounds(pose);
  const handle = (degrees:number)=>'handleAt' in pose ? pose.handleAt(degrees) : pose.rotate(pose.wrist,degrees);
  const scene = new T.Scene();
  const renderer = jointRenderer();
  const detail = Math.min(1.75,window.devicePixelRatio);
  renderer.setPixelRatio(detail);
  renderer.domElement.setAttribute('aria-label',hand ? '오른쪽 손목과 아래팔' : turn ? '오른쪽 아래팔 회전' : index ? '오른쪽 팔꿈치와 엄지가 위에 가까운 아래팔' : '오른쪽 팔꿈치와 손바닥을 위로 향한 아래팔');
  host.prepend(renderer.domElement);
  const camera = new T.OrthographicCamera(-1,1,1,-1,1,5000);
  const key = new T.DirectionalLight(0xfff9ec,2.2);
  const rim = new T.DirectionalLight(0xf0fbff,1.4);
  rim.position.set(300,500,-450);
  scene.add(key, rim, new T.HemisphereLight(0xffffff,0x8a7b76,1.7));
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
  const ghosts = [min,max].map(deg => {
    const material = new T.MeshLambertMaterial({ color:0x568780, transparent:true, depthWrite:false });
    const group = new T.Group();
    for (const {id,layer} of clip.structures) {
      if (layer === 'bones' && !fixed.has(id))
        group.add(new T.Mesh(surface(clip,pose,id,deg),material));
    }
    scene.add(group);
    return {deg,group,material};
  });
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
    key.position.copy(direction).multiplyScalar(500).add(new T.Vector3(0,420,290));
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
  function draw() {
    pending = 0;
    const {degrees,id,fade,preview} = state;
    for (const mesh of meshes) {
      if (rendered !== degrees && !fixed.has(mesh.name)) {
        const position = mesh.geometry.getAttribute('position');
        pose.write(mesh.name,degrees,position.array as Float32Array);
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
    const selected = meshes.find(m=>m.name===id)!;
    const positions=selected.geometry.getAttribute('position');
    if (focus!==undefined && state.guide) {
      const indices=state.guide.indices;
      target.fromBufferAttribute(positions,focus===0 ? indices[0] : indices[indices.length-1]);
      align();
    }
    rendered = degrees;
    for (const {group,deg,material} of ghosts) {
      group.visible = (focus===undefined || !!preview) && !dragging && Math.abs(deg-degrees) > .01 && (!preview || (preview === 'flex') === (deg === max));
      material.opacity = preview ? .42 : .20;
    }
    renderer.render(scene,camera);
    const guide=state.guide?.indices.map(i=>project(new T.Vector3().fromBufferAttribute(positions,i))) ?? [];
    const padding=(max-min)*.1;
    const radius=1.95;
    events.overlay({
      guide,focus,
      wrist:project(handle(degrees)), pivot:project(pose.pivot),
      track:arc(1,min,max),
      flex:turn ? turnArrow(degrees,1) : kind ? arc(radius,Math.min((min+max)/2,degrees+padding),max) : hand ? arc(1.82,Math.min(5,degrees+3),max) : arc(.65,Math.min(53,degrees+5),73),
      extend:turn ? turnArrow(degrees,-1) : kind ? arc(radius,Math.max((min+max)/2,degrees-padding),min) : hand ? arc(1.82,Math.max(-5,degrees-3),min) : arc(.65,Math.max(22,degrees-5),2), flat, moving:dragging,
      covered: !dragging && !fade && !visiblePoint(selected,camera,meshes),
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
    else target.add(new T.Vector3(0,-32,110));
    camera.zoom = closeUp ? jointZoom() : 1;
    align(); schedule();
  }
  // Track the same material point even across the full elbow arc.
  function inspect(end:number) {
    if (!state.guide) return;
    focus=end;
    closeUp=false;
    camera.zoom=4;
    align(); schedule();
  }
  function zoom(factor:number) {
    closeUp = false;
    camera.zoom = T.MathUtils.clamp(camera.zoom*factor,.65,4);
    align(); schedule();
  }
  function resize() {
    width = host.clientWidth; height = host.clientHeight;
    if (!width || !height) return;
    const scale = turn ? Math.max(910/height,490/width) : hand ? Math.max(560/height,395/width) : Math.max(865/height, 706/width);
    camera.left = -width*scale/2; camera.right = -camera.left;
    camera.top = height*scale/2; camera.bottom = -camera.top;
    if (closeUp) camera.zoom = jointZoom();
    renderer.setSize(width,height);
    align(); schedule();
  }
  const input = bindElbowInput(host,{
    camera,pose,angle:()=>state.degrees, pick:events.pick,
    // A moving camera invalidates the original grab plane. In close-up
    // use the dedicated slider and reserve the entire canvas for orbit.
    get meshes() { return focus===undefined ? meshes : []; },
    setAngle:events.change, sideHint:events.hint,
    dragging(value) {
      dragging = value;
      // Keep the original vertices and pointer coordinates. Limit only
      // the transient framebuffer while the hand is in motion.
      renderer.setPixelRatio(value ? Math.min(detail,560/Math.max(width,height)) : detail);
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
  if (previous) {
    yaw=previous.yaw; pitch=previous.pitch; closeUp=previous.closeUp;
    target.copy(pose.pivot).add(previous.offset);
    camera.zoom=closeUp ? jointZoom() : previous.zoom;
    align(); schedule();
  } else view('side');
  return {
    snapshot:():JointView|undefined=>focus!==undefined ? undefined : ({yaw,pitch,closeUp,offset:target.clone().sub(pose.pivot),zoom:camera.zoom}),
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
      if ('forceContextLoss' in renderer) renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
