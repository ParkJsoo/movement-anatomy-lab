import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import './styles.css';

const LocalLab = __LOCAL_LAB__ ? lazy(() => import('./App')) : null;
const BodyAtlas = lazy(() => import('./anatomy/BodyAtlas'));
const atlas = /^\/anatomy\/atlas\/?$/.test(window.location.pathname);
if (atlas) document.title = 'Movement Anatomy Lab · 상세 지도';
const AnatomyApp = lazy(() => import('./anatomy/AnatomyApp'));
const MotionStudy = lazy(() => import('./anatomy/MotionStudy'));
const studies = /^\/anatomy\/studies\/?$/.test(window.location.pathname);
const anatomy = /^\/anatomy\/?$/.test(window.location.pathname);
const lab = !atlas && !anatomy && !studies && LocalLab;
if (!lab && !atlas && !studies) document.title = 'Movement Anatomy Lab · 해부 구조 탐색';
if (studies) document.title = 'Movement Anatomy Lab · 운동 장면';
if (lab) document.title = '산소섭취 반응 — 운동생리학 랩';
createRoot(document.getElementById('root')!).render(
  <Suspense fallback={<p role="status">화면을 여는 중…</p>}>
    {lab && LocalLab ? <LocalLab /> : atlas ? <BodyAtlas /> : studies ? <MotionStudy /> : <AnatomyApp />}
  </Suspense>,
);
