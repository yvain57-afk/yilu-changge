# 2026-10-22 优化复现

生产改动见 `assets/scripts/formal/{FormalGame,NativePaint,GroundMesh,battle,store}.ts`；保持既有美术与数值。测试契约说明见 `docs/OPTIMIZATION-20261022-TEST-CONTRACTS.md`。

```sh
npm run test:targeted -- tests/runtime-polish.test.ts tests/combat-optimization.test.ts tests/native-paint-performance.test.ts tests/store-reliability.test.ts
npm run typecheck
python3 tools/optimization-20261022/build-web.py
python3 -m http.server 43229 --bind 127.0.0.1 --directory build/ui-refresh-web
# 另一个终端，使用同源构建与隔离内存存档
node tools/optimization-20261022/check-browser.mjs
```

浏览器入口 http://127.0.0.1:43229/?yilu-review=UI:new 。刷新会重置隔离进度。检测脚本仅保存两张必要截图，不录制视频。

## iPhone 同 bundle 更新

```sh
python3 tools/build-ios.py --device --release --output-name ios-music-shanhe --evidence-dir .cache/iphone-quick/optimization-20261022/phone --version 0.12.10 --build-number 2026102201 --team 325CW4AZ5L
python3 tools/ui-refresh-20261017/verify-package.py --device "$YILU_DEVICE_UDID" --evidence-dir .cache/iphone-quick/optimization-20261022/phone --version 0.12.10 --build-number 2026102201
python3 tools/ui-refresh-20261017/install-device.py --device "$YILU_DEVICE_UDID" --phase prepare --evidence-dir .cache/iphone-quick/optimization-20261022/phone --version 0.12.10 --build-number 2026102201
python3 tools/ui-refresh-20261017/install-device.py --device "$YILU_DEVICE_UDID" --phase install --evidence-dir .cache/iphone-quick/optimization-20261022/phone --version 0.12.10 --build-number 2026102201
```

必须使用当前连接手机的标识。prepare 新备份 Documents 并核对 SQLite；install 需同次备份、严格签名、相同源码指纹和正确版本，随后比较首次启动前存档哈希。不卸载、不清档、不上传。失败保留私人诊断，禁止用旧备份冒充本次安装前状态。

当前 `npm run check:full` 留有一项历史关卡时长失败（第 2/11 关分别短 2.20/1.25 秒），新旧源码独立复现相同；不得报告全绿，也不为测试添加空等。具体结果在 `.cache/iphone-quick/optimization-20261022/result.json`。
