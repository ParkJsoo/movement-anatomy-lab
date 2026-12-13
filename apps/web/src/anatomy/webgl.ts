import { WebGLRenderer } from 'three';

export type RenderFailure = 'unavailable' | 'lost' | 'scene' | 'data';

class ContextError extends Error {
  constructor(readonly reason: 'unavailable' | 'lost') { super(reason); }
}

export function renderFailure(error: unknown): RenderFailure {
  return error instanceof ContextError ? error.reason : 'scene';
}

export function createRenderer({ alpha = false } = {}) {
  // Use the actual canvas. A separate probe could work yet exhaust the last
  // available context before the viewer starts, especially in comparison mode.
  const canvas = document.createElement('canvas');
  for (const antialias of [true, false]) {
    let context: WebGL2RenderingContext | null;
    try {
      context = canvas.getContext('webgl2', { alpha, antialias });
    } catch {
      continue;
    }
    if (!context) continue;
    if (context.isContextLost()) throw new ContextError('lost');
    return new WebGLRenderer({ canvas, context, alpha, antialias });
  }
  throw new ContextError('unavailable');
}
