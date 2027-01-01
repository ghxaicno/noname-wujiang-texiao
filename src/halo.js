// 曹髦「向死存魏」光环图标：决进发动后（awakenedSkills 含 mbjuejin）在本人武将牌上方挂一个小图标
// 点一下弹说明气泡（照手杀：半透明黑底 + 白字）。纯展示，不动游戏逻辑。
import { game, _status } from "../../../noname.js";
import { isBrowser, fxFxEnabled, fxAnimationAllowed, fxWarn, effectiveScale, effectiveOffset, effectiveAspect, isMediaDisabled, layerOverride, fxFixedRect, fxViewSize } from "./settings.js";
import { fxIsChar, fxGameRunning } from "./presence.js";
import { FX_IMAGE } from "./data.js";
import { recordFxVideoOp } from "./media.js";

const HALO_CHAR = "mb_caomao";
const HALO_SKILL = "mbjuejin";
const HALO_ICON_URL = `${FX_IMAGE}halo/halo_10021.png`;
// 手上没有独立贴图，照 0011 截图里的文字
const HALO_TEXT = "【向死存魏】\n当【酒】、【桃】、【闪】进入弃牌堆时，将之移出游戏。";
const TICK_MS = 2000;

// 测试台里的伪素材键（跟 prog_* 一样只存调参，实际画在这里）
const HALO_KEY = "halo_cm";
// 测试台预览用的哨兵（当 haloNodes 的 key）
const PREVIEW_KEY = { preview: true };
let haloPreviewOn = false;

// player → { icon, tip }
const haloNodes = new Map();
let haloTimer = null;

// 录像回放：光环的挂 / 撤靠录制时记的事件驱动（skill 视频 op → tex_fx_video → halo；回放里 awakenedSkills 不在）
let haloReplayOn = false;

function recordHalo(on) {
	recordFxVideoOp("halo", null, [!!on]);
}

export function setHaloReplay(on) {
	haloReplayOn = !!on;
	try {
		haloTick();
	} catch (error) {}
}

function haloWanted(player) {
	if (!player) {
		return false;
	}
	if (!fxIsChar(player, HALO_CHAR)) {
		return false;
	}
	// 结算后（或者回放里）不显示
	if (!fxGameRunning()) {
		return false;
	}
	// 注意：**不判阵亡** —— 手杀里曹髦死了光环还在（唯一显式豁免，仅对局进行中有效）
	const awakened = player.awakenedSkills || [];
	return awakened.includes(HALO_SKILL);
}

function makeNode(player) {
	const icon = document.createElement("div");
	icon.className = "texfx-halo-icon";
	icon.style.cssText =
		"position:fixed;display:none;background-repeat:no-repeat;background-size:100% 100%;" +
		"cursor:pointer;pointer-events:auto;z-index:2147483000;";
	icon.style.backgroundImage = `url("${HALO_ICON_URL}")`;
	const tip = document.createElement("div");
	tip.className = "texfx-halo-tip";
	tip.style.cssText =
		"position:fixed;display:none;box-sizing:border-box;padding:6px 10px;background:rgba(12,12,14,0.85);" +
		"border:1px solid rgba(255,255,255,0.35);border-radius:4px;color:#fff;font-size:13px;line-height:1.5;" +
		"white-space:pre-line;max-width:240px;pointer-events:none;z-index:2147483001;";
	tip.textContent = HALO_TEXT;
	icon.onclick = () => {
		tip.style.display = tip.style.display === "block" ? "none" : "block";
	};
	document.body.appendChild(icon);
	document.body.appendChild(tip);
	const entry = { icon, tip };
	haloNodes.set(player, entry);
	return entry;
}

function placeNode(player, entry, forcedRect) {
	// 手机版 #me 整块比武将牌大得多（手牌区等也在里面）→ 先取武将框里的头像节点（跟 spine 的 self 锚点同一套），没有才退回去量 player
	// 坐标要换算成 body 局部坐标：documentZoom ≠ 1 时 body 带 transform: scale，position:fixed 会被再缩放一次
	const avatar = player && player.node && player.node.avatar ? player.node.avatar : null;
	const target = avatar || player;
	const rect = forcedRect || fxFixedRect(target);
	const usable = !!(rect && rect.width >= 8 && rect.height >= 8);
	if (usable) {
		// 测试台调参：尺寸（倍率）、比例（宽 / 高各自）、位置（偏移，单位 = 武将框宽 / 高，+x 右 / +y 上）
		const scale = effectiveScale(HALO_KEY) || 1;
		const aspectX = effectiveAspect(HALO_KEY, "x");
		const aspectY = effectiveAspect(HALO_KEY, "y");
		const baseH = Math.max(18, Math.round(rect.height * 0.17));
		entry.h = Math.max(8, Math.round(baseH * scale * aspectY));
		entry.w = Math.max(6, Math.round(((baseH * 47) / 55) * scale * aspectX));
		entry.left = Math.round(rect.left + rect.width / 2 - entry.w / 2 + effectiveOffset(HALO_KEY, "x") * rect.width);
		entry.top = Math.round(rect.top - entry.h + 4 - effectiveOffset(HALO_KEY, "y") * rect.height);
	}
	// 主人阵亡 / 控件没了 → 用上次算的位置继续显示（手杀：曹髦死了光环还在）
	if (entry.left === undefined) {
		entry.icon.style.display = "none";
		entry.tip.style.display = "none";
		return;
	}
	entry.icon.style.width = `${entry.w}px`;
	entry.icon.style.height = `${entry.h}px`;
	entry.icon.style.left = `${entry.left}px`;
	entry.icon.style.top = `${entry.top}px`;
	entry.icon.style.display = "block";
	// 层级：测试台可调（默认 2147483000，气泡永远比图标高 1）
	const zOverride = layerOverride(HALO_KEY);
	const z = zOverride === null || zOverride === undefined ? 2147483000 : Math.round(Number(zOverride));
	entry.icon.style.zIndex = String(z);
	entry.tip.style.zIndex = String(z + 1);
	// 气泡：默认以图标中线为轴、贴在图标上面；但靠屏幕边时要往屏幕里挪（不然会被裁掉）
	// 先量一下气泡尺寸（临时显示一下，不改变它当前开启/关闭的状态）
	const wasShown = entry.tip.style.display === "block";
	entry.tip.style.visibility = "hidden";
	entry.tip.style.display = "block";
	const tipW = entry.tip.offsetWidth || 220;
	const tipH = entry.tip.offsetHeight || 64;
	entry.tip.style.display = wasShown ? "block" : "none";
	entry.tip.style.visibility = "";
	const view = fxViewSize();
	const vw = view.width;
	const vh = view.height;
	let cx = entry.left + entry.w / 2;
	cx = Math.max(tipW / 2 + 6, Math.min(vw - tipW / 2 - 6, cx));
	let ty = entry.top - 6;
	let transform = "translate(-50%, -100%)";
	if (ty - tipH < 4) {
		// 上面放不下了 → 改放图标下面
		ty = entry.top + entry.h + 6;
		transform = "translate(-50%, 0)";
	}
	entry.tip.style.left = `${Math.round(cx)}px`;
	entry.tip.style.top = `${Math.round(ty)}px`;
	entry.tip.style.transform = transform;
}

function removeNode(player) {
	const entry = haloNodes.get(player);
	if (!entry) {
		return;
	}
	for (const node of [entry.icon, entry.tip]) {
		if (node && node.parentNode) {
			node.parentNode.removeChild(node);
		}
	}
	haloNodes.delete(player);
}

function haloClear() {
	for (const player of Array.from(haloNodes.keys())) {
		removeNode(player);
	}
}

// 预览用的「武将框」矩形：对局中有本地武将框就用它，没有就摆屏幕中间
function previewRect() {
	const me = game && game.me;
	const avatar = me && me.node && me.node.avatar ? me.node.avatar : null;
	const r = fxFixedRect(avatar);
	if (r) {
		return r;
	}
	const view = fxViewSize();
	const vw = view.width;
	const vh = view.height;
	const w = Math.max(110, Math.round(Math.min(vw, vh) * 0.28));
	const h = Math.round(w * 1.35);
	return { left: vw / 2 - w / 2, top: vh / 2 - h / 2, right: vw / 2 + w / 2, bottom: vh / 2 + h / 2, width: w, height: h };
}

function haloTick() {
	if (!isBrowser) {
		return;
	}
	try {
		// 录像回放：条件判不出来（awakenedSkills 没进录像）——只照录下的开/关事件挂/撤；回放结束撤掉
		if (_status && _status.video) {
			// 回放也走总开关 / 单条开关 / 低配门控（跟骨骼特效一致）
			const replayOff = _status.over || !haloReplayOn || !fxFxEnabled() || !fxAnimationAllowed() || isMediaDisabled(HALO_KEY);
			if (replayOff) {
				for (const player of Array.from(haloNodes.keys())) {
					removeNode(player);
				}
				return;
			}
			const meV = game && game.me;
			if (meV) {
				placeNode(meV, haloNodes.get(meV) || makeNode(meV));
			}
			return;
		}
		if (!fxFxEnabled()) {
			if (haloNodes.size) recordHalo(false);
			haloClear();
			return;
		}
		// 测试台预览：不管是不是曹髦都把光环挂出来（有对局挂本地武将框上，没对局挂屏幕中间）
		if (haloPreviewOn) {
			placeNode(PREVIEW_KEY, haloNodes.get(PREVIEW_KEY) || makeNode(PREVIEW_KEY), previewRect());
			return;
		}
		// 测试台「开关」把这个光环关了 → 游戏内不显示
		if (isMediaDisabled(HALO_KEY)) {
			if (haloNodes.size) recordHalo(false);
			haloClear();
			return;
		}
		// **只有本地玩家自己的武将牌上方显示**（别的玩家头上不显示、不算场上效果）
		const me = game && game.me;
		if (!me || !haloWanted(me)) {
			if (haloNodes.size) recordHalo(false);
			for (const player of Array.from(haloNodes.keys())) {
				removeNode(player);
			}
			return;
		}
		// 单槽位：只画本地玩家头上这一个（死了也留着），其他人的都撤掉
		if (!haloNodes.has(me)) {
			recordHalo(true);
		}
		placeNode(me, haloNodes.get(me) || makeNode(me));
		for (const player of Array.from(haloNodes.keys())) {
			if (player !== me) {
				removeNode(player);
			}
		}
	} catch (error) {
		fxWarn("向死存魏光环刷新失败：", error);
	}
}

// 结算收尾（src/settle.js）：把光环节点从画面上撤掉
export function clearHaloNodes() {
	haloClear();
}

// 测试台预览（跟进度条预览一个套路：点那条就来，换别的预览 / 关面板就收）
export function showHaloPreview() {
	haloPreviewOn = true;
	haloTick();
}

export function hideHaloPreview() {
	haloPreviewOn = false;
	removeNode(PREVIEW_KEY);
	haloTick();
}

// 事件驱动：规则触发 / 阶段变化时由外部立即刷一次（2s 的 setInterval 只作兜底）
export function refreshHaloNow() {
	try {
		haloTick();
	} catch (error) {
		fxWarn("向死存魏光环刷新失败：", error);
	}
}

export function startHaloWatcher() {
	if (!isBrowser || haloTimer) {
		return;
	}
	haloTimer = setInterval(haloTick, TICK_MS);
	haloTick();
}

export function stopHaloWatcher() {
	if (haloTimer) {
		clearInterval(haloTimer);
		haloTimer = null;
	}
	// 回放 / 预览标志一并复位（以前停止后还留着重放开了的状态）
	haloPreviewOn = false;
	haloReplayOn = false;
	haloClear();
}
