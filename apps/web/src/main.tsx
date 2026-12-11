import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import App from './App';
import './styles.css';

const AnatomyApp = lazy(() => import('./anatomy/AnatomyApp'));
const anatomy = /^\/anatomy\/?$/.test(window.location.pathname);
if (anatomy) document.title = 'Movement Anatomy Lab · 해부 구조 탐색';
createRoot(document.getElementById('root')!).render(anatomy
  ? <Suspense fallback={<p role="status">해부 탐색 화면을 여는 중…</p>}><AnatomyApp /></Suspense>
  : <App />);
