// Apply the bound to decoded bytes, including compressed and chunked responses.
// Keep the deadline active until the last chunk, even after headers arrive.
export async function fetchAsset(url: string | URL, signal: AbortSignal, limit: number, timeoutMs = 60_000): Promise<ArrayBuffer> {
  signal.throwIfAborted();
  const controller = new AbortController();
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  const stop = () => {
    controller.abort();
    void reader?.cancel().catch(() => {});
  };
  signal.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(stop, timeoutMs);
  const tooLarge = new Error('자산 파일이 허용한 크기를 넘었습니다.');
  try {
    const response = await fetch(url, {
      signal: controller.signal, redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
    });
    reader = response.body?.getReader();
    if (controller.signal.aborted) {
      stop();
      controller.signal.throwIfAborted();
    }
    if (!response.ok || !reader) throw Error();
    const length = Number(response.headers.get('Content-Length'));
    // Cross-origin responses may hide Content-Encoding. In that case rely
    // on the stream instead of comparing compressed and uncompressed sizes.
    if (response.type !== 'cors' && !response.headers.has('Content-Encoding') && length > limit) throw tooLarge;
    let data = new Uint8Array(0);
    let used = 0;
    for (;;) {
      const { done, value } = await reader.read();
      controller.signal.throwIfAborted();
      if (done) return used === data.length ? data.buffer : data.buffer.slice(0, used);
      const next = used + value.byteLength;
      if (next > limit) throw tooLarge;
      if (next > data.length) {
        // Grow with actual traffic. Do not allocate large buffers from an
        // untrusted manifest or Content-Length before receiving data.
        const grown = new Uint8Array(Math.min(limit, Math.max(next, data.length * 2, 65_536)));
        grown.set(data);
        data = grown;
      }
      data.set(value, used);
      used = next;
    }
  } catch (error) {
    signal.throwIfAborted();
    if (controller.signal.aborted) throw Error('자산을 불러오는 시간이 초과되었습니다. 다시 시도하세요.');
    stop();
    if (error === tooLarge) throw error;
    throw Error('자산을 불러오지 못했습니다. 연결과 파일을 확인한 뒤 다시 시도하세요.');
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
    reader?.releaseLock();
  }
}

// Verify after bounded streaming so the browser does not buffer an unlimited
// response for a fetch integrity check. Accept the formats already in use.
export async function digestOf(data: ArrayBuffer, format: 'hex' | 'sri' = 'hex') {
  if (!crypto.subtle) throw Error('자산 검증을 위해 HTTPS 또는 로컬호스트로 열어 주세요.');
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  if (format === 'sri') return 'sha256-' + btoa(String.fromCharCode(...bytes));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function assetJson(data: ArrayBuffer): unknown {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
  } catch {
    // Native parse errors can include fragments of the response.
    throw Error('자산 파일의 형식을 확인할 수 없습니다.');
  }
}

// A failed component invalidates the entire group. Stop its siblings without
// cancelling the caller or any other independent request.
export async function assetGroup<T>(signal: AbortSignal, load: (group: AbortSignal) => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal.addEventListener('abort', stop, { once: true });
  try {
    return await load(controller.signal);
  } catch (error) {
    stop();
    throw error;
  } finally {
    signal.removeEventListener('abort', stop);
  }
}
