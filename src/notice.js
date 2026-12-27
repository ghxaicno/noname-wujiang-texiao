// 武将特效 · 版本更新提示（首次进新版本时弹一次自建弹窗）
import { lib, game } from "../../../noname.js";
import { FX_VERSION } from "./data.js";

// 版本号存在这个键里（不带 extension_ 前缀，导入新版本不会被清掉）
const SEEN_KEY = "texfx_seenVersion";
// 提示内容有实质改动时把这个数字 +1，旧的值不等于新值就会再弹一次
const NOTICE_REV = 3;
const SEEN_VALUE = `${FX_VERSION}#${NOTICE_REV}`;

// 简明的更新内容：新版本只需要在最上面加一条
const FX_CHANGELOG = {
	"1.10": [
		"武将特效 1.10：支持录像回放特效（含常驻层 / 进度条状态 / 光环 / 武翊徽记 / 胜利语音 / 音效）",
		"新增谋吕布「无双」与胜利语音；势赵云改绑本体新武将（pot_zhaoyun / potwuyi）并加武翊阶段徽记；适配本体 1.11.6.2～1.11.7",
		"公开纯代码版不附带 libs/spine.js / 许可文本 / 素材，运行前请自备（见 README）",
	],
	"1.02": [
		"武将特效 1.02：新增设置项——启用特效（总开关）、同一特效最小间隔（秒）、特效帧率上限；渲染异常自动停用 / 连续帧数 / 间歇警告",
		"设置项重组为 6 组，性能 / 预载与内存 / 排查（高级）默认收起；测试台可拖锚点框、新增外部规则表与卡牌规则骨架；帮助页加设置项说明",
		"公开纯代码版不附带 libs/spine.js / 许可文本 / 素材，运行前请自备（见 README）",
	],
	"1.01": [
		"武将特效 1.01：新增「性能优化」「原生性能」「精准画布」和「自适应分辨率阈值（ms）」设置，解决部分卡顿",
		"光环 / 手牌区常驻层改为事件驱动刷新；手机默认仅预加载参战武将；卸载时释放 GL 资源",
		"公开纯代码版仍不附带 libs/spine.js / 许可文本 / 素材，运行前请自备（见 README）",
	],
	"1.0": [
		"武将特效 1.0（GitHub 首发版）",
		"公开纯代码版不附带 libs/spine.js / 许可文本 / 素材，运行前请自备（见 README）；私有完整包保留运行时与许可声明",
		"测试台新增「诊断」按钮：一键把 版本 / 指纹 / 缺失名单 / 关键设置 / 警告 / 最近触发 拼成文本",
		"新增设置「记录最近触发（排查用）」（默认关）：测试台底部显示最近一次触发，诊断里列最近 20 条",
		"新增菜单 → 其它 → 帮助 → 「武将特效」帮助页；扩展简介变短，详细说明都在帮助页",
		"三根进度条、势周瑜雄姿字 / 技能名、势魏延壮誓·忠傲·狂骨、手杀曹髦决进·道心条、玄司马昭昭凶、势太史慈振锋、谋关羽武圣、光环、胜利语音、测试台九模式",
	],
	"1.6": [
		"新增三根手杀式进度条（手杀神马超 / 势魏延 / 手杀曹髦，只显本地玩家）；设置新增「进度条让位」",
		"新增 势周瑜雄姿字与技能名、势魏延壮誓 / 忠傲 / 狂骨、玄司马昭昭凶、势太史慈振锋、谋关羽武圣、光环",
		"测试台扩到九模式（调参：尺寸 / 位置 / 比例 / 层级 / 镜像；其它：开关 / 音频 / 暂停 / 胜利）",
		"设置新增 渲染分辨率 / 预加载素材 / 贴图闲置释放（闲置时间·保留套数）/ 三项音量",
		"胜利语音补到 8 位武将（按已发动形态选）",
	],
	"1.5": [
		"新增 手杀神马超（寂灭 / 霆威 / 驭雳）与 手杀神姜维（神霈 / 回天 / 回天死亡）",
		"新增 anchor: \"player\"（按指定角色将面取框）；将面上 / 将面下两块画布互不压层级",
		"测试台按武将分组排序，叠加层 / 跟随层可单独调参",
	],
	"1.4": [
		"势赵云：框放大 / 框粒子；手牌区与武将框锚点自适应",
		"测试台新增「比例」模式；六套参数预设；循环预览 / 试看全部",
		"参数导出 / 导入",
	],
	"1.3": [
		"拆分模块，扩展入口瘦身（行为不变）",
		"暂停时长改为「动画时长 − 1 秒」，不再受游戏速度影响",
		"测试台：位置步长 0.01/0.05、暂停 ±0.01/±0.05、循环预览、▶ 试看全部（可停止）",
		"测试台：新增「特效：开/关」总开关",
		"测试台：导出/导入参数（可选保存位置与文件）",
		"新增 音效音量 / 背景音音量（%）设置",
		"缺失素材自动重试（3 次仍失败才自动关闭）",
		"预载改成分批，并在测试台显示进度",
	],
};

export function showUpdateNotice() {
	if (typeof window === "undefined" || typeof document === "undefined") {
		return;
	}
	const seen = lib.config[SEEN_KEY];
	if (seen === SEEN_VALUE) {
		return;
	}
	// 先记下已提示，避免每次进游戏都弹
	lib.config[SEEN_KEY] = SEEN_VALUE;
	try {
		game.saveConfig(SEEN_KEY, SEEN_VALUE);
	} catch (error) {}
	const lines = FX_CHANGELOG[FX_VERSION] || [];
	if (!lines.length) {
		return;
	}
	// 自建弹窗：引擎 CSS 会把 div 强制 position:absolute（文字会叠在一起），所以卡片与行都用 span + position:static
	const mask = document.createElement("div");
	mask.style.cssText =
		"position:fixed;left:0px;top:0px;width:100%;height:100%;transition:none;z-index:10000003;" +
		"background:rgba(0,0,0,0.55);text-align:center;padding-top:16vh;box-sizing:border-box;overflow:auto";
	const card = document.createElement("span");
	card.style.cssText =
		"display:inline-block;position:static;vertical-align:top;text-align:left;transition:none;" +
		"background:rgba(18,18,22,0.97);border:1px solid #555;border-radius:8px;padding:12px 16px;" +
		"box-shadow:0 6px 24px rgba(0,0,0,0.7);color:#eee;font-size:13px;line-height:1.75;" +
		"max-width:min(90vw,420px);box-sizing:border-box;white-space:normal";
	const makeRow = (style) => {
		const row = document.createElement("span");
		row.style.cssText = "display:block;position:static;transition:none;white-space:normal;" + (style || "");
		return row;
	};
	const title = makeRow("font-size:15px;font-weight:bold;margin-bottom:8px;color:#ffd76e");
	title.textContent = `武将特效 已更新到 ${FX_VERSION}`;
	card.appendChild(title);
	for (const line of lines) {
		const item = makeRow("margin:2px 0");
		item.textContent = "· " + line;
		card.appendChild(item);
	}
	const foot = makeRow("font-size:11px;opacity:0.7;margin-top:10px");
	foot.textContent = "详细说明见扩展目录 README / CHANGELOG；这个提示每个版本只弹一次。";
	card.appendChild(foot);
	const btnRow = makeRow("text-align:right;margin-top:12px");
	const btn = document.createElement("span");
	btn.textContent = "知道了";
	btn.style.cssText =
		"display:inline-block;position:static;transition:none;padding:5px 16px;font-size:13px;cursor:pointer;" +
		"border:1px solid #666;border-radius:6px;background:rgba(120,180,255,0.28);color:#eee;white-space:nowrap";
	const closeNotice = () => {
		try {
			mask.remove();
		} catch (error) {}
	};
	btn.onclick = closeNotice;
	btn.addEventListener("touchend", (event) => {
		event.preventDefault();
		closeNotice();
	});
	btnRow.appendChild(btn);
	card.appendChild(btnRow);
	mask.appendChild(card);
	document.body.appendChild(mask);
}
