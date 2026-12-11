from copy import deepcopy
import json
import os
from pathlib import Path
import subprocess

import pytest

from authoring.contract import ROOT, content_hash, inspection, new_project, reconcile, validate


def test_empty_source_is_editable_but_never_a_released_clip():
    project = new_project()
    validate(project)
    report = inspection(project)
    assert report['annotationBlockers']
    assert not report['releaseAllowed']
    assert project['groundFrame'] is None
    assert all(j['parentFrame'] is None for j in project['joints'])
    assert {j['id'] for j in project['joints']} >= {'mtp5', 'tmt5', 'ankle', 'subtalar'}


@pytest.mark.parametrize('mutate', [
    lambda p: p['source']['meshes'].update(FJ1437='different'),
    lambda p: p['regions'][0].update(vertices=[-1]),
    lambda p: p['regions'][0].update(vertices=[0, 0, 1]),
    lambda p: p['regions'][0].update(vertices=[True, 1, 2]),
    lambda p: p['regions'][0].update(vertices=[100000000]),
    lambda p: p['joints'].pop(),
    lambda p: p['joints'][0].update(child='FJ1405'),
    lambda p: p['joints'][0].update(parentFrame={'position': [0, 0, 0], 'quaternion': [0, 0, 0, 0]}),
    lambda p: p['regions'][0].update(state='reviewed'),
    lambda p: p['contacts'][0].update(points=[[0, 0, 0]], triangles=[[0, 1, 2]]),
    lambda p: p['clip']['keyPoses'][2].update(frame=1),
    lambda p: p.update(groundFrame={'position': [float('nan'), 0, 0], 'quaternion': [1, 0, 0, 0]}),
])
def test_corrupt_or_silently_remapped_drafts_are_rejected(mutate):
    project = new_project()
    mutate(project)
    with pytest.raises(ValueError):
        validate(project)


def test_edit_invalidates_review_without_deleting_evidence():
    before = new_project()
    review = {'id': 'review-1', 'contentHash': content_hash(before), 'status': 'recorded', 'reviewerKind': 'AI'}
    before['reviews'] = [review]
    unchanged = reconcile(before, deepcopy(before))
    assert unchanged['reviews'] == [review]
    after = deepcopy(before)
    after['regions'][0]['vertices'] = [0, 1, 2]
    result = reconcile(before, after)
    assert result['reviews'][0]['status'] == 'stale'
    assert result['reviews'][0]['contentHash'] == review['contentHash']
    assert inspection(result)['staleReviews'] == ['review-1']
    assert before['reviews'][0]['status'] == 'recorded'


@pytest.mark.skipif(not os.environ.get('BLENDER_BIN'), reason='Set BLENDER_BIN for real Blender authoring round-trip; no mock substitutes')
def test_real_blender_edit_capture_rebuild_and_topology_rejection(tmp_path):
    executable = os.environ['BLENDER_BIN']
    draft = tmp_path / 'initial.json'
    initial = new_project()
    initial['contacts'].append({**deepcopy(initial['contacts'][1]), 'id': 'forefoot5', 'structure': 'FJ3359'})
    draft.write_text(json.dumps(initial))
    source = tmp_path / 'source.blend'
    adapter = ROOT / 'authoring/blender_scene.py'

    def run(*args, success=True):
        result = subprocess.run([executable, '--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '9', *map(str, args)],
                                cwd=ROOT, text=True, capture_output=True, timeout=180)
        if success:
            assert result.returncode == 0, result.stdout + result.stderr
        else:
            assert result.returncode != 0
        return result

    run('--python', adapter, '--', 'build', '--project', draft, '--output', source)
    edit = tmp_path / 'edit.py'
    edit.write_text('''import bpy
o=bpy.data.objects['FJ1437']
o.vertex_groups['soleus_tibial_origin.a'].add([0,1,2,3],1,'REPLACE')
r=bpy.data.objects['region::soleus_tibial_origin.a']
r['state']='candidate'; r['author']='software fixture'; r['evidence']='interchange test, not anatomical region'
f=bpy.data.objects['frame::ankle::parent']; f['frame_defined']=True; f.location=(.01,.02,.03)
f.rotation_mode='QUATERNION'; f.rotation_quaternion=(0.9238795325,0,0,0.3826834324)
g=bpy.data.objects['GROUND_FRAME']; g['frame_defined']=True; g.location.z=-.1
c=bpy.data.objects['contact::heel']; c.data.from_pydata([(0,0,0),(.01,0,0),(0,.01,0)],[],[(0,1,2)]); c.location.x=.02
# A corrective shape-key fixture proves evaluated capture, not muscle accuracy.
o.shape_key_add(name='Basis'); k=o.shape_key_add(name='fixture')
k.data[0].co.x+=.001; k.value=0; k.keyframe_insert('value',frame=1)
k.value=1; k.keyframe_insert('value',frame=91)
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
''')
    run(source, '--python', edit)
    captured = tmp_path / 'captured'
    run(source, '--python', adapter, '--', 'capture', '--output', captured)
    result = json.loads((captured / 'draft.json').read_text())
    region = next(r for r in result['regions'] if r['id'] == 'soleus_tibial_origin.a')
    assert region['vertices'] == [0, 1, 2, 3]
    assert region['state'] == 'candidate'
    joint = next(j for j in result['joints'] if j['id'] == 'ankle')
    assert joint['parentFrame']['position'] == pytest.approx([10, 20, 30])
    assert result['contacts'][0]['points'][0] == pytest.approx([20, 0, 0])
    report = json.loads((captured / 'inspection.json').read_text())
    assert report['motionObservedAtKeyPoses']
    assert not report['releaseAllowed']
    poses = json.loads((captured / 'keyposes.json').read_text())['poses']
    assert poses[2]['positionsMm']['FJ1437'][0] - poses[0]['positionsMm']['FJ1437'][0] == pytest.approx(1, abs=1e-4)
    reviewed = tmp_path / 'reviewed.json'
    result['reviews'] = [{'id': 'external-review', 'contentHash': content_hash(result), 'status': 'recorded'}]
    reviewed.write_text(json.dumps(result))
    recapture = tmp_path / 'recapture'
    run(source, '--python', adapter, '--', 'capture', '--review-draft', reviewed, '--output', recapture)
    assert json.loads((recapture / 'draft.json').read_text())['reviews'] == result['reviews']
    assert json.loads((recapture / 'inspection.json').read_text())['staleReviews'] == []
    rebuilt = tmp_path / 'rebuilt.blend'
    run('--python', adapter, '--', 'build', '--project', captured / 'draft.json', '--output', rebuilt)
    roundtrip = tmp_path / 'roundtrip'
    run(rebuilt, '--python', adapter, '--', 'capture', '--output', roundtrip)
    reopened = json.loads((roundtrip / 'draft.json').read_text())
    def assert_equivalent(a, b):
        if isinstance(a, dict):
            assert a.keys() == b.keys()
            for key in a:
                assert_equivalent(a[key], b[key])
        elif isinstance(a, list):
            assert len(a) == len(b)
            for x, y in zip(a, b):
                assert_equivalent(x, y)
        elif isinstance(a, float):
            assert a == pytest.approx(b, abs=1e-5)
        else:
            assert a == b
    for category in ('regions', 'joints', 'links', 'contacts', 'groundFrame'):
        assert_equivalent(reopened[category], result[category])
    # JSON rebuild restores annotations only. Actual rig/shape keys stay in the
    # original .blend and are never represented as preserved by this test.
    assert not json.loads((roundtrip / 'inspection.json').read_text())['motionObservedAtKeyPoses']
    corrupt = tmp_path / 'corrupt.py'
    corrupt.write_text("import bpy\no=bpy.data.objects['FJ1437']; o.data.vertices[0].co.x+=.01\nbpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)\n")
    run(rebuilt, '--python', corrupt)
    failure = run(rebuilt, '--python', adapter, '--', 'capture', '--output', tmp_path / 'rejected', success=False)
    assert 'Base geometry changed' in failure.stdout + failure.stderr
    assert not (tmp_path / 'rejected').exists()

    for name, mutation, message in [
        ('base-nan', "o.data.vertices[0].co.x=float('nan')", 'Base geometry changed'),
        ('evaluated-nan', "o.location.x=float('nan')", 'Non-finite evaluated geometry'),
        ('scaled-frame', "f=bpy.data.objects['frame::ankle::parent']; f.scale.x=2", 'rigid unit-scale'),
    ]:
        script = tmp_path / (name + '.py')
        target = tmp_path / (name + '.blend')
        script.write_text("import bpy\no=bpy.data.objects['FJ1437']\n" + mutation + "\nbpy.ops.wm.save_as_mainfile(filepath=" + repr(str(target)) + ")\n")
        run(source, '--python', script)
        output = tmp_path / (name + '-capture')
        failure = run(target, '--python', adapter, '--', 'capture', '--output', output, success=False)
        assert message in failure.stdout + failure.stderr
        assert not output.exists()
