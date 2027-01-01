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
	"2.0": [
		"正式版 2.0：整体修复（默认预载改「仅参战武将」、贴图闲置释放默认开、性能优化默认开、帧率上限默认 30）",
		"曹髦进度条：帧组按需加载 / 离场释放、不再常驻 rAF（只在闪光与补间时跑）、进度条也受限帧",
		"手机 / 界面缩放下光环与武翊徽记坐标修正；常驻层统一按 武将 + 技能 + 未阵亡 + 对局中 判定",
		"结算自动收尾：撤掉光环 / 徽记 / 循环层、交还本体 BGM；关总开关、开静音即时交还 BGM",
		"测试台：「试看全部」跳过循环素材并能跑完、关面板停住预览、导入与外部规则表加校验（脏数据不再卡住对局）",
		"修复：回放里势魏延忠傲成功后进度条重现；光环 / 徽记回放不尊重总开关与单条开关",
	],
	"1.7": [
		"武将特效第一代最终版（版本号约定：以后每次改动写成 1.7.YYYYMMDDHHMM）",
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
	// 精确版本号没条目就回退到主版本号（2.0.2026xxxx → 2.0），不然永远弹不出提示
	const major = String(FX_VERSION).split(".").slice(0, 2).join(".");
	const lines = FX_CHANGELOG[FX_VERSION] || FX_CHANGELOG[major] || [];
	if (!lines.length) {
		return; // 确实没内容：不写 seen，以后补上条目还能弹
	}
	// 有内容才记下已提示，避免每次进游戏都弹
	lib.config[SEEN_KEY] = SEEN_VALUE;
	try {
		game.saveConfig(SEEN_KEY, SEEN_VALUE);
	} catch (error) {}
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
