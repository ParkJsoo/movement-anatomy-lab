import { useState } from 'react';

type Props = { src: string; alt: string; caption: string };

export function StillImage(props: Props) {
  // Replace the previous image before the next phase starts loading.
  return <Frame key={props.src} {...props} />;
}

function Frame({ src, alt, caption }: Props) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  if (status === 'failed') return <p>정적 그림을 표시할 수 없습니다. 설명을 읽거나 다시 시도하세요.</p>;
  return <figure>
    <img src={src} alt={alt} hidden={status !== 'ready'}
      onLoad={() => setStatus('ready')} onError={() => setStatus('failed')} />
    <figcaption>{status === 'ready' ? caption : '정적 그림을 불러오는 중…'}</figcaption>
  </figure>;
}
