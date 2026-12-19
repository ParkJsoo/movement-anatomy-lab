import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import hashes from '../../../static-files.json';
import { assetGroup, digestOf, fetchAsset } from '../assetFetch';
import { bindTap } from '../bindTap';
import pull from '../fullBody/pullUp';
import { createRenderer } from '../webgl';
import { fibreField } from './fibres';
import { bindStudyShape } from './shape';
import { lighting, tissue } from './light';

const host=document.querySelector('article')!;
const status=document.querySelector<HTMLElement>('#status')!;
const play=document.querySelector<HTMLButtonElement>('#play')!;
const slider=document.querySelector<HTMLInputElement>('#phase')!;
const output=document.querySelector('output')!;
const pick=document.querySelector<HTMLButtonElement>('#pick')!;
const tint={disc:0x719ebd,muscle:0xb6665c,bone:0xe3d4bc,band:0xe8bf75};

async function load(name:keyof typeof hashes,limit:number,signal:AbortSignal) {
  const data=await fetchAsset('/'+name,signal,limit);
  if (await digestOf(data)!==hashes[name]) throw Error('모델 검증 실패');
  return (await new GLTFLoader().parseAsync(data,'')).scene;
}

async function start() {
  const renderer=createRenderer();
  const canvas=renderer.domElement;
  const world=new T.Scene(), model=new T.Group();
  const camera=new T.OrthographicCamera(-1,1,1,-1,1,9000);
  const controls=new OrbitControls(camera,canvas);
  controls.minZoom=.25;
  controls.maxZoom=12;
  const renderLit=lighting(renderer,camera);
  const parts=await assetGroup(new AbortController().signal,signal=>Promise.all([
    load('anatomy/body.glb',18_936_524,signal),
    load('anatomy/body-extra.glb',9_057_832,signal),
  ]));
  model.add(...parts);
  pull.addSurfaces?.(model);
  const meshes:T.Mesh[]=[];
  model.traverse(m=>{
    if (m instanceof T.Mesh) {
      meshes.push(m);
      m.geometry.computeVertexNormals();
      m.geometry.computeBoundingSphere();
    }
  });
  const key=new T.DirectionalLight(0xfff8eb,2.2),rim=new T.DirectionalLight(0xd8ecff,1.9);
  key.position.set(-3,5,6);
  rim.position.set(4,1,-3);
  model.scale.setScalar(1000);
  world.add(model,key,rim,new T.HemisphereLight(0xffffff,0x777e80,1.65));
  const rig=pull.bind(meshes);
  world.add(rig.decoration!);
  const red=tissue(), accent=tissue();
  accent.uniforms.accent.value=1;
  const ghost=new T.MeshBasicMaterial({color:0xcadbec,transparent:true,opacity:.085,depthWrite:false});
  const surfaces=meshes.map(mesh=>{
    const {layer,label}=mesh.userData;
    const muscle=layer==='muscle', lat=mesh.name.startsWith('latissimus-');
    const outer=lat || /^(등세모근|어깨세모근|큰가슴근)/.test(label);
    if (muscle) {
      mesh.geometry.setAttribute('fibre',fibreField(mesh));
    }
    const base=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.87,
      vertexColors:lat && mesh.geometry.hasAttribute('color')});
    const color=base.vertexColors ? 0xffffff : tint[layer as keyof typeof tint];
    return {mesh,base,color,muscle,outer};
  });
  const updateShape=bindStudyShape(meshes);
  let shaped=true;
  let mode='fibre', alternate=false, playing=false, dirty=true;
  let selected:T.Mesh|undefined;
  function paint() {
    renderer.setClearColor(mode==='base'?0xedf1ed:0x101a23);
    for (const {mesh,base,color,muscle,outer} of surfaces) {
      const active=mesh===selected;
      if (active && base.vertexColors) base.color.setRGB(.03,1.9,2.1);
      else base.color.setHex(active ? 0x098a87 : color);
      mesh.material=mode==='deep' && outer ? ghost :
        mode==='base' || !muscle ? base : active ? accent : red;
    }
    pick.hidden=!selected;
    pick.textContent=selected ? selected.userData.label+'　×' : '';
    dirty=true;
  }
  let phase=.25;
  function pose(value:number) {
    phase=value;
    slider.value=String(Math.round(value*1000));
    output.value=Math.round(value*100)+'%';
    rig.apply(value,alternate);
    if (shaped) updateShape(value,alternate);
    const origin=rig.placement!.origin;
    const delta=origin.clone().sub(model.position);
    model.position.copy(origin);
    controls.target.add(delta);
    camera.position.add(delta);
    dirty=true;
  }
  function view(id:string) {
    const target=controls.target.copy(model.position);
    target.add(new T.Vector3(id==='close' ? 101 : 0,id==='wide'?970:id==='close'?1290:1220,25));
    camera.position.copy(target).add(new T.Vector3(id==='angle'?2300:0,0,id==='front'?3400:-3400));
    camera.zoom=id==='wide' ? 0.32:id==='close'?2.08:1;
    camera.updateProjectionMatrix();
    controls.update();
    dirty=true;
  }
  function resize() {
    const w=host.clientWidth,h=host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(3_000_000/(w*h))));
    renderer.setSize(w,h);
    camera.top=Math.max(380,430*h/w);
    camera.bottom=-camera.top;
    camera.right=camera.top*w/h;
    camera.left=-camera.right;
    camera.updateProjectionMatrix();
    dirty=true;
  }
  function toggle(state:boolean) {
    playing=state;
    play.textContent=playing?'Ⅱ 정지':'▶ 재생';
  }
  function buttons(group:string,onClick:(id:string)=>void) {
    const items=document.querySelectorAll<HTMLButtonElement>('[data-'+group+']');
    items.forEach(item=>item.onclick=()=>{
      if (group!=='view') items.forEach(b=>b.setAttribute('aria-pressed',String(b===item)));
      onClick(item.dataset[group]!);
    });
  }
  buttons('shape',id=>{ shaped=id==='new'; pose(phase); });
  buttons('motion',id=>{ alternate=id==='scapula'; pose(phase); });
  buttons('mode',id=>{
    if ((mode==='deep') !== (id==='deep')) selected=undefined;
    mode=id;
    paint();
  });
  buttons('view',view);
  play.onclick=()=>toggle(!playing);
  slider.oninput=()=>{toggle(false);pose(slider.valueAsNumber/1000);};
  document.onvisibilitychange=()=>{if (document.hidden) toggle(false);};
  controls.addEventListener('change',()=>{dirty=true;});
  const ray=new T.Raycaster();
  bindTap(canvas,e=>{
    const box=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(2*(e.x-box.x)/box.width-1,1-2*(e.y-box.y)/box.height),camera);
    const hit=ray.intersectObjects(meshes.filter(m=>m.material!==ghost),false)[0]?.object as T.Mesh|undefined;
    selected=selected===hit ? undefined : hit;
    paint();
  });
  pick.onclick=()=>{selected=undefined;paint();};
  host.prepend(canvas);
  new ResizeObserver(resize).observe(host);
  resize();
  pose(phase);
  view('back');
  paint();
  let last=performance.now();
  let stopped=false;
  function frame(now:number) {
    if (stopped) return;
    if (playing) {
      const duration=(alternate?pull.comparison!:pull).durationMs;
      pose((phase+(now-last)/duration)%1);
    }
    last=now;
    if (dirty) {
      if (mode==='base') renderer.render(world,camera);
      else renderLit(world,mode==='deep');
      dirty=false;
    }
    requestAnimationFrame(next=>{
      try {frame(next);} catch {failure();}
    });
  }
  canvas.addEventListener('webglcontextlost',()=>{stopped=true;toggle(false);failure();});
  renderer.debug.onShaderError=()=>{throw Error('WebGL shader');};
  if (renderer.getContext().isContextLost()) throw Error('WebGL lost');
  frame(last);
  ready(true);
}

function ready(enabled:boolean) {
  status.hidden=enabled;
  document.querySelectorAll<HTMLButtonElement | HTMLInputElement>('main button:not(#info),input')
    .forEach(control=>{control.disabled=!enabled;});
}
function failure() {
  ready(false);
  status.textContent='표시할 수 없습니다. WebGL과 모델 파일을 확인하고 새로고침해 주세요.';
}
document.querySelector<HTMLButtonElement>('#info')!.onclick=()=>document.querySelector('dialog')!.showModal();
ready(false);
start().catch(failure);
