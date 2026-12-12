import { StillImage } from './StillImage';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { conditionShape } from './conditionShape';
import { stages, type Condition } from './conditions';
import { type Focus, type Surface } from './atlas';

interface Props {
  focus: Focus;
  condition?: Condition;
  frame?: number;
  resetView?: number;
  onFailure?: () => void;
  selected: string | null;
  visible: Set<string>;
  onLoad: (items: Surface[]) => void;
  onSelect: (item: Surface) => void;
}

const tint = { muscle: 0xb6665c, bone: 0xe3d4bc, band: 0xe8bf75 };

export function AtlasView(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const update = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const container = host.current!;
    const abort = new AbortController();
    const signal = abort.signal;
    let raf = 0;
    const cleanup: (() => void)[] = [];
    const fail = () => { if (!signal.aborted) { setStatus('error'); latest.current.onFailure?.(); } };
    async function mount() {
      const renderer = new THREE.WebGLRenderer({ antialias: true });
      const canvas = renderer.domElement;
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
      renderer.setClearColor(0xedf1ed);
      canvas.setAttribute('aria-label', latest.current.condition?.title ?? '전신 해부 지도. 목록에서도 구조를 선택할 수 있습니다.');
      canvas.setAttribute('role', 'img');
      container.appendChild(canvas);
      cleanup.push(() => { renderer.dispose(); canvas.remove(); });
      canvas.addEventListener('webglcontextlost', fail, { signal });
      const response = await fetch('/anatomy/body.glb', { signal });
      if (!response.ok) throw Error();
      const buffer = await response.arrayBuffer();
      const data = await new GLTFLoader().parseAsync(buffer, '');
      const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
      data.scene.traverse(item => { if (item instanceof THREE.Mesh) meshes.push(item); });
      const release = () => meshes.forEach(item => { item.geometry.dispose(); item.material.dispose(); });
      if (signal.aborted) { release(); return; }
      cleanup.push(release);
      const world = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1,1,1,-1,1,9000);
      const controls = new OrbitControls(camera, canvas);
      cleanup.push(() => controls.dispose());
      controls.minZoom = 0.2;
      controls.maxZoom = 30;
      const items = meshes.map(mesh => {
        mesh.material.dispose();
        mesh.geometry.computeVertexNormals();
        mesh.material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.87 });
        mesh.geometry.computeBoundingSphere();
        const { center, radius } = mesh.geometry.boundingSphere!;
        const fit = { center: center.clone().multiplyScalar(1000).toArray(), span: radius * 2300 };
        return { ...mesh.userData, id: mesh.name, fit } as Surface;
      });
      const light = new THREE.DirectionalLight(0xfff8eb, 2.2);
      light.position.set(-3,5,6);
      const rim = new THREE.DirectionalLight(0xd8ecff, 1.9);
      rim.position.set(4,1,-3);
      data.scene.scale.setScalar(1000);
      world.add(data.scene, light, rim, new THREE.HemisphereLight(0xffffff,0x777e80,1.65));
      const render = () => {
        if (!raf) raf = requestAnimationFrame(() => {
          raf = 0;
          if (!signal.aborted) renderer.render(world, camera);
        });
      };
      let focus: Focus | undefined;
      let guide: ReturnType<typeof conditionShape> | undefined;
      let topic: Condition | undefined;
      let previousFrame = -1;
      let resetView = latest.current.resetView;
      const biceps = meshes.find(mesh => mesh.name === 'FJ1478')!;
      const attribute = biceps.geometry.getAttribute('position');
      const initial = attribute.array.slice();
      const anchor = new THREE.Vector3(-140,1328,69);
      function liftAnchor(change: number) {
        const p = new THREE.Vector3();
        for (let i=0; i<attribute.count; i++) {
          p.fromArray(initial, i*3).multiplyScalar(1000);
          const weight = change*Math.exp(-((p.distanceTo(anchor)/13)**2));
          attribute.setXYZ(i,initial[i*3]-.0042*weight,initial[i*3+1]+.00495*weight,initial[i*3+2]+.0025*weight);
        }
        attribute.needsUpdate = true;
        biceps.geometry.computeVertexNormals();
      }
      cleanup.push(() => guide?.dispose());
      const size = () => {
        const w = container.clientWidth, h = container.clientHeight;
        if (!w || !h || !focus) return;
        const height = focus.span * Math.max(1, (focus.span > 1500 ? 0.39 : 1) * h / w);
        camera.right = height * w / h / 2; camera.left = -camera.right;
        camera.top = height / 2; camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
        renderer.setSize(w,h);
        render();
      };
      controls.addEventListener('change', render);
      update.current = () => {
        const { selected, visible } = latest.current;
        const { condition, frame = 0 } = latest.current;
        if (topic !== condition) {
          if (guide) { world.remove(guide.group); guide.dispose(); }
          if (topic?.id === 'slap') liftAnchor(0);
          topic = condition;
          previousFrame = -1;
          guide = topic ? conditionShape(topic.id) : undefined;
          if (guide) world.add(guide.group);
          focus = undefined;
        }
        if (resetView !== latest.current.resetView) {
          resetView = latest.current.resetView;
          previousFrame = -1;
        }
        const { zoom, change } = stages(frame);
        if (condition && guide && previousFrame !== frame) {
          const { target, direction, span, detail } = condition;
          if (previousFrame < 0 || stages(previousFrame).zoom !== zoom) {
            controls.target.fromArray(target);
            camera.position.fromArray(direction);
            if (condition.id === 'slap') camera.position.z += zoom * 1.15;
            if (condition.id === 'carpal') camera.position.lerp(new THREE.Vector3(-1,0,0.08), zoom);
            camera.position.normalize().multiplyScalar(3400).add(controls.target);
            camera.zoom = 1;
            focus = { center: target, span: span + (detail-span)*zoom };
            controls.update();
            size();
          }
          guide.update(change);
          if (condition.id === 'slap') liftAnchor(change);
          previousFrame = frame;
        } else if (!condition && latest.current.focus !== focus) {
          focus = latest.current.focus;
          controls.target.fromArray(focus.center);
          camera.position.copy(controls.target);
          camera.position.z += focus.back ? -3400 : 3400;
          camera.zoom = 1;
          controls.update();
          size();
        }
        meshes.forEach((mesh, i) => {
          const item = items[i];
          mesh.visible = visible.has(item.id) && !(topic?.id === 'slap' && item.id === 'FJ3368' && zoom === 1);
          const fade = topic?.id === 'carpal' ? (item.id === 'FJ1471' ? .8 : .76) :
            topic?.id === 'slap' && item.id === 'FJ3368' ? 1 : 0;
          mesh.material.opacity = 1-zoom*fade;
          const transparent = fade * zoom > 0;
          if (mesh.material.transparent !== transparent) {
            mesh.material.transparent = transparent;
            mesh.material.depthWrite = !transparent;
            mesh.material.needsUpdate = true;
          }
          mesh.material.color.setHex(item.id === selected ? 0x098a87 : tint[item.layer]);
        });
        render();
      };
      let down: { x: number; y: number; id: number } | undefined;
      canvas.addEventListener('pointerdown', e => {
        down = e.isPrimary ? { x: e.clientX, y: e.clientY, id: e.pointerId } : undefined;
      }, { signal });
      canvas.addEventListener('pointerup', e => {
        if (latest.current.condition || !down || down.id !== e.pointerId || Math.hypot(e.clientX-down.x,e.clientY-down.y)>5) return;
        down = undefined;
        const box = canvas.getBoundingClientRect();
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2((e.clientX-box.left)*2/box.width-1,1-(e.clientY-box.top)*2/box.height), camera);
        const hit = ray.intersectObjects(meshes.filter(mesh => mesh.visible), false)[0];
        const item = hit && items.find(s => s.id === hit.object.name);
        if (item) latest.current.onSelect(item);
      }, { signal });
      const resize = new ResizeObserver(size);
      resize.observe(container);
      cleanup.push(() => resize.disconnect());
      update.current();
      if (renderer.getContext().isContextLost()) { fail(); return; }
      latest.current.onLoad(items);
      setStatus('ready');
    }
    mount().catch(fail);
    return () => {
      abort.abort();
      update.current = null;
      cleanup.reverse().forEach(dispose => dispose());
      cancelAnimationFrame(raf);
    };
  }, [attempt]);
  useEffect(() => { update.current?.(); }, [props.focus,props.selected,props.visible,props.condition,props.frame,props.resetView]);
  return <div className="atlas-stage">
    <div ref={host} hidden={status === 'error'} className="atlas-canvas" data-ready={status === 'ready'} />
    {status === 'loading' && <p role="status">전신 구조를 불러오는 중…</p>}
    {status === 'error' && <div role="alert" className="atlas-still">3D 지도를 열 수 없습니다.
      {props.condition ? <StillImage src={`/anatomy/static/${props.condition.id}-${stages(props.frame ?? 0).step}.jpg`}
        alt={props.condition.title + ' 단계 그림'} caption="정적 그림입니다. 아래에서 설명 단계를 선택하세요." />
        : <StillImage src="/anatomy/static/atlas.jpg" alt="전신 앞면의 근육과 뼈"
          caption="전신 정적 그림입니다. 부위·시점·구조 선택은 반영되지 않습니다." />}
      <button onClick={() => { setStatus('loading'); setAttempt(n => n+1); }}>다시 시도</button></div>}
  </div>;
}
