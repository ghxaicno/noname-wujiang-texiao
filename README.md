# 武将特效 1.01（无名杀扩展）

给部分武将的技能补充 Spine 骨骼演出、配音与背景音接管；另有三根「手杀式」进度条（本地玩家专属）。
适配无名杀本体 **1.11.6.1**。

> [!IMPORTANT]
> **本仓库只含作者自写的扩展代码与文档：不含游戏素材，也不含 Spine 运行时。**
> 骨骼动画、贴图、配音、背景音乐等素材均提取自 **《三国杀移动版》**（游卡桌游 / 官方版权），版权归原权利人所有，不随本仓库或 Release 分发。
> 仅限个人学习、研究与本地对局欣赏；请勿商用、售卖或用于任何盈利场景。如官方要求下架，请立即删除相关内容。

## 运行前请自备

本仓库不能开箱运行。除本仓库的内容外，还需要你自己准备：

1. **`libs/spine.js`** —— Spine Runtimes 3.6（spine-ts）运行时文件。本仓库和 Release 都不附带它，请从你有权使用的来源自行取得并放到 `libs/spine.js`。
2. **`animation/`、`audio/`、`image/`** 三个素材目录（目录结构见 `assets.manifest.json`）。本仓库不提供。

缺了它们扩展仍可加载，但特效不会播放；缺运行时或素材时控制台和测试台「警告」会给出提示。

## 第三方运行时说明（本仓库不包含）

- 本扩展依赖 [Spine Runtimes](https://github.com/EsotericSoftware/spine-runtimes) 3.6（spine-ts，著作权人 Esoteric Software）作为运行时，但本仓库/Release **不分发** `libs/spine.js`，也不再随仓库附带它的许可文件；这里只在 README 里做说明。
- 它的许可是 **Spine Runtimes Software License v2.5**（不是 MIT，也不是开源许可证）：仅授予个人或内部使用；未取得 Esoteric Software 书面许可，不得修改 / 改编 / 用它开发新应用或衍生作品，不得删改版权与商标声明；源码或二进制再分发必须附带许可文本。请自行确认你有权取得和使用它。
- 本扩展自身的代码、文案、配置与它分开；下方 MIT 许可不适用于 Spine 运行时或任何游戏素材；附上说明不代表已取得授权。

<details>
<summary>Spine Runtimes Software License v2.5 全文（仅作说明，来源：官方 3.6 分支 LICENSE）</summary>

```text
Spine Runtimes Software License v2.5

Copyright (c) 2013-2016, Esoteric Software
All rights reserved.

You are granted a perpetual, non-exclusive, non-sublicensable, and
non-transferable license to use, install, execute, and perform the Spine
Runtimes software and derivative works solely for personal or internal
use. Without the written permission of Esoteric Software (see Section 2 of
the Spine Software License Agreement), you may not (a) modify, translate,
adapt, or develop new applications using the Spine Runtimes or otherwise
create derivative works or improvements of the Spine Runtimes or (b) remove,
delete, alter, or obscure any trademarks or any copyright, trademark, patent,
or other intellectual property or proprietary rights notices on or in the
Software, including any copy thereof. Redistributions in binary or source
form must include this license and terms.

THIS SOFTWARE IS PROVIDED BY ESOTERIC SOFTWARE "AS IS" AND ANY EXPRESS OR
IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO
EVENT SHALL ESOTERIC SOFTWARE BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES, BUSINESS INTERRUPTION, OR LOSS OF
USE, DATA, OR PROFITS) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER
IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
POSSIBILITY OF SUCH DAMAGE.
```

</details>

## 安装 / 使用前提
- 本仓库是 **纯代码版**：只含 `extension.js`、`src/`、`info.json`、`assets.manifest.json`、文档；`libs/spine.js` 与三个素材目录都要自备。
- 已有本地完整包（含 `libs/spine.js` 与素材）的使用者：用本仓库的代码覆盖已安装扩展里的代码即可；或导入 Release 里的 **`wujiang-texiao_v1.01_upgrade.zip`**（标签：武将特效 v1.01 升级包；约 0.19 MB，只含作者代码 / 清单 / 文档，不含素材，也不含 Spine 运行时）。
- 首次安装、换设备请使用你自己那份含运行时的完整包，再把本仓库代码覆盖上去。
- 使用说明：主菜单 → 其它 → 帮助 → 「武将特效」有一页速查（已支持武将 / 测试台怎么用 / 设置项 / 进度条 / 常见问题）；扩展简介里也写着这个入口
- 加载扩展时会把无名杀的「布局」默认切成 **手杀**（long2）

## 已支持武将 / 特效
- **势周瑜**：亮剑、雄姿火 / 水（含三段 BGM）、雄姿艺术字（金 / 红 / 蓝）、技能名特效（炽沄 / 焚涛 / 焰洄，水=蓝·火=红）
- **势魏延**：壮誓横幅、忠傲成功 / 失败、狂骨艺术字（使命成功后常驻）、狂骨发动特效（成功后随机 3 选 1）、**壮誓双列进度条**、忠傲失败·**狂骨碎裂**
- **手杀曹髦**：决进、阵亡、**道心剑形进度条**（25/50/75/99 过档闪光 + 99 火焰循环 + 顶部数字）；决进后的**向死存魏光环**（本地玩家武将牌上方常驻，点一下看说明）
- **玄司马昭**：昭凶（含动画音效）
- **势太史慈**：振锋四种将面横幅
- **势赵云**（占位武将：微增强包 `weiz_shizhaoyun`）：武翊【杀】三配色（普通 / 雷 / 火）、【闪】、手牌区龙鳞、框放大、框粒子（后三者为**锚点自适应**：手牌区 / 本地玩家武将框）
- **手杀神马超**：寂灭、霆威·铁索连环、驭雳·免伤 / 雷杀受击、**霆竖条进度条**（寂灭已发动时带锁 + 顶部数字）、霆满格·**寂灭光柱**
- **手杀神姜维**：神霈、回天、回天死亡
- **谋关羽**：武圣（横幅）
- **胜利语音**：势周瑜 / 势魏延 / 势太史慈 / 手杀曹髦 / 玄司马昭 / 势赵云 / 手杀神马超 / 手杀神姜维（按已发动形态选）

## 三根进度条（只显本地玩家）
| 武将 | 形态 | 数值来源 | 备注 |
| --- | --- | --- | --- |
| 手杀神马超 | 霆竖条 | `tingwei` 标记（满 6） | 寂灭已发动时换成带锁版；满格后浮出寂灭光柱 |
| 势魏延 | 壮誓双列 | 左 `potzhuangshi_directHit` / 右 `potzhuangshi_limit` | 一格一点（最多 5 格）；不显示数字 |
| 手杀曹髦 | 道心剑形条 | `mbqianlong`（20~99） | 25/50/75/99 过档闪光；99 火焰常驻循环 + 顶部数字 |

- 大小 = 将面高（可在测试台「尺寸」调）；**一直显示**，填充升降带 260ms 动画
- 设置「**进度条让位**」开 → 进度条贴将面右缘（镜像翻转），手牌区按条宽让出位置；关（默认）→ 进度条画在手牌区最右端上方
- **失去对应技能**、势魏延忠傲结束、该条被测试台「开关」关掉、特效总开关关 → 进度条与让位一起消失 / 还原
- 碎裂（势魏延）与寂灭光柱（神马超）贴在进度条那块、层级比条高一级，**参数直接跟着进度条**（调进度条＝调它们）

## 设置项（设置 → 扩展 → 武将特效）
| 分组 | 选项 | 说明 |
| --- | --- | --- |
| 安全 | 锁定扩展（防误删） | 锁定后隐藏「删除此扩展」，底层也拒绝删除；解锁需确认 |
| 特效 | 特效测试台 | 打开调参面板（见下） |
| 特效 | 记录最近触发（排查用） | 默认关；开了以后记最近 20 条规则触发（时间 / 规则 / 素材 / 触发者），跨局保留、只在内存里 |
| 特效 | 只播我自己的特效 | 默认关；开 → 规则触发的特效只在本地玩家自己触发时播（AI 武将的技能不放动画）；进度条 / 光环 / 手牌区龙鳞、测试台预览、胜利语音不受影响 |
| 特效 | 全局不透明度（%） | 0~100，默认 100；所有骨骼特效统一乘一个透明度（不影响进度条 / 光环图标） |
| 特效 | 特效层级 | 画布 z-index 预设：盖住卡面（默认）/ 弹窗层 / 全部界面 / 加载画面 / 最顶层 |
| 特效 | 进度条让位 | 只对 手杀神马超 / 手杀曹髦 / 势魏延 生效（本地玩家） |
| 性能 | 渲染分辨率 | 像素密度上限：原生（默认）/ 类原生 2.0 / 近原生 1.75 / 推荐 1.5 / 省电 1.25 / 很省 1.0 / 最省 0.85 |
| 性能 | 性能优化 | 默认关；不影响画面的纯省开销优化：顶点扫描门控、补间零分配、同帧复用测量、共享 rAF、全静帧跳过、进度条只清脏区、预加载分批 / 音效复用 / 镜像取景框预热 |
| 性能 | 原生性能 | 默认关；可能影响画面（位置 / 帧率 / 清晰度）的激进优化：锚点与元素矩形 150ms 缓存、进度条限 30fps、自适应分辨率、关 MSAA、颜色兜底 30 帧扫一次 |
| 性能 | 自适应分辨率阈值（ms） | 「原生性能」用：平均每帧超过它降一档，连续 4 次低于阈值 40% 升一档；默认 12（6~40） |
| 性能 | 精准画布 | 默认关；锚点层只用 gl.scissor 画它那块（按实际绘制范围算），并把 canvas 元素本身也缩到那块（真裁剪）；有全屏层 / 锚点缺 / noClip 就回整屏 |
| 性能 | 预加载素材 | 全部素材（默认）/ 仅参战武将 / 关闭 |
| 性能 | 贴图闲置释放 | 总开关（默认关闭）；开了才启用下面两项 |
| 性能 | 闲置时间（分钟） | 1~120，默认 5 |
| 性能 | 保留套数 | 1 ~ 素材套数-1，默认 3 |
| 声音 | 静音动画音效 / 静音背景音 / 静音胜利语音 | 各自的全局开关 |
| 声音 | 音效音量 / 胜利语音音量 / 背景音音量（%） | 0~200，默认 100 |

## 特效测试台（设置 → 扩展 → 武将特效 → 特效测试台）
- **九模式**：调参〔尺寸 / 位置 / 比例 / 层级 / 镜像〕+ 其它〔开关 / 音频 / 暂停 / 胜利〕
  - 尺寸：整体缩放（±0.01 / ±0.05）；位置：上下左右平移；比例：宽 / 高各自倍率（非等比拉伸）；层级：单独给某条素材定 z-index；镜像：左右翻转
  - 开关：单条素材禁用 / 全部开启；音频：该素材的音效 / 背景音开关；暂停：该素材让游戏停顿几秒（默认 = max(时长-1, 0)）；胜利：试听胜利语音
- **武将筛选**：一排按钮按武将分组（势周瑜 / 势魏延 / 手杀曹髦 / 玄司马昭 / 势太史慈 / 势赵云 / 手杀神马超 / 手杀神姜维 / 谋关羽 +「全部」）；列表本身也按武将分组排
- **三条进度条也可调**：列表末尾的「神马超 / 势魏延 / 曹髦 进度条」以及「…进度条数字」是伪素材键，点一下出预览（曹髦预览直接 99，能看到火焰循环），可调尺寸 / 位置 / 比例 / 开关；**「手杀曹髦光环」**同属伪素材键 —— 点一下把光环挂出来预览（有对局就贴在本地武将框上），可调尺寸 / 位置 / 比例 / 层级 / 开关
- **六套预设**：默认（基准，不可调）/ 电脑版 / 手机版 / 自定义1 / 自定义2 / 自定义3 —— 切走时当前七张表自动存回当前预设；**除「默认」外都能直接调**（电脑版 / 手机版 里点「重置」是还原成内置参数）
  - 「默认」（基准）**全部不可调** —— 它就是原素材本来的样子，连三条进度条、它们的数字、碎裂 / 寂灭光柱也不许调；想调就切到 电脑版 / 手机版 / 自定义1~3
- **试听**：「音频」模式每行有「▶ 试听 / ⏹ 停」—— 直接播这条素材的音效和背景音接管（不受三个静音开关和单条音频开关影响，但吃「音效音量 / 背景音音量」）
- **记住位置与折叠**：拖到哪、收没收起都会记住，下次打开还原；万一拖出屏幕（或换了更小的窗口）会自动夹回可视区
- **锚点框**：「画布层级」那行的「锚点框：开 / 关」—— 开了以后点某条素材试看，会在屏幕上用红色虚线框描出它的锚点元素（全屏 / 将面框 / 手牌区 / 角色 / 进度条…），框上标着「锚点名 + 宽×高」，调尺寸 / 位置时能看清“单位框”在哪
- 支持搜索、循环预览、试看全部、「↺ 全部重置」、配置 **导出 / 导入**（含预设）、最小化、鼠标 / 触屏拖动
- 底部信息行：扩展版本 / 本体版本 / 素材指纹 / 缓存套数 / 缺失素材数 / 最近一条警告 / 最近一次触发（开了「记录最近触发」才有）
- **诊断按钮**：「导出」旁边的「诊断」，把 版本 / 指纹 / 缺失名单 / 关键设置 / 警告 / 最近触发（最多 20 条）拼成一段文本填进下面的文本框，点「复制」就能发出去排错

## FAQ
- **特效不播**：先看测试台「缺失」，非 0 说明素材不全（用你自己的含素材完整包重装）；如果警告里写着「无法加载 Spine 运行时」，把自备的 `libs/spine.js` 放好；再确认当前预设不是「默认」（基准是全 1.0，没调过的话观感就是裸比例）。
- **画面卡**：先开设置里的「性能优化」（默认关、不影响画面）；还不够再试「原生性能」或「精准画布」，或把渲染分辨率调到「推荐 1.5」、开「贴图闲置释放」。
- **想自己调**：切到 电脑版 / 手机版 / 自定义1~3（除「默认」外都能调）→ 调尺寸/位置/比例/层级/镜像 → 需要时「导出」备份；「默认」是基准（原素材本来的样子），全部不可调。
- **进度条不显示**：本地玩家不是那三位、或该条被测试台「开关」关掉、或技能被抹掉（会连带让位一起还原）。
- **导出在手机上找不到文件**：导出会同时把 JSON 填进面板文本框，「复制」按钮可拷进剪贴板。
- **本体升级后报错**：扩展会弹窗提示前后版本号，先重装本扩展最新版；仍报错请带上版本号反馈。
- **联机**：各端必须装同一份扩展包；扩展没有自定义联机消息通道，素材一致性只能靠同包保证（测试台指纹可对账）。
- **删除扩展**：先在设置里关掉「锁定扩展」，重开扩展菜单才会出现删除按钮。

## 文件
- `extension.js` 主逻辑（注册 / 设置项 / 钩子 / 各类 watcher）
- `src/` 模块：data（素材表 / 规则表 / 分组 / 标签）、rules（规则 → 触发技能）、media（播放入口）、spine（播放器）、handfx（手牌区常驻层轮询）、progress（三根进度条 + 数字 + 让位）、halo（向死存魏光环）、settings（配置读写 / 预设）、panel（测试台）、configItems（设置项文案）、audio、victory、notice、presets
- 本仓库不含 `libs/spine.js`（Spine Runtimes 3.6 运行时，需自备，见上文）
- 本仓库不含 `animation/` 骨骼素材、`audio/skill/` 音频、`audio/victory/` 胜利语音、`image/` 贴图（`image/progress/` 是三根进度条素材 + 数字图）
- `assets.manifest.json` 素材清单（文件 + 字节数 + 版本），运行时算指纹
- `CHANGELOG.md` 开发日志

## 许可
- 本仓库中作者自写的扩展代码与文档：MIT，见 [`LICENSE`](LICENSE)。
- Spine Runtimes（`libs/spine.js`）：版权归 Esoteric Software，适用 **Spine Runtimes Software License v2.5**（不是 MIT，也不是开源许可证）；本仓库不包含它，只在上文说明。
- 《三国杀移动版》的动画、贴图、音频素材：版权归原权利人，不在本仓库，也不在本仓库任何许可范围内。
