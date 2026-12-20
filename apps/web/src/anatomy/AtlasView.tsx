import { digestOf, fetchAsset } from './assetFetch';
import { pickSurface, setOpacity, type Display } from './surfaceDisplay';
import { meshPin, changePoint, obstructed } from './MeshPin';
import { StillImage } from './StillImage';
import { createRenderer, renderFailure, type RenderFailure } from './webgl';
import { RenderRecovery } from './RenderRecovery';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { positionTip } from './malletFinger';
import { attachCalf } from './footTopics';
import { conditionShape } from './conditionShape';
import { stages, type Condition } from './conditions';
import { supplementIntegrity, type AtlasCamera, type Surface } from './atlas';
import { motionStage, type MotionFrame } from './fullBody/stage';
import type { MotionFocus } from './fullBody/types';
import { bindTap } from './bindTap';

interface Props {
  motion?: MotionFrame;
  focus: MotionFocus;
  onCamera?: (view: AtlasCamera) => void;
  onStatus?: (status: 'loading' | 'ready' | 'failed') => void;
  zoomStep?: number;
  paused?: boolean;
  condition?: Condition;
  frame?: number;
  resetView?: number;
  split?: boolean;
  labels?: boolean;
  adjust?: { action: 'in' | 'out' | 'turn' };
  onFailure?: () => void;
  selected: string | null;
  visible: Set<string>;
  display?: Display;
  onLoad: (items: Surface[]) => void;
  onSelect: (item: Surface, point?: [number, number, number]) => void;
}

const tint = { disc: 0x719ebd, muscle: 0xb6665c, bone: 0xe3d4bc, band: 0xe8bf75 };

export function AtlasView(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const update = useRef<(() => void) | null>(null);
  const [incomplete, setIncomplete] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | RenderFailure>('loading');
  const [attempt, setAttempt] = useState(0);
  const failure = status === 'loading' || status === 'ready' ? null : status;
  const retry = () => { setStatus('loading'); setAttempt(n => n+1); };

  useEffect(() => {
    latest.current.onStatus?.(status === 'loading' || status === 'ready' ? status : 'failed');
  }, [status]);

  useEffect(() => {
    const container = host.current!;
    const abort = new AbortController();
    const signal = abort.signal;
    let raf = 0;
    const cleanup: (() => void)[] = [];
    function dispose() {
      if (signal.aborted) return;
      abort.abort();
      update.current = null;
      cleanup.reverse().forEach(dispose => dispose());
      cancelAnimationFrame(raf);
    }
    const fail = (reason: RenderFailure) => {
      if (signal.aborted) return;
      // A slow atlas must not report success after losing the context.
      dispose();
      setStatus(reason);
      latest.current.onFailure?.();
    };
    let loadingData = false;
    async function mount() {
      let renderer: THREE.WebGLRenderer | undefined;
      try {
        renderer = createRenderer();
      } catch (cause) {
        if (latest.current.condition || renderFailure(cause) !== 'unavailable') throw cause;
        // Keep the map searchable even without WebGL. Use the same verified
        // supplement and real bounds so the selection survives a retry.
        setStatus('unavailable');
      }
      let motionLabel = latest.current.motion?.label;
      if (renderer) {
        const canvas = renderer.domElement;
        cleanup.push(() => { renderer.dispose(); canvas.remove(); });
        canvas.addEventListener('webglcontextlost', () => fail('lost'), { signal });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
        renderer.setClearColor(0xedf1ed);
        canvas.setAttribute('aria-label', latest.current.motion ? '전신 '+latest.current.motion.label+' · 끌어서 회전, 눌러서 구조 선택' :
          latest.current.condition?.title ?? '전신 해부 지도. 목록에서도 구조를 선택할 수 있습니다.');
        canvas.setAttribute('role', 'img');
        container.appendChild(canvas);
      }
      const load = async (file: string, integrity: string, limit: number, timeout: number) => {
        const bytes = await fetchAsset('/anatomy/' + file, signal, limit, timeout);
        if (await digestOf(bytes, 'sri') !== integrity) throw Error();
        return bytes;
      };
      // Injury scenes use only the original atlas and its fitted surfaces.
      loadingData = true;
      const [buffer, extra] = await Promise.all([
        load('body.glb', 'sha256-qQ5pjuoqoG5Ux0iLaQ5XWN9gKIXLh0P16AaczDKz4g8=', 18_936_524, 60_000),
        latest.current.condition ? null : load('body-extra.glb', supplementIntegrity, 9_057_832, 20_000).catch(() => null),
      ]);
      if (signal.aborted) return;
      const loader = new GLTFLoader();
      const data = await loader.parseAsync(buffer, '');
      let complete = !!latest.current.condition;
      if (extra && !signal.aborted) {
        try {
          const supplement = await loader.parseAsync(extra, '');
          data.scene.add(supplement.scene);
          complete = true;
        } catch {
          // Leave the original map usable if the optional pack is damaged.
        }
      }
      if (!signal.aborted) setIncomplete(!complete);
      latest.current.motion?.definition.addSurfaces?.(data.scene);
      const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial|THREE.ShaderMaterial>[] = [];
      data.scene.traverse(item => { if (item instanceof THREE.Mesh) meshes.push(item); });
      const release = () => meshes.forEach(item => { item.geometry.dispose(); item.material.dispose(); });
      if (signal.aborted) { release(); return; }
      cleanup.push(release);
      loadingData = false;
      const items = meshes.map(mesh => {
        mesh.geometry.computeBoundingSphere();
        const { center, radius } = mesh.geometry.boundingSphere!;
        const fit = { center: center.clone().multiplyScalar(1000).toArray(), span: radius * 2300 };
        return { ...mesh.userData, id: mesh.name, fit } as Surface;
      });
      if (!renderer) {
        latest.current.onLoad(items);
        dispose();
        return;
      }
      const canvas = renderer.domElement;
      const world = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1,1,1,-1,1,9000);
      const controls = new OrbitControls(camera, canvas);
      cleanup.push(() => controls.dispose());
      controls.minZoom = 0.2;
      controls.maxZoom = 30;
      for (const mesh of meshes) {
        mesh.material.dispose();
        mesh.geometry.computeVertexNormals();
        mesh.material = new THREE.MeshStandardMaterial({
          side: THREE.DoubleSide, roughness: 0.87, vertexColors:mesh.name.startsWith('latissimus-') && mesh.geometry.hasAttribute('color'),
        });
      }
      const light = new THREE.DirectionalLight(0xfff8eb, 2.2);
      light.position.set(-3,5,6);
      const rim = new THREE.DirectionalLight(0xd8ecff, 1.9);
      rim.position.set(4,1,-3);
      data.scene.scale.setScalar(1000);
      world.add(data.scene, light, rim, new THREE.HemisphereLight(0xffffff,0x777e80,1.65));
      const stage = latest.current.motion ? motionStage(latest.current.motion.definition,world,data.scene,meshes,camera,controls) : null;
      if (stage) cleanup.push(stage.dispose);
      // Fibre coordinates live on the neutral atlas, after the rig replaces any surfaces but before the first pose.
      const definition = latest.current.motion?.definition;
      const lightPass = definition?.lighting?.(renderer,camera);
      if (lightPass) cleanup.push(lightPass.dispose);
      const paintMuscle = definition?.muscleMaterial ?? definition?.comparison?.muscleMaterial;
      const materials = meshes.map(mesh=>{
        const base = mesh.material;
        const detail = mesh.userData.layer==='muscle' ? paintMuscle?.(mesh) : undefined;
        if (detail) cleanup.push(()=>{mesh.material=base; detail.dispose();});
        return {base,detail};
      });
      const pins = [meshPin(container), meshPin(container)];
      cleanup.push(() => pins.forEach(pin => pin.dispose()));
      let anchorPoint: ReturnType<typeof changePoint> | undefined;
      let previousAdjust = latest.current.adjust;
      let previousZoom = latest.current.zoomStep ?? 0;
      let split = !!latest.current.split;
      let change = 0;
      const fingertip = meshes.find(mesh => mesh.name === 'FJ3196')!;
      const paint = (amount: number, side: 'left' | 'right' | 'full') => {
        if (guide) guide.update(amount);
        if (topic?.id === 'slap') liftAnchor(amount);
        if (topic?.id === 'mallet') positionTip(fingertip,amount);
        const active = latest.current.motion?.alternate ? definition?.comparison : definition;
        if (lightPass && active?.muscleMaterial) {
          renderer.setClearColor(0x101a23);
          lightPass(world);
        } else {
          renderer.setClearColor(0xedf1ed);
          renderer.render(world, camera);
        }
        const pin = pins[side === 'right' ? 1 : 0];
        if (topic && guide && anchorPoint && latest.current.labels && stages(latest.current.frame ?? 0).zoom === 1) {
          const point = anchorPoint();
          pin.show(topic.overlay, point, camera, side, obstructed(point, camera, guide.group.children, meshes));
        } else pin.hide();
      };
      const render = () => {
        if (!raf && !latest.current.paused) raf = requestAnimationFrame(() => {
          raf = 0;
          if (signal.aborted || !focus || latest.current.paused) return;
          const w = container.clientWidth, h = container.clientHeight;
          if (!w || !h) return;
          if (split) {
            // One viewport and one camera transform for each half of the same canvas.
            const half = w / 2;
            renderer.setScissorTest(true);
            renderer.setViewport(0,0,half,h);
            renderer.setScissor(0,0,half,h);
            paint(0, 'left');
            renderer.setViewport(half,0,half,h);
            renderer.setScissor(half,0,half,h);
            paint(change, 'right');
            renderer.setScissorTest(false);
          } else {
            pins[1].hide();
            renderer.setViewport(0,0,w,h);
            paint(change,'full');
          }
          if (stage && latest.current.motion) stage.place(latest.current.motion,w,h,notice.current);
        });
      };
      let focus: MotionFocus | undefined;
      let following = false;
      let guide: ReturnType<typeof conditionShape> | undefined;
      let topic: Condition | undefined;
      let previousFrame = -1;
      let resetView = latest.current.resetView;
      let restoreCalf: (() => void) | undefined;
      cleanup.push(() => restoreCalf?.());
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
      const viewport = new THREE.Vector2();
      const size = () => {
        const w = container.clientWidth / (split ? 2 : 1), h = container.clientHeight;
        if (!w || !h || !focus) return;
        const widthRatio = focus.widthRatio ?? latest.current.motion?.definition.widthRatio ?? (focus.span > 1500 ? .39 : 1);
        const height = focus.span * Math.max(1, widthRatio * h / w);
        camera.right = height * w / h / 2; camera.left = -camera.right;
        camera.top = height / 2; camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
        if (lightPass) {
          // Bound the multisampled colour and depth targets on high-DPI displays.
          const ratio = Math.min(2,window.devicePixelRatio,Math.sqrt(3_000_000/(w*h)));
          if (ratio!==renderer.getPixelRatio()) renderer.setPixelRatio(ratio);
        }
        renderer.getSize(viewport);
        if (viewport.x !== container.clientWidth || viewport.y !== h) renderer.setSize(container.clientWidth,h);
        render();
      };
      const remember = () => latest.current.onCamera?.({
        position: camera.position.toArray(), target: controls.target.toArray(), zoom: camera.zoom,
      });
      controls.addEventListener('change', remember);
      controls.addEventListener('change', render);
      update.current = () => {
        controls.enabled = !latest.current.paused;
        const { selected, visible } = latest.current;
        const { condition, frame = 0 } = latest.current;
        if (topic !== condition) {
          if (guide) { world.remove(guide.group); guide.dispose(); }
          if (topic?.id === 'slap') liftAnchor(0);
          if (topic?.id === 'mallet') positionTip(fingertip,null);
          restoreCalf?.();
          restoreCalf = undefined;
          topic = condition;
          if (topic?.id === 'achilles') restoreCalf = attachCalf(meshes);
          previousFrame = -1;
          if (topic && topic.structures.some(id => !items.some(s => s.id === id))) throw Error();
          guide = topic ? conditionShape(topic.id, meshes.find(m => m.name === 'FJ1405')?.geometry) : undefined;
          anchorPoint = guide ? changePoint(guide) : undefined;
          if (guide) world.add(guide.group);
          focus = undefined;
        }
        if (resetView !== latest.current.resetView) {
          resetView = latest.current.resetView;
          previousFrame = -1;
        }
        if (split !== !!latest.current.split) {
          split = !!latest.current.split;
          size();
        }
        const { zoom, change: progress } = stages(frame);
        change = progress;
        if (condition && guide && previousFrame !== frame) {
          const { target, direction, span, detail } = condition;
          if (previousFrame < 0 || stages(previousFrame).zoom !== zoom) {
            controls.target.fromArray(target);
            camera.position.fromArray(direction).normalize();
            if (condition.detailDirection) {
              camera.position.lerp(new THREE.Vector3(...condition.detailDirection).normalize(), zoom);
            }
            camera.position.normalize().multiplyScalar(3400).add(controls.target);
            camera.zoom = 1;
            focus = { center: target, span: span + (detail-span)*zoom };
            controls.update();
            size();
          }
          previousFrame = frame;
        } else if (!condition && (latest.current.focus !== focus || (following && !latest.current.motion?.follow))) {
          focus = latest.current.focus;
          controls.target.fromArray(focus.camera?.target ?? focus.center);
          if (focus.camera) camera.position.fromArray(focus.camera.position);
          else {
            camera.position.copy(controls.target);
            camera.position.z += focus.back ? -3400 : 3400;
          }
          camera.zoom = focus.camera?.zoom ?? 1;
          controls.update();
          remember();
          size();
        }
        const step = latest.current.zoomStep ?? 0;
        if (step !== previousZoom) {
          camera.zoom = THREE.MathUtils.clamp(camera.zoom * 1.32 ** (step - previousZoom), controls.minZoom, controls.maxZoom);
          previousZoom = step;
          camera.updateProjectionMatrix();
          remember();
        }
        const adjust = latest.current.adjust;
        if (adjust && previousAdjust !== adjust) {
          previousAdjust = adjust;
          if (adjust.action === 'turn') {
            camera.position.sub(controls.target).applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI/4).add(controls.target);
            controls.update();
          } else {
            camera.zoom = THREE.MathUtils.clamp(camera.zoom * (adjust.action === 'in' ? 1.32 : 1/1.32), .2, 30);
            camera.updateProjectionMatrix();
          }
        }
        if (stage && latest.current.motion) {
          const frame = latest.current.motion;
          if (frame.label!==motionLabel) {
            motionLabel = frame.label;
            canvas.setAttribute('aria-label','전신 '+motionLabel+' · 끌어서 회전, 눌러서 구조 선택');
          }
          following = !!frame.follow;
          stage.update(frame);
        }
        // Cross-fade the original supraspinatus with its authored tendon detail.
        if (guide && topic?.id === 'cuff') {
          guide.group.visible = zoom > 0;
          for (const mesh of guide.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
            const material = mesh.material;
            material.opacity = zoom;
            if (material.transparent !== (zoom < 1)) {
              material.transparent = zoom < 1;
              material.depthWrite = zoom === 1;
              material.needsUpdate = true;
            }
          }
        }
        const motionFrame = latest.current.motion;
        const activeMotion = motionFrame?.alternate ? definition?.comparison : definition;
        meshes.forEach((mesh, i) => {
          const item = items[i];
          const hide = topic?.hide?.includes(item.id);
          mesh.visible = visible.has(item.id) && !(hide && zoom === 1)
            && !(topic?.id === 'achilles' && item.id === 'FJ1405');
          const fade = hide ? 1 : topic?.id === 'carpal' ? (item.id === 'FJ1471' ? .8 : .76)
            : topic?.fade?.includes(item.id) ? .82 : 0;
          const motion = latest.current.motion;
          const opacity = motion && item.layer==='muscle' ? motion.opacity : 1;
          const faded = !topic && latest.current.display?.faded.includes(item.id);
          const alpha = motion ? Math.min(opacity,motion.reveal ? .12 : 1) : .25;
          const {base,detail} = materials[i];
          mesh.material = activeMotion?.muscleMaterial && detail ? detail : base;
          setOpacity(mesh.material, faded ? alpha : 1-zoom*fade);
          const highlighted = selected ? item.id===selected : motion?.highlighted?.includes(item.id);
          if (mesh.material instanceof THREE.ShaderMaterial) {
            mesh.material.uniforms.alpha.value = mesh.material.opacity;
            mesh.material.uniforms.accent.value = highlighted ? 1 : 0;
            return;
          }
          // The added latissimus carries its own belly-to-tendon gradient.
          if (mesh.material.vertexColors) {
            if (highlighted) mesh.material.color.setRGB(.03,1.9,2.1);
            else mesh.material.color.setHex(0xffffff);
          } else mesh.material.color.setHex(highlighted ? 0x098a87 : tint[item.layer]);
        });
        render();
      };
      cleanup.push(bindTap(canvas, e => {
        if (latest.current.condition || latest.current.paused) return;
        const box = canvas.getBoundingClientRect();
        // A tap can follow a camera reset before the scheduled draw.
        camera.updateMatrixWorld();
        if (stage) world.updateMatrixWorld();
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2((e.clientX-box.left)*2/box.width-1,1-(e.clientY-box.top)*2/box.height), camera);
        const hit = pickSurface(ray.intersectObjects(meshes.filter(mesh => mesh.visible), false), latest.current.display);
        const item = hit && items.find(s => s.id === hit.object.name);
        if (item && hit) latest.current.onSelect(item, hit.point.toArray());
      }));
      const resize = new ResizeObserver(size);
      resize.observe(container);
      cleanup.push(() => resize.disconnect());
      update.current();
      if (renderer.getContext().isContextLost()) { fail('lost'); return; }
      latest.current.onLoad(items);
      setStatus('ready');
    }
    mount().catch(cause => fail(loadingData ? 'data' : renderFailure(cause)));
    return dispose;
  }, [attempt,props.motion?.definition]);
  useEffect(() => { update.current?.(); }, [props.motion,props.display,props.focus,props.selected,props.visible,props.condition,props.frame,props.resetView,props.labels,props.split,props.adjust,props.zoomStep,props.paused]);
  return <>
    {incomplete && status === 'ready' && <p role="alert" ref={notice}>추가 근육과 척추사이원반을 불러오지 못해 기본 지도만 표시합니다.{' '}
      <button onClick={retry}>다시 시도</button></p>}
    <div className="atlas-stage">
      <div ref={host} hidden={!!failure} className="atlas-canvas" data-ready={status === 'ready'} />
      {status === 'loading' && <p role="status">전신 구조를 불러오는 중…</p>}
      {failure && <div role="alert" className="atlas-still">
        {props.onStatus ? <details className="home-recovery">
          <summary>3D 복구</summary><RenderRecovery reason={failure} retry={retry}/>
        </details> : <RenderRecovery reason={failure} retry={retry} />}
        {incomplete && failure === 'unavailable' && <p>추가 자료를 불러오지 못해 기본 지도에서만 검색합니다.</p>}
        {__DEMO__ ? <p>3D를 다시 불러오거나 구조 이름을 검색하세요.</p> : props.condition ? <StillImage src={`/anatomy/static/${props.condition.id}-${stages(props.frame ?? 0).step}.jpg`}
          alt={props.condition.title + ' 단계 그림'} caption="정적 그림입니다. 아래에서 설명 단계를 선택하세요." />
          : <StillImage src="/anatomy/static/atlas.jpg" alt="전신 앞면의 근육과 뼈"
            caption={props.onStatus ? "전신 참고 그림 · 선택과 시점은 반영되지 않아요." : "전신 정적 그림입니다. 부위·시점·구조 선택은 반영되지 않습니다."} />}
      </div>}
    </div>
  </>;
}
