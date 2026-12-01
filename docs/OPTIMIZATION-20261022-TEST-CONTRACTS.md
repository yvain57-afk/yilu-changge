# 2026-10-22 优化回归中的测试契约修正

本轮修改两个测试，未修改对应业务代码，未删除测试或降低既有音频、战斗和布局要求。

## Q02 人物页面夹具

在 `fa71a78209525ce615ac122f534086883b045af0` 的必要源码和测试上独立运行原始 Q02，结果为 1 项失败，错误 `unknown_person:`。测试直接打开人物页，但 `host()` 的默认 `personId` 为空，所以在执行大卡片可见性断言前已经失败。

现改为使用该夹具存档中实际已收服的人物，仍断言 800 像素高的卡片覆盖视口时可绘制，并明确确认卡片高度大于视口。无效人物 ID 拒绝行为继续由 `r3-menu.test.ts` 的独立测试覆盖。

基线复现记录：`.cache/iphone-quick/optimization-20261022/head-q02-baseline.log` 与同名 `.json`。只提取所需 TypeScript 源和测试，没有复制纹理、构建或用户存档。

## 音乐验收的冻结范围

原音乐专项测试将 `battle.ts`、`data.ts`、`store.ts` 的整个源文件冻结为 2026-10-04 哈希。这是当时仅允许新增音乐的任务范围证明，不能继续当作之后所有已授权玩法与存档优化的质量定义。

现测试继续逐项校验原基线中全部 `assets/resources/audio/` 文件字节哈希，并明确断言原有效果音预算：同类 1 路、总计 3 路、总音量 0.65、每秒 12 次、最小启动间隔 25 毫秒。原 `evidence/MUSIC-SHANHE-20261004/workspace-before.json` 及其中三个源码哈希完整保留，没有更新历史证据。

战斗及存档质量由 `formal.test.ts`、`campaign20-store.test.ts`、`combat-optimization.test.ts`、`store-reliability.test.ts` 的行为断言覆盖；音频对战斗 RNG、伤害、门和掉落无影响，继续由 `weapon-sfx.test.ts` 的同种子双运行对照验证。
