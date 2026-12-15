import { createFocusTracker, focusTrack } from './focusTrack';
import { supportsSquatViews } from './squatViews';
import type { MotionClip, Study } from './motion';
import { describe, expect, it } from 'vitest';
import { assertStudyStructureNotes, decodeMotion, matchingFrame, mergeBounds, parseCatalog, phaseForFrame } from './motion';
import { muscleReference, motionStudyVersion, validateMotionScene } from './motionScene';

const identity = { clip: 'standing-test-v1', asset: 'test-surface-v1', explanation: 'test-explanation-v1' };
const source = { identity, manifestSha256: 'a'.repeat(64), manifest: 'standing/motion-manifest.json', label: '서서', condition: '무릎을 편 자세', starts: [0, 1] };
const alternate = { ...source, identity: { ...identity, clip: 'seated-test-v1' }, label: '앉아서' };
const manifest = {
  identity, schemaVersion: 1, frameCount: 2, fps: 24, coordinateScale: 2,
  layout: 'structure order of mesh.json, then frame, vertex, XYZ; signed Int16 little-endian',
};
const preciseManifest = {
  ...manifest, schemaVersion: 2, coordinateScale: 1,
  layout: 'structure order of mesh.json, then frame, vertex, XYZ; Float32 little-endian',
};
const attributions = [{ credit: '테스트 자산', source: 'https://example.com/source', license: '테스트 라이선스',
  licenseUrl: 'https://example.com/license', changes: '좌표 테스트' }];
const topology = [
  { id: 'A', name: '테스트 뼈', sourceLayer: 'bones', count: 3, idx: [0, 1, 2] },
  { id: 'B', name: '테스트 힘줄', sourceLayer: 'tendons', count: 3, idx: [0, 1, 2] },
];
const samples = () => {
  const buffer = new ArrayBuffer(2 * 2 * 3 * 3 * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < buffer.byteLength / 2; i++) view.setInt16(2 * i, i + 1, true);
  return buffer;
};

describe('운동 클립', () => {
  it('고정된 발 지지선을 좌표 배율과 무관하게 mm로 읽고 해부 표면의 화면 범위를 유지한다', () => {
    const supportReferenceMm = [[-72, -44, -77], [-128, -174, -77]];
    expect(decodeMotion(source, manifest, topology, samples()).supportReference).toBeUndefined();
    for (const format of [manifest, preciseManifest]) {
      const buffer = format === manifest ? samples() : new ArrayBuffer(36 * 4);
      const clip = decodeMotion(source, { ...format, supportReferenceMm }, topology, buffer);
      expect(clip.supportReference).toEqual([[-72, -77, 44], [-128, -77, 174]]);
      const bounds = decodeMotion(source, format, topology, buffer).bounds;
      expect(clip.bounds).toEqual(bounds);
      const distant = { ...format, supportReferenceMm: [[-72, -44, -32768], [-128, -174, -32768]] };
      expect(decodeMotion(source, distant, topology, buffer).bounds).toEqual(bounds);
    }
  });

  it('형식이 틀리거나 높이가 다르거나 길이가 없는 지지선을 거부한다', () => {
    const p = [1, 2, 3];
    for (const supportReferenceMm of [null, [], [p], [p, p], [p, [2, 3, 4]], [p, [1, 3]],
      [p, [Infinity, 2, 3]], [p, [NaN, 3, 3]], [p, ['2', 3, 3]], [p, [40000, 2, 3]]])
      expect(() => decodeMotion(source, { ...manifest, supportReferenceMm }, topology, samples())).toThrow(/지지/);
  });

  it('기울어진 부착면 사이의 작은 간격을 구조와 프레임별로 보존한다', () => {
    // The first surface lies on z = x / 2. Rounding both meshes to 1/32 mm
    // moves the second surface through it at x = 0.02 mm.
    const bone = [0, 0, 0, 2, 0, 1, 0, 2, 0];
    const tendon = [0.02, 0.1, 0.013, 1, 0.1, 0.503, 0.02, 0.8, 0.013];
    const buffer = new ArrayBuffer(36 * 4);
    const data = new DataView(buffer);
    [...bone, ...bone, ...bone, ...tendon].forEach((value, i) => data.setFloat32(i * 4, value, true));
    const motion = decodeMotion(source, preciseManifest, topology, buffer);
    expect(motion.bounds).toEqual([[0, 0, -2], [2, 1, -0]]);
    const positions = new Float32Array(9);
    motion.writeWorldPositions('B', 1, positions);
    for (let i = 0; i < positions.length; i += 3) {
      expect(positions[i + 1] - positions[i] / 2).toBeCloseTo(0.003, 6);
      expect(positions[i + 2]).toBe(Math.fround(-tendon[i + 1]));
    }
  });

  it('좌표 부호화와 버전, 크기, 배율이 맞지 않거나 잘못된 실수 좌표가 있으면 거부한다', () => {
    const buffer = new ArrayBuffer(36 * 4);
    expect(() => decodeMotion(source, preciseManifest, topology, samples())).toThrow();
    expect(() => decodeMotion(source, { ...preciseManifest, schemaVersion: 1 }, topology, buffer)).toThrow();
    expect(() => decodeMotion(source, { ...manifest, schemaVersion: 2 }, topology, samples())).toThrow();
    expect(() => decodeMotion(source, { ...preciseManifest, coordinateScale: 32 }, topology, buffer)).toThrow();
    for (const invalid of [NaN, Infinity, -Infinity, 1e35]) {
      new DataView(buffer).setFloat32(buffer.byteLength - 4, invalid, true);
      expect(() => decodeMotion(source, preciseManifest, topology, buffer)).toThrow();
    }
  });

  it('구조-프레임 순서의 little-endian 위치를 3D 좌표계로 읽는다', () => {
    const motion = decodeMotion(source, manifest, topology, samples());
    const positions = new Float32Array(9);
    motion.writeWorldPositions('B', 1, positions);
    expect(Array.from(positions.slice(0, 3))).toEqual([14, 15, -14.5]);
    expect(() => motion.writeWorldPositions('B', 2, positions)).toThrow();
  });

  it('버전·단계·인덱스·크기가 서로 일치하는 파일만 연다', () => {
    expect(() => decodeMotion(alternate, manifest, topology, samples())).toThrow();
    expect(() => decodeMotion({ ...source, starts: [0, 2] }, manifest, topology, samples())).toThrow();
    expect(() => decodeMotion(source, manifest, [{ ...topology[0], idx: [0, 1, 3] }], samples())).toThrow();
    expect(() => decodeMotion(source, manifest, topology, samples().slice(0, -2))).toThrow();
  });

  it('두 조건의 관찰 안내와 모형 한계는 함께 검증하고 저장 버전에 포함한다', () => {
    const catalog = (comparison: unknown) => parseCatalog({ version: 1, studies: [{
      id: 'pair', label: '비교', region: '관절', observation: '관찰', attributions, comparison,
      phases: [{ label: '시작', explanation: '준비' }, { label: '끝', explanation: '완료' }], clips: [source, alternate],
    }] })[0];
    const guide = { lookFor: '무릎 각도', limitation: '근육 생략' };
    for (const invalid of [null, [], {}, { lookFor: '각도' }, { ...guide, limitation: ' ' }, { ...guide, lookFor: 2 }])
      expect(() => catalog(invalid)).toThrow();
    const version = motionStudyVersion(catalog(guide));
    for (const changed of [undefined, { ...guide, limitation: '일부만' }, { ...guide, lookFor: '발 위치' }])
      expect(motionStudyVersion(catalog(changed))).not.toBe(version);
  });

  it.each(['discs', 'cartilage'])('인대와 %s 층을 따로 복원하고 양쪽에 있는 구조만 확대한다', layer => {
    const rows = topology.map((row, i) => ({ ...row, sourceLayer: i ? 'ligaments' : layer }));
    const a = decodeMotion(source, manifest, rows, samples());
    const b = decodeMotion(alternate, { ...manifest, identity: alternate.identity }, rows, samples());
    expect(a.structures.map(s => s.layer)).toEqual([layer, 'ligaments']);
    const catalog = (focusStructures: unknown) => parseCatalog({ version: 1, studies: [{
      id: 'pair', label: '비교', region: '관절', observation: '관찰', attributions, focusStructures,
      phases: [{ label: '시작', explanation: '준비' }, { label: '끝', explanation: '완료' }], clips: [source, alternate],
    }] })[0];
    for (const invalid of [null, [], 'A', [''], [2], ['A', 'A']]) expect(() => catalog(invalid)).toThrow();
    const study = catalog(['A', 'B']);
    expect(a.structures[0].bounds).toEqual([[0.5,1.5,-8.5],[8,9,-1]]);
    expect(a.structures[1].bounds).toEqual([[9.5,10.5,-17.5],[17,18,-10]]);
    expect(a.bounds).toEqual([[0.5,1.5,-17.5],[17,18,-1]]);
    expect(() => assertStudyStructureNotes({ ...study, initialStructure: 'missing' }, [a,b])).toThrow();
    expect(() => parseCatalog({ version: 1, studies: [{ ...study, initialStructure: [] }] })).toThrow();
    const framed = { ...study, focusStructures: undefined, frameStructures: ['A'] };
    expect(() => assertStudyStructureNotes(framed, [a,b])).not.toThrow();
    expect(() => assertStudyStructureNotes(framed, [a,{ ...b, structures: b.structures.slice(1) }])).toThrow(/확대/);
    expect(() => parseCatalog({ version: 1, studies: [{ ...framed, frameStructures: ['A','A'] }] })).toThrow();
    assertStudyStructureNotes(study, [a, b]);
    const legacy = decodeMotion(alternate, { ...manifest, identity: alternate.identity }, [rows[0], topology[1]], samples());
    expect(() => assertStudyStructureNotes({ ...study, focusStructures: undefined }, [a, legacy])).toThrow(/표시층/);
    expect(() => assertStudyStructureNotes(study, [a, { ...b, structures: b.structures.slice(1) }])).toThrow(/확대/);
    const scene = { version: 1, study: study.id, content: motionStudyVersion(study), clips: [a.identity, b.identity],
      frame: 1, variant: 0, compare: true, selected: 'A', layers: [layer], camera: null };
    expect(validateMotionScene(scene, study, [a, b])).toEqual(scene);
    expect(() => validateMotionScene({ ...scene, layers: ['ligaments'] }, study, [a, b])).toThrow();
  });

  it('재생 비율에 관계없이 두 클립을 같은 단계 안에 둔다', () => {
    const first = [0, 1, 14, 20, 29];
    const second = [0, 2, 7, 10, 35];
    expect(matchingFrame(first, 30, second, 37, 14)).toBe(7);
    expect(matchingFrame(first, 30, second, 37, 19)).toBe(9);
    for (let frame = 0; frame < 30; frame++) {
      const paired = matchingFrame(first, 30, second, 37, frame);
      expect(phaseForFrame(second, paired)).toBe(phaseForFrame(first, frame));
    }
  });

  it('조건별 단계, 출처가 연결된 구조, 부하 설명과 각 클립의 저장 판본을 검증한다', () => {
    const first = { label: '시작', explanation: '첫 단계', observations: { B: '힘줄' }, demand: '가상의 부하' };
    const end = { label: '종료', explanation: '끝 단계' };
    const guide = { observation: '선 자세', phases: [first, end] };
    const parse = (left?: unknown, right?: unknown) => parseCatalog({ version: 1, studies: [{
      id: 'pair', label: '비교', region: '관절', observation: '관찰', attributions,
      phases: [{ label: '시작', explanation: '준비', lessons: [{ id: 'demand', prompt: '힘' }],
        structureNotes: [{ structureId: 'B', anatomy: '위치', observation: '비교',
          reference: { label: '출처', url: 'https://example.com' } }] }, { label: '종료', explanation: '완료' }],
      clips: [{ ...source, guide: left }, { ...alternate, guide: right }],
    }] })[0];
    for (const bad of [null, {}, { ...guide, observation: ' ' }, { ...guide, phases: [first] },
      { ...guide, phases: [end, first] }, { ...guide, phases: [first, { ...end, demand: '부하' }] },
      ...[{ observations: { A: '무관' } }, { observations: { B: '' } }, { explanation: '' }, { demand: 3 }]
        .map(change => ({ ...guide, phases: [{ ...first, ...change }, end] }))])
      expect(() => parse(undefined, bad)).toThrow();
    const version = motionStudyVersion(parse(guide));
    for (const other of [parse(), parse(undefined, guide), parse({ ...guide, observation: '수정' }),
      ...[{ observations: { B: '수정' } }, { explanation: '수정' }, { demand: '수정' }]
        .map(change => parse({ ...guide, phases: [{ ...first, ...change }, end] }))])
      expect(motionStudyVersion(other)).not.toBe(version);
    const a = decodeMotion(source, manifest, topology, samples());
    const b = { ...a, structures: a.structures.slice(0, 1) };
    expect(() => assertStudyStructureNotes(parse(guide), [a, b])).not.toThrow();
    expect(() => assertStudyStructureNotes(parse(undefined, guide), [a, b])).toThrow(/조건별/);
  });

  it('선택 구조 설명에는 고유한 구조와 근거가 있어야 하고 저장 시 버전을 고정한다', () => {
    const a = decodeMotion(source, manifest, topology, samples());
    const b = decodeMotion(alternate, { ...manifest, identity: alternate.identity }, topology, samples());
    const note = { structureId: 'B', anatomy: '위치', observation: '관찰',
      reference: { label: '출처', url: 'https://example.com/reference' } };
    const catalog = (structureNotes?: unknown[]) => ({ version: 1, studies: [{
      id: 'test', label: '테스트', region: '부위', observation: '조건', attributions,
      phases: [{ label: '시작', explanation: '설명', structureNotes }, { label: '종료', explanation: '끝' }],
      clips: [source, alternate],
    }] });
    const before = parseCatalog(catalog())[0];
    const annotated = parseCatalog(catalog([note]))[0];
    expect(parseCatalog(catalog([])).map(motionStudyVersion)).toEqual([motionStudyVersion(before)]);
    expect(motionStudyVersion(annotated)).not.toBe(motionStudyVersion(before));
    expect(motionStudyVersion(parseCatalog(catalog([{ ...note, observation: '새 관찰' }]))[0]))
      .not.toBe(motionStudyVersion(annotated));
    expect(() => assertStudyStructureNotes(annotated, [a, b])).not.toThrow();
    expect(() => assertStudyStructureNotes(parseCatalog(catalog([{ ...note, structureId: 'missing' }]))[0], [a, b])).toThrow();
    expect(() => parseCatalog(catalog([note, note]))).toThrow();
    expect(() => parseCatalog(catalog([{ ...note, reference: { label: '출처', url: '#fragment' } }]))).toThrow();
  });

  it('비교 확대 범위에 서로 떨어진 두 자세의 구조를 모두 포함한다', () => {
    expect(mergeBounds([[4, 8, 3], [5, 12, 10]], [[-4, 18, 2], [4, 19, 9]]))
      .toEqual([[-4, 8, 2], [5, 19, 10]]);
  });

  it('카탈로그가 서로 다른 클립과 순서가 있는 단계 목록을 갖도록 한다', () => {
    const study = { id: 'test', label: '테스트', region: '테스트 부위', observation: '테스트 데이터', attributions,
      phases: [{ label: '시작', explanation: '설명' }, { label: '종료', explanation: '설명' }] };
    expect(parseCatalog({ version: 1, studies: [{ ...study, clips: [source, alternate] }] })).toHaveLength(1);
    expect(() => parseCatalog({ version: 1, studies: [{ ...study, clips: [source, source] }] })).toThrow();
    expect(() => parseCatalog({ version: 1, studies: [{ ...study, clips: [source, { ...alternate, starts: [0, 0] }] }] })).toThrow();
    const lesson = { id: 'sarcomere', prompt: '근육에서 근절까지 살펴봅니다.' };
    const withView = (initialView: unknown) => ({
      version: 1, studies: [{ ...study, initialView, clips: [source, alternate] }],
    });
    for (const view of ['front','back','side','above','oblique']) expect(parseCatalog(withView(view))[0].initialView).toBe(view);
    for (const invalid of [null, ['above'], 'unknown']) expect(() => parseCatalog(withView(invalid))).toThrow();
    const withLesson = (links: unknown[]) => ({
      version: 1, studies: [{ ...study, phases: [{ ...study.phases[0], lessons: links }, study.phases[1]], clips: [source, alternate] }],
    });
    expect(parseCatalog(withLesson([lesson]))[0].phases[0].lessons).toEqual([lesson]);
    expect(() => parseCatalog(withLesson([lesson, lesson]))).toThrow();
    expect(() => parseCatalog(withLesson([{ ...lesson, id: 'unavailable' }]))).toThrow();
    const withAreas = (bodyAreas: unknown) => ({ version: 1,
      studies: [{ ...study, bodyAreas, clips: [source, alternate] }],
    });
    expect(parseCatalog(withAreas(['calf', 'ankle-foot']))[0].bodyAreas).toEqual(['calf', 'ankle-foot']);
    expect(() => parseCatalog(withAreas(['calf', 'calf']))).toThrow();
    expect(() => parseCatalog(withAreas([]))).toThrow();
    expect(() => parseCatalog(withAreas(['unsupported']))).toThrow();
  });

  it('장면 재열기는 순서와 각 클립의 설명 버전 및 선택 표시 상태를 보존한다', () => {
    const a = decodeMotion(source, manifest, topology, samples());
    const b = decodeMotion(alternate, { ...manifest, identity: alternate.identity }, topology, samples());
    const study = { id: 'test', label: '테스트', region: '테스트 부위', observation: '테스트 설명', attributions,
      phases: [{ label: '시작', explanation: '설명' }, { label: '종료', explanation: '설명' }],
      clips: [source, alternate] as [typeof source, typeof alternate] };
    const scene = { version: 1, study: 'test', content: motionStudyVersion(study), clips: [a.identity, b.identity], frame: 1, variant: 1,
      compare: true, selected: 'B', layers: ['tendons'], camera: null };
    expect(validateMotionScene(scene, study, [a, b])).toEqual(scene);
    const zoomed = { ...scene, camera:{position:[0,0,40],target:[0,0,0]}, closeup:{kind:'selection',ids:['B']} };
    expect(validateMotionScene(zoomed,study,[a,b])).toEqual(zoomed);
    for (const closeup of [null,{}, {kind:'selection',ids:[]},{kind:'selection',ids:['A']},
      {kind:'joint',ids:['B']},{kind:'selection',ids:['B','B']},{kind:'other',ids:['B']}])
      expect(() => validateMotionScene({...zoomed,closeup},study,[a,b])).toThrow(/확대/);
    expect(() => validateMotionScene({...zoomed,camera:null},study,[a,b])).toThrow(/확대/);
    const indexedStudy: Study = {...study, clips:[source, {...alternate,
      atlasIndex:{manifestSha256:alternate.manifestSha256,links:{FJ1418:'FJ1418'}}}]};
    const glute = {...b, structures:[{...b.structures[1],id:'FJ1418',layer:'superficial' as const}]};
    const withCard = {...scene, selected:'FJ1418',layers:['superficial'],muscleReference:muscleReference('FJ1418')};
    expect(validateMotionScene(withCard,indexedStudy,[a,glute])).toEqual(withCard);
    expect(() => validateMotionScene({...withCard,muscleReference:muscleReference('FJ1419')},indexedStudy,[a,glute])).toThrow(/판본/);
    expect(() => validateMotionScene(withCard,study,[a,glute])).toThrow(/판본/);
    const abdomen = {...b.structures[0],id:'Z_rectusAbdominis_R',name:'오른쪽 배곧은근',layer:'deep' as const};
    const trunk = {...b, structures:[abdomen]};
    const saved = {...scene,selected:abdomen.id,layers:['deep'],muscleReference:muscleReference(null,abdomen)};
    expect(saved.muscleReference).toContain('두덩결합');
    expect(validateMotionScene(saved,study,[a,trunk])).toEqual(saved);
    expect(() => validateMotionScene({...saved,muscleReference:'old'},study,[a,trunk])).toThrow(/판본/);
    const renamed = {...trunk, structures:[{...abdomen,name:'왼쪽 배곧은근'}]};
    expect(() => validateMotionScene(saved,study,[{...a,structures:[abdomen]},renamed])).toThrow(/판본/);
    expect(validateMotionScene({...saved,muscleReference:undefined},study,[a,trunk]).selected).toBe(abdomen.id);
    const display = { hidden:['A'], faded:['B'] };
    expect(validateMotionScene({ ...scene, display }, study, [a,b]).display).toEqual(display);
    for (const bad of [null, {}, { ...display, hidden:['A','A'] }, { ...display, faded:['A'] },
      { ...display, hidden:['C'] }, { hidden:['B'], faded:[] }]) {
      expect(() => validateMotionScene({ ...scene, display:bad }, study, [a,b])).toThrow(/표시 설정/);
    }
    expect(validateMotionScene(scene, { ...study, bodyAreas: ['calf'] }, [a, b])).toEqual(scene);
    expect(motionStudyVersion(study)).toBe(JSON.stringify([
      study.label, study.region, study.observation,
      study.phases.map(phase => [phase.label, phase.explanation]),
      study.clips.map(clip => [clip.manifestSha256, clip.label, clip.condition, clip.starts]),
    ]));
    expect(() => validateMotionScene(scene, study, [b, a])).toThrow();
    expect(validateMotionScene({ ...scene, isolated: true }, study, [a, b]).isolated).toBe(true);
    expect(() => validateMotionScene({ ...scene, isolated: true, selected: null }, study, [a, b])).toThrow();
    expect(() => validateMotionScene({ ...scene, compare: false }, study, [
      a, { ...b, structures: b.structures.filter(structure => structure.id !== 'B') },
    ])).toThrow();
    expect(() => validateMotionScene(scene, { ...study, clips: [source, { ...alternate, manifestSha256: 'b'.repeat(64) }] }, [a, b])).toThrow();
    expect(() => validateMotionScene(scene, { ...study, phases: [{ label: '시작', explanation: '바뀐 설명' }] }, [a, b])).toThrow();
    expect(() => validateMotionScene(scene, { ...study, clips: [{ ...source, starts: [0] }, alternate] }, [a, b])).toThrow();
    expect(() => validateMotionScene(scene, { ...study, phases: [
      { ...study.phases[0], lessons: [{ id: 'action', prompt: '힘과 길이' }] }, study.phases[1],
    ] }, [a, b])).toThrow();
    expect(() => validateMotionScene({ ...scene, layers: ['bones'] }, study, [a, b])).toThrow();
    expect(() => validateMotionScene(scene, study, [a, { ...b, identity: { ...b.identity, explanation: 'updated' } }])).toThrow();
  });
});

describe('스쿼트 관찰 시점', () => {
  const study: Study = { id: 'squat', label: '스쿼트', region: '다리', observation: '두 깊이 비교', attributions,
    focusStructures: ['FJ3381'], clips: [source, alternate],
    phases: [{ label: '시작', explanation: '설명' }, { label: '하강', explanation: '설명' }] };
  const mesh = [
    ['FJ1418', 'superficial'], ['FJ3381', 'bones'], ['FJ3152', 'bones'], ['UM_quadricepsTendon', 'tendons'],
    ['UM_ligament', 'ligaments'], ['FJ3360', 'bones'], ['FJ3192', 'bones'],
  ].map(([id, sourceLayer]) => ({ ...topology[0], id, name: id, sourceLayer }));
  const clip = (input: typeof source, offset: number): MotionClip => ({
    ...decodeMotion(input, { ...manifest, identity: input.identity, supportReferenceMm: [[0,0,0], [1,0,0]] },
      mesh, new ArrayBuffer(mesh.length * 2 * 3 * 3 * 2)),
    writeWorldPositions(id, frame, out) {
      expect(id).toBe('FJ1418');
      const x = offset * frame;
      out.set([x, 0, 0, x + 3, 0, 0, x, 4, 0]);
    },
  });
  const a = clip(source, 0), b = clip(alternate, 9);
  const pelvis = { kind: 'pelvis' as const, ids: ['FJ1418'] };
  const scene = { version: 1, study: study.id, content: motionStudyVersion(study), clips: [a.identity, b.identity],
    frame: 1, variant: 0, compare: true, selected: 'FJ3360', layers: ['bones', 'superficial'],
    camera: { position: [0,0,40], target: [0,0,0] }, closeup: { kind: 'support', ids: ['FJ3360', 'FJ3192'] } };

  it('보이는 모든 조건에 지지선과 해당 층의 구조가 있어야 부위별 보기를 제공한다', () => {
    expect(supportsSquatViews(study, [a,b])).toBe(true);
    expect(supportsSquatViews(study, [a])).toBe(true);
    expect(supportsSquatViews(study, [])).toBe(false);
    expect(supportsSquatViews(study, [a,{ ...b, supportReference: undefined }])).toBe(false);
    expect(supportsSquatViews(study, [a,{ ...b, structures: b.structures.slice(1) }])).toBe(false);
    expect(supportsSquatViews({ ...study, id: 'other' }, [a,b])).toBe(false);
  });

  it('큰볼기근의 비교 중심은 따라가고 배율은 가장 넓은 자세에 맞춘다', () => {
    for (const variant of [0,1]) {
      const boxes = focusTrack(study, [a,b], variant, true, pelvis)!;
      boxes.forEach(([lo, hi], frame) => {
        expect((lo[0] + hi[0]) / 2).toBeCloseTo(frame ? 6 : 1.5);
        expect(Math.hypot(...hi.map((v, i) => v - lo[i]))).toBeCloseTo(Math.hypot(12, 4));
      });
    }
    const [lo, hi] = focusTrack(study, [a,b], 1, false, pelvis)![1];
    expect(Math.hypot(...hi.map((v, i) => v - lo[i]))).toBeCloseTo(5);
  });

  it('다른 길이의 두 조건에서 대응 자세를 계산하고 같은 확대 경로를 재사용한다', () => {
    const calls: number[] = [];
    const other = { ...b, frameCount: 5, writeWorldPositions(id: string, frame: number, out: Float32Array) {
      calls.push(frame);
      b.writeWorldPositions(id, frame, out);
    } };
    const tracker = createFocusTracker({ ...study, clips: [source, { ...alternate, starts: [0, 3] }] }, [a, other], 0, true);
    const box = tracker(pelvis, 1)!;
    expect((box[0][0] + box[1][0]) / 2).toBeCloseTo(15);
    tracker({ ...pelvis, ids: [...pelvis.ids] }, 0);
    expect(calls).toEqual([0, 3]);
    expect(tracker({ kind: 'support', ids: pelvis.ids }, 1)).toEqual(box);
    expect(calls).toEqual([0, 3, 0, 3]);
  });

  it('한쪽에만 있는 구조의 경로와 양쪽 지지선의 끝점을 포함하고 과대 입력은 건너뛴다', () => {
    const single = { ...a, structures: a.structures.slice(1), supportReference: [[-30,0,0],[1,0,0]] as typeof a.supportReference };
    const boxes = focusTrack(study, [single,b], 0, true, pelvis)!;
    expect((boxes[1][0][0] + boxes[1][1][0]) / 2).toBeCloseTo(10.5);
    const foot = focusTrack(study, [single,b], 0, true, { kind:'support', ids:pelvis.ids })!;
    expect((foot[1][0][0] + foot[1][1][0]) / 2).toBeCloseTo(-9);
    expect(focusTrack(study, [{ ...a, frameCount: 1000000 }], 0, false, pelvis)).toBeUndefined();
    expect(focusTrack(study, [single], 0, false, pelvis)).toBeUndefined();
  });

  it('현재 보이는 구조와 일치하는 발 지지와 큰볼기근 확대만 복원한다', () => {
    expect(validateMotionScene(scene, study, [a,b])).toEqual(scene);
    const secondOnly = { ...scene, variant: 1, compare: false };
    expect(validateMotionScene(secondOnly, study, [undefined, b])).toEqual(secondOnly);
    expect(() => validateMotionScene(scene, study, [undefined, b])).toThrow();
    expect(() => validateMotionScene({ ...scene, variant: 1 }, study, [undefined, b])).toThrow();
    expect(() => validateMotionScene(secondOnly, study, [undefined, a])).toThrow(/버전/);
    expect(() => validateMotionScene(secondOnly, study, [a])).toThrow();
    expect(focusTrack(study, [undefined, b], 1, false, pelvis)!).toEqual(focusTrack(study, [a, b], 1, false, pelvis)!);
    const hip = { ...scene, selected: 'FJ1418', closeup: { kind: 'pelvis', ids: ['FJ1418'] } };
    expect(validateMotionScene(hip, study, [a,b])).toEqual(hip);
    for (const patch of [{ isolated: true }, { display: { hidden: ['FJ3192'], faded: [] } },
      { closeup: { kind: 'support', ids: ['FJ3360', 'FJ3381'] } },
      { closeup: { kind: 'pelvis', ids: ['FJ3360'] } }, { closeup: hip.closeup }])
      expect(() => validateMotionScene({ ...scene, ...patch }, study, [a,b])).toThrow(/확대/);
    expect(() => validateMotionScene(hip, study, [a,{ ...b, supportReference: undefined }])).toThrow(/확대/);
  });
});
