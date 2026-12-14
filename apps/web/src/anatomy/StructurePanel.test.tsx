import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { MotionStructure, Study } from './motion';
import { sceneGuide } from './sceneGuide';
import { StructurePanel } from './StructurePanel';

afterEach(cleanup);
it('선택한 구조에 설명이 있는 구간만 연결하고 다른 시점의 역할을 현재처럼 표시하지 않는다', () => {
  const study = { clips:[{label:'첫째'},{label:'둘째'}], phases:[{label:'시작'}, {label:'굴곡',structureNotes:[{
    structureId:'muscle',anatomy:'구조 설명',observation:'굴곡 구간 설명',reference:{label:'출처',url:'https://example.com'},
  }]}] } as unknown as Study;
  const muscle = {id:'muscle',name:'표시 근육',layer:'deep'} as MotionStructure;
  const bone = {id:'bone',name:'이웃 뼈',layer:'bones'} as MotionStructure;
  const seek = vi.fn(), pick = vi.fn();
  const props = {guide:sceneGuide(study, 0, 0, false),display:{hidden:[],faded:[]},change:vi.fn(),study,structures:[muscle,bone],layers:[],isolated:false,seek,pick,
    clear:vi.fn(),zoom:vi.fn(),isolate:vi.fn(),toggleLayer:vi.fn(),reset:vi.fn()};
  const view = render(<StructurePanel {...props} phase={0} />);
  fireEvent.click(screen.getByRole('button',{name:'표시 근육'}));
  expect(pick).toHaveBeenCalledWith('muscle');
  view.rerender(<StructurePanel {...props} phase={0} selection={muscle}/>);
  expect(screen.queryByText('굴곡 구간 설명')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'굴곡 설명'}));
  expect(seek).toHaveBeenCalledWith(1);
  view.rerender(<StructurePanel {...props} phase={1} selection={muscle} guide={sceneGuide(study, 1, 1, false, muscle.id)}/>);
  expect(screen.queryByText('굴곡 구간 설명')).toBeNull();
  expect(screen.getByText('구조 설명')).toBeInTheDocument();
  expect(screen.getByText(/별도 관찰 설명이 없습니다/)).toBeInTheDocument();
  view.rerender(<StructurePanel {...props} phase={1} selection={muscle} guide={sceneGuide(study, 1, 1, true, muscle.id)}/>);
  expect(screen.getByText('굴곡 구간 설명')).toBeInTheDocument();
  expect(screen.getByText('일반 해부와 출처').parentElement).not.toHaveAttribute('open');
  fireEvent.click(screen.getByText('일반 해부와 출처'));
  expect(screen.getByRole('link')).toHaveAttribute('href','https://example.com');
  view.rerender(<StructurePanel {...props} phase={1} selection={bone}/>);
  expect(screen.getByText(/단계별 설명이 없습니다/)).toBeInTheDocument();
  expect(screen.queryByRole('link')).toBeNull();
});
