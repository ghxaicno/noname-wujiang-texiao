// 武将特效 · 扩展设置项（config 对象）与设置项文案样式
import { FX_CFG, fxKeepLimit } from "./settings.js";
import { game } from "../../../noname.js";
import { openTestPanel } from "./panel.js";

// —— 设置项文案样式（引擎把 name 当 innerHTML、intro 也按 HTML 插入）——
function fxStyledName(text, color) {
	// 不传颜色：保持原版样式（只有分组标题带颜色）
	if (!color) {
		return text;
	}
	// 传了颜色：给单个选项上色（配发光，防止被美化包压暗）
	return `<span style="font-weight:bold;color:${color} !important;-webkit-text-fill-color:${color} !important;text-shadow:0 0 5px ${color},0 0 10px ${color}80,0 1px 1px rgba(0,0,0,0.85)">${text}</span>`;

}

// 设置分组标题行（不可点开、点了也不切换状态）
function fxGroupTitle(text, color) {
	return {
		// 左侧色条用 background 画：不依赖文字填充色，即使字被压暗也能看出分组颜色
		name: `<span style="display:inline-block;padding:0 8px 0 9px;border-radius:3px;background:linear-gradient(90deg,${color || "#8b9bb0"}55,transparent 85%) !important;color:${color || "#8b9bb0"} !important;-webkit-text-fill-color:${color || "#8b9bb0"} !important;font-weight:bold;letter-spacing:1px;text-shadow:0 0 6px ${color || "#8b9bb0"}90">▍${text}</span>`,
		clear: true,
		nopointer: true,
		init: false,
		onclick() {
			return false;
		},
	};
}

function fxStyledIntro(title, lines) {
	const head = `<div style="font-weight:bold;margin-bottom:4px">${title}</div>`;
	const body = (lines || [])
		.map(([key, desc]) => `<div style="margin:2px 0"><span style="color:#f0c86a">${key}</span>：<span style="opacity:.85">${desc}</span></div>`)
		.join("");
	return head + body;
}

export const FX_CONFIG = {
	// —— 安全 ——
	分组安全: fxGroupTitle("安全", "#ffd9d9"),
	// 放在最前面，与引擎追加的「删除此扩展」拉远距离，避免误点
	锁定扩展: {
		name: fxStyledName("锁定扩展（防误删）"),
		init: true,
		intro: fxStyledIntro("锁定后隐藏「删除此扩展」", [
			["开启（默认）", "菜单不显示删除项，底层也拒绝删除"],
			["关闭", "需确认；关后重开菜单才出现删除"],
		]),
		onclick(value) {
			// value 为切换后的状态；false = 想解除保护，需再次确认
			if (!value) {
				const ok = typeof window.confirm === "function" && window.confirm("解除锁定后，扩展菜单里会重新出现「删除此扩展」（游戏原生两步确认）。\n确定要解除防误删锁定吗？");
				if (!ok) {
					return false; // 返回 false 让引擎把开关拨回去
				}
			}
			game.saveConfig(FX_CFG.lock, !!value);
			return undefined;
		},
	},
	// —— 特效调试 ——
	分组特效: fxGroupTitle("特效", "#fff1c0"),
	特效测试台: {
		name: fxStyledName("特效测试台", "#ffd54a"),
		clear: true,
		intro: fxStyledIntro("点开调参面板（修改自动保存）", [
			["尺寸 / 位置 / 比例 / 层级 / 镜像", "数值微调；进度条也可调参试看"],
			["开关 / 音频 / 暂停 / 胜利", "单独关某条动画或音效、暂停时长"],
			["", "鼠标/触屏可拖面板"],
		]),
		onclick() {
			openTestPanel();
			return false;
		},
	},
	记录最近触发: {
		name: fxStyledName("记录最近触发（排查用）"),
		init: false,
		intro: fxStyledIntro("把规则触发的记录留最近 20 条（只在内存里，不写配置）", [
			["开启", "测试台底部显示最近一条；「诊断」按钮里列出最近 20 条"],
			["关闭（默认）", "不记录"],
			["用途", "素材没播时，能分清是「没触发」还是「触发了没播」"],
		]),
	},
	只播我自己的特效: {
		name: fxStyledName("只播我自己的特效"),
		init: false,
		intro: fxStyledIntro("只播本地玩家自己触发的特效", [
			["关闭（默认）", "谁放技能都播（AI 武将的技能也会全屏播）"],
			["开启", "只有你自己（本地玩家）的武将触发时才播"],
			["不受影响", "进度条 / 光环 / 手牌区龙鳞、测试台预览、胜利语音"],
		]),
	},
	全局不透明度: {
		name: fxStyledName("全局不透明度（%）"),
		init: "100",
		input: true,
		onblur() {
			const value = Math.min(Math.max(Math.round(Number(this.innerHTML) || 100), 0), 100);
			this.innerHTML = String(value);
			game.saveConfig(FX_CFG.opacity, String(value));
		},
		intro: fxStyledIntro("所有骨骼特效统一乘一个透明度", [
			["100（默认）", "原样"],
			["50", "全部半透明"],
			["0", "完全看不见（相当于关掉视觉）"],
			["范围", "0~100；不影响进度条 / 光环图标"],
		]),
	},
	特效层级: {
		name: fxStyledName("特效层级"),
		init: "cards",
		item: {
			top: "最顶层",
			loading: "盖住加载画面",
			normal: "盖住全部界面",
			poplayer: "盖住弹窗层",
			cards: "盖住卡面（默认）",
			same: "与界面同级（最低）",
		},
		intro: fxStyledIntro("画布 z-index，越大越靠上", [
			["盖住卡面（默认）", "棋盘/卡面之上，弹窗层仍会盖住"],
			["更高档", "盖住弹窗 / 全部界面 / 加载画面 / 最顶层"],
			["最低档", "与界面同级，会被卡面盖住"],
		]),
	},
	进度条让位: {
		name: fxStyledName("进度条让位"),
		init: false,
		intro: fxStyledIntro("给进度条腾位置（只在本地玩家是 手杀神马超 / 手杀曹髦 / 势魏延 时生效）", [
			["开启", "只有手牌区右移 70 像素（武将牌不动），进度条就塞在将面和手牌区中间"],
			["关闭（默认）", "布局不动；进度条改放到手牌区最右端的上方"],
		]),
	},
	// —— 性能 ——
	分组性能: fxGroupTitle("性能", "#d8f0ff"),
	渲染分辨率: {
		name: fxStyledName("渲染分辨率"),
		init: "native",
		item: {
			native: "原生",
			r200: "类原生 2.0",
			r175: "近原生 1.75",
			r150: "推荐 1.5",
			r125: "省电 1.25",
			r100: "很省 1.0",
			r085: "最省 0.85",
		},
		intro: fxStyledIntro("特效画布像素密度上限（不动游戏界面）", [
			["原生（默认）", "最清晰，最吃性能"],
			["推荐 1.5", "清晰与帧率平衡"],
			["省电 / 很省 / 最省", "1.25 / 1.0 / 0.85，适合集显手机"],
		]),
	},
	预加载素材: {
		name: fxStyledName("预加载素材"),
		init: "all",
		item: {
			all: "全部素材（默认）",
			match: "仅参战武将",
			off: "关闭",
		},
		intro: fxStyledIntro("开局后台预热素材", [
			["全部素材（默认）", "开局就把所有素材载入，首播都流畅；占内存最多"],
			["仅参战武将", "只载本局用得到的，省内存"],
			["关闭", "最省，首播可能卡一下"],
		]),
	},
	贴图闲置释放: {
		name: fxStyledName("贴图闲置释放"),
		init: false,
		intro: fxStyledIntro("开启后回收闲置素材", [
			["关闭（默认）", "一直缓存，再播零等待"],
			["开启", "启用下面两项：先按套数封顶，再按闲置时间回收"],
		]),
	},
	闲置时间: {
		name: fxStyledName("闲置时间（分钟）"),
		init: "5",
		input: true,
		onblur() {
			const value = Math.min(Math.max(Math.round(Number(this.innerHTML) || 5), 1), 120);
			this.innerHTML = String(value);
			game.saveConfig(FX_CFG.idleMinutes, String(value));
		},
		intro: fxStyledIntro("多少分钟没用就回收", [
			["1~120，默认 5", "仅总开关开启时生效；每 15 秒扫描一次"],
		]),
	},
	保留套数: {
		name: fxStyledName("保留套数"),
		init: "3",
		input: true,
		onblur() {
			const value = Math.min(Math.max(Math.round(Number(this.innerHTML) || 3), 1), fxKeepLimit());
			this.innerHTML = String(value);
			game.saveConfig(FX_CFG.keep, String(value));
		},
		intro: fxStyledIntro(`缓存最多留几套（1~${fxKeepLimit()}）`, [
			["默认 3", "仅总开关开启时生效；超出就回收最久未用的"],
		]),
	},
	性能优化: {
		name: fxStyledName("性能优化"),
		init: false,
		intro: fxStyledIntro("不影响画面的纯省开销优化（默认关）", [
			["开启", "每帧少扫顶点 / 补间零分配 / 同帧复用测量 / 共享 rAF / 全静帧跳过 / 进度条只清脏区 / 预加载分批、音效复用、镜像取景框预热"],
			["关闭（默认）", "走原来的写法"],
		]),
	},
	原生性能: {
		name: fxStyledName("原生性能"),
		init: false,
		intro: fxStyledIntro("可能影响画面（位置 / 帧率 / 清晰度）的激进优化（默认关）", [
			["开启", "锚点与元素矩形 150ms 缓存（位置最多慢 0.15s）、进度条限 30fps、自适应分辨率、关 MSAA、颜色兜底 30 帧扫一次"],
			["建议", "和上面的「性能优化」一起开"],
		]),
	},
	自适应分辨率阈值: {
		name: fxStyledName("自适应分辨率阈值（ms）"),
		init: "12",
		input: true,
		onblur() {
			const value = Math.min(Math.max(Math.round(Number(this.innerHTML) || 12), 6), 40);
			this.innerHTML = String(value);
			game.saveConfig(FX_CFG.autoRatioMs, String(value));
		},
		intro: fxStyledIntro("「原生性能」里的自适应分辨率：平均每帧超过这个 ms 就自动降一档（默认 12）", [
			["6~40，默认 12", "低于阈值的 40% 连续 4 次再慢慢升回"],
		]),
	},
	精准画布: {
		name: fxStyledName("精准画布"),
		init: false,
		intro: fxStyledIntro("只画锚点那一块（GPU scissor），省填充率", [
			["开启", "锚在将面 / 手牌区 / 进度条等上面的层只光栅化它那块（含放大余量），全屏层不受影响"],
			["关闭（默认）", "整块画布都参与光栅化"],
		]),
	},
	// —— 声音 ——
	分组声音: fxGroupTitle("声音", "#ece7ff"),
	静音动画音效: {
		name: fxStyledName("静音动画音效"),
		init: false,
		intro: fxStyledIntro("全局关闭技能动画音效（不动本体 BGM）", [
			["开启", "技能动画音效全关；胜利语音仍由「静音胜利语音」单独控制"],
		]),
	},
	静音背景音: {
		name: fxStyledName("静音背景音"),
		init: false,
		intro: fxStyledIntro("全局关闭背景音接管（本体 BGM 保持不变）"),
	},
	静音胜利语音: {
		name: fxStyledName("静音胜利语音"),
		init: false,
		intro: fxStyledIntro("对局胜利后不播专属胜利语音", [
			["关闭（默认）", "胜利时按武将形态播一条胜利语音"],
			["开启", "不播胜利语音（测试台「胜利」模式试听仍能出声）"],
			["与「静音动画音效」", "互不影响：那个只管动画音效"],
		]),
	},
	音效音量: {
		name: fxStyledName("音效音量（%）"),
		init: "100",
		input: true,
		onblur() {
			const value = Math.min(Math.max(Math.round(Number(this.innerHTML) || 100), 0), 200);
			this.innerHTML = String(value);
			game.saveConfig(FX_CFG.sfxVolume, String(value));
		},
		intro: fxStyledIntro("在游戏音量基础上再乘一个倍率", [
			["100（默认）", "完全跟随游戏里的音效音量"],
			["0", "相当于静音动画音效"],
			["50 / 150", "减半 / 放大一半"],
			["范围", "0~200"],
		]),
	},
	胜利语音音量: {
		name: fxStyledName("胜利语音音量（%）"),
		init: "100",
		input: true,
		onblur() {
			const value = Math.min(Math.max(Math.round(Number(this.innerHTML) || 100), 0), 200);
			this.innerHTML = String(value);
			game.saveConfig(FX_CFG.victoryVolume, String(value));
		},
		intro: fxStyledIntro("胜利语音单独的音量倍率", [
			["100（默认）", "跟随游戏里的音效音量"],
			["0", "等于静音胜利语音"],
			["不跟随「音效音量（%）」", "调技能音效的响度不会影响胜利语音"],
			["范围", "0~200"],
		]),
	},
	背景音音量: {
		name: fxStyledName("背景音音量（%）"),
		init: "100",
		input: true,
		onblur() {
			const value = Math.min(Math.max(Math.round(Number(this.innerHTML) || 100), 0), 200);
			this.innerHTML = String(value);
			game.saveConfig(FX_CFG.bgmVolume, String(value));
		},
		intro: fxStyledIntro("接管后的背景音单独调响度", [
			["100（默认）", "跟随游戏里的背景音音量"],
			["0", "相当于静音背景音"],
			["范围", "0~200"],
		]),
	},
};
