import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import type { SimulationRequest } from './types';
import { resultFixture } from './test-fixtures';

afterEach(() => vi.unstubAllGlobals());
function successfulFetch() {
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async (_, init) => ({ ok: true, json: async () => resultFixture(JSON.parse(init!.body as string) as SimulationRequest) }) as Response);
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}
describe('explanation and experiment views', () => {
  it('explains the displayed API sample when a selected time lies between samples', async () => {
    successfulFetch(); const user = userEvent.setup();
    render(<App />); await screen.findByTestId('simulation-result');
    await user.click(screen.getByRole('button', { name: '02 직접 실험' }));
    fireEvent.change(screen.getByLabelText('시점 직접 입력'), { target: { value: '59.9' } });
    const explanation = screen.getByRole('region', { name: '현재 결과 해석' });
    expect(within(screen.getByRole('table', { name: '선택 시점에 가장 가까운 실제 계산 표본' })).getByRole('cell', { name: '60' })).toBeVisible();
    expect(explanation).toHaveTextContent('목표 1.500 L/min');
    expect(explanation).toHaveTextContent('올라갑니다');
    expect(explanation).not.toHaveTextContent('변화가 없으므로');
  });
  it('runs a named example and preserves separate drafts while switching condition tabs', async () => {
    const fetcher = successfulFetch(); const user = userEvent.setup();
    render(<App />); await screen.findByTestId('simulation-result');
    await user.click(screen.getByRole('button', { name: '예제 불러오기: 짧은 운동 비교' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    const request = JSON.parse(fetcher.mock.calls[1][1]!.body as string) as SimulationRequest;
    expect(request.scenarios.map(s => s.events[2].at_s)).toEqual([90, 90]);
    expect(request.scenarios.map(s => s.duration_s)).toEqual([360, 360]);
    await user.click(screen.getByRole('button', { name: '02 직접 실험' }));
    await user.click(screen.getByRole('tab', { name: '조건 A' }));
    fireEvent.change(screen.getByLabelText('조건 A 상승 시간상수'), { target: { value: '35.5' } });
    await user.click(screen.getByRole('tab', { name: '조건 B' }));
    expect(screen.queryByLabelText('조건 A 상승 시간상수')).not.toBeInTheDocument();
    expect(screen.getByLabelText('조건 B 상승 시간상수')).toHaveValue(60);
    await user.click(screen.getByRole('tab', { name: '조건 A' }));
    expect(screen.getByLabelText('조건 A 상승 시간상수')).toHaveValue(35.5);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status')).toHaveTextContent('이전 실행 결과');
  });
  it('preserves selected time, draft, result ID and request count when switching modes', async () => {
    const fetcher = successfulFetch(); const user = userEvent.setup();
    render(<App />);
    await screen.findByTestId('simulation-result');
    const id = screen.getByTestId('simulation-result').getAttribute('data-result-id');
    fireEvent.change(screen.getByLabelText('살펴볼 시점'), { target: { value: '120' } });
    await user.click(screen.getByRole('button', { name: '02 직접 실험' }));
    fireEvent.change(screen.getByLabelText('조건 A 상승 시간상수'), { target: { value: '60' } });
    expect(screen.getByRole('status')).toHaveTextContent('이전 실행 결과');
    await user.click(screen.getByRole('button', { name: '01 설명 보기' }));
    expect(screen.getByTestId('simulation-result')).toHaveAttribute('data-result-id', id!);
    expect(screen.getByLabelText('살펴볼 시점')).toHaveValue('120');
    await user.click(screen.getByRole('button', { name: '02 직접 실험' }));
    expect(screen.getByLabelText('조건 A 상승 시간상수')).toHaveValue(60);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('does not assign an unexecuted comparison condition the existing interpretation', async () => {
    successfulFetch(); const user = userEvent.setup();
    render(<App />); await screen.findByTestId('simulation-result');
    await user.click(screen.getByRole('button', { name: '02 직접 실험' }));
    await user.click(screen.getByRole('button', { name: /비교 조건 추가/ }));
    expect(screen.getByRole('region', { name: '현재 결과 해석' })).toHaveTextContent('조건 B는 아직 실행하지 않았습니다');
    expect(within(screen.getByRole('table', { name: '선택 시점에 가장 가까운 실제 계산 표본' })).queryByRole('rowheader', { name: 'B' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('선택 구간 정보')).toHaveTextContent('아직 실행하지 않았습니다');
  });
  it('runs both explicit comparison inputs, provides accessible table and theoretical metrics', async () => {
    const fetcher = successfulFetch(); const user = userEvent.setup();
    render(<App />); await screen.findByTestId('simulation-result');
    await user.click(screen.getByRole('button', { name: '02 직접 실험' }));
    await user.click(screen.getByRole('button', { name: /비교 조건 추가/ }));
    expect(screen.getByLabelText('조건 B 상승 시간상수')).toHaveValue(60);
    await user.click(screen.getByRole('button', { name: '시뮬레이션 실행' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    const request = JSON.parse(fetcher.mock.calls[1][1]!.body as string) as SimulationRequest;
    expect(request.scenarios).toHaveLength(2);
    expect(request.scenarios[0].tau_on_s).toBe(30);
    expect(request.scenarios[1].tau_on_s).toBe(60);
    expect(request.units).toEqual({ time: 's', vo2: 'L/min', load: 'dimensionless' });
    await user.click(screen.getByText('전체 수치 표'));
    expect(screen.getByRole('table', { name: /조건 A 계산 결과/ })).toBeVisible();
    expect(screen.getByRole('columnheader', { name: '계산값 (L/min)' })).toBeVisible();
    await user.click(screen.getByText('구간별 반응 시간'));
    expect(screen.getAllByText('구간 내 도달').length).toBeGreaterThan(0);
    expect(screen.getByRole('img', { name: '시간에 따른 산소섭취 목표값과 계산값' })).toBeVisible();
  });
  it('keeps failed conditions visible alongside the previous successful result', async () => {
    const fetcher = successfulFetch(); const user = userEvent.setup();
    render(<App />); await screen.findByTestId('simulation-result');
    await user.click(screen.getByRole('button', { name: '02 직접 실험' }));
    fireEvent.change(screen.getByLabelText('조건 A 하강 시간상수'), { target: { value: '80' } });
    fetcher.mockRejectedValueOnce(new TypeError('offline'));
    await user.click(screen.getByRole('button', { name: '시뮬레이션 실행' }));
    await screen.findByRole('alert');
    expect(screen.getByLabelText('조건 A 하강 시간상수')).toHaveValue(80);
    expect(screen.getByTestId('simulation-result')).toHaveAttribute('data-result-id', 'test-result');
    expect(screen.getByRole('status')).toHaveTextContent('이전 실행 결과');
    await user.click(screen.getByRole('button', { name: '다시 실행' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('현재 설정의 계산 결과');
  });
  it('exports the last successful canonical settings rather than unrun edits', async () => {
    successfulFetch(); const user = userEvent.setup();
    let exported = '';
    vi.stubGlobal('Blob', class { constructor(parts: string[]) { exported = parts.join(''); } });
    const OriginalURL = URL;
    vi.stubGlobal('URL', class extends OriginalURL { static createObjectURL = vi.fn(() => 'blob:test'); static revokeObjectURL = vi.fn(); });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<App />); await screen.findByTestId('simulation-result');
    await user.click(screen.getByRole('button', { name: '02 직접 실험' }));
    fireEvent.change(screen.getByLabelText('조건 A 상승 시간상수'), { target: { value: '70' } });
    await user.click(screen.getByRole('button', { name: '실험 기록 저장' }));
    expect(exported).toContain('상승 시간상수: 30초');
    expect(exported).not.toContain('상승 시간상수: 70초');
    expect(exported).not.toContain('test-result');
    expect(exported).toContain('현재 편집 중인 조건은 포함하지 않았습니다');
    expect(screen.getByLabelText('조건 A 상승 시간상수')).toHaveValue(70);
    click.mockRestore();
  });

});
