import { useCallback, useEffect, useRef } from 'react';
import { ChevronsLeftRight, ChevronsUpDown } from 'lucide-react';
import type { MotionControl } from './types';

type Props = {
  control:MotionControl;
  handle:{current:HTMLButtonElement|null};
  player:{phase:number; pause:()=>void; seek:(phase:number)=>void};
  onUndo:(phase:number)=>void;
};
type Drag = {id:number; start:number; phase:number; travel:number; changed:boolean};

// Preserve the last meaningful undo point at clamped endpoints.
const changed = (from:number,to:number)=>Math.abs(from-Math.max(0,Math.min(1,to)))>1e-8;

export function MotionHandle({control,handle,player,onUndo}:Props) {
  const drag = useRef<Drag|null>(null);
  const horizontal = control.axis==='x';
  const {seek,phase} = player;
  const cancel = useCallback(()=>{
    const start = drag.current;
    if (!start) return;
    drag.current = null;
    if (handle.current?.hasPointerCapture(start.id)) handle.current.releasePointerCapture(start.id);
    seek(start.phase);
  },[handle,seek]);

  useEffect(()=>{
    const interrupt = (event:PointerEvent)=>{
      if (drag.current && event.pointerId!==drag.current.id && !handle.current?.contains(event.target as Node)) cancel();
    };
    const escape = (event:KeyboardEvent)=>{ if (event.key==='Escape') cancel(); };
    const hide = ()=>{ if (document.hidden) cancel(); };
    document.addEventListener('pointerdown',interrupt,true);
    document.addEventListener('keydown',escape);
    document.addEventListener('visibilitychange',hide);
    window.addEventListener('blur',cancel);
    return ()=>{
      // Unmount must preserve the last displayed pose.
      document.removeEventListener('pointerdown',interrupt,true);
      document.removeEventListener('keydown',escape);
      document.removeEventListener('visibilitychange',hide);
      window.removeEventListener('blur',cancel);
    };
  },[cancel,handle]);

  return <button type="button" className="fb-handle" ref={handle} data-axis={control.axis}
    aria-label={control.label} title={horizontal?'좌우로 끌거나 방향키로 자세 조절':'위아래로 끌거나 방향키로 자세 조절'}
    onClick={event=>{
      if (event.detail!==0 || drag.current) return;
      const next = control.toggle(phase);
      if (changed(phase,next)) onUndo(phase);
      seek(next);
    }}
    onPointerDown={event=>{
      if (drag.current) {
        if (drag.current.id!==event.pointerId) cancel();
        return;
      }
      if (!event.isPrimary || event.button!==0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const travel = Math.max(80,Number(event.currentTarget.dataset.travel)||160);
      drag.current = {id:event.pointerId,start:horizontal?event.clientX:event.clientY,phase,travel,changed:false};
      player.pause();
    }}
    onPointerMove={event=>{
      const start = drag.current;
      if (start?.id!==event.pointerId) return;
      const delta = (horizontal?event.clientX:event.clientY)-start.start;
      const next = control.drag(start.phase,delta/start.travel);
      start.changed = changed(start.phase,next);
      seek(next);
    }}
    onPointerUp={event=>{
      const start = drag.current;
      if (start?.id!==event.pointerId) return;
      drag.current = null;
      if (start.changed) onUndo(start.phase);
    }}
    onLostPointerCapture={event=>{ if (drag.current?.id===event.pointerId) cancel(); }}
    onPointerCancel={event=>{ if (drag.current?.id===event.pointerId) cancel(); }}
    onKeyDown={event=>{
      const positive = event.key===(horizontal?'ArrowRight':'ArrowDown');
      if (!positive && event.key!==(horizontal?'ArrowLeft':'ArrowUp')) return;
      event.preventDefault();
      if (drag.current) return;
      const next = control.step(phase,positive?1:-1);
      if (!event.repeat && changed(phase,next)) onUndo(phase);
      seek(next);
    }}>
    {control.followHandleLabel && <span aria-hidden="true">{control.followHandleLabel}</span>}
    {horizontal ? <ChevronsLeftRight size={19}/> : <ChevronsUpDown size={19}/>}
  </button>;
}
