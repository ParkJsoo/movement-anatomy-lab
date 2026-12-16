import { lazy } from 'react';
import type { MotionEntry } from './types';

// Only local, explicitly registered module loaders may supply executable code.
export function motionPage(motion:MotionEntry) {
  return lazy(async()=>{
    try {
      const [{default:Player},{default:definition}] = await Promise.all([
        import('./FullBodyPlayer'),motion.load(),
      ]);
      return {default:()=> <Player motion={motion} definition={definition}/>};
    } catch {
      return {default:()=> <main role="alert">
        <p>{motion.label} 화면을 불러오지 못했습니다.</p>
        <button onClick={()=>location.reload()}>다시 시도</button> <a href="/">전신 탐색으로</a>
      </main>};
    }
  });
}
