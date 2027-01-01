// 武将特效 · 背景音接管（BGM 替换 / 音量同步 / 淡入 / 交还）
import { lib, game, ui } from "../../../noname.js";
import { isBrowser, fxWarn, fxBgmScale } from "./settings.js";

// ===== 背景音接管：特效期间用扩展 BGM 替换游戏本体 BGM；阵亡 / 对局结束（game.over）/ 关总开关 / 开静音时交还 =====
let bgmFadeTimer = null;

const bgmState = {
	element: null,
	active: false,
	savedSrc: "",
	savedTime: 0,
	savedPlaying: false,
	checkTimer: undefined,
};

function bgmVolume() {
	const level = typeof lib.config.volumn_background === "number" ? lib.config.volumn_background : 8;
	return Math.max(0, Math.min(1, (level / 8) * fxBgmScale()));
}

export function resolveAudioSrc(src) {
	if (typeof src !== "string" || !src) {
		return "";
	}
	if (src.startsWith("ext:")) {
		return `${lib.assetURL}${src.replace(/^ext:/, "extension/")}`;
	}
	return src;
}

// 跟随游戏本体 BGM 的实际音量（滑块只改 ui.backgroundMusic.volume，不会通知我们）
function syncBgmVolume() {
	if (!bgmState.element) {
		return;
	}
	bgmState.element.volume = bgmTargetVolume();
}

// 背景音淡出：从当前音量降到 0，然后执行回调（切曲用）
function fadeOutBgm(ms, done) {
	const element = bgmState.element;
	if (!element) {
		if (typeof done === "function") {
			done();
		}
		return;
	}
	stopBgmFade();
	let from = 0;
	try {
		from = Number(element.volume) || 0;
	} catch (error) {}
	if (from <= 0.02) {
		if (typeof done === "function") {
			done();
		}
		return;
	}
	const total = Math.max(ms || 250, 30);
	const startedAt = Date.now();
	bgmFadeTimer = setInterval(() => {
		const el = bgmState.element;
		if (!el) {
			stopBgmFade();
			if (typeof done === "function") {
				done();
			}
			return;
		}
		const progress = Math.min((Date.now() - startedAt) / total, 1);
		try {
			el.volume = Math.max(0, from * (1 - progress));
		} catch (error) {}
		if (progress >= 1) {
			stopBgmFade();
			if (typeof done === "function") {
				done();
			}
		}
	}, 40);
}

export function startBgm(src, loop) {
	if (!isBrowser || !src) {
		return;
	}
	const host = ui && ui.backgroundMusic;
	const resolved = resolveAudioSrc(src);
	if (!resolved) {
		stopBgm();
		return;
	}
	const apply = () => {
		if (!bgmState.active) {
			if (host) {
				bgmState.savedSrc = host.src || "";
				bgmState.savedTime = host.currentTime || 0;
				bgmState.savedPlaying = !host.paused;
				try {
					host.pause();
				} catch (error) {}
			}
			bgmState.active = true;
		}
		if (!bgmState.element) {
			bgmState.element = document.createElement("audio");
			bgmState.element.preload = "auto";
			document.body.appendChild(bgmState.element);
		}
		const element = bgmState.element;
		if (element.getAttribute("data-src") !== resolved) {
			element.setAttribute("data-src", resolved);
			element.src = resolved;
		}
		element.loop = loop !== false;
		syncBgmVolume();
		// 换曲时淡入，避免硬切
		fadeInBgm();
		// 文件缺失/解码失败时立即交还本体背景音，避免变成全程静音
		element.onerror = () => {
			fxWarn("背景音素材加载失败，改回本体背景音：", src);
			stopBgm();
		};
		Promise.resolve(element.play()).catch((error) => {
			fxWarn("背景音播放失败，改回本体背景音：", src, error);
			stopBgm();
		});
		if (!bgmState.checkTimer) {
			// 只做音量同步；对局结束交还本体 BGM 在游戏结束钩子里做（src/settle.js）
			bgmState.checkTimer = setInterval(syncBgmVolume, 1000);
		}
	};
	const element = bgmState.element;
	const switching = !!(element && bgmState.active && element.getAttribute("data-src") && element.getAttribute("data-src") !== resolved && !element.paused);
	if (switching) {
		// 切曲：先淡出旧曲（约 250ms），再切到新曲淡入
		fadeOutBgm(250, apply);
		return;
	}
	apply();
}

function bgmTargetVolume() {
	const host = ui && ui.backgroundMusic;
	const volume = host && typeof host.volume === "number" ? host.volume : bgmVolume();
	return Math.max(0, Math.min(1, volume * fxBgmScale()));
}

function stopBgmFade() {
	if (bgmFadeTimer) {
		clearInterval(bgmFadeTimer);
		bgmFadeTimer = null;
	}
}

function fadeInBgm() {
	if (!bgmState.element) {
		return;
	}
	stopBgmFade();
	try {
		bgmState.element.volume = 0;
	} catch (error) {
		return;
	}
	const startedAt = Date.now();
	bgmFadeTimer = setInterval(() => {
		const element = bgmState.element;
		if (!element || !bgmState.active) {
			stopBgmFade();
			return;
		}
		const progress = Math.min((Date.now() - startedAt) / 600, 1);
		try {
			element.volume = bgmTargetVolume() * progress;
		} catch (error) {
			stopBgmFade();
			return;
		}
		if (progress >= 1) {
			stopBgmFade();
			syncBgmVolume();
		}
	}, 50);
}

export function stopBgm() {
	if (!isBrowser) {
		return;
	}
	if (bgmState.checkTimer) {
		clearInterval(bgmState.checkTimer);
		bgmState.checkTimer = undefined;
	}
	stopBgmFade();
	if (bgmState.element && bgmState.active) {
		syncBgmVolume();
	}
	if (bgmState.element) {
		try {
			bgmState.element.pause();
			bgmState.element.removeAttribute("data-src");
		} catch (error) {}
	}
	if (!bgmState.active) {
		return;
	}
	bgmState.active = false;
	const host = ui && ui.backgroundMusic;
	if (host && bgmState.savedSrc) {
		host.src = bgmState.savedSrc;
		try {
			host.currentTime = bgmState.savedTime || 0;
		} catch (error) {}
		if (bgmState.savedPlaying) {
			Promise.resolve(host.play()).catch(() => {});
		}
	}
	// 交还后清掉保存的本体 BGM 状态，下一次接管重新记
	bgmState.savedSrc = "";
	bgmState.savedTime = 0;
	bgmState.savedPlaying = false;
}

// 广播停背景音：函数体只能访问 window
export function stopBgmEffect() {
	game.broadcastAll(function () {
		if (typeof window !== "undefined" && window.nnTexFx && window.nnTexFx.stopBgm) {
			window.nnTexFx.stopBgm();
		}
	});
	if (game.online && isBrowser) {
		stopBgm();
	}
}
