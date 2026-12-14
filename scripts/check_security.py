"""Redacted index or build checks. Only --python-advisories requires GitHub."""
import argparse
import gzip
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tomllib
from urllib.parse import urlencode

MAX_FILE = 128 * 1024 * 1024
LOCK_INPUTS = {
    "pyproject.toml", "requirements.in", "requirements.lock",
    "apps/web/package.json", "apps/web/package-lock.json",
}
PRIVATE_NAME = re.compile(
    r"\.env(?:\..*)?|\.npmrc|\.netrc|id_(?:rsa|ed25519)|credentials.*\.json|secrets\..*"
    r"|agents(?:\.override)?\.md|start_here\.md|local_readme\.md"
    r"|.*\.(?:pem|key|p12|pfx|jks|kdbx|db|sqlite3?|log)", re.I,
)
# Fast prefix checks also keep scanning large binary assets inexpensive.
PATTERNS = [
    (b"-----begin", rb"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----"),
    (b"akia", rb"AKIA[A-Z0-9]{16}"),
    (b"asia", rb"ASIA[A-Z0-9]{16}"),
    (b"aiza", rb"AIza[\w-]{35}"),
    (b"gh", rb"gh[pousr]_[\w]{28,}"),
    (b"github_pat_", rb"github_pat_\w{30,}"),
    (b"glpat-", rb"glpat-[\w-]{16,}"),
    (b"sk-", rb"sk-[\w-]{20,}"),
    (b"_live_", rb"(?:sk|rk)_live_\w{16,}"),
    (b"xox", rb"xox[baprs]-[\w-]{12,}"),
    (b"npm_", rb"npm_\w{20,}"),
    (b"pypi-", rb"pypi-AgE[\w-]{18,}"),
    (b"eyj", rb"eyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{10,}"),
    (b"bearer", rb"(?i)bearer\s+[\w+./=-]{12,}"),
    (b"basic ", rb"(?i)basic [\w+/=]{16,}"),
    (b"://", rb"://[^/\s:@]{1,100}:[^/\s@]{1,200}@"),
]
ASSIGNMENT = re.compile(
    rb"""(?i)(?:api[_-]?key|auth[_-]?token|access[_-]?key|passw(?:or)?d|secret|token|private[_-]?key"""
    rb"""|[?&](?:sig|signature|key|credential))["']?\s*[:=]\s*["']?[\w+./~-]{8,}"""
)


class Rejected(Exception):
    """Messages must be independent of the input, except for hashed file references."""


def require(ok, reason):
    if not ok:
        raise Rejected(reason)


def sensitive(data):
    lower = data.lower()
    if any(prefix in lower and re.search(pattern, data) for prefix, pattern in PATTERNS):
        return True
    if any(word in lower for word in (b"key", b"passw", b"token", b"secret", b"sig", b"credential")):
        for hit in ASSIGNMENT.finditer(data):
            # React counters in useLab.ts and the compiled entry point.
            if not re.fullmatch(rb"token\s*[:=]\s*(?:\+\+)?\w+\.current", hit.group()):
                return True
    return False


def inspect_file(name, data, *, build=False):
    path = PurePosixPath(name.replace("\\", "/").casefold())
    reference = hashlib.sha256(os.fsencode(name)).hexdigest()[:12]
    reason = f"private file or sensitive content (path SHA-256 prefix {reference})"
    require(not any(part in {".git", ".local", "reports", "node_modules", "docs"} for part in path.parts), reason)
    require(not any(pair in {("data", "raw"), ("runs", "raw"), ("artifacts", "private")}
                    for pair in zip(path.parts, path.parts[1:])), reason)
    require(not PRIVATE_NAME.fullmatch(path.name) or (not build and path.name == ".env.example"), reason)
    require(not sensitive(os.fsencode(name)) and not sensitive(data), reason)
    if data.startswith(b"\x1f\x8b"):
        with gzip.GzipFile(fileobj=io.BytesIO(data)) as stream:
            unpacked = stream.read(MAX_FILE + 1)
        require(len(unpacked) <= MAX_FILE and not sensitive(unpacked), reason)
    if build:
        require(path.suffix.lower() != ".map" and b"sourceMappingURL=" not in data, reason)
        require(not any(part in data for part in (b"/Users/", b"/home/", b"\\Users\\")), reason)


def python_pins(lines, *, editable=False):
    result = {}
    require(sum(line.strip() == "-e ." for line in lines) == int(editable), "unexpected editable package count")
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#") or line == "-e .":
            continue
        match = re.fullmatch(r"([a-zA-Z0-9_.-]+)==([0-9][a-zA-Z0-9.]+)", line)
        require(match, "Python dependencies must be exact pins")
        key = re.sub(r"[-_.]+", "-", match[1].lower())
        require(key not in result, "duplicate Python dependency")
        result[key] = match[2]
    return result


def matches_direct_version(spec, locked):
    # This repository uses only exact, caret or tilde ranges with three components.
    if not re.fullmatch(r"[~^]?\d+\.\d+\.\d+", spec) or not re.fullmatch(r"\d+\.\d+\.\d+", locked):
        return False
    base = tuple(map(int, spec.lstrip("~^").split(".")))
    actual = tuple(map(int, locked.split(".")))
    if spec.startswith("~"):
        return actual >= base and actual[:2] == base[:2]
    if spec.startswith("^"):
        fixed = 1 if base[0] else 2 if base[1] else 3
        return actual >= base and actual[:fixed] == base[:fixed]
    return actual == base


def check_transitive_entries(packages, path, entry):
    needed = set(entry.get("dependencies", {})) | set(entry.get("optionalDependencies", {}))
    peers = entry.get("peerDependenciesMeta", {})
    needed.update(name for name in entry.get("peerDependencies", {}) if not peers.get(name, {}).get("optional"))
    for name in needed:
        parent = path
        while parent and f"{parent}/node_modules/{name}" not in packages:
            parent = parent.rpartition("node_modules/")[0].rstrip("/")
        require(parent or "node_modules/" + name in packages, "missing npm transitive dependency")


def check_locks(files):
    require(files.keys() >= LOCK_INPUTS, "missing dependency files")
    project = tomllib.loads(files["pyproject.toml"].decode())
    build = python_pins(project["build-system"]["requires"])
    require(build, "missing Python build pins")
    direct = python_pins(project["project"]["dependencies"] + files["requirements.in"].decode().splitlines(),
                         editable=True)
    locked = python_pins(files["requirements.lock"].decode().splitlines(), editable=True)
    require(direct and direct.items() <= locked.items(), "Python lock mismatch")

    package = json.loads(files["apps/web/package.json"])
    lock = json.loads(files["apps/web/package-lock.json"])
    require(lock["lockfileVersion"] == 3, "unexpected npm lock format")
    packages = lock["packages"]
    for field in ("dependencies", "devDependencies", "optionalDependencies", "peerDependencies"):
        direct = package.get(field, {})
        require(direct == packages[""].get(field, {}), "npm lock mismatch")
        for name, version in direct.items():
            require(matches_direct_version(version, packages.get("node_modules/" + name, {}).get("version", "")),
                    "unlocked npm dependency")
    for path, entry in packages.items():
        if not path:
            continue
        name = path.split("node_modules/")[-1]
        source = f"https://registry.npmjs.org/{name}/-/{name.split('/')[-1]}-{entry['version']}.tgz"
        require(re.fullmatch(r"(?:node_modules/(?:@[\w.-]+/)?[\w.-]+/)*node_modules/(?:@[\w.-]+/)?[\w.-]+", path)
                and re.fullmatch(r"[0-9][\w.+-]*", entry["version"])
                and entry["resolved"] == source and not entry.get("link"), "unexpected npm package source")
        require(re.fullmatch(r"sha512-[A-Za-z0-9+/]{86}==", entry["integrity"]), "missing npm SHA-512 integrity")
        require(not entry.get("hasInstallScript") or name in {"esbuild", "fsevents"},
                "new npm install script requires review")
        check_transitive_entries(packages, path, entry)
    return locked.items() | build.items()


def check_python_advisories(pins):
    # A single result blocks the build. Send only validated names and exact versions.
    affects = ",".join(f"{name}@{version}" for name, version in sorted(pins))
    require(0 < len(affects) <= 1000, "invalid advisory query size")
    query = urlencode({"type": "reviewed", "ecosystem": "pip", "is_withdrawn": "false",
                       "per_page": 1, "affects": affects})
    try:
        result = subprocess.run(
            ["gh", "api", "--hostname", "github.com", "advisories?" + query],
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=30,
        )
        data = json.loads(result.stdout)
    except (OSError, subprocess.SubprocessError, ValueError):
        raise Rejected("GitHub advisory lookup failed") from None
    require(isinstance(data, list), "invalid GitHub advisory response")
    require(not data, "GitHub reports a Python security advisory")


def check_index():
    # Resolve the actual staged blobs, including partial stage and alternate index files.
    entries = subprocess.check_output(["git", "ls-files", "--stage", "-z"], stderr=subprocess.DEVNULL)
    files = {}
    with subprocess.Popen(["git", "cat-file", "--batch"], stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as proc:
        for row in entries.split(b"\0"):
            if not row:
                continue
            meta, raw = row.split(b"\t", 1)
            mode, oid, stage = meta.split()
            require(mode in (b"100644", b"100755") and stage == b"0", "unexpected Git entry")
            proc.stdin.write(oid + b"\n")
            proc.stdin.flush()
            actual, kind, size = proc.stdout.readline().split()
            require(actual == oid and kind == b"blob" and 0 <= int(size) <= MAX_FILE, "invalid or large Git object")
            data = proc.stdout.read(int(size))
            require(len(data) == int(size) and proc.stdout.read(1) == b"\n", "incomplete Git object")
            name = os.fsdecode(raw)
            inspect_file(name, data)
            if name in LOCK_INPUTS:
                files[name] = data
    require(proc.returncode == 0, "could not read Git objects")
    return check_locks(files)


def check_build(root):
    require(root.is_dir() and not root.is_symlink() and (root / "index.html").is_file(), "missing web build")
    for base, dirs, files in os.walk(root, onerror=fail_walk):
        for name in dirs + files:
            path = Path(base, name)
            require(not path.is_symlink(), "symlink in build")
            if path.is_dir():
                continue
            require(path.is_file() and path.stat().st_size <= MAX_FILE, "invalid or large build file")
            inspect_file(path.relative_to(root).as_posix(), path.read_bytes(), build=True)


def fail_walk(_error):
    raise Rejected("unreadable build directory")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--staged", action="store_true", help="check all indexed files (default)")
    group.add_argument("--python-advisories", action="store_true",
                       help="also query GitHub reviewed advisories for indexed Python pins via gh")
    group.add_argument("--dist", type=Path, help="check the build directory instead of Git")
    args = parser.parse_args()
    try:
        if args.dist:
            check_build(args.dist)
        else:
            pins = check_index()
            if args.python_advisories:
                check_python_advisories(pins)
                print(f"Index and GitHub advisory checks passed ({len(pins)} Python pins).")
                return 0
    except Rejected as exc:
        print(f"Security check blocked: {exc}", file=sys.stderr)
        return 1
    except Exception:
        # Parser and I/O exceptions can include untrusted content and private paths.
        print("Security check incomplete. Verify input files and lock formats.", file=sys.stderr)
        return 1
    print("Offline security checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
