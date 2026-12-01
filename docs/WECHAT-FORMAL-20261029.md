# 一将成军 · 微信小游戏开发接入记录（2026-10-29）

## 已核对资料及限制

已读取Cocos Creator 3.8官方《发布到微信小游戏》《小游戏分包》，并读取本机官方Stable开发者工具的CLI帮助。微信在线开发文档与账号后台被浏览器站点安全策略阻止，未完成阅读其最新正文，也未核验最新稳定版下载号、完整类目定义、正式账号备案前的所有能力边界。后续由用户可见后台与实际CLI结果补充，不套用旧博客要求，不绕过站点限制。

官方Cocos文档：
- https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/publish-wechatgame.html
- https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/subpackage.html

Cocos的微信小游戏运行环境是对小程序环境的扩展，渲染使用适配后的WebGL接口，不能将普通浏览器通过视为微信真机通过。工程应选择wechatgame目标，生成game.json及project.config.json，用正式小游戏AppID导入微信开发者工具。Asset Bundle可按本地小游戏分包构建，主包启动后再加载；远程Bundle属于另一种资源部署方式，需单独确认托管与域名。

## 当前固定入口

- 源码：assets/scripts/formal/；Cocos Creator 3.8.8。
- 构建：build/wechat-formal-20261029/，compileType=game，portrait。
- 正式AppID wx1c79d88991602e7c，名称一将成军。用户提供身份，实际CLI成功使用该ID预览/上传。不得回退测试号或其他业务AppID。
- 工具：/Applications/wechatwebdevtools.app/Contents/MacOS/cli；本机Stable 2.02.2608060 arm64。
- 证据：.cache/iphone-quick/wechat-formal-20261029/。

## 复现顺序

1. 核对源码与目标账号；准备新的版本号和证据目录。build.py当前参数固定本轮，重用前先改本轮日期/版本，不能覆盖未知旧结果。
2. 使用build.py导出；导出MANIFEST到art-manifest.json，然后从原素材单次编码运行mobile-profile.mjs 1。主包与资源包分别计量；不要连续有损压缩旧输出。
3. verify.mjs核对47份formal源码、帧矩形、资源尺寸、音频、输出哈希和账号。build-manifest.json另包含完整工程源码指纹及文件账本。
4. 仅在有相应新失败/变动时跑相关检查。手机测试必须包括触摸坐标、安全区/胶囊、暂停/后台、音频、开箱被动、存档和新版本升级。
5. CLI islogin检查登录，login使用绝对路径输出二维码，管理员本人扫码确认；本轮已验证相对二维码输出路径报code17，不能反复同样重试。
6. preview校验真实账号与官方包体限制，输出预览二维码；upload使用--version、--desc、--info-output。两者成功各自保留回执。
7. 公开发布与开发版上传分别处理。后台版本回读、体验版选择、体验成员授权当前需用户操作，不能仅用CLI成功推定朋友有权限。

CLI上传示例（实际参数以本轮cli --help核对）：

```sh
/Applications/wechatwebdevtools.app/Contents/MacOS/cli upload --project '/Users/yvainair/Code/游戏-左右滑古代史/build/wechat-formal-20261029' --version 0.12.12 --desc '一将成军开发测试版，待手机验收' --info-output '/Users/yvainair/Code/游戏-左右滑古代史/.cache/iphone-quick/wechat-formal-20261029/upload-info.json'
```

## 范围边界

名称头像通过仅说明账号基础信息。游戏类目、资质/自审承诺、工信及其他适用备案、支付申请与公开发布独立核验。不得代替用户签署法律承诺；当前仅授权开发测试，未发布。不要为了省手续把动作游戏申报成塔防、答题或其他不符内容。

本轮图集原尺寸包28.7MiB已被正式账号preview/upload接受，旧测试号20MB属于另一身份的历史证据。后续新增内容优先做分包、延后加载、缓存与资源复用；如需外部托管，另做费用/域名方案后实施。


## 微信战斗音乐修复候选 0.12.13

用户真机确认0.12.12可点击首页、进入战斗，音效正常，首页有音乐但战斗没有BGM；因此此前自动化点击不能导航不能当成手机输入失败的结论。未确认手机完整20关、帧率或发热。

菜单/战斗两首MP3实际存在、可解码，0.12.13重新打包后SHA-256与0.12.12完全一致。未删除或更换音乐。当前定位到的代码缺口：MusicDirector把play请求视为running，不核实异步实际playing，且双轨交叉淡入淡出缺少微信专门兼容策略；尚未取得手机端实际音频状态，不把它表述为唯一已证实根因。

0.12.13在微信createInnerAudioContext环境启用顺序切曲（先暂停旧曲再启动新曲）和每场景/显式手势最多3次的播放启动尝试；暂停、静音、后台不重试。战斗曲首次资源缺失时，进入战斗可重试加载一次。原生/普通浏览器继续采用默认切曲策略。新增测试验证丢失首个play请求能恢复、连续错误重试有上限、暂停与静音停止重试；定向43/43、typecheck通过。必须扫描新码真机听验，不能仅凭这些测试称音乐已修好。

## 手机听验结果（2026-10-29）

用户扫描最新0.12.13预览码后明确回复：“战斗音乐已恢复，暂停继续也正常。”本项兼容修复已获手机听验通过。证据`.cache/iphone-quick/wechat-formal-20261029/phone-music-acceptance.json`；不扩大为全20关、设备性能或朋友权限验收。体验版配置和朋友授权尚未回读。
