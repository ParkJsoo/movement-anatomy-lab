"""Opt-in Blender integration test. Run with BLENDER_BIN set to the Blender executable."""
import hashlib
import json
import os
from pathlib import Path
import subprocess

import pytest

ROOT = Path(__file__).resolve().parents[1]
CLI = ["node", "apps/web/author-muscles.mjs"]


@pytest.mark.skipif(not os.getenv("BLENDER_BIN"), reason="Set BLENDER_BIN and install apps/web dependencies")
def test_shared_edit_and_safe_rebuild(tmp_path):
    def run(command, *args, error=None):
        result = subprocess.run([*command, *args], cwd=ROOT, stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT, text=True, timeout=180)
        if error:
            assert result.returncode and error in result.stdout, result.stdout[-1500:]
        else:
            assert result.returncode == 0, result.stdout[-1500:]

    base = tmp_path / "base"
    run(CLI, "build", base)
    source = base / "source.blend"
    original = hashlib.sha256(source.read_bytes()).digest()
    run(CLI, "build", base, error="Choose a new output directory")
    script = tmp_path / "edit.py"
    script.write_text('''
import bpy
from pathlib import Path
root = Path(__file__).parent
scene = bpy.context.scene
assert len(scene.objects) == 34
assert sorted(m.frame for m in scene.timeline_markers) == [1,64,127,128,173,218]
obj = scene.objects['latissimus-left']
assert len(obj.data.materials) == 2
assert 'Tendon' in obj.vertex_groups
assert sum(1 for v in obj.data.vertices if any(g.group==obj.vertex_groups['Anchor.FJ3262'].index for g in v.groups)) == 32
key = obj.data.shape_keys.key_blocks['Edit.Top']
key.data[850].co.y += .004
def save(name):
    bpy.ops.wm.save_as_mainfile(filepath=str(root / (name+'.blend')), compress=True)
save('edit')
teres = scene.objects['FJ1507']
for bone in ('FJ3384', 'FJ3368'):
    group = teres.vertex_groups['Anchor.' + bone]
    assert sum(1 for v in teres.data.vertices if any(g.group == group.index for g in v.groups)) == 48
seam = teres.data.shape_keys.key_blocks['Edit.Top']
seam.data[0].co.x += .004
save('split')
seam.data[0].co.x -= .004
scene['motion_signature'] = 'prior-motion'
save('prior')
bpy.ops.wm.open_mainfile(filepath=str(root / 'edit.blend'), use_scripts=False)
scene = bpy.context.scene
obj = scene.objects['latissimus-left']
obj.data.shape_keys.key_blocks['Edit.All'].data[len(obj.data.vertices)-1].co.x += .002
save('drift')
obj.data.shape_keys.key_blocks['Edit.All'].data[len(obj.data.vertices)-1].co.x -= .002
obj.data.shape_keys.key_blocks['Motion.01'].mute = True
save('mute')
scene["geometry_signature"] = "other"
save('incompatible')
''')
    run([os.environ["BLENDER_BIN"]], "--background", "--factory-startup", "--disable-autoexec",
        "--python-exit-code", "1", source, "--python", script)
    for mode, file, reason in [
        ("export", "prior", "Incompatible atlas or motion"),
        ("build", "incompatible", "Incompatible mesh"),
        ("export", "drift", "anchor"),
        ("build", "split", "Split surface FJ1507"),
        ("export", "split", "Split surface FJ1507"),
        ("export", "mute", "Restore Basis"),
    ]:
        run(CLI, mode, tmp_path / "bad", tmp_path / (file+".blend"), error=reason)
        assert not (tmp_path / "bad").exists()
        assert not list(tmp_path.glob(".muscles-*"))
    # Simulate a revised atlas in memory. Keep every index and change only one rest position.
    loader = ROOT / "apps/web/node_modules/three/examples/jsm/loaders/GLTFLoader.js"
    patch = tmp_path / "rest.mjs"
    patch.write_text("import { GLTFLoader } from " + json.dumps(loader.as_uri()) + ";\n" + """
const parse = GLTFLoader.prototype.parseAsync;
GLTFLoader.prototype.parseAsync = async function(...args) {
  const result = await parse.apply(this, args);
  const mesh = result.scene.getObjectByName('FJ3262');
  if (mesh) mesh.geometry.attributes.position.array[0] += .001;
  return result;
};
""")
    run(["node", "--import", patch, CLI[1]], "build", tmp_path / "bad", tmp_path / "edit.blend",
        error="Incompatible mesh")
    assert not (tmp_path / "bad").exists()
    run(CLI, "export", tmp_path / "out", tmp_path / "edit.blend")
    run(CLI, "build", tmp_path / "rebuilt", tmp_path / "prior.blend")
    for name in ("base", "out", "rebuilt"):
        bundle = tmp_path / name
        report = json.loads((bundle / "report.json").read_text())
        assert report["glbSha256"] == hashlib.sha256((bundle / "muscles.glb").read_bytes()).hexdigest()
        assert set(report["clips"]) == {"pull-up", "scapular-pull-up"}
        for clip_id, clip in report["clips"].items():
            assert clip["frames"] == (127 if clip_id == "pull-up" else 91)
            assert clip["glbMaxMm"] < .1 and clip["guideBoundMm"] < .01
            assert len(clip["muscles"]) == 4
            for muscle, result in clip["muscles"].items():
                assert result["anchorChangeMm"] < .1
                assert result["seamMm"] < .02
                assert len(result["overlapPairs"]) == 5
                if name == "base":
                    assert not any(result["overlapPairs"].values())
                if muscle == "latissimus-left" and name != "base":
                    assert result["maxChangeMm"] == pytest.approx(4, abs=.01)
                    assert result["peakFrame"] == (64 if clip_id == "pull-up" else 173)
                else:
                    assert result["maxChangeMm"] < .1
    assert hashlib.sha256(source.read_bytes()).digest() == original
