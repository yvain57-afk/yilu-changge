"""Read-only audit of one existing WeChat build. Prints JSON; never builds or uploads."""
import argparse
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools/project-reader"))
from common import game_fingerprint

MIB = 1024 * 1024


def read(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def audit(build):
    build = build.resolve(strict=True)
    if build.parent != ROOT / "build" or not build.name.startswith("wechat-"):
        raise ValueError("Choose an existing project build/wechat-* directory")
    evidence = ROOT / ".cache/wechat-build" / build.name
    stamp = read(evidence / "build-manifest.json")
    profile = read(evidence / "mobile-profile.json")
    art = read(evidence / "art-manifest.json")
    verified = read(evidence / "mobile-verification.json")
    errors = []
    actual = {}
    for path in build.rglob("*"):
        if path.is_symlink():
            raise ValueError("Build contains a symlink")
        if path.is_file():
            actual[path.relative_to(ROOT).as_posix()] = path
    expected = {row["path"]: row for row in profile["files"]}
    if set(actual) != set(expected):
        errors.append("Release file set changed")
    for name in sorted(set(actual) & set(expected)):
        if sha(actual[name]) != expected[name]["sha256"]:
            errors.append("Release hash mismatch: " + name)
    total = sum(p.stat().st_size for p in actual.values())
    subpackages = read(build / "game.json").get("subpackages", [])
    subroots = [str(p["root"]).strip("/") + "/" for p in subpackages]
    main = sum(p.stat().st_size for p in actual.values()
               if not any(p.relative_to(build).as_posix().startswith(s) for s in subroots))
    if total > 28.5 * MIB:
        errors.append("Total package exceeds project target 28.5 MiB")
    if main > 4 * MIB:
        errors.append("Main package exceeds 4 MiB")
    fingerprint, _ = game_fingerprint(ROOT)
    if fingerprint != stamp["code_fingerprint"]:
        errors.append("Current source fingerprint differs from this build")
    if verified.get("errors") != []:
        errors.append("Recorded resource verification has failures")
    maps = {art["frames"]["c20_map_" + str(i)]["s"] for i in range(5)}
    rows = []
    for op in profile["ops"]:
        if not op.get("key") or not op.get("dimensions"):
            continue
        w, h = op["dimensions"]
        rows.append({"key": op["key"], "width": w, "height": h,
                     "rgba8Bytes": w * h * 4, "mapPanel": op["key"] in maps})
    eager = [r for r in rows if not r["mapPanel"]]
    return {
        "buildId": stamp["build_id"], "version": stamp["app_version"],
        "buildNumber": stamp["build_number"], "codeFingerprint": stamp["code_fingerprint"],
        "currentSourceFingerprint": fingerprint,
        "releaseFiles": len(actual), "mainBytes": main, "totalBytes": total,
        "headroom28_5MiB": int(28.5 * MIB) - total,
        "sourceFingerprintMatches": fingerprint == stamp["code_fingerprint"],
        "textureEstimate": {
            "method": "Published dimensions * 4 bytes; one RGBA8 base level per sheet",
            "allSheetCount": len(rows), "allRGBA8MiB": sum(r["rgba8Bytes"] for r in rows) / MIB,
            "nonMapSheetCount": len(eager), "nonMapRGBA8MiB": sum(r["rgba8Bytes"] for r in eager) / MIB,
            "largest": sorted(eager, key=lambda r: r["rgba8Bytes"], reverse=True)[:10],
            "limits": "Static estimate, NOT observed RAM/VRAM. Excludes mipmaps, decoded copies, audio, engine and render targets. Non-map set is the historical eager-load comparison; current startup/mode residency must be read from ResourcePlan and runtime evidence.",
        },
        "errors": errors, "physicalPhoneTestedByThisCommand": False,
        "scope": "Read-only file/hash/budget audit; not a source linter, test runner, device profiler or upload command",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("build", type=Path)
    args = parser.parse_args()
    try:
        result = audit(args.build)
    except (ValueError, OSError, KeyError) as exc:
        print(json.dumps({"errors": [str(exc)]}, ensure_ascii=False))
        sys.exit(1)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    sys.exit(1 if result["errors"] else 0)
