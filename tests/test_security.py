"""No network, real credentials or writes to the project Git index."""
import gzip
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import parse_qs

import pytest

from scripts import check_security as checks


ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts/check_security.py"
SAMPLE = b"gh" + b"p_" + b"Z" * 36


def run(path, *args):
    # Never inherit a caller's Git directory, custom index or hook configuration.
    env = {"PATH": os.environ["PATH"], "HOME": str(path), "GIT_CONFIG_NOSYSTEM": "1"}
    return subprocess.run(args, cwd=path, env=env, capture_output=True)


def test_index_uses_staged_content_and_redacts_names_and_values(tmp_path):
    def git(*args):
        assert run(tmp_path, "git", *args).returncode == 0

    git("init", "-q")
    for name in checks.LOCK_INPUTS:
        target = tmp_path / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes((ROOT / name).read_bytes())
    file = tmp_path / "private-example.txt"
    file.write_bytes(SAMPLE)
    git("add", ".")
    file.write_bytes(b"ok")
    failed = run(tmp_path, sys.executable, "-I", "-B", SCRIPT, "--staged")
    assert failed.returncode == 1 and b"blocked" in failed.stderr
    assert SAMPLE not in failed.stdout + failed.stderr
    assert file.name.encode() not in failed.stdout + failed.stderr
    git("add", ".")
    file.write_bytes(SAMPLE)
    assert run(tmp_path, sys.executable, "-I", "-B", SCRIPT).returncode == 0


@pytest.mark.parametrize("content", [
    SAMPLE, gzip.compress(SAMPLE),
    b"-----BEGIN " + b"PRIVATE KEY-----",
    b"VITE_PROVIDER_" + b"API_KEY=" + b"Z" * 24,
    b'{"pass' + b'word": "' + b"Z" * 16 + b'"}',
    b"https://" + b"sample:" + b"Z" * 12 + b"@example.invalid/",
    b"Authorization: " + b"Bearer " + b"Z" * 24,
])
def test_sensitive_content_blocked(content):
    with pytest.raises(checks.Rejected):
        checks.inspect_file("index.js", content)


@pytest.mark.parametrize("name", [
    "sub/.env.local", "server.pem", "credentials.json", "run.log", ".local/check", "reports/old.json",
    "AGENTS.md", "AGENTS.override.md", "START_HERE.md", "LOCAL_README.md", "data/raw/item.csv",
    "runs/raw/run.json", "artifacts/private/a.json", "assets/Docs/Status.md",
])
def test_private_names(name):
    for build in (False, True):
        with pytest.raises(checks.Rejected):
            checks.inspect_file(name, b"", build=build)


def test_dist_rejects_private_content_and_unsafe_entries(tmp_path):
    home = tmp_path / "index.html"
    home.write_text("<html></html>")
    checks.check_build(tmp_path)
    for name, data in [
        (".env.example", b""), ("app.js.map", b"{}"),
        ("app.js", b"//# sourceMappingURL=data:"), ("app.js", SAMPLE), ("app.js", b"/Users/" + b"private/"),
    ]:
        path = tmp_path / name
        path.write_bytes(data)
        with pytest.raises(checks.Rejected):
            checks.check_build(tmp_path)
        path.unlink()
    (tmp_path / "extra.html").symlink_to(home)
    with pytest.raises(checks.Rejected):
        checks.check_build(tmp_path)


def test_cli_does_not_echo_bad_input(tmp_path):
    (tmp_path / "index.html").write_bytes(b"\x1f\x8b" + SAMPLE)
    result = run(tmp_path, sys.executable, "-I", "-B", SCRIPT, "--dist", tmp_path)
    assert result.returncode == 1
    assert SAMPLE not in result.stderr + result.stdout


@pytest.mark.parametrize("change", [
    "source", "integrity", "script", "manifest", "pin", "version", "editable", "transitive", "direct",
])
def test_dependency_guards(change):
    files = {name: (ROOT / name).read_bytes() for name in checks.LOCK_INPUTS}
    name = "apps/web/package-lock.json"
    lock = json.loads(files[name])
    package = lock["packages"]["node_modules/react"]
    if change == "source":
        package["resolved"] = "https://example.invalid/pkg.tgz"
    elif change == "integrity":
        package["integrity"] = "sha512-invalid"
    elif change == "script":
        package["hasInstallScript"] = True
    elif change == "manifest":
        lock["packages"][""]["dependencies"]["react"] = "*"
    elif change == "pin":
        files["requirements.lock"] += b"\nother>=1.0\n"
    elif change == "editable":
        files["requirements.lock"] = files["requirements.lock"].replace(b"-e .", b"")
    elif change == "transitive":
        del lock["packages"]["node_modules/scheduler"]
    elif change == "direct":
        package["version"] = "1.0.0"
        package["resolved"] = "https://registry.npmjs.org/react/-/react-1.0.0.tgz"
    else:
        files["requirements.in"] += b"\nother==1.0\n"
    files[name] = json.dumps(lock).encode()
    with pytest.raises(checks.Rejected):
        checks.check_locks(files)


def test_advisories_use_locked_and_build_pins(monkeypatch):
    files = {name: (ROOT / name).read_bytes() for name in checks.LOCK_INPUTS}
    files["requirements.lock"] += b"\nExample_Lib==1.0\n"
    pins = checks.check_locks(files)

    def lookup(args, **options):
        assert args[:-1] == ["gh", "api", "--hostname", "github.com"]
        endpoint, query = args[-1].split("?", 1)
        assert endpoint == "advisories"
        params = parse_qs(query)
        assert params["type"] == ["reviewed"] and params["ecosystem"] == ["pip"]
        assert params["is_withdrawn"] == ["false"]
        names = dict(item.split("@") for item in params["affects"][0].split(","))
        assert names["example-lib"] == "1.0"
        assert {"setuptools", "starlette", "pytest"} <= names.keys()
        assert options["check"] and options["timeout"] <= 30
        return subprocess.CompletedProcess(args, 0, stdout=b"[]")

    monkeypatch.setattr(subprocess, "run", lookup)
    checks.check_python_advisories(pins)


@pytest.mark.parametrize("response", [
    b"[{}]", b"{}", b"null", SAMPLE, subprocess.TimeoutExpired("gh", 30),
    subprocess.CalledProcessError(1, "gh", output=SAMPLE), FileNotFoundError(),
])
def test_advisories_block_on_match_or_lookup_failure(monkeypatch, capsys, response):
    def lookup(*args, **kwargs):
        if isinstance(response, Exception):
            raise response
        return subprocess.CompletedProcess(args, 0, stdout=response)

    monkeypatch.setattr(subprocess, "run", lookup)
    monkeypatch.setattr(checks, "check_index", lambda: {("example", "1.2")})
    monkeypatch.setattr(sys, "argv", ["check_security.py", "--python-advisories"])
    assert checks.main() == 1
    out, err = capsys.readouterr()
    assert "blocked" in err and SAMPLE.decode() not in out + err


def test_ci_checks_before_install_and_pins_actions():
    workflow = (ROOT / ".github/workflows/verify.yml").read_text()
    refs = re.findall(r"^\s*-?\s*uses:\s*(\S+)", workflow, re.M)
    assert len(refs) == 3
    assert all(re.fullmatch(r"actions/[\w-]+@[0-9a-f]{40}", ref) for ref in refs)
    assert workflow.index("scripts/check_security.py --python-advisories") < workflow.index("pip install")


def test_ci_audits_web_lock_before_install_and_blocks_on_failure():
    workflow = (ROOT / ".github/workflows/verify.yml").read_text()
    steps = workflow.split("\n      - ")
    audit, = [step for step in steps if "run: npm audit " in step]
    command, = [line.strip() for line in audit.splitlines() if "run: npm audit " in line]
    assert set(command.split()) == {
        "run:", "npm", "audit", "--package-lock-only", "--include=dev", "--include=optional",
        "--include=peer", "--ignore-scripts", "--offline=false", "--audit-level=high",
        "--registry=https://registry.npmjs.org",
    }
    assert "working-directory: apps/web" in audit
    assert "continue-on-error" not in workflow and "if:" not in audit
    assert workflow.index("--python-advisories") < workflow.index(command) < workflow.index("run: npm ci ")


def test_ci_runs_weekly_without_cancelling_push_verification():
    workflow = (ROOT / ".github/workflows/verify.yml").read_text()
    assert "on:\n  push:\n  pull_request:\n  schedule:\n    - cron: '27 0 * * 1'" in workflow
    group, = [line for line in workflow.splitlines() if line.startswith("  group:")]
    assert "${{ github.event_name }}" in group and "${{ github.ref }}" in group
