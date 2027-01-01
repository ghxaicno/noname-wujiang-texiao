// 武将特效 · 扩展设置项（config 对象）与设置项文案样式
import { FX_CFG, fxKeepLimit } from "./settings.js";
import { game } from "../../../noname.js";
import { openTestPanel } from "./panel.js";
import { toggleGroup } from "./menuCollapse.js";
import { stopBgm } from "./audio.js";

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
		__fxGroupTitle: true,
		init: false,
		onclick() {
			return false;
		},
	};
}

// 可折叠的分组标题：默认收起，点标题展开 / 收起（状态记在 texfx_showAdvanced，见 src/menuCollapse.js）
function fxGroupTitleToggle(text, color) {
	const item = fxGroupTitle(text, color);
	delete item.nopointer;
	item.__fxGroupToggle = text;
	item.onclick = function () {
		toggleGroup(item.__fxGroupToggle);
		return false;
	};
	return item;
}

function fxStyledIntro(title, lines) {
	const head = `<div style="font-weight:bold;margin-bottom:4px">${title}</div>`;
	const body = (lines || [])
		.map(([key, desc]) => `<div style="margin:2px 0"><span style="color:#f0c86a">${key}</span>：<span style="opacity:.85">${desc}</span></div>`)
		.join("");
	return head + body;
}

const FX_ITEMS = {
	// —— 安全 ——
	分组安全: fxGroupTitleToggle("安全", "#ffd9d9"),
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
	开启: {
		name: fxStyledName("启用特效（总开关）", "#ffd54a"),
		init: true,
		onclick(value) {
			game.saveConfig(FX_CFG.enabled, !!value);
			// 关掉总开关时立刻把接管的背景音交还本体 BGM
			if (!value) {
				stopBgm();
			}
		},
		intro: fxStyledIntro("特效总开关（跟测试台「其它 → 特效：开/关」是同一个）", [
			["开启（默认）", "骨骼特效 / 进度条 / 光环 / 胜利语音都正常"],
			["关闭", "游戏内全都不播（接管的背景音立即交还本体 BGM）；测试台预览仍能看"],
		]),
	},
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
	渲染异常自动停用: {
		name: fxStyledName("渲染异常自动停用"),
		init: true,
		intro: fxStyledIntro("某个特效渲染连续出错时自动停用它（默认开）", [
			["开启（默认）", "连续抛错到阈值 → 停掉这次播放 + 停用该素材（测试台里点「已关闭」能开回来）"],
			["关闭", "只记警告、不停用素材（播放继续，可能每帧都在报错）"],
		]),
	},
	渲染异常连续帧数: {
		name: fxStyledName("渲染异常连续帧数"),
		init: "3",
		input: true,
		onblur() {
			const value = Math.min(Math.max(Math.round(Number(this.innerHTML) || 3), 1), 10);
			this.innerHTML = String(value);
			game.saveConfig(FX_CFG.faultFrames, String(value));
		},
		intro: fxStyledIntro("连续抛错几帧才停用（默认 3）", [
			["3（默认）", "连续 3 帧都抛错才停用；中间成功一帧就清零"],
			["1", "错一次就停用"],
			["范围", "1~10"],
		]),
	},
	渲染异常间歇警告: {
		name: fxStyledName("渲染异常间歇警告"),
		init: true,
		intro: fxStyledIntro("没到阈值时也留一条警告（默认开）", [
			["开启（默认）", "同一素材每分钟最多一条，免得间歇出错完全静默"],
			["关闭", "只有真到阈值停用那一下才写警告"],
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
	同一特效最小间隔: {
		name: fxStyledName("同一特效最小间隔（秒）"),
		init: "0",
		input: true,
		onblur() {
			const value = Math.min(Math.max(Math.round(Number(this.innerHTML) || 0), 0), 60);
			this.innerHTML = String(value);
			game.saveConfig(FX_CFG.throttle, String(value));
		},
		intro: fxStyledIntro("同一条素材连续触发时，隔多久之内不再播（默认 0 = 不限）", [
			["0（默认）", "不限，跟以前一样每次都播"],
			["1 / 2", "同一条素材 1 / 2 秒内的后续触发直接跳过（不进队列）"],
			["范围", "0~60；不影响测试台预览 / 进度条 / 光环 / 胜利语音"],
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
	分组性能: fxGroupTitleToggle("性能", "#d8f0ff"),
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
		init: "match",
		item: {
			all: "全部素材（≈1.7 GB 贴图）",
			match: "仅参战武将（默认）",
			off: "关闭",
		},
		intro: fxStyledIntro("开局后台预热素材", [
			["仅参战武将（默认）", "只载本局武将用得到的特效素材，省内存；手机（触屏）固定这一档"],
			["全部素材（≈1.7 GB 贴图）", "高内存： 39 套骨骼 / 131 张贴图全量解码，约 1.7 GB 常驻，低配设备容易卡顿或显存不足"],
			["关闭", "最省，首播可能卡一下"],
		]),
	},
	贴图闲置释放: {
		name: fxStyledName("贴图闲置释放"),
		init: true,
		intro: fxStyledIntro("开启后回收闲置素材", [
			["开启（默认）", "每 15 秒扫一次：先按套数封顶，再按闲置时间回收（正在播的不动）"],
			["关闭", "一直缓存，再播零等待，但贴图常驻内存"],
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
		init: true,
		intro: fxStyledIntro("不影响画面的纯省开销优化（默认开）", [
			["开启（默认）", "每帧少扫顶点 / 补间零分配 / 同帧复用测量 / 共享 rAF / 全静帧跳过 / 进度条只清脏区 / 预加载分批、音效复用、镜像取景框预热"],
			["关闭", "走原来的写法（开销高一点，画面一样）"],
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
	特效帧率上限: {
		name: fxStyledName("特效帧率上限"),
		init: "f30",
		item: {
			f30: "30（默认）",
			f45: "45",
			f60: "60",
			off: "不限",
		},
		intro: fxStyledIntro("骨骼动画与进度条每秒最多画几帧（省电用）", [
			["30（默认）", "常驻循环层不再按屏幕刷新率空转；静态 / 慢变画面看起来无差别"],
			["45 / 60 / 不限", "更高帧率选项；不限 = 跟屏幕刷新率走"],
			["说明", "到上限就跳过这一帧；光环 / 仅 DOM 图标不在限制之内"],
		]),
	},
	// —— 声音 ——
	分组声音: fxGroupTitleToggle("声音", "#ece7ff"),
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
		onclick(value) {
			game.saveConfig(FX_CFG.muteBgm, !!value);
			// 静音一开就立刻交还本体 BGM（不用等下一次触发 / 阵亡）
			if (value) {
				stopBgm();
			}
		},
		intro: fxStyledIntro("全局关闭背景音接管（本体 BGM 保持不变）", [
			["开启", "正在播的特效背景音立即交还本体 BGM；之后不再接管"],
			["关闭（默认）", "技能带背景音时接管，直到阵亡 / 对局结束自动交还"],
		]),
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
		intro: fxStyledIntro("相对本体音量的倍率（不是绝对音量）", [
			["100（默认）", "完全跟随游戏里的音效音量"],
			["0", "相当于静音动画音效"],
			["50", "减半"],
			["范围", "0~200，相对本体音量；超过 100% 的部分会被夹回 100%（本体音量已满时 150 / 200 跟 100 一样响）"],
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
			["范围", "0~200，相对本体音量；超过 100% 的部分会被夹回 100%"],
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
			["范围", "0~200，相对本体背景音音量；超过 100% 的部分会被夹回 100%（本体静音时开到 200% 也没声）"],
		]),
	},
	// —— 预载与内存 ——
	分组预载: fxGroupTitleToggle("预载与内存", "#d6f5e3"),
	// —— 排查（高级）——
	分组排查: fxGroupTitleToggle("排查（高级）", "#ffe0cc"),
};

// —— 设置项的分组与顺序：设置页里看到的顺序 = 下面这张表 ——
// （上面的 FX_ITEMS 只负责定义，分组标题和先后都改这里：加/拆组只动这张表）
const FX_CONFIG_ORDER = [
	// 安全
	"分组安全",
	"锁定扩展",
	// 特效
	"分组特效",
	"开启",
	"特效测试台",
	"只播我自己的特效",
	"同一特效最小间隔",
	"特效层级",
	"全局不透明度",
	"进度条让位",
	// 性能
	"分组性能",
	"性能优化",
	"原生性能",
	"自适应分辨率阈值",
	"渲染分辨率",
	"特效帧率上限",
	"精准画布",
	// 预载与内存
	"分组预载",
	"预加载素材",
	"贴图闲置释放",
	"闲置时间",
	"保留套数",
	// 声音
	"分组声音",
	"静音动画音效",
	"静音背景音",
	"静音胜利语音",
	"音效音量",
	"胜利语音音量",
	"背景音音量",
	// 排查（高级）
	"分组排查",
	"记录最近触发",
	"渲染异常自动停用",
	"渲染异常连续帧数",
	"渲染异常间歇警告",
];

export const FX_CONFIG = {};
for (const key of FX_CONFIG_ORDER) {
	if (FX_ITEMS[key]) {
		FX_CONFIG[key] = FX_ITEMS[key];
	}
}

// 折叠分组：可折叠标题（带 __fxGroupToggle）后面、到下一个分组标题之前的选项都打上 __fxGroup，
// 折叠 / 展开的 DOM 处理在 src/menuCollapse.js
let fxCollapseGroup = "";
for (const key of FX_CONFIG_ORDER) {
	const item = FX_ITEMS[key];
	if (!item) {
		continue;
	}
	if (item.__fxGroupTitle) {
		fxCollapseGroup = item.__fxGroupToggle || "";
		continue;
	}
	if (fxCollapseGroup) {
		item.__fxGroup = fxCollapseGroup;
	}
}

// —— 帮助页里的「设置项说明」：按 FX_CONFIG 的分组 / 顺序 + 每个选项的 intro 自动拼出来
// （一份来源：以后改选项的 intro，帮助里自动跟着变）——
export function fxSettingsHelp() {
	const plain = (html) => String(html || "").replace(/<[^>]+>/g, "");
	let out = "<div style='margin-top:8px;font-size:13px;font-weight:bold;color:#ffd76e'>设置项说明（按设置页的分组顺序）</div>";
	for (const key of FX_CONFIG_ORDER) {
		const item = FX_ITEMS[key];
		if (!item) {
			continue;
		}
		if (item.__fxGroupTitle) {
			out += `<div style="margin:7px 0 1px;font-weight:bold;font-size:13px;color:#9ecbff">▍${plain(item.name)}</div>`;
			continue;
		}
		out += `<div style="margin:4px 0 0;font-size:12px;line-height:1.55"><b>${plain(item.name)}</b></div>`;
		if (item.intro) {
			out += `<div style="margin:0 0 0 6px;font-size:12px;line-height:1.5;opacity:0.92">${item.intro}</div>`;
		}
	}
	return out;
}
