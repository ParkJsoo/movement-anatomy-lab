"""Exercise the browser reuse policy without network access or credentials."""
from datetime import datetime, timezone
import json
from pathlib import Path
import subprocess
from textwrap import dedent

import pytest

from scripts import ci_scope


WORKFLOW = (Path(__file__).resolve().parents[1] / ".github/workflows/verify.yml").read_text()
NOW = datetime(2026, 12, 18, 14, tzinfo=timezone.utc)
ENV = dict(GITHUB_EVENT_NAME="push", GITHUB_RUN_ATTEMPT="1", GITHUB_SHA="head",
           GITHUB_REF="refs/heads/main", GITHUB_REPOSITORY="owner/repo")


@pytest.fixture
def history(monkeypatch):
    run = dict(id=123, head_sha="head", event="push", path=".github/workflows/verify.yml",
               head_repository={"full_name": "owner/repo"}, status="completed",
               conclusion="success", created_at="2026-12-18T13:00:00Z")
    names = ["audit", "tests", "build", "verify"] + [f"anatomy ({i})" for i in range(1, 5)]
    jobs = [dict(name=name, conclusion="success") for name in names]
    state = dict(run=run, jobs=jobs, paths=b"README.md\0")

    def read(*args):
        if args == ("git", "rev-parse", "HEAD"):
            return b"head\n"
        if args == ("git", "rev-parse", "HEAD^1"):
            return b"parent\n"
        if args == ("git", "diff", "--name-only", "--no-renames", "-z", "parent", "HEAD"):
            return state["paths"]
        assert args[:2] == ("gh", "api")
        if args[2].endswith("/123/jobs"):
            return json.dumps({"jobs": jobs})
        assert "actions/workflows/verify.yml/runs?" in args[2]
        return json.dumps({"workflow_runs": [run]})

    monkeypatch.setattr(ci_scope, "read", read)
    return state


def test_main_reuses_only_complete_browser_run(history):
    assert ci_scope.scope(ENV, NOW) == "quick"
    history["jobs"][-1]["conclusion"] = "skipped"
    assert ci_scope.scope(ENV, NOW) == "full"


@pytest.mark.parametrize("change", [
    dict(head_sha="parent"), dict(event="pull_request"), dict(path="other.yml"),
    dict(head_repository={"full_name": "fork/repo"}), dict(conclusion="failure"),
    dict(status="in_progress"), dict(created_at="2026-12-17T13:59:59Z"),
])
def test_unverified_history_runs_everything(history, change):
    history["run"].update(change)
    assert ci_scope.scope(ENV, NOW) == "full"


@pytest.mark.parametrize("change", [
    dict(GITHUB_EVENT_NAME="schedule"), dict(GITHUB_EVENT_NAME="pull_request"),
    dict(GITHUB_RUN_ATTEMPT="2"), dict(GITHUB_REF="refs/tags/v1"), dict(GITHUB_SHA="other"),
])
def test_full_events_even_with_recent_success(history, change):
    assert ci_scope.scope(ENV | change, NOW) == "full"


def test_docs_need_a_verified_parent_and_only_documentation_changes(history):
    branch = ENV | dict(GITHUB_REF="refs/heads/docs/guide")
    assert ci_scope.scope(branch, NOW) == "full"
    history["run"]["head_sha"] = "parent"
    history["paths"] = b"README.en.md\0public-docs/ko/test.md\0public-docs/media/test.gif\0"
    assert ci_scope.scope(branch, NOW) == "quick"
    for path in (b"apps/web/main.ts", b".github/workflows/verify.yml", b"requirements.lock", b"other.md"):
        history["paths"] = path + b"\0README.md\0"
        assert ci_scope.scope(branch, NOW) == "full"


def test_lookup_failure_runs_everything(monkeypatch):
    def unavailable(*args):
        raise subprocess.TimeoutExpired("git", 10)

    monkeypatch.setattr(ci_scope, "read", unavailable)
    assert ci_scope.scope(ENV, NOW) == "full"


def test_required_check_enforces_every_job_and_scope():
    gate = WORKFLOW.split("\n  verify:\n")[1]
    assert "if: always()" in gate and "needs: [audit, tests, build, anatomy]" in gate
    shell = dedent(gate.split("run: |\n")[1])

    def passes(**changes):
        env = dict(SCOPE="full", AUDIT="success", TESTS="success", BUILD="success", ANATOMY="success")
        return subprocess.run(["bash", "-ec", shell], env=env | changes, capture_output=True).returncode == 0

    assert passes() and passes(SCOPE="quick", ANATOMY="skipped")
    assert not passes(SCOPE="", ANATOMY="skipped")
    for job in ("AUDIT", "TESTS", "BUILD", "ANATOMY"):
        for status in ("cancelled", "failure", "skipped", ""):
            assert not passes(**{job: status})


def test_static_and_demo_checks_cover_both_scopes():
    tests, build = WORKFLOW.split("\n  tests:\n")[1].split("\n  build:\n")
    build = build.split("\n  anatomy:\n")[0]

    def commands(job, scope):
        return {
            line.strip()
            for step in job.split("\n      - ")
            if f"if: needs.audit.outputs.scope == '{scope}'" in step
            for line in step.splitlines()
        }

    assert "npm run test:static -- --desktop" in commands(tests, "full")
    assert "npm run test:static -- --touch" in commands(build, "full")
    assert "npm run test:demo -- build/demo-*" in commands(build, "full")
    assert "npm run test:static -- --files-only" in commands(build, "quick")
    assert "npm run test:demo -- build/demo-* --files-only" in commands(build, "quick")
