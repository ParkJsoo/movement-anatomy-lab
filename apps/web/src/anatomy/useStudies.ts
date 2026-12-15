import { useEffect, useState } from 'react';
import { loadCatalog, type Study } from './motion';

export const configuredCatalog = import.meta.env.VITE_ANATOMY_STUDIES_URL as string | undefined;
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : '운동 장면을 열지 못했습니다.';

export function useStudies() {
  const [catalog, setCatalog] = useState<{ studies: Study[]; url: URL; archives?: unknown } | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!configuredCatalog) return;
    const controller = new AbortController();
    setError('');
    try {
      const url = new URL(configuredCatalog, window.location.origin);
      loadCatalog(url, controller.signal, __CATALOG_SHA__ || undefined).then(data => {
        if (!controller.signal.aborted) setCatalog({ ...data, url });
      }).catch(error => {
        if (!controller.signal.aborted) setError(errorMessage(error));
      });
    } catch (error) { setError(errorMessage(error)); }
    return () => controller.abort();
  }, [attempt]);
  return { catalog, error, retry: () => setAttempt(attempt + 1) };
}
