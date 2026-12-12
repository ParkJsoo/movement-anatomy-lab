import { Raycaster, Vector2, Vector3, type Mesh, type Camera, type Group, type Object3D } from 'three';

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
