// 武将特效 · 胜利语音（对局胜利后按「武将 + 形态」播一条专属台词）
import { lib, game, _status } from "../../../noname.js";
import { FX_VICTORY } from "./data.js";
import { isBrowser, fxWarn, fxVictoryScale, fxFxEnabled, FX_CFG } from "./settings.js";
import { resolveAudioSrc } from "./audio.js";

// 正在播的胜利语音（再播一条 / 停止时先停掉上一条）
let victoryAudio = null;
// game.over 的原始引用（卸载时还原）
let overGuardState = null;

// 形态判定：when 里写了的字段都要满足；没写 when 的条目是同武将的兜底（排在前面的优先）
//   awaken   该技能在 player.awakenedSkills 里（发动过的限定技 / 觉醒技）
//   skin     皮肤名命中（player.skin.name / name2）
//   notSkin  皮肤名不命中
function matchWhen(when, player) {
	if (!when) {
		return true;
	}
	const awakened = Array.isArray(player.awakenedSkills) ? player.awakenedSkills : [];
	const skins = [player.skin && player.skin.name, player.skin && player.skin.name2].filter((name) => typeof name === "string" && name);
	if (when.awaken && !awakened.includes(when.awaken)) {
		return false;
	}
	if (when.skin) {
		const list = Array.isArray(when.skin) ? when.skin : [when.skin];
		if (!list.some((name) => skins.includes(name))) {
			return false;
		}
	}
	if (when.notSkin) {
		const list = Array.isArray(when.notSkin) ? when.notSkin : [when.notSkin];
		if (list.some((name) => skins.includes(name))) {
			return false;
		}
	}
	return true;
}

// 按武将（name -> name1 -> name2）找第一条命中的胜利语音
function pickVictoryVoice(player) {
	if (!player) {
		return null;
	}
	const names = [player.name, player.name1, player.name2].filter((name) => typeof name === "string" && name);
	for (const name of names) {
		for (const entry of FX_VICTORY) {
			if (!entry || !entry.audio) {
				continue;
			}
			const chars = Array.isArray(entry.char) ? entry.char : entry.char ? [entry.char] : [];
			if (chars.length && !chars.includes(name)) {
				continue;
			}
			if (!matchWhen(entry.when, player)) {
				continue;
			}
			return entry;
		}
	}
	return null;
}

function victoryVoiceSrc(entry) {
	return entry && entry.audio ? resolveAudioSrc(entry.audio) : "";
}

export function stopVictoryVoice() {
	if (!victoryAudio) {
		return;
	}
	try {
		victoryAudio.pause();
		victoryAudio.currentTime = 0;
	} catch (error) {}
	victoryAudio = null;
}

// force = 测试台试听：不受「特效：开/关」总开关影响（与骨骼素材预览一致）
export function playVictoryVoice(entry, force) {
	if (!isBrowser || !entry || !entry.audio) {
		return false;
	}
	if (!force && !fxFxEnabled()) {
		return false;
	}
	// 胜利语音只受「静音胜利语音」控制（「静音动画音效」管不到它）
	// 该开关只静音对局内，测试台试听（force）不受影响
	if (!force && lib.config[FX_CFG.muteVictory]) {
		return false;
	}
	const src = victoryVoiceSrc(entry);
	if (!src) {
		return false;
	}
	stopVictoryVoice();
	try {
		const audio = new Audio(src);
		const volume = Number(lib.config.volumn_audio);
		audio.volume = Math.max(0, Math.min(1, ((Number.isFinite(volume) ? volume : 8) / 8) * fxVictoryScale()));
		victoryAudio = audio;
		const drop = () => {
			if (victoryAudio === audio) {
				victoryAudio = null;
			}
		};
		audio.onended = drop;
		audio.onerror = () => {
			fxWarn("胜利语音加载失败：", entry.audio);
			drop();
		};
		const playing = audio.play();
		if (playing && typeof playing.catch === "function") {
			playing.catch(drop);
		}
		return true;
	} catch (error) {
		fxWarn("胜利语音播放失败：", entry.audio, error);
		return false;
	}
}

// game.over(result, bool)：单机 result === true 表示游戏者获胜；联机 result 是文字、第二参才是本地胜负
function localWin(result, flag) {
	return result === true || flag === true;
}

// 胜负判定时该播哪条语音（含各种关闭条件）—— 录制与播放共用同一份筛选
function victoryEntryForOver(args) {
	if (_status && _status.video) {
		return null; // 录像回放不播语音
	}
	if (!localWin(args[0], args[1])) {
		return null;
	}
	if (!isBrowser || !fxFxEnabled()) {
		return null;
	}
	if (lib.config[FX_CFG.muteVictory]) {
		return null;
	}
	const entry = pickVictoryVoice(game.me);
	if (!entry || !entry.audio || !victoryVoiceSrc(entry)) {
		return null;
	}
	return entry;
}

export function installVictoryHook() {
	if (!isBrowser || typeof game.over !== "function" || game.over.__texVictoryGuarded) {
		return false;
	}
	const original = game.over;
	const guarded = function (...args) {
		let voice = null;
		try {
			voice = victoryEntryForOver(args);
			// 录像：playAudio 必须赶在 game.over 里「保存录像（lib.video 存进 IndexedDB）」之前进 lib.video
			// —— 原函数里是 addVideo("over") 之后马上保存，所以这里在 original 之前记
			if (voice && typeof game.addVideo === "function") {
				game.addVideo("playAudio", null, voice.audio);
			}
		} catch (error) {
			fxWarn("胜利语音处理失败：", error);
		}
		const result = original.apply(this, args);
		try {
			if (voice) {
				playVictoryVoice(voice, false);
			}
		} catch (error) {
			fxWarn("胜利语音处理失败：", error);
		}
		return result;
	};
	guarded.__texVictoryGuarded = true;
	game.over = guarded;
	overGuardState = { original };
	return true;
}

export function uninstallVictoryHook() {
	stopVictoryVoice();
	if (!overGuardState) {
		return;
	}
	try {
		game.over = overGuardState.original;
	} catch (error) {}
	overGuardState = null;
}
