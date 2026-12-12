import type { Material, Intersection } from 'three';

export interface Display { hidden: string[]; faded: string[] }
export const allSolid: Display = { hidden:[], faded:[] };

export function validDisplay(value: unknown, ids: Set<string>, selected: string | null): value is Display {
  const display = value as Display;
  if (!display || !Array.isArray(display.hidden) || !Array.isArray(display.faded)) return false;
  const changed = [...display.hidden, ...display.faded];
  return changed.length === new Set(changed).size && changed.every(id => ids.has(id)) &&
    (!selected || !display.hidden.includes(selected));
}

export function showSurface(state: Display, id: string) {
  return state.hidden.includes(id) ? {...state, hidden:state.hidden.filter(key => key !== id)} : state;
}

export function setOpacity(material: Material, opacity: number) {
  material.opacity = opacity;
  if (material.transparent !== (opacity < 1)) {
    material.transparent = opacity < 1;
    material.depthWrite = !material.transparent;
    material.needsUpdate = true;
  }
}

// Let a tap reach an opaque structure under the translucent surface.
export function pickSurface(hits: Intersection[], display = allSolid) {
  return hits.find(hit => !display.faded.includes(hit.object.name)) ?? hits[0];
}
