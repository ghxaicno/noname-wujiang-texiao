// 武将特效 · 结算收尾（包一层 game.over）：撤掉常驻 DOM 图标 / 循环层、收起进度条遮罩、交还本体 BGM
// 装上顺序：先 installSettleHook 再 installVictoryHook；卸载时反着来（先 uninstallVictoryHook 再 uninstallSettleHook）
// （两个包装是叠加的，反序卸载才能还原回原来的 game.over）
import { game, _status } from "../../../noname.js";
import { isBrowser, fxWarn } from "./settings.js";
import { stopBgm } from "./audio.js";
import { clearHaloNodes } from "./halo.js";
import { clearWuyiIcon } from "./wuyiIcon.js";
import { hideProgressOverlay } from "./progress.js";
import { stopFxLoopLayers } from "./spine.js";

let settleGuardState = null;

export function settleAfterOver() {
	if (!isBrowser) {
		return;
	}
	if (_status && _status.video) {
		return; // 录像回放不走这里（回放自己的结束清理在 handfx / halo / wuyiIcon 里）
	}
	try {
		stopBgm(); // 结算就把接管来的 BGM 交还本体
	} catch (error) {
		fxWarn("结算交还背景音失败：", error);
	}
	try {
		clearHaloNodes(); // 向死存魏光环（阵亡后保留只在对局进行中生效）
	} catch (error) {
		fxWarn("结算撤光环失败：", error);
	}
	try {
		clearWuyiIcon(); // 武翊徽记
	} catch (error) {
		fxWarn("结算撤武翊徽记失败：", error);
	}
	try {
		hideProgressOverlay(); // 进度条遮罩层（顺手释放曹髦帧组）
	} catch (error) {
		fxWarn("结算收进度条失败：", error);
	}
	try {
		stopFxLoopLayers(); // Spine 常驻循环层（一次性动画继续放完）
	} catch (error) {
		fxWarn("结算撤循环层失败：", error);
	}
}

export function installSettleHook() {
	if (!isBrowser || typeof game.over !== "function" || game.over.__texSettleGuarded) {
		return false;
	}
	const original = game.over;
	const guarded = function (...args) {
		const result = original.apply(this, args);
		try {
			settleAfterOver();
		} catch (error) {
			fxWarn("结算收尾失败：", error);
		}
		return result;
	};
	guarded.__texSettleGuarded = true;
	game.over = guarded;
	settleGuardState = { original };
	return true;
}

export function uninstallSettleHook() {
	if (!settleGuardState) {
		return;
	}
	try {
		game.over = settleGuardState.original;
	} catch (error) {}
	settleGuardState = null;
}
