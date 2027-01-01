// 武将特效 · 特效测试台（自建面板：调参 尺寸/位置/比例/层级/镜像 + 其它 开关/音频/暂停/胜利 九模式 + 武将分组/搜索/分页 + 六套预设 + 导出导入/全部重置）
import { lib, game } from "../../../noname.js";
import { FX_VERSION, FX_Z_PRESETS, FX_MEDIA, FX_VICTORY, FX_MEDIA_GROUPS, FX_HALO_KEYS, FX_WUYI_KEYS } from "./data.js";
import { isBrowser, fxFxEnabled, fxWarn, effectiveScale, saveScale, effectiveOffset, saveOffset, isMediaDisabled, setMediaDisabled, clearAllMediaFaults, isAudioOff, setAudioOff, holdOverride, saveHold, effectiveHoldSeconds, fxWarnings, FX_CFG, zIndexOverride, setZIndexOverride, resolvedZIndex, layerOverride, saveLayer, effectiveAspect, saveAspect, effectiveFlip, saveFlip, switchPreset, presetActive, isPresetLocked, presetEditable, presetResettable, resetActivePresetTables, PRESET_KEYS, PRESET_LABELS, fxTriggerLog, fxTriggerLogEnabled, fxSfxScale, fxPerfOn, fxNativePerfOn, preloadMode, fxKeepLimit, PROGRESS_FOLLOW_KEYS } from "./settings.js";
import { spinePlayer, fxPlayers, fxPlayerFor, fxFrameStats, fxSetPanelOpen } from "./spine.js";
import { fxLabel, fxOrderedKeys, playFxLocal, assetFingerprint, fxComputeFingerprint, fxEngineVersion, PROGRESS_KEYS } from "./media.js";
import { playVictoryVoice, stopVictoryVoice } from "./victory.js";
import { showProgressPreview, hideProgressPreview, progressAnchorMirrored } from "./progress.js";
import { showHaloPreview, hideHaloPreview } from "./halo.js";
import { showWuyiPreview, hideWuyiPreview } from "./wuyiIcon.js";
import { startBgm, stopBgm, resolveAudioSrc } from "./audio.js";
import { validateCustomRules } from "./rules.js";

// 锚点显示名（测试台行名后面带）：位置参数的含义跟着锚点走（全屏 / 将面框 / 手牌区 / 将面角 / 角色 / 进度条）
const FX_ANCHOR_TAGS = { screen: "全屏", self: "将面框", hand: "手牌区", handAvatar: "将面角", player: "角色", progressBar: "进度条", arena: "场地", me: "本地", turn: "回合" };

// 测试台：自建面板（不用引擎 dialog，避免叠加/关不掉）
let testPanelNode = null;
let testPanelCleanup = null;

// —— 测试台「试听」：同一时间只放一条（音效 + 背景音接管），再点一下停 ——
let listenAudio = null;
let listenBgm = false;
let listenKey = "";

function stopListenPreview() {
	if (listenAudio) {
		try {
			listenAudio.pause();
			listenAudio.currentTime = 0;
		} catch (error) {}
		listenAudio = null;
	}
	if (listenBgm) {
		listenBgm = false;
		stopBgm();
	}
	listenKey = "";
}

function startListenPreview(mediaKey) {
	const conf = FX_MEDIA[mediaKey];
	if (!conf) {
		return false;
	}
	const again = listenKey === mediaKey;
	stopListenPreview();
	if (again) {
		return false; // 再点一下 = 停
	}
	let started = false;
	if (conf.audio) {
		const list = (Array.isArray(conf.audio) ? conf.audio : [conf.audio]).filter(Boolean);
		const pick = list.length > 1 ? list[Math.floor(Math.random() * list.length)] : list[0];
		const src = pick ? resolveAudioSrc(pick) : "";
		if (src) {
			try {
				const audio = new Audio(src);
				// 与游戏内 playSfx 同一套音量：本体音效音量 × 音效音量%（不看静音开关：试听就是要听到）
				const volume = Number(lib.config.volumn_audio);
				audio.volume = Math.max(0, Math.min(1, ((Number.isFinite(volume) ? volume : 8) / 8) * fxSfxScale()));
				audio.onended = () => {
					if (listenAudio === audio) {
						listenAudio = null;
						if (!listenBgm) {
							listenKey = "";
						}
					}
				};
				listenAudio = audio;
				const playing = audio.play();
				if (playing && typeof playing.catch === "function") {
					playing.catch(() => {});
				}
				started = true;
			} catch (error) {
				fxWarn("试听音效失败：", mediaKey, error);
			}
		}
	}
	if (conf.bgm) {
		startBgm(conf.bgm, conf.bgmLoop);
		listenBgm = true;
		started = true;
	}
	listenKey = started ? mediaKey : "";
	return started;
}

// —— 测试台面板状态（位置 / 是否最小化）：记在 localStorage，下次打开还原 ——
const PANEL_STATE_KEY = "texfx_panelState";

function loadPanelState() {
	try {
		const raw = window.localStorage.getItem(PANEL_STATE_KEY);
		if (!raw) {
			return null;
		}
		const data = JSON.parse(raw);
		if (!data || typeof data !== "object") {
			return null;
		}
		return {
			x: typeof data.x === "number" && Number.isFinite(data.x) ? data.x : null,
			y: typeof data.y === "number" && Number.isFinite(data.y) ? data.y : null,
			collapsed: !!data.collapsed,
		};
	} catch (error) {
		return null;
	}
}

function savePanelState(state) {
	try {
		window.localStorage.setItem(PANEL_STATE_KEY, JSON.stringify(state));
	} catch (error) {}
}

// —— 测试台「锚点框」：把当前预览素材的锚点元素在屏幕上描出来（只在测试台显示）——
let anchorFrameOn = false;
let anchorFrameKey = "";
let anchorFrameAnchor = null;
let anchorFrameNode = null;
let anchorFrameLabel = null;
// B1 拖动调位置：位置模式下、素材有锚点（非全屏）且当前预设可调时，锚点框可以按住拖动改 offset
let anchorFrameDragMode = false;
const anchorFrameDrag = { active: false, key: "", startX: 0, startY: 0, baseX: 0, baseY: 0, w: 1, h: 1, saveAt: 0, pendingX: null, pendingY: null };

function anchorFramePoint(event) {
	const touch = event.touches && event.touches.length ? event.touches[0] : event.changedTouches && event.changedTouches.length ? event.changedTouches[0] : event;
	return { x: Number(touch.clientX) || 0, y: Number(touch.clientY) || 0 };
}

// 拖动中：像素差换算成 offset（1.0 = 锚点框的宽 / 高）；x 往右为正、y 往上为正
function anchorFrameDragMove(event) {
	if (!anchorFrameDrag.active || !anchorFrameDrag.key) {
		return;
	}
	const point = anchorFramePoint(event);
	anchorFrameDrag.pendingX = anchorFrameDrag.baseX + (point.x - anchorFrameDrag.startX) / Math.max(anchorFrameDrag.w, 1);
	anchorFrameDrag.pendingY = anchorFrameDrag.baseY - (point.y - anchorFrameDrag.startY) / Math.max(anchorFrameDrag.h, 1);
	if (event.cancelable && typeof event.preventDefault === "function") {
		event.preventDefault();
	}
	// 写入节流 60ms：拖动时不要每个 move 都写配置
	if (Date.now() - anchorFrameDrag.saveAt >= 60) {
		anchorFrameDragFlush();
	}
}

function anchorFrameDragFlush() {
	if (!anchorFrameDrag.key || typeof anchorFrameDrag.pendingX !== "number") {
		return;
	}
	saveOffset(anchorFrameDrag.key, "x", anchorFrameDrag.pendingX);
	saveOffset(anchorFrameDrag.key, "y", anchorFrameDrag.pendingY);
	anchorFrameDrag.saveAt = Date.now();
}

function anchorFrameDragEnd() {
	if (!anchorFrameDrag.active) {
		return;
	}
	anchorFrameDragFlush();
	anchorFrameDrag.active = false;
	anchorFrameDrag.pendingX = null;
	anchorFrameDrag.pendingY = null;
	window.removeEventListener("mousemove", anchorFrameDragMove);
	window.removeEventListener("mouseup", anchorFrameDragEnd);
	window.removeEventListener("touchmove", anchorFrameDragMove);
	window.removeEventListener("touchend", anchorFrameDragEnd);
	window.removeEventListener("touchcancel", anchorFrameDragEnd);
}

function anchorFrameDragStart(event) {
	if (!anchorFrameDragMode || !anchorFrameKey || !presetEditable(anchorFrameKey)) {
		return;
	}
	const point = anchorFramePoint(event);
	const rect = anchorFrameNode && anchorFrameNode.getBoundingClientRect ? anchorFrameNode.getBoundingClientRect() : null;
	anchorFrameDrag.active = true;
	anchorFrameDrag.key = anchorFrameKey;
	anchorFrameDrag.startX = point.x;
	anchorFrameDrag.startY = point.y;
	anchorFrameDrag.baseX = effectiveOffset(anchorFrameKey, "x");
	anchorFrameDrag.baseY = effectiveOffset(anchorFrameKey, "y");
	anchorFrameDrag.w = rect && rect.width > 4 ? rect.width : 100;
	anchorFrameDrag.h = rect && rect.height > 4 ? rect.height : 100;
	anchorFrameDrag.pendingX = null;
	anchorFrameDrag.pendingY = null;
	anchorFrameDrag.saveAt = 0;
	if (event.cancelable && typeof event.preventDefault === "function") {
		event.preventDefault();
	}
	window.addEventListener("mousemove", anchorFrameDragMove);
	window.addEventListener("mouseup", anchorFrameDragEnd);
	window.addEventListener("touchmove", anchorFrameDragMove, { passive: false });
	window.addEventListener("touchend", anchorFrameDragEnd);
	window.addEventListener("touchcancel", anchorFrameDragEnd);
}

function hideAnchorFrame() {
	anchorFrameDragEnd();
	if (anchorFrameNode) {
		anchorFrameNode.style.display = "none";
	}
}

// 彻底拆掉锚点框（关面板时用）：节点 / 监听 / 记住的 key 都清，下次重开不带上次那条
function destroyAnchorFrame() {
	anchorFrameDragEnd();
	anchorFrameKey = "";
	anchorFrameAnchor = null;
	if (anchorFrameNode) {
		anchorFrameNode.removeEventListener("mousedown", anchorFrameDragStart);
		anchorFrameNode.removeEventListener("touchstart", anchorFrameDragStart);
		if (anchorFrameNode.parentNode) {
			anchorFrameNode.parentNode.removeChild(anchorFrameNode);
		}
	}
	anchorFrameNode = null;
	anchorFrameLabel = null;
}

function updateAnchorFrame() {
	if (!isBrowser || !anchorFrameOn || !anchorFrameKey) {
		hideAnchorFrame();
		return;
	}
	const conf = FX_MEDIA[anchorFrameKey];
	if (!conf) {
		hideAnchorFrame();
		return;
	}
	const kind = conf.anchor || "screen";
	// B1：位置模式 + 有锚点（非全屏）+ 当前预设可调 → 这个框可以按住拖动
	const draggable = anchorFrameDragMode && kind !== "screen" && !!anchorFrameKey && presetEditable(anchorFrameKey);
	let rect = null;
	if (kind === "screen") {
		rect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
	} else {
		const owner = fxPlayerFor(anchorFrameKey);
		const el = owner && typeof owner.anchorElement === "function" ? owner.anchorElement(kind, { key: anchorFrameKey, anchorPlayer: anchorFrameAnchor }) : null;
		if (el && typeof el.getBoundingClientRect === "function") {
			const r = el.getBoundingClientRect();
			rect = { left: r.left, top: r.top, width: r.width, height: r.height };
		}
	}
	if (!anchorFrameNode) {
		anchorFrameNode = document.createElement("div");
		anchorFrameNode.style.cssText =
			"position:fixed;left:0px;top:0px;width:0px;height:0px;border:1px dashed rgba(255,80,80,0.95);" +
			"background:rgba(255,60,60,0.10);pointer-events:none;z-index:2147483000;display:none;box-sizing:border-box;";
		anchorFrameLabel = document.createElement("span");
		anchorFrameLabel.style.cssText =
			"position:absolute;left:0px;top:-16px;font-size:11px;line-height:14px;color:#ff9b9b;white-space:nowrap;" +
			"text-shadow:0 1px 1px rgba(0,0,0,0.9)";
		anchorFrameNode.appendChild(anchorFrameLabel);
		anchorFrameNode.addEventListener("mousedown", anchorFrameDragStart);
		anchorFrameNode.addEventListener("touchstart", anchorFrameDragStart, { passive: false });
		document.body.appendChild(anchorFrameNode);
	}
	if (!rect || rect.width < 2 || rect.height < 2) {
		hideAnchorFrame();
		return;
	}
	anchorFrameNode.style.display = "block";
	anchorFrameNode.style.left = `${Math.round(rect.left)}px`;
	anchorFrameNode.style.top = `${Math.round(rect.top)}px`;
	anchorFrameNode.style.width = `${Math.round(rect.width)}px`;
	anchorFrameNode.style.height = `${Math.round(rect.height)}px`;
	anchorFrameNode.style.pointerEvents = draggable ? "auto" : "none";
	anchorFrameNode.style.cursor = draggable ? "move" : "";
	if (!draggable) {
		anchorFrameDragEnd();
	}
	anchorFrameLabel.textContent = `${FX_ANCHOR_TAGS[kind] || kind} ${Math.round(rect.width)}×${Math.round(rect.height)}${draggable ? " ｜拖动改位置" : ""}`;
}

export function closeTestPanel() {
	fxSetPanelOpen(false);
	// 关面板恢复为设置里的层级
	setZIndexOverride("");
	for (const player of fxPlayers) {
		if (player.canvas) {
			player.canvas.style.zIndex = resolvedZIndex();
		}
	}
	// 关面板就把骨骼预览停住：循环素材不会在面板消失后继续占着画布 / 抢性能
	for (const player of fxPlayers) {
		try {
			player.stop();
		} catch (error) {}
	}
	stopVictoryVoice();
	stopListenPreview();
	if (typeof testPanelCleanup === "function") {
		try {
			testPanelCleanup();
		} catch (error) {}
		testPanelCleanup = null;
	}
	if (testPanelNode) {
		try {
			if (typeof testPanelNode.close === "function") {
				testPanelNode.close();
			}
		} catch (error) {}
		if (testPanelNode.parentNode) {
			testPanelNode.remove();
		}
		testPanelNode = null;
	}
}

// 测试台：引擎 CSS 把 div 强制 position:absolute + transition:all .5s
// 所以用 span 排版（不受 div 规则影响），并全部关掉 transition
// 位置微调步长（0.01 / 0.05 可切换）
let positionStep = 0.01;

export function openTestPanel() {
	if (!isBrowser) {
		return;
	}
	if (testPanelNode) {
		closeTestPanel();
		return;
	}
	const PAGE_SIZE = 5;
	const allKeys = fxOrderedKeys();
	let totalPages = Math.max(1, Math.ceil(allKeys.length / PAGE_SIZE));
	let currentPage = 0;

	// 不用引擎 Dialog：它的 .content-container 会干扰背景与宽度。自己摆一个固定面板
	const panel = document.createElement("div");
	panel.style.cssText =
		"position:fixed;left:0px;top:0px;width:560px;max-width:96vw;transition:none;z-index:10000002;background:rgba(18,18,22,0.96);border:1px solid #555;border-radius:8px;padding:6px 8px;box-shadow:0 4px 18px rgba(0,0,0,0.65);color:#eee;overflow:visible;box-sizing:border-box";
	const box = document.createElement("div");
	// 宽度自适应：窄屏（手机）时跟着面板缩，不再固定 450px
	box.style.cssText = "position:static;display:block;transition:none;width:100%;min-width:0;max-width:100%;padding:1px";

	// 拖过之后短暂屏蔽点击；点击/触屏都能触发按钮
	let suppressTap = false;
	const makeSpan = (text, handler, style) => {
		const node = document.createElement("span");
		node.textContent = text;
		node.style.cssText =
			"display:inline-block;position:static;transition:none;box-sizing:border-box;cursor:pointer;padding:2px 8px;margin:0 2px;border:1px solid #666;border-radius:4px;white-space:nowrap;font-size:13px;" +
			(style || "");
		if (handler) {
			node.onclick = (event) => {
				if (suppressTap) {
					return;
				}
				handler(event);
			};
			// 触屏：不依赖浏览器合成 click（游戏内可能被预处理吞掉）
			node.addEventListener("touchend", (event) => {
				if (suppressTap) {
					return;
				}
				if (event.cancelable) {
					event.preventDefault();
				}
				event.stopPropagation();
				handler(event);
			});
		}
		return node;
	};
	const makeRow = (style) => {
		const row = document.createElement("div");
		// 允许换行：窄屏下按钮自动折行，不往背景外跑
		row.style.cssText = "position:static;display:block;transition:none;white-space:normal;margin:3px 0;" + (style || "");
		return row;
	};

	// 标题行：左「停止播放」右「关闭」
	const headRow = makeRow("display:flex;align-items:center;gap:4px;margin-bottom:2px");
	headRow.appendChild(makeSpan("■ 停止播放", () => {
		for (const player of fxPlayers) {
			player.stop();
		}
		stopVictoryVoice();
		hideProgressPreview();
		hideHaloPreview();
		hideWuyiPreview();
	}, "float:left;padding:2px 10px;font-size:12px"));
	// 对局内一键开关：只影响规则触发（测试台预览不受影响）
	const toggleBtn = makeSpan("", () => {
		game.saveConfig(FX_CFG.enabled, !fxFxEnabled());
		// 关总开关时把接管的背景音立刻交还（跟设置页那个开关一个口径）
		if (!fxFxEnabled()) {
			stopBgm();
		}
		refreshToggle();
	}, "float:left;padding:2px 8px;font-size:12px");
	const refreshToggle = () => {
		const on = fxFxEnabled();
		toggleBtn.textContent = on ? "特效：开" : "特效：关";
		toggleBtn.style.background = on ? "rgba(120,220,160,0.28)" : "rgba(255,120,120,0.35)";
	};
	refreshToggle();
	headRow.appendChild(toggleBtn);
	// 彩色标题（渐变文字，纯装饰）
	const titleSpan = document.createElement("span");
	titleSpan.style.cssText =
		"position:static;display:inline-block;transition:none;font-size:13px;font-weight:bold;margin:0 4px;cursor:default;" +
		"background:linear-gradient(90deg,#ffd9d9,#fff1c0,#d9ffd9,#d8f0ff,#ece7ff);-webkit-background-clip:text !important;background-clip:text !important;color:transparent !important;-webkit-text-fill-color:transparent !important";
	titleSpan.textContent = "✦ 武将特效 · 测试台";
	titleSpan.style.flex = "1";
	titleSpan.style.minWidth = "0";
	titleSpan.style.overflow = "hidden";
	titleSpan.style.textOverflow = "ellipsis";
	titleSpan.style.whiteSpace = "nowrap";
	headRow.appendChild(titleSpan);
	// 最小化：只留标题行（盖住特效时点一下收起来，再点展开）
	let collapsed = false;
	// 记一下当前的位置 / 折叠状态（拖到哪、收没收起，下次打开还原）
	const savePanelPos = () => {
		savePanelState({
			x: parseFloat(panel.style.left) || 0,
			y: parseFloat(panel.style.top) || 0,
			collapsed,
		});
	};
	// 夹回可视区：整块面板留在窗口内（面板比窗口还大就贴 0）；还原坐标与拖动松手时都调
	const clampPanelIntoView = () => {
		const zoom = game.documentZoom || 1;
		const rect = panel.getBoundingClientRect();
		const maxX = Math.max(0, (window.innerWidth - rect.width) / zoom);
		const maxY = Math.max(0, (window.innerHeight - rect.height) / zoom);
		const x = Math.min(Math.max(0, parseFloat(panel.style.left) || 0), maxX);
		const y = Math.min(Math.max(0, parseFloat(panel.style.top) || 0), maxY);
		panel.style.left = `${Math.round(x)}px`;
		panel.style.top = `${Math.round(y)}px`;
	};
	const applyCollapsed = () => {
		for (const child of box.children) {
			if (child === headRow) {
				continue;
			}
			if (child.__fxDisplay === undefined) {
				child.__fxDisplay = child.style.display || "";
			}
			child.style.display = collapsed ? "none" : child.__fxDisplay;
		}
		minimizeBtn.textContent = collapsed ? "▣ 展开" : "▬ 最小化";
	};
	const minimizeBtn = makeSpan("▬ 最小化", () => {
		collapsed = !collapsed;
		applyCollapsed();
		savePanelPos();
	}, "float:right;padding:2px 10px;font-size:12px");
	headRow.appendChild(minimizeBtn);
	const closeBtn = makeSpan("✕ 关闭", () => closeTestPanel(), "float:right;padding:2px 10px;font-size:12px");
	headRow.appendChild(closeBtn);
	box.appendChild(headRow);

	// 调整模式：「尺寸」 / 「位置」
	let adjustMode = "scale";
	// 「比例」模式里当前在调哪一轴（x 宽 / y 高）
	let aspectAxis = "x";
	const modeRow = makeRow("display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-bottom:3px");
	const modeRow2 = makeRow("display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-bottom:3px");
	const scaleModeBtn = makeSpan("尺寸", () => {
		if (adjustMode !== "scale") {
			adjustMode = "scale";
			refreshMode();
			renderPage();
		}
	}, "padding:2px 10px;font-size:12px");
	const positionModeBtn = makeSpan("位置", () => {
		if (adjustMode !== "position") {
			adjustMode = "position";
			refreshMode();
			renderPage();
			// 位置模式：自动打开锚点框（拖动要拿它当把手）
			setAnchorFrameOn(true);
		}
	}, "padding:2px 10px;font-size:12px");
	const toggleModeBtn = makeSpan("开关", () => {
		if (adjustMode !== "toggle") {
			adjustMode = "toggle";
			refreshMode();
			renderPage();
		}
	}, "padding:2px 10px;font-size:12px");
	const audioModeBtn = makeSpan("音频", () => {
		if (adjustMode !== "audio") {
			adjustMode = "audio";
			refreshMode();
			renderPage();
		}
	}, "padding:2px 10px;font-size:12px");
	const holdModeBtn = makeSpan("暂停", () => {
		if (adjustMode !== "hold") {
			adjustMode = "hold";
			refreshMode();
			renderPage();
		}
	}, "padding:2px 10px;font-size:12px");
	const victoryModeBtn = makeSpan("胜利", () => {
		if (adjustMode !== "victory") {
			adjustMode = "victory";
			refreshMode();
			renderPage();
		}
	}, "padding:2px 10px;font-size:12px");
	const layerModeBtn = makeSpan("层级", () => {
		if (adjustMode !== "layer") {
			adjustMode = "layer";
			refreshMode();
			renderPage();
		}
	}, "padding:2px 10px;font-size:12px");
	const aspectModeBtn = makeSpan("比例", () => {
		if (adjustMode !== "aspect") {
			adjustMode = "aspect";
			refreshMode();
			renderPage();
		}
	}, "padding:2px 10px;font-size:12px");
	const flipModeBtn = makeSpan("镜像", () => {
		if (adjustMode !== "flip") {
			adjustMode = "flip";
			refreshMode();
			renderPage();
		}
	}, "padding:2px 10px;font-size:12px");
	const refreshMode = () => {
		// B1：只有「位置」模式才允许拖锚点框
		anchorFrameDragMode = adjustMode === "position";
		scaleModeBtn.style.background = adjustMode === "scale" ? "rgba(120,180,255,0.35)" : "transparent";
		positionModeBtn.style.background = adjustMode === "position" ? "rgba(120,180,255,0.35)" : "transparent";
		toggleModeBtn.style.background = adjustMode === "toggle" ? "rgba(120,180,255,0.35)" : "transparent";
		audioModeBtn.style.background = adjustMode === "audio" ? "rgba(120,180,255,0.35)" : "transparent";
		holdModeBtn.style.background = adjustMode === "hold" ? "rgba(120,180,255,0.35)" : "transparent";
		victoryModeBtn.style.background = adjustMode === "victory" ? "rgba(120,180,255,0.35)" : "transparent";
		layerModeBtn.style.background = adjustMode === "layer" ? "rgba(120,180,255,0.35)" : "transparent";
		aspectModeBtn.style.background = adjustMode === "aspect" ? "rgba(120,180,255,0.35)" : "transparent";
		flipModeBtn.style.background = adjustMode === "flip" ? "rgba(120,180,255,0.35)" : "transparent";
	};
	// 分组：上排调参（尺寸/位置/层级），下排开关类（开关/音频/暂停/胜利）
	const modeTag = (text) => makeSpan(text, null, "cursor:default;border:none;padding:0 2px;font-size:11px;opacity:0.55");
	modeRow.append(modeTag("调参"), scaleModeBtn, positionModeBtn, aspectModeBtn, layerModeBtn, flipModeBtn);
	modeRow2.append(modeTag("其它"), toggleModeBtn, audioModeBtn, holdModeBtn, victoryModeBtn);
	refreshMode();
	box.appendChild(modeRow);
	box.appendChild(modeRow2);

	// 预设切换：默认 / 电脑版 / 手机版 / 自定义1~3（切走时自动把当前七张表存回当前预设；锁住的只读）
	const presetRow = makeRow("display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-bottom:3px");
	const presetBtns = [];
	const presetNote = makeSpan("", null, "cursor:default;border:none;padding:0 2px;font-size:11px;opacity:0.7");
	const refreshPresetRow = () => {
		const active = presetActive();
		for (const [btn, key] of presetBtns) {
			btn.style.background = key === active ? "rgba(120,180,255,0.35)" : "transparent";
			btn.style.opacity = isPresetLocked(key) ? "0.76" : "1";
		}
		presetNote.textContent = isPresetLocked(active) ? "（基准，不可调）" : "";
	};
	presetRow.appendChild(makeSpan("预设", null, "cursor:default;border:none;padding:0 2px;font-size:11px;opacity:0.55"));
	for (const key of PRESET_KEYS) {
		const btn = makeSpan(PRESET_LABELS[key], () => {
			if (switchPreset(key)) {
				refreshPresetRow();
				renderPage();
			}
		}, "padding:2px 10px;font-size:12px");
		presetBtns.push([btn, key]);
		presetRow.appendChild(btn);
	}
	presetRow.appendChild(presetNote);
	refreshPresetRow();
	box.appendChild(presetRow);

	// 搜索 + 全部重置
	let searchText = "";
	const searchRow = makeRow("display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin-bottom:3px");
	const searchInput = document.createElement("input");
	searchInput.placeholder = "搜索素材名…";
	searchInput.style.cssText =
		"position:static;flex:1;min-width:140px;width:auto;box-sizing:border-box;background:rgba(255,255,255,0.08);border:1px solid #555;border-radius:4px;color:#eee;padding:2px 6px;outline:none;transition:none;font-size:12px";
	searchInput.oninput = () => {
		searchText = searchInput.value.trim();
		currentPage = 0;
		renderPage();
	};
	searchInput.onkeydown = (event) => {
		if (event.key === "Enter") {
			searchInput.blur();
		}
	};
	searchRow.appendChild(searchInput);
	searchRow.appendChild(
		makeSpan("↺ 全部重置", () => {
			if (!presetResettable()) {
				ioTip.textContent = "当前预设是「默认」（基准，不可调）；切到 电脑版 / 手机版 / 自定义1~3 再重置";
				return;
			}
			const activeKey = presetActive();
			const builtinLabel = activeKey === "pc" || activeKey === "mobile" ? PRESET_LABELS[activeKey] : "";
			const ok = typeof window.confirm === "function" && window.confirm(builtinLabel ? `会把「${builtinLabel}」还原成内置的${builtinLabel}参数，确定吗？` : "会把尺寸 / 位置 / 比例 / 镜像 / 层级 / 开关 / 音频 / 暂停 的自定义值清掉（只清当前预设），确定吗？");
			if (!ok) {
				return;
			}
			// 电脑版 / 手机版 → 恢复成内置那套；自定义预设 → 清空回默认 1.0（槽也一起写回）
			resetActivePresetTables();
			ioTip.textContent = builtinLabel ? `${builtinLabel}已还原成内置参数` : "当前预设已清空（回默认）";
			renderPage();
		}, "min-width:82px;margin-left:4px;padding:2px 6px;font-size:12px")
	);
	// 配置导出 / 导入：把调好的各张表（尺寸/位置/开关/音频/暂停/层级/比例 + 预设 + 设置项）打包成 JSON，方便备份与换设备
		// —— 导出：设置项清单直接从 FX_CFG 生成（加新设置项自动跟上）——
		// 排除项：八张覆盖表与预设 / 外部规则（单独导出）、内部标记（迁移 / 内置预设版本 / 引擎版本 / 熔断表）
		const EXPORT_SKIP_KEYS = [FX_CFG.scaleMap, FX_CFG.offsetMap, FX_CFG.aspectMap, FX_CFG.layerMap, FX_CFG.flipMap, FX_CFG.disabled, FX_CFG.audioOff, FX_CFG.holdMap, FX_CFG.presets, FX_CFG.customRules, FX_CFG.anchorDone, FX_CFG.v2DefaultsDone, FX_CFG.presetDefaultOnce, FX_CFG.builtinPresetPc, FX_CFG.builtinPresetMobile, FX_CFG.engineVersion, FX_CFG.faultDisabled];
		const EXPORT_SETTING_NAMES = Object.keys(FX_CFG).filter((name) => !EXPORT_SKIP_KEYS.includes(FX_CFG[name]));
		const KNOWN_MEDIA_KEYS = new Set(fxOrderedKeys());
		const IMPORT_TABLES = {
			scale: { min: 0.01, max: 50 },
			aspect: { min: 0.05, max: 20 },
			offset: { min: -10, max: 10 },
			layer: { min: -100, max: 2147483000, int: true },
		};
		// 导入校验（schema）：字段白名单 + 类型 + 范围；有一处错就整包不写
		const isPlainData = (value) => !!value && typeof value === "object" && !Array.isArray(value);
		const checkNumberTable = (name, raw, errors) => {
			const limits = IMPORT_TABLES[name] || (name === "hold" ? { min: 0, max: 20 } : { min: 0.01, max: 50 });
			const out = {};
			if (!isPlainData(raw)) {
				errors.push(`${name} 要是一个对象`);
				return out;
			}
			for (const key of Object.keys(raw)) {
				if (!KNOWN_MEDIA_KEYS.has(key)) {
					errors.push(`${name}.${key} 不是已知的素材键`);
					continue;
				}
				const value = raw[key];
				if (name === "offset" || name === "aspect") {
					if (!isPlainData(value)) {
						errors.push(`${name}.${key} 要是 { x, y }`);
						continue;
					}
					const entry = {};
					for (const axis of ["x", "y"]) {
						if (value[axis] === undefined) {
							continue;
						}
						const num = Number(value[axis]);
						if (!Number.isFinite(num) || num < limits.min || num > limits.max) {
							errors.push(`${name}.${key}.${axis} 超出范围（${limits.min}~${limits.max}）`);
							continue;
						}
						entry[axis] = Math.round(num * 1000) / 1000;
					}
					if (Object.keys(entry).length) {
						out[key] = entry;
					}
					continue;
				}
				const num = Number(value);
				if (!Number.isFinite(num) || num < 0) {
					errors.push(`${name}.${key} 要是非负数`);
					continue;
				}
				if (name === "hold") {
					// 与 saveHold 同一个夹取：最多 20 秒（极大值不会把对局卡住）
					out[key] = Math.round(Math.min(num, 20) * 100) / 100;
					continue;
				}
				if (num < limits.min || num > limits.max) {
					errors.push(`${name}.${key} 超出范围（${limits.min}~${limits.max}）`);
					continue;
				}
				out[key] = limits.int ? Math.round(num) : Math.round(num * 100) / 100;
			}
			return out;
		};
		const checkBoolTable = (name, raw, errors) => {
			const out = {};
			if (!isPlainData(raw)) {
				errors.push(`${name} 要是一个对象`);
				return out;
			}
			for (const key of Object.keys(raw)) {
				if (!KNOWN_MEDIA_KEYS.has(key)) {
					errors.push(`${name}.${key} 不是已知的素材键`);
					continue;
				}
				if (typeof raw[key] !== "boolean") {
					errors.push(`${name}.${key} 要是 true / false`);
					continue;
				}
				out[key] = raw[key];
			}
			return out;
		};
		const checkAudioOffTable = (raw, errors) => {
			const out = {};
			if (!isPlainData(raw)) {
				errors.push("audioOff 要是一个对象");
				return out;
			}
			for (const key of Object.keys(raw)) {
				if (!KNOWN_MEDIA_KEYS.has(key)) {
					errors.push(`audioOff.${key} 不是已知的素材键`);
					continue;
				}
				const entry = raw[key];
				if (!isPlainData(entry)) {
					errors.push(`audioOff.${key} 要是 { sfx, bgm }`);
					continue;
				}
				const clean = {};
				for (const kind of ["sfx", "bgm"]) {
					if (entry[kind] !== undefined) {
						clean[kind] = !!entry[kind];
					}
				}
				if (Object.keys(clean).length) {
					out[key] = clean;
				}
			}
			return out;
		};
		const checkDisabledList = (raw, errors) => {
			if (!Array.isArray(raw)) {
				errors.push("disabled 要是素材键数组");
				return [];
			}
			const out = [];
			for (const key of raw) {
				if (typeof key !== "string" || !KNOWN_MEDIA_KEYS.has(key)) {
					errors.push(`disabled 里的 ${key} 不是已知的素材键`);
					continue;
				}
				if (!out.includes(key)) {
					out.push(key);
				}
			}
			return out;
		};
		const checkPresets = (raw, errors) => {
			if (!isPlainData(raw)) {
				errors.push("presets 要是一个对象");
				return null;
			}
			const active = PRESET_KEYS.includes(raw.active) ? raw.active : "default";
			const slots = {};
			if (raw.slots !== undefined) {
				if (!isPlainData(raw.slots)) {
					errors.push("presets.slots 要是一个对象");
					return null;
				}
				for (const slotKey of Object.keys(raw.slots)) {
					if (!PRESET_KEYS.includes(slotKey)) {
						errors.push(`presets.slots.${slotKey} 不是预设名`);
						continue;
					}
					const slot = raw.slots[slotKey];
					if (!isPlainData(slot)) {
						errors.push(`presets.slots.${slotKey} 要是一个对象`);
						continue;
					}
					const clean = {};
					for (const tableKey of Object.keys(slot)) {
						if (tableKey === FX_CFG.scaleMap) {
							clean[tableKey] = checkNumberTable("scale", slot[tableKey], errors);
						} else if (tableKey === FX_CFG.offsetMap) {
							clean[tableKey] = checkNumberTable("offset", slot[tableKey], errors);
						} else if (tableKey === FX_CFG.aspectMap) {
							clean[tableKey] = checkNumberTable("aspect", slot[tableKey], errors);
						} else if (tableKey === FX_CFG.layerMap) {
							clean[tableKey] = checkNumberTable("layer", slot[tableKey], errors);
						} else if (tableKey === FX_CFG.holdMap) {
							clean[tableKey] = checkNumberTable("hold", slot[tableKey], errors);
						} else if (tableKey === FX_CFG.flipMap) {
							clean[tableKey] = checkBoolTable("flip", slot[tableKey], errors);
						} else if (tableKey === FX_CFG.audioOff) {
							clean[tableKey] = checkAudioOffTable(slot[tableKey], errors);
						} else if (tableKey === FX_CFG.disabled) {
							clean[tableKey] = checkDisabledList(slot[tableKey], errors);
						} else {
							errors.push(`presets.slots.${slotKey} 里有不认识的表 ${tableKey}`);
						}
					}
					slots[slotKey] = clean;
				}
			}
			return { active, slots };
		};
		// 设置项白名单：类型 / 枚举 / 范围
		const SETTING_RULES = {
			ratio: { enum: ["native", "r200", "r175", "r150", "r125", "r100", "r085"] },
			level: { enum: ["top", "loading", "normal", "poplayer", "cards", "same"] },
			preload: { enum: ["all", "match", "off"] },
			fpsCap: { enum: ["off", "f60", "f45", "f30"] },
			idleMinutes: { number: [1, 120] },
			keep: { number: [1, fxKeepLimit()] },
			opacity: { number: [0, 100] },
			sfxVolume: { number: [0, 200] },
			victoryVolume: { number: [0, 200] },
			bgmVolume: { number: [0, 200] },
			autoRatioMs: { number: [6, 40] },
			throttle: { number: [0, 60] },
			faultFrames: { number: [1, 10] },
			lock: { bool: true },
			idle: { bool: true },
			muteSfx: { bool: true },
			muteBgm: { bool: true },
			muteVictory: { bool: true },
			enabled: { bool: true },
			handShift: { bool: true },
			tuneLog: { bool: true },
			selfOnly: { bool: true },
			perf: { bool: true },
			nativePerf: { bool: true },
			canvasClip: { bool: true },
			faultStop: { bool: true },
			faultLoose: { bool: true },
			showAdvanced: { mapBool: true },
		};
		const checkSettings = (raw, errors) => {
			const out = {};
			if (!isPlainData(raw)) {
				errors.push("settings 要是一个对象");
				return out;
			}
			for (const name of Object.keys(raw)) {
				if (!EXPORT_SETTING_NAMES.includes(name)) {
					errors.push(`settings.${name} 不是可导入的设置项`);
					continue;
				}
				const value = raw[name];
				if (value === undefined || value === null) {
					continue;
				}
				const rule = SETTING_RULES[name];
				if (!rule) {
					errors.push(`settings.${name} 暂不支持导入`);
					continue;
				}
				if (rule.bool) {
					if (typeof value !== "boolean") {
						errors.push(`settings.${name} 要是 true / false`);
						continue;
					}
					out[name] = value;
					continue;
				}
				if (rule.enum) {
					if (!rule.enum.includes(value)) {
						errors.push(`settings.${name} 只能是 ${rule.enum.join(" / ")}`);
						continue;
					}
					out[name] = value;
					continue;
				}
				if (rule.number) {
					const num = Number(value);
					if (!Number.isFinite(num) || num < rule.number[0] || num > rule.number[1]) {
						errors.push(`settings.${name} 超出范围（${rule.number[0]}~${rule.number[1]}）`);
						continue;
					}
					out[name] = String(Math.round(num));
					continue;
				}
				if (rule.mapBool) {
					if (!isPlainData(value)) {
						errors.push(`settings.${name} 要是一个对象`);
						continue;
					}
					const map = {};
					for (const key of Object.keys(value)) {
						map[key] = !!value[key];
					}
					out[name] = map;
				}
			}
			return out;
		};
		const dumpSettings = () => {
			const settings = {};
			for (const name of EXPORT_SETTING_NAMES) {
				settings[name] = lib.config[FX_CFG[name]];
			}
			return {
				ver: FX_VERSION,
				scale: lib.config[FX_CFG.scaleMap] || {},
				offset: lib.config[FX_CFG.offsetMap] || {},
				disabled: lib.config[FX_CFG.disabled] || [],
				audioOff: lib.config[FX_CFG.audioOff] || {},
				hold: lib.config[FX_CFG.holdMap] || {},
				layer: lib.config[FX_CFG.layerMap] || {},
				aspect: lib.config[FX_CFG.aspectMap] || {},
				flip: lib.config[FX_CFG.flipMap] || {},
				// 六套预设（含各槽数据和当前激活）一并备份
				presets: lib.config[FX_CFG.presets] || null,
				// 外部规则表（JSON 文本）也备份
				customRules: typeof lib.config[FX_CFG.customRules] === "string" ? lib.config[FX_CFG.customRules] : "",
				settings,
			};
		};

		// 诊断文本：版本 / 指纹 / 缺失 / 关键设置 / 警告 / 最近触发（都从现成状态里取，不改任何东西）
		const buildDiagnostics = () => {
			const lines = [];
			lines.push(`武将特效 ${FX_VERSION} ｜ 无名杀本体 ${fxEngineVersion() || "未知"}`);
			let missing = 0;
			let cached = 0;
			const missingNames = new Set();
			for (const player of fxPlayers) {
				const failed = (player && player.failed) || new Map();
				missing += failed.size;
				cached += player.assets ? player.assets.size : 0;
				for (const base of failed.keys()) {
					missingNames.add(String(base).split("/").pop());
				}
			}
			const names = Array.from(missingNames);
			const shown = names.slice(0, 10);
			const more = names.length > shown.length ? ` 另有 ${names.length - shown.length} 项` : "";
			lines.push(`指纹 ${assetFingerprint || "读取中…"} ｜ 缓存 ${cached} 套 ｜ 缺失 ${missing}${shown.length ? "：" + shown.join("、") + more : ""}`);
			lines.push(
				`预设 ${PRESET_LABELS[presetActive()] || presetActive()} ｜ 特效 ${fxFxEnabled() ? "开" : "关"} ｜ 进度条让位 ${lib.config[FX_CFG.handShift] ? "开" : "关"} ｜ 特效层级 ${lib.config[FX_CFG.level] || "cards"} ｜ 渲染分辨率 ${lib.config[FX_CFG.ratio] || "native"} ｜ 预加载 ${preloadMode()}${preloadMode() === "all" ? "（解码贴图约 1.7 GB）" : ""}`
			);
			lines.push(`每帧 ${fxFrameStats.avg.toFixed(2)}ms（最近 ${fxFrameStats.last.toFixed(2)} / 峰值 ${fxFrameStats.max.toFixed(2)} ｜ ${fxFrameStats.frames} 帧）｜ 性能优化 ${fxPerfOn() ? "开" : "关"} ｜ 原生性能 ${fxNativePerfOn() ? "开" : "关"} ｜ 首帧 ${fxFrameStats.firstFrameMs.toFixed(0)}ms ｜ ${fxFrameStats.layers} 层 ${fxFrameStats.verts} 顶点 ｜ 锚点 ${fxFrameStats.anchor || "-"}`);
			lines.push(`警告 ${fxWarnings.length} 条${fxWarnings.length ? "：\n  " + fxWarnings.join("\n  ") : ""}`);
			if (fxTriggerLogEnabled()) {
				lines.push(`最近触发 ${fxTriggerLog.length} 条${fxTriggerLog.length ? "：\n  " + fxTriggerLog.join("\n  ") : "：（暂无）"}`);
			} else {
				lines.push("最近触发：（未开启记录，可在 设置 → 扩展 → 武将特效 → 记录最近触发 打开）");
			}
			return lines.join("\n");
		};

		// 导出 / 导入：Electron 用系统「另存为 / 打开」对话框；安卓走引擎自带导出 + 文件选择；
		// 两条路都不通时退回面板内文本框（Electron 不支持 window.prompt）
		const ioArea = document.createElement("textarea");
		ioArea.style.cssText = "position:static;display:none;width:100%;height:56px;box-sizing:border-box;margin:3px 0;background:rgba(255,255,255,0.06);border:1px solid #555;border-radius:4px;color:#eee;padding:3px 5px;font-size:11px;outline:none;transition:none;resize:none;white-space:pre;overflow:auto";
		const ioTip = makeRow("font-size:11px;opacity:0.72;margin:0;white-space:normal");
		const applyImportText = (raw) => {
			if (!presetEditable()) {
				ioTip.textContent = "当前预设是「默认」（基准，不可调）；切到 电脑版 / 手机版 / 自定义1~3 再导入";
				return false;
			}
			const text = String(raw || "").trim();
			if (!text) {
				ioTip.textContent = "没有拿到配置内容";
				return false;
			}
			let data;
			try {
				data = JSON.parse(text);
			} catch (error) {
				ioTip.textContent = "导入失败：不是合法的 JSON";
				return false;
			}
			if (!isPlainData(data)) {
				ioTip.textContent = "导入失败：最外层要是一个对象";
				return false;
			}
			// 先全部校验（只校验不写）→ 一处错就整包不写，不把脏数据存进配置
			const errors = [];
			const clean = {};
			if (data.ver !== undefined && data.ver !== null) {
				clean.ver = String(data.ver);
			}
			if (data.scale !== undefined) {
				clean.scale = checkNumberTable("scale", data.scale, errors);
			}
			if (data.offset !== undefined) {
				clean.offset = checkNumberTable("offset", data.offset, errors);
			}
			if (data.aspect !== undefined) {
				clean.aspect = checkNumberTable("aspect", data.aspect, errors);
			}
			if (data.layer !== undefined) {
				clean.layer = checkNumberTable("layer", data.layer, errors);
			}
			if (data.hold !== undefined) {
				clean.hold = checkNumberTable("hold", data.hold, errors);
			}
			if (data.flip !== undefined) {
				clean.flip = checkBoolTable("flip", data.flip, errors);
			}
			if (data.audioOff !== undefined) {
				clean.audioOff = checkAudioOffTable(data.audioOff, errors);
			}
			if (data.disabled !== undefined) {
				clean.disabled = checkDisabledList(data.disabled, errors);
			}
			if (data.presets !== undefined) {
				clean.presets = checkPresets(data.presets, errors);
			}
			if (data.settings !== undefined) {
				clean.settings = checkSettings(data.settings, errors);
			}
			let customRulesText = null;
			if (data.customRules !== undefined) {
				if (typeof data.customRules !== "string") {
					errors.push("customRules 要是一段 JSON 字符串");
				} else if (data.customRules.trim()) {
					try {
						const checked = validateCustomRules(JSON.parse(data.customRules));
						if (checked.errors.length) {
							for (const message of checked.errors) {
								errors.push(`customRules ${message}`);
							}
						} else {
							customRulesText = data.customRules.trim();
						}
					} catch (error) {
						errors.push("customRules 不是合法 JSON");
					}
				} else {
					customRulesText = "";
				}
			}
			if (errors.length) {
				const shown = errors.slice(0, 6).join("；");
				ioTip.textContent = `导入失败（没有写入任何配置）：${shown}${errors.length > 6 ? `；…另有 ${errors.length - 6} 处` : ""}`;
				return false;
			}
			// 校验全过才写
			if (clean.scale) game.saveConfig(FX_CFG.scaleMap, clean.scale);
			if (clean.offset) game.saveConfig(FX_CFG.offsetMap, clean.offset);
			if (clean.aspect) game.saveConfig(FX_CFG.aspectMap, clean.aspect);
			if (clean.layer) game.saveConfig(FX_CFG.layerMap, clean.layer);
			if (clean.hold) game.saveConfig(FX_CFG.holdMap, clean.hold);
			if (clean.flip) game.saveConfig(FX_CFG.flipMap, clean.flip);
			if (clean.audioOff) game.saveConfig(FX_CFG.audioOff, clean.audioOff);
			if (clean.disabled) game.saveConfig(FX_CFG.disabled, clean.disabled);
			if (clean.presets) game.saveConfig(FX_CFG.presets, clean.presets);
			if (clean.settings) {
				for (const name of Object.keys(clean.settings)) {
					game.saveConfig(FX_CFG[name], clean.settings[name]);
				}
				// 导入里只要把总开关关了 / 开了静音背景音，就立刻把接管的 BGM 交还
				if (clean.settings.enabled === false || clean.settings.muteBgm === true) {
					stopBgm();
				}
			}
			let rulesNote = "";
			if (customRulesText !== null) {
				game.saveConfig(FX_CFG.customRules, customRulesText);
				const reloaded = typeof window !== "undefined" && window.nnTexFx && typeof window.nnTexFx.reloadRules === "function" ? window.nnTexFx.reloadRules() : false;
				if (!reloaded) {
					rulesNote = "；规则表已写入但重整失败（看测试台底部「警告」）";
				}
			}
			renderPage();
			refreshPresetRow();
			ioTip.textContent = `配置已导入${clean.ver ? `（来自 ${clean.ver}）` : ""}：尺寸 / 位置 / 比例 / 层级 / 开关 / 音频 / 暂停 / 预设 / 设置项 已写回${rulesNote}`;
			return true;
		};
		const applyImport = () => applyImportText(ioArea.value);
		// Electron：取 remote.dialog（@electron/remote 或旧版 electron.remote）
		const electronRemote = () => {
			try {
				if (typeof window === "undefined" || typeof window.require !== "function") {
					return null;
				}
				let remote = null;
				try {
					remote = window.require("@electron/remote");
				} catch (error) {
					const electron = window.require("electron");
					remote = electron && electron.remote;
				}
				return remote && remote.dialog ? remote : null;
			} catch (error) {
				return null;
			}
		};
		// 隐藏的文件选择器（Electron / 安卓都可用来选要导入的 json）
		const fileInput = document.createElement("input");
		fileInput.type = "file";
		fileInput.accept = ".json,application/json,text/plain";
		fileInput.style.cssText = "position:static;display:none";
		fileInput.onchange = () => {
			const file = fileInput.files && fileInput.files[0];
			if (!file) {
				return;
			}
			const reader = new FileReader();
			reader.onload = () => {
				applyImportText(String(reader.result || ""));
				fileInput.value = "";
			};
			reader.onerror = () => {
				ioTip.textContent = "读取文件失败";
				fileInput.value = "";
			};
			reader.readAsText(file);
		};
		searchRow.appendChild(
			makeSpan("导出", () => {
				const text = JSON.stringify(dumpSettings());
				// 文件名带上当前预设名（如 武将特效参数_1.5_电脑版.json）
				const presetName = PRESET_LABELS[presetActive()] || presetActive() || "预设";
				const fileName = `武将特效参数_${FX_VERSION}_${presetName}.json`;
				// ① Electron：系统「另存为」对话框，自己选位置
				const remote = electronRemote();
				if (remote && lib.node && lib.node.fs) {
					try {
						const picked = remote.dialog.showSaveDialogSync({
							title: "保存武将特效参数",
							defaultPath: fileName,
							filters: [{ name: "JSON", extensions: ["json"] }],
						});
						if (!picked) {
							ioTip.textContent = "已取消导出";
							return;
						}
						lib.node.fs.writeFileSync(picked, text, "utf8");
						ioTip.textContent = "已保存到 " + picked;
						return;
					} catch (error) {
						ioTip.textContent = "保存对话框不可用，改用引擎导出：" + error;
					}
				}
				// ② 其它平台（手机等）：先把 JSON 填进下方文本框，旁边有「复制」按钮可直接进剪贴板
				ioArea.style.display = "block";
				ioArea.value = text;
				applyImportBtn.style.display = "none";
				copyOutBtn.style.display = "";
				// ③ 引擎有 export 就同时落一份文件（安卓写在 Android/data/<包名>/files/）
				if (typeof game.export === "function") {
					try {
						game.export(text, fileName);
						ioTip.textContent = `已在应用目录导出一份（Android/data/<包名>/files/${fileName}）；也已填进下面文本框，可点「复制」拷进剪贴板`;
						return;
					} catch (error) {}
				}
				ioTip.textContent = "已填进下面的文本框：点「复制」进剪贴板，或点进文本框手动全选复制";
			}, "min-width:40px;margin-left:4px;padding:2px 4px;font-size:12px")
		);
		const applyImportBtn = makeSpan("应用导入", () => {
			applyImport();
		}, "display:none;min-width:60px;margin-left:2px;padding:2px 4px;font-size:12px");
		// 导出后把文本框里的 JSON 直接拷进剪贴板（手机最省事）
		const copyOutBtn = makeSpan("复制", () => {
			const value = ioArea.value || "";
			const done = () => {
				ioTip.textContent = "已复制到剪贴板，去别处粘贴即可";
			};
			const fallback = () => {
				try {
					ioArea.focus();
					ioArea.select();
					document.execCommand("copy");
					done();
				} catch (error) {
					ioTip.textContent = "复制失败：点进下面的文本框手动全选复制";
				}
			};
			if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
				navigator.clipboard.writeText(value).then(done, fallback);
				return;
			}
			fallback();
		}, "display:none;min-width:46px;margin-left:2px;padding:2px 4px;font-size:12px");
		searchRow.appendChild(
			makeSpan("导入", () => {
				// 先弹文件选择；找不到文件（或平台不支持）时退到文本框粘贴
				try {
					fileInput.click();
				} catch (error) {}
				ioArea.style.display = "block";
				applyImportBtn.style.display = "";
				copyOutBtn.style.display = "none";
				ioTip.textContent = "选择刚才导出的 JSON 文件；也可以把它粘进下面文本框后点『应用导入』";
			}, "min-width:40px;margin-left:2px;padding:2px 4px;font-size:12px")
		);
		searchRow.appendChild(
			makeSpan("诊断", () => {
				ioArea.style.display = "block";
				ioArea.value = buildDiagnostics();
				applyImportBtn.style.display = "none";
				copyOutBtn.style.display = "";
				ioTip.textContent = "诊断文本已生成，点「复制」拷走（里面只有版本 / 指纹 / 缺失 / 警告 / 最近触发）";
			}, "min-width:40px;margin-left:2px;padding:2px 4px;font-size:12px")
		);
		// B3：外部规则表（JSON 数组，跟 FX_RULES 合并；保存后立刻重装规则技）
		const saveRulesBtn = makeSpan("保存规则表", () => {
			const text = String(ioArea.value || "").trim();
			if (text) {
				let parsed = null;
				try {
					parsed = JSON.parse(text);
				} catch (error) {
					ioTip.textContent = `规则表没保存：不是合法 JSON（${(error && error.message) || "解析失败"}）`;
					return;
				}
				// 逐条查字段类型 / 结构：脏规则不会写进配置（也就不会把整套规则搞挂）
				const checked = validateCustomRules(parsed);
				if (checked.errors.length) {
					const shown = checked.errors.slice(0, 6).join("；");
					ioTip.textContent = `规则表没保存（没有写入任何规则）：${shown}${checked.errors.length > 6 ? `；…另有 ${checked.errors.length - 6} 处` : ""}`;
					return;
				}
			}
			game.saveConfig(FX_CFG.customRules, text);
			const ok = typeof window !== "undefined" && window.nnTexFx && typeof window.nnTexFx.reloadRules === "function" ? window.nnTexFx.reloadRules() : false;
			ioTip.textContent = ok ? "规则表已保存并立刻生效（旧规则技已撕、按新表重装）" : "规则表已保存，但重新装配失败：看测试台底部「警告」（改对后再点「保存规则表」能立刻恢复）";
		}, "min-width:70px;margin-left:2px;padding:2px 4px;font-size:12px");
		searchRow.appendChild(
			makeSpan("规则表", () => {
				const current = typeof lib.config[FX_CFG.customRules] === "string" ? lib.config[FX_CFG.customRules] : "";
				ioArea.style.display = "block";
				ioArea.value = current;
				applyImportBtn.style.display = "none";
				copyOutBtn.style.display = "";
				ioTip.textContent = '外部规则表（JSON 数组）例：[{"char":["pot_zhouyu"],"skill":"potxiongzi","point":"costAfter","media":"szy_huo"}]；media 省略 → 取与 skill 同名的素材键，point 省略 → After，char 省略 → 任意角色；填完点「保存规则表」（只能写字符串 / 数字 / 数组 / 对象，写不了函数）';
			}, "min-width:46px;margin-left:2px;padding:2px 4px;font-size:12px")
		);
		searchRow.appendChild(saveRulesBtn);
		searchRow.appendChild(applyImportBtn);
		searchRow.appendChild(copyOutBtn);
		box.appendChild(searchRow);
		// 武将筛选行：一排按钮，点某个武将就只看他那组素材（再点「全部」回全部）
		// 组的顺序 / 组内顺序 = data.js 的 FX_MEDIA_GROUPS（素材列表本身也按武将分组排）
		let groupFilter = "";
		const groupRow = makeRow("display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-bottom:3px");
		const groupKeysOf = (label) => {
			const group = FX_MEDIA_GROUPS.find((item) => item.label === label);
			return group ? group.keys : [];
		};
		const inGroup = (key) => !groupFilter || groupKeysOf(groupFilter).includes(key);
		const refreshGroupRow = () => {
			for (const node of groupRow.childNodes) {
				if (node.__group === undefined) {
					continue;
				}
				node.style.background = node.__group === groupFilter ? "rgba(120,200,255,0.35)" : "transparent";
			}
		};
		const groupBtn = (label, text) => {
			const btn = makeSpan(
				text,
				() => {
					groupFilter = label;
					currentPage = 0;
					refreshGroupRow();
					renderPage();
				},
				"min-width:52px;padding:1px 5px;font-size:12px"
			);
			btn.__group = label;
			return btn;
		};
		groupRow.appendChild(groupBtn("", "全部"));
		for (const group of FX_MEDIA_GROUPS) {
			groupRow.appendChild(groupBtn(group.label, group.label));
		}
		refreshGroupRow();
		box.appendChild(groupRow);
		box.appendChild(fileInput);
		box.appendChild(ioArea);
		box.appendChild(ioTip);

	// 测试用层级切换（不写配置；只列高档，默认「盖住界面」）
	const zRow = makeRow("display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin-bottom:3px");
	zRow.appendChild(makeSpan("画布层级", null, "cursor:default;border:none;padding:2px 2px;font-size:12px"));
	const zButtons = [];
	const refreshZ = () => {
		const current = zIndexOverride || FX_Z_PRESETS.normal;
		for (const [btn, value] of zButtons) {
			btn.style.background = String(current) === String(value) ? "rgba(120,180,255,0.35)" : "transparent";
		}
	};
	const applyZ = (value) => {
		setZIndexOverride(value);
		for (const player of fxPlayers) {
			if (player.canvas) {
				player.canvas.style.zIndex = resolvedZIndex();
			}
		}
		refreshZ();
	};
	for (const [label, value] of [
		["盖住界面", FX_Z_PRESETS.normal],
		["盖住加载", FX_Z_PRESETS.loading],
		["最顶层", FX_Z_PRESETS.top],
	]) {
		const btn = makeSpan(label, () => applyZ(value), "padding:2px 8px;font-size:12px");
		zButtons.push([btn, value]);
		zRow.appendChild(btn);
	}
	zRow.appendChild(
		makeSpan("跟随设置", () => {
			setZIndexOverride("");
			for (const player of fxPlayers) {
				if (player.canvas) {
					player.canvas.style.zIndex = resolvedZIndex();
				}
			}
			refreshZ();
		}, "padding:2px 8px;font-size:12px")
	);
	// 锚点框：把当前预览素材的锚点元素在屏幕上描出来（调位置 / 尺寸时看单位框在哪）
	// 锚点框开关（位置模式会自动打开它 —— 拖动要用它当把手）
	function setAnchorFrameOn(value) {
		anchorFrameOn = !!value;
		anchorBtn.textContent = anchorFrameOn ? "锚点框：开" : "锚点框：关";
		anchorBtn.style.background = anchorFrameOn ? "rgba(255,120,120,0.30)" : "transparent";
		updateAnchorFrame();
	}
	const anchorBtn = makeSpan("锚点框：关", () => {
		setAnchorFrameOn(!anchorFrameOn);
	}, "padding:2px 8px;font-size:12px");
	zRow.appendChild(anchorBtn);
	// 面板打开时默认「盖住界面」，关闭面板会回到设置里的值
	setZIndexOverride(FX_Z_PRESETS.normal);
	for (const player of fxPlayers) {
		if (player.canvas) {
			player.canvas.style.zIndex = resolvedZIndex();
		}
	}
	refreshZ();
	box.appendChild(zRow);

	const tipRow = makeRow("opacity:0.65;font-size:11px;cursor:default;line-height:15px;margin-bottom:4px");
	tipRow.style.whiteSpace = "normal";
	tipRow.textContent = "点名字播放（会先停掉上一个）；尺寸 / 位置 / 比例 / 层级 / 镜像 / 暂停 调整都会保存，可重置";
	box.appendChild(tipRow);

	const listBox = document.createElement("div");
	listBox.style.cssText = "position:static;display:block;transition:none";
	box.appendChild(listBox);

	const navRow = makeRow("text-align:center;margin-top:8px");
	const prevBtn = makeSpan("▲ 上一页", () => {
		if (currentPage > 0) {
			currentPage--;
			renderPage();
		}
	});
	const pageLabel = makeSpan("", null, "cursor:default;border:none;min-width:58px");
	const nextBtn = makeSpan("▼ 下一页", () => {
		if (currentPage < totalPages - 1) {
			currentPage++;
			renderPage();
		}
	});
	// 循环预览 + 一键试看全部（调参时不用反复点）
	let loopOn = false;
	let loopKey = "";
	let playlist = [];
	let previewTimer = null;
	let previewRunning = false;
	// 当前这条预览的起点时间 / 本次允许的最长停留（队列兑底超时用）
	let previewSince = 0;
	let previewTimeout = 20000;
	const loopBtn = makeSpan("↻ 循环", () => {
		loopOn = !loopOn;
		if (!loopOn) {
			loopKey = "";
		}
		loopBtn.style.background = loopOn ? "rgba(120,180,255,0.35)" : "transparent";
	}, "min-width:64px");
	// 预览的锚点角色：对局中就用本地玩家 → anchor:"player" 的素材预览也贴在将面上（跟局内一致）
	// 菜单里没有对局 → null → 锚点类素材退回全屏预览
	const previewAnchor = () => (game && game.me ? game.me : null);
	// 预览前把两块画布都停掉（避免上一块画布的预览残留）
	const previewPlay = (key) => {
		// 预览前先把两块画布都停掉（上一段还在播时点别的 → 两段叠着）
		for (const player of fxPlayers) {
			player.stop();
		}
		previewSince = Date.now();
		// 单条兑底超时：正常靠「节点空了」推进，这只防卡死 → 放宽到 20s（cm_zhenwang 动画 12.8s 别被截断）
		const previewConf = FX_MEDIA[key];
		previewTimeout = Math.max(20000, (previewConf && typeof previewConf.duration === "number" ? previewConf.duration : 0) + 8000);
		// 光环是 DOM 图标（不是骨骼动画）→ 用 halo.js 的预览把它挂出来
		if (FX_HALO_KEYS.includes(key)) {
			hideProgressPreview();
			hideWuyiPreview();
			anchorFrameKey = "";
			hideAnchorFrame();
			showHaloPreview();
			return;
		}
		// 武翊阶段徽记也是 DOM 图标 → 用 wuyiIcon.js 的预览（显示「肆」）
		if (FX_WUYI_KEYS.includes(key)) {
			hideProgressPreview();
			hideHaloPreview();
			anchorFrameKey = "";
			hideAnchorFrame();
			showWuyiPreview();
			return;
		}
		hideHaloPreview();
		hideWuyiPreview();
		// 进度条不是骨骼动画（2D 覆盖层）→ 用 progress.js 的预览把条画出来（示例数值）
		if (PROGRESS_KEYS.includes(key)) {
			// 含两个「数字」键（prog_num_smc / prog_num_caomao）→ 同样按对应武将的条预览
			showProgressPreview(key.includes("weiyan") ? "weiyan" : key.includes("smc") ? "smc" : "caomao");
			// 进度条预览没有骨骼锚点 → 锚点框收起
			anchorFrameKey = "";
			hideAnchorFrame();
			return;
		}
		// 预览骨骼素材时把进度条预览收起来（碎裂 / 寂灭光柱 只播自己；
		// 它们的锚点依旧能算出「进度条那块位置」—— progressBarBox 按 mediaKey 回退到预览框）
		hideProgressPreview();
		// 跟随层（follow）单独播会被跳过 → 改成预览它的主体（主体会把跟随层一起带出来）
		const conf = FX_MEDIA[key];
		const playKey = conf && typeof conf.follow === "string" && FX_MEDIA[conf.follow] ? conf.follow : key;
		// 锚点框跟着当前预览的素材（follow 层用它的主体）
		anchorFrameKey = playKey;
		anchorFrameAnchor = previewAnchor();
		playFxLocal(playKey, true, anchorFrameAnchor);
		updateAnchorFrame();
	};
	// 预览定时器：队列播完接下一个 / 循环重播；都没活干就自己收掉
	// （循环单独也能用：开「循环」后点某条素材，就会一直重播它）
	const ensurePreviewTimer = () => {
		if (previewTimer !== null) {
			return;
		}
		previewTimer = setInterval(() => {
			// 注意：最小化后也必须继续推进 —— 最小化正是为了把面板收起来看特效；
			// 按 collapsed 暂停会让「试看全部 / 循环」在最小化时卡住（看不见东西）
			if (fxPlayers.some((player) => player.nodes.length)) {
				// 兑底：超过 previewTimeout 还在播 → 强制停掉，下一拍推进队列
				if (previewSince && Date.now() - previewSince > previewTimeout) {
					for (const player of fxPlayers) {
						player.stop();
					}
					previewSince = Date.now();
				}
				return;
			}
			if (playlist.length) {
				previewPlay(playlist.shift());
				return;
			}
			if (loopOn && loopKey) {
				previewPlay(loopKey);
				return;
			}
			if (previewRunning) {
				// 队列播完就自动收尾，按钮回到「试看全部」
				stopPreview();
				return;
			}
			clearInterval(previewTimer);
			previewTimer = null;
		}, 260);
	};
	// 试看全部：再点一次就是「停止」（也停掉循环预览并清空队列）
	const playAllBtn = makeSpan("▶ 试看全部", () => {
		if (previewRunning) {
			stopPreview();
			for (const player of fxPlayers) {
				player.stop();
			}
			return;
		}
		const pool = allKeys.filter(inGroup);
		const matched = searchText ? pool.filter((key) => fxLabel(key).includes(searchText)) : pool.slice();
		// 循环素材（雄姿字 / 龙鳞 / 框粒子 / 霆威定格 / 寂灭光柱…）节点永不为空 → 会把队列卡住，整条跳过
		playlist = matched.filter((key) => !(FX_MEDIA[key] && FX_MEDIA[key].loop));
		const skippedLoop = matched.length - playlist.length;
		loopKey = "";
		previewRunning = true;
		if (skippedLoop > 0) {
			ioTip.textContent = `试看全部：跳过 ${skippedLoop} 条循环素材（循环预览请用「↻ 循环」）`;
		}
		playAllBtn.textContent = "■ 停止试看";
		playAllBtn.style.background = "rgba(255,150,120,0.35)";
		ensurePreviewTimer();
	}, "min-width:82px");
	navRow.append(loopBtn, playAllBtn, prevBtn, pageLabel, nextBtn);
	// 停止预览（按钮 / 面板关闭都走这里）
	const stopPreview = () => {
		hideProgressPreview();
		hideHaloPreview();
		hideWuyiPreview();
		// 骨骼预览也一起停（以前只收预览层，循环动画会在面板消失后继续跑）
		for (const player of fxPlayers) {
			try {
				player.stop();
			} catch (error) {}
		}
		if (previewTimer !== null) {
			clearInterval(previewTimer);
			previewTimer = null;
		}
		loopKey = "";
		playlist = [];
		previewSince = 0;
		if (previewRunning) {
			previewRunning = false;
			playAllBtn.textContent = "▶ 试看全部";
			playAllBtn.style.background = "transparent";
		}
	};
	testPanelCleanup = () => {
		stopPreview();
	};
	box.appendChild(navRow);

	// 调试用：显示当前正在渲染的层 + 版本/指纹/缺失素材数
	const statusRow = makeRow("opacity:0.55;font-size:11px;margin-top:4px;word-break:break-all");
	statusRow.style.whiteSpace = "normal";
	statusRow.textContent = "当前层：无";
	box.appendChild(statusRow);
	const triggerRow = makeRow("opacity:0.55;font-size:11px;word-break:break-all");
	triggerRow.style.whiteSpace = "normal";
	triggerRow.textContent = "最近触发：";
	box.appendChild(triggerRow);
	const infoRow = makeRow("opacity:0.55;font-size:11px;word-break:break-all");
	const warnRow = makeRow("font-size:11px;word-break:break-all;white-space:normal;color:#ffb86b");
	warnRow.style.whiteSpace = "normal";
	box.appendChild(warnRow);
	infoRow.style.whiteSpace = "normal";
	box.appendChild(infoRow);
	fxComputeFingerprint();
	const refreshInfoRow = () => {
		let missing = 0;
		let cached = 0;
		for (const player of fxPlayers) {
			missing += ((player && player.failed) || new Map()).size;
			cached += player.assets ? player.assets.size : 0;
		}
		const engine = fxEngineVersion() || "未知";
		if (fxWarnings.length) {
			warnRow.textContent = `警告 ${fxWarnings.length}：${fxWarnings[fxWarnings.length - 1]}`;
			warnRow.style.display = "";
		} else {
			warnRow.textContent = "";
			warnRow.style.display = "none";
		}
		const progress = spinePlayer.preloadProgress;
		const preloadText = progress && progress.total ? ` ｜ 预载 ${progress.done}/${progress.total}${progress.running ? "…" : ""}` : "";
		const retry = spinePlayer.retryInfo;
		const retryText = missing && retry && retry.attempts ? ` ｜ 已重试 ${retry.attempts} 次` : "";
		const preMode = preloadMode();
		const preWarn = preMode === "all" ? " ｜ 预载：全部素材（解码贴图约 1.7 GB，高内存）" : preMode === "match" ? " ｜ 预载：仅参战武将" : " ｜ 预载：关闭";
		infoRow.textContent = `扩展 ${FX_VERSION} ｜ 本体 ${engine} ｜ 指纹 ${assetFingerprint || "读取中…"} ｜ 缓存 ${cached} 套 ｜ 缺失 ${missing}${preloadText}${retryText}${preWarn}`;
		if (!fxTriggerLogEnabled()) {
			triggerRow.textContent = "最近触发：未开启记录（设置 → 扩展 → 武将特效 → 记录最近触发）";
		} else if (fxTriggerLog.length) {
			triggerRow.textContent = `最近触发：${fxTriggerLog[fxTriggerLog.length - 1]}`;
		} else {
			triggerRow.textContent = "最近触发：（还没记到）";
		}
	};
	refreshInfoRow();
	const statusTimer = setInterval(() => {
		const layers = fxPlayers.flatMap((player) => player.nodes.map((node) => `${node.key}@${node.order || 0}`));
		statusRow.textContent = `当前层(${layers.length})：${layers.join(" , ") || "无"} ｜ 每帧 ${fxFrameStats.avg.toFixed(2)}ms 峰值 ${fxFrameStats.max.toFixed(2)} ｜ 首帧 ${fxFrameStats.firstFrameMs.toFixed(0)}ms ｜ ${fxFrameStats.layers} 层 ${fxFrameStats.verts} 顶点 ｜ 锚点 ${fxFrameStats.anchor || "-"}`;
		refreshInfoRow();
		updateAnchorFrame();
	}, 250);

	// 触屏时把面板内字号整体 +1，方便手机上点按（dataset 标记防重复放大）
	const applyPanelFont = () => {
		if (!lib.config.touchscreen) {
			return;
		}
		for (const node of panel.querySelectorAll("span,input")) {
			if (node.dataset.fxFs) {
				continue;
			}
			node.dataset.fxFs = "1";
			const cur = parseFloat(node.style.fontSize) || 12;
			node.style.fontSize = `${cur + 1}px`;
		}
	};

	const renderVictoryPage = () => {
		while (listBox.firstChild) {
			listBox.removeChild(listBox.firstChild);
		}
		// 「循环 / 试看全部」只对骨骼素材有意义，胜利语音模式先藏起来
		loopBtn.style.display = "none";
		playAllBtn.style.display = "none";
		const shown = searchText ? FX_VICTORY.filter((entry) => entry.label.includes(searchText)) : FX_VICTORY.slice();
		totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
		if (currentPage > totalPages - 1) {
			currentPage = totalPages - 1;
		}
		const start = currentPage * PAGE_SIZE;
		for (const entry of shown.slice(start, start + PAGE_SIZE)) {
			const item = makeRow("margin:3px 0");
			item.appendChild(
				makeSpan(entry.label, () => {
					playVictoryVoice(entry, true);
				}, "min-width:196px;margin:0 3px 0 0;padding:2px 6px;text-align:left;font-size:12px")
			);
			item.appendChild(makeSpan("■ 停止", () => stopVictoryVoice(), "min-width:52px;margin:0 1px;padding:2px 4px;font-size:12px"));
			listBox.appendChild(item);
		}
		pageLabel.textContent = `${currentPage + 1} / ${totalPages}`;
		if (searchText) {
			pageLabel.textContent += `（筛出 ${shown.length} 条）`;
		}
		prevBtn.style.opacity = currentPage <= 0 ? "0.35" : "1";
		nextBtn.style.opacity = currentPage >= totalPages - 1 ? "0.35" : "1";
		applyPanelFont();
	};
	const renderPage = () => {
		if (adjustMode === "victory") {
			renderVictoryPage();
			return;
		}
		loopBtn.style.display = "";
		playAllBtn.style.display = "";
		while (listBox.firstChild) {
			listBox.removeChild(listBox.firstChild);
		}
		// 搜索过滤：按显示名子串匹配（空 = 全部）
		const pool = allKeys.filter(inGroup);
		const shown = searchText ? pool.filter((key) => fxLabel(key).includes(searchText)) : pool;
		totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
		if (currentPage > totalPages - 1) {
			currentPage = totalPages - 1;
		}
		const start = currentPage * PAGE_SIZE;
		for (const mediaKey of shown.slice(start, start + PAGE_SIZE)) {
			const item = makeRow("display:flex;align-items:center;gap:2px;margin:3px 0");
			// 素材名 + 当前数值（点一下就播放）
			const nameBtn = makeSpan("", () => {
				// 点了某条就播它；开了「循环」就反复播这一条
				loopKey = loopOn && !PROGRESS_KEYS.includes(mediaKey) ? mediaKey : "";
				playlist = [];
				previewPlay(mediaKey);
				// 锚点类素材在菜单里（没有将面/手牌可量）只能全屏预览，顺手提示一下
				const previewConf = FX_MEDIA[mediaKey];
				if (previewConf && previewConf.anchor && previewConf.anchor !== "screen" && !previewAnchor()) {
					ioTip.textContent = "当前在菜单里（没有将面/手牌可量）→ 锚点类素材按全屏预览；调它请在对局中打开测试台";
				}
				if (loopOn) {
					ensurePreviewTimer();
				}
			}, "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0 3px 0 0;padding:2px 6px;text-align:left;font-size:12px");
			const refresh = () => {
				const scaleText = effectiveScale(mediaKey).toFixed(2);
				const x = effectiveOffset(mediaKey, "x");
				const y = effectiveOffset(mediaKey, "y");
				const offsetText = `${x >= 0 ? "+" : ""}${x.toFixed(2)}, ${y >= 0 ? "+" : ""}${y.toFixed(2)}`;
				// 名字后面带上「锚点」：位置参数的含义跟着锚点走（全屏 / 将面框 / 手牌区 / 将面角 / 角色 / 进度条），不写出来看不出
				const conf = FX_MEDIA[mediaKey];
				const anchorName = conf && conf.anchor ? FX_ANCHOR_TAGS[conf.anchor] || conf.anchor : "";
				const label = fxLabel(mediaKey) + (anchorName ? `·${anchorName}` : "");
				const off = isMediaDisabled(mediaKey) ? "（已关闭）" : "";
				if (adjustMode === "scale") {
					nameBtn.textContent = `${label} ${scaleText}${off}`;
				} else if (adjustMode === "position") {
					nameBtn.textContent = `${label} (${offsetText})${off}`;
				} else {
					nameBtn.textContent = `${label}${off}`;
				}
			};
			refresh();
			item.appendChild(nameBtn);
			if (adjustMode === "scale") {
				for (const delta of [-0.05, -0.01, 0.01, 0.05]) {
					item.appendChild(
						makeSpan(delta > 0 ? `+${delta}` : `${delta}`, () => {
							saveScale(mediaKey, effectiveScale(mediaKey) + delta);
							refresh();
						}, "min-width:44px;margin:0 1px;padding:2px 2px;font-size:12px")
					);
				}
				item.appendChild(
					makeSpan("重置", () => {
						saveScale(mediaKey, null);
						refresh();
					}, "min-width:44px;margin:0 1px;padding:2px 2px;font-size:12px")
				);
			} else if (adjustMode === "audio") {
				// 音频：分别开关该素材的音效 / 背景音接管
				const conf = FX_MEDIA[mediaKey] || {};
				for (const [kind, text, styleOn] of [
					["sfx", "音效", "rgba(120,220,150,0.25)"],
					["bgm", "背景音", "rgba(120,180,255,0.25)"],
				]) {
					const has = kind === "bgm" ? !!conf.bgm : !!conf.audio;
					const btn = makeSpan("", null, "min-width:66px;margin:0 1px;padding:2px 6px;font-size:12px");
					const refreshAudio = () => {
						if (!has) {
							btn.textContent = `${text}：无`;
							btn.style.opacity = "0.4";
							btn.style.background = "transparent";
							return;
						}
						const off = isAudioOff(mediaKey, kind);
						btn.style.opacity = "1";
						btn.textContent = `${text}：${off ? "关" : "开"}`;
						btn.style.background = off ? "rgba(255,120,120,0.28)" : styleOn;
					};
					refreshAudio();
					if (has) {
						btn.onclick = () => {
							setAudioOff(mediaKey, kind, !isAudioOff(mediaKey, kind));
							refreshAudio();
						};
					}
					item.appendChild(btn);
				}
				// 试听：把这个素材能播的放一遍（音效 + 背景音接管），再点一下停
				if (conf.audio || conf.bgm) {
					const listenOn = listenKey === mediaKey;
					const listenBtn = makeSpan(listenOn ? "⏹ 停" : "▶ 试听", () => {
						const playing = startListenPreview(mediaKey);
						listenBtn.textContent = playing ? "⏹ 停" : "▶ 试听";
						listenBtn.style.background = playing ? "rgba(255,150,120,0.30)" : "transparent";
					}, "min-width:60px;margin:0 1px;padding:2px 6px;font-size:12px");
					if (listenOn) {
						listenBtn.style.background = "rgba(255,150,120,0.30)";
					}
					item.appendChild(listenBtn);
				}
			} else if (adjustMode === "hold") {
				// 暂停：单独调这个素材让游戏停多久（秒），空着就跟随全局倍率
				// 标签可直接点进去改数字（精确到 0.01s），配合 ± 按钮微调
				// 暂停模式按钮多，本行名称与标签都缩短，避免溢出面板
				nameBtn.style.minWidth = "118px";
				const labelBtn = makeSpan("", null, "min-width:60px;margin:0 2px 0 0;padding:2px 3px;font-size:11px;cursor:text");
				labelBtn.contentEditable = "true";
				// 聚焦就全选：直接打字就是覆盖，不会接在原数字后面
				labelBtn.onfocus = () => {
					try {
						const range = document.createRange();
						range.selectNodeContents(labelBtn);
						const selection = window.getSelection();
						selection.removeAllRanges();
						selection.addRange(range);
					} catch (error) {}
				};
				labelBtn.onblur = () => {
					const typed = parseFloat(String(labelBtn.textContent).replace(/[^0-9.]/g, ""));
					if (Number.isFinite(typed)) {
						saveHold(mediaKey, typed);
					}
					refreshHold();
					refresh();
				};
				const refreshHold = () => {
					const override = holdOverride(mediaKey);
					const seconds = effectiveHoldSeconds(mediaKey);
					labelBtn.textContent = `${override === null ? "默认 " : "自定义 "}${seconds.toFixed(2)}s`;
					labelBtn.style.background = override === null ? "transparent" : "rgba(255,200,120,0.25)";
				};
				refreshHold();
				const step = (delta) => {
					const next = Math.round((effectiveHoldSeconds(mediaKey) + delta) * 100) / 100;
					saveHold(mediaKey, Math.max(0, next));
					refreshHold();
					refresh();
				};
				item.appendChild(labelBtn);
				item.appendChild(makeSpan("−.05", () => step(-0.05), "min-width:36px;margin:0;padding:2px 2px;font-size:11px"));
				item.appendChild(makeSpan("−.01", () => step(-0.01), "min-width:32px;margin:0;padding:2px 2px;font-size:11px"));
				item.appendChild(makeSpan("+.01", () => step(0.01), "min-width:34px;margin:0;padding:2px 2px;font-size:11px"));
				item.appendChild(makeSpan("+.05", () => step(0.05), "min-width:36px;margin:0;padding:2px 2px;font-size:11px"));
				item.appendChild(
					makeSpan("重置", () => {
						saveHold(mediaKey, null);
						refreshHold();
						refresh();
					}, "min-width:26px;margin:0 0 0 2px;padding:2px 2px;font-size:11px")
				);
			} else if (adjustMode === "layer") {
				// 层级：单独给这个素材定 z-index（不填就用全局「特效层级」预设）
				nameBtn.style.minWidth = "118px";
				const layerLabel = makeSpan("", null, "min-width:86px;margin:0 2px 0 0;padding:2px 3px;font-size:11px;cursor:text");
				layerLabel.contentEditable = "true";
				// 聚焦就全选：直接打字就是覆盖，不会接在原数字后面
				layerLabel.onfocus = () => {
					try {
						const range = document.createRange();
						range.selectNodeContents(layerLabel);
						const selection = window.getSelection();
						selection.removeAllRanges();
						selection.addRange(range);
					} catch (error) {}
				};
				layerLabel.onblur = () => {
					// 允许负号：负数层级（如 -1）能把画布压到最底
					const raw = String(layerLabel.textContent).replace(/[^0-9-]/g, "");
					const typed = raw === "" ? null : Number(raw);
					if (typed === null || Number.isFinite(typed)) {
						saveLayer(mediaKey, typed);
						for (const player of fxPlayers) {
							player.refreshCanvasLayer();
						}
					}
					refreshLayer();
					refresh();
				};
				const refreshLayer = () => {
					const value = layerOverride(mediaKey);
					// 没设覆盖值时，画布会用「素材自带的 layer」（没写就是全局预设）；以前只显示全局值，看不出来
					const conf = FX_MEDIA[mediaKey];
					const base = conf && typeof conf.layer === "number" ? `素材层 ${conf.layer}` : `默认 ${resolvedZIndex()}`;
					layerLabel.textContent = value === null ? base : `自定义 ${value}`;
					layerLabel.style.background = value === null ? "transparent" : "rgba(255,200,120,0.25)";
				};
				refreshLayer();
				item.appendChild(layerLabel);
				item.appendChild(
					makeSpan("重置", () => {
						saveLayer(mediaKey, null);
						for (const player of fxPlayers) {
							player.refreshCanvasLayer();
						}
						refreshLayer();
						refresh();
					}, "min-width:52px;margin:0 1px;padding:2px 2px;font-size:12px")
				);
			} else if (adjustMode === "aspect") {
				// 比例：宽 / 高各自倍率（1.00 = 原样），跟「尺寸」相乘；用「轴：宽/高」切换当前改哪一轴
				const aspectLabel = makeSpan("", null, "min-width:92px;margin:0 2px 0 0;padding:2px 3px;font-size:11px;cursor:default");
				const axisBtn = makeSpan(`轴：${aspectAxis === "x" ? "宽" : "高"}`, () => {
					aspectAxis = aspectAxis === "x" ? "y" : "x";
					renderPage();
				}, "min-width:48px;margin:0 1px;padding:2px 2px;font-size:11px");
				const refreshAspect = () => {
					aspectLabel.textContent = `宽 ${effectiveAspect(mediaKey, "x").toFixed(2)} 高 ${effectiveAspect(mediaKey, "y").toFixed(2)}`;
				};
				refreshAspect();
				item.appendChild(aspectLabel);
				item.appendChild(axisBtn);
				for (const delta of [-0.05, -0.01, 0.01, 0.05]) {
					item.appendChild(
						makeSpan(delta > 0 ? `+${delta}` : `${delta}`, () => {
							saveAspect(mediaKey, aspectAxis, effectiveAspect(mediaKey, aspectAxis) + delta);
							refreshAspect();
							refresh();
						}, "min-width:38px;margin:0;padding:2px 2px;font-size:11px")
					);
				}
				item.appendChild(
					makeSpan("重置", () => {
						saveAspect(mediaKey, "x", null);
						saveAspect(mediaKey, "y", null);
						refreshAspect();
						refresh();
					}, "min-width:40px;margin:0 0 0 1px;padding:2px 2px;font-size:12px")
				);
			} else if (adjustMode === "flip") {
				// 伪素材（进度条 / 光环 / 武翊徽记）不走 Spine 的 flipX；跟随进度条的层（碎裂 / 寂灭光柱）翻转由条决定
				// （2D 进度条本身不读 effectiveFlip，单翻层会跟条错位）→ 这几类都不提供单独的镜像按钮
				if (PROGRESS_KEYS.includes(mediaKey) || FX_HALO_KEYS.includes(mediaKey) || FX_WUYI_KEYS.includes(mediaKey) || PROGRESS_FOLLOW_KEYS[mediaKey]) {
					item.appendChild(makeSpan("镜像：跟随进度条 / 不适用", null, "cursor:default;border:none;opacity:0.6;padding:2px 2px;font-size:11px"));
					listBox.appendChild(item);
					continue;
				}
				// 镜像：左右翻转（不填 = 用素材表里的 flipX）—— 碎裂/光柱这类朝一个方向的有用
				const flipBtn = makeSpan("", null, "min-width:72px;margin:0 1px;padding:2px 6px;font-size:12px");
				// 锚在进度条上的（碎裂 / 寂灭光柱）：进度条被让位镜像时效果也跟着翻 → 显示成「开」
				const flipMirrored = (key) => {
					const conf = FX_MEDIA[key];
					if (!conf || conf.anchor !== "progressBar") {
						return false;
					}
					return progressAnchorMirrored(key);
				};
				const refreshFlip = () => {
					const on = effectiveFlip(mediaKey) !== flipMirrored(mediaKey);
					flipBtn.textContent = on ? "镜像：开" : "镜像：关";
					flipBtn.style.background = on ? "rgba(120,200,255,0.30)" : "transparent";
				};
				refreshFlip();
				flipBtn.onclick = () => {
					if (!presetEditable(mediaKey)) {
						ioTip.textContent = "当前预设是「默认」（基准，不可调）→ 切到 电脑版 / 手机版 / 自定义1~3 再调";
						return;
					}
					saveFlip(mediaKey, !effectiveFlip(mediaKey));
					refreshFlip();
					refresh();
					// 顺手重播一遍，立刻能看到翻没翻（镜像每帧现读，已经没在播的话也能重新起来）
					previewPlay(mediaKey);
				};
				item.appendChild(flipBtn);
				item.appendChild(
					makeSpan("重置", () => {
						saveFlip(mediaKey, null);
						refreshFlip();
						refresh();
					}, "min-width:44px;margin:0 1px;padding:2px 6px;font-size:12px")
				);
			} else if (adjustMode === "toggle") {
				// 开关：关掉后游戏内不再播放该动画（测试台仍可预览）
				const toggleBtn = makeSpan("", null, "min-width:64px;margin:0 1px;padding:2px 6px;font-size:12px");
				const refreshToggle = () => {
					const disabled = isMediaDisabled(mediaKey);
					toggleBtn.textContent = disabled ? "已关闭" : "启用中";
					toggleBtn.style.background = disabled ? "rgba(255,120,120,0.30)" : "rgba(120,220,150,0.25)";
				};
				refreshToggle();
				toggleBtn.onclick = () => {
					setMediaDisabled(mediaKey, !isMediaDisabled(mediaKey));
					refreshToggle();
					refresh();
				};
				item.appendChild(toggleBtn);
				item.appendChild(
					makeSpan("全部开启", () => {
						// 全部开启：把禁用表整个清空（默认预设不可调，跟单个开关一样拦住）
						if (!presetEditable(mediaKey)) {
							// 熔断禁用（渲染连续出错）不受预设锁定影响，先清掉再提示
							clearAllMediaFaults();
							ioTip.textContent = "当前预设是「默认」（基准，不可调）→ 切到 电脑版 / 手机版 / 自定义1~3 再调";
							renderPage();
							return;
						}
						clearAllMediaFaults();
						game.saveConfig(FX_CFG.disabled, []);
						renderPage();
					}, "min-width:64px;margin:0 1px;padding:2px 6px;font-size:12px")
				);
			} else {
				// 位置微调：步长可切 0.01 / 0.05（取景框比例），正数向右 / 向上
				nameBtn.style.minWidth = "150px";
				item.appendChild(
					makeSpan(`步长${positionStep}`, () => {
						positionStep = positionStep === 0.01 ? 0.05 : 0.01;
						renderPage();
					}, "min-width:64px;margin:0 1px;padding:2px 4px;font-size:11px")
				);
				for (const [label, axis, sign] of [["←", "x", -1], ["→", "x", 1], ["↑", "y", 1], ["↓", "y", -1]]) {
					item.appendChild(
						makeSpan(label, () => {
							saveOffset(mediaKey, axis, effectiveOffset(mediaKey, axis) + sign * positionStep);
							refresh();
						}, "min-width:32px;margin:0;padding:2px 2px;font-size:11px")
					);
				}
				item.appendChild(
					makeSpan("重置", () => {
						saveOffset(mediaKey, "x", null);
						saveOffset(mediaKey, "y", null);
						refresh();
					}, "min-width:52px;margin:0 1px;padding:2px 2px;font-size:12px")
				);
			}
			listBox.appendChild(item);
		}
		pageLabel.textContent = `${currentPage + 1} / ${totalPages}`;
		if (searchText) {
			pageLabel.textContent += `（筛出 ${shown.length} 条）`;
		}
		prevBtn.style.opacity = currentPage <= 0 ? "0.35" : "1";
		nextBtn.style.opacity = currentPage >= totalPages - 1 ? "0.35" : "1";
		applyPanelFont();
	};
	renderPage();

	applyPanelFont();
	panel.appendChild(box);
	// 拖动：鼠标（mousedown/mousemove）与触屏（touchstart/touchmove）都支持；
	// 坐标统一除以 game.documentZoom，transition:none 保证 1:1 跟手
	let dragOrigin = null;
	const dragPoint = (event) => {
		const touch = (event.touches && event.touches[0]) || (event.changedTouches && event.changedTouches[0]);
		return touch ? { x: touch.clientX, y: touch.clientY } : { x: event.clientX, y: event.clientY };
	};
	const onDragMove = (event) => {
		if (!dragOrigin) {
			return;
		}
		// 10px 死区：手指轻微拖动不算拖面板，否则会阻止触屏点击
		if (!dragOrigin.moved) {
			const here = dragPoint(event);
			const gap = Math.max(Math.abs(here.x - dragOrigin.x), Math.abs(here.y - dragOrigin.y));
			if (gap < 10) {
				return;
			}
			dragOrigin.moved = true;
			suppressTap = true;
		}
		const { x, y, left, top, zoom } = dragOrigin;
		const point = dragPoint(event);
		panel.style.left = `${left + (point.x - x) / zoom}px`;
		panel.style.top = `${top + (point.y - y) / zoom}px`;
		panel.style.marginLeft = "0px";
		if (event.cancelable) {
			event.preventDefault();
		}
		event.stopPropagation();
	};
	const onDragEnd = (event) => {
		if (dragOrigin && !suppressTap) {
			// 单纯点击：不动面板、不拦默认行为，让 click 照常到按钮
			dragOrigin = null;
			detachDragListeners();
			return;
		}
		if (!dragOrigin) {
			return;
		}
		dragOrigin = null;
		detachDragListeners();
		// 松手：夹回可视区 + 记下新位置
		clampPanelIntoView();
		savePanelPos();
		if (event.cancelable) {
			event.preventDefault();
		}
		event.stopPropagation();
	};
	const detachDragListeners = () => {
		document.removeEventListener("mousemove", onDragMove, true);
		document.removeEventListener("mouseup", onDragEnd, true);
		document.removeEventListener("touchmove", onDragMove, true);
		document.removeEventListener("touchend", onDragEnd, true);
		document.removeEventListener("touchcancel", onDragEnd, true);
	};
	const onDragStart = (event) => {
		if (event.type === "mousedown" && event.button !== 0) {
			return;
		}
		// 搜索框 / 文本框 / 可编辑标签里的拖选不要变成拖面板
		const dragTarget = event.target;
		if (dragTarget && (dragTarget.tagName === "INPUT" || dragTarget.tagName === "TEXTAREA" || dragTarget.isContentEditable)) {
			return;
		}
		const zoom = game.documentZoom || 1;
		const rect = panel.getBoundingClientRect();
		const point = dragPoint(event);
		suppressTap = false;
		dragOrigin = { x: point.x, y: point.y, left: rect.left / zoom, top: rect.top / zoom, zoom, moved: false };
		document.addEventListener("mousemove", onDragMove, true);
		document.addEventListener("mouseup", onDragEnd, true);
		// 触屏用 capture + 非 passive，才能 drag 中阻止页面滚动
		document.addEventListener("touchmove", onDragMove, { capture: true, passive: false });
		document.addEventListener("touchend", onDragEnd, true);
		document.addEventListener("touchcancel", onDragEnd, true);
		// 这里不 preventDefault：点按要能传到按钮（触屏 click 靠它合成）
		event.stopPropagation();
	};
	panel.style.touchAction = "none";
	panel.addEventListener("mousedown", onDragStart);
	panel.addEventListener("touchstart", onDragStart, { passive: true });
	const prevCleanup = testPanelCleanup;
	testPanelCleanup = () => {
		// 先跑前一个清理（stopPreview：清预览定时器、按钮复位），再收本层的
		if (typeof prevCleanup === "function") {
			try {
				prevCleanup();
			} catch (error) {}
		}
		stopVictoryVoice();
		stopListenPreview();
		savePanelPos();
		anchorFrameOn = false;
		destroyAnchorFrame();
		hideHaloPreview();
		hideWuyiPreview();
		dragOrigin = null;
		clearInterval(statusTimer);
		window.removeEventListener("keydown", onPanelKeyDown);
		anchorFrameDragEnd();
		anchorFrameDragMode = false;
		panel.removeEventListener("mousedown", onDragStart);
		panel.removeEventListener("touchstart", onDragStart, { passive: true });
		detachDragListeners();
	};
	// B1：位置模式 + 当前预览的那条素材 → ←→↑↓ 做键盘微调（搜索框等输入控件聚焦时不抢键）
	const onPanelKeyDown = (event) => {
		if (adjustMode !== "position" || !anchorFrameKey || !presetEditable(anchorFrameKey)) {
			return;
		}
		const target = event.target;
		if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
			return;
		}
		let axis = "";
		let sign = 0;
		if (event.key === "ArrowLeft") {
			axis = "x";
			sign = -1;
		} else if (event.key === "ArrowRight") {
			axis = "x";
			sign = 1;
		} else if (event.key === "ArrowUp") {
			axis = "y";
			sign = 1;
		} else if (event.key === "ArrowDown") {
			axis = "y";
			sign = -1;
		}
		if (!axis) {
			return;
		}
		saveOffset(anchorFrameKey, axis, effectiveOffset(anchorFrameKey, axis) + sign * positionStep);
		if (typeof event.preventDefault === "function") {
			event.preventDefault();
		}
	};
	window.addEventListener("keydown", onPanelKeyDown);
	document.body.appendChild(panel);
	fxSetPanelOpen(true);
	// 位置：有记录就用上次的（先夹回可视区，不会跑出屏幕），没记录就按实测尺寸居中（游戏带 CSS zoom，百分比定位会偏）
	const openZoom = game.documentZoom || 1;
	const openRect = panel.getBoundingClientRect();
	const savedState = loadPanelState();
	if (savedState && savedState.x !== null && savedState.y !== null) {
		panel.style.left = `${savedState.x}px`;
		panel.style.top = `${savedState.y}px`;
		clampPanelIntoView();
	} else {
		panel.style.left = `${Math.max(0, (window.innerWidth - openRect.width) / 2 / openZoom)}px`;
		panel.style.top = `${Math.max(0, (window.innerHeight - openRect.height) / 2 / openZoom)}px`;
	}
	if (savedState && savedState.collapsed) {
		collapsed = true;
		applyCollapsed();
	}
	testPanelNode = panel;
}
