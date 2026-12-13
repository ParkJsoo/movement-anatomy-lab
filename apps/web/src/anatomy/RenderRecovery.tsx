import type { RenderFailure } from './webgl';
import './renderRecovery.css';

const messages: Record<RenderFailure, string> = {
  unavailable: '3D를 시작하지 못했습니다. 이 탭에서 WebGL 2를 사용할 수 없습니다.',
  lost: '3D 연결이 중단되었습니다. 잠시 후 다시 시도해 주세요.',
  scene: '3D 장면을 표시하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  data: '전신 모형 자료를 불러오지 못했습니다. 연결 상태를 확인한 뒤 다시 시도해 주세요.',
};

export function RenderRecovery({ reason, retry }: { reason: RenderFailure; retry: () => void }) {
  return <div className="render-recovery">
    <strong>{messages[reason]}</strong>
    {(reason === 'unavailable' || reason === 'lost') &&
      <details>
        <summary>3D가 계속 안 보인다면</summary>
        <p>PC의 Chrome에서는 설정 → 시스템에서 ‘가능한 경우 그래픽 가속 사용’을 확인하세요.
          설정을 바꿨다면 작업을 저장하고 Chrome을 다시 시작하세요.</p>
        <p>설정이 없거나 문제가 계속되면 브라우저를 업데이트하거나 다른 브라우저로 열어 보세요.
          기기나 관리 정책에 따라 WebGL 2가 제한될 수 있습니다.</p>
      </details>}
    <button type="button" onClick={retry}>{reason === 'data' ? '자료 다시 시도' : '3D 다시 시도'}</button>
  </div>;
}
