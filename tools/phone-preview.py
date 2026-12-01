"""Deliver a verified local WeChat game build for phone testing."""
import argparse
import base64
import fcntl
from datetime import datetime
from html import escape
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools/project-reader"))
from common import atomic, game_fingerprint

CLI = "/Applications/wechatwebdevtools.app/Contents/MacOS/cli"
APPID = "wx1c79d88991602e7c"
CACHE = ROOT / ".cache/wechat-build"
PAGE = Path.home() / "Downloads/Codex交付/一将成军手机试玩/最新试玩.html"


def read(path):
    return json.loads(path.read_text())


def receipt(directory):
    qr = directory / "preview.jpg"
    info = read(directory / "preview-info.json")
    if not (qr.read_bytes().startswith(b"\xff\xd8") and info["size"]["total"] > 0
            and "✔ preview" in (directory / "preview.log").read_text()):
        raise SystemExit(f"微信预览回执不完整，请检查 {directory}")
    return qr


def deliver(project, summary):
    evidence = CACHE / project.name
    manifest = read(evidence / "build-manifest.json")
    config = read(project / "project.config.json")
    fingerprint = manifest["code_fingerprint"]
    if (config.get("appid") != APPID or config.get("compileType") != "game"
            or read(evidence / "mobile-verification.json").get("errors") != []
            or manifest["build_id"] not in (project / "assets/main/index.js").read_text()
            or fingerprint != game_fingerprint(ROOT)[0]):
        raise SystemExit("构建与当前源码、微信项目或校验记录不匹配。请使用当前源码重新构建。")

    # Reuse only an immediately preceding successful preview of this exact build.
    original = evidence / "preview.jpg"
    if original.is_file() and 0 <= time.time() - original.stat().st_mtime < 300:
        qr = receipt(evidence)
    else:
        attempt = Path(tempfile.mkdtemp(prefix="phone-", dir=evidence))
        with (attempt / "preview.log").open("w") as log:
            result = subprocess.run([CLI, "preview", "--project", str(project), "--qr-format", "image",
                                     "--qr-output", str(attempt / "preview.jpg"), "--info-output",
                                     str(attempt / "preview-info.json")], stdout=log, stderr=subprocess.STDOUT)
        if result.returncode or not (attempt / "preview-info.json").is_file():
            raise SystemExit(f"微信预览失败，请检查 {attempt / 'preview.log'}")
        qr = receipt(attempt)

    if fingerprint != game_fingerprint(ROOT)[0]:
        raise SystemExit("生成预览期间源码已更新，请重新构建。")
    version = escape(str(manifest["app_version"]))
    number = escape(str(manifest["build_number"]))
    when = datetime.fromtimestamp(qr.stat().st_mtime).astimezone().strftime("%Y-%m-%d %H:%M %Z")
    data = base64.b64encode(qr.read_bytes()).decode()
    html = f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>一将成军 · 最新试玩</title>
<style>body{{font:18px/1.6 system-ui;margin:5vh auto;padding:0 20px;max-width:32rem}}
img{{width:min(100%,360px);height:auto}}small{{color:#52616b}}</style>
<h1>一将成军 · 手机试玩</h1><p>构建 {number} · 包内版本 {version}</p>
<img alt="请用手机微信扫码试玩" src="data:image/jpeg;base64,{data}">
<p>{escape(summary)}</p><small>微信预览码生成于 {when}。新构建交付后，重新打开本页即可查看。</small></html>"""
    atomic(PAGE, html.encode())
    print(f"构建 {number} · {manifest['build_id']}\n{qr}\n{PAGE}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path, help="本次已完成校验的 build/wechat-* 目录")
    parser.add_argument("summary", help="本次改动与手机测试重点")
    args = parser.parse_args()
    project = args.project.resolve()
    if project.parent != ROOT / "build" or not project.name.startswith("wechat-"):
        parser.error("请选择本项目 build 目录下的微信构建。")
    with (CACHE / ".phone-preview.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        deliver(project, args.summary)
