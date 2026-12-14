import type { SceneGuide } from './sceneGuide';

export function StructureText({ guide }: { guide: SceneGuide }) {
  const { observation, note } = guide;
  if (!note) return null;
  return <>
    {observation ? <p>{observation}</p> : <p>이 조건과 단계에는 별도 관찰 설명이 없습니다.</p>}
    <details key={JSON.stringify([guide.scope, note.structureId, observation])}
      className="general-anatomy" open={!observation}>
      <summary>일반 해부와 출처</summary>
      <p>{note.anatomy}</p>
      <a href={note.reference.url} target="_blank" rel="noreferrer">{note.reference.label} ↗</a>
    </details>
  </>;
}

export function DemandText({ items }: { items?: SceneGuide['demand'] }) {
  if (!items?.length) return null;
  const rows = items.length === 2 && items[0].text === items[1].text
    ? [{ label: '두 조건 공통', text: items[0].text }] : items;
  return <>
    {rows.map(({ label, text }, index) => <p key={index}><b>{label}</b> · {text}</p>)}
    <a href="https://openstax.org/books/university-physics-volume-1/pages/10-6-torque"
      target="_blank" rel="noreferrer">OpenStax · 힘의 작용선과 회전 효과 ↗</a>
  </>;
}
