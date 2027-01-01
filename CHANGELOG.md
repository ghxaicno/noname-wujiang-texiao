# 武将特效 · 更新日志（CHANGELOG）

> 本包为 v2.0（正式版）。

## 2.0 —— 正式版（整体修复）

- 版本号：`src/data.js` 的 `FX_VERSION`、`info.json`、`assets.manifest.json` 统一改为 `2.0`；发仓库用的上传包单独编号，不跟着 2.0 走。
- 默认资源开销（H1）：`预加载素材` 默认 `match`（仅参战武将），手机（`touchscreen`）固定 `match`；`贴图闲置释放` 默认开；`性能优化` 默认开；`特效帧率上限` 默认 30（选 `off` 才是「不限」）；设置说明 / 帮助页 / 测试台标注「全部素材 ≈ 1.7 GB 解码贴图」。
- 曹髦进度条（H2）：帧组按组加载（`ensureFrameGroup` 整组一次建 + `frameAtFallback` 缺帧回退，避免刚出现时一闪一闪），不再显示 / 停用 / 结算时释放；火焰循环帧仍常驻 rAF（受「特效帧率上限」约束，默认 30；2.0 一度改成静止走 200ms tick，实测一亮一亮 → 改回）；进度条也受「特效帧率上限」；`stopProgressWatcher` 断开 ResizeObserver 并清缓存；新增 `hideProgressOverlay()` 供结算收尾。
- 缩放坐标（H3）：`halo.js` / `wuyiIcon.js` 改用 `fxFixedRect` / `fxViewSize`（按 `documentZoom` 换算：body 带 transform 时 position:fixed 用的是局部坐标）。
- 帧循环（M1）：页面隐藏 / 失焦时骨骼画布帧循环暂停（`pauseLoop` / `resumeLoop`，回焦续上并顺延 `effectEndAt`）。
- 别名吞掉基础值（M2）：`effectiveScale / effectiveOffset / effectiveAspect / effectiveFlip` 的基础值始终取原素材键，覆盖值才走 `PROGRESS_FOLLOW_KEYS`（`smc_jimie_bar` 的 `scale: 1.3` 生效）。
- 测试台（M3 / M4 / M9 / L2 / L5 / L6）：「试看全部」跳过循环素材 + 12s 兜底超时，最小化时队列暂停；关闭面板 / 停止预览会 `stop()` 两块画布；导入与外部规则表按 schema 校验（白名单 + 类型 + 范围，`hold` 夹到 20s，`presets.slots` 结构校验，出错整包不写）；导出清单从 `FX_CFG` 生成（补上 perf / nativePerf / fpsCap / throttle / fault* / customRules / showAdvanced）；伪素材（进度条 / 光环 / 徽记）不再显示「镜像」按钮；关面板销毁锚点框节点与监听；输入控件内拖选不再拖动面板。
- 停止 / 释放（M5）：`stop()` 清空 `queue` / `queueAnchors` 并取消 `queueWatchdog`；`dispose()` 先取 `assetManager` 再置空并调用 `WEBGL_lose_context`。
- 结算与常驻层（M6 / M7 / M8）：新增 `src/settle.js` 包 `game.over`（先装后拆，与胜利钩反序），撤掉光环 / 武翊徽记 / Spine 循环层、收起进度条遮罩、交还本体 BGM；新增 `src/presence.js` 统一「武将名 + 拥有对应技能 + 未阵亡 + 对局进行中」，龙鳞 / 框粒子 / 寂灭光柱 / 霆威定格 / 武翊徽记按此判定，光环「阵亡后保留」是唯一豁免（仅对局进行中）；`stopBgm()` 交还后清 `savedSrc / savedTime`，关总开关与开「静音背景音」即时交还。
- 规则表（M9）：新增 `validateRuleEntry` / `validateCustomRules` 逐条校验；`texApi.install` 先构造全部规则再原子写入，失败保留旧规则；测试台「保存规则表」先校验再保存并显示真实错误。
- 回放（M10）：势魏延壮誓条显隐并入 `barActiveCheck`（含「忠傲已成功」）并录制；光环 / 武翊徽记的回放分支也走总开关 / 单条开关 / 低配门控。
- 其它（L1 / L3 / L4 / L6）：更新提示精确键查不到时回退主版本号、只在确有内容时写 seen；音量说明改为「相对本体音量」；`data.js` 曹髦阵亡 `duration` 1000 → 2000（经 −1s 后实际停顿 1 秒）；`menuCollapse` 加尾部补扫并只对新增的 `.config` 行扫描；注释里 500ms → 600ms。
- 复核修正（2027-01-01）：进度条受帧率上限时、从 rAF 进来的跳过帧会继续排下一帧（不再掉到 200ms tick 的 ~5fps）；老安装首次加载时把仍等于 1.7 旧默认的 `预加载素材` / `贴图闲置释放` / `性能优化` / `特效帧率上限` 一次性迁到 2.0 新默认（`texfx_v2DefaultsDone`，用户主动改过的其它值不动）；页面隐藏 / 失焦时直接 `pauseLoop()`（不等 `render()`），暂停时长照常顺延 `effectEndAt`；进度条在结算后（`_status.over`，不含回放）不再重画、`progressHandShift` 也一并还原；`texApi.reload` 先构造新规则再撤旧规则（失败时旧规则原样保留）；测试台「特效：开/关」与导入 `enabled=false` / `muteBgm=true` 也会立即交还本体 BGM；曹髦 `dianliang` / `dianliangshan` 播完即释放、另一组火焰帧不再保留；跟随进度条的层（碎裂 / 寂灭光柱）不再单独显示镜像按钮；试看队列的单条兜底超时按素材时长放宽（`cm_zhenwang` 12.8s 不再被 12s 截断）。


## 版本总览

| 版本 | 包 | 体积 / 条目 | 概要 |
| --- | --- | --- | --- |
| 2.0 | 完整包 / 升级包 | 约 127 MB / 430 条目 | 正式版：整体修复（默认成本 / 曹髦进度条 / 缩放坐标 / 常驻层统一 / 结算收尾 / 校验与回放修复）；发仓库的上传包另行编号 |
| 1.3 | 完整包 / 升级包 | 74.3 MB / 155 条目 | 势赵云：手牌区龙鳞 + 武翊杀三配色 + 闪；测试台七模式（层级覆盖） |
| 1.4 | 完整包 / 升级包 | 74.6 MB / 163 条目 | 势赵云框放大 / 框粒子；锚点自适应（手牌区 / 武将框）；比例；六套预设；循环预览；胜利语音补势赵云 |
| 1.5 | 完整包 / 升级包 | 93.6 MB / 219 条目 | 手杀神马超（寂灭 / 霆威 / 驭雳）、手杀神姜维（神霈 / 回天）、指定角色将面锚点、双画布、决进条带合并 |
| 1.6 | 完整包 / 升级包 | 约 109 MB / 414 条目 | 三根进度条、势周瑜雄姿字与技能名、势魏延壮誓 / 忠傲 / 狂骨、手杀曹髦决进 / 道心条、玄司马昭昭凶、势太史慈振锋、谋关羽武圣、光环、测试台九模式、进度条让位设置、胜利语音扩展 |
| 1.7 | 完整包 / 升级包 | 约 109 MB / 414 条目 | 第一代最终版：诊断按钮、帮助页、记录最近触发；四轮打磨 + 简介瘦身。版本号约定：此后每次改动写成 1.7.YYYYMMDDHHMM（改动时间） |
| 1.7.202612242239 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 第三方许可补齐：附 Spine Runtimes 3.6 许可原文（libs/licenses/Spine-3.6.txt）、libs/spine.js 顶部版权注记、README 加「第三方代码与许可」一节；不改玩法 |
| 1.7.202612251332 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 性能优化改成设置项「性能优化（实验）」（默认关）：开启后走省开销写法，画面不变 |
| 1.7.202612251336 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 性能优化项（开关内）再加 8 处：去掉重复 camera.update、原地裁剪/排序、缓存查找与测量、诊断加每帧耗时读数 |
| 1.7.202612251351 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 新增设置项「原生性能」（默认关）：镜像取景框预采样、音效音频复用、预加载拆单套一批 |
| 1.7.202612251357 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 「原生性能」补上：锚点/布局测量 150ms 缓存、画布矩形与尺寸不现读、两块画布共用 rAF、覆盖层限 30fps |
| 1.7.202612251842 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 「原生性能」再加：GL 低延迟上下文、自适应分辨率、起播采样 12→8；诊断加首帧/层数/顶点/开关状态 |
| 1.7.202612251845 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 修：进对局画面全黑——撤回 WebGL 上下文的 desynchronized / powerPreference 选项 |
| 1.7.202612251852 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 「原生性能」补：全静帧跳过重绘（含测试台面板开着时不跳）、进度条 2D 画布只清脏区 |
| 1.7.202612251859 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 新增设置项「精准画布」（锚点层 scissor）；「原生性能」加 antialias 关、颜色兜底降频、进度条并入共享 rAF |
| 1.7.202612251907 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 诊断加「锚点」字段（排雷杀退化全屏）；measureFraming 采样改回固定 12 |
| 1.7.202612251909 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 修：原生性能下 autoRatioCap is not defined（渲染每帧抛错中断） |
| 1.7.202612251915 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 重新划分两个开关：「性能优化（实验）」=不影响画面，「原生性能」=可能影响画面 |
| 1.7.202612251922 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 修：精准画布裁剪框按实际绘制范围算（神马超铁索连环不再被裁没） |
| 1.7.202612251926 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 收尾：诊断只算主画布、测试台实时读数、触发日志带开关与锚点、README 补性能设置说明 |
| 1.7.202612251927 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 修：精准画布 scissor 的 y 坐标多翻一次（神马超霆威连环变透明） |
| 1.7.202612251934 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 「性能优化（实验）」改名「性能优化」；精准画布加 noClip 白名单；dispose 释放 GL；手机默认仅参战武将预载；BGM 音量同步 1s |
| 1.7.202612251944 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 「精准画布」升级：连 canvas 元素本身一起缩到锚点层用到的那块（真裁剪） |
| 1.7.202612251951 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 剩的三项：halo/handfx 事件驱动（2s 兜底）、自适应分辨率阈值设置项、README 精准画布说明 |
| 1.7.202612261109 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 新增 4 个设置项：启用特效（总开关）、同一特效最小间隔（秒）、特效帧率上限；渲染连续出错自动熔断（同一素材连抛 3 帧 → 停播 + 停用该素材，测试台可开回） |
| 1.7.202612261123 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 渲染熔断那一组做成设置项：渲染异常自动停用（开关）、渲染异常连续帧数（1~10，默认 3）、渲染异常间歇警告（开关，默认开） |
| 1.7.202612261128 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 测试台「位置」模式：切过去自动开锚点框，有锚点的素材可以按住红框拖动改 offset（1.0 = 锚点框宽/高）+ 键盘 ←→↑↓ 微调一个步长 |
| 1.7.202612261129 | 完整包 / 升级包 | 约 109 MB / 415 条目 | B2 进度条配置化：三根条的元数据（调参键 / 数字键 / 跟随素材 / 实体边界）集中到 `BAR_TABLE` + `barKey()` / `barTypeOfMedia()`，行为不变 |
| 1.7.202612261133 | 完整包 / 升级包 | 约 109 MB / 415 条目 | B3 规则表降低门槛：`point` / `char` / `media` 可省略（默认 After / 任意角色 / 同名素材键）；测试台加「规则表」外部 JSON 规则表，保存后立刻重装规则技 |
| 1.7.202612261135 | 完整包 / 升级包 | 约 109 MB / 415 条目 | B4 对照脚本沉淀到 `tools\fxcheck\`（纯 Node）：加载 libs/spine.js → 37 个素材逐顶点/颜色快照 → 两份快照逐数值比对；扩展源码没动 |
| 1.7.202612261140 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 设置项重新分组排序：安全 / 特效 / 性能 / 预载与内存 / 声音 / 排查（高级）共 6 组，顺序集中在 `FX_CONFIG_ORDER` 表里；选项名、配置键、行为一律没变 |
| 1.7.202612261145 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 设置项折叠：性能 / 预载与内存 / 排查（高级）三组默认收起，点分组标题展开（▸ / ▾），状态记在 `texfx_showAdvanced` |
| 1.7.202612261151 | 完整包 / 升级包 | 约 109 MB / 415 条目 | C2 通用卡牌特效（骨架）：不绑武将的「卡牌规则」—— `card` / `cardType` / `nature` 筛牌，触发点 使用 / 打出 / 成为目标 / 伤害；不配素材 |
| 1.7.202612261154 | 完整包 / 升级包 | 约 109 MB / 415 条目 | 帮助页新增「设置项说明」一节：按设置页的 6 个分组列出全部 28 个选项的说明（从 `configItems.js` 的 intro 自动生成，改 intro 帮助自动跟着变） |
| 1.7.202612261528 | 完整包 / 升级包 | 约 109 MB / 419 条目 | 新增武将 **谋吕布**（`sb_lvbu`）：无双（② 的 +1 加伤吃上且没被减掉时，敌方受到伤害时播 play1+play2 同播，锚受击者将面）+ 胜利语音；`fillRuleDefaults` 放宽：只写 `events` 不写 `skill` 的规则也认 |
| 1.7.202612261543 | 完整包 / 升级包 | 约 109 MB / 421 条目 | 修：谋吕布无双播了但看不见 —— 同一骨架的两条动画不能拆成两条 FX_MEDIA（共用一份 skeleton，后一条把前一条顶掉）；新增 `tracks` 字段（同骨架多轨道同播），合并成一条 `mlb_wushuang`，去掉 `layer: -1` |
| 1.7.202612261545 | 完整包 / 升级包 | 约 110.8 MB / 426 条目 | 谋吕布无双改成跟神马超雷杀一样**两条素材两套骨架**：`谋吕布_无双1`（play1）+ `谋吕布_无双2`（play2，`follow` 跟随层）；去掉上一版的 `tracks` 方案；密钥 `mlb_wushuang1` / `mlb_wushuang2` |
| 1.7.202612261552 | 完整包 / 升级包 | 约 109.7 MB / 421 条目 | 谋吕布无双改成 **play1 播完接 play2**（`then`，先后播）→ 合回单目录单素材 `mlb_wushuang`；`spine.js` 的 `animSeconds` 把 `then` 那段也算进总时长（不然 effectEndAt 会掐掉续段） |
| 1.7.202612261555 | 完整包 / 升级包 | 约 109.7 MB / 421 条目 | 谋吕布无双**拆两条素材**（`mlb_wushuang1` / `mlb_wushuang2`，同一目录）但仍**先后播**：新增 `after` 字段（播完用 setTimeout 接另一条）；修 `then` 总时长语义（`delay <= 0` 要累加本段） |
| 1.7.202612261602 | 完整包 / 升级包 | 约 109.7 MB / 421 条目 | 谋吕布无双调时机：play2 改到 play1 的 0.633s（`Bomb` 方天画戟劈下去那一下）起（`after: { media, delay: 0.6333 }`）；触发点 `damageEnd` → `damage`（造成伤害时，num 已算完） |
| 1.7.202612261609 | 完整包 / 升级包 | 约 109.7 MB / 421 条目 | 修：`after` 接的那条被排进队列（play1 还在播）→ play2 还是等 play1 播完才起；改成 keepPrevious=true 当场接上（同骨架 → play1 在 0.633s 被顶掉） |
| 1.7.202612261610 | 完整包 / 升级包 | 约 109.7 MB / 421 条目 | 修：谋吕布无双第一帧「全屏闪一下」——锚点那帧还没量到时以前会回退成全屏；改成对局里（有 game.me）这帧直接不画（菜单/测试台仍按全屏预览） |
| 1.7.202612261626 | 完整包 / 升级包 | 约 109.7 MB / 421 条目 | 加诊断：锚点框某一帧突然变大（> 上一帧 2 倍、> 200px）时记一条 `fxWarn`（含素材键 / 大小 / rect / canvas），用来抓「打左边武将闪一下」 |
| 1.7.202612261630 | 完整包 / 升级包 | 约 109.7 MB / 421 条目 | 修「第二下触发出现一帧变大」：`start()` 开播前 `skeleton.setToSetupPose()`（同骨架上一条动画留下的槽位附件会残留叠加）；再加相机缩放突变诊断 |
| 1.7.202612261645 | 完整包 / 升级包 | 约 109.7 MB / 421 条目 | 修「一帧方天画戟变大」真因：`anchor:player` 第一帧量不到本地玩家将面时退回用受击者将面短边（182 vs 137，zoom 1.919→2.558）→ 改成对局里这帧先不画，并把量到的边长记在 `node._fxAnchorSide` 沿用 |
| 1.7.202612261648 | 完整包 / 升级包 | 约 109.7 MB / 421 条目 | **回退 1645** 的锚点边长改法（主人判断不是那个原因）：`anchor:player` 的 side 计算恢复原样 |
| 1.7.202612261650 | 完整包 / 升级包 | 约 109.7 MB / 421 条目 | 加「首帧记录」诊断：每条特效最先 3 帧记 zoom / frame / 附件名+画幅（fxWarn），查「第一刻戟图变大」到底画了什么 |
| 1.7.202612261655 | 完整包 / 升级包 | 约 109.7 MB / 421 条目 | 首帧记录里加锚点明细（锚框大小 / 目标框 / 我框 / `比例` userScale / sx·sy 缩放），对上 mlb_wushuang2 zoom=0.698 那个数从哪来 | > `|
| 1.7.202612261702 | 完整包 / 升级包 | 约 110.7 MB / 426 条目 | 谋吕布无双结构照神马超雷杀：素材拆两目录（谋吕布_无双1 / 无双2）+ `extra` + `follow` + `delay: 0.6333`（顺序仍是 play1 → 劈砍点起 play2）；follow 层调参跟主体走（旧存的 比例 2.20 失效） |
| 1.7.202612261708 | 完整包 / 升级包 | 约 110.7 MB / 426 条目 | 闪的问题解决了 → 删掉排查用的三条诊断警告（锚点框突然变大 / 画面缩放突变 / 首帧记录）和 `_fxAnchorDbg`、`_fxFirstFrames`、`_anchorSizes` |
| 1.7.202612261846 | 完整包 / 升级包 | 约 110.7 MB / 426 条目 | 整理代码：删掉 `media.js` 里已无人用的 `after` 链（无双改走雷杀那套 `extra` + `delay`）；清掉排查期的残留标识符 |
| 1.7.202612262002 | 完整包 / 升级包 | 约 110.8 MB / 427 条目 | 修：谋吕布胜利语音加载失败 —— `audio/victory/谋吕布_胜利.mp3` 缺失（FX_VICTORY 已引用），从素材 vict_831.mp3 补上 |
| 1.7.202612271237 | 完整包 / 升级包 | 约 110.8 MB / 427 条目 | 势赵云改绑本体的新势赵云：`weiz_shizhaoyun`/`weiz_wuyi` → `pot_zhaoyun`/`potwuyi`；视为杀/闪改判 `potwuyi_weijing_backup`；框放大改为「四档摸到 4 后」`gainAfter`（`potwuyi_gaoda`/`potwuyi` 内）；框粒子/handfx 存档键 `potwuyi`；胜利语音 char |
| 1.7.202612271250 | 完整包 / 升级包 | 约 110.8 MB / 427 条目 | 录像回放支持特效（`playEffect` → `game.addVideo("nnTexFx")`，回放 `game.videoContent.nnTexFx` 重演）；README 标注适配本体 1.11.6.2 ～ 1.11.7 |
| 1.7.202612271254 | 完整包 / 升级包 | 约 110.8 MB / 427 条目 | 录像回放再补：特效音效（`conf.audio`，含叠加层，`isAudioOff` 时跳过）与胜利语音（`victory.js`）也记 `game.addVideo("playAudio", …)`；bgm 与常驻轮询层仍不进录像 |
| 1.7.202612271258 | 完整包 / 升级包 | 约 110.8 MB / 427 条目 | 录像回放 A 档：常驻层（龙鳞/框粒子/雄姿字/狂骨字/霆威定格）用 `nnTexFxLayer` 开关事件录进录像（handfx `recordLayer`/`dropLayer`）；回放里 handfx tick 不判条件、结束后停层 |
| 1.7.202612271313 | 完整包 / 升级包 | 约 110.8 MB / 427 条目 | 录像回放修：胜利语音 addVideo 提前到 `game.over` 保存录像之前（之前被吞）；撤掉 1254 的 `playAudio` 音效记录（`playFxLocal` 回放时自己会播 conf.audio/bgm，避免双份）；光柱补 recordLayer；回放暂停特效一起冻（`_status.paused2`）；回放结束只撤循环层不掐一次性动画；README 加「带特效录像需新版扩展」提示 |
| 1.7.202612271321 | 完整包 / 升级包 | 约 110.9 MB / 427 条目 | 录像回放 A/B/C：`fxVideoSpeed()` 让动画播速跟回放加速/减速（`_status.videoDuration`）；handfx 轮询 2000→600ms（常驻层开/关更准）；回放里不节流 + nnTexFx 第 4 项 `triggerIsMe` 补「只播我自己的特效」 |
| 1.7.202612271327 | 完整包 / 升级包 | 约 110.9 MB / 427 条目 | D：回放里 `nnTexFxLayer on` 改 `keepPrevious=false`（跟正常玩一样排队）；F：曹髦向死存魏光环进录像（halo.js `recordHalo` + `nnTexHalo` videoContent + 回放按开/关事件挂/撤） |
| 1.7.202612271332 | 完整包 / 升级包 | 约 110.9 MB / 427 条目 | 修：回放里神马超进度条「带锁版」不出（`locked` 看 `awakenedSkills` 含 jimie，回放里没恢复）→ `readState` 记 `nnTexSmcLocked` 开/关事件，回放用录下的值 |
| 1.7.202612271335 | 完整包 / 升级包 | 约 110.9 MB / 427 条目 | 修：回放里势魏延进度条不消失 —— 判「该不该显示」的 hasSkill（potzhuangshi / tingwei / mbqianlong）回放里是初始技能 → 记 `nnTexBarActive` 开/关事件，回放用录下的值 |
| 1.7.202612271514 | 完整包 / 升级包 | 约 110.9 MB / 432 条目 | 新增势赵云「武翊」阶段徽记（壹/贰/叁/肆）：本地玩家武将牌右上角，`storage.potwuyi` 长度 1→4 换档、从小到大 0.22s 出场；素材 `image/szy_wuyi_icon1..4.png`（png 原像素）；回放记 `nnTexWuyiLevel` |
| 1.7.202612271518 | 完整包 / 升级包 | 约 110.9 MB / 432 条目 | 武翊徽记进测试台：伪素材键 `wuyi_szy`（势赵云组，标签「势赵云武翊徽记」），可调尺寸/位置/比例/层级 + 开关；点它预览「肆」（有对局贴本地武将框，没对局摆屏幕中间） |
| 1.7.202612271546 | 完整包 / 升级包 | 约 110.9 MB / 432 条目 | 整理代码：`videoContent` 六个回放 handler 的两种参数形态拆成 `vcList`/`vcBool` 两个小工具去重；`refreshWuyiIconNow` 接进 rules 的事件驱动刷新（原来导出没被用） |
| 1.7.202612271552 | 完整包 / 升级包 | 约 110.9 MB / 432 条目 | 修：关了/没装扩展时回放带特效录像报错（「游戏出错」）—— 特效 op 改走引擎自带的 `skill` 视频 op（`lib.skill.tex_fx_video.video` 回调）；没装扩展时 `lib.skill.tex_fx_video` 不存在 → `videoContent.skill` 直接跳过。旧自定义 op handler 保留兼容旧录像 |
| 1.7.202612271558 | 完整包 / 升级包 | 约 110.9 MB / 432 条目 | 打磨：把各模块里还写着旧 op 名（nnTexFx*）的注释改成 skill 视频 op → tex_fx_video；README 录像回放段重写；核对无未用 import / 无残留旧 addVideo 录制调用 |
| 1.7.202612271606 | 完整包 / 升级包 | 约 110.9 MB / 432 条目 | 加两处保险：`handTick` 检 `_status.video` true→false → `cleanupAfterVideo()`（停 fxPlayers + 回放标志复位）；`wuyiIcon` 不再自己开 600ms 定时器，改由 handfx 心跳调 `refreshWuyiIconNow()` |
| 1.7.202612280451 | 完整包 / 升级包 | 约 110.9 MB / 432 条目 | 设置项折叠扩到除「特效」外全部五组（安全 / 声音 也默认收起）；适配声明统一为 1.11.6~1.11.7（info.json 简介 / 帮助页 / manifest engine / README） |

## 1.5 —— 手杀神马超 / 手杀神姜维、锚点与双画布

- 手杀神马超：寂灭 / 霆威·铁索连环 / 驭雳·免伤与雷杀受击；霆威定格单帧常驻；雷杀2 跟随雷杀1。
- 手杀神姜维：神霈、回天、回天死亡；回天金边层跟随 replay。
- 锚点：新增 anchor:"player"（按指定角色的将面算框），测试台预览跟随锚点。
- 双画布：将面上 / 将面下各一块画布，同屏互不压层级。
- 手杀曹髦：决进条带合并、删废弃条带层。
- 测试台：按武将分组排序，extra / 跟随层紧跟主体且可单独调参。

## 1.7 —— 第一代最终版

- **版本号约定**：1.7 为第一代最终版；以后每次改动把版本号写成 `1.7.YYYYMMDDHHMM`（改动时间），例如 2026/12/20 20:37 的改动 → `1.7.202612202037`。改版本号要同时改 `src/data.js` 的 FX_VERSION 与 `info.json` 的 version（check.ps1 第 2 项会比对这两处）。
- 新增：测试台「诊断」按钮（版本 / 指纹 / 缺失名单 / 关键设置 / 警告 / 最近触发 一键成文可复制）；菜单 → 其它 → 帮助 → 「武将特效」帮助页；设置项「记录最近触发（排查用）」（默认关，跨局保留最近 20 条）。
- 打磨（不改玩法）：extension.js 清掉拆模块遗留的空段注释并整理缩进；halo.js 去掉只写不读的 haloSlot；audio.js 行尾统一 CRLF；progress.js 恒真表达式；media.js 指纹读取失败后可重试；缺失素材重试时补一次缺失提醒；常量 FX_SMC_FULL 收进 data.js；panel.js 若干缩进对齐与冗余别名；check.ps1 扩到 10 项（新增 §9 换行/行尾空白、§10 包内文档与 tools/docs 同步）。
- 测试台：音频模式加「▶ 试听 / ⏹ 停」（播这条素材的音效 + 背景音接管，不吃静音开关、吃音量设置）；面板位置与最小化状态记在 localStorage，下次打开还原，拖出屏幕会自动夹回可视区。
- 设置新增「只播我自己的特效」（默认关：开了以后只播本地玩家自己触发的特效，AI 武将的技能不放动画）与「全局不透明度（%）」（0~100，默认 100，乘在所有骨骼特效上）；测试台新增「锚点框」开关（红色虚线框标出当前预览素材的锚点元素 + 名字与宽×高）。
- 简介：package.intro 与 info.json 的 intro 由 1358 字压到 401 字，明细搬进帮助页。
- 代码整理（不改行为）：panel.js 两处整块错位的缩进归一（循环预览 / 试看全部 \u00d7105 行；暂停 / 层级 / 比例 / 镜像 几个分支 \u00d7164 行）、configItems.js 的 FX_CONFIG 整块缩进归一（\u00d7234 行）；删掉 42 个「只在本文件用」的多余 export；删掉扩展目录里的工具备份文件夹 backup/ 与 src/backup/。
- 预设解锁（12-20，手机版还要继续打磨）：把**电脑版 / 手机版**从锁定里放开，现在只有「默认」（基准）不可调；电脑版 / 手机版 里点「重置」是还原成内置参数，点「全部重置」也是还原内置。
- 默认预设改为完全不可调（12-20）：「默认」代表原素材本来的样子 —— 去掉原来的例外（prog_* 三条进度条、wy_kuanggu_jdt 碎裂、smc_jimie_bar 寂灭光柱 以前锁定时仍可调），现在整个默认预设一律只读；测试台「全部开启」按钮也补上同样的拦截。
- 手机版修正（12-21）：① 进度条让位时「结束回合」那几个按钮（#control，跟手牌区同一个起始 left）跟着一起右移，不再被进度条盖住；② 向死存魏光环改用武将框头像节点（player.node.avatar）的矩形来定位（手机版 #me 整块比牌大得多，原来量它会甩到别处）（主菜单 / 选项页会不会被它压住，用测试台「层级」调 —— 不另外做拦截）；③ 进度条顶部数字按字形实体（源图 x 3..18）算前进宽度（19 源像素），两位数字（如 99）不再分太开。
- 光环进测试台（12-21）：新增伪素材键 halo_cm（「手杀曹髦光环」，排在曹髦那组最后）；点它会在测试台预览光环（有对局贴本地武将框，没对局摆屏幕中间）；可调 尺寸（倍率）/ 比例（宽高各自）/ 位置（偏移，单位=武将框宽高）/ 层级 / 开关。光环的摆放和层级现在也走 ffective* / layerOverride / isMediaDisabled，跟其它素材同一套。
- 下面几段「打磨轮（版本号仍 1.6）」「1.6 加料」「简介瘦身」都算 1.7 的内容。

## 1.6 —— 三根进度条与新特效

- 三根进度条（只显本地玩家）：手杀神马超 霆竖条（满 6，寂灭后带锁 + 顶部数字）、势魏延 壮誓双列、手杀曹髦 道心剑形条（25/50/75/99 过档闪光 + 99 火焰循环 + 顶部数字）；设置「进度条让位」：
  - 开 → 贴将面右缘（镜像翻转），手牌区按条宽让位；关（默认）→ 手牌区最右端上方。
  - 失去对应技能 / 忠傲结束 / 条被关 / 总开关关 → 条与让位一起还原。
  - 势魏延「狂骨碎裂」与手杀神马超「寂灭光柱」贴条而绘、层级比条高一级，参数跟条走（狂骨碎裂只对本地玩家播）。
- 势周瑜：亮剑、雄姿火 / 水（含三段 BGM）、雄姿艺术字（金 / 红 / 蓝）、技能名特效（炽沄 / 焚涛 / 焰洄）。
- 势魏延：壮誓横幅、忠傲成功 / 失败、狂骨艺术字（成功后常驻）、狂骨发动（成功随机 3 选 1）、狂骨碎裂。
- 手杀曹髦：决进、阵亡、道心剑形进度条；玄司马昭：昭凶；势太史慈：振锋四种将面横幅；谋关羽：武圣横幅。
- 光环：本地玩家手杀曹髦发动决进后，武将牌上方光环常驻（halo watcher）。
- 胜利语音：新增 势太史慈 / 手杀曹髦 / 玄司马昭 / 势赵云 / 手杀神马超 / 手杀神姜维（按已发动形态选）。
- 测试台九模式：调参〔尺寸 / 位置 / 比例 / 层级 / 镜像〕+ 其它〔开关 / 音频 / 暂停 / 胜利〕；配置导出 / 导入补全设置项（含 开启 / 进度条让位）。
- 设置项：渲染分辨率 7 档、预加载素材（默认 全部素材）、贴图闲置释放、保留套数、静音动画音效 / 背景音 / 胜利语音、三项音量、锁定扩展。
- 修复：测试台点进度条条目先停骨骼预览；进度条层级设 ≤0 时光柱 / 碎裂层级正确；卸载清 missingRetryTimer；导出 / 导入补 enabled / handShift。

## 1.3 / 1.4 摘要

- 势赵云：武翊杀三配色（普通 / 雷 / 火）+ 闪；手牌区龙鳞；框放大 / 框粒子（localOnly）；锚点自适应；比例（宽高各自倍率）；六套预设（默认 / 电脑版 / 手机版 / 自定义1~3）；循环预览 / 试看全部；导出 / 导入 / 全部重置。

## 打磨轮（版本号仍 1.6，不改玩法）

- extension.js：清掉拆模块时遗留的空段注释 / 失效注释（配置键、素材表、层级、工具、播放入口等已迁到 src 的段落），换成一行指向对应模块；window.nnTexFx、fxScheduleIdle、onremove、dispose 几处缩进对齐；startHaloWatcher() 从进度条那个 try 里拆出来单独 try（失败提示改成「光环初始化失败」）；两处 ./src/data.js 的 import 合并成一行。
- src/halo.js：删掉只写不读的 haloSlot（两处判断是空操作）。
- src/audio.js：bgmFadeTimer 声明提到文件顶部（原来夹在 fadeInBgm 上面）；syncBgmVolume() 直接复用 bgmTargetVolume()，不再重复算一遍音量。
- src/notice.js：更新提示内容原来只写了 1.3 一条 → 1.4 / 1.5 / 1.6 的提示弹不出来（照旧记已读）。现补上 1.4 / 1.5 / 1.6 三条，NOTICE_REV 2 → 3（装了这个包之后第一次进游戏会再弹一次 1.6 更新提示）。
- 扩展简介（包内 intro）与 README：手杀曹髦「决进（含上下黑条带）」改成「决进」（条带早已并入主体骨架）；设置项清单补齐 音效音量 / 背景音音量 / 闲置时间 / 保留套数 / 特效测试台；README 的模块列表补上 halo。
- 静态卫生：audio / media / rules / settings / spine 五个文件补文件尾换行；panel.js 两处只有空白的行删掉、暂停按钮那行缩进对齐；spine.js 两处「(调试日志已移除)」注释删掉、一处纯空白行删掉；configItems.js 里 fxStyledName 末尾 3 个空行删掉；halo.js / extension.js 里散落的段落注释归位。
- 未动：src/configItems.js 里 FX_CONFIG 那一大块的 2 空格缩进（整块一致，改了只是纯噪声）；check.ps1 的 mods 表；版本号。
## 打磨轮 · 第三轮（版本号仍 1.6，不改玩法）

- src/audio.js：行尾归一成 CRLF —— 这个文件原来只有 fadeOutBgm / startBgm 两个函数那段（第 40~142 行）是 LF，前后都是 CRLF；现在全文 232 行统一 CRLF，全包不再有行尾混用的文件。
- src/panel.js：测试台几处缩进对齐 + 两处小整理 —— 锚点名表 FX_ANCHOR_TAGS 原来夹在 import 之间，挪到所有 import 之后；删掉冗余的 const keys = allKeys（直接用 allKeys）；makeSpan 的点击/触屏回调、标题行的「特效开/关」、导出里的 presetName/fileName、列表行 nameBtn 的回调各自缩进对齐。
- 未动：panel.js 里还有两处「整块深一层」的缩进（循环预览/试看全部那段约 100 行、暂停/层级/比例/镜像/开关那几个分支约 200 行），块内一致、只是整体多一级，重排要整段重写，先留着。
## 1.6 加料：诊断 / 帮助页 / 最近触发（不改既有玩法）

- 测试台「诊断」按钮：把 扩展版本 / 本体版本 / 指纹 / 缓存与缺失（缺失名单最多列 10 个）/ 关键设置（预设·特效开关·进度条让位·特效层级·渲染分辨率·预加载）/ 警告 / 最近触发 拼成文本填进下方文本框，复用现成的「复制」按钮。
- 新增设置项「记录最近触发（排查用）」：默认关；开启后每条规则真正触发时记一行（时间 / 规则 id / 素材键 / 触发者 + 是否本地），环形缓冲留最近 20 条，跨局保留，只在内存里（不写配置、不广播）。测试台底部多一行显示最后一次触发。
- 扩展菜单「帮助」页：主菜单 → 其它 → 帮助 → 武将特效，一页速查（是什么 / 已支持武将 / 测试台怎么用 / 设置项 / 三根进度条 / 常见问题 / 怎么关掉某一条）。
- 扩展简介（package.intro 与 info.json 的 intro）从 1358 字压到 401 字：只留 素材来源 / 内容一句话 / 九位武将名字 / 「详细说明」指向 主菜单 → 其它 → 帮助 → 「武将特效」/ 适配版本；原来那份长长的武将特效明细 + 进度条 + 设置 + 测试台说明整段搬进了帮助页。
- 没动：任何触发时机、播放队列、进度条绘制、测试台九模式交互、导出/导入白名单。

## 1.7.202612242239 —— 第三方许可补齐（不改玩法）

- 新增 `libs/licenses/Spine-3.6.txt`：Spine Runtimes 3.6（spine-ts，Esoteric Software）的许可原文（Spine Runtimes Software License v2.5），随包附带；源码或二进制再分发必须带这份文本。
- `libs/spine.js` 顶部加两行版权 / 许可注记（不动代码逻辑）。
- README 新增「第三方代码与许可」一节：写明 `libs/spine.js` 的出处、许可与限制，并注明本扩展自身的代码与它分开、附声明不等于取得授权。
- 版本号按约定写成 1.7.202612242239（`src/data.js` 的 FX_VERSION 与 `info.json` 的 version 同步）；安装说明里的完整包文件名跟着改。

## 1.7.202612251332 —— 性能优化改成设置项（默认关，不改玩法）

- 新增设置项「性能优化（实验）」（设置 → 扩展 → 武将特效 → 性能），默认**关**：关着时代码跟优化前完全一样。
- 开启后启用这 5 处省开销写法（画面/数值不变）：
  - 取景框：`batcher.draw` 的顶点扫描只在「没有预采样取景框的层」才做（`boundsWanted`）；
  - 补间求值 `fxTweenValue` 走不建数组/闭包的快速路径（`fxTweenFast`），字段名用字符串传；
  - `node.fxFrame` 复用同一个对象；
  - 同一帧多个锚点层共用一次 `canvas.getBoundingClientRect` / 本地武将框矩形；
  - `texFixColor` 直接查 `.r/.g/.b`，不建 `["r","g","b"]` 数组。
- 其他不变（开关默认关，不影响现有表现）。

## 1.7.202612251336 —— 性能优化项再加 8 处（仍归「性能优化（实验）」开关，默认关）

- 诊断文本多一行：每帧耗时（最近 / 平均 / 峰值 / 帧数）+ 性能优化开关状态（测量与开关无关，开着关着都能看）。
- 开关开启后新增：
  1. 分支里那 5 处 `scene.camera.update()` 不再白调（`SceneRenderer.begin()` 里还会再调一次）；
  2. `layerSig` 改成数组逐项比较（不再每帧 `map().join(",")`）；
  3. 节点裁剪 / 排序原地做（不再每帧 `filter()` / `slice().sort()` 新建数组）；
  4. `findAnimation`（framingKey / pingpong）按层缓存；
  5. `fxOpacityScale()` 每帧只读一次（原来是每层每帧一次）；
  6. 画布尺寸用 `ResizeObserver` 缓存（不再每帧读 `clientWidth` / `clientHeight`）；
  7. `progressBarBox()`（锚在进度条上的层）同帧只算一次；
  8. 锚点元素自己的 `getBoundingClientRect()` 同帧按元素复用。
- 关着时这些路径都不走（跟原来一样）。

## 1.7.202612251351 —— 新增设置项「原生性能」（默认关）

- 新增设置项「原生性能」（设置 → 扩展 → 武将特效 → 性能），默认**关**；开启后（配合「性能优化（实验）」更佳）：
  1. 预加载/预热时把**镜像**那一份取景框也量好（`measureFraming` 两种 flip 都缓存）→ 起播时不用当场采样 12 帧（镜像素材也能吃到）。
  2. 音效 Audio 复用池（`audioFromPool` / `warmAudio`）：预加载时就把 `Audio` 建好；每次播放复用同一个元素并归零时间，不再每次 `new Audio` 重新解码。
  3. 预加载队列每批从 2 套降为 1 套（更细的空闲切片，开局更不占主线程）。
- 关着时三条都不走（与原来一致）。

## 1.7.202612251357 —— 「原生性能」补上布局缓存 + rAF 合并（对局卡顿）

- 根因：对局里游戏 DOM 每帧都在变，而我们每帧读布局（`layoutBox` 走 offsetParent 链 / `getBoundingClientRect` / `clientWidth`）会强制浏览器同步回流；测试台页面是静的，所以“测试台不卡、进对局就卡”。
- 都挂在设置项「原生性能」下（默认关）：
  1. `progress.js`：`anchorOf()` 结果 150ms 缓存（原来曹髦条常驻 rAF 每帧现测）；覆盖层画布尺寸用 `ResizeObserver` 缓存（不再每帧 `clientWidth`）；覆盖层绘制限到 ~30fps。
  2. `spine.js`：`canvasRect` 不再每帧 `getBoundingClientRect`（画布 fixed 0,0 → 用 `ResizeObserver` 的 viewW/viewH 拼）；`anchorElement()`（含 handAvatar / progressBar 的布局量测）与元素矩形各加 150ms TTL 缓存；`clientWidth/Height` 在「原生性能」下也走缓存。
  3. 两块画布（主画布 / 低层画布）共用一个 rAF 调度（`sharedTick / sharedAdd / sharedRemove`），不再各自 `requestAnimationFrame`。

## 1.7.202612251842 —— 「原生性能」再加几项（GL 选项 / 自适应分辨率 / 诊断读数）

- 设置项「原生性能」开启后：
  1. 画布 WebGL 上下文加 `desynchronized: true`（低延迟合成）+ `powerPreference: "high-performance"`（双显卡优先独显）。
  2. 自适应分辨率：每 1.5 秒按滚动平均帧耗时判断 —— 平均 > 12ms 自动降一档（上限依次 1.5 → 1.25 → 1.0 → 0.85），连续 4 次平均 < 5ms 再慢慢升回（最多回到「原生」）。只在「渲染分辨率」没被手动设成更低上限时生效。
  3. `measureFraming` 采样从 12 帧降到 8 帧（起播那次开销少 1/3）。
- 诊断（测试台「诊断」按钮）那行改为：每帧 ms ｜ 性能优化 开/关 ｜ 原生性能 开/关 ｜ 首帧 ms ｜ N 层 M 顶点。
- 本次没做：进度条 2D 画布的「只清脏区」、全静帧跳过重绘（两个都还要再评估）。

## 1.7.202612251845 —— 修复：开启「原生性能」后进对局画面全黑

- 原因：上一版给 WebGL 上下文加了 `desynchronized: true`（和 `powerPreference`）。desynchronized 画布在 Electron/Chromium 上会绕过正常合成路径，和 `alpha: true` 叠加时整块画布变成不透明黑 —— 我们的画布是铺满全屏的浮层，于是整屏全黑。
- 处理：把这两个上下文选项撤掉，恢复成 `{ alpha: true, premultipliedAlpha: false }`；「原生性能」其余项（布局缓存、rAF 合并、自适应分辨率、采样 8 帧、诊断读数）保留。

## 1.7.202612251852 —— 「原生性能」补：全静帧跳过重绘 + 进度条脏区清屏

- 全静帧跳过重绘（「原生性能」下）：holdAt 定格 / 静态骨架 / 非循环播完的层，如果整帧所有层都静止且没有补间（`fadeTo/moveTo/scaleTo/rotateTo`），这一帧只推进计时（`stopAt` / 自动收场）不再 `clear + apply + updateWorldTransform + draw`，画布保留上一帧内容。
  - 测试台面板开着时不跳（`fxSetPanelOpen` 由 `panel.js` 的 open/close 置位），保证实时调参每帧生效。
  - 画布尺寸变了的那一帧也不跳。
- 进度条 2D 画布只清脏区（「原生性能」下）：以前每次绘制都 `clearRect(0, 0, 全屏)`；现在记录上一帧画过的区域（条 / 按钮 / 数字，各带 48px 或 15% 的余量）只清那块，第一次显示 / `clearOverlay` 时仍整屏清。

## 1.7.202612251859 —— 新增设置项「精准画布」+「原生性能」再补三项

- **新设置项「精准画布」**（设置 → 扩展 → 武将特效 → 性能，默认关）：锚在将面 / 手牌区 / 进度条上的层，绘制时用 `gl.scissor` 限到「锚点框（含放大余量，取 max(框, 框×scale×aspect)/2 + 16px）」那一块，其余区域不参与光栅化；全屏层不受影响。不裁剪画布本身（坐标/相机完全不动）。
- **「原生性能」再补三项**：
  1. WebGL `antialias: false`（贴图 alpha 边缘为主，几何锯齿基本看不出）；
  2. `texFixColor` 颜色兜底扫描从每帧降为每 30 帧一次；
  3. 进度条覆盖层的 `rafLoop` 并进共享 rAF 调度（`settings.js` 里统一 `fxSharedAdd / fxSharedRemove`，主/低层画布和进度条现在总共一个 rAF）。

## 1.7.202612251907 —— 诊断加「锚点」字段 + 采样固定 12

- 测试台「诊断」那行末尾加 `｜ 锚点 <状态>`：`缺:smc_leisha1:player` 表示锚点元素没取到（会退回全屏）、`有:smc_leisha1:player:300x300@640,360/1920x1080|p3` 表示取到了（后面是锚点框尺寸 / 中心 / 画布尺寸 / 锚点角色 id）。用于排查「原生性能开着时神马超雷杀退化全屏」。
- `measureFraming` 采样改回固定 12 帧（之前「原生性能」下 8 帧：采样太少可能漏掉动画中途的峰值帧 → 取景框偏小）。

## 1.7.202612251909 —— 修复：原生性能下渲染抛 ReferenceError（autoRatioCap is not defined）

- 原因：上一轮把共享 rAF 调度从 `spine.js` 搬到 `settings.js` 时，顺手删的那段连同紧挨着的「自适应分辨率」块（`AUTO_RATIO_CAPS` / `autoRatioCap` / `autoPerfTune`）一起删掉了 → 「原生性能」开着时 `render()` 每帧在 `const cap = … autoRatioCap …` 处抛 ReferenceError（被共享调度的 try/catch 吞掉，只打印「渲染回调失败：autoRatioCap is not defined」）→ 渲染整帧中断，神马超雷杀等特效显示异常（盖背景）。
- 处理：把自适应分辨率块补回 `spine.js`（位置在 `export class SpinePlayer {` 之前）。其余不变（诊断「锚点」字段、采样 12 帧都保留）。

## 1.7.202612251915 —— 两个开关重新分家：「性能优化（实验）」= 不影响画面，「原生性能」= 可能影响画面

- 移进 **「性能优化（实验）」**（画面不变、纯省开销）：
  1. 预加载时预热镜像取景框 + 音效 Audio 复用池 + 预加载拆单套一批；
  2. 共享 rAF 调度（主画布 / 低层画布 / 进度条覆盖层共用一个 rAF）；
  3. 画布尺寸缓存（`viewWidth / viewHeight` 用 `ResizeObserver`、`canvasRect` 用缓存尺寸拼）；进度条覆盖层尺寸缓存；
  4. 全静帧跳过重绘（定格 / 静态骨架 / 播完停帧）；
  5. 进度条 2D 画布只清脏区。
- 留在 **「原生性能」**（可能影响画面）：
  1. 锚点 / 元素矩形 150ms 缓存（进度条 `anchorOf`、spine `anchorElement` / `elementRectCached`）→ 位置最多慢 0.15s；
  2. 进度条覆盖层限 ~30fps；
  3. 自适应分辨率（按每帧 ms 自动降/升一档）；
  4. `antialias: false`（关 MSAA）；
  5. `texFixColor` 兜底从每帧降为每 30 帧一次。
- 两个设置项的说明文字也改成了新的口径（性能优化：「不影响画面的纯省开销优化」；原生性能：「可能影响画面（位置/帧率/清晰度）的激进优化」）。

## 1.7.202612251922 —— 修复：精准画布把超出锚点框的效果裁掉（神马超铁索连环变透明）

- 原因：scissor 框原来按「锚点框 × scale × aspect」算，cover 模式下宽图 / 高图溢出锚点框的部分（如神马超铁索连环是宽图，横着铺出去）会被裁掉，看着像透明/没了。
- 处理：裁剪框改成按**实际绘制范围**算：cover/contain/width 用 `frameSize / camera.zoom × |aspect|`，stretch 用 `锚点框 × scale × |aspect|`；带旋转（angle/rotateTo）时按两者的大者取方框；再和锚点框取 max 并留 16px 余量。

## 1.7.202612251926 —— 收尾四项（诊断 / 测试台 / 触发日志 / README）

1. 诊断的帧统计（每帧 ms、首帧、层数、顶点）**只算主画布**：`spinePlayer.isPrimary = true`，低层画布的渲染不再把帧数算双份 / 把 `last` 冲掉。
2. 测试台面板开着时，顶部「当前层」那行**每 250ms 实时刷新**，顺带显示：每帧 ms、峰值、首帧、层数 / 顶点、锚点。
3. 触发日志每条后面带上当时的开关和锚点状态：`｜ 优化开/原生关/精准关 ｜ 锚点 ok:smc_leisha1:player:300x300@…`。
4. README 设置项表补上「性能优化（实验）」「原生性能」「精准画布」三行说明。

## 1.7.202612251927 —— 修复：精准画布 scissor 的 y 坐标多翻了一次

- 原因：`targetY`（= `acy + moveY * ah`）本来就是 GL 坐标（`acy = (canvasRect.bottom - rect.bottom) * syr + ah/2` 已经是从底边算起的），scissor 那里又做了一次 `height - boxY - boxH` → 裁剪框落到了上下镜像的位置，特效被裁得只剩一条或全没了（神马超霆威连环、其它锚点层都受影响）。
- 处理：`scissorBox = { x: boxX, y: boxY, w: boxW, h: boxH }`，不再翻转 y。

## 1.7.202612251934 —— 「性能优化（实验）」转正 + 内存 / 默认值 / 小项

- 「性能优化（实验）」正式改名「**性能优化**」（设置项名、两个开关说明里互指、README 同步）。
- 「精准画布」加**素材级白名单**：FX_MEDIA 里给某条素材写 `noClip: true` → 该素材不参与 scissor 裁剪（万一再有宽图被裁，可按素材单独关）。
- 内存：`SpinePlayer.dispose()` 里调 `assetManager.dispose()` 释放 GL 纹理 / 程序（原来只清 JS 侧的 Map）。
- 预加载默认按机型：设置没选时，`lib.config.touchscreen` 默认「仅参战武将」，电脑仍默认「全部」。
- BGM 音量同步轮询 300ms → 1000ms（跟随音量滑块慢 1 秒，无感）。

## 1.7.202612251944 —— 「精准画布」升级：连 canvas 元素一起裁（真裁剪画布）

- 开着「精准画布」时，除了 `gl.scissor`，现在还会把 **canvas 元素本身**（`style.left/top/width/height`）缩到「本帧所有在播锚点层 scissor 并集」那一块：并集在帧尾算出，下一帧应用；自动 clamp 到视口。合成面积也跟着变小（手机收益最大）。
- 只要有任意一层是全屏 / 锚点没取到 / 标了 `noClip`，那一帧就恢复整屏画布（不裁）。
- 配套改动：`frameCanvasRect` 不再假设 left/top=0（用裁剪框自己的视口坐标）；裁剪激活时 `viewWidth/viewHeight` 用裁剪框尺寸；`stop()` 复位裁剪；裁剪框变化会重设 canvas 缓冲尺寸（顺带清屏）。
- 风险提示：这是「精准画布」开关下的功能，出问题关掉开关就回整屏画布。

## 1.7.202612251951 —— 最后三项：事件驱动轮询 / 自适应分辨率阈值设置 / README

1. **halo / handfx 改成「事件驱动 + 2s 低频兜底」**：新增 `refreshHaloNow()` / `refreshHandFxNow()`，任意规则触发时（`rules.js` 的 content 开头）立刻刷一次，不再等 500ms 轮询；两个 `setInterval` 从 500ms 放到 2000ms 只当兜底。
2. **新增设置项「自适应分辨率阈值（ms）」**（默认 12，6~40）：就是「原生性能」里自适应分辨率的下降阈值（原来硬编码 12）；回升条件改为「连续 4 次低于阈值的 40%」。
3. README 的「精准画布」那行补上「并把 canvas 元素本身也缩到那块（真裁剪）；有全屏层 / 锚点缺 / noClip 就回整屏」，并新增自适应分辨率阈值一行。

## 1.7.202612252008 —— 打磨：注释里「性能优化（实验）」改叫「性能优化」（仅注释）

- settings.js 的 fxPerfOn 注释同步新名字（代码无行为变化）。

## 1.7.202612261109 —— 四个新设置项 + 渲染出错自动熔断

1. **设置项「启用特效（总开关）」**（默认开，配置键 `extension_武将特效_开启`）：跟测试台「其它 → 特效：开/关」写同一个键，设置页和新测试台按钮联动；关掉后骨骼特效 / 进度条 / 光环 / 胜利语音都不播，测试台预览仍能看。
2. **设置项「同一特效最小间隔（秒）」**（0~60，默认 0 = 不限）：`media.js` 的 `playFxLocal()` 里按素材键记「上次触发时间」，距上次不足这个秒数就整条跳过（叠加层跟着一起跳，不进队列）；手牌区龙鳞 / 框粒子这类常驻层不走这里，不受影响。被丢弃的触发在开了「记录最近触发」时记一条日志。测试台预览 / 进度条 / 光环 / 胜利语音也不受影响。
3. **设置项「特效帧率上限」**（不限（默认）/ 60 / 45 / 30）：`render()` 入口按上一帧的实际绘制时间算间隔，没到就跳过这一帧（只限骨骼画布），进度条 / 光环不管；自适应分辨率看的仍是单帧渲染耗时，所以限帧不会把分辨率带偏。
4. **渲染连续出错自动熔断**：`render()` 拆成 `render()`（外层：帧率上限 + try/catch）+ `frame()`（原渲染主体）+ `scheduleNextFrame()`。同一素材**连续 3 帧**抛错 → 停掉这次播放 + 写进新的熔断表 `texfx_faultDisabled` 持久停用该素材（**不受「默认」预设锁定影响**，默认预设下也生效）+ 一条含素材键与首条错误信息的警告 + 触发日志。`isMediaDisabled()` 现在同时看预设禁用表和熔断表；测试台里点那条的「已关闭」/ 「全部开启」会把熔断一起清掉（`clearAllMediaFaults()`）。中间成功一帧就清零计数。

## 1.7.202612261123 —— 渲染熔断做成设置项（3 个）

1. **渲染异常自动停用**（默认开，`extension_武将特效_渲染异常自动停用`）：关掉后不再停用素材，只记警告、播放继续。
2. **渲染异常连续帧数**（默认 3，1~10，`extension_武将特效_渲染异常连续帧数`）：连续抛错到这么多帧才熔断；中间成功一帧就清零。填 1 = 错一次就停。
3. **渲染异常间歇警告**（默认开，`extension_武将特效_渲染异常间歇警告`）：没到阈值时也写一条警告，同一素材每分钟最多一条（`warnFrameError()`，免得间歇出错完全静默）；关掉就只剩「真到阈值」那一下的警告。

## 1.7.202612261128 —— B1 测试台「位置」模式：拖锚点框调位置

- 切到「位置」模式时**自动打开锚点框**（`setAnchorFrameOn(true)`，按钮状态一起同步；手动点「锚点框：关」仍可关掉，切走模式不会强行关）。
- 锚点框从 `pointer-events:none` 变成可抓把手（仅限：位置模式 + 素材有锚点、非全屏 + 当前预设可调）：`mousedown` / `touchstart` → `window` 上跟 `mousemove` / `touchmove`，松手 `mouseup` / `touchend` 收尾。
- 换算：`offsetX += dx / 锚点框宽`、`offsetY -= dy / 锚点框高`（1.0 = 锚点框的宽 / 高，与 ± 按钮同一套 `saveOffset`）。写入节流 60ms，松手补一次最终值。
- 全屏锚点（默认 anchor=screen，占多数）不可拖 —— 它们的框是整个屏幕，变可抓会盖住面板。仍用 ←→↑↓ / 步长按钮。
- 键盘：面板打开 + 位置模式 + 有当前预览素材时，←→↑↓ 一次 = 当前 `positionStep`（0.01 / 0.05）；搜索框等输入控件聚焦时不抢键。关闭面板时 `removeEventListener`。
- 顺手：`hideAnchorFrame()` 与「框变不可拖」都会 `anchorFrameDragEnd()`（避免拖到一半框被藏掉还挂着 window 监听）。

## 1.7.202612261129 —— B2 进度条配置化（纯重构，行为不变）

- 新增 `BAR_TABLE`（`src/progress.js`）：三根条的元数据集中一处 —— `key`（调参伪键）、`numKey`（条顶数字的调参键，势魏延没有就空串）、`mediaKey`（跟随这根条的 spine 素材：碎裂 / 寂灭光柱）、以及原来 `BAR_CONTENT` 的素材实体边界 `fw/fh/x0/x1/y0/y1/ox0`。
- 新增 `barKey(type)` / `barTypeOfMedia(mediaKey)` 两个查表函数，替掉：
  - 三处 `state.type === "smc" ? "prog_smc" : …` 三元；
  - `BAR_TYPE_OF_MEDIA` 常量（改成从表里按 mediaKey 反查，空串先返回 null）；
  - `"prog_" + type`（`progressBarZ` 里改用 `barKey(type)`）；
  - `previewBox` 里写死的三套宽高比（改成 `BAR_TABLE[type].fw / fh`，数值一致）；
  - 两处 `drawCountDigits` 的数字调参键字面量（改成 `BAR_TABLE.smc.numKey` / `BAR_TABLE.caomao.numKey`）。
- `BAR_CONTENT` 名字取消（改成 `BAR_TABLE`），两处 `const c = BAR_CONTENT[...]` 跟着改。绘制函数（drawSmc / drawWeiyan / drawCaomao）、锚点适配、让位、数字位置一律没动。

## 1.7.202612261133 —— B3 规则表降低门槛

- `src/rules.js` 新增 `fillRuleDefaults()` / `readCustomRuleList()` / `activeRules()`（导出）：
  - **简化写法**：`point` 省略 = `After`（有 `events` 的规则不动它）；`char` 省略或写成字符串 = 任意角色 / 单元素数组；`media` 省略 → 若 `FX_MEDIA[skill]` 存在就取它，否则这条规则跳过（`option` / `stopBgm` / `refresh` 这类本来就不带 media 的规则照旧，不会被当成漏写）。
  - **外部规则表**：`lib.config[texfx_customRules]` 存一段 JSON 数组，跟 `FX_RULES` 合并；只保留白名单字段（`CUSTOM_RULE_FIELDS`，没有函数类字段）；重复的规则 id（含内置的）跳过并 `fxWarn`；JSON 不合法 / 不是数组 / 某条缺 `skill` 都会记警告而不是静默失败。
- `extension.js`：`texApi.install` 与 `collectPreloadKeys` 都改成遍历 `activeRules()`；新增 `texApi.reload()`（先 `uninstallRule` 掉已装的规则技，再 `install()` 一遍）并挂到 `window.nnTexFx.reloadRules()`。
- `src/panel.js`：搜索行加「规则表」（把当前 `texfx_customRules` 填进下面的文本框 + 显示字段说明）和「保存规则表」（校验必须是 JSON 数组 → `saveConfig` → 调 `nnTexFx.reloadRules()` 立刻生效）。
- `src/settings.js`：新增配置键 `FX_CFG.customRules = "texfx_customRules"`。
- 行为不变：内置 27 条规则补齐默认值后 id / 触发点 / 素材全跟原来一致（只改写法来源）。

## 1.7.202612261135 —— B4 对照脚本沉淀（扩展源码没动，只加 tools）

- 新增 `tools\fxcheck\`（纯 Node，无依赖）：
  - `spinelib.mjs`：`vm` 沙箱加载 `libs/spine.js`（spine-ts 3.6），最小桩只给 `document.createElement`；`pngSize()` 读 PNG 头取宽高；`round3()` 数值归一到 3 位小数（顺手把 -0 归成 0）。
  - `fxdump.mjs`：遍历 `animation/` 每个目录 → `TextureAtlas` + `SkeletonJson` / `SkeletonBinary` → 每条动画采 N 帧（新建 Skeleton + AnimationState，`setAnimation/update/apply/updateWorldTransform`）→ 逐槽位 `computeWorldVertices`（Region 用 `(slot.bone, v, 0, 2)`，Mesh 用 `(slot, 0, worldVerticesLength, v, 0, 2)`）+ `slot.color` → 快照 JSON。
  - `fxcompare.mjs`：递归比对两份快照（数值容差默认 0.001），报差异路径，退出码 0/1/2。
  - `README.md`：用法 + 「能测到什么 / 测不到什么」。
- 实跑结果（1.7 现装的那份）：37 个素材、0 跳过、0 出错；`--samples 3` 时 233,860 个数、快照 1.9 MB；同一份代码连跑两次 `fxcompare` = 0 差异（确定性 OK）；故意改一个顶点 +0.5 能被报出来（路径精确到 `snapshot.assets.势赵云_杀.animations.play.frames[1].slots[0].v[0]`）。
- 局限（写进 README 了）：不模拟 SkeletonClipping（裁剪面积没算）、颜色只取 `slot.color`、缺贴图时 UV 不准、渲染层不在里面。

## 1.7.202612261140 —— 设置项重新分组排序（只动顺序，不动行为）

- `src/configItems.js`：原来的 `FX_CONFIG` 对象字面量改名 `FX_ITEMS`（只定义），新增 `FX_CONFIG_ORDER` 顺序表 + 按表组装的 `FX_CONFIG`（导出的还是那个对象，键顺序 = 设置页顺序）。以后加 / 拆组只改这张表，不用挪上面的字面量。
- 新分组（6 组，34 项）：
  1. **安全**：锁定扩展（防误删）
  2. **特效**：启用特效（总开关）、特效测试台、只播我自己的特效、同一特效最小间隔、特效层级、全局不透明度、进度条让位
  3. **性能**：性能优化、原生性能、自适应分辨率阈值、渲染分辨率、特效帧率上限、精准画布
  4. **预载与内存**（新组）：预加载素材、贴图闲置释放、闲置时间、保留套数
  5. **声音**：静音动画音效、静音背景音、静音胜利语音、音效音量、胜利语音音量、背景音音量
  6. **排查（高级）**（新组）：记录最近触发、渲染异常自动停用、渲染异常连续帧数、渲染异常间歇警告
- 新增两个分组标题：`分组预载`（预载与内存，`#d6f5e3`）、`分组排查`（排查（高级），`#ffe0cc`）。
- 选项名、配置键（`extension_武将特效_*` / `texfx_*`）、默认值、行为**一个都没改**；README 的设置项表跟着换成新顺序，帮助页的设置项说明也按新分组重写。

## 1.7.202612261145 —— 设置项折叠（三组默认收起，点标题展开）

- 新增模块 `src/menuCollapse.js`：`groupExpanded(groupId)` / `toggleGroup(groupId)` / `applyMenuCollapse()` / `installMenuCollapse()` / `uninstallMenuCollapse()`。
  - 引擎把设置项一行行平铺、没有分组容器 → 按 `configItems.js` 打的标记折叠：可折叠标题带 `__fxGroupToggle`，该组里的选项带 `__fxGroup`（引擎 `get.copy` 会把这两个自定义字段一起拷到运行时 config 上，跟防误删用的 `__texDeleteItem` 一个路子）。
  - 引擎追加的「删除此扩展 / 作者 / 简介」行没有这些标记，不会被误藏（所以没用「按 DOM 顺序归组」那种写法）。
  - 点标题：`toggleGroup()` 翻转 `lib.config[texfx_showAdvanced][组名]` → `saveConfig` → `applyMenuCollapse()`；标题尾巴上用 span 标「▸ 点击展开 / ▾ 点击收起」。
  - 设置页每次进都会重建行 → `MutationObserver`（childList + subtree，250ms 节流）兜住；`extension.js` 在 precontent / arenaReady 各调一次 `installMenuCollapse()`，onremove 调 `uninstallMenuCollapse()`。
- `src/configItems.js`：`fxGroupTitle()` 返回对象加 `__fxGroupTitle: true`；新增 `fxGroupTitleToggle(text, color)`（去掉 `nopointer` 让引擎加 `pointerspan`，`onclick` 调 `toggleGroup` 并 `return false`）；分组性能 / 分组预载 / 分组排查 三行改用 `fxGroupTitleToggle`；`FX_CONFIG` 装完后按 `FX_CONFIG_ORDER` 走一遍给三组里的选项打 `__fxGroup`。
- `src/settings.js`：新增配置键 `FX_CFG.showAdvanced = "texfx_showAdvanced"`（`{ 组名: true }`，记住展开状态）。
- 选项名 / 配置键 / 默认值 / 行为不变；README 的设置项一章开头加了一段折叠说明。

## 1.7.202612261151 —— C2 通用卡牌特效（骨架，不配素材）

- `src/rules.js`：
  - 新增 `isCardRule(rule)`：写了 `card` / `cardType` / `nature` 任意一个就算「卡牌规则」。
  - `fillRuleDefaults()`：卡牌规则**可以不写 `skill`**；省略 `point` 时卡牌规则默认 `useCard`（老规则仍是 `After`）；`card` 自动归一成数组；`media` 省略时只有 `skill` 同名素材键能兜（卡牌规则必须自己写 `media`，否则跳过并警告）。
  - `ruleSkillId()`：卡牌规则 → `tex_fx_card_<第一个牌名 | cardType | nature>[_<武将>]_<事件>`。
  - `ruleTriggerName()`：没有 `skill` 时 `point` 直接当引擎事件名（`useCard` / `respond` / `useCardToPlayered` / `damageEnd` / `damageBefore` …）。
  - `buildRuleSkill().filter`：加卡牌条件（多个是「且」）—— `card` 看 `event.card.name`、`cardType` 看 `event.card.type`、`nature` 走 `matchNature()`（`card.hasNature` → `event.hasNature` → 拆 `nature` 字符串）；没有 `event.card` 时按不匹配处理。
  - `CUSTOM_RULE_FIELDS` 白名单加 `card` / `cardType` / `nature`（外部 JSON 规则表能写卡牌规则）。
  - `FX_RULES` 末尾补了 4 条卡牌规则的写法示例（注释）。
- `extension.js`：装规则技的循环不再要求 `rule.skill`（原来 `if (!rule || !rule.skill) continue;` 会把卡牌规则全跳过），素材缺失警告改成打印 `ruleSkillId(rule)`。
- 行为不变：内置 27 条规则 id / 触发点 / 素材跟改之前完全一致。
- 验证：拿真 `rules.js` + 打桩依赖跑了 25 条断言（在 `_work\tmp\fxrun`，不进包）—— 内置 27 条 id 不变、外部 7 条里 6 条可用（1 条缺 media 被跳过并警告）、四种卡牌 id、`useCard`/`respond`/`damageEnd`+`role:"source"` 的触发角色、`card`/`cardType`/`nature`/`char` 的 filter 命中与不命中、无 `event.card` 时不命中 —— 全过。
- 未做：素材（没有通用卡牌素材，只做骨架）；C1 联机。

## 1.7.202612261154 —— 帮助页加「设置项说明」一节

- `src/configItems.js` 新增导出 `fxSettingsHelp()`：按 `FX_CONFIG_ORDER` 的顺序，分组标题 + 每个选项的**名称**（去标签的纯文本）和它的 `intro`（就是设置页里点开那一行的小框内容）拼成一段 HTML。**一份来源**：以后改选项的 `intro`，帮助页自动跟着变，不用另外抄。
- `extension.js`：`help.武将特效` 里在「常见问题」之后拼上 `fxSettingsHelp()`；「设置项」那一行改成「（性能 / 预载与内存 / 排查（高级）三组默认收起，点分组标题展开；每项的详细说明都在本页最后『设置项说明』那一节）」。
- 设置项里的 `intro` 一个字没动（帮助和 intro 是同一份内容，两处都能看）。
- 验证：拿真 `configItems.js` + 打桩依赖（`_work\tmp\fxrun`，不进包）调 `fxSettingsHelp()` —— 输出 15,305 字符 HTML，6 个分组标题齐全且顺序对，28 个选项名一个不缺，没有 `undefined`。
- 顺手确认：扩展的 `package.card.card` 是空的（本扩展不含卡牌），写入时那条「卡牌静态提示未能完整检查」的警告与本次改动无关，没有可修项。

## 1.7.202612261528 —— 新增武将 谋吕布（无双 + 胜利语音）

- **素材**（从 `素材\01_交付\谋吕布_素材` 拷进扩展）：
  - `animation\谋吕布_无双\`：`谋吕布_无双.atlas`（内部两处页名改成 `谋吕布_无双_1.png` / `谋吕布_无双_2.png`）、`谋吕布_无双.skel` + `谋吕布_无双.json`（两个都放，`skelType: "skel"`）、两张贴图 `谋吕布_无双_1.png` / `谋吕布_无双_2.png`。
  - `audio\victory\谋吕布_胜利.mp3`（源 `vict_831.mp3`）。
- **FX_MEDIA 两条**（同一骨架的两个动画同播）：
  - `mlb_wushuang`：`dir: 谋吕布_无双`, `action: "play1"`, `skelType: "skel"`, `fit: "cover"`, `scale: 1`, `duration: 1000`, `extra: "mlb_wushuang_b"`, `anchor: "player"`, `layer: -1`, `disableMask: false`
  - `mlb_wushuang_b`：`action: "play2"`, `framingAction: "play1"`, `follow: "mlb_wushuang"`（跟随层，取景框统一用 play1 免得缩放跑偏）
  - `FX_MEDIA_GROUPS` 加「谋吕布」组、`FX_MEDIA_ORDER` / `FX_MEDIA_LABELS`（谋吕布无双 / 谋吕布无双（爆裂层））。
- **FX_RULES 两条**（「无双② 的 +1 还在就播，不在就不播」）：
  - `tex_fx_mlb_wushuang_mark`：`char ["sb_lvbu"]`、`role "source"`、`events ["damageBegin1"]`、`firstDo: true`，`refresh` 里把 `{ num, stat }` 记到 `trigger.__fxMlbWushuang`（stat = `player.getStat("triggerSkill").sbwushuang`）。
  - `tex_fx_mlb_wushuang`：`events ["damageEnd"]`、`anchorPlayer: event.player`、`media: "mlb_wushuang"`，filter = 有存档 && `getStat.sbwushuang > 存档.stat`（无双这次发动）&& `event.num >= 存档.num + 1`（+1 没被减伤）。
  - 依据：`sbwushuang`（`character/sb.js`）在 `damageBegin1` 做 `trigger.num++`（`usable: 2`），`content.js:3736-3738` 在触发时 `getStat("triggerSkill")[skill]++`；`firstDo` 让它排到无双前面。
- **`fillRuleDefaults` 放宽**：除了卡牌规则（`card` / `cardType` / `nature`），只写 `events`、不写 `skill` 的规则也认（之前这种会被判「写法不完整」直接跳过——谋吕布这两条就踩到了）。
- **FX_VICTORY** 加 `{ id: "sb_lvbu", label: "谋吕布", char: ["sb_lvbu"], audio: "ext:武将特效/audio/victory/谋吕布_胜利.mp3" }`。
- 文案：README「已支持武将」+「胜利语音」，extension.js 帮助页 + 简介（9 位 → 10 位）。
- 验证：`fxcheck` 的 fxdump 跑 `--dir 谋吕布_无双` = 1 素材 0 出错（play1 0.933s 2 槽、play2 1s 1 槽，顶点能算出来）；规则用 `_work\tmp\fxrun` 桩跑 10 条断言全过（29 条规则、两条谋吕布都在、五种 filter 情形）。
- 未做：技能语音 11 条、阵亡语音、技能艺术字、立绘/头像/图标。

## 1.7.202612261543 —— 修复：谋吕布无双播了看不见

- **原因**：`prepare()` 按**目录**缓存骨架（`this.skeletons.get(base)`）→ `mlb_wushuang`（play1）和 `mlb_wushuang_b`（play2）拿到的是**同一个 skeleton 实例**。`start()` 里 `this.nodes = this.nodes.filter((node) => node.skeleton !== skeleton ...)` 会把上一层顶掉；随后 follow 层因为 `if (followKey && !donorFrame) continue;` 找不到主体 → **两层都不画**。
  - 神马超雷杀没踩到，是因为它那两段在**两个不同目录**（两个骨架）。谋吕布的两段是**同一骨架的两条动画**。
- **修法**：`spine.js` 的 `start()` 加 `tracks` 字段支持 —— `conf.tracks` 里的动画依次放到 track1、track2… 与主 action 同时播（`skeleton.state.setAnimation(trackIndex, name, loop)`）；`animSeconds` 取主 action 与各 track 时长的最大值。`data.js` 合并成一条：
  - `mlb_wushuang: { dir:"谋吕布_无双", action:"play1", tracks:["play2"], skelType:"skel", fit:"cover", scale:1, duration:1000, anchor:"player", disableMask:false }`
  - 删掉 `mlb_wushuang_b` 条目，并从 `FX_MEDIA_GROUPS` / `FX_MEDIA_ORDER` / `FX_MEDIA_LABELS` 里去掉它。
  - 同时按主人说的把 `layer: -1` 去掉（层级回默认 = 盖住卡面）。
- 验证：拿真 `libs/spine.js` 在 Node 里对同一骨架 `setAnimation(0,"play1")` + `setAnimation(1,"play2")` → t=0/0.3/0.6/0.9 都能同时拿到 ji/*（play1）和 bd/*（play2）两组槽位（t=0.3 时 4 个槽位全在）→ 双轨同播在这套运行时上成立。

## 1.7.202612261545 —— 谋吕布无双：改成神马超雷杀那样「两条素材、两套骨架」

- 素材目录拆成两个（内容一样的骨架，各带贴图）：
  - `animation\谋吕布_无双1\`：`谋吕布_无双1.atlas`（页名仍是 `谋吕布_无双_1.png` / `谋吕布_无双_2.png`）、`谋吕布_无双1.skel`、`谋吕布_无双1.json`、两张 png
  - `animation\谋吕布_无双2\`：同上，基名换成 `谋吕布_无双2.*`
- `data.js`：
  - `mlb_wushuang1`：`dir: 谋吕布_无双1`, `action: "play1"`, `extra: "mlb_wushuang2"`, `duration: 1000`, `anchor: "player"`
  - `mlb_wushuang2`：`dir: 谋吕布_无双2`, `action: "play2"`, `follow: "mlb_wushuang1"`（跟随层，位置/缩放/取景框都跟主体）
  - GROUPS / ORDER / LABELS：`谋吕布` 组 = `["mlb_wushuang1", "mlb_wushuang2"]`，标签「谋吕布无双1 / 谋吕布无双2」。
  - 仍然没写 `layer`（默认层级，盖住卡面）。
- `rules.js`：无双规则 `media: "mlb_wushuang1"`。
- `spine.js`：撤掉上一版加的 `tracks` 支持（用不到了；`animSeconds` 也恢复原样）。
- 为什么能成：两条素材在**不同目录** → `prepare()` 按目录缓存 → 两个独立 skeleton 实例 → 不会再互相顶掉（上次看不见就是这个坑）。

## 1.7.202612261552 —— 谋吕布无双：play1 播完接 play2（先后播，不是同时）

- 素材合回一个目录：`animation\谋吕布_无双\`（`谋吕布_无双.atlas` / `.skel` / `.json` + 两张 png）；删掉 `谋吕布_无双2`、`谋吕布_无双1` 改回 `谋吕布_无双`。
- `data.js`：一条素材
  `mlb_wushuang: { dir:"谋吕布_无双", action:"play1", then:{ action:"play2" }, skelType:"skel", fit:"cover", scale:1, duration:1000, anchor:"player", disableMask:false }`
  （`then` 就是现成的「接一段后续动画」，`state.addAnimation(0, "play2", false, 0)` → play1 播完才接 play2。）
  GROUPS / ORDER / LABELS 改回单键 `mlb_wushuang`（谋吕布无双）。
- `spine.js`：`animSeconds` 把 `then` 那段也算进去（`max(本段, then.delay + then 时长)`），否则 `effectEndAt` 只按 play1 的 0.93s 收场，play2 会被掐掉。既有的 `then` 素材（神霈 / 回天 的金边 mask）不受影响：它们那段 0.8+0.867=1.667s 本来就被主体 3.83s 的 effectEndAt 盖住；`loopDuration` 只在 `loop + loopCount` 时用，也没影响。
- `rules.js`：无双规则 `media: "mlb_wushuang"`。
- 验证：Node 里对真骨架 `setAnimation(0,"play1")` + `addAnimation(0,"play2",false,0)` → t=0.2/0.5/0.9 只有 ji（play1），t=1.4/1.8 只有 bd（play2），t=2.1 都没了 —— 先后播时序对。

## 1.7.202612261555 —— 谋吕布无双拆两条素材，但仍先后播（+ 修 then 时长语义）

- `data.js` 两条素材（**同一目录** `谋吕布_无双`，同一骨架；先后播不冲突，不用再复制第二套贴图）：
  - `mlb_wushuang1`：`action: "play1"`, `duration: 933`, `anchor: "player"`, `after: "mlb_wushuang2"`
  - `mlb_wushuang2`：`action: "play2"`, `framingAction: "play1"`（跟 play1 用同一取景框 → 对齐）, `duration: 0`
  - GROUPS / ORDER / LABELS：谋吕布无双1 / 谋吕布无双2；规则 `media: "mlb_wushuang1"`。
- `media.js`：`playFxLocal()` 新增 `after` 字段 —— 这条播完（`conf.duration` 毫秒后，或 `after.delay` 秒）用 **普通 setTimeout** 接另一条素材（不挂 `player.timers`：主素材播完 `stop()` 会把 timers 清掉，挂那儿会被取消）。测试台点「谋吕布无双1」也能看到两段连播；点「谋吕布无双2」单独试看第二段。
- `spine.js`：修 `then` 的总时长语义 —— 引擎 `addAnimationWith` 在 `delay <= 0`（缺省）时会把**本段时长**加进 delay（即接在本段之后），`delay > 0` 才是「从本段起点算的绝对秒数」。之前写成 `max(本段, delay + 续段)` 导致 `effectEndAt` 只到 1.0s 就把 play2 掐掉（这就是「特效台只播了 play1」）。现在 `delay <= 0 → 本段 + 续段`。既有的 金边 mask（`delay: 0.8`）走 `delay > 0` 分支，行为不变。

## 1.7.202612261602 —— 谋吕布无双调时机（play2 对齐劈砍那一下 + 触发提前到造成伤害时）

- `data.js`：`mlb_wushuang1` 的 `after` 从「播完接」改成 `{ media: "mlb_wushuang2", delay: 0.6333 }` —— play1 的 `Bomb` 事件（方天画戟劈下去那一下）在 0.6333s（`.json` 的 `animations.play1.events` 里查到），play2（金色爆裂 1.0s）就从那一刻起播，和 play1 尾部重叠 ~0.3s。
- `rules.js`：`tex_fx_mlb_wushuang` 的 `events` 由 `["damageEnd"]` 改成 `["damage"]`（造成伤害时：引擎 `content.js:11282` 在 `damageBegin4` 之后、扣血那一刻触发；此时 无双的 +1 和减伤都已算完，`num >= 存档 + 1` 的判定照旧成立；`role: "source"` 在 `damage` 上可用，sb.js 里也有先例）。
- 判定链不变：`damageBegin1`（firstDo）记 `{ num, stat }` → `damage` 时确认 ① `getStat("triggerSkill").sbwushuang` 涨了（无双发动）② `event.num >= 存档.num + 1`（+1 没被减伤）。

## 1.7.202612261609 —— 修：after 接的那条被排队（play2 没在 0.633s 接上）

- 原因：`media.js` 的 `after` 定时器调 `playFxLocal(nextKey, force, anchor, keepPrevious)`，`keepPrevious` 传的是外层那个（游戏里是 `false`）。接的时候 play1 的节点还在播 → `spine.play()` 命中「已有特效在播就排队」（`!force && !keepPrevious && nodes.some(...)`）→ play2 被塞进队列，等 play1 播完（933ms）才起 —— 跟「播完再放」一个效果。
- 改成 `playFxLocal(nextKey, force, anchor, true)`（keepPrevious，跟叠加层一样）：不排队、当场播；两条同一骨架 → `start()` 里 `nodes.filter(node => node.skeleton !== skeleton ...)` 会把 play1 的节点顶掉 → 到 0.633s 直接切到 play2。

## 1.7.202612261610 —— 修：谋吕布无双第一帧「全屏闪一下」

- 现象：play1 刚出来那一帧铺满屏，下一帧才落到受击者将面上。
- 原因方向：锚点类素材（`anchor: "player"` / `"progressBar"`）在某一帧量不到锚点元素时，代码会 `anchorDeferred` → **回退成全屏**（原来是为了菜单 / 测试台预览不至于什么都看不到）。对局里如果第一帧没量到，就会先闪一帧全屏。
- 改法：`spine.js` 里 `anchorDeferred && game && game.me`（对局中）→ `continue`，这一帧不画；菜单 / 测试台（没有 game.me）仍然回退全屏预览。
- 备注：雷杀（同样 `anchor: "player"`）不闪，说明它每帧都量得到；谋吕布是在 `damage` 时机触发（`$damage` 正在给将面做 translate 抖动），第一帧可能量不到。这条是防御性修正，还没在游戏里验证过。

## 1.7.202612261630 —— 修「第二下触发出现一帧方天画戟变大」+ 加缩放突变诊断

- 排查：`measureFraming` 的 12 点采样 vs 1/120s 细采样，取景框几乎一样（细/12 倍率 1.003）→ **不是取景框采样漏了峰值**。
- 改法（大概率原因）：`start()` 开播前加 `skeleton.setToSetupPose()`。spine 的 `state.apply` 只改当前动画管到的属性 —— 同骨架两条动画（play1 只动 ji/*、play2 只动 bd/*）**第二次播放时，上一段 play2 留下的 bd 槽位附件还挂着**，叠在戟上看着就像「画戟变大了一帧」。开播前重置 setup pose 就不会带着上一段的附件。
- 另加诊断：同一节点相邻两帧的 `scene.camera.zoom` 差超过 30% → `fxWarn("画面缩放突变（可能变大那一帧）：key zoom 前→后 ｜ frame WxH ｜ elapsed")`。如果 reset 之后还闪，这条警告会指出是缩放变了还是别的。

## 1.7.202612261645 —— 修「方天画戟变大那一帧」的真因（锚点边长首帧用了兜底值）

- 诊断抓到（用户的 F12 控制台）：`画面缩放突变（可能变大那一帧）：mlb_wushuang1 zoom 1.919 → 2.558 ｜ frame 408x350 ｜ elapsed 67ms`
  - zoom = (frame 短边 350) / 锚点边长 → 第 1 帧锚点边长 ≈ 182，第 2 帧起 137（差 4/3 = zoom 1.919→2.558）。
  - `anchorKind === "player"` 的代码：`let side = Math.min(aw, ah)`（受击者将面短边 ≈182）作兜底，量到本地玩家将面（self）才改用 `meSide`（137）。**第一帧 `anchorElement("self")` 没取到 → 停在兜底的 182 → 画面大 1.33 倍一帧 → 之后缩回**。
  - 为什么只在打左边武将时出：兜底值取的是**受击者**将面短边，那个尺寸跟目标座位有关（本地玩家是 137）。左边那位将面短边 182 → 差异 4/3 明显；打别人差异小，看不出来。
- 改法（`spine.js`）：
  1. 量到 meSide → `side = meSide` 且记 `node._fxAnchorSide`；
  2. 这帧没量到但有上次的 → 沿用 `node._fxAnchorSide`（尺寸不再跳）；
  3. 对局里（有 game.me）第一次就没量到 → `continue`（这帧不画），不回退到受击者尺寸。
- 注：`setToSetupPose()`（1630 加的）留着 —— 它防的是同骨架两条动画附件残留，无害。
- 校验：node --check、check.ps1 全过；build 421 条目出 v1.7.202612261645。

## 1.7.202612261648 —— 回退 1645（锚点边长改法）

- 主人判断「一帧方天画戟变大」不是锚点边长回退造成的 → `spine.js` 里 `anchorKind === "player"` 那段恢复原样（去掉 `node._fxAnchorSide` 沿用和 `continue`，回到「量到 meSide 就覆盖，否则用 `Math.min(aw, ah)` 兜底」）。
- 保留的东西：1630 的 `skeleton.setToSetupPose()`；两条诊断（锚点框突然变大 / 相机缩放突变 fxWarn）；1610 的 anchorDeferred 对局内不画。
- 待查：缩放突变警告是真的（zoom 1.919→2.558 @67ms），但主人说闪的不是那个 → 下一步换方向。

## 1.7.202612261650 —— 加「首帧记录」诊断（第一刻戟图变大）

- 主人确认：1645 装了仍「第一刻变大」，且只有戟的图变大（其它不变）→ 不是锚点边长/zoom 兜底。
- 加诊断：渲染时每条特效最先 3 帧记一条 fxWarn：`首帧记录 <key>：#1 zoom=… frame=… 附件=slot→att(画幅) | … ｜ #2 … ｜ #3 …` —— 能看出第一帧到底画了哪个附件、画幅多大、zoom 有没有变。
- 待用户复现后贴诊断文本。

## 1.7.202612261655 —— 首帧记录加锚点明细

- 用户贴来的警告：`首帧记录 mlb_wushuang2：#1 zoom=0.698 frame=408x350 bd/bd_ad_00000→bd/bd_ad_00000(425x302) | #2 … | #3 …`
  - 三帧 zoom 一样（0.698）→ 不是逐帧跳；但跟 play1 的 2.558（锚框 137）差 3.66 倍 → **play2 的框/比例跟 play1 不一样**（要么锚框大，要么 userScale 大）。
  - `bd_ad_00000` 画幅 425x302，也超过取景框 408x350。
- 明细化：`首帧记录` 里补 `锚框=… 目标=A x B 我=…→meSide 比例=<userScale> s=sx/sy`，能直接区分是「锚框不同」还是「比例（测试台调参）不同」。

## 1.7.202612261702 —— 谋吕布无双结构照神马超雷杀那对（两目录 + extra/follow），顺序不变

- 素材拆两个目录：`animation\谋吕布_无双1\`（`谋吕布_无双1.atlas/.skel/.json` + 两张 png）与 `animation\谋吕布_无双2\`（同名换基名）——同雷杀 1/2。
- `data.js`：
  - `mlb_wushuang1`：`dir: 谋吕布_无双1`, `action: "play1"`, `extra: "mlb_wushuang2"`, `duration: 933`, `anchor: "player"`
  - `mlb_wushuang2`：`dir: 谋吕布_无双2`, `action: "play2"`, **`delay: 0.6333`**, `follow: "mlb_wushuang1"`, `duration: 0`
  - 顺序仍是 play1 先、0.6333s（Bomb 劈砍点）才起 play2；去掉之前的 `after` 链（`after` 机制留在 media.js 不动）。
  - follow 层的位置 / 大小 / 比例 / 取景框全跟主体（`userScale = donorFrame.userScale * followScale`）→ 之前「无双2 单独存了 比例 2.20」不再生效，两条不会再不一致。
  - 规则 `media: "mlb_wushuang1"` 不变。
- 校验：待 build。坑：同目录=同骨架 → 起 play2 会把 play1 顶掉（之前试过），所以必须像雷杀那样分两个目录。

## 1.7.202612261708 —— 删掉排查用诊断

- 谋吕布无双改成雷杀那套结构后不再闪（原因：无双2 旧存的 比例 2.20 被 follow 覆盖）。
- 删：spine.js 里 1626「锚点框突然变大」、1630「画面缩放突变」、1650/1655「首帧记录」三条 fxWarn 诊断，以及配套的 
ode._fxAnchorDbg / 
ode._fxFirstFrames / 	his._anchorSizes。
- 保留：1610 的 anchorDeferred 对局内不画、1630 的 skeleton.setToSetupPose()。


## 1.7.202612261846 —— 整理代码

- media.js：删掉 playFxLocal() 里的 fter 链接块（1555 为谋吕布无双加的，1702 改用 xtra + delay 后已无任何素材用 fter）。
- 全库扫过一遍：
ode._fx* / _anchorSizes / _fxFirstFrames / _fxAnchorDbg / xtraSeconds / 	racks 这些排查期及中间方案的残留标识符都没了；data.js 里也没有 fter / 	racks 残留；README 的谋吕布说明与现结构一致。
- 8 个 src 模块 node --check 全过。


## 1.7.202612262002 —— 修：谋吕布胜利语音加载失败

- 现象：ictory.js 报 [武将特效] 胜利语音加载失败：ext:武将特效/audio/victory/谋吕布_胜利.mp3。
- 原因：udio/victory/ 下根本没有这个文件（当初复制那一步没落盘；161528 之后的包也都缺它）；data.js 的 FX_VICTORY 里的 sb_lvbu 条目已经写好引用。
- 修复：把 素材/01_交付/谋吕布_素材/语音/vict_831.mp3（115638 B）复制为 udio/victory/谋吕布_胜利.mp3。
- 包里条目 426 → 427。


## 1.7.202612271237 —— 势赵云换绑本体新版（pot_zhaoyun）

- 本体已更新势赵云：`pot_zhaoyun`（武翊 `potwuyi` / 摧锋 `potcuifeng`），存档键 `potwuyi`；旧版接的是微增强包占位 `weiz_shizhaoyun` / `weiz_wuyi`。
- `rules.js`：
  - `tex_fx_szy_wuyi`（视为杀/闪）：char → `pot_zhaoyun`，skill → `potwuyi_weijing`，filter 改判 `event.skill === "potwuyi_weijing_backup"`（chooseButton 的 backup 技能名 = `<buttoned>_backup`，content.js:4796）。
  - `tex_fx_szy_frame_big`（四档 · 框放大）重写：events 由 6 个改 `["gainAfter"]`；filter = `player.storage.potwuyi.length >= 4` + `event.player === player` + `countCards("h") === 4` + 这次获得发生在 `potwuyi_gaoda`（四档调整摸牌）或 `potwuyi`（主技能记完第 4 个牌名后 drawTo(4)）内 —— `getParent(name)` 找不到返回 `{}`，要比 `.name`。只在摸到 4 之后播，弃到 4 不播。
  - `tex_fx_szy_frame_particle`（四档后击杀 · 框粒子）：char/skill/存档键跟改。
  - 去掉不再需要的 `_status` import。
- `data.js`：`FX_VICTORY` 势赵云 char → `pot_zhaoyun`；注释更新。
- `handfx.js`：`HAND_CHAR` → `pot_zhaoyun`、`HAND_STORAGE` → `potwuyi`。
- `extension.js` 帮助页文案、README 跟着改。摧锋（potcuifeng）没有素材，未加特效。

## 1.7.202612271250 —— 录像回放里出特效 + 标注适配 1.11.6.2 ～ 1.11.7

- 录像机制：`lib.video` + `game.addVideo(type, player, content)`（game/index.js:4645，`_status.video || game.online` 时 return、`_status.videoInited` 之后才记、player 转成 dataset.position）；回放 `playVideoContent`（content.js:3903）逐条调 `game.videoContent[type]` —— 回放**不重跑技能**，所以规则触发的特效原本不发。
- `media.js`：`playEffect` 里新增 `recordFxVideo()` → `game.addVideo("nnTexFx", anchorPlayer||player, [mediaKey, anchorPos, !!keepPrevious])`（localOnly 分支也记一条）。
- `extension.js`：加载时注册 `game.videoContent.nnTexFx = (arg1, arg2) => { … playFxLocal(key, false, list[1] || null, !!list[2]) }`（dispatch 有无 player 两种参数形态都认；`anchorPos` 是 dataset.position，`resolveAnchorPlayer` 走 `game.playerMap[pos]` 能取回回放里的人）。
- 覆盖：rules 走 playEffect 的（势赵云杀/闪/框、神马超雷杀/寂灭/霆威、谋吕布无双…）。不覆盖：轮询常驻层（龙鳞/框粒子循环/艺术字/进度条光柱）、胜利语音、特效音效。
- 兼容：README 标 1.11.6.2 ～ 1.11.7。1.11.6.2 没有 pot_zhaoyun → 该规则不触发（无报错）；新增的三个调用点各自有 `typeof game.addVideo` / `game.videoContent` 守卫。

## 1.7.202612271254 —— 录像回放：补上特效音效 + 胜利语音

- `media.js`：`recordFxVideo()` 里顺带把 `conf.audio`（含 `fxExtrasOf` 的叠加层）各记一条 `game.addVideo("playAudio", null, src)`；`isAudioOff(key, "sfx")` 时跳过。回放端 `game.videoContent.playAudio(str)` → `game.playAudio({ path: str, video: true })`，`ext:` 前缀它自己认（game/index.js:2223 起）。
- `victory.js`：`playVictoryVoice()` 播成功后 `game.addVideo("playAudio", null, entry.audio)`（`force` 预览时不记）。
- 仍不进录像：`conf.bgm`（循环/接管，回放无法停）、handfx 轮询常驻层（手牌区龙鳞 / 框粒子循环 / 势周瑜势魏延艺术字 / 进度条光柱）。

## 1.7.202612271258 —— 录像回放 A 档：常驻层（开/关事件）

- `handfx.js`：新增 `recordLayer(mediaKey, on, anchorPlayer)` → `game.addVideo("nnTexFxLayer", anchorPlayer||null, [mediaKey, on, anchorPos])`；`dropLayer(mediaKey)`（有节点才记 off，再 dropNodes）。在以下翻转点补记录：
  - 手牌区龙鳞（`szy_hand`）、框粒子（`szy_frame_particle`，起播是 rules 走 nnTexFx，落下靠这里的 dropLayer → 记 off）
  - 霆威定格（`smc_tingwei_hold`，anchor 传 holdTarget 的 dataset.position）
  - 势周瑜雄姿字（金/红/蓝：换色 = 旧的 dropLayer + 新的 recordLayer）
  - 势魏延狂骨字（显现段 `wy_kuanggu_in` 记 on；常驻 `wy_kuanggu_hold` 记 on；撤时 dropLayer）
- `handfx.js`：`handTick()` 开头加 `_status.video` 守卫 —— 回放里条件判不出来，tick 不挂也不撤（避免把回放刚挂上的层立刻 drop 掉）；回放结束（`_status.over`）时把 fxPlayers 停一次。
- `extension.js`：注册 `game.videoContent.nnTexFxLayer`（on → `playFxLocal(key, false, anchorPos, true)`；off → 该 key 节点标 `fxDone`）。两种 dispatch 参数形态都认。
- B 档仍未进录像：三根进度条本体、寂灭光柱 `smc_jimie_bar`（锚进度条）、向死存魏光环 `halo.js`。

## 1.7.202612271313 —— 录像回放几处修

- **胜利语音被吞**：`game.over` 里先 `addVideo("over")` 然后立刻把 `lib.video` 存进 IndexedDB（game/index.js:6631-6654）。之前我们的 `playAudio` 是在 wrapper 调用原函数**之后**才 addVideo → 赶不上保存 → 录像里没这条。改成在原函数之前先 `victoryEntryForOver()` + `addVideo("playAudio", null, voice.audio)`，原函数跑完再播本地。
- **音效会双份**：回放的 `nnTexFx` handler 走 `playFxLocal` → spine 的 `play()` 本来就会播 `conf.audio`（playSfx）和 `startBgm(conf.bgm)` → 1254 又额外记了 `playAudio` ops 会重复。撤掉 `media.js` 的 playAudio 记录（`isAudioOff` import 也去掉）。BGM/音效靠这条链自动生效（用户实测 BGM 正常）。
- **寂灭光柱**（`smc_jimie_bar`）补 `recordLayer/dropLayer`（它是 handfx tick 管的，回放里 tick 被 `_status.video` 守卫挡了，所以得靠记录）。
- **回放暂停**：`spine.js` render 开头加 `_status.video && (_status.paused || _status.paused2)` → 冻住（frameTime 对齐 + effectEndAt 顺延 + scheduleNextFrame）。（回放暂停按钮 → `ui.click.pause()` → `game.pause2()` → `_status.paused2 = true`）
- **回放结束不再掐一次性动画**：handfx 回放分支里 `_status.over` 时改成只把 `conf.loop` 的节点标 fxDone（撤循环层），寂灭大招这种一次性动画让它放完。
- README：录像回放说明更新；加提示「带特效的录像需要装新版扩展的机器回放，否则 `game.videoContent.nnTexFx` 不存在会抛错中断」。

## 1.7.202612271321 —— 录像回放：回放速度 / 常驻层精度 / selfOnly 与节流

- **A 回放速度**：`spine.js` 加 `fxVideoSpeed()` = `_status.video && _status.videoDuration > 0 ? 1 / _status.videoDuration : 1`，乘进两处 `playSpeed`（frame 的 state.update、allNodesStill 的时长比较）→ 回放加速/减速时动画跟着快慢。
- **B 常驻层精度**：handfx 的 `watchTimer` 2000ms → 600ms（龙鳞/艺术字/光柱/框粒子开/关记录更贴近真实时刻）。
- **C**：
  - `media.js` `playFxLocal` 的节流判断在 `_status.video` 时跳过（回放照录像重演，不该被最小间隔节流跳掉）。
  - `recordFxVideo` 的 nnTexFx 内容加第 4 项 `triggerIsMe`（录制时 `player === game.me`）；回放 handler 里 `fxSelfOnly() && list[3] === false` → 跳过（回放里 playerid 变了没法比）。
- 仍未做（说好放着）：D `nnTexFxLayer on` 不排队 / E 胜利语音回放音量与去重 / F 曹髦光环回放未核实。

## 1.7.202612271327 —— 录像回放：D 排队 + F 曹髦光环

- **D**：`nnTexFxLayer` 的 on 在回放里由 `keepPrevious=true` 改 `false` → 跟正常玩同一套排队逻辑（同一时刻两个特效会排队而不是直接叠）。
- **F 曹髦「向死存魏」光环**（`halo.js`，纯 DOM 覆盖层）：
  - 录制：`recordHalo(on)` → `game.addVideo("nnTexHalo", null, !!on)`；在 haloTick 的「挂上（haloNodes 里还没有 me）」「撤掉（!haloWanted / 被关 / fxEnabled 关）」处记录。
  - 回放：haloTick 开头加 `_status.video` 分支 —— 条件（awakenedSkills）判不出来，只看 `haloReplayOn`（由 `setHaloReplay` 设置，extension 里注册 `game.videoContent.nnTexHalo` 调用）；`_status.over` 后撤掉。
- E 说好不管。

## 1.7.202612271332 —— 回放里神马超进度条的「带锁版」

- 原因：`progress.js` `readState` 的 smc 分支 `locked: (me.awakenedSkills || []).includes("jimie")` —— 回放里 `awakenedSkills` 没恢复（跟曹髦光环同因）→ 永远 false → 画的是普通 di 而不是带锁 di_1 + suo。
- 修：记录侧在 `readState` 里 `lastSmcLocked` 变化时 `game.addVideo("nnTexSmcLocked", null, lockedNow)`；回放侧 `_status.video` 时用 `smcLockedReplay`（`export function setSmcLockedReplay(on)`，extension 里注册 `game.videoContent.nnTexSmcLocked`）。
- 另两根进度条（势魏延 / 曹髦）的 state 只看 countMark（marks 会回放）→ 不受影响。

## 1.7.202612271335 —— 回放里进度条「该不该消失」

- 原因：三根进度条的显示条件里有 `hasSkill("potzhuangshi" / "tingwei" / "mbqianlong")` —— 回放里技能是初始技能（觉醒/换将/失去技能的变动没进录像）→ 条件恒真 → 失去壮誓后进度条还在。
- 修：`progress.js` 加 `barActiveReplay` / `lastBarActive` + `export setBarActiveReplay(type, on)`；把三处 `hasSkill(...)` 判断换成 `barActiveCheck(type, hasSkill(...))` —— 录制侧布尔变化时 `game.addVideo("nnTexBarActive", null, [type, active])`，回放侧用 `barActiveReplay[type] !== false`（没录到按 true）。
- `extension.js` 注册 `game.videoContent.nnTexBarActive`。
- 校验：node --check progress.js / extension.js OK、check.ps1 全过、build 427 条目 / 110.85MB。

## 1.7.202612271514 —— 势赵云「武翊」阶段徽记（壹 / 贰 / 叁 / 肆）

- 素材：`素材\01_交付\势赵云_武翊徽记与头部特效_20261227\找到的图标\jnmb_szy_icon1..4.png` → `image/szy_wuyi_icon1..4.png`（44×46 / 48×50 / 52×50 / 54×56，png 原像素 1:1）。
- 新模块 `src/wuyiIcon.js`（照 halo.js 的 DOM 覆盖层套路）：
  - 档位 = 本地玩家 `player.storage.potwuyi` 长度（1..4）；非 `pot_zhaoyun` 或 `hasSkill("potwuyi")` 假 → 0（不显示）。
  - 位置：`game.me.node.avatar` 的**右上角**（`left = rect.right - w`，`top = rect.top`），`pointer-events:none`，z 2147483000。
  - 换档（含首次）→ 播一次从小到大：Web Animations `scale 0.3 → 1.12 → 1`，220ms ease-out（无 animate API 时直接显示）。
  - 600ms 轮询；换局 / 失去武翊 → 撤。
  - 录像：档位变化 `game.addVideo("nnTexWuyiLevel", null, level)`；`_status.video` 时用录下来的 `wuyiLevelReplay`；`_status.over` 撤。extension.js 注册 `game.videoContent.nnTexWuyiLevel` → `setWuyiLevelReplay`。
- `extension.js`：import + start/stop watcher + videoContent 注册；`tools/check.ps1` 的 `$mods` 加 `src\wuyiIcon.js`。
- 只本地玩家（不清场上其它势赵云）；不做测试台调参伪键。

## 1.7.202612271518 —— 武翊徽记加进测试台（可调参）

- `data.js`：新增 `FX_WUYI_KEYS = ["wuyi_szy"]`；势赵云组的 keys 末尾加 `wuyi_szy`；`FX_MEDIA_LABELS` 加 `wuyi_szy: "势赵云武翊徽记"`。
- `wuyiIcon.js`：`WUYI_KEY = "wuyi_szy"`，`applyLevel` 接入调参 —— `effectiveScale`（倍率）、`effectiveAspect(x/y)`、`effectiveOffset(x/y)`（单位 = 武将框宽高，+x 右 / +y 上）、`layerOverride`（层级）、`isMediaDisabled`（开关）；新增 `showWuyiPreview()` / `hideWuyiPreview()`（预览显示「肆」；有对局贴本地武将框 rect，没对局摆屏幕中间 110×148 的模拟框）。
- `panel.js`：`previewPlay` 加 `FX_WUYI_KEYS` 分支（先 hide 进度条/光环预览再 `showWuyiPreview`）；光环分支补 `hideWuyiPreview()`；普通预览分支 / `stopPreview` / 停止按钮 / 关面板都补 `hideWuyiPreview()`。

## 1.7.202612271546 —— 整理代码

- `extension.js`：`game.videoContent.nnTexFx / nnTexFxLayer / nnTexHalo / nnTexSmcLocked / nnTexBarActive / nnTexWuyiLevel` 里重复的「两种 dispatch 参数形态」提取成 `vcList(a,b)` / `vcBool(a,b)` 两个小工具；nnTexHalo / nnTexSmcLocked / nnTexWuyiLevel 缩成单行箭头。
- `rules.js`：`buildRuleSkill` 的 content 里加 `refreshWuyiIconNow()`（跟 `refreshHaloNow` / `refreshHandFxNow` 一起，事件驱动刷新；原先 wuyiIcon 只导出没用上）。
- 扫过一遍未使用的 export：只剩 `CUSTOM_RULE_FIELDS`（rules.js 内部在用，正常）。

## 1.7.202612271552 —— 回放 op 改走引擎自带 `skill` 视频 op（关扩展不报错）

- 问题：关掉/没装扩展的机器回放带特效的录像 → `game.videoContent.nnTexFx` 不存在 → 回放循环 `await game.videoContent[content.type](...)` 抛 TypeError → 弹「游戏出错」、回放中断。
- 修法：录制时不再往 `lib.video` 推自定义 op 类型，改用引擎自带 `"skill"` op：
  - `media.js` 新增 `export function recordFxVideoOp(kind, player, payload)` → `game.addVideo("skill", host, ["tex_fx_video", [kind, ...payload]])`（`host` 必须给玩家对象——`skill` op 要走双参 dispatch 才会到 `lib.skill[...].video(player, content)`；没玩家对象时用 `game.me` 顶）。
  - `extension.js` 注册 `lib.skill.tex_fx_video = { charlotte:true, silent:true, video(player, payload){ …按 payload[0] 分发给 fxReplay.fx/layer/halo/smcLocked/barActive/wuyiLevel… } }`（try/catch）。
  - 没装扩展 → `lib.skill["tex_fx_video"]` 不存在 → 引擎 `videoContent.skill` 里 `if (lib.skill[content[0]])` 直接跳过，不报错（只是没特效）。
  - 旧的 6 个 `game.videoContent.nnTex*` handler 保留（兼容 1250～1546 之间录的旧录像），内部复用同一套 `fxReplay.*`。
- 录制侧改调 `recordFxVideoOp`：media.js（fx）、handfx.js（layer）、halo.js（halo）、progress.js（smcLocked / barActive）、wuyiIcon.js（wuyiLevel）。
- README 录像回放那段同步更新。

## 1.7.202612271558 —— 打磨（注释 / 文档对齐 skill op）

- halo.js / progress.js（2 处）/ wuyiIcon.js 的注释：把「nnTexHalo / nnTexSmcLocked / nnTexBarActive / nnTexWuyiLevel op」改成「skill 视频 op → tex_fx_video → halo / smcLocked / barActive / wuyiLevel」。
- README 的录像回放那两条重写：新录像走 `skill` 视频 op（`lib.skill.tex_fx_video.video`），没装扩展只是没特效不报错；旧自定义 op 录像的兼容范围说清。
- 扫过：未使用的 import / 旧 `addVideo("nnTex…` 录制调用都清零；TODO/临时注释无新增。

## 1.7.202612271606 —— 两处保险（回放退出兜底 + 合掉一个定时器）

- **回放退出兜底**：`handfx.js` 的 `handTick` 开头记 `lastVideoMode`，`_status.video` 由 true 变回 false（回放被切走 / 中途退出，没走到 `_status.over`）→ `cleanupAfterVideo()`：
  `fxPlayers` 全部 `stop()`（清掉残留的循环层，别让渲染 rAF 一直转）+ `setHaloReplay(false)` / `setSmcLockedReplay(false)` / `setBarActiveReplay(smc|weiyan|caomao, true)` / `setWuyiLevelReplay(0)` + `videoStopped = false`。
- **武翊徽记并进 handfx 心跳**：`wuyiIcon.js` 删掉自己的 `setInterval`（`TICK_MS` / `wuyiTimer`），`startWuyiIconWatcher()` 只做首刷、`stopWuyiIconWatcher()` 只做收尾；600ms 轮询改为 handfx 的 `handTick` 调 `refreshWuyiIconNow()`。少一个定时器。
- 校验：node --check handfx / wuyiIcon OK、check.ps1 全过、build 432 条目 / 110.87MB。

## 1.7.202612280451 —— 设置项折叠扩到五组 + 适配声明统一 1.11.6~1.11.7

- **折叠范围**：`src/configItems.js` 的 `分组安全` / `分组声音` 由 `fxGroupTitle` 换成 `fxGroupTitleToggle` → 安全（锁定扩展）、声音（三个静音开关 + 三个音量）也变成默认收起、点标题展开。加上原有的 性能 / 预载与内存 / 排查（高级），现在**除「特效」外五组全部默认收起**；「特效」组（7 项）保持平铺、不折叠。选项的名称 / 顺序 / 配置键 / 默认值 / 行为 / intro 文案都没动；帮助页「设置项说明」照旧全量列出。
- **文案同步**：`src/menuCollapse.js` 顶注释、`extension.js` 里 `installMenuCollapse()` 旁注释、帮助页「设置项」那段（原「三组默认收起」）、`README.md` 设置项一章开头那段的折叠说明，都改成五组。
- **适配版本统一 1.11.6~1.11.7**：`info.json` 简介与 `extension.js` 的 `package.intro`（原「【适配】无名杀本体 1.11.6.1」）、`tools/build.ps1` 写进 `assets.manifest.json` 的 `engine`（原 `1.11.6.1`，代码不读该字段）、`README.md` 第 4 行（原「1.11.6.2 ～ 1.11.7」）统一成 `1.11.6~1.11.7`。「本体版本变化弹窗」（`fxCheckEngineVersion`）行为未改。
- 不改玩法 / 动画 / 规则 / 录像回放 / 联机逻辑；版本号 1.7.202612280451（`src/data.js` 的 `FX_VERSION` + `info.json` 的 `version`）。
- 校验：`tools/check.ps1` 十项全过、`tools/build.ps1` 重打两个包。
