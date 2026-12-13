import { Matrix4, Raycaster, Vector2, Vector3, type Mesh, type Camera, type Group, type Object3D } from 'three';

// Probe the actual near surface, not the centre of a box or a point on the
// far side. A screen-space search works for both rigid and deforming meshes.
export function visiblePoint(mesh: Mesh, camera: Camera, obstacles: Mesh[]): Vector3 | null {
  if (!mesh.visible) return null;
  const opaque = obstacles.filter(other => other !== mesh && other.visible &&
    !Array.isArray(other.material) && other.material.visible && other.material.opacity === 1);
  const ray = new Raycaster();
  const screen = new Vector2();
  const probe = (x: number, y: number) => {
    ray.setFromCamera(screen.set(x, y), camera);
    ray.far = Infinity;
    const hit = ray.intersectObject(mesh, false)[0];
    if (!hit || Math.abs(hit.point.clone().project(camera).z) > 1) return null;
    ray.far = hit.distance - .001;
    return opaque.some(other => ray.intersectObject(other, false).length) ? null : hit.point;
  };
  const transform = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
  const p = new Vector3();
  const positions = mesh.geometry.getAttribute('position');
  let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity;
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i).applyMatrix4(transform);
    left = Math.min(left, p.x); right = Math.max(right, p.x);
    top = Math.max(top, p.y); bottom = Math.min(bottom, p.y);
  }
  left = Math.max(-1, left); right = Math.min(1, right);
  top = Math.min(1, top); bottom = Math.max(-1, bottom);
  if (right <= left || top <= bottom) return null;
  const centre = probe((left + right) / 2, (bottom + top) / 2);
  if (centre) return centre;

  // In each occupied tile choose a projected triangle centre. This keeps the
  // ray count bounded and avoids repeatedly testing empty space on thin tendons.
  const cells = new Map<number, { x: number; y: number; distance: number }>();
  const indices = mesh.geometry.index;
  const get = (i: number) => p.fromBufferAttribute(positions, indices ? indices.getX(i) : i);
  const point = new Vector3();
  for (let i = 0; i + 2 < (indices?.count ?? positions.count); i += 3) {
    point.copy(get(i)).add(get(i+1)).add(get(i+2)).multiplyScalar(1/3).applyMatrix4(transform);
    if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) > 1) continue;
    const u = 3 * (point.x - left) / (right - left);
    const v = 3 * (point.y - bottom) / (top - bottom);
    const col = Math.min(2, Math.floor(u)), row = Math.min(2, Math.floor(v));
    const key = 3 * row + col;
    // Bias edge cells outward to find a small exposed strip beside a covering muscle.
    const distance = (1.5 + (col - 1) * 1.3 - u) ** 2 + (1.5 + (row - 1) * 1.3 - v) ** 2;
    if (distance < (cells.get(key)?.distance ?? Infinity)) cells.set(key, { x:point.x, y:point.y, distance });
  }
  for (const key of [4,3,5,1,7,0,2,6,8]) {
    const sample = cells.get(key);
    if (!sample) continue;
    const hit = probe(sample.x, sample.y);
    if (hit) return hit;
  }
  return null;
}

// An opaque surface in front of the anchor can hide the selected tissue.
// Test the near surface of the tissue itself, even if its anchor is on its far side.
export function obstructed(point: Vector3, camera: Camera, targets: Object3D[], obstacles: Mesh[]) {
  const screen = point.clone().project(camera);
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2(screen.x, screen.y), camera);
  const surface = ray.intersectObjects(targets, false)[0];
  ray.far = (surface?.distance ?? point.distanceTo(ray.ray.origin)) - .001;
  return obstacles.some(mesh => mesh.visible && !targets.includes(mesh) && !Array.isArray(mesh.material)
    && mesh.material.opacity === 1 && ray.intersectObject(mesh, false).length > 0);
}

// Labels follow the rendered mesh, including scrubbing and manual camera changes.
export function meshPin(host: HTMLElement) {
  const root = document.createElement('div');
  root.className = 'mesh-pin';
  root.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  const line = document.createElement('i');
  root.append(line, label);
  root.hidden = true;
  host.appendChild(root);
  return {
    hide() { root.hidden = true; },
    dispose() { root.remove(); },
    show(text: string, point: Vector3, camera: Camera, panel: 'full' | 'left' | 'right' = 'full', covered = false) {
      const { x, y, z } = point.project(camera);
      root.hidden = ![x,y,z].every(n => Math.abs(n) <= 1);
      if (root.hidden) return;
      const width = host.clientWidth / (panel === 'full' ? 1 : 2);
      const height = host.clientHeight;
      const px = (x+1)*width/2;
      const py = (1-y)*height/2;
      const shift = x > 0 ? -1 : 1;
      // Leave room for a muscle name even near the centre of a narrow
      // comparison pane. Move the label end of the line, never its anchor.
      const room = panel === 'full' ? Math.min(110, Math.max(0, width - 10)) : 7;
      const left = shift > 0 ? Math.min(width-room-5, px+width*.12) : Math.max(room+5, px-width*.12);
      const top = py > height*.43 ? py - height*.21 : py + height*.22;
      root.style.transform = `translate(${panel === 'right' ? width : 0}px, 0)`;
      root.classList.toggle('pin-covered', covered);
      const caption = covered ? text + ' · 표시 지점 가려짐' : text;
      if (label.textContent !== caption) label.textContent = caption;
      if (covered) {
        label.style.maxWidth = (width - 14) + 'px';
        label.style.transform = py > height/2 ? 'translate(7px, 8px)'
          : 'translate(7px, ' + (height - 8) + 'px) translateY(-100%)';
        return;
      }
      label.style.maxWidth = Math.max(48, (shift > 0 ? width-left : left) - 5) + 'px';
      label.style.transform = `translate(${left}px,${top}px) translate(${shift > 0 ? 0 : -100}%, -50%)`;
      line.style.width = Math.hypot(left-px, top-py) + 'px';
      line.style.transform = `translate(${px}px,${py}px) rotate(${Math.atan2(top-py, left-px)}rad)`;
    },
  };
}

// Follow a real vertex in the region that changes most, on both sides of the comparison.
export function changePoint(shape: { group: Group; landmark?: { piece: number; index: number }; update(value: number): void }) {
  const parts = shape.group.children as Mesh[];
  shape.update(0);
  const base = parts.map(part => part.geometry.getAttribute('position').array.slice());
  shape.update(1);
  let score = -1, piece = 0, index = 0;
  parts.forEach((part, n) => {
    const vertices = part.geometry.getAttribute('position');
    for (let j=0; j<vertices.count; j++) {
      const distance = (vertices.getX(j)-base[n][j*3])**2 + (vertices.getY(j)-base[n][j*3+1])**2
        + (vertices.getZ(j)-base[n][j*3+2])**2;
      if (distance > score) { score = distance; piece = n; index = j; }
    }
  });
  if (shape.landmark) ({piece,index} = shape.landmark);
  shape.update(0);
  return () => {
    const part = parts[piece];
    return new Vector3().fromBufferAttribute(part.geometry.getAttribute('position'), index).applyMatrix4(part.matrixWorld);
  };
}
