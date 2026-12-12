import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import App from './App';
import './styles.css';

const BodyAtlas = lazy(() => import('./anatomy/BodyAtlas'));
const atlas = /^\/anatomy\/atlas\/?$/.test(window.location.pathname);
if (atlas) document.title = 'Movement Anatomy Lab · 전신 지도';
const AnatomyApp = lazy(() => import('./anatomy/AnatomyApp'));
const MotionStudy = lazy(() => import('./anatomy/MotionStudy'));
const studies = /^\/anatomy\/studies\/?$/.test(window.location.pathname);
const anatomy = /^\/anatomy\/?$/.test(window.location.pathname);
if (anatomy) document.title = 'Movement Anatomy Lab · 해부 구조 탐색';
if (studies) document.title = 'Movement Anatomy Lab · 운동 장면';
createRoot(document.getElementById('root')!).render(atlas || anatomy || studies
  ? <Suspense fallback={<p role="status">해부 탐색 화면을 여는 중…</p>}>{atlas ? <BodyAtlas /> : studies ? <MotionStudy /> : <AnatomyApp />}</Suspense>
  : <App />);
