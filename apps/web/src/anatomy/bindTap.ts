// OrbitControls owns pointer capture. Recognize taps without interrupting its gestures.
export function bindTap(canvas: HTMLCanvasElement, pick: (event: PointerEvent) => void) {
  let start: { id: number; x: number; y: number } | null = null;
  // During comparison, the second finger may land on the other canvas.
  const interrupt = (event: PointerEvent) => {
    if (start && start.id !== event.pointerId) start = null;
  };
  const down = (event: PointerEvent) => {
    start = !start && event.isPrimary && event.button === 0
      ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  };
  const move = (event: PointerEvent) => {
    if (start?.id === event.pointerId && Math.hypot(start.x - event.clientX, start.y - event.clientY) > 5) {
      start = null;
    }
  };
  const cancel = (event: PointerEvent) => {
    if (start?.id === event.pointerId) start = null;
  };
  const up = (event: PointerEvent) => {
    move(event);
    if (start?.id !== event.pointerId) return;
    start = null;
    if (event.button === 0) pick(event);
  };
  canvas.ownerDocument.addEventListener('pointerdown', interrupt, true);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('lostpointercapture', cancel);
  return () => {
    canvas.ownerDocument.removeEventListener('pointerdown', interrupt, true);
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', cancel);
    canvas.removeEventListener('lostpointercapture', cancel);
  };
}
