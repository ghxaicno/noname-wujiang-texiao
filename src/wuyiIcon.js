// 势赵云「武翊」阶段徽记（壹 / 贰 / 叁 / 肆）：本地玩家武将牌右上角，升档时从小到大出来一次
// 档位 = player.storage.potwuyi（本局从手牌使用或打出过的基本牌牌名）的长度，1..4
// 轮询：自己不 setInterval —— 由 handfx.js 的 600ms 心跳调 refreshWuyiIconNow()
// 回放里这个 storage 不会重建 → 靠录制时记的档位事件（skill 视频 op → tex_fx_video → wuyiLevel）
import { game, _status } from "../../../noname.js";
import { isBrowser, fxWarn, fxFxEnabled, fxAnimationAllowed, isMediaDisabled, effectiveScale, effectiveOffset, effectiveAspect, layerOverride, fxFixedRect, fxViewSize } from "./settings.js";
import { fxLayerVisible } from "./presence.js";
import { FX_IMAGE } from "./data.js";
import { recordFxVideoOp } from "./media.js";

const WUYI_CHAR = "pot_zhaoyun";
const WUYI_SKILL = "potwuyi";
const WUYI_STORAGE = "potwuyi";
// 素材 png 原像素 1:1（壹 44×46 / 贰 48×50 / 叁 52×50 / 肆 54×56）
const WUYI_SIZES = [
	[44, 46],
	[48, 50],
	[52, 50],
	[54, 56],
];
const WUYI_ICON_URLS = [1, 2, 3, 4].map((n) => `${FX_IMAGE}szy_wuyi_icon${n}.png`);
// 测试台伪素材键（跟 halo_cm / prog_* 一样只存调参：尺寸 / 位置 / 比例 / 层级 / 开关）
const WUYI_KEY = "wuyi_szy";

let iconNode = null;
let currentLevel = 0;
let lastRecordedLevel = -1;
let wuyiLevelReplay = 0;
let lastPlace = null; // { left, top } 上次算到的位置（武将框量不到时沿用）
let wuyiPreviewOn = false;

function removeIcon() {
	if (iconNode && iconNode.parentNode) {
		iconNode.parentNode.removeChild(iconNode);
	}
	iconNode = null;
	lastPlace = null;
}

function makeIcon() {
	const node = document.createElement("div");
	node.className = "texfx-wuyi-icon";
	node.style.cssText =
		"position:fixed;display:none;background-repeat:no-repeat;background-size:100% 100%;" +
		"pointer-events:none;z-index:2147483000;transform-origin:50% 50%;";
	document.body.appendChild(node);
	return node;
}

// 从小到大出来（约 0.22s，带一点过冲）
function popIn(node) {
	try {
		if (node && typeof node.animate === "function") {
			node.animate(
				[
					{ transform: "scale(0.3)", opacity: 0.25 },
					{ transform: "scale(1.12)", opacity: 1, offset: 0.68 },
					{ transform: "scale(1)", opacity: 1 },
				],
				{ duration: 220, easing: "ease-out" }
			);
		}
	} catch (error) {}
}

function avatarRect(player) {
	const avatar = player && player.node && player.node.avatar ? player.node.avatar : null;
	// 换算成 body 局部坐标（documentZoom ≠ 1 时 body 被 scale，position:fixed 会再缩放一次）
	return fxFixedRect(avatar);
}

// 画到 level 档（0 = 不显示）；forcedRect 不给就按传入玩家量武将牌
function applyLevel(level, player, forcedRect) {
	level = Math.max(0, Math.min(Number(level) || 0, 4));
	if (level <= 0) {
		removeIcon();
		currentLevel = 0;
		return;
	}
	if (!iconNode) {
		iconNode = makeIcon();
	}
	const [bw, bh] = WUYI_SIZES[level - 1];
	// 测试台调参：尺寸（倍率）/ 比例（宽高各自）/ 位置（偏移，单位 = 武将框宽高，+x 右 / +y 上）/ 层级
	const scale = effectiveScale(WUYI_KEY) || 1;
	const aspectX = effectiveAspect(WUYI_KEY, "x");
	const aspectY = effectiveAspect(WUYI_KEY, "y");
	const w = Math.max(8, Math.round(bw * scale * aspectX));
	const h = Math.max(8, Math.round(bh * scale * aspectY));
	const changed = currentLevel !== level;
	if (changed) {
		iconNode.style.backgroundImage = `url("${WUYI_ICON_URLS[level - 1]}")`;
	}
	iconNode.style.width = `${w}px`;
	iconNode.style.height = `${h}px`;
	// 位置：武将牌右上角（贴右上角内侧）+ 测试台偏移
	const rect = forcedRect || avatarRect(player);
	if (rect) {
		lastPlace = {
			left: Math.round(rect.right - w + effectiveOffset(WUYI_KEY, "x") * rect.width),
			top: Math.round(rect.top - effectiveOffset(WUYI_KEY, "y") * rect.height),
		};
	}
	if (!lastPlace) {
		iconNode.style.display = "none";
		return;
	}
	iconNode.style.left = `${lastPlace.left}px`;
	iconNode.style.top = `${lastPlace.top}px`;
	const zOverride = layerOverride(WUYI_KEY);
	const z = zOverride === null || zOverride === undefined ? 2147483000 : Math.round(Number(zOverride));
	iconNode.style.zIndex = String(z);
	iconNode.style.display = "block";
	if (changed) {
		popIn(iconNode);
	}
	currentLevel = level;
}

function levelOf(player) {
	// 四条统一：武将名 + 拥有武翊 + 未阵亡 + 对局进行中
	if (!fxLayerVisible(player, WUYI_CHAR, WUYI_SKILL)) {
		return 0;
	}
	const used = player.storage && player.storage[WUYI_STORAGE];
	const n = Array.isArray(used) ? used.length : 0;
	return Math.max(0, Math.min(n, 4));
}

// 测试台预览用的「武将框」矩形：对局中有本地武将框就用它，没有就摆屏幕中间
function previewRect() {
	const r = avatarRect(game && game.me);
	if (r) {
		return r;
	}
	const view = fxViewSize();
	const vw = view.width;
	const vh = view.height;
	const w = Math.max(110, Math.round(Math.min(vw, vh) * 0.28));
	const h = Math.round(w * 1.35);
	return { left: vw / 2 - w / 2, top: vh / 2 - h / 2, width: w, height: h, right: vw / 2 + w / 2, bottom: vh / 2 + h / 2 };
}

function wuyiIconTick() {
	if (!isBrowser) {
		return;
	}
	try {
		// 录像回放：storage 不重建 → 只用录下来的档位（回放结束撤掉）
		if (_status && _status.video) {
			// 回放也走总开关 / 单条开关 / 低配门控（跟骨骼特效一致）
			const replayOff = _status.over || !fxFxEnabled() || !fxAnimationAllowed() || isMediaDisabled(WUYI_KEY);
			applyLevel(replayOff ? 0 : wuyiLevelReplay, game && game.me);
			return;
		}
		if (!fxFxEnabled()) {
			applyLevel(0, game && game.me);
			return;
		}
		// 测试台预览：不管是不是势赵云都挂出来（显示「肆」；有对局贴本地武将框，没对局摆屏幕中间）
		if (wuyiPreviewOn) {
			applyLevel(4, null, previewRect());
			return;
		}
		if (isMediaDisabled(WUYI_KEY)) {
			applyLevel(0, game && game.me);
			return;
		}
		const me = game && game.me;
		const level = levelOf(me);
		// 录像：档位变化记一条（0..4）
		if (lastRecordedLevel !== level) {
			lastRecordedLevel = level;
			recordFxVideoOp("wuyiLevel", null, [level]);
		}
		applyLevel(level, me);
	} catch (error) {
		fxWarn("武翊徽记刷新失败：", error);
	}
}

export function refreshWuyiIconNow() {
	try {
		wuyiIconTick();
	} catch (error) {}
}

export function setWuyiLevelReplay(level) {
	wuyiLevelReplay = Math.max(0, Math.min(Number(level) || 0, 4));
	wuyiIconTick();
}

// 测试台预览：点这条就挂出来（跟光环 / 进度条预览一个套路）
export function showWuyiPreview() {
	wuyiPreviewOn = true;
	wuyiIconTick();
}

export function hideWuyiPreview() {
	wuyiPreviewOn = false;
	removeIcon();
	currentLevel = 0;
	try {
		wuyiIconTick();
	} catch (error) {}
}

// 不再自己开定时器：这里只做首刷 / 收尾，600ms 轮询由 handfx 的心跳调 refreshWuyiIconNow()
export function startWuyiIconWatcher() {
	if (!isBrowser) {
		return;
	}
	wuyiIconTick();
}

// 结算收尾（src/settle.js）：把徽记从画面上收掉
export function clearWuyiIcon() {
	removeIcon();
	currentLevel = 0;
}

export function stopWuyiIconWatcher() {
	removeIcon();
	currentLevel = 0;
	// 回放 / 预览标志一并复位
	wuyiPreviewOn = false;
	wuyiLevelReplay = 0;
	lastRecordedLevel = -1;
}
