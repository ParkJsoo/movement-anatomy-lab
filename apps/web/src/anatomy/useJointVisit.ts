import { useEffect, useRef, useState } from 'react';
import { supportsElbow } from './elbowPose';
import { supportsWrist } from './wristPose';
import type { Study } from './motion';

export function availableJoints(studies: Study[] = []) {
  return { elbow: studies.find(supportsElbow), wrist: studies.find(supportsWrist) };
}

type Joint = keyof ReturnType<typeof availableJoints>;
type Visit = { joint: Joint; id: number };

// A home visit owns its own stack. A reload or a copied URL starts at the body.
// Only a click adds an entry, never a drag or a camera update.
export function useJointVisit(studies?: Study[]) {
  const joints = availableJoints(studies);
  const [owner] = useState(() => crypto.getRandomValues(new Uint32Array(4)).join("-"));
  const [visit, setVisit] = useState<Visit>();
  const serial = useRef(0);
  const closing = useRef(false);
  useEffect(() => {
    function pop() {
      closing.current = false;
      const next = history.state?.bodyJoint;
      setVisit(next?.owner === owner && (next.joint === 'elbow' || next.joint === 'wrist')
        ? { joint: next.joint, id: next.id } : undefined);
    }
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, [owner]);

  function close() {
    if (closing.current) return;
    if (history.state?.bodyJoint?.owner === owner) {
      closing.current = true;
      history.back();
    } else setVisit(undefined);
  }

  const active = visit && joints[visit.joint] ? visit : undefined;
  function entry(joint: Joint) {
    return {
      open: active?.joint === joint,
      enter() {
        if (active || closing.current || !joints[joint]) return;
        const next = { joint, id: ++serial.current };
        // Reloading an open joint shows the body again, but retains the
        // extra history entry. Count only entries we add on this visit.
        const depth = (history.state?.bodyJoint?.depth ?? 0) + 1;
        try { history.pushState({ ...history.state, bodyJoint: { ...next, owner, depth } }, ''); }
        catch { /* The dialog still works in a restricted browsing context. */ }
        setVisit(next);
      },
      close,
    };
  }
  return { ...joints, active, entry };
}
