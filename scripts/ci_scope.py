"""Reuse browser results only from a recent full push in this repository."""

from datetime import datetime, timedelta, timezone
import json
import os
import re
import subprocess

DOC = re.compile(rb"README(?:\.en)?\.md|public-docs/(?:(?:ko|en)/[^/]+\.md|media/[^/]+\.(?:png|gif))")


def read(*args):
    return subprocess.check_output(args, stderr=subprocess.DEVNULL, timeout=10)


def full_run(repo, sha, now):
    path = f"repos/{repo}/actions/workflows/verify.yml/runs?event=push&head_sha={sha}&status=success"
    runs = json.loads(read("gh", "api", path))["workflow_runs"]
    for run in runs:
        if (run["head_sha"] != sha or run["event"] != "push"
                or run["path"] != ".github/workflows/verify.yml"
                or run["head_repository"]["full_name"] != repo
                or run["status"] != "completed" or run["conclusion"] != "success"):
            continue
        age = now - datetime.fromisoformat(run["created_at"])
        if timedelta(0) <= age <= timedelta(days=1):
            # A quick run also passes verify. Never chain those results.
            jobs = json.loads(read("gh", "api", f"repos/{repo}/actions/runs/{int(run['id'])}/jobs"))
            passed = {job["name"] for job in jobs["jobs"] if job["conclusion"] == "success"}
            if {"verify", "tests", "build", "audit", *(f"anatomy ({i})" for i in range(1, 5))} <= passed:
                return True
    return False


def scope(env, now):
    try:
        if (env["GITHUB_EVENT_NAME"] != "push" or env["GITHUB_RUN_ATTEMPT"] != "1"
                or not env["GITHUB_REF"].startswith("refs/heads/")):
            return "full"
        sha = read("git", "rev-parse", "HEAD").decode().strip()
        if sha != env["GITHUB_SHA"]:
            return "full"
        if env["GITHUB_REF"] != "refs/heads/main":
            # Compare both sides of renames against an actual verified tree, even on multi-commit pushes.
            sha = read("git", "rev-parse", "HEAD^1").decode().strip()
            paths = read("git", "diff", "--name-only", "--no-renames", "-z", sha, "HEAD").split(b"\0")
            if len(paths) < 2 or paths[-1] or not all(DOC.fullmatch(p) for p in paths[:-1]):
                return "full"
        if full_run(env["GITHUB_REPOSITORY"], sha, now):
            return "quick"
    except (KeyError, ValueError, TypeError, OSError, subprocess.SubprocessError):
        print("선행 검증 확인 불가. 전체 검사를 실행합니다.")
    return "full"


if __name__ == "__main__":
    result = scope(os.environ, datetime.now(timezone.utc))
    print(f"scope={result}")
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        print(f"scope={result}", file=output)
