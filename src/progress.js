// 武将特效 · 进度条 2D 覆盖层（只给本地玩家画）
//   · 手杀神马超 mb_shen_machao：霆竖条（tingwei，满格 6）；寂灭已发动、还没被驭雳重置回未发动时用带锁版
//   · 势魏延 pot_weiyan：壮誓双列（左 potzhuangshi_directHit / 右 potzhuangshi_limit，一格一点、5 格封顶）
//   · 手杀曹髦 mb_caomao：潜龙道心剑形条（mbqianlong 20..99，按 25/50/75/99 刻度裁能量层，跨档闪光，99 金光）
// 画法照 素材\01_交付\进度条_无名杀显示方案.md；用独立的 2D canvas，不进 Spine 播放队列。
import { lib, game, ui, _status } from "../../../noname.js";
import { FX_ROOT, FX_SMC_FULL } from "./data.js";
import { recordFxVideoOp } from "./media.js";
import { isBrowser, fxWarn, fxFxEnabled, fxAnimationAllowed, fxHandShiftEnabled, resolvedZIndex, fxPixelRatioCap, layoutBox, isMediaDisabled, effectiveScale, effectiveOffset, effectiveAspect, layerOverride, PROGRESS_FOLLOW_KEYS, fxPerfOn, fxNativePerfOn, fxSharedAdd, fxSharedRemove, fxAnimPaused, fxFrameIntervalMs } from "./settings.js";

const PROGRESS_DIR = `${FX_ROOT}/image/progress/`;
const TICK_MS = 200;
const FRAME_MS = 1000 / 24; // 曹髦的预渲染帧是 24fps
const OVERLAY_ID = "texfx-progress-overlay";

const CM_W = 480;
const CM_H = 1014;
// 势魏延：两列槽 x=19..22 / 26..29，y=44..198（4 宽 × 155 高）
const WY_TOP = 44;
const WY_H = 155;
// 曹髦：25/50/75/99 对应能量层顶边 y
const CM_CUT = [
	[25, 679],
	[50, 540],
	[75, 399],
	[99, 255],
];

let canvas = null;
// 原生性能：覆盖层尺寸缓存 / 上一帧绘制时间（限帧）
let progressViewW = 0;
let progressViewH = 0;
let progressResizeObserver = null;
let lastOverlayDrawAt = 0;
// 录像回放：神马超进度条的「带锁版」（awakenedSkills 含 jimie）——回放里 awakenedSkills 没恢复，
// 靠录制时的开/关事件还原（skill 视频 op → tex_fx_video → smcLocked）
let smcLockedReplay = false;
let lastSmcLocked = null;

export function setSmcLockedReplay(on) {
	smcLockedReplay = !!on;
}

// 录像回放：三根进度条的「该不该显示」看 hasSkill（tingwei / potzhuangshi / mbqianlong）——
// 回放里技能是初始的（被换掉 / 失去技能判不出来）→ 录制时记开/关事件（skill 视频 op → tex_fx_video → barActive），回放用录下的值
const barActiveReplay = { smc: null, weiyan: null, caomao: null };
const lastBarActive = { smc: null, weiyan: null, caomao: null };

export function setBarActiveReplay(type, on) {
	if (type in barActiveReplay) {
		barActiveReplay[type] = !!on;
	}
}

function barActiveCheck(type, hasSkillNow) {
	if (_status && _status.video) {
		return barActiveReplay[type] !== false;
	}
	const active = !!hasSkillNow;
	if (lastBarActive[type] !== active) {
		lastBarActive[type] = active;
		recordFxVideoOp("barActive", null, [type, active]);
	}
	return active;
}
// 原生性能：只清上一帧画过的区域（不再整屏 clearRect）
let overlayDirty = null;
let overlayLastDirty = null;
function markOverlayDirty(x, y, w, h) {
	if (!(w > 0) || !(h > 0)) {
		return;
	}
	const pad = Math.max(48, Math.round(Math.max(w, h) * 0.15));
	const rect = { x: x - pad, y: y - pad, w: w + pad * 2, h: h + pad * 2 };
	if (!overlayDirty) {
		overlayDirty = rect;
		return;
	}
	const minX = Math.min(overlayDirty.x, rect.x);
	const minY = Math.min(overlayDirty.y, rect.y);
	const maxX = Math.max(overlayDirty.x + overlayDirty.w, rect.x + rect.w);
	const maxY = Math.max(overlayDirty.y + overlayDirty.h, rect.y + rect.h);
	overlayDirty = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
let g2d = null;
let tickTimer = null;
let rafId = null;
let tmpCanvas = null;

// —— 图片 ——
const imgCache = new Map();
function image(rel) {
	let el = imgCache.get(rel);
	if (!el) {
		el = new Image();
		el.src = `${lib.assetURL || ""}${PROGRESS_DIR}${rel}`;
		imgCache.set(rel, el);
	}
	return el;
}
function ready(el) {
	return !!el && el.complete && el.naturalWidth > 0;
}
const frameCache = {};
// 释放某一组帧（过一次的闪光组、不再用的火焰组）：只丢引用，解码贴图交给 GC
function releaseFrameGroup(names) {
	let changed = false;
	for (const name of Array.isArray(names) ? names : [names]) {
		if (frameCache[name]) {
			delete frameCache[name];
			changed = true;
		}
		for (const rel of Array.from(imgCache.keys())) {
			if (rel.startsWith(`caomao/${name}/`)) {
				imgCache.delete(rel);
			}
		}
	}
	if (changed) {
		cmLayer = null;
		cmLayerKey = "";
	}
	return changed;
}
// 曹髦帧组按需加载：用到第几帧才解码第几张（以前一上来就把 31 / 48 张全建 Image，约 250 MB）
function frameAt(name, count, idx) {
	let set = frameCache[name];
	if (!set) {
		set = frameCache[name] = new Array(count);
	}
	const i = ((Math.floor(idx) % count) + count) % count;
	if (!set[i]) {
		set[i] = image(`caomao/${name}/f${String(i).padStart(4, "0")}.png`);
	}
	return set[i];
}
// 把整组帧一次全建出来（同时发起加载）：逐帧现解码时那一帧还没加载完就画不出来 → 火焰 / 能量层「一亮一亮」
function ensureFrameGroup(name, count) {
	let set = frameCache[name];
	if (!set) {
		set = frameCache[name] = new Array(count);
	}
	for (let i = 0; i < count; i++) {
		if (!set[i]) {
			set[i] = image(`caomao/${name}/f${String(i).padStart(4, "0")}.png`);
		}
	}
	return set;
}
// 取当前帧；还没解码好就沿前面的帧往回找一个已能画的（刚出现那几拍不至于空掉）
function frameAtFallback(name, count, idx, back) {
	const maxBack = typeof back === "number" ? back : 8;
	for (let k = 0; k <= maxBack; k++) {
		const fr = frameAt(name, count, idx - k);
		if (ready(fr)) {
			return fr;
		}
	}
	return null;
}
// 释放曹髦帧组（不再显示 / 停用时；只丢引用，让浏览器自己回收解码后的贴图）
function releaseCaomaoFrames() {
	for (const name of Object.keys(frameCache)) {
		delete frameCache[name];
	}
	for (const rel of Array.from(imgCache.keys())) {
		if (rel.startsWith("caomao/")) {
			imgCache.delete(rel);
		}
	}
	cmLayer = null;
	cmLayerKey = "";
}
// 逐帧合成用的小画布（复用，避免每帧 new）
function scratch(w, h) {
	if (!tmpCanvas) {
		tmpCanvas = document.createElement("canvas");
	}
	if (tmpCanvas.width !== w) {
		tmpCanvas.width = w;
	}
	if (tmpCanvas.height !== h) {
		tmpCanvas.height = h;
	}
	const t = tmpCanvas.getContext("2d");
	t.setTransform(1, 0, 0, 1, 0, 0);
	t.globalCompositeOperation = "source-over";
	t.clearRect(0, 0, w, h);
	return t;
}

// 覆盖层的 z-index：比 spine 画布（resolvedZIndex()）低 1 ——
// 这样「浮在进度条上」的 spine 特效（神马超寂灭光柱、势魏延狂骨碎裂）会绘在条的上面
function overlayZ() {
	const base = Number(resolvedZIndex());
	return String(Number.isFinite(base) ? Math.max(0, base - 1) : resolvedZIndex());
}

// —— 覆盖层 canvas ——
function overlayHost() {
	if (ui && ui.arena && ui.window && !ui.window.classList.contains("hidden")) {
		return ui.arena;
	}
	return document.body;
}
function ensureCanvas() {
	if (!isBrowser) {
		return null;
	}
	if (canvas && canvas.parentNode) {
		// z-index 不在这里改：drawFrame 每次按当前进度条的「层级」覆盖值（没设就 overlayZ()）设
		return canvas;
	}
	const el = document.createElement("canvas");
	el.id = OVERLAY_ID;
	el.style.position = "fixed";
	el.style.left = "0px";
	el.style.top = "0px";
	el.style.width = "100%";
	el.style.height = "100%";
	el.style.pointerEvents = "none";
	el.style.visibility = "hidden";
	el.style.zIndex = overlayZ();
	overlayHost().appendChild(el);
	canvas = el;
	g2d = el.getContext("2d");
	if (typeof ResizeObserver === "function") {
		progressResizeObserver = new ResizeObserver((entries) => {
			for (const entry of entries) {
				progressViewW = entry.contentRect.width;
				progressViewH = entry.contentRect.height;
			}
		});
		progressResizeObserver.observe(el);
	}
	return el;
}
function syncCanvas() {
	const dpr = window.devicePixelRatio || 1;
	const cap = fxPixelRatioCap();
	const ratio = cap > 0 ? Math.min(dpr, cap) : dpr;
	const w = Math.max(fxPerfOn() && progressViewW > 0 ? progressViewW : canvas.clientWidth || window.innerWidth || 1, 1);
	const h = Math.max(fxPerfOn() && progressViewH > 0 ? progressViewH : canvas.clientHeight || window.innerHeight || 1, 1);
	const pw = Math.max(Math.round(w * ratio), 1);
	const ph = Math.max(Math.round(h * ratio), 1);
	if (canvas.width !== pw) {
		canvas.width = pw;
	}
	if (canvas.height !== ph) {
		canvas.height = ph;
	}
	g2d.setTransform(ratio, 0, 0, ratio, 0, 0);
	return { w, h };
}
function clearOverlay() {
	if (!canvas || !g2d) {
		return;
	}
	if (canvas.width) {
		g2d.setTransform(1, 0, 0, 1, 0, 0);
		g2d.clearRect(0, 0, canvas.width, canvas.height);
	}
	canvas.style.visibility = "hidden";
	overlayLastDirty = null;
	overlayDirty = null;
}

// —— 状态 ——
let cmLastCount = -1;
// 曹髦的过档闪光 / 99 金火计时；hitY = 闪光照哪个箭头点（25→676 / 50→537 / 75→396 / 99→257）
const CM_ARROW_Y = { 25: 676, 50: 537, 75: 396, 99: 257 };
// 曹髦条左侧贴的 4 个技能按钮（纯装饰、不能点）：id = spell_txt 编号（1251 清正 / 1252 酒诗 / 1253 放逐 / 1254 决进）
const CM_BUTTONS = [
	{ id: 1254, need: 99 },
	{ id: 1253, need: 75 },
	{ id: 1252, need: 50 },
	{ id: 1251, need: 25 },
];
const cmAnim = { dianliang: 0, dianliangshan: 0, hitY: 676 };

// —— 填充的升降动画：值从 from 线性走到 to（一点点涨/降，而不是直接跳）——
const VALUE_ANIM_MS = 260;
const valueAnim = {
	smc: { from: 0, to: 0, t0: 0 },
	wyL: { from: 0, to: 0, t0: 0 },
	wyR: { from: 0, to: 0, t0: 0 },
	cm: { from: 20, to: 20, t0: 0 },
};
// 重新开局/换将时第一次直接跳到目标值，不从旧值跑过来
let valueSnap = true;
function valueNow(a, now) {
	if (!a.t0) {
		return a.to;
	}
	// 切窗口/失焦再回来 rAF 时间戳可能倒回去 → 倒回去就当作播完了（不然填充会倒回旧值、又补一遍）
	if (now < a.t0) {
		return a.to;
	}
	const k = Math.max(0, Math.min(1, (now - a.t0) / VALUE_ANIM_MS));
	return a.from + (a.to - a.from) * k;
}
function valueStep(a, target, now) {
	if (valueSnap) {
		a.from = target;
		a.to = target;
		a.t0 = 0;
		return target;
	}
	if (a.to !== target) {
		a.from = valueNow(a, now);
		a.to = target;
		a.t0 = now;
	}
	return valueNow(a, now);
}
function valueBusy(a, now) {
	return a.t0 > 0 && now - a.t0 < VALUE_ANIM_MS;
}
let cmLayer = null;
let cmLayerKey = "";

function resetProgressState() {
	valueSnap = true;
	cmLastCount = -1;
	cmAnim.dianliang = 0;
	cmAnim.dianliangshan = 0;
	cmAnim.hitY = 676;
	cmLayerKey = "";
}

function readState(me) {
	const names = [me.name, me.name1, me.name2];
	const has = (n) => names.includes(n);
	// 失去对应技能了（换将 / 被拑技能 / 使命失败换技能…）→ 进度条也跟着消失
	const hasSkill = (id) => (typeof me.hasSkill === "function" ? me.hasSkill(id) : true);
	if (has("mb_shen_machao")) {
		if (!barActiveCheck("smc", hasSkill("tingwei"))) {
			return null;
		}
		const awakened = me.awakenedSkills || [];
		const lockedNow = awakened.includes("jimie");
		// 回放里 awakenedSkills 不在 → 用录下的值
		if (_status && _status.video) {
			return { type: "smc", count: me.countMark("tingwei"), locked: smcLockedReplay };
		}
		if (lastSmcLocked !== lockedNow) {
			lastSmcLocked = lockedNow;
			recordFxVideoOp("smcLocked", null, [lockedNow]);
		}
		return { type: "smc", count: me.countMark("tingwei"), locked: lockedNow };
	}
	if (has("pot_weiyan")) {
		// 忠傲使命成功（觉醒 potzhongao）后壮誓条不再显示 —— 并入同一判定并录制，回放里才不会再冒出来
		const zhuangshiOn = hasSkill("potzhuangshi") && !(me.awakenedSkills || []).includes("potzhongao");
		if (!barActiveCheck("weiyan", zhuangshiOn)) {
			return null;
		}
		return { type: "weiyan", left: me.countMark("potzhuangshi_directHit"), right: me.countMark("potzhuangshi_limit") };
	}
	if (has("mb_caomao")) {
		if (!barActiveCheck("caomao", hasSkill("mbqianlong"))) {
			return null;
		}
		return { type: "caomao", count: me.countMark("mbqianlong") };
	}
	return null;
}

// —— 位置：与「进度条让位」设置联动 ——
// 开了让位 → 塞在将面右缘与手牌区左缘中间那条空档（整条镜像翻转）；没开 → 手牌区最右端上方
// 武将牌整张卡的框（player 节点本身）：里面的 .avatar 元素四周有 7px 内缩，
// 拿它算会小一圈、贴不住卡片边缘
function cardBox(me) {
	return layoutBox(me) || (me.node && me.node.avatar ? layoutBox(me.node.avatar) : null);
}
// 三套素材的「实体边界」（alpha>=128 的 bbox）——对齐用这个，不用含发光的 alpha bbox：
// 发光边比实体多出 3~4px，拿它对齐会把条的实体往右推 4px，看着就差那么一点贴不上。
//   weiyan 47×230 → x 8..40 / y 7..223（主体 x 11..37，上下各带一个钩）
//   smc 26×230 → x 2..25 / y 0..230；caomao 480×1014 → 剑（bg 贴 162,167 的 157×680）实体 165..316 / 167..842
// ox0 = 含发光的外沿（alpha>20）——镜像时贴卡片那一侧用实体 x0 对齐，另一侧（朝手牌区）
// 给手牌区让位时得算到发光外沿，不然光晕会盖到第一张手牌上（神马超「右边出去一点点」就是这个）
// —— B2：三根进度条的配置表（数据都在这里，其余都是共用的）——
// 新加一根条：在这里加一条（key / numKey / mediaKey / 素材实体边界），再在 drawFrame 里加它的绘制分支。
// 锚点适配、进度条让位、测试台预览、调参（尺寸/位置/比例/层级/镜像）、开关、数字位置都自动跟上。
// fw/fh = 整图大小；x0..x1 / y0..y1 = 实体边界（alpha>=128 的 bbox）；ox0 = 含发光的外沿（镜像让位时算到它）
export const BAR_TABLE = {
	weiyan: { key: "prog_weiyan", numKey: "", mediaKey: "wy_kuanggu_jdt", fw: 47, fh: 230, x0: 8, x1: 40, y0: 7, y1: 223, ox0: 6 },
	smc: { key: "prog_smc", numKey: "prog_num_smc", mediaKey: "smc_jimie_bar", fw: 26, fh: 230, x0: 2, x1: 25, y0: 0, y1: 230, ox0: 1 },
	// caomao 的 ox0 按**含四个技能按钮**算：按钮原大小占合成坐标 [82..190]（宽 108 → 左缘 82）
	// 镜像（让位）时它翻到右边 → 手牌区让位得把按钮也算进去，不然牌会贴住按钮
	caomao: { key: "prog_caomao", numKey: "prog_num_caomao", mediaKey: "", fw: CM_W, fh: CM_H, x0: 165, x1: 316, y0: 167, y1: 842, ox0: 82 },
};

// 进度条的调参伪键（prog_smc / prog_weiyan / prog_caomao）
export function barKey(type) {
	return (BAR_TABLE[type] && BAR_TABLE[type].key) || "";
}

// 锚在进度条上的 spine 素材 → 对应哪一条进度条（碎裂 / 寂灭光柱 用）
export function barTypeOfMedia(mediaKey) {
	if (!mediaKey) {
		return null;
	}
	for (const type of Object.keys(BAR_TABLE)) {
		if (BAR_TABLE[type].mediaKey === mediaKey) {
			return type;
		}
	}
	return null;
}
// 「进度条让位」：要不要装（条现在到底在不在） + 该让多少（条现在实际占的位置）
//   · 条不显示 → on:false（手牌区还原）：不是那三位 / 势魏延忠傲已达成或失败 / 该条被测试台「开关」关掉 /
//     特效总开关或动画关掉 / 阵亡
//   · px = 进度条实体右缘到将面右缘的距离 + 6 余量（已经叠了测试台调好的尺寸 / 比例 / 位置）
export function progressHandShift() {
	const off = { on: false, px: 0 };
	// 结算后进度条不再显示，让位也一起还原（录像回放不挡）
	if (_status && _status.over && !_status.video) {
		return off;
	}
	const me = game && game.me;
	if (!me || (typeof me.isDead === "function" && me.isDead())) {
		return off;
	}
	if (!fxFxEnabled() || !fxAnimationAllowed()) {
		return off;
	}
	const state = readState(me);
	if (!state) {
		return off;
	}
	if (state.type === "weiyan" && (me.awakenedSkills || []).includes("potzhongao")) {
		return off;
	}
	const key = barKey(state.type);
	if (isMediaDisabled(key)) {
		return off;
	}
	const a = cardBox(me);
	if (!a || a.height < 8) {
		return off;
	}
	const base = anchorOf(me, state.type);
	if (!base) {
		return off;
	}
	const box = applyTuning(base, key);
	const c = BAR_TABLE[state.type];
	// 曹髦：四个按钮的尺寸 / 位置都可调（prog_cm_btn）→ 让位宽度也得跟着按钮走
	// （按钮偏移在镜像时取反，所以让位这头要把符号算对，不然按钮往右一调就压到手牌）
	let ox0 = c.ox0;
	if (state.type === "caomao") {
		const btnMul = effectiveScale("prog_cm_btn") || 1;
		const btnOffX = effectiveOffset("prog_cm_btn", "x") || 0;
		ox0 = Math.min(164, 190 + btnOffX * CM_W - 108 * btnMul);
	}
	// 镜像后（贴将面右缘时）外沿右 = 框左 + (fw - ox0)/fw * 框宽（算到发光外沿，不然光晕盖手牌）
	const contentRight = box.mirror ? box.x + ((c.fw - ox0) / c.fw) * box.w : box.x + (c.x1 / c.fw) * box.w;
	return { on: true, px: Math.max(16, Math.round(contentRight - a.right)) };
}

// 原生性能：锚点盒子缓存 150ms（对局里 DOM 每帧都在变，现测会强制同步回流）
let anchorBoxCache = null;
function anchorOf(me, type) {
	if (fxNativePerfOn()) {
		const now = Date.now();
		if (anchorBoxCache && anchorBoxCache.me === me && anchorBoxCache.type === type && now - anchorBoxCache.at < 150) {
			return anchorBoxCache.box;
		}
		const box = anchorOfRaw(me, type);
		anchorBoxCache = { me, type, at: now, box };
		return box;
	}
	return anchorOfRaw(me, type);
}
function anchorOfRaw(me, type) {
	const a = cardBox(me);
	if (!a || a.width < 4 || a.height < 4) {
		return null;
	}
	const handEl = ui && ui.handcards1Container ? ui.handcards1Container : ui && ui.me;
	const hand = handEl ? layoutBox(handEl) : null;
	const c = BAR_TABLE[type];
	const contentH = c.y1 - c.y0;
	// 让「可见部分」高度 = 卡片高 → 反推含透明边的整图该画多大
	// 让位开没开**只看设置**（不再看缝隙够不够宽）：CSS 生效有一拍延迟，用缝隙判断会让条
	// 先画在「手牌区最右端上方」再跳到将面旁（闪现）
	const shifted = fxHandShiftEnabled() && !!hand;
	// 尺寸只跟将面高走，**不再按空档宽缩**：空档宽是跟着条算出来的（progressHandShift），
	// 按空档缩会成反循环——主人把条往左调 → 空档变小 → 条又被缩一圈
	const h = Math.max(24, Math.round(a.height * (c.fh / contentH)));
	const w = Math.max(8, Math.round(h * (c.fw / c.fh)));
	// 框左边 → 可见内容左边的距离 / 框顶 → 可见内容顶的距离
	const dx = (c.x0 / c.fw) * w;
	const dy = (c.y0 / c.fh) * h;
	if (shifted) {
		// 贴紧卡片右缘（镜像翻转）：镜像后贴卡片那一侧是原图的右边，所以按 (fw-x1) 回退
		// → 实体左缘 = 卡片右缘，实体上下 = 卡片上下
		const rx = ((c.fw - c.x1) / c.fw) * w;
		return { x: Math.round(a.right - rx), y: Math.round(a.top - dy), w, h, mirror: true };
	}
	if (hand) {
		// 手牌区最右端上方：可见内容右边 = 手牌区右缘
		const rightPad = ((c.fw - c.x1) / c.fw) * w;
		return {
			x: Math.round(hand.right - w + rightPad),
			y: Math.round(hand.top - h - Math.max(6, Math.round(a.height * 0.05)) + ((c.fh - c.y1) / c.fh) * h),
			w,
			h,
			mirror: false,
		};
	}
	return { x: Math.round(a.right - dx), y: Math.round(a.top - dy), w, h, mirror: false };
}

// 数字的测试台调参（伪键 prog_num_smc / prog_num_caomao）：尺寸 = 字高倍率，位置 = 偏移（单位 框宽/框高）
function drawCountDigits(text, key, cx, topY, digH, boxW, boxH, mirror) {
	const mul = effectiveScale(key) || 1;
	const dH = Math.max(6, Math.round(digH * mul));
	// 位置偏移跟着进度条的朝向走：镜像（让位）时 x 取反 —— 没让位时「往左调 N」，让位后就是「往右 N」
	cx += (mirror ? -1 : 1) * effectiveOffset(key, "x") * boxW;
	topY -= effectiveOffset(key, "y") * boxH;
	markOverlayDirty(cx - dH * 2, topY - dH * 0.5, dH * 4, dH * 2);
	drawDigits(text, cx, topY, dH);
}

// —— 数字（不镜像）：手杀那套数字图 **redPoint**（138×54，每格 23×27；上排 0~5，下排 6~9，下排第五格是「新」字）——
// text 里非数字字符自动跳过；整体按 cx 居中，顶边 = topY，字高 = digH
// 字形实际只占格子里的 x 3..18（左右各 3 / 4 张空白）→ 字符前进只走 19 源像素，不然两位数字（如 99）分得太开
const DIGIT_ADVANCE = 19;
function drawDigits(text, cx, topY, digH) {
	const img = image("../redpoint.png");
	if (!ready(img)) {
		return;
	}
	const chars = String(text).split("");
	const dw = (digH * 23) / 27;
	const adv = (digH * DIGIT_ADVANCE) / 27;
	// 按 ink（字形实体）跨度居中：左起 3、宽 16（源像素），后接 adv × (位数-1)
	let dx = cx - ((3 / 27) * digH + ((16 / 27) * digH + adv * (chars.length - 1)) / 2);
	for (const ch of chars) {
		const d = ch.charCodeAt(0) - 48;
		if (d >= 0 && d <= 9) {
			const col = d < 6 ? d : d - 6;
			const row = d < 6 ? 0 : 1;
			g2d.drawImage(img, col * 23, row * 27, 23, 27, dx, topY, dw, digH);
		}
		dx += adv;
	}
}

// —— 神马超：26×230 底图（普通 di / 带锁 di_1）+ 11×177 填充 + 遮罩；带锁版再把锁(24×32)盖在 (1,99) ——
function drawSmc(x, y, w, h, state, v) {
	const di = image(state.locked ? "smc/di_1.png" : "smc/di.png");
	const fill = image("smc/fill.png");
	const mask = image("smc/mask.png");
	const p = Math.max(0, Math.min(v / FX_SMC_FULL, 1));
	const t = scratch(26, 230);
	const fh = Math.round(177 * p);
	if (fh > 0 && ready(fill) && ready(mask)) {
		// 9 参数：源矩形也从底部取 h 行（不能压扁整条）
		// 内槽在 di.png 里是 x 9..17（右 18 是亮框）：fill 实体宽 9（x 0..8），所以 dest x 要放 9
		// （之前放 8 → 左边 1px 溢出到框上，镜像后就是右边多出来的那一小条）
		t.drawImage(fill, 0, 177 - fh, 11, fh, 9, 31 + 177 - fh, 11, fh);
		t.globalCompositeOperation = "destination-in";
		t.drawImage(mask, 0, 0);
		t.globalCompositeOperation = "source-over";
	}
	if (ready(di)) {
		g2d.drawImage(di, x, y, w, h);
	}
	g2d.drawImage(tmpCanvas, 0, 0, 26, 230, x, y, w, h);
	if (state.locked) {
		const suo = image("smc/suo.png");
		if (ready(suo)) {
			g2d.drawImage(suo, x + (1 * w) / 26, y + (99 * h) / 230, (24 * w) / 26, (32 * h) / 230);
		}
	}
}

// —— 势魏延：47×230 底图 + 两列各 4×155 填充（左 x0=19 / 右 x0=26）各自用遮罩裁 ——
function drawWeiyan(x, y, w, h, state, l, r) {
	const bar = image("weiyan/bar01.png");
	const fill = image("weiyan/fill.png");
	if (ready(bar)) {
		g2d.drawImage(bar, x, y, w, h);
	}
	const cols = [
		{ count: l, x0: 19, mask: image("weiyan/mask_left.png") },
		{ count: r, x0: 26, mask: image("weiyan/mask_right.png") },
	];
	// 一格一格：1 点 = 1 格（底图 5 格，每格 155/5 = 31 高），超过 5 点按 5 格封顶
	const cellH = WY_H / 5;
	for (const col of cols) {
		const cells = Math.max(0, Math.min(5, col.count));
		const t = scratch(47, 230);
		const fh = Math.round(cellH * cells);
		if (fh > 0 && ready(fill) && ready(col.mask)) {
			t.drawImage(fill, 0, WY_H - fh, 4, fh, col.x0, WY_TOP + WY_H - fh, 4, fh);
			t.globalCompositeOperation = "destination-in";
			t.drawImage(col.mask, 0, 0);
			t.globalCompositeOperation = "source-over";
		}
		g2d.drawImage(tmpCanvas, 0, 0, 47, 230, x, y, w, h);
	}
}

// —— 曹髦：480×1014 公共相机拼图 ——
//   qianlong_bg 等比到 157×680 贴 (162,167) → 能量层（+16,-11 后按 cutFor(v)-11 裁）→ 阈值闪光 → 99 金光 → 数字
function cmCut(v) {
	if (v >= 99) {
		return 255;
	}
	if (v <= 25) {
		return Math.max(697, 679 + ((25 - v) * (679 - 540)) / 25);
	}
	for (let i = 0; i < CM_CUT.length - 1; i++) {
		const [v0, y0] = CM_CUT[i];
		const [v1, y1] = CM_CUT[i + 1];
		if (v <= v1) {
			return y0 + ((v - v0) * (y1 - y0)) / (v1 - v0);
		}
	}
	return 255;
}
function cmComposite(v, frameIdx) {
	const key = `${v}|${frameIdx}`;
	if (cmLayer && cmLayerKey === key) {
		return cmLayer;
	}
	if (!cmLayer) {
		cmLayer = document.createElement("canvas");
		cmLayer.width = CM_W;
		cmLayer.height = CM_H;
	}
	const c = cmLayer.getContext("2d");
	c.setTransform(1, 0, 0, 1, 0, 0);
	c.clearRect(0, 0, CM_W, CM_H);
	const cut = cmCut(v);
	if (cut < 697) {
		if (!frameCache.nengliang) {
			ensureFrameGroup("nengliang", 48);
		}
		const fr = frameAtFallback("nengliang", 48, frameIdx);
		if (fr) {
			const t = scratch(CM_W, CM_H);
			t.drawImage(fr, 16, -11);
			t.globalCompositeOperation = "destination-in";
			t.fillRect(0, cut - 11, CM_W, CM_H);
			t.globalCompositeOperation = "source-over";
			c.drawImage(tmpCanvas, 0, 0);
		}
	}
	cmLayerKey = key;
	return cmLayer;
}
// 播一段一次性帧（返回 true = 还在播）
function cmPlayOnce(name, count, start, now, x, y, w, h, ox, oy, sx, sy) {
	const idx = Math.floor((now - start) / FRAME_MS);
	if (idx < 0 || idx >= count) {
		return false;
	}
	const fr = frameAtFallback(name, count, idx);
	if (fr) {
		// 位移照方案：蓝层组（dianliang / dianliangshan）右移 16、上移 11；jihuo 火焰层右移 20、上移 43
		// x / y 轴分开缩（测试台调了「比例」时两个轴倍率不同，不能都拿 w 的比例）
		g2d.drawImage(fr, x + ox * sx, y + oy * sy, w, h);
	}
	return true;
}
// 曹髦左边贴的 4 个技能按钮（纯装饰，不能点）：决进 99 / 放逐 75 / 酒诗 50 / 清正 25
// 在「镜像变换之外」单独画 → 文字保持正向；位置跟剑一起镜像（让位时翻到另一边、箭头朝哪就贴哪）
// 大小：**用素材原大小**（不缩放）—— 480×1014 合成坐标里 1:1 画（各按钮宽窄就以素材为准）
function drawCaomaoButtons(x, y, w, h, state, mirror) {
	const sx = w / CM_W;
	const sy = h / CM_H;
	const right = 190;
	// 按钮大小 / 位置可在测试台调（伪键 prog_cm_btn）：「尺寸」= 缩放倍率，「位置」偏移单位 = 框宽/框高
	// x 偏移跟着镜像取反（跟数字一个规矩：让位前往左调 N，让位后就往右 N）
	const mul = effectiveScale("prog_cm_btn") || 1;
	const btnOffX = (mirror ? -1 : 1) * effectiveOffset("prog_cm_btn", "x") * CM_W;
	const btnOffY = effectiveOffset("prog_cm_btn", "y") * CM_H;
	for (const entry of CM_BUTTONS) {
		const unlocked = state.count >= entry.need;
		const qingzheng = entry.id === 1251;
		const cy = CM_ARROW_Y[entry.need] - btnOffY;
		const btnBg = image(`caomao/btn/${qingzheng ? "btn_unget.png" : unlocked ? "btn_normal.png" : "btn_gray.png"}`);
		const bw = (ready(btnBg) ? btnBg.naturalWidth : 108) * mul;
		const bh = (ready(btnBg) ? btnBg.naturalHeight : 52) * mul;
		// 合成坐标里按钮占 [right-bw, right]；mirror 时整体翻到另一边（宽度不变、文字不翻）
		const leftC = (mirror ? CM_W - right : right - bw) + btnOffX;
	markOverlayDirty(x + leftC * sx, y + (cy - bh / 2) * sy, bw * sx, bh * sy);
		if (ready(btnBg)) {
			g2d.drawImage(btnBg, x + leftC * sx, y + (cy - bh / 2) * sy, bw * sx, bh * sy);
		}
		const btnTxt = image(`caomao/btn/${unlocked ? "txt" : "txtg"}_${entry.id}.png`);
		if (ready(btnTxt)) {
			const tw = btnTxt.naturalWidth * mul;
			const th = btnTxt.naturalHeight * mul;
			g2d.drawImage(btnTxt, x + (leftC + bw / 2 - tw / 2) * sx, y + (cy - th / 2) * sy, tw * sx, th * sy);
		}
	}
}

function drawCaomao(x, y, w, h, state, now, v) {
	// x / y 轴分开缩：调了「比例」时两轴倍率不同（之前大小、偏移都只拿 w 的比例 → 剑和蓝层/火焰对不上）
	const sx = w / CM_W;
	const sy = h / CM_H;
	const bg = image("caomao/bg.png");
	if (ready(bg)) {
		g2d.drawImage(bg, x + 162 * sx, y + 167 * sy, 157 * sx, 680 * sy);
	}
	const frameIdx = Math.floor(now / FRAME_MS) % 48;
	g2d.drawImage(cmComposite(v, frameIdx), x, y, w, h);
	let animating = false;
	// 阈值闪光（dianliang / dianliangshan）不在剑中心：蓝条到哪个箭头就在那个点闪
	// （照素材方案：f0 亮度质心含蓝层 +16/−11 后 ≈ (258.1, 500.9) → 目标 x≈205，y = 箭头点）
	const flashOx = 16 + (205 - 258.1);
	const flashOy = -11 + ((cmAnim.hitY || CM_ARROW_Y[25]) - 500.9);
	if (cmAnim.dianliang) {
		if (!frameCache.dianliang) {
			ensureFrameGroup("dianliang", 18);
		}
		if (cmPlayOnce("dianliang", 18, cmAnim.dianliang, now, x, y, w, h, flashOx, flashOy, sx, sy)) {
			animating = true;
		} else {
			cmAnim.dianliang = 0;
			releaseFrameGroup("dianliang"); // 一次性动画播完就放（不再攒在内存里）
		}
	}
	if (cmAnim.dianliangshan) {
		if (!frameCache.dianliangshan) {
			ensureFrameGroup("dianliangshan", 6);
		}
		if (cmPlayOnce("dianliangshan", 6, cmAnim.dianliangshan, now, x, y, w, h, flashOx, flashOy, sx, sy)) {
			animating = true;
		} else {
			cmAnim.dianliangshan = 0;
			releaseFrameGroup("dianliangshan");
		}
	}
	// 火焰 / 金光循环帧：24fps 逐帧，靠调用方（drawFrame）在曹髦条显示期间保持 rAF
	// （帧率仍受「特效帧率上限」约束，默认 30；2.0 曾改成静止靠 200ms tick，实测一顿一顿地闪 → 改回常驻）
	if (state.count >= 99) {
		// 99：jihuo（偏移 +20 / -43）；另一组火焰（jihuoqian）用不上了，放掉
		if (frameCache.jihuoqian) {
			releaseFrameGroup("jihuoqian");
		}
		if (!frameCache.jihuo) {
			ensureFrameGroup("jihuo", 31);
		}
		const jFr = frameAtFallback("jihuo", 31, Math.floor(now / FRAME_MS));
		if (jFr) {
			g2d.drawImage(jFr, x + 20 * sx, y - 43 * sy, w, h);
		}
	} else {
		// <99：jihuoqian（偏移 +10 / 0）；jihuo 用不上，放掉
		if (frameCache.jihuo) {
			releaseFrameGroup("jihuo");
		}
		if (!frameCache.jihuoqian) {
			ensureFrameGroup("jihuoqian", 31);
		}
		const qFr = frameAtFallback("jihuoqian", 31, Math.floor(now / FRAME_MS));
		if (qFr) {
			g2d.drawImage(qFr, x + 10 * sx, y, w, h);
		}
	}
	return animating;
}

function updateCaomaoEvents(state, now) {
	const v = state.count;
	if (cmLastCount < 0) {
		cmLastCount = v;
	}
	if (v > cmLastCount) {
		// 跨过的最高阈值（25/50/75/99）：闪光在它对应的箭头点播
		const hit = [99, 75, 50, 25].find((t) => cmLastCount < t && v >= t);
		if (hit !== undefined) {
			cmAnim.hitY = CM_ARROW_Y[hit];
			cmAnim.dianliang = now;
			cmAnim.dianliangshan = now;
		}
	}
	cmLastCount = v;
}

// 测试台调参（尺寸 / 比例 / 位置）套到框上：drawFrame 画条 和 progressBarBox（spine 的 progressBar 锚点）共用
function applyTuning(box, progKey) {
	let { x, y, w, h } = box;
	const sScale = effectiveScale(progKey);
	const axScale = effectiveAspect(progKey, "x");
	const ayScale = effectiveAspect(progKey, "y");
	if (sScale !== 1 || axScale !== 1 || ayScale !== 1) {
		const cx = x + w / 2;
		const cy = y + h / 2;
		w *= sScale * axScale;
		h *= sScale * ayScale;
		x = cx - w / 2;
		y = cy - h / 2;
	}
	const offX = effectiveOffset(progKey, "x");
	const offY = effectiveOffset(progKey, "y");
	if (offX) {
		x += offX * box.w;
	}
	if (offY) {
		y -= offY * box.h;
	}
	return { x, y, w, h, mirror: box.mirror };
}
// 给 spine 的 "progressBar" 锚点用：进度条当前那块位置（布局坐标；条隐藏了也照算，失败动画还要用）
// 已经叠上了测试台的参数（尺寸/比例/位置）→ 碎裂、寂灭光柱会跟着进度条一起动
export function progressBarBox(mediaKey) {
	const me = game && game.me;
	if (me) {
		const state = readState(me);
		if (state) {
			const box = anchorOf(me, state.type);
			if (box) {
				// 「跟着进度条」的素材（碎裂 / 寂灭光柱）：它们自己的 effectiveScale / Offset / Aspect / Flip
				// 已指向那条进度条（settings 的 PROGRESS_FOLLOW_KEYS）→ 这里给**未叠调参的原始框**，不然会叠两次
				if (mediaKey && PROGRESS_FOLLOW_KEYS[mediaKey]) {
					return box;
				}
				const key = barKey(state.type);
				return applyTuning(box, key);
			}
		}
	}
	// 没有真实进度条时（测试台预览、本地不是那三位）→ 用对应武将的**预览条**那块位置，
	// 不再退回全屏（特效台里也能看到它跟进度条的相对位置）
	if (previewType) {
		return previewBox(previewType);
	}
	const type = barTypeOfMedia(mediaKey);
	if (type) {
		return previewBox(type);
	}
	return null;
}

// 测试台预览：不管本地玩家是谁都把那条进度条画出来（数值用示例值；有对局就贴将面旁，菜单里摆屏幕正中）
let previewType = null;
export function showProgressPreview(type) {
	previewType = type === "smc" || type === "weiyan" || type === "caomao" ? type : null;
	tick();
}
export function hideProgressPreview() {
	previewType = null;
	clearOverlay();
	resetProgressState();
}
function previewBox(type) {
	const me = game && game.me;
	if (me) {
		const near = anchorOf(me, type);
		if (near) {
			return near;
		}
	}
	const W = (isBrowser && window.innerWidth) || 800;
	const H = (isBrowser && window.innerHeight) || 600;
	const h = Math.max(60, Math.round(H * 0.6));
	const bar = BAR_TABLE[type] || BAR_TABLE.caomao;
	const aspect = bar.fw / bar.fh;
	const w = Math.max(10, Math.round(h * aspect));
	// 预览条也跟着「进度条让位」设置镜像：开着就跟游戏里一样是翻过来的那个朝向
	return { x: Math.round(W / 2 - w / 2), y: Math.round(H / 2 - h / 2), w, h, mirror: !!fxHandShiftEnabled() };
}

// 进度条那块覆盖层的 z-index（给 spine 用：锚在进度条上的碎裂 / 寂灭光柱 要比条高一级）
export function progressBarZ(mediaKey) {
	const type = barTypeOfMedia(mediaKey);
	if (!type) {
		return null;
	}
	const ov = layerOverride(barKey(type));
	if (ov !== null && ov !== undefined && Number.isFinite(Number(ov))) {
		return Number(ov);
	}
	const base = Number(overlayZ());
	return Number.isFinite(base) ? base : 0;
}

// 这条素材锚在进度条上时，进度条那块是不是镜像画的（让位 → mirror: true）——测试台显示「镜像：开」用
export function progressAnchorMirrored(mediaKey) {
	const box = progressBarBox(mediaKey);
	return !!(box && box.mirror);
}

// 画一帧；返回 true = 还需要继续 rAF（过档闪光 / 数值补间还在播）
// fromRaf = true 表示这次是从 rAF 循环里叫的：被帧率上限跳过时也要继续排下一帧（否则 rAF 当场就断了，只剩 200ms 的 tick）
function drawFrame(now, fromRaf) {
	if (!isBrowser) {
		return false;
	}
	// 页面隐藏 / 失焦：这一拍不画（画布保留上一帧），也不起 rAF
	if (fxAnimPaused()) {
		return false;
	}
	// 结算后不再画（录像回放走自己那一支，测试台预览不受影响）
	if (!previewType && _status && _status.over && !_status.video) {
		if (canvas && canvas.style.visibility !== "hidden") {
			clearOverlay();
			resetProgressState();
		}
		return false;
	}
	// 帧率上限（设置项「特效帧率上限」，默认 30）：没到间隔就跳过这一拍
	// —— 从 rAF 进来的要接着排下一帧（保 30fps）；tick 调用的直接等下一次 tick
	const gap = Math.max(fxFrameIntervalMs(), fxNativePerfOn() ? 30 : 0);
	if (gap > 0 && lastOverlayDrawAt && now - lastOverlayDrawAt < gap - 1) {
		return !!fromRaf;
	}
	lastOverlayDrawAt = now;
	if (!fxFxEnabled() || !fxAnimationAllowed()) {
		clearOverlay();
		resetProgressState();
		return false;
	}
	let state;
	let box;
	if (previewType) {
		// 测试台预览：示例值（神马超 4 / 势魏延 左3右2 / 曹髦 60）
		state =
			previewType === "smc"
				? { type: "smc", count: 4, locked: false }
				: previewType === "weiyan"
				? { type: "weiyan", left: 3, right: 2 }
				: { type: "caomao", count: 99 }; // 曹髦预览直接回 99：能看到火焰循环 + 能量层全亮
		box = previewBox(state.type);
		if (!box) {
			clearOverlay();
			return false;
		}
	} else {
		const me = game && game.me;
		if (!me || (typeof me.isDead === "function" && me.isDead())) {
			clearOverlay();
			resetProgressState();
			return false;
		}
		state = readState(me);
		if (!state) {
			clearOverlay();
			resetProgressState();
			return false;
		}
		// 势魏延：忠傲使命成功 / 失败之后进度条不再显示
		// （失败那一下的「狂骨碎裂」动画由 spine 播，锚点 progressBar 仍然算得出这块位置）
		if (state.type === "weiyan" && (me.awakenedSkills || []).includes("potzhongao")) {
			clearOverlay();
			return false;
		}
		if (state.type === "caomao") {
			updateCaomaoEvents(state, now);
		}
		box = anchorOf(me, state.type);
		if (!box) {
			clearOverlay();
			return false;
		}
	}
	// 测试台里的「进度条」伪素材键：尺寸 / 比例 / 位置 / 开关（跟 spine 素材同一张参数表）
	const progKey = barKey(state.type);
	if (isMediaDisabled(progKey)) {
		clearOverlay();
		return false;
	}
	if (!ensureCanvas()) {
		return false;
	}
	const size = syncCanvas();
	canvas.style.visibility = "visible";
	if (fxPerfOn() && overlayLastDirty) {
		g2d.clearRect(overlayLastDirty.x, overlayLastDirty.y, overlayLastDirty.w, overlayLastDirty.h);
	} else {
		g2d.clearRect(0, 0, size.w, size.h);
	}
	if (fxPerfOn()) {
		overlayDirty = null;
	}
	// 测试台调参（尺寸 / 比例 / 位置）
	const tuned = applyTuning(box, progKey);
	let { x, y, w, h, mirror } = tuned;
	markOverlayDirty(x, y, w, h);
	// 「层级」：这三条的 layer 覆盖值 → 覆盖层画布的 z-index（没设就 overlayZ()，比 spine 画布低 1）
	const layerZ = layerOverride(progKey);
	const zNow = layerZ !== null && layerZ !== undefined ? String(layerZ) : overlayZ();
	if (canvas.style.zIndex !== zNow) {
		canvas.style.zIndex = zNow;
	}
	// 曹髦左边的 4 个技能按钮（装饰）：在镜像变换之前、按镜像后的位置画 → 文字正向，且先画（在剑下面一层）
	if (state.type === "caomao") {
		drawCaomaoButtons(x, y, w, h, state, mirror);
	}
	g2d.save();
	if (mirror) {
		// 镜像翻转（进度条塞在将面与手牌区中间时用）
		g2d.translate(x + w, y);
		g2d.scale(-1, 1);
		g2d.translate(-x, -y);
	}
	let keep = false;
	if (state.type === "smc") {
		const v = valueStep(valueAnim.smc, state.count, now);
		drawSmc(x, y, w, h, state, v);
		keep = valueBusy(valueAnim.smc, now);
	} else if (state.type === "weiyan") {
		const l = valueStep(valueAnim.wyL, state.left, now);
		const r = valueStep(valueAnim.wyR, state.right, now);
		drawWeiyan(x, y, w, h, state, l, r);
		keep = valueBusy(valueAnim.wyL, now) || valueBusy(valueAnim.wyR, now);
	} else {
		const v = valueStep(valueAnim.cm, state.count, now);
		// 曹髦条的能量层 / 火焰是 24fps 循环帧 → 显示期间保持 rAF（跟 1.7 一样）
		// （2.0 一度改成「只在闪光 / 补间时跑 rAF、静止走 200ms tick」，实测火焰一亮一亮 → 改回）
		drawCaomao(x, y, w, h, state, now, v);
		keep = true;
	}
	valueSnap = false;
	g2d.restore();
	// 数字不镜像：用手杀那套数字图（image/redpoint.png；旧的 digits.png 已不用）。位置照手杀截图：
	//   · 神马超：条顶端「冠」里居中 → 26×230 原图坐标系字形底 y≈20.6、字高 8
	//   · 势魏延：不显示数字
	//   · 曹髦：剑**顶**那团火焰/尖里居中（480×1014 坐标系：顶 y≈199、字高≈42）
	if (state.type === "smc") {
		// 26×230 坐标系：字形底 20.6、字高 8 → 顶边 12.6
		const k = h / 230;
		drawCountDigits(String(state.count), BAR_TABLE.smc.numKey, x + w / 2, y + 12.6 * k, Math.max(8, Math.round(8 * k)), w, h, mirror);
	} else if (state.type === "caomao") {
		// 数字基准 = 能量条（剑身）中线 **231**（nengliang 含 +16 偏移后 x 180..282）
		// 镜像（让位）时它也翻到 480−231 = 249 —— 之前写死 240（对称中心）→ 让位后相对剑身就偏了
		// 480×1014 坐标里 top ≈ 198、字高 ≈ 46
		const k = h / CM_H;
		const cxComp = mirror ? CM_W - 231 : 231;
		drawCountDigits(String(state.count), BAR_TABLE.caomao.numKey, x + (cxComp * w) / CM_W, y + 198 * k, Math.max(9, Math.round(46 * k)), w, h, mirror);
	}
	if (fxPerfOn()) {
		overlayLastDirty = overlayDirty;
	}
	return keep;
}

function rafLoop(now) {
	rafId = null;
	try {
		if (drawFrame(now, true)) {
			if (fxPerfOn()) {
				rafId = -1;
				fxSharedAdd(rafLoop);
			} else {
				rafId = requestAnimationFrame(rafLoop);
			}
		} else if (fxPerfOn()) {
			fxSharedRemove(rafLoop);
		}
	} catch (error) {
		fxWarn("进度条刷新失败：", error);
		if (fxPerfOn()) {
			fxSharedRemove(rafLoop);
		}
	}
}
// 曹髦条现在是不是真的在显示（决定曹髦帧组留不留）
function caomaoBarActive() {
	if (previewType) {
		return previewType === "caomao" && !isMediaDisabled(barKey("caomao"));
	}
	if (!fxFxEnabled() || !fxAnimationAllowed()) {
		return false;
	}
	const me = game && game.me;
	if (!me || (typeof me.isDead === "function" && me.isDead())) {
		return false;
	}
	if (isMediaDisabled(barKey("caomao"))) {
		return false;
	}
	const state = readState(me);
	return !!(state && state.type === "caomao");
}
// 结算收尾（src/settle.js）：把遮罩层收起来 + 释放曹髦帧组
export function hideProgressOverlay() {
	previewType = null;
	clearOverlay();
	resetProgressState();
	if (Object.keys(frameCache).length) {
		releaseCaomaoFrames();
	}
}

function tick() {
	if (!isBrowser) {
		return;
	}
	try {
		// 曹髦帧组只在曹髦条显示时持有：换将 / 失去技能 / 停用 / 关总开关 / 结算后就释放
		if (Object.keys(frameCache).length && !caomaoBarActive()) {
			releaseCaomaoFrames();
		}
		if (rafId !== null && rafId !== undefined) {
			return;
		}
		if (drawFrame(performance.now())) {
			if (fxPerfOn()) {
				rafId = -1;
				fxSharedAdd(rafLoop);
			} else {
				rafId = requestAnimationFrame(rafLoop);
			}
		}
	} catch (error) {
		fxWarn("进度条刷新失败：", error);
	}
}

export function startProgressWatcher() {
	if (!isBrowser || tickTimer) {
		return;
	}
	tickTimer = setInterval(tick, TICK_MS);
	tick();
}
export function stopProgressWatcher() {
	if (tickTimer) {
		clearInterval(tickTimer);
		tickTimer = null;
	}
	if (rafId !== null && rafId !== undefined) {
		cancelAnimationFrame(rafId);
		rafId = null;
	}
	fxSharedRemove(rafLoop);
	if (progressResizeObserver) {
		progressResizeObserver.disconnect();
		progressResizeObserver = null;
	}
	if (canvas && canvas.parentNode) {
		canvas.parentNode.removeChild(canvas);
	}
	canvas = null;
	g2d = null;
	releaseCaomaoFrames();
	imgCache.clear();
	resetProgressState();
}
