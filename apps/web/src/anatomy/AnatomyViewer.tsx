import { pickSurface, setOpacity, type Display } from './surfaceDisplay';
import { closeupRadius, rightFrontCamera } from './closeup';
import { bindTap } from './bindTap';
import { meshPin, visiblePoint } from './MeshPin';
import { StillImage } from './StillImage';
import { createRenderer, renderFailure, type RenderFailure } from './webgl';
import { RenderRecovery } from './RenderRecovery';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { PhaseStill } from './PhaseStill';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { AnatomyAsset, Vec3 } from './content';
import type { CameraState } from './scene';
import type { Bounds, MotionClip, MotionLayer, StudyView } from './motion';

export type ViewPreset = StudyView | 'fit' | 'right-front';
export interface ViewerHandle {
  fitted: () => boolean;
  camera: () => CameraState | null;
  view: (preset: ViewPreset | CameraState) => void;
  outsideView: (id: string) => boolean;
  structureBounds: (id: string) => Bounds | null;
  focus: (bounds: Bounds, follow?: boolean, detail?: boolean) => void;
}
interface Props {
  asset: AnatomyAsset | MotionClip; selected: string | null; layers: MotionLayer[]; isolated: boolean;
  initialView?: ViewPreset; showLabel?: boolean; pose?: number; phase?: number; phaseLabel?: string;
  display?: Display;
  motionBounds?: Bounds; frameBounds?: Bounds; comparisonParts?: Bounds[];
  onPick: (id: string) => void;
  onReady?: (ready: boolean) => void;
  onCamera?: (camera: CameraState) => void;
}
const colors: Record<MotionLayer, number> = { bones: 0xe3ddca, superficial: 0xae625b, deep: 0x895d62, tendons: 0xe8cf91, ligaments: 0xbf9968, discs: 0x719ebd, cartilage: 0x93b8ad };
// Display transform only: retain source vertex positions and topology in the asset.
export function sourceToWorld([x, y, z]: Vec3): Vec3 { return [x, z, -y]; }

export const AnatomyViewer = forwardRef<ViewerHandle, Props>(function AnatomyViewer(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props); latest.current = props;
  const runtime = useRef<{ render: () => void; camera: THREE.PerspectiveCamera; controls: OrbitControls;
    view: ViewerHandle['view']; focus: ViewerHandle['focus']; structureBounds: ViewerHandle['structureBounds'] } | null>(null);
  const fitActive = useRef(false);
  const lastCamera = useRef<CameraState | null>(null);
  const [error, setError] = useState<RenderFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => { props.onReady?.(ready); }, [ready, props.onReady]);
  useImperativeHandle(ref, () => ({
    fitted: () => fitActive.current,
    camera: () => runtime.current ? { position: runtime.current.camera.position.toArray() as Vec3, target: runtime.current.controls.target.toArray() as Vec3 } : lastCamera.current,
    view: preset => {
      fitActive.current = preset === 'fit' && 'manifest' in latest.current.asset;
      if (typeof preset !== 'string') {
        lastCamera.current = structuredClone(preset);
      }
      runtime.current?.view(preset);
    },
    focus: (box, follow, detail) => runtime.current?.focus(box, follow, detail),
    outsideView: id => {
      const box = runtime.current?.structureBounds(id);
      if (!box || !runtime.current) return false;
      const { camera } = runtime.current;
      camera.updateMatrixWorld();
      const projection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const frustum = new THREE.Frustum().setFromProjectionMatrix(projection);
      return !frustum.intersectsBox(new THREE.Box3(new THREE.Vector3(...box[0]), new THREE.Vector3(...box[1])));
    },
    structureBounds: id => runtime.current?.structureBounds(id) ?? null,
  }), []);

  useEffect(() => {
    const container = host.current!;
    let renderer: THREE.WebGLRenderer | undefined;
    let controls: OrbitControls | undefined;
    let resize: ResizeObserver | undefined;
    let frame = 0;
    let disposed = false;
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const cleanups: (() => void)[] = [];
    function dispose() {
      if (disposed) return;
      disposed = true; cancelAnimationFrame(frame); resize?.disconnect(); cleanups.forEach(fn => fn());
      controls?.dispose(); geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
      renderer?.dispose(); renderer?.domElement.remove(); runtime.current = null;
    }
    function fail(reason: RenderFailure) {
      if (disposed) return;
      dispose();
      setReady(false); setError(reason);
    }
    setReady(false); setError(null);
    try {
      renderer = createRenderer();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(0xeff2ed);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const canvas = renderer.domElement;
      const motion = 'writeWorldPositions' in props.asset ? props.asset : null;
      canvas.setAttribute('aria-label', motion ? '운동 중 해부 구조의 3D 표면. 드래그로 회전하고 구조를 선택할 수 있습니다.' : '오른쪽 다리의 해부 표면. 드래그로 회전하고 스크롤로 확대합니다. 구조는 목록에서도 선택할 수 있습니다.');
      canvas.setAttribute('role', 'img');
      container.appendChild(canvas);
      const scene = new THREE.Scene();
      const guide = new THREE.Group();
      if (motion?.supportReference) {
        const points = motion.supportReference.map(point => new THREE.Vector3(...point));
        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.LineBasicMaterial({ color: 0x875517 });
        const markers = new THREE.PointsMaterial({ color: 0x875517, size: 6, sizeAttenuation: false });
        geometries.push(geometry);
        materials.push(line, markers);
        guide.add(new THREE.Line(geometry, line), new THREE.Points(geometry, markers));
        scene.add(guide);
      }
      const camera = new THREE.PerspectiveCamera(35, 1, 1, 20000);
      controls = new OrbitControls(camera, canvas);
      controls.enableDamping = false;
      controls.minDistance = 30;
      controls.maxDistance = 6000;
      scene.add(new THREE.HemisphereLight(0xffffff, 0x687675, 2.4));
      const light = new THREE.DirectionalLight(0xffffff, 3);
      light.position.set(700, 1100, 1000); scene.add(light);
      const rim = new THREE.DirectionalLight(0xe1e9ff, 1.8);
      rim.position.set(-500, 400, -700); scene.add(rim);
      const meshes = new Map<string, THREE.Mesh>();
      const bones = motion?.bonePoses;
      const bounds = new THREE.Box3();
      const lowerLeg = new THREE.Box3();
      const asset = props.asset;
      const structures = 'manifest' in asset ? asset.manifest.structures.map(structure => ({
        ...structure, count: structure.vertexCount, indices: asset.meshes.get(structure.id)!.indices,
      })) : asset.structures;
      for (const structure of structures) {
        const positions = new Float32Array(structure.count * 3);
        if ('meshes' in asset) {
          const data = asset.meshes.get(structure.id)!;
          for (let i = 0; i < positions.length; i += 3) positions.set(sourceToWorld(data.positions.slice(i, i + 3) as Vec3), i);
        } else {
          asset.writeWorldPositions(structure.id, 0, positions);
        }
        const geometry = new THREE.BufferGeometry();
        const attribute = new THREE.BufferAttribute(positions, 3);
        if (motion && !bones?.has(structure.id)) attribute.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute('position', attribute);
        geometry.setIndex(structure.indices); geometry.computeVertexNormals(); geometry.computeBoundingBox();
        geometries.push(geometry);
        const material = new THREE.MeshStandardMaterial({ color: colors[structure.layer], roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
        materials.push(material);
        const mesh = new THREE.Mesh(geometry, material);
        if (bones?.has(structure.id)) mesh.matrixAutoUpdate = false;
        mesh.userData.structureId = structure.id;
        mesh.name = structure.id;
        meshes.set(structure.id, mesh); scene.add(mesh);
        bounds.union(geometry.boundingBox!);
        if (!motion && structure.id !== 'FJ3365') lowerLeg.union(geometry.boundingBox!);
      }
      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      const pin = meshPin(container);
      cleanups.push(() => pin.dispose());
      const renderedPoses = new Map<string, number>();
      const setPose = (id: string, mesh: THREE.Mesh) => {
        const pose = latest.current.pose ?? 0;
        if (!motion || renderedPoses.get(id) === pose) return;
        const bonePose = bones?.get(id);
        if (bonePose) {
          // Keep positions, normals and GPU buffers local to the first frame.
          bonePose(pose, mesh.matrix);
          mesh.updateMatrixWorld(true);
          renderedPoses.set(id, pose);
          return;
        }
        const attribute = mesh.geometry.getAttribute('position');
        motion.writeWorldPositions(id, pose, attribute.array as Float32Array);
        attribute.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
        renderedPoses.set(id, pose);
      };
      const render = () => {
        if (disposed || frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          for (const structure of structures) {
            const mesh = meshes.get(structure.id)!;
            mesh.visible = latest.current.layers.includes(structure.layer) &&
              !latest.current.display?.hidden.includes(structure.id) && (!latest.current.isolated || latest.current.selected === structure.id);
            const selected = latest.current.selected === structure.id;
            const material = mesh.material as THREE.MeshStandardMaterial;
            setOpacity(material, latest.current.display?.faded.includes(structure.id) ? .25 : 1);
            material.color.setHex(selected ? 0x218b85 : colors[structure.layer]);
            material.emissive.setHex(selected ? 0x07332d : 0x000000);
            if (mesh.visible) setPose(structure.id, mesh);
          }
          guide.visible = !latest.current.isolated;
          renderer!.render(scene, camera);
          const id = latest.current.selected;
          const mesh = id && meshes.get(id);
          if (motion && mesh && mesh.visible && latest.current.showLabel) {
            const point = visiblePoint(mesh, camera, [...meshes.values()]);
            const anchor = point ?? mesh.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
            pin.show(motion.structures.find(s => s.id === id)!.name, anchor, camera, 'full', !point);
          } else pin.hide();
          canvas.dataset.triangles = String(renderer!.info.render.triangles);
        });
      };
      let applyingView = false;
      const view: ViewerHandle['view'] = preset => {
        fitActive.current = preset === 'fit' && 'manifest' in asset;
        if (preset === 'right-front' && latest.current.comparisonParts?.length) {
          const aspect = container.clientWidth && container.clientHeight
            ? container.clientWidth / container.clientHeight : camera.aspect;
          preset = rightFrontCamera(latest.current.comparisonParts, aspect, camera.fov);
        }
        if (typeof preset !== 'string') {
          camera.position.fromArray(preset.position); controls!.target.fromArray(preset.target);
        } else {
          // A preset may run after comparison layout changes but before ResizeObserver.
          if (container.clientWidth && container.clientHeight) {
            camera.aspect = container.clientWidth / container.clientHeight;
            camera.updateProjectionMatrix();
          }
          // Tilt the overhead view slightly towards the back to retain depth
          // and keep the camera direction distinct from the vertical axis.
          const direction = preset === 'front' ? new THREE.Vector3(0, 0, 1)
            : preset === 'side' || (preset === 'fit' && 'posture' in asset) ? new THREE.Vector3(1, 0, 0)
            : preset === 'right-front' ? new THREE.Vector3(-1, 0, 1).normalize()
            : preset === 'oblique' ? new THREE.Vector3(0, 0.85, 1).normalize()
            : preset === 'above' ? new THREE.Vector3(0, 1, -0.3).normalize()
            : new THREE.Vector3(-0.25, 0.12, -1).normalize();
          const focus = center.clone();
          let height = size.y;
          let width = size.x;
          let depth = 0;
          if (motion || 'posture' in asset) {
            const { frameBounds, motionBounds } = latest.current;
            const region = preset === 'fit' ? bounds : lowerLeg;
            const [min, max] = motion
              ? (preset === 'fit' ? undefined : frameBounds) ?? motionBounds ?? motion.bounds
              : [region.min.toArray(), region.max.toArray()];
            const extent = new THREE.Vector3().fromArray(max).sub(new THREE.Vector3().fromArray(min));
            focus.fromArray(min).addScaledVector(extent, 0.5);
            const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
            const up = direction.clone().cross(right).normalize();
            const projectedLength = (axis: THREE.Vector3) =>
              Math.abs(axis.x) * extent.x + Math.abs(axis.y) * extent.y + Math.abs(axis.z) * extent.z;
            width = projectedLength(right); height = projectedLength(up); depth = projectedLength(direction);
          } else if (preset !== 'fit') {
            height *= 0.62; focus.y = bounds.min.y + height / 2;
          }
          const distance = Math.max(height, width / camera.aspect) / (2 * Math.tan(THREE.MathUtils.degToRad(17.5))) * (motion ? 1.07 : 1.25) + depth / 2;
          controls!.target.copy(focus); camera.position.copy(focus).addScaledVector(direction, distance);
        }
        applyingView = true;
        controls!.update();
        applyingView = false;
        lastCamera.current = { position: camera.position.toArray() as Vec3, target: controls!.target.toArray() as Vec3 };
        render();
      };
      const remember = () => {
        lastCamera.current = { position: camera.position.toArray() as Vec3, target: controls!.target.toArray() as Vec3 };
        if (!applyingView) {
          fitActive.current = false;
          latest.current.onCamera?.(lastCamera.current);
        }
        render();
      };
      const structureBounds: ViewerHandle['structureBounds'] = id => {
        const mesh = meshes.get(id);
        if (!mesh || renderer!.getContext().isContextLost()) return null;
        setPose(id, mesh);
        // Rotating a local bounding box overestimates thin bones. Measure
        // actual world vertices only when a close-up requests them.
        const box = bones?.has(id) ? new THREE.Box3().setFromObject(mesh, true) : mesh.geometry.boundingBox!;
        return [box.min.toArray() as Vec3, box.max.toArray() as Vec3];
      };
      const focus: ViewerHandle['focus'] = ([min, max], follow, detail) => {
        if (renderer!.getContext().isContextLost()) return;
        const box = new THREE.Box3(new THREE.Vector3().fromArray(min), new THREE.Vector3().fromArray(max));
        const target = box.getCenter(new THREE.Vector3());
        const radius = closeupRadius([min, max], latest.current.isolated ? undefined : latest.current.motionBounds, detail);
        // A split-pane change can precede the observer's aspect update.
        if (container.clientWidth && container.clientHeight) {
          camera.aspect = container.clientWidth / container.clientHeight;
          camera.updateProjectionMatrix();
        }
        const direction = camera.position.clone().sub(controls!.target).normalize();
        const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
        const cone = Math.min(halfFov, Math.atan(Math.tan(halfFov) * camera.aspect));
        // Follow the moving centre without zooming in and out on each pose.
        const required = Math.max(controls!.minDistance, radius / Math.sin(cone));
        const current = camera.position.distanceTo(controls!.target);
        // Float32 track samples and precise world bounds differ by tiny amounts.
        // Do not ratchet a restored orbit outward on each reopen.
        const distance = follow && required <= current * (1 + 1e-5) ? current : required;
        view({ position: target.clone().addScaledVector(direction, distance).toArray() as Vec3,
          target: target.toArray() as Vec3 });
      };
      controls.addEventListener('change', remember);
      cleanups.push(bindTap(canvas, e => {
        const rect = canvas.getBoundingClientRect();
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1), camera);
        const hit = pickSurface(ray.intersectObjects([...meshes.values()].filter(m => m.visible)), latest.current.display);
        if (hit) latest.current.onPick(hit.object.userData.structureId);
      }));
      const lost = (e: Event) => { e.preventDefault(); fail('lost'); };
      canvas.addEventListener('webglcontextlost', lost);
      cleanups.push(() => { canvas.removeEventListener('webglcontextlost', lost); });
      runtime.current = { render, camera, controls, view, focus, structureBounds };
      resize = new ResizeObserver(() => {
        const width = container.clientWidth; const height = container.clientHeight;
        if (!width || !height) return;
        renderer!.setSize(width, height); camera.aspect = width / height; camera.updateProjectionMatrix();
        if (fitActive.current) view('fit');
        else render();
      });
      resize.observe(container);
      // On retry React has not yet removed `hidden` from the previous failure.
      // Use the visible parent width and CSS height until ResizeObserver takes over.
      const initialWidth = container.clientWidth || container.parentElement?.clientWidth || 640;
      const initialHeight = container.clientHeight || Number.parseFloat(getComputedStyle(container).height) || 570;
      camera.aspect = initialWidth / initialHeight;
      camera.updateProjectionMatrix();
      view(fitActive.current ? 'fit' : lastCamera.current ?? latest.current.initialView ?? 'back');
      setReady(true);
    } catch (cause) {
      fail(renderFailure(cause));
    }
    return dispose;
  }, [props.asset, attempt]);
  useEffect(() => { runtime.current?.render(); }, [props.display, props.selected, props.layers, props.isolated, props.pose, props.showLabel]);
  return <div className="anatomy-viewer-shell">
    <div ref={host} className="anatomy-canvas" data-testid="anatomy-viewer" data-ready={ready} hidden={!!error} />
    {error && <div className="anatomy-render-error" role="alert">
      <RenderRecovery reason={error} retry={() => setAttempt(n => n + 1)} />
      {!('manifest' in props.asset)
        ? <PhaseStill key={props.asset.identity.clip + '/' + props.phase + '/' + attempt} clip={props.asset}
            phase={props.phase ?? 0} label={props.phaseLabel ?? '시작'} />
        : __DEMO__ ? <p>목록에서 구조를 선택하면 설명을 읽을 수 있습니다.</p>
        : props.asset.posture ? <StillImage
            key={props.asset.posture + attempt} src={'/anatomy/static/calf-'+props.asset.posture+'.jpg'}
            alt={'뒤꿈치 들기 시작 자세 · '+(props.asset.posture === 'standing' ? '서서' : '앉아서')}
            caption="첫 자세의 참고 그림입니다. 청록색은 가자미근으로 고정됩니다." />
        : <StillImage key={attempt} src="/anatomy/static/calf.jpg"
            alt="오른쪽 종아리 뒤쪽과 발꿈치" caption="종아리 정적 그림입니다. 청록색은 가자미근으로 고정됩니다." />}
    </div>}
    {!error && 'manifest' in props.asset && <div className="anatomy-viewer-note">오른쪽 · 정적 해부 표면<br /><span>드래그 회전 · 스크롤 확대 · 목록으로 구조 선택</span></div>}
  </div>;
});
