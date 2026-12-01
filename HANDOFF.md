# Codex 交接任务书：孤城夜守 7.0 —— 视距比例重调、置顶极简 HUD、不限方向战马动作重制、中途救将、叠层爆燃与双玩法联动（方案 A）

## 1. Goal & Context

- **接手基线**：`build/wechat-0.13.6-2026120106`（Build ID `wechat-de177e9d76c5`，源码指纹 `2f7493c0c580a53703ca7005fa157d280628240a44d4e767914e8b39cda2e713`，主包 `2,970,463` -> `3,039,696` 字节 / `2.90 MiB`，总包 `31,366,043` 字节 / `29.91 MiB`，距 `30 MiB` 仅余 **`91,237` 字节**）。
- **用户实机复测 `0.13.6` 后的 7 项核心痛点与拍板**：
  1. **人物与骑乘比例过大**：`ArenaCamera.ppu = s.W / 8.8` 过近，且 `heroH = u * (mounted ? 2.55 : 1.98)` 让骑马主将占去近 `30%` 屏宽，与副将同框时挤占大量竖屏视野。
  2. **地图体感太小**：`NIGHT_ARENA_HALF = 34`（`68m × 68m`），骑马跑几秒就撞到边缘边界。
  3. **走动仍不自然、需要更多方向与战马动作（明确不限制 Codex）**：用户原话指出 *"之前Codex应该做了一些，我看他做了不同的方向，你不要限制他。然后还做了不同的马什么的"* —— 彻底解除此前对 Codex 在多方向、多战马与多副将序列帧上的任何人为数量/姿态限制；淘汰 `ready <-> run` 跳切和像素拉伸假步，实装真正的**8 方向（5 角度镜像）独立迈腿/奔马循环**。
  4. **顶部状态栏“不上不下”、画面显乱**：`FormalGame.ts` 在 `screen === 'night'` 时沿用了 `menuTopInset` 而非 `battleTopInset`，加上 `NightWatchView.ts` 中 `hudTop(s)` 额外让出 `capsule.y + capsule.h + 4` 并贴了一块 `92px` 厚的 `night_hud_plate`，导致胶囊上方留白一条、下方又糊了一整块暗框。
  5. **副将开局死跟、一直背对玩家像纸片**：`t = 0` 自带副将很突兀，应改为**战场中途破围救援/招降入阵**；且 `NightWatchActors.ts` 的 `facingY < -0.15` 判定导致副将横移/斜向/北移时长期只露后背。
  6. **宝物/技能获得感弱、缺少叠加、后期怪不够密集**：拿到技能/宝物没有“立刻变强并炸出来”的瞬时反馈；Rank 4 封顶后不可再叠加；怪物波次与密度没有随主角成长动态攀升。
  7. **双玩法联动（用户已拍板方案 A）**：采用 **方案 A（「每打通 2 关左右滑行军，解锁一座驻城夜守节点」+ 软引导双轨制 + 营地自由演武）**，并打通**18 件宝物、武将池、守城虎符（永久加行军开局兵力）与跑道烽火神兵援护匣**的双向正循环。

## 2. Constraints, Package Unblocking & Non-goals

- **唯一平台与微信包体红线**：仅维护微信小游戏《一将成军》（`wx1c79d88991602e7c`）。**主包 `<= 4 MiB`，总包必须 `<= 30 MiB`（`31,457,280` 字节，本轮目标控制在 `<= 28.5 MiB`）**。
- **关键前置解锁：先释放 5–8 MiB 分包预算（`tools/build-wechat.py` & `tools/player-feedback-20261029/mobile-profile.mjs`）**：
  - 目前 `0.13.6` 之所以仅剩 `89 KB` 余量，是因为 `build-wechat.py` 第 95 行固定传了 `node mobile-profile.mjs 1`（`scale = 1` 原尺寸编码全部 80+ 张旧图集）。
  - **授权 Codex 调整压缩策略**：在 `mobile-profile.mjs` 中为历史/非夜守大尺寸散图或旧图集启用适度自适应缩放（如 `0.78–0.85` 配合 `__YILU_TEXTURE_PROFILE__` 自动坐标/尺寸补偿）与合理的 WebP 质量/Alpha 压缩（并可清理已确认无引用的冗余贴图），同时保持 HUD 文字图与本次新增的 `night_*` 高精角色/战马/环境图集清晰度（`1.0` 或匹配 390pt 视网膜密度），**先安全腾出 5–8 MiB 预算**，确保 Codex 可以毫无包体掣肘地制作多方向、多战马、多副将序列帧！
- **工作树与既有测试红线**：
  - **严禁** `git reset`、`git clean`、`git stash` 或覆盖无关未提交文件。
  - **`tests/ui-full-runtime.test.ts`（20/20）必须原样一字不改全部通过**：保留营地 `start` 与 `night-watch` 的按钮先后顺序与最小点击高度、`nightBrief`（`night-gear`、`night-equip-*`、`night-depart`）、`night` 暂停撤退链路（`night-home` -> `confirm` -> `night-retreat`）、`FormalStore.settle()` 主线徽章/XP/结算弹窗契约；且当存档未通关任何驻城夜守（`nightGarrisons = []`）时，主线 20 关的开局兵力与跑道事件必须与原基线 100% 一致。
- **渲染性能预算**：峰值同屏 `NativePaint.activeNodes <= 215`、动态 TTF `Label <= 8`；所有环境装饰、残影拖尾、高频弹幕与发光粒子**必须走 `beginAtlasBatch()` 合批网格**。
- **发布边界**：本轮完成后仅生成**本地测试构建 + 微信模拟器实拍 + 手机预览二维码（`tools/phone-preview.py`）**；未经用户再次明确授权，**不要**执行 `upload`、提审或发布。

## 3. Concrete Task Checklist

- [x] **1) 包体瘦身释放预算 + 放开八向多帧主将、四匹名马与副将动作重塑**
  - **工具链释放空间（`tools/build-wechat.py`、`tools/player-feedback-20261029/mobile-profile.mjs`）**：通过分档缩放/WebP 策略从现有近 `30 MiB` 中安全腾出至少 `5 MiB` 余量，并验证 `mobile-profile.json` 记录、主线征程与夜守纹理坐标（`bh` / `profile.sizes`）完全对齐无错位。
  - **不限制 Codex 资产创作自由（`NightActorArt.ts`、`NightMountArt.ts`、`NightWatchActors.ts`、`art-source/`）**：
    - **步战主将**：升级为完整 5 角度（`front` / `diag_front` / `side` / `diag_rear` / `rear`，水平镜像覆盖全 8 方向）× **真 4 帧以上迈腿奔跑循环（`run0..run3`）+ `ready` + `strike`**，彻底去除“站立帧插值假跑”和像素剪切变形，保留全 16 把武器精确握点（`NIGHT_HERO_HANDS`）。
    - **四匹战马独立八向多帧（`chitu` 赤兔、`dilu` 的卢、`jingfan` 惊帆、`jueying` 绝影）**：废除 `NightWatchActors.ts` 第 79 行把斜向硬塞回正/背的缩水逻辑！让四匹战马各自具备完整 **5 角度（8 方向）× 独立多帧四蹄奔腾循环（`run0..run3`）+ `ready` + `strike`**，保持赤兔/的卢/惊帆/绝影各自毛色与鞍具辨识度。
    - **随军副将多朝向（`NightWatchActors.ts`）**：修复 `facingY < -0.15` 导致横移/斜向永远露后背的问题！为夜守登场副将补齐多朝向（正、斜前、侧、斜后、背）迈步与攻击帧（横移与斜南优先展示正面/侧正面英姿），彻底告别“纸片背影”。

- [x] **2) 拉远镜头视距、精悍化角色体型与 `120m × 120m` 三层大城防扩建**
  - **镜头与比例重调（`NightWatchView.ts`）**：
    - `ArenaCamera.ppu` 从 `s.W / 8.8` 调整至 **`s.W / 12.6`**（横向可见约 `12.6m` 战场）。
    - 下调世界身高系数：`heroH = u * (run.mounted ? 1.78 : 1.46)`（骑乘仅比步战高约 `22%`，精悍干练）；副将 `1.38 * u`；轻步兵/疾行兵/盾卫 `1.12u–1.24u`；先锋 `1.72 * u`；破城校尉 Boss `2.20 * u`。
  - **场地扩建至 `120m × 120m`（`NIGHT_ARENA_HALF = 60`、`NightWatch.ts`、`NightEnvironment.ts`）**：
    - 重新规划三层递进式城防地图与同源碰撞体（`NIGHT_COLLISION_PROPS`）：
      - **内城中军点将台（`0..18m`）**：青铜盘龙台、四隅火盆、石坎广场；
      - **中环瓮城街巷与营区（`18..42m`）**：十字青石御道、角楼哨塔、四角军营帅帐、粮车、兵械架、灯笼柱与战术掩体；
      - **外城城门与护城防线（`42..60m`）**：四方重檐城门楼外推至 `±56m` 城防边界、连绵城墙垛口、铁链木栅与拒马阵，确保任意方向长距离奔袭都有清晰地标与空间纵深。
    - 同步放大 `SPAWN_SAFE_X`（约 `8.2`）与 `SPAWN_SAFE_Y`（约 `19.5`），保证 `W / 12.6` 宽镜头下所有敌军依然**严格从可视屏外刷新并向战阵合围**。

- [x] **3) 顶栏状态栏真正置顶（与微信胶囊同行）与界面极简去乱**
  - **修复 `size.top` 根因（`FormalGame.ts`）**：确认 `screen === 'night'` 时采用与 `screen === 'battle'` 相同的 `battleTopInset(safeTop, capsule)`（或同等逻辑），让夜守顶栏起始 `y` 真正贴齐手机顶部安全区与微信胶囊上沿，消灭顶部悬空死区。
  - **极简两行式顶栏重设计（`NightWatchView.ts`）**：
    - 废除占屏幕 `92px` 高的厚黑大底板 `night_hud_plate`。
    - **第一行（置顶与胶囊平齐，右侧自动避让 `capsule.x - 8`；窄屏 `320pt` 参照 `battleHeaderLayout` 自动优雅换行）**：左侧紧凑暂停按钮（`44–48px`）+ 中间纤细玄金 `Lv.X` 经验进度条 + 右侧轻量化波次计时与击退数（`初更 0:32 · 击退 104`）。
    - **第二行（紧贴第一行下方的 `26px` 半透明极简徽章条）**：只显示**当前已获得的**神兵与阵法微缩图标、星阶/精炼叠层标记（`★4+2`）与配对金边高亮；未解锁空槽不再铺满屏幕（完整 8 槽图鉴与协同说明放在暂停面板内查看）。
    - Boss 血条与合击提示紧凑贴合顶部下沿或底部安全区，保证中央 **`90%+`** 竖屏面积纯粹留给战场厮杀。

- [x] **4) 副将改为「战场中途破围救援入阵」+ 主动游走索敌 AI**
  - **开局单骑守城（`NightWatch.ts`）**：`t = 0` 进入夜守时主角孤身迎敌（不自带跟随副将）；把营地配置的随军武将（`ctx.companions`）与已收服名将池（`ctx.captures`，不足时以本关关联名将兜底）放入本局**待救援援将队列（`rescuePool`）**。
  - **中途烽火救援事件（`NightWatch.ts`、`NightWatchView.ts`）**：
    - 分别在约 **`38s`** 与 **`105s`** 刷出**「被围困友军将旗 / 烽火救援圈」**（距主将 `16–24m` 的街巷/营区，附带数名亲卫盾兵与屏幕边缘金色方向指引标）。
    - 主角杀入救援圈内坚持 `2.2s`（或斩尽围困精兵），立即触发**破围清场震波 + 简短名将登场横幅（如 `赵云 · 破围参战！`）**，该名将正式加入战局并肩作战（一局最多同时存在 **2 位** 随军副将）。
    - 注：保持 `NightWatchCompanion` 仍可由测试直接构造或通过模拟救援事件验收，并同步更新 `tests/night-watch*.test.ts`。
  - **副将主动游走 AI（`NightWatchCompanion.ts`）**：副将不再死贴主角脚后跟，而是在主将外围 `2.8–6.0m` 主动向敌群密度高的方向游走、突刺、施放流派战技与积攒合击怒气，并按真实移动/攻击向量实时切换多朝向动作。

- [x] **5) 宝物/技能吃下瞬发强反馈 + 无限叠层（Stacking）+ 动态尸潮导演**
  - **战利品兵匣掉落 + 拾取/选卡瞬间零冷却实演（`NightWatch.ts`、`NightWatchEffects.ts`、`NightWatchView.ts`）**：
    - 精锐队长与先锋必定掉落发光**「战利品兵匣 / 军械符印」**（带明显光柱与磁吸提示）；
    - 无论是踩中战场兵匣，还是三选一确认升级，**确认瞬间立即无冷却爆发出一次满威力的该神兵/阵法强化演示**（如连弩当场扇形齐射、刀波 360° 爆发、天火轰落火柱），同时主角脚下绽放对应色系冲击环，顶部飘出清晰简短的增益浮条（例如 `追魂连弩 · 箭矢+2 · 穿透+1`）。
  - **突破 4 阶上限的无限叠层机制（`NightWatchProgression.ts`）**：
    - `1~4 阶` 保留原形态质变与 `兵阵合璧` / `阵图大成` 超武觉醒；
    - 到达 `4 阶` 后**不再从三选一与掉落池移除**，而是开启无限**「神兵精炼 / 阵图叠境」（`★4+1`、`★4+2`、`★4+3`…）**：每叠一层直接增加真实可视弹道/剑气波数、攻击范围（`+8%`）、攻速（`+6%`）或暴击连发率（`+12%` 伤害），肉眼可见地越叠越猛！
  - **随主角战力动态攀升的刷怪导演（`NightWatch.ts`）**：
    - 计算实时战力值 `powerScore`（汇总神兵总阶、阵法总阶、精炼叠层数、已救出副将数）；
    - 将刷怪间隔、每波兵数、盾卫/铁骑冲锋队比例、随机乱入小头目频次以及动态同屏上限（从前期 `48` 随战力平滑放开至后期 `96–110`，全部合批渲染）与 `elapsed × powerScore` 挂钩，确保主角越强、迎面涌来的敌潮越壮观且充满对抗张力。

- [x] **6) 「左右滑行军征程 × 孤城夜守」方案 A 双向深度联动**
  - **方案 A 关卡解锁节奏（`data.ts`、`FullMenu.ts`、`FormalGame.ts`）**：
    - 定义 **10 座名城驻守夜守关卡（`NIGHT_GARRISONS`）**，按主线每通 **2 关** 解锁 1 座：`c02 虎牢`、`c04 宛城`、`c06 曲阿`、`c08 长坂`、`c10 隆中`、`c12 濡须`、`c14 樊城`、`c16 定军`、`c18 剑阁`、`c20 洛阳`；每座驻守关卡拥有专属名城标题、守将 Boss 称号与首胜虎符奖励。
    - 保留 `completed === 0` 即刻可玩的**「营地演武 / 孤城夜守」**基础入口，确保新玩家与 `ui-full-runtime.test.ts` 开局即可进入。
    - **非阻塞软引导**：在山河地图（`map`）与夜守整备页（`nightBrief`）中亮起已解锁且未首胜的驻城夜守节点（例如通关第 2 关后提示 `【新克虎牢 · 敌军夜袭】点击驻守`），但不卡死主线第 3 关推进。
  - **双向成长互通（`store.ts`、`battle.ts`、`NightWatch.ts`、`FullMenu.ts`）**：
    - **征程 → 夜守（全 18 件宝物全部在夜守生效 + 收服武将 + 兵器等级）**：
      - 将 `TREASURES` 全部 18 件宝物（典籍 6 件 + 奇珍 8 件 + 名马 4 匹）接入夜守真实局内效果（例：`taiping` 定时落雷麻痹、`qingnang` 持续回血、`mengde` 经验加成 `+25%`、`fengshitu` 穿透 `+1` 且二段增伤、`yingbianbingshu` 闪避/受击后攻速暴击爆发、`xingjunyaolue` 校尉冲锋预警延长 `+0.25s`、`jinfanling` 提升战利品兵匣掉落率、`yuxi` 开局白送一次三选一、`qixing` 濒死免死回血震退一次、`muniu` 机关木牛自动巡场吸晶撞敌、`huxinjing` 周期性护盾、`tiebifu` 减冲撞伤害 `25%`、`pozhengu` 重击破甲、`jiuzhouyin` 血上限 `+25` 且减 Boss 伤 `20%`；四名马各具不同移速/闪避/减伤/践踏特性）。并在 `nightBrief` 与暂停页清晰展示当前生效宝物。
    - **夜守 → 征程（守城虎符永久加兵力 + 跑道「烽火神兵匣」）**：
      - 在 `FormalSave`（v3 兼容扩展字段 `nightGarrisons: string[]`、`nightAwakenedArms: string[]`，默认 `[]`）安全持久化每座名城的夜守首胜记录与觉醒超武记录；
      - 每首胜 1 座驻城夜守，颁发一枚**守城虎符**：立即获得 `+35` 军功，并在**左右滑行军征程开局永久 `+2` 初始精兵**（10 城全清最高开局 `+20` 人）；*硬性兼容要求：当 `nightGarrisons` 为空 `[]` 时，征程开局兵力与路线事件必须与原版 100% 一致*。
      - 在左右滑行军跑道（`battle.ts`）中，若玩家已首胜任意夜守或觉醒超武（`loadout` 携带 `nightGarrisons.length > 0`），关卡中段会刷新一枚金色**「烽火援护匣」**，吃下后直接触发 `8 秒` 夜守超武样式的自动化清场火力支援（连弩齐射或旋刃护阵）！

- [x] **7) 全链路测试、包体核验、微信实拍与手机预览交付**
  - 更新/补充 `tests/night-watch.test.ts`、`tests/night-watch-view.test.ts`、`tests/night-watch-integration.test.ts`（覆盖 8 向多帧步态与四战马、新比例与 `120m×120m` 场地、置顶胶囊同行 HUD、中途救将、即时爆发+无限叠层+动态刷怪、18 宝物夜守效果、方案 A 双向联动），**保持 `tests/ui-full-runtime.test.ts` 原样 20/20 通过**。
  - 运行 `npm run typecheck`、`npm run typecheck:core`、`npm run test:targeted -- tests/night-watch.test.ts tests/night-watch-view.test.ts tests/night-watch-integration.test.ts tests/ui-full-runtime.test.ts` 与 `npm run check:fast`。
  - 构建 `npm run build:wechat -- --version 0.14.0 --build-number 2026120107`（主包 `<= 4 MiB`、总包 `<= 28.5 MiB`、`errors: []`）。
  - 用微信开发者工具实拍 5 个关键场景拼成总览图：① 置顶极简 HUD + `W/12.6` 宽视野与三层大城防全景；② 八向步战/四战马/副将正面与侧向跑动；③ 战场中途烽火救将瞬间与双副将并肩作战；④ 吃匣瞬发 + `★4+N` 无限叠层与高密度动态尸潮；⑤ 山河地图/营地与行军中「烽火援护」双玩法联动界面。
  - 运行 `python3 tools/phone-preview.py build/wechat-0.14.0-2026120107 ...` 生成最新手机预览码并写回下方第 5 节与 `AI_HANDOFF.md` 顶部。

## 4. Acceptance Criteria

1. `npm run typecheck`、`npm run typecheck:core`、`npm run check:fast` 与定向测试（含**未修改的 `tests/ui-full-runtime.test.ts` 20/20**）全部通过；峰值压测 `activeNodes <= 215`、`dynamicTTF <= 8`。
2. `build/wechat-0.14.0-2026120107` 主包 `<= 4 MiB`、总包 **`<= 28.5 MiB`（严格 `< 30 MiB`）**、资源校验 `0` 错误。
3. 微信模拟器实拍清晰验证：顶栏与胶囊平齐置顶不悬空、人物/战马占比精悍且八向迈腿自然、副将中途救出且多朝向不再只露背、技能吃下瞬发且可 `★4+N` 叠层、地图纵深显著扩大、方案 A 双玩法驻守节点与双向增益完整生效。
4. `tools/phone-preview.py` 成功更新二维码及 `~/Downloads/Codex交付/一将成军手机试玩/最新试玩.html`，且未擅自执行 `upload` / 提审。

## 5. Codex Report / Follow-up Section

### 2026-12-01 · 微信开发版上传成功、Git main 已同步

- 用户确认开发者工具弹窗后，原上传任务返回 **success / execution_success**。后台版本 **0.14.2 / 2026120109**，Build ID `wechat-5f470da1ee77`；官方总量29,806,792B、主包3,169,492B。未重新构建、未重生成二维码；**未提审、未发布**，用户自行设置体验版。[上传回执](docs/releases/0.14.2-2026120109/upload-receipt.json)
- 远端main已由11月19日的9bdb444快进到代码整合提交 **bc42379518addfb67591721d7167843e21a70629**，保留此前历史。786项构建输入与验收包一致；源码、运行素材、测试和文档已入库。约161MiB源美术原图保留本机art-source及本地分支codex/wechat-0109-full-art-local完整提交，避免大传输超时；运行素材齐全，可构建当前版本。原工作区和暂存区保留。[Git回执](docs/releases/0.14.2-2026120109/git-integration-receipt.json)
- 原有时长目标单一失败仍单列，未放宽断言。以下pending及未上传条目为本轮先前状态记录，以本条成功回执为准。

### 2026-12-01 · 用户授权微信上传与 Git main 整合

- 目标仍为已验收 `0.14.2 / 2026120109` R2，未重新构建。用户将自行设置后台体验版，不再重生成临时预览码。
- 微信上传任务已发起，工具要求确认：`confirmation_upload_9d8f1298-ed99-4452-b326-48d1b53a1b95`，目前pending，**尚不能认定上传成功**；没有提审或发布。详情 `.cache/wechat-build/night-control-20261201/upload-pending.json`。
- Git远端main上次更新为2026-11-19，9bdb444。本轮授权将当前候选源码/运行素材/测试和交接材料整合入main；夜守源美术仍在本机art-source及完整整合提交内保留；使用独立索引保留当前工作区与暂存区。[入库说明与回执](docs/releases/0.14.2-2026120109/README.md)。保留远端既有时长测试中的避墙逻辑，额外12项检查11通过、旧时长目标仍失败；786项游戏构建输入与验收包一致。


### 5.0 最新补充：走位、首页加载与平台封装完成 · 0.14.2 / 2026120109（R2）

**状态：已开发、测试、微信模拟器实拍并更新手机预览；未 upload、未提审、未发布。** 本轮接续用户团队对0108“拖动粘腻、屏边难转向”的反馈，同时解决首页全量加载与平台存储重复封装。Antigravity **Neon 4 / `gemini-4-neon-high`** 在原会话返回一次规划（exit 0），Codex核对真实输入轨迹后实施。[实施说明](docs/孤城夜守7.0.2-触控与启动改造-20261201.md) · [顾问原答复](.cache/wechat-build/night-control-20261201/neon-plan.md)

**最终候选**：`build/wechat-0.14.2-2026120109-r2`，Build ID **`wechat-5f470da1ee77`**，源码指纹 **`1aba3375972e20be7e6c6214a913d7fcc6b57bb42f7623036869e331ea76c2fc`**。786个源码输入、501个发布文件与模拟器项目逐字节核对一致。主包 **3,193,101B / 3.045178MiB**，总包 **29,830,650B / 28.448725MiB**，相对0108增加8,965B，距28.5MiB目标余 **53,766B**，资源错误 `[]`。[构建回执](.cache/wechat-build/night-control-20261201/build-receipt.json)

**实现与文件账本**：

- **拖动与折返**：`NightWatchControls.ts` 死区4→3点、满速行程38→20点、随动半径52→28点。短拖和长拖统一识别回拉，反向累计9点后换向并保留最近推进速度，避免反向时重新爬升。`FormalGame.ts` 传入真实视口，按推动方向压缩屏边满速行程与死区；贴边起步、按住持续走、沿边转向、松手/取消停止均覆盖。保留触点ID、第二指合击、暂停/升级清输入；没有采用孤立MOVE事件自动夺指。
- **镜头拖尾**：`NightWatchView.ts` 相机直接跟随已插值的主将地面锚点，只平滑0.12m/0.10m前瞻；原30Hz逻辑与60/120Hz画面插值保留。清静模式关闭前瞻与微震屏。未修改世界移动速度、碰撞、战斗数值和掉落规则。
- **首页与资源生命周期**：新增 `ResourcePlan.ts`，`NativePaint.ts`、`PresentationAssets.ts`、`FormalGame.ts` 分首页、菜单、行军和夜守加载。旧启动等待118张非地图图集及独立表现图、79音频；新首页仅4张公共图集（含位图字体）+4张首页表现图+1首菜单曲。开战前加载对应依赖，Promise去重，失败可重试，过期请求不得重新打开旧页。退出模式先清绘制池引用，再按Cocos3.8.8 `addRef/decRef` 释放；没有强制释放其他持有者。音频开战后保留复用至实例销毁。
- **平台封装**：新增 `PlatformStorage.ts`；`FormalGame` 与旧 `Book` 统一调用 `Platform.storage()`，移除重复wx存储适配。保留原存档键、空值/字符串兼容、DEBUG内存分支和原有异常恢复；异常不得静默切换另一份存储。`Platform.ts` 拆分菜单/战斗音频预载、去重、重试及销毁晚到回调。[引擎与封装核验](.cache/wechat-build/night-control-20261201/platform-storage-receipt.md)
- **账本**：[10项构建输入改动](.cache/wechat-build/night-control-20261201/changed-source-files.json) · [测试、工具和文档完整账本](.cache/wechat-build/night-control-20261201/changed-files.json)。保留全仓既有dirty/untracked、相关基线原件及失败诊断；没有提交Git、reset、clean、stash或更新长期记忆。

**验证回执**：

| 检查 | 实际结果与证据 |
|---|---|
| `typecheck`、`typecheck:core` | 最终R2均exit 0；`types-r2.log` |
| 定向回归 | **137/137**；`targeted-r2.log`，含输入、夜守、资源、存储、音频及原UI |
| 受保护UI | `ui-full-runtime.test.ts` **20/20**，原件SHA仍为 `c86294a67e2ebc1ac91c70a2534e8f6c9a211c054efa4e4c1d6b368a5a449c88` |
| 快速回归 | **24/24**；`fast-final.log`，在最后补菜单跑者图集前执行；最终完整回归再次覆盖这些测试 |
| 完整回归 | **809/810**；唯一既有 `ios-playable.test.ts` 20章时长目标失败。20项完整计时对象及失败章节与0107历史回执相同，未改测试或通过缩短目标消除失败 |
| 满池压力 | 36组，峰值 **183节点 / 7动态TTF**，满足215/8；正式绘制代码+Cocos组件mock，不代表真机FPS |
| 菜单依赖覆盖 | 实际菜单/地图绘制：3种进度、2种宽度、14页，全部人物/装备详情、5张地图及过场；24,341次frame、146,553次drawImage调用纳入资源依赖检查 |

[验证汇总](.cache/wechat-build/night-control-20261201/verification-receipt.json) · [基线时长逐值比对](.cache/wechat-build/night-control-20261201/full-baseline-comparison.json) · [节点预算](.cache/wechat-build/night-control-20261201/native-paint-budget.json)

**输入与实拍证据**：确定性轨迹“100→145向右，再逐点回拉”旧版反向需50点、满速反向需83点，新版均9点；边缘仅余5点时旧速度2.94%、新速度100%。这些是逻辑轨迹，不是实体手机延迟。[输入对照](.cache/wechat-build/night-control-20261201/input-comparison.json)

R2通过正常触控完成五组验收：①首页及按需加载；②贴边持续移动/回拉折返/沿边转向；③活动战斗松手停止与暂停；④夜守撤退确认后取消并保留战局；⑤地图→整备→行军→返回首页。屏边不追加拖动时x从6.4m持续走到16.8m；回拉后moveX=-1；活动战斗松手后输入归零，两次采样位置一致。第一组松手恰逢升级，不作为活动态停止证明，已用独立 `r2-release` 补验。自然存档前后内容一致，最终停留营地。

- [五组实拍浏览页](.cache/wechat-build/night-control-20261201/验收.html) · [实拍与状态回执](.cache/wechat-build/night-control-20261201/simulator-receipt.json) · [58张原窗裁切逐像素核对](.cache/wechat-build/night-control-20261201/native-screenshot-integrity.json)
- 关键截图：`simulator/r2-ui/0000-home.png`、`simulator/r2-controls/02-edge-held.png`、`03-reverse.png`、`04-turn-north.png`、`simulator/r2-release/stopped-active.png`、`paused.png`、`simulator/r2-ui/0014-night-cancelled-retreat.png`、`0024-map-ready.png`、`0036-campaign-ready.png`、`0046-final-home.png`（均相对 `.cache/wechat-build/night-control-20261201/`）。
- R2各路径采样无render/missing/invalid/resource错误。夜守/行军退出后引擎纹理均收回首页 **8张**；行军采样中无night_*图集。菜单曲首载1首，战斗后79音频留存供复用，不能把它说成已全部卸载。页面资源阶段本机采样home237ms/night583ms/battle510ms，**不是手机冷启动可玩时间或内存实测**。
- **返修记录**：R1 `build/wechat-0.14.2-2026120109` 地图遗漏 `gen_hero_run`，R2补齐并新增真实绘制依赖测试。R1渲染错误恢复后曾出现原窗停帧，根因未定；旧画面仅作诊断，不作为验收。R2干净启动及正常多模式切换未复现，未宣称所有渲染异常恢复均修复。[旧诊断](.cache/wechat-build/night-control-20261201/r1-render-freeze-readonly.md)

**手机预览**：官方CLI返回 **`✔ preview`**；470×470新码与固定试玩页内嵌图片逐字节一致。[0109 R2二维码](.cache/wechat-build/wechat-0.14.2-2026120109-r2/phone-nk7bsuet/preview.jpg) · [最新试玩页](/Users/yvainair/Downloads/Codex交付/一将成军手机试玩/最新试玩.html) · [预览回执](.cache/wechat-build/night-control-20261201/phone-receipt.json)。官方preview统计29,806,792B/主包3,169,492B，与本地目录统计分开记录。**未上传开发版本、未提审、未发布**；实体手机操作、首屏耗时、声音、FPS和内存待团队扫码。重点复测小幅急折返、贴边持续走位、沿边转向、松手停止及两种玩法切换。接手以R2指纹为准，以下保留旧版本历史回执。

### 5.0.1 历史补充：Neon 4 任务书实施完成 · 0.14.1 / 2026120108

**状态：本地开发、规定检查、微信实拍、手机预览完成；未 upload、未提审、未发布。** 用户要求“让他写详细的优化文档，然后给你进行实际开发。你开发完先不要上传”。Air Antigravity 使用 `gemini-4-neon-high`（Neon 4）在原会话 `614bf0f1-c77f-4c8b-b043-992bf0d7b151` 输出[详细优化任务书](docs/孤城夜守7.0.1-Neon4优化任务书-20261201.md)，Codex 完成 A–E 实施。原始请求、回答和 exit 0 存于 `.cache/wechat-build/night-watch-v7-polish-20261201/neon-spec-*`。未再发起额外模型评审。

**候选版本**：`build/wechat-0.14.1-2026120108`；Build ID `wechat-8315e59c9470`；源码指纹 `a76d4726ff761f91cb477dc8512f938697eb0db54f80368e08cfdca8184219b3`。501 个模拟器发布文件与构建逐字节一致；交付前源码指纹再次匹配。以下 5.1–5.5 保留的是 **0107 历史交付**，不与本次数据混用。

**实现账本与参数**：

- **A 刀罡层次**：主将与副将同屏刀罡数量共同决定发光衰减 `clamp(1/sqrt(max(1,n/3)),0.42,1)`，清静模式再乘 0.75；外光/核心/尾迹强度 0.32/0.46/0.21，核心暖白金，刀波视觉半径最多 7.2m。焦痕光线限制至 `min(0.72r,5.8m)`，核心宽 0.05m；升级柱改为 1.35m×4m、alpha 0.32。只调表现，不改变攻击判定、伤害或范围。
- **B 晶石与兵匣**：晶石随阶级放大，磁吸浮光 alpha 0.36、拖尾最多 4.4 倍晶体高度；兵匣图标 0.84m、光柱 0.58m×3.1m、半径 0.95m 脉动环。屏外只引导最近一匣，精英危险 > 救将 > 兵匣，54px 内冲突时隐藏低优先级图标，无新增动态文字。拾取连奏最多 8 档，0.65 秒断连重置；最短间隔 0.095 秒、音量最多原值 1.2 倍，清静模式仍为 0.16 秒；复用原音源和声部上限。未改掉率、拾取半径。
- **C 副将索敌**：新增 `NightEnemyIndex.ts`，3.2m 网格共享精确半径计数，位置、存活、对象及集合变化使缓存失效；<=16 敌走原直接查询。候选顺序、权重、冲锋和攻击数值不变。旧/新真实副将类在移动/死亡/受击推移条件下逐步状态相等。
- **D HUD**：独立暗底 alpha 0.94、槽间距 2px；图标上置、位图数字下置、星标分开，支持八槽 `4+20`。没有给数字加入会触发 TTF 的星号。实拍七槽，三档窄屏/常规屏边界测试另外记录。
- **E 环境**：碎屑确定性抽稀 28%、位置 ±2m、约半数镜像、全角旋转；路边避让 0.8m、建筑碰撞脚底外加 0.6m。只改散落细节分布，没有修改碰撞、建筑图集或战斗 RNG。
- 新增查询模块、拾取节奏模块和 7 项专门回归；相关源文件及元数据逐项见[本轮改动账本](.cache/wechat-build/night-watch-v7-polish-20261201/changed-source-files.json)。`baseline/` 只保存本轮相关原件，保留全仓既有 dirty/untracked；无 reset、clean、stash、提交或整树覆盖。

**测试与性能回执**：

- `typecheck`、`typecheck:core` 通过；规定定向 **106/106**、补充 **63/63**、快速回归 **24/24**。这是各次 runner 的执行数，导入测试可能重复，不能相加当作独立用例数。`ui-full-runtime` 原样 **20/20**，SHA-256 `c86294a67e2ebc1ac91c70a2534e8f6c9a211c054efa4e4c1d6b368a5a449c88`。
- 36 组满池场景覆盖 110 敌、双副将、24 阶、八兵匣；320/390/430 宽八槽 `4+20` 实际绘制边界通过。真实 Cocos 发布 bundle：6,600 次空间查询、18 宝物、救将队列和双将分离探针 `errors=[]`。
- 桌面 Node 的旧/新副将类逐步等价，每档 100 步预热 + 1,000 步计时。48/80/110 敌距离比较次数分别减少 **85.20% / 87.01% / 87.52%**；110 敌从 22,860,973 次降至 2,852,572 次。完整中位数/P95 见[微基准](.cache/wechat-build/night-watch-v7-polish-20261201/companion-search-benchmark.json)。计数含预热，计时不含预热；**不是实体手机 FPS**。
- 本轮未跑全仓 check:full。0107 历史结果 769/770，原有征程时长断言失败未修复、未改断言，不宣称全仓全绿。初期因测试宿主绕过构造器导致的拾取节奏初始化失败已在 `beginNight` 初始化中修复，最终日志通过；旧失败日志留存。
- [验证汇总](.cache/wechat-build/night-watch-v7-polish-20261201/verification-receipt.json) · [定向日志](.cache/wechat-build/night-watch-v7-polish-20261201/targeted-final.log) · [补充日志](.cache/wechat-build/night-watch-v7-polish-20261201/supplement-final.log) · [快速回归](.cache/wechat-build/night-watch-v7-polish-20261201/fast-final.log) · [类型检查](.cache/wechat-build/night-watch-v7-polish-20261201/types-final.log)

| 指标 | 0107 历史基线 | 0108 本次 |
|---|---:|---:|
| 主包（本地校验字节） | 3,179,192 | 3,184,136 |
| 总包（本地校验字节） | 29,816,741 | 29,821,685 |
| 距 28.5 MiB 余量 | 67,675 | 62,731 |
| 满池节点峰值 | 182 | 183 |
| 动态 TTF 峰值 | 7 | 7 |
| Alpha quads 峰值 | 1,267 | 1,269 |
| Additive quads 峰值 | 2,799 | 2,959 |
| 总顶点峰值 | 15,784 | 16,432 |

总包 **28.440175 MiB**，比旧包增加 **4,944 字节**，主包 **3.036629 MiB**；123 图集、2,406 帧、79 音频不变，零新增图/音频、资源校验零错误。八个兵匣新环增加 160 个 Additive 四边形，屏边图标最多加一个节点；草地本身减少四边形，但合计顶点上升已如实列出。仍满足 215 节点 / 8 动态 TTF / 28.5 MiB / 4 MiB 全部门槛。微信官方预览侧统计总包 29,797,884B、主包 3,160,584B，与本地文件统计口径分开记录。[构建回执](.cache/wechat-build/night-watch-v7-polish-20261201/build-receipt.json)

**微信实拍与自然玩法**：

- 五组对照 **16 面板 / 13 张独立原图**：刀罡层次、兵匣/晶石、密集 HUD、草地、自然通关/虎符。全部原窗裁切逐像素一致，拼图只等比例排版；旧 0107 与新 0108 都写明版本。两版有同为刀波 `4+1` 的瞬发画面，但局势和发招时点不同；另列旧 `4+9` 高光，不能当同等级性能对照。图 3 数字按实拍校正为 `4+4`，最终结算阵法才到 `4+5`。
- 当前包自然演武 **3:10 / 1682 击退 / Lv13 / HP215**，救出吕布与赵云，终场相距 **2.27m**；刀波 `4+1`，体力阵 `4+5`。全程普通触控和只读探针，无运行时/存档写入或 QA 源码改造。兵匣3441消失、阵法8→9及瞬发提示在189.33秒活动态→190.8秒胜利态读回；胜利截图不冒充正在拾匣的瞬间。
- 自然存档夜守军功 253→253，没有重复领取首胜；继承 `c02` 虎符及既有觉醒。征程32兵开局，30.28秒触发援护，持续8秒、21轮，39.13秒采样已归零；随后普通征程自然获胜，余兵77、军功+32到285，已返回营地。没有为了验收伪造首胜。
- 104 次真实运行采样：88 次活动战斗，峰值 **158 节点 / 5 动态 TTF**；静态选卡14 TTF单列，不混入动态红线；missing/invalidRects/renderErrors均0。
- [五组对照总览](.cache/wechat-build/night-watch-v7-polish-20261201/0108-five-scenes-comparison.jpg) · [原窗与SHA来源](.cache/wechat-build/night-watch-v7-polish-20261201/0108-five-scenes-comparison.sources.json) · [实拍验收回执](.cache/wechat-build/night-watch-v7-polish-20261201/composite-acceptance-receipt.json) · [模拟器运行回执](.cache/wechat-build/night-watch-v7-polish-20261201/wechat-0.14.1-2026120108-simulator-receipt.json)

**手机交付与边界**：官方 CLI `✔ preview`，新470×470二维码与固定试玩页内嵌图逐字节相同。[0108手机预览码](.cache/wechat-build/wechat-0.14.1-2026120108/phone-yncdves8/preview.jpg) · [固定试玩页](/Users/yvainair/Downloads/Codex交付/一将成军手机试玩/最新试玩.html) · [手机回执](.cache/wechat-build/night-watch-v7-polish-20261201/phone-receipt.json)。`uploaded=false`、`submitted=false`、`physicalPhoneTested=false`。请手机重点试：密集刀罡是否仍遮挡目标、晶石连拾声音、外环兵匣引导、折返走位与持续帧率。未测真机，不宣称60fps；前景建筑仍会正常遮挡角色，未在本轮更换美术或重制动作。没有新增后台监控或更新长期记忆。


### 5.1 交付版本与范围

- 版本 **0.14.0 / 2026120107**，构建目录 `build/wechat-0.14.0-2026120107`。
- 最终 Build ID：`wechat-c129a04c426c`；源码指纹：`21d7cd2b1a2720a6a1041b6b58801235e4de208d4e3b03068c83e1fbe2ca0c22`。
- 只生成本地构建、微信开发者工具实拍和手机预览；本轮 **未 upload、未提审、未发布**。工作树此前未提交内容均保留，没有 reset / clean / stash。
- 主回执目录：`.cache/wechat-build/night-watch-v7-20261201/`。完整相对路径、字节数及 SHA-256 见 [改动账本](.cache/wechat-build/night-watch-v7-20261201/changed-source-files.json)；原始作画图、返修提示词、切片脚本、握点与图集哈希见 [7.0 素材目录](art-source/night-watch-v7-20261201/)。根 `handoff-manifest.json` 保留其原历史范围，不用旧 HEAD 代替本轮账本。

### 5.2 逐项改动

| 任务 | 已实现内容 | 主要文件 |
| --- | --- | --- |
| 包体释放 | 历史大图分档 `0.78/q78`，HUD、数字、阴影及本轮夜守图集保留 `1.0/q92/Alpha100`；从原始 PNG 一次重编码，原始纹理尺寸用于 UV / `bh` 补偿。旧图同源探针释放 **6,355,584 字节（6.061 MiB）**，再装入新动作；仅从包中剔除已确认无引用的旧主将/骑乘图，源图保留。 | `tools/build-wechat.py`、`mobile-profile.mjs`、`texture-policy.mjs`、`TextureProfile.ts` |
| 多向真步态 | 主将、赤兔/的卢/惊帆/绝影、全部 24 名合法夜守副将各有 5 角度镜像 8 向，每向 `ready + run0..run3 + strike`，共 **29 张新图集、870 张身体动作**；16 把武器独立握点与前后遮挡。真实位移决定朝向，修复急折返继续保留旧水平符号。 | `NightActorArt.ts`、`NightMountArt.ts`、新 `NightAllyArt.ts`、`NightWatchActors.ts`、`manifest.ts`、`art-source/night-watch-v7-20261201/` |
| 视距与大城防 | 镜头 `W/12.6`；步将 `1.46u`、骑将 `1.78u`、副将 `1.38u`；120m 场地、内城点将台、中环街巷营区、外城四门 `±56m`，地图装饰与碰撞同源；安全刷怪半径随宽视距扩大。 | `NightWatch.ts`、`NightWatchView.ts`、`NightEnvironment.ts` |
| 胶囊同行 HUD | 夜守采用 `battleTopInset`；去掉 92px 厚底板，暂停/经验/波次贴安全区与胶囊上沿、右侧避让；第二行仅当前已获兵阵，显示 `4+N` 和配对金边；完整 8 槽与宝物在暂停面板。 | `FormalGame.ts`、`NightWatchView.ts` |
| 救将与主动作战 | 开局零副将；约 38/105 秒各刷一次 16–24m 救援，守圈 2.2 秒或清除亲卫即入阵，最多 2 将；在主将外围 2.8–6m 找敌、突刺与合击。新增两将相反侧游走位置，避免挤成一个轮廓。 | `NightWatch.ts`、`NightWatchCompanion.ts`、`NightWatchView.ts`、`NightWatchEffects.ts` |
| 瞬发、叠层与尸潮 | 精锐/先锋掉落发光兵匣；拾匣或选卡当帧按对应兵阵实际开火，含空场天火/星阵；4 阶以后继续精炼，显示 `★4+N`；数值持续增长，视觉池有界；导演按时间与战力将同屏容量由 48 放开到 110。 | `NightWatch.ts`、`NightWatchProgression.ts`、`NightWatchEffects.ts` |
| 方案 A 双玩法 | 每 2 章解锁 1 城，共 10 城；营地演武立即可用，地图/整备只做软引导；全 18 宝物在夜守有真实效果；存档 v3 兼容扩展两数组。城池首胜 +35 军功、永久开局 +2 兵，每城只一次；征程中段金色援护匣持续 8 秒。空 `nightGarrisons`（即使有觉醒记录）仍保持原 20 章兵力/事件完全相同。侧墙路段的援护匣复用原补给避墙位置，不重排旧事件。 | `data.ts`、`store.ts`、`battle.ts`、`FullMenu.ts`、`FormalGame.ts`、`docs/双玩法融合-孤城夜守.md` |

### 5.3 测试、压力与构建回执

| 检查 | 本轮结果 | 证据（位于主回执目录） |
| --- | --- | --- |
| `npm run typecheck` / `typecheck:core` | 均通过 | `typecheck-final.log`、`typecheck-core-final.log` |
| 规定四文件 `test:targeted` | **105/105**，0 失败 | `targeted-final.log` |
| 原版 `ui-full-runtime.test.ts` | **20/20**，一字未改；SHA-256 `c86294a67e2ebc1ac91c70a2534e8f6c9a211c054efa4e4c1d6b368a5a449c88` | `baseline-ui-sha256.txt`、`verification-receipt.json` |
| 相关补充回归 | **43/43**：方向/纹理坐标/绘制性能/环境/特效/援护避墙 | `supplement-final.log` |
| `npm run check:fast` | **24/24** | `fast-final.log` |
| 全仓 `npm run check:full` | **769/770**，唯一失败为征程原时长断言；20 章完整计时与旧 v4/feel 精确相同，17 章低于目标的集合也相同，未改断言 | `full-final.log`、`full-baseline-comparison.json` |
| 满池节点与方向 | **25/25**；36 个场景样本，110 敌军、双将、24 阶兵阵与各效果池上限；峰值 **182 节点 / 7 动态 TTF / 3946 四边形**，满足 215/8 红线 | `spacing-pressure-final.log`、`native-paint-budget.json` |
| 征程兼容与援护拾取 | 空首胜记录 20 章 × 3 配装同原基线；20 章 × 4 重演模式共 80 路线旧事件不变，c11/c12 × 4 模式共 8 次正常行进可拾取援护匣 | `campaign-baseline.json`、`campaign-after.json`、`aid-routing-receipt.md` |
| 真正发布 JS 初始化 | 直接执行 Cocos `System.register` 发布 bundle：18 宝物、4 名救将队列与双将间距通过，`errors: []` | `build-receipt.json`、`tools/player-feedback-20261029/verify-night-runtime.mjs` |
| 最终微信包 | 主包 **3,179,192 字节（3.031914 MiB）**；总包 **29,816,741 字节（28.435460 MiB）**；距 28.5 MiB 目标余 **67,675 字节** | `build-receipt.json`、`build-final.log` |
| 构建一致性 | 778 项源码输入与当前指纹一致、501 个发布文件哈希一致；123 张图集、2406 帧、79 音频；资源/纹理/发布逻辑校验均 0 错误 | `.cache/wechat-build/wechat-0.14.0-2026120107/` 内的构建、压缩与校验原回执 |

规定四文件命令为 `npm run test:targeted -- tests/night-watch.test.ts tests/night-watch-view.test.ts tests/night-watch-integration.test.ts tests/ui-full-runtime.test.ts`。105 是该命令实际通过的执行计数；integration 引用了 UI 测试，因此不把它说成 105 个互不重复用例。本轮另跑全仓回归，769/770；不能称为全部测试通过。`check:full` 的 `&& typecheck` 被该失败短路，但两项类型检查已独立通过。压力回执使用真实绘制逻辑和 Cocos 组件替身，不能代替手机帧率测量。

实拍发现后已修复并重建的问题：Cocos loose 转译把 `[...new Set(...)]` 变成含 Set 的单元素数组，宝物和救将 ID 失效，现改为 `Array.from` 并增加真实发布 JS 门禁；两位副将趋向同一点，现分开侧位且保留原攻击/突刺；c11/c12 援护匣位于侧墙区，现移动到可拾取半路。早期 `pre-meta`、`set-spread-diagnostic`、`before-spacing` 候选仅保留作诊断，不作为最终五场景实拍包。

### 5.4 微信实拍与手机预览

**最终五场景均来自 `wechat-c129a04c426c`**。主代理已目视核看总览、八向联系表及清晰双将原图，并独立复核 58 次图片引用、52 张独立原图：游戏裁切与完整开发者工具窗口逐像素一致，图片哈希与来源清单相符。总览只做等比排版，不重新绘制游戏画面。

- [五场景总览（1800×6846）](.cache/wechat-build/night-watch-v7-20261201/0107-five-scenes-overview.jpg)：中心/中环/外城、八向角色、救将与双将、拾匣叠层、虎符及行军援护，共 18 面板。
- [步战与四马八方向联系表（1800×2005）](.cache/wechat-build/night-watch-v7-20261201/0107-eight-directions-contact.jpg)：**40/40** 有效移动方向，每向保留 4 张原生连续帧及实际移动/朝向只读记录；中途升级打断的帧已排除并补拍。
- [最终模拟器回执](.cache/wechat-build/night-watch-v7-20261201/wechat-0.14.0-2026120107-simulator-receipt.json)；同目录两份 `0107-*.sources.json` 为原窗、裁切坐标及哈希索引，`composite-acceptance-receipt.json` 为合成核验；原图全部在 `simulator/` 对应目录。

| 场景 | 实际观察与原图位置（相对主回执目录） |
| --- | --- |
| 置顶 HUD / 12.6m 横向视距 / 120m 城防 | `simulator/wechat-0.14.0-2026120107-play-170305/opening-0002.png`、`formation-0156.png`、`formation-0178.png`：点将台、街巷营区、外城墙垛均来自正常移动。 |
| 步战 / 四马 / 副将前侧 | `simulator/final-motion-foot/`、`final-motion-chitu/`、`final-motion-chitu-supplement/`、`final-motion-dilu/`、`final-motion-jingfan/`、`final-motion-jueying/`；普通装备 UI 与摇杆输入，40 向实际移动向量吻合。双副将自然实拍见 `simulator/final-runtime-evidence/063-two-companions.png`。 |
| 中途救将 | 自然局约 0:58 / 1:54 先后完成吕布、董卓救援，分别保留 `rescued-banner-0066.png` / `rescued-banner-0125.png`；2:25 图中两将正面分侧迈步，最终间距 **3.94m**。事件刷新仍为 38/105 秒，救出时刻取决于赶路与清卫。 |
| 兵匣瞬发 / 无限叠层 / 敌潮 | `simulator/final-runtime-evidence/004-ground-crate.png` → `005-collected-crate.png`：踩匣后刀波 4→5，浮条 `★4+1 即刻发动`，未弹选卡；自然局最终刀波 13 阶=`★4+9`，见 `commander-0188.png`。高密度补证 `066-ground-crate.png` 及中环画面，未把 Boss 清场后的图冒充满池敌潮。 |
| 方案 A 双玩法 | `simulator/final-ui/0014-final-map-garrison.png` 展示虎牢虎符；`simulator/final-campaign-aid/frame-0000.png` 为自然存档开局 **32 兵**，`frame-0017.png` 为援护开火；实际约 30.28s 拾取、38.2833s 到期，21 轮火力，38.53s 只读采样剩余 0。 |

本包正常复守虎牢获胜：画面时间 **3:05**（模型 185.999999999992s）、击退 **2099**、Lv.14、双救将、刀波 `★4+9`、130 HP。自然存档军功 **253→253**，复守没有重复发首胜奖励；新觉醒 `slash` 正常保存。99 次原生采样中 69 次为活动战斗，峰值 **130 节点 / 5 系统字体标签**，缺图/非法裁切/绘制错误均 0。静态升级选卡菜单另测到 **14 个 TTF 文案标签**，不与战斗高频动态标签预算混算；这不等于所有菜单都只有 5 个标签。

**测试存档来源明确分开**：步战/四马使用独立真实项目目录，首次读取确认无存档后才载入合法满解锁测试夹具；不改生产源码、战斗位置、时间、随机数或技能阶数，仅普通装备与触控。结束后关闭夹具、重开自然项目，完整自然存档前后 SHA 同为 `6cc006a253c11fddd43fb344a7b9c05f08a539f8dd9e2833052724ad300c757a`。夹具截图不作为自然解锁证明。

虎牢首次 **+35 军功**的原生观察来自此前候选 `wechat-1eca5400f702`，保留在 `simulator/natural-earned-state-1eca.json`；本包正常继承该虎符并验证重复奖励、+2 兵与援护。`first-win-source-continuity.json` 证明 `store/data/FormalGame/FullMenu` 从该候选到最终包字节完全一致，首胜去重另有模型测试。旧候选照片没有混入最终五场景。

**手机预览已更新（2026-12-01 17:39，Asia/Taipei）**：`tools/phone-preview.py` 退出 0，微信 CLI 返回 **`✔ preview`**。微信计主包 **3,155,623 字节**、总包 **29,792,923 字节**，与上节本地包统计口径分别保留。

- [本包手机二维码](.cache/wechat-build/wechat-0.14.0-2026120107/phone-g4v20by3/preview.jpg)（470×470 JPEG）；SHA-256：`279f366fb20c486cfafde61670fea974fdeec5f2832aa0824515ffe098c514de`。
- [固定最新试玩页](/Users/yvainair/Downloads/Codex交付/一将成军手机试玩/最新试玩.html)：内嵌二维码与本次原件逐字节一致。
- [手机预览回执](.cache/wechat-build/night-watch-v7-20261201/phone-receipt.json)；原始 `preview.log` / `preview-info.json` 与二维码同目录。
- 手机优先试：八向折返与收步、38/105 秒救援、捡匣瞬发与高叠层、密集战斗帧率和声音，再用已获虎符重进行军观察 +2 兵与 8 秒援护。

### 5.5 边界与接手说明

- 实体手机的连续走位手感、密集战斗帧率、音频仍需扫码实测；没有声称已完成真机性能验收。
- 陆抗图集因背旗计入身体高度，躯干比同伴略小；披风在背向自然遮住部分腿部。所有角色已补齐独立跑步帧，手机小屏观感仍以真机反馈为准。
- 后续先核对最终 Build ID / 指纹及账本，再决定是否改动或重建；正式上传、提审与发布等待新的明确授权。
