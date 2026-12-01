# 关内成长优化复现 · 0.12.11

规则与范围见 `docs/RUN-GROWTH-20261022.md`；最终证据保存在 `.cache/iphone-quick/run-growth-20261022/`。保留已有 dirty、手机存档及诊断文件。

## 源码检查与模型

```sh
npm run test:targeted -- tests/run-growth-model.test.ts tests/growth-presentation.test.ts tests/run-growth-battle.test.ts tests/run-growth-route.test.ts tests/boss-phase-rhythm.test.ts
npm run typecheck
# 仅需复现模型时运行，输出 early-rerun.json，不覆盖已验证的 early-final.json
node tools/run-local.mjs tsx tools/run-growth-20261022/audit-combat.ts
```

模型使用真实新档和前关结算；每0.4秒在三条走位中选择，预警反应延后0.45秒。它验证同策略下的击杀和成长差异，不是人类胜率或手机表现。原版对照只使用保留的 `early-baseline.json`，不通过回滚当前工作树重建旧版。

本轮完整检查已运行：564项中563项通过。唯一失败是 `ios-playable.test.ts` 的旧通关时长目标，20关都可通关但均短于旧下限。没有更新旧目标或加血拖延。`check:full` 因该失败提前退出，类型检查随后单独运行通过。

## 实际 Cocos WebGL

```sh
# 已有同指纹构建时直接复用；源码变化后才重建
python3 tools/run-growth-20261022/build-web.py
python3 -m http.server 43229 --bind 127.0.0.1 --directory build/ui-refresh-web
# 另一个终端
node tools/run-growth-20261022/check-browser.mjs
```

入口 http://127.0.0.1:43229/?yilu-review=UI:new ，使用隔离内存存档。检查360×640和402×874、真实触控导航/暂停、实际被动命中和小屏说明。成长场景采用调试步进及合法走位；不声称真机帧率或人类试玩通过。

## iPhone 保留存档覆盖安装

已有同指纹的 Release 包时复用，不再重新构建。`YILU_DEVICE_UDID` 必须来自当前手机识别结果。以下操作仅针对本游戏：

```sh
# 仅源码变化或包缺失时构建
python3 tools/build-ios.py --device --release --output-name ios-music-shanhe --evidence-dir .cache/iphone-quick/run-growth-20261022/phone --version 0.12.11 --build-number 2026102301 --team 325CW4AZ5L
python3 tools/ui-refresh-20261017/verify-package.py --device "$YILU_DEVICE_UDID" --evidence-dir .cache/iphone-quick/run-growth-20261022/phone --version 0.12.11 --build-number 2026102301 --app-path build/ios-music-shanhe/proj/Release-iphoneos/CocosGame.app
python3 tools/ui-refresh-20261017/install-device.py --device "$YILU_DEVICE_UDID" --phase prepare --evidence-dir .cache/iphone-quick/run-growth-20261022/phone --version 0.12.11 --build-number 2026102301
python3 tools/ui-refresh-20261017/install-device.py --device "$YILU_DEVICE_UDID" --phase install --evidence-dir .cache/iphone-quick/run-growth-20261022/phone --version 0.12.11 --build-number 2026102301
```

prepare关闭本游戏并新备份Documents、校验SQLite；install检查签名/当前源码/手机授权，安装后先比对存档大小与SHA-256，再启动并确认进程。连接恢复必须重新prepare，不能使用用户继续试玩前的旧备份。`phone/physical-install.json`存在且验证通过才代表上机完成；签名通过不能代替安装。
