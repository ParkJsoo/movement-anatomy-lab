import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import { motions } from './anatomy/motions';
import './styles.css';

const BodyAtlas = lazy(() => import('./anatomy/BodyAtlas'));
const MotionStudy = lazy(() => import('./anatomy/MotionStudy'));
const AnatomyApp = lazy(() => import('./anatomy/AnatomyApp'));

const id = new URLSearchParams(location.search).get('motion');
const motion = motions.find(m=>m.id===id);
const path = window.location.pathname.replace(/\/$/, '');
const [Page, title] = !path && motion
  ? [motion.page, '전신 '+motion.label] as const
  : path === '/anatomy/atlas' ? [BodyAtlas, '상세 지도'] as const
  : path === '/anatomy/studies' ? [MotionStudy, '운동 장면'] as const
  : [AnatomyApp, '해부 구조 탐색'] as const;
document.title = 'Movement Anatomy Lab · ' + title;

createRoot(document.getElementById('root')!).render(
  <Suspense fallback={<p role="status">화면을 여는 중…</p>}>
    <Page />
  </Suspense>,
);
