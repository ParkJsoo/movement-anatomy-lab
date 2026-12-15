import { wristDrag } from './wristPath';
import { wristFixed } from './wristPose';
import { Raycaster, Vector2, Vector3, type Mesh, type OrthographicCamera } from 'three';
import { projectedPath, type JointPath } from './jointPath';

interface ElbowInput {
  camera: OrthographicCamera;
  pose: JointPath;
  meshes: Mesh[];
  goalDrag?: (origin:Vector2,place?:Vector2)=>((point:Vector2)=>void) | null;
  angle: () => number;
  setAngle: (degrees: number) => void;
  pick: (id: string) => void;
  dragging: (value: boolean) => void;
  rotate: (dx: number, dy: number) => void;
  zoom: (factor: number) => void;
  sideHint: () => void;
}

const fixed = new Set(['FJ3384', 'FJ3362', 'FJ3368']);
const muscles = new Set(['FJ1478', 'FJ1512', 'FJ1486', 'FJ1487', 'FJ1477']);
const forearm = new Set(['FJ3391', 'FJ3349']);
const screen = (event: PointerEvent) => new Vector2(event.clientX, event.clientY);
const ndc = (p: Vector2, rect: DOMRect) => new Vector2(
  2 * (p.x - rect.left) / rect.width - 1, 1 - 2 * (p.y - rect.top) / rect.height);

// A point on a rotating bone stays in one YZ plane. Project the pointer
// displacement onto that plane, also when grabbing a muscle away from the wrist.
function arc(api: ElbowInput, rect: DOMRect, origin: Vector2, point: Vector3) {
  if (api.goalDrag) return api.goalDrag(origin.clone());
  const { camera, pose } = api;
  if ('kind' in pose) {
    const path = projectedPath(pose, camera, rect.width, rect.height);
    return path ? path(origin, api.angle(), api.setAngle) : null;
  }
  if ('handleAt' in pose) return wristDrag(pose,camera,rect,origin,api.angle(),api.setAngle);
  const axis = new Vector3(point.x, pose.pivot.y, pose.pivot.z);
  const pixels = point.clone().project(camera).sub(axis.clone().project(camera));
  if (Math.abs(camera.getWorldDirection(new Vector3()).x) < .24 ||
      Math.hypot(pixels.x * rect.width, pixels.y * rect.height) / 2 < 18) return null;

  const caster = new Raycaster();
  function onPlane(p: Vector2) {
    const { ray } = caster;
    caster.setFromCamera(ndc(p, rect), camera);
    return ray.at((point.x - ray.origin.x) / ray.direction.x, new Vector3());
  }
  const offset = point.clone().sub(onPlane(origin));
  const radius = point.distanceTo(axis);
  let previous = point.clone().sub(axis);
  let angle = api.angle();
  return (p: Vector2) => {
    const next = onPlane(p).add(offset).sub(axis);
    if (next.length() < radius * .2) return;
    // Unwrap across atan2's cut and ignore a jump through the pivot.
    // Keep overshoot so a return to the grabbed point restores its angle.
    const delta = Math.atan2(previous.z * next.y - previous.y * next.z, previous.dot(next)) * 180 / Math.PI;
    if (Math.abs(delta) > 100) return;
    angle += delta;
    previous = next;
    api.setAngle(Math.max(0, Math.min(75, angle)));
  };
}

export function bindElbowInput(host: HTMLElement, api: ElbowInput): () => void {
  const oldAction = host.style.touchAction;
  host.style.touchAction = 'none';
  const pointers = new Map<number, Vector2>();
  let gesture: { start: Vector2; moving: boolean; selected?: string; change?: ReturnType<typeof arc> } | null = null;

  function capture(event: PointerEvent, start: Vector2) {
    const rect = host.getBoundingClientRect();
    const target = event.target as Element;
    const moving = false;
    api.camera.updateMatrixWorld();
    const wrist = () => 'handleAt' in api.pose ? api.pose.handleAt(api.angle()) : api.pose.rotate(api.pose.wrist, api.angle());
    if (target.closest('[data-zone]') && api.goalDrag) {
      const local=start.clone().sub(new Vector2(rect.left,rect.top));
      return {start,moving,change:api.goalDrag(start.clone(),local)};
    }
    if (target.closest('[data-wrist]')) return { start, moving, change: arc(api, rect, start, wrist()) };
    const caster = new Raycaster();
    caster.setFromCamera(ndc(start, rect), api.camera);
    const pickable = api.meshes.filter(m => m.visible && !Array.isArray(m.material) && m.material.opacity > .15);
    const hit = caster.intersectObjects(pickable, false)[0];
    const hand = 'limit' in api.pose || ('kind' in api.pose && api.pose.kind === 'deviation');
    if (!hit || (!hand && fixed.has(hit.object.name))) return { start, moving };
    const id = hit.object.name;
    if (hand && wristFixed.has(id)) return { start, moving, selected:id };
    // The ulna stays selectable, but in pronation it is a fixed landmark.
    if ('kind' in api.pose && api.pose.kind==='turn' && id==='FJ3391')
      return { start, moving, selected:id };
    const selected = hand || muscles.has(id) || forearm.has(id) ? id : undefined;
    const point = muscles.has(id) ? wrist() : hit.point;
    return { start, moving, selected, change: arc(api, rect, start, point) };
  }

  function interrupt() {
    const dragging = gesture?.moving && gesture.change;
    gesture = null;
    if (dragging) api.dragging(false);
  }
  function release(id: number) {
    pointers.delete(id);
    if (host.hasPointerCapture?.(id)) host.releasePointerCapture(id);
  }
  function clear() {
    interrupt();
    for (const id of pointers.keys()) release(id);
  }
  function outside(event: PointerEvent) {
    if (pointers.size && !host.contains(event.target as Node)) clear();
  }
  function down(event: PointerEvent) {
    const target = event.target as Element;
    if (event.button !== 0 || (!target.closest('[data-wrist]') && target.closest('button, a, input, select'))) {
      clear();
      return;
    }
    const start = screen(event);
    pointers.set(event.pointerId, start);
    host.setPointerCapture?.(event.pointerId);
    if (pointers.size > 1) interrupt();
    else gesture = capture(event, start);
  }
  function move(event: PointerEvent) {
    const prior = pointers.get(event.pointerId);
    if (!prior) return;
    const p = screen(event);
    if (p.x < 0 || p.y < 0 || p.x > window.innerWidth || p.y > window.innerHeight) { clear(); return; }
    if (pointers.size === 2) {
      const [a, b] = pointers.values();
      const before = a.distanceTo(b);
      prior.copy(p);
      const after = a.distanceTo(b);
      if (before > 4 && after > 4 && after !== before) api.zoom(after / before);
      return;
    }
    if (!gesture || p.equals(prior)) return;
    const { start, change, selected } = gesture;
    if (!gesture.moving) {
      if (p.distanceTo(start) < 3) return;
      gesture.moving = true;
      // Dragging a fixed landmark orbits the camera. Only a tap selects it.
      if (selected && change !== undefined) api.pick(selected);
      if (change) api.dragging(true);
      if (change === null) api.sideHint();
    }
    if (change) change(p);
    else if (change === undefined) api.rotate(p.x - prior.x, p.y - prior.y);
    prior.copy(p);
  }
  function up(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return;
    move(event);
    if (gesture?.selected && !gesture.moving) api.pick(gesture.selected);
    interrupt();
    release(event.pointerId);
  }
  function cancel(event: PointerEvent) {
    if (pointers.has(event.pointerId)) clear();
  }
  function wheel(event: WheelEvent) {
    event.preventDefault();
    clear();
    const delta = event.deltaY * (event.deltaMode === 0 ? 1 : 16);
    api.zoom(Math.exp(-Math.max(-300, Math.min(300, delta)) * .002));
  }

  const controller = new AbortController();
  const options = { signal: controller.signal };
  document.addEventListener('pointerdown', outside, { ...options, capture: true });
  host.addEventListener('pointerdown', down, options);
  host.addEventListener('pointermove', move, options);
  host.addEventListener('pointerup', up, options);
  host.addEventListener('pointercancel', cancel, options);
  host.addEventListener('lostpointercapture', cancel, options);
  host.addEventListener('wheel', wheel, { ...options, passive: false });
  document.addEventListener('visibilitychange', clear, options);
  for (const name of ['blur', 'pagehide', 'resize', 'orientationchange']) window.addEventListener(name, clear, options);
  return () => {
    controller.abort();
    clear();
    host.style.touchAction = oldAction;
  };
}
