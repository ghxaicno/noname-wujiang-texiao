// 武将特效 · Spine 播放器（WebGL 画布×2：主画布 + 低层级画布 / 骨骼缓存 / 每帧渲染 / 层级 / 锚点 / 补间 / 资源回收）
import { lib, ui, game, _status } from "../../../noname.js";
import { FX_ANIM, FX_IMAGE, FX_MEDIA, FX_RUNTIME, fxLayerOf } from "./data.js";
import { fxWarn, fxInfo, isBrowser, effectiveScale, effectiveOffset, effectiveAspect, fxPixelRatioCap, isAudioOff, isMediaDisabled, setMediaFault, fxFxEnabled, fxSfxScale, resolvedZIndex, fxAnimationAllowed, layerOverride, layoutBox, effectiveFlip, fxOpacityScale, fxAnimPaused, fxPaused, fxAddPauseListener, fxSetPanelOpen as fxSetPanelOpenState, fxPerfOn, fxNativePerfOn, fxCanvasClipOn, fxAutoRatioMs, fxSharedAdd, fxSharedRemove, fxFrameIntervalMs, pushTriggerLog, fxFaultStopOn, fxFaultFrames, fxFaultLooseWarnOn } from "./settings.js";
import { progressBarBox, progressBarZ } from "./progress.js";
import { startBgm, resolveAudioSrc } from "./audio.js";

// 颜色通道一旦变成 NaN，GPU 会丢掉整片三角形（表现为完全看不到动画）
// 性能优化开关（默认关）：每帧 render() 开头读一次，关着就走原来的写法
let perfMode = false;
// 原生性能：测试台面板开着时不跳静帧（实时调参需要每帧重画）
let fxPanelOpenFlag = false;
export function fxSetPanelOpen(open) {
	fxPanelOpenFlag = !!open;
	fxSetPanelOpenState(open);
}
// 每帧耗时统计（滚动平均 / 峰值 / 帧数）：诊断里显示
export const fxFrameStats = { last: 0, avg: 0, max: 0, frames: 0, firstFrameMs: 0, verts: 0, layers: 0, anchor: "" };
// 本帧发出的顶点数（batcher.draw 里累加）
let frameVertCount = 0;
// 原生性能：颜色兜底扫描的帧计数（每 30 帧扫一次）
let colorFixFrame = 0;

function texFixColor(color) {
	if (!color) {
		return false;
	}
	if (fxNativePerfOn() && colorFixFrame % 30 !== 0) {
		return false;
	}
	let fixed = false;
	if (perfMode) {
		if (!Number.isFinite(color.r)) {
			color.r = 1;
			fixed = true;
		}
		if (!Number.isFinite(color.g)) {
			color.g = 1;
			fixed = true;
		}
		if (!Number.isFinite(color.b)) {
			color.b = 1;
			fixed = true;
		}
	}
	if (!perfMode) for (const key of ["r", "g", "b"]) {
		if (!Number.isFinite(color[key])) {
			color[key] = 1;
			fixed = true;
		}
	}
	if (!Number.isFinite(color.a)) {
		color.a = 1;
		fixed = true;
	}
	return fixed;
}

// Spine 运行时按需注入，只从本扩展目录读取（Promise 缓存，避免重复插 script）
let runtimePromise = null;

function loadRuntime() {
	if (!isBrowser) {
		return Promise.resolve(false);
	}
	if (window.spine) {
		return Promise.resolve(true);
	}
	if (runtimePromise) {
		return runtimePromise;
	}
	runtimePromise = new Promise((resolve) => {
		const script = document.createElement("script");
		script.src = `${lib.assetURL}${FX_RUNTIME}`;
		script.onload = () => {
			if (!window.spine) {
				fxWarn("Spine 运行时已加载，但没有导出 spine 对象");
			}
			resolve(!!window.spine);
		};
		script.onerror = () => {
			fxWarn("无法加载 Spine 运行时，请确认存在文件：", FX_RUNTIME);
			resolve(false);
		};
		document.head.appendChild(script);
	});
	return runtimePromise;
}

// 补间：fadeTo / moveTo / scaleTo / rotateTo
// spec 可以是一个段或段数组（按顺序执行）；每段 { to|x|y, time: 毫秒 默认 500, delay: 毫秒 默认 0 }
function fxTweenValue(spec, from, key, elapsed) {
	if (perfMode) {
		return fxTweenFast(spec, from, key, elapsed);
	}
	return fxTweenSlow(spec, from, (seg) => seg[key], elapsed);
}
// 性能优化开启时的补间求值：不建数组、不建闭包
function fxTweenFast(spec, from, key, elapsed) {
	if (!spec || typeof spec !== "object") {
		return from;
	}
	const isList = Array.isArray(spec);
	const total = isList ? spec.length : 1;
	let value = from;
	let cursor = 0;
	for (let index = 0; index < total; index++) {
		const seg = isList ? spec[index] : spec;
		if (!seg || typeof seg !== "object") {
			continue;
		}
		const delay = Math.max(Number(seg.delay) || 0, 0);
		const time = Number(seg.time) > 0 ? Number(seg.time) : 500;
		const target = seg[key];
		if (typeof target !== "number" || !Number.isFinite(target)) {
			continue;
		}
		const startAt = cursor + delay;
		if (elapsed <= startAt) {
			break;
		}
		const progress = Math.min((elapsed - startAt) / time, 1);
		value = value + (target - value) * progress;
		cursor = startAt + time;
		if (progress < 1) {
			break;
		}
	}
	return value;
}
function fxTweenSlow(spec, from, pick, elapsed) {
	const list = Array.isArray(spec) ? spec : spec && typeof spec === "object" ? [spec] : [];
	let value = from;
	let cursor = 0;
	for (const seg of list) {
		if (!seg || typeof seg !== "object") {
			continue;
		}
		const delay = Math.max(Number(seg.delay) || 0, 0);
		const time = Number(seg.time) > 0 ? Number(seg.time) : 500;
		const target = pick(seg);
		if (typeof target !== "number" || !Number.isFinite(target)) {
			continue;
		}
		const startAt = cursor + delay;
		if (elapsed <= startAt) {
			break;
		}
		const progress = Math.min((elapsed - startAt) / time, 1);
		value = value + (target - value) * progress;
		cursor = startAt + time;
		if (progress < 1) {
			break;
		}
	}
	return value;
}

// 原生性能：自适应分辨率（每帧 ms 偏高 → 自动降一档；连续平稳再慢慢升回来）
const AUTO_RATIO_CAPS = [1.5, 1.25, 1.0, 0.85];
let autoRatioCap = 0;
let autoPerfAt = 0;
let autoPerfFast = 0;
function autoPerfTune() {
	const now = Date.now();
	if (now - autoPerfAt < 1500) {
		return;
	}
	autoPerfAt = now;
	const avg = fxFrameStats.avg;
	if (avg > fxAutoRatioMs()) {
		autoPerfFast = 0;
		if (autoRatioCap === 0) {
			autoRatioCap = AUTO_RATIO_CAPS[0];
		} else {
			const index = AUTO_RATIO_CAPS.indexOf(autoRatioCap);
			if (index >= 0 && index < AUTO_RATIO_CAPS.length - 1) {
				autoRatioCap = AUTO_RATIO_CAPS[index + 1];
			}
		}
	} else if (avg < fxAutoRatioMs() * 0.4) {
		autoPerfFast++;
		if (autoPerfFast >= 4) {
			autoPerfFast = 0;
			if (autoRatioCap !== 0) {
				const index = AUTO_RATIO_CAPS.indexOf(autoRatioCap);
				autoRatioCap = index <= 0 ? 0 : AUTO_RATIO_CAPS[index - 1];
			}
		}
	} else {
		autoPerfFast = 0;
	}
}

// 录像回放有加速 / 减速（_status.videoDuration，越小越快）：动画播速跟着缩放，不然回放加速了特效还按原速播
function fxVideoSpeed() {
	return _status && _status.video && typeof _status.videoDuration === "number" && _status.videoDuration > 0 ? 1 / _status.videoDuration : 1;
}

export class SpinePlayer {
	constructor() {
		this.canvas = null;
		this.gl = null;
		this.webgl = null;
		this.assets = new Map();
		this.skeletons = new Map();
		this.loading = new Map();
		// base → 失败时间戳（超过 30s 允许重试）
		this.failed = new Map();
		// 非测试台播放的排队：上一条没播完时先攒着
		this.queue = [];
		// 每个骨骼目录用到的贴图 key（闲置释放时精确回收）与最近使用时间
		this.basePages = new Map();
		this.boundsWanted = false;
		this.sizeObserver = null;
		this.viewW = 0;
		this.viewH = 0;
		this.tickFn = null;
		// 精准画布：画布元素裁剪框（CSS 视口坐标）与上次应用的样式 key
		this.crop = null;
		this._cropStyleKey = "";
		this._barCache = null;
		this.lastUsed = new Map();
		this.nodes = [];
		this.requestId = undefined;
		this.frameTime = undefined;
	}

	get runtime() {
		return isBrowser ? window.spine : undefined;
	}

	assetBase(conf) {
		return `${FX_ANIM}${conf.dir}/${conf.dir}`;
	}

	createCanvas() {
		const canvas = document.createElement("canvas");
		canvas.style.position = "fixed";
		canvas.style.left = "0";
		canvas.style.top = "0";
		canvas.style.width = "100%";
		canvas.style.height = "100%";
		canvas.style.pointerEvents = "none";
		canvas.style.visibility = "hidden";
		// 挂到 body 并给极大的 z-index，才能真正浮在对话框等游戏界面之上
		canvas.style.zIndex = resolvedZIndex();
		// 画布挂进 #arena（第一个子节点）：层级调低时才能压在手牌下面；菜单里没 arena 就挂 body
		const host = this.canvasHost();
		host.insertBefore(canvas, host.firstChild);
		this.canvas = canvas;
		// 性能优化：用 ResizeObserver 缓存画布尺寸（省掉每帧的 clientWidth / clientHeight 读取）
		if (typeof ResizeObserver === "function") {
			this.sizeObserver = new ResizeObserver((entries) => {
				for (const entry of entries) {
					const box = entry.contentRect;
					this.viewW = box.width;
					this.viewH = box.height;
				}
			});
			this.sizeObserver.observe(canvas);
		}
		return canvas;
	}

	// 锚点元素：每次现取（DOM 随换局/重开变化，不永久缓存引用）
		// 原生性能：元素矩形 TTL 缓存（150ms）
	elementRectCached(el) {
		if (!el || !el.getBoundingClientRect) {
			return null;
		}
		const now = Date.now();
		const cache = this._rectCache || (this._rectCache = new Map());
		if (cache.size > 48) {
			cache.clear();
		}
		const hit = cache.get(el);
		if (hit && now - hit.at < 150) {
			return hit.rect;
		}
		const rect = el.getBoundingClientRect();
		cache.set(el, { at: now, rect });
		return rect;
	}
	// 原生性能：锚点元素 TTL 缓存（对局里 DOM 每帧都在变，现取元素 / 量布局会强制回流）
	anchorElement(kind, node) {
		if (!isBrowser) {
			return null;
		}
		if (fxNativePerfOn()) {
			const key = kind + "|" + ((node && node.key) || "") + "|" + (node && node.anchorPlayer ? node.anchorPlayer.playerid || "" : "");
			const now = Date.now();
			const cache = this._anchorElCache || (this._anchorElCache = new Map());
			const hit = cache.get(key);
			if (hit && now - hit.at < 150) {
				return hit.el;
			}
			const el = this.anchorElementRaw(kind, node);
			cache.set(key, { at: now, el });
			return el;
		}
		return this.anchorElementRaw(kind, node);
	}
	anchorElementRaw(kind, node) {
		if (!isBrowser) {
			return null;
		}
		if (kind === "player") {
			// 本次播放指定的那个角色（规则里的 anchorPlayer）的将面；没指定到人返回 null → 当作全屏
			const p = node && node.anchorPlayer;
			return p && p.node && p.node.avatar ? p.node.avatar : null;
		}
		if (kind === "self") {
			// 本地玩家的武将框
			return game && game.me && game.me.node && game.me.node.avatar ? game.me.node.avatar : null;
		}
		if (kind === "hand") {
			// 手牌区：优先手牌容器，没有就退本地玩家面板
			if (ui && ui.handcards1Container) {
				return ui.handcards1Container;
			}
			return ui && ui.me ? ui.me : null;
		}
		if (kind === "handAvatar") {
			// 手牌区上方 + 本地玩家武将牌右手边（两条边挨着的那个角）：合成一块「素材原图大小」的矩形，
			// 让画面左下角贴住 (武将牌右边缘, 手牌区上边缘) 的交点 → 默认就是 1:1 原像素
			const avatar = game && game.me && game.me.node && game.me.node.avatar;
			const hand = ui && ui.handcards1Container ? ui.handcards1Container : ui && ui.me;
			if (!avatar || !hand) {
				return null;
			}
			// 用布局盒（offset 链）而不是 getBoundingClientRect：后者会把受伤抖动的 translate / 铁索的 rotate 一起算进去
			const avatarRect = layoutBox(avatar);
			const handRect = layoutBox(hand);
			if (!avatarRect || !handRect || avatarRect.width < 4 || handRect.width < 4) {
				return null;
			}
			const size = node && node.skeleton && node.skeleton.bounds && node.skeleton.bounds.size;
			const w = size && size.x >= 4 ? size.x : 122;
			const h = size && size.y >= 4 ? size.y : 64;
			// 这里量的是布局盒（layout px），外面是当「视觉坐标」用的 → 得乘 documentZoom
			// （手机 / 高分屏 documentZoom ≠ 1，不乘会把手牌上方那块算到别处 → 字被压到手牌里）
			const z = game && typeof game.documentZoom === "number" && game.documentZoom > 0 ? game.documentZoom : 1;
			const left = avatarRect.right * z;
			const bottom = handRect.top * z;
			const rect = { left, top: bottom - h * z, right: left + w * z, bottom, width: w * z, height: h * z };
			return { getBoundingClientRect: () => rect };
		}
		if (kind === "progressBar") {
			// 进度条那块位置（跟 src/progress.js 的 anchorOf 同一套算法）：本地玩家将面旁 / 让位空档。
			// 进度条自己用布局坐标画，而这边 rect 要的是视觉坐标（getBoundingClientRect），乘上 documentZoom。
			// mediaKey：没有真实进度条时（测试台预览）用它找对应那条进度条的预览位置
			let box;
			if (perfMode) {
				const cacheKey = (node && node.key) || "";
				const cache = this._barCache || (this._barCache = {});
				if (cache[cacheKey] !== undefined) {
					box = cache[cacheKey];
				} else {
					box = progressBarBox(node && node.key);
					cache[cacheKey] = box;
				}
			} else {
				box = progressBarBox(node && node.key);
			}
			if (!box) {
				return null;
			}
			const z = game && typeof game.documentZoom === "number" && game.documentZoom > 0 ? game.documentZoom : 1;
			const rect = { left: box.x * z, top: box.y * z, right: (box.x + box.w) * z, bottom: (box.y + box.h) * z, width: box.w * z, height: box.h * z };
			return { getBoundingClientRect: () => rect };
		}
		// —— 以下为扩展锚点（registry）——
		if (kind === "arena") {
			return ui && ui.arena ? ui.arena : null;
		}
		if (kind === "me") {
			return ui && ui.me ? ui.me : null;
		}
		if (kind === "turn") {
			// 当前回合角色的武将框
			const current = _status && _status.currentPhase;
			return current && current.node && current.node.avatar ? current.node.avatar : null;
		}
		if (typeof kind === "string" && kind.startsWith("seat:")) {
			// seat:0 ~ seat:7 → 对应座位的武将框
			const seat = kind.slice(5);
			const list = game && game.players ? game.players : [];
			const player = list.find((p) => p && p.dataset && String(p.dataset.position) === seat);
			return player && player.node && player.node.avatar ? player.node.avatar : null;
		}
		if (typeof kind === "string" && /^[#.\[]/.test(kind)) {
			// 也支持直接写 CSS 选择器（如 "#arena" / ".player"）
			try {
				return document.querySelector(kind);
			} catch (error) {
				return null;
			}
		}
		return null;
	}

	// 画布宿主：对局中挂 #arena（和手牌同一个 #window 子树，DOM 顺序在手牌之前），否则 body
	canvasHost() {
		if (isBrowser && typeof ui !== "undefined" && ui && ui.arena && ui.window && !ui.window.classList.contains("hidden")) {
			return ui.arena;
		}
		return document.body;
	}

	// 换局 / 重开时把画布挪回正确宿主
	attachCanvasHost() {
		if (!this.canvas || !isBrowser) {
			return;
		}
		const host = this.canvasHost();
		if (host && this.canvas.parentNode !== host) {
			host.insertBefore(this.canvas, host.firstChild);
		}
	}

	ensureContext() {
		const spine = this.runtime;
		if (!spine || !spine.webgl) {
			return false;
		}
		if (this.gl && this.webgl) {
			return true;
		}
		if (!this.canvas) {
			this.createCanvas();
		}
		const options = { alpha: true, premultipliedAlpha: false };
		// 原生性能：关掉 MSAA（贴图 alpha 边缘为主，几何锯齿基本看不出）
		if (fxNativePerfOn()) {
			options.antialias = false;
		}
		let gl = null;
		try {
			gl = this.canvas.getContext("webgl2", options);
		} catch (e) {
			gl = null;
		}
		if (!gl) {
			try {
				gl = this.canvas.getContext("webgl", options) || this.canvas.getContext("experimental-webgl", options);
			} catch (e) {
				gl = null;
			}
		}
		if (!gl) {
			fxWarn("当前环境不支持 WebGL，跳过 Spine 特效");
			return false;
		}
		this.gl = gl;
		this.webgl = {
			shader: spine.webgl.Shader.newTwoColoredTextured(gl),
			batcher: new spine.webgl.PolygonBatcher(gl),
			skeletonRenderer: new spine.webgl.SkeletonRenderer(gl),
			assetManager: new spine.webgl.AssetManager(gl, lib.assetURL || ""),
		};
		// 官方集成渲染器：相机、shader 绑定、MVP 与混合都由它负责
		this.scene = new spine.webgl.SceneRenderer(this.canvas, gl, true);
		// 记录“实际发出的顶点范围”，用于把真实画面铺满窗口（遮罩/隐藏槽位已生效）
		const sceneRawDraw = this.scene.batcher.draw.bind(this.scene.batcher);
		this.scene.batcher.draw = (...args) => {
			const vertices = args[1];
			if (vertices) {
				frameVertCount += vertices.length / 12;
			}
			if ((!perfMode || this.boundsWanted) && vertices && vertices.length >= 12) {
				const draw = this.drawBounds || (this.drawBounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, sumX: 0, sumY: 0, count: 0 });
				for (let index = 0; index + 11 < vertices.length; index += 12) {
					const vx = vertices[index];
					const vy = vertices[index + 1];
					if (!Number.isFinite(vx) || !Number.isFinite(vy)) {
						continue;
					}
					if (vx < draw.minX) draw.minX = vx;
					if (vx > draw.maxX) draw.maxX = vx;
					if (vy < draw.minY) draw.minY = vy;
					if (vy > draw.maxY) draw.maxY = vy;
					draw.sumX += vx;
					draw.sumY += vy;
					draw.count++;
				}
			}
			return sceneRawDraw(...args);
		};
		return true;
	}

	load(conf, callback) {
		const base = this.assetBase(conf);
		if (this.assets.has(base)) {
			callback(true);
			return;
		}
		const failedAt = this.failed.get(base);
		if (failedAt && Date.now() - failedAt < 30000) {
			callback(false);
			return;
		}
		this.failed.delete(base);
		if (!conf) {
			callback(false);
			return;
		}
		const queue = this.loading.get(base);
		if (queue) {
			queue.push(callback);
			return;
		}
		this.loading.set(base, [callback]);
		this.doLoad(conf, base, (ok) => {
			const list = this.loading.get(base) || [];
			this.loading.delete(base);
			if (!ok) {
				this.failed.set(base, Date.now());
			}
			for (const fn of list) {
				fn(ok);
			}
		});
	}

	/**
	 * 预加载一个素材：只准备骨骼与贴图，不播放。
	 * 已加载 / 加载中 / 已失败都会直接回调，不重复下载。
	 */
	// 记录某个骨骼目录实际用到的贴图 key，供闲置释放时精确回收
	recordPage(base, path) {
		if (!base || !path) {
			return;
		}
		const list = this.basePages.get(base) || [];
		if (!list.includes(path)) {
			list.push(path);
		}
		this.basePages.set(base, list);
	}

	// 释放单个骨骼目录占用的资源（骨骼、图集、贴图）；不影响正在播放的层（调用方保证）
	releaseBase(base) {
		const manager = this.webgl && this.webgl.assetManager;
		const info = this.assets.get(base);
		if (!manager || !info) {
			return false;
		}
		const removeIfPresent = (path) => {
			if (path && manager.get(path)) {
				manager.remove(path);
			}
		};
		try {
			removeIfPresent(`${base}.atlas`);
			removeIfPresent(`${base}.json`);
			removeIfPresent(`${base}.skel`);
			for (const page of this.basePages.get(base) || []) {
				removeIfPresent(page);
			}
		} catch (error) {
			fxWarn("释放素材失败：", base, error);
		}
		this.assets.delete(base);
		this.skeletons.delete(base);
		this.basePages.delete(base);
		this.lastUsed.delete(base);
		return true;
	}

	// 只保留最近使用的 keepN 套，多出来的（按最久未用）先回收；正在播放的骨骼不动
	trimToKeep(keepN) {
		if (!(keepN > 0) || this.assets.size <= keepN) {
			return 0;
		}
		const active = new Set(this.nodes.map((node) => this.assetBase(node.conf)));
		const candidates = Array.from(this.assets.keys())
			.filter((base) => !active.has(base))
			.sort((a, b) => (this.lastUsed.get(a) || 0) - (this.lastUsed.get(b) || 0));
		let released = 0;
		while (this.assets.size > keepN && candidates.length) {
			const base = candidates.shift();
			if (this.releaseBase(base)) {
				released++;
			}
		}
		if (released) {
			fxInfo(`已按保留上限回收 ${released} 套素材`);
		}
		return released;
	}

	// 回收闲置超过 idleMs 的素材；正在播放的骨骼不动
	releaseIdle(idleMs) {
		if (!(idleMs > 0) || !this.assets.size) {
			return 0;
		}
		const active = new Set(this.nodes.map((node) => this.assetBase(node.conf)));
		const now = Date.now();
		let released = 0;
		for (const base of Array.from(this.assets.keys())) {
			if (active.has(base)) {
				continue;
			}
			if (now - (this.lastUsed.get(base) || 0) < idleMs) {
				continue;
			}
			if (this.releaseBase(base)) {
				released++;
			}
		}
		if (released) {
			fxInfo(`已回收 ${released} 套闲置素材贴图`);
		}
		return released;
	}

	// 预加载后顺手把骨骼解好、取景框量好，首次播放不用当场采样（消除开场卡顿）
	warmupKey(conf) {
		try {
			const skeleton = this.prepare(conf);
			if (fxPerfOn()) {
				this.warmAudio(conf);
			}
			if (skeleton) {
				this.measureFraming(conf, skeleton);
				// 原生性能：镜像那份取景框也趁预加载量好（起播时不用当场采样）
				if (fxPerfOn()) {
					skeleton.flipX = !skeleton.flipX;
					this.measureFraming(conf, skeleton);
					skeleton.flipX = !skeleton.flipX;
				}
			}
		} catch (error) {
			fxWarn("预热取景框失败：", error);
		}
	}

	// 提前把运行时 + WebGL 上下文准备好（不等到特效触发时才开始）
	warmUp() {
		if (!isBrowser || this.warmed) {
			return;
		}
		this.warmed = true;
		loadRuntime()
			.then((ready) => {
				if (ready) {
					this.ensureContext();
				}
			})
			.catch(() => {});
	}

	preload(mediaKey, callback) {
		const conf = FX_MEDIA[mediaKey];
		const done = typeof callback === "function" ? callback : () => {};
		if (!conf) {
			done(false);
			return;
		}
		const base = this.assetBase(conf);
		if (this.assets.has(base) || this.failed.has(base) || this.loading.has(base)) {
			done(this.assets.has(base));
			return;
		}
		loadRuntime()
			.then((ready) => {
				if (!ready || !this.ensureContext()) {
					done(false);
					return;
				}
				this.load(conf, (ok) => {
			if (ok) {
				this.warmupKey(conf);
			}
			done(ok);
		});
			})
			.catch(() => done(false));
	}

	doLoad(conf, base, done) {
		const spine = this.runtime;
		const manager = this.webgl.assetManager;
		const skelType = conf.skelType === "skel" ? "skel" : "json";
		let remaining = 2;
		const problems = [];
		const step = (ok, path, message) => {
			if (!ok) {
				problems.push(`${path}${message ? "(" + message + ")" : ""}`);
			}
			remaining--;
			if (remaining > 0) {
				return;
			}
			if (problems.length) {
				fxWarn("Spine 素材加载失败：", problems);
				done(false);
				return;
			}
			this.assets.set(base, { name: conf.dir, skelType });
			this.lastUsed.set(base, Date.now());
			done(true);
		};
		const fail = (path, message) => step(false, path, message || "读取失败");
		// 贴图优先取骨骼目录下的同名文件，其次取扩展 image/ 目录
		const loadPage = (page) => {
			remaining++;
			const primary = `${FX_ANIM}${conf.dir}/${page}`;
			const fallback = `${FX_IMAGE}${page}`;
			manager.loadTexture(primary, () => {
				this.recordPage(base, primary);
				step(true);
			}, () => {
				manager.loadTexture(fallback, () => {
					this.recordPage(base, fallback);
					step(true);
				}, (path, message) => fail(path, message || "贴图缺失"));
			});
		};
		manager.loadText(
			`${base}.atlas`,
			(path, text) => {
				try {
					const reader = new spine.TextureAtlasReader(text);
					let page = null;
					while (true) {
						let line = reader.readLine();
						if (line === null) {
							break;
						}
						line = line.trim();
						if (!line.length) {
							page = null;
							continue;
						}
						if (!page) {
							page = line;
							loadPage(page);
						}
					}
				} catch (error) {
					problems.push(`${path}(图集解析失败)`);
				}
				step(true);
			},
			fail
		);
		if (skelType === "skel") {
			manager.loadBinary(`${base}.skel`, () => step(true), fail);
		} else {
			manager.loadText(`${base}.json`, () => step(true), fail);
		}
	}

	prepare(conf) {
		const spine = this.runtime;
		const base = this.assetBase(conf);
		const cached = this.skeletons.get(base);
		if (cached) {
			this.lastUsed.set(base, Date.now());
			return cached;
		}
		const info = this.assets.get(base);
		if (!info) {
			return null;
		}
		const manager = this.webgl.assetManager;
		const atlasText = manager.get(`${base}.atlas`);
		const raw = manager.get(`${base}.${info.skelType}`);
		if (!atlasText || !raw) {
			console.warn("[武将特效] Spine 素材未就绪：", base);
			return null;
		}
		try {
			const atlas = new spine.TextureAtlas(atlasText, (page) => {
				return manager.get(`${FX_ANIM}${conf.dir}/${page}`) || manager.get(`${FX_IMAGE}${page}`);
			});
			const attachmentLoader = new spine.AtlasAttachmentLoader(atlas);
			const reader = info.skelType === "skel" ? new spine.SkeletonBinary(attachmentLoader) : new spine.SkeletonJson(attachmentLoader);
			const skeletonData = reader.readSkeletonData(raw);
			const skeleton = new spine.Skeleton(skeletonData);
			skeleton.setSkinByName("default");
			skeleton.setToSetupPose();
			skeleton.updateWorldTransform();
			skeleton.state = new spine.AnimationState(new spine.AnimationStateData(skeletonData));
			skeleton.bounds = { offset: new spine.Vector2(), size: new spine.Vector2() };
			skeleton.getBounds(skeleton.bounds.offset, skeleton.bounds.size, []);
			skeleton.defaultAction = skeletonData.animations.length ? skeletonData.animations[0].name : null;
			skeleton.fxDone = true;
			skeleton.state.addListener({
				complete() {
					// 循环层永不自毁；非循环层也只标记，由 effectEndAt 统一收场
					if (!skeleton.fxLoop) {
						skeleton.fxDone = true;
					}
				},
			});
			skeleton.fxAtlas = atlas;
			this.skeletons.set(base, skeleton);
			return skeleton;
		} catch (error) {
			fxWarn("Spine 骨骼解析失败：", base, error);
			return null;
		}
	}

	/**
	 * 播放一个素材。
	 * @param {string} mediaKey FX_MEDIA 的键
	 * @param {boolean} [force] 忽略流畅模式与去重（测试台用）
	 * @param {boolean} [keepPrevious] 不清场（叠加层用）
	 */
	play(mediaKey, force, keepPrevious, anchorPlayer) {
		// 总开关（对局内可在测试台一键关掉；测试台预览 force 不受影响）
		if (!force && !fxFxEnabled()) {
			return;
		}
		// 只尊重流畅模式：不挂 lib.config.animation（本版引擎该值默认 false，挂上去就永远不播）
		if (!force && !fxAnimationAllowed()) {
			return;
		}
		const conf = FX_MEDIA[mediaKey];
		if (!conf) {
			fxWarn("未配置的素材：", mediaKey);
			return;
		}
		// 被禁用的动画直接跳过（测试台 force 例外）
		if (!force && isMediaDisabled(mediaKey)) {
			return;
		}
		// 同一素材短时间内的重复请求去重（同一技能事件可能被派发两次）；测试台不拦
		// allowRepeat：该素材每次都真的播（如势赵云框放大）
		const allowRepeat = !!conf.allowRepeat;
		const now = Date.now();
		if (!force && !allowRepeat && this.lastPlayKey === mediaKey && now - (this.lastPlayTime || 0) < 600) {
			return;
		}
		this.lastPlayKey = mediaKey;
		this.lastPlayTime = now;
		// 已有特效在播：排队等它播完（同一素材不重复排队），避免互相顶掉
		// 只算「非循环层」：手牌区龙鳞 / 框粒子 这类常驻循环层不挡其他特效
		if (!force && !keepPrevious && this.nodes.some((node) => node.conf && !node.conf.loop)) {
			if (!this.queue.includes(mediaKey)) {
				this.queue.push(mediaKey);
				// 排队时把锚点角色也存下来（"player" 锚点的素材排完队不能丢锚点）
				this.queueAnchors = this.queueAnchors || new Map();
				this.queueAnchors.set(mediaKey, anchorPlayer || null);
				this.scheduleQueueWatchdog();
			}
			return;
		}
		// 测试台：先清掉正在播的，避免多个特效叠在一起
		if (force && !keepPrevious) {
			this.stop();
		}
		// 音效：用自建 Audio 实例，停止时能一起停掉（可在设置/测试台里关闭）
		if (conf.audio && !isAudioOff(mediaKey, "sfx")) {
			this.playSfx(conf.audio, mediaKey);
		}
		// 背景音接管（循环），直到被下一段替换或阵亡/对局结束
		// 测试台（force）不接管；设置/测试台里也可单独关掉
		if (conf.bgm && !force && !isAudioOff(mediaKey, "bgm")) {
			startBgm(conf.bgm, conf.bgmLoop);
		}
		loadRuntime()
			.then((ready) => {
				if (!ready || !this.ensureContext()) {
					return;
				}
				this.load(conf, (ok) => {
					if (ok) {
						this.start(conf, mediaKey, anchorPlayer);
					} // 加载失败不在这里禁掉：交给缺失重试机制（失败 3 次才自动关）
				});
			})
			.catch((error) => fxWarn("播放异常：", error));
	}

	// 播放前对整段动画采样，算出全程统一的取景框（避免逐帧变化导致忽大忽小）
	measureFraming(conf, skeleton) {
		const scene = this.scene;
		if (!scene) {
			return null;
		}
		// framingAction：用另一条动画的取景框（如定格单帧沿用 play1 的框 → 不会忽大忽小）
		const action = conf.framingAction || conf.action || skeleton.defaultAction;
		// 同一骨骼可能有多条动画（如忠傲的 play1/play2），取景框要按动画分别缓存
		// 镜像（skeleton.flipX）会把 x 取反 → 取景框也不一样，一起进缓存键
		skeleton.fxFramingMap = skeleton.fxFramingMap || {};
		if (skeleton.fxFramingMap[action + (skeleton.flipX ? "|fx" : "")]) {
			return skeleton.fxFramingMap[action + (skeleton.flipX ? "|fx" : "")];
		}
		const animation = action && skeleton.data.findAnimation(action);
		if (!animation) {
			return null;
		}
		const duration = animation.duration || 0;
		if (duration <= 0) {
			return null;
		}
		const previousVisibility = this.canvas ? this.canvas.style.visibility : null;
		if (this.canvas) {
			this.canvas.style.visibility = "hidden";
		}
		scene.skeletonRenderer.premultipliedAlpha = !!conf.premultipliedAlpha;
		scene.skeletonRenderer.disableMask = conf.disableMask !== false;
		scene.skeletonRenderer.hideSlots = conf.hideSlots || undefined;
		this.drawBounds = null;
		const keepWanted = this.boundsWanted;
		this.boundsWanted = true;
		// 采样帧数必须固定 12：采样少了可能漏掉动画中途的峰值（宽得多的那一帧）→ 取景框量小 → 放大后盖满屏
		const samples = 12;
		for (let index = 0; index <= samples; index++) {
			skeleton.state.setAnimation(0, action, false);
			skeleton.state.update((duration * index) / samples);
			skeleton.state.apply(skeleton);
			skeleton.updateWorldTransform();
			skeleton.opacity = 1;
			scene.begin();
			scene.drawSkeleton(skeleton, !!conf.premultipliedAlpha);
			scene.end();
		}
		const measured = this.drawBounds;
		this.boundsWanted = keepWanted;
		this.drawBounds = null;
		if (this.canvas) {
			this.canvas.style.visibility = previousVisibility || "hidden";
		}
		if (measured && measured.maxX - measured.minX > 1 && measured.maxY - measured.minY > 1) {
			skeleton.fxFramingMap[action + (skeleton.flipX ? "|fx" : "")] = measured;
			skeleton.fxFraming = measured;
			return measured;
		}
		return null;
	}

	// 素材就绪后真正入列：采样取景框 → 设置动画 → 注册节点并启动帧循环
	// 测试台改完层级立刻生效：把当前正在播的那条 z-index 重新应用一次
	refreshCanvasLayer() {
		if (!this.canvas || !isBrowser) {
			return;
		}
		// 画布是所有素材共用的：只要还有在播的层设了「层级覆盖」，画布就取这些覆盖值里最小的那个
		// （比如手牌区龙鳞设了 0，它循环期间别的特效起来也不能把画布又抬回默认大值）
		const overrides = [];
		let hasNormal = false;
		for (const node of this.nodes || []) {
			if (node && node.key) {
				// 锚在进度条上的（碎裂 / 寂灭光柱）不走 layerOverride（那个键现在会别名到进度条的覆盖值，
				// 直接当画布层级会把画布拉低到手牌下面）；它们的层级由下面的 barZ + 1 统一给
				const anchorConf = FX_MEDIA[node.key];
				if (anchorConf && anchorConf.anchor === "progressBar") {
					continue;
				}
				hasNormal = true;
				const value = layerOverride(node.key);
				if (value !== null) {
					overrides.push(value);
					continue;
				}
				// 素材自带的默认层级（FX_MEDIA.layer，如 -1 压在将面下；测试台「层级」覆盖优先）
				const conf = FX_MEDIA[node.key];
				if (conf && typeof conf.layer === "number" && Number.isFinite(conf.layer)) {
					overrides.push(conf.layer);
				}
			}
		}
		// 锚在进度条上的（碎裂 / 寂灭光柱）：层级 = 进度条那块覆盖层 + 1（就压在条上面）
		let barZValue = null;
		for (const node of this.nodes || []) {
			const conf = node && node.key ? FX_MEDIA[node.key] : null;
			if (conf && conf.anchor === "progressBar") {
				const barZ = progressBarZ(node.key);
				if (typeof barZ === "number" && Number.isFinite(barZ)) {
					barZValue = barZValue === null ? barZ + 1 : Math.max(barZValue, barZ + 1);
				}
			}
		}
		// 画布层级：有普通覆盖 → 取最小覆盖、再和进度条层级取 max；只有进度条锚点节点时直接用它
		// （不落回全局默认值 —— 否则进度条层级设 0 / -1 时会被抬回默认 8）
		let zValue;
		if (barZValue !== null) {
			if (overrides.length) {
				zValue = Math.max(Math.min(...overrides), barZValue);
			} else if (hasNormal) {
				// 同画布还有普通素材（如寂灭本体）→ 画布照旧按全局默认层级（盖住卡面/手牌），再确保不低过条
				zValue = Math.max(Number(resolvedZIndex()) || 0, barZValue);
			} else {
				// 只有进度条锚点节点（单独播的碎裂 / 寂灭光柱）：直接用条 + 1，不落回默认 8
				zValue = barZValue;
			}
		} else {
			zValue = overrides.length ? Math.min(...overrides) : Number(resolvedZIndex()) || 0;
		}
		this.canvas.style.zIndex = String(zValue);
	}

	start(conf, mediaKey, anchorPlayer) {
		this._firstFrameAt = typeof performance !== "undefined" && performance.now ? performance.now() : 0;
		const spine = this.runtime;
		const skeleton = this.prepare(conf);
		if (!skeleton) {
			return;
		}
		const action = conf.action || skeleton.defaultAction;
		if (!action) {
			console.warn("[武将特效] 骨骼中没有可用动作：", conf.dir);
			return;
		}
		// 镜像：这套运行时（3.6 风格）看的是 skeleton.flipX / flipY **布尔值**，
		// 之前写 skeleton.scaleX = -1 根本没任何代码读它（所以怎么拨都没反应）
		// 测试台「镜像」开关 + 进度条那块有没有被让位镜像（锚在 progressBar 上的：条翻它也翻）
		let flipOn = !!(mediaKey ? effectiveFlip(mediaKey) : conf.flipX);
		if (conf.anchor === "progressBar") {
			const barBox = progressBarBox(mediaKey);
			if (barBox && barBox.mirror) {
				flipOn = !flipOn;
			}
		}
		skeleton.flipX = flipOn;
		skeleton.flipY = !!conf.flipY;
		this.measureFraming(conf, skeleton);
		skeleton.fxDone = false;
		// then：后面还要续一段，所以不算「播完就自毁」
		skeleton.fxLoop = !!conf.loop || !!conf.then || !!conf.pingpong;
		this.drawBounds = null;
		// 开播前把姿势 / 附件重置回 setup：state.apply 只改当前动画管到的属性，
		// 上一条动画（比如同骨架的 play2）留下的槽位附件会残留 → 下段动画叠着上段的图（像「变大」一帧）
		skeleton.setToSetupPose();
		skeleton.state.setAnimation(0, action, !!conf.loop);
		// then：接一段后续动画。spine 的 delay 是「从本段起点算」的秒数；
		// 排队期间 next != null，本段播完会停住末帧，不会被打回 setup pose（黑条不会中途消失）
		if (conf.then && conf.then.action && skeleton.data.findAnimation(conf.then.action)) {
			skeleton.state.addAnimation(0, conf.then.action, !!conf.then.loop, Math.max(Number(conf.then.delay) || 0, 0));
		}
		// 取这一段的时长（毫秒）：非循环用它算自动收场；循环 + loopCount 用它算「循环几次后收场」
		const animData = skeleton.data.findAnimation(action);
		let animSeconds = animData && animData.duration > 0 ? animData.duration : 0;
		// then：接在后面的那段也要算进总时长，不然 effectEndAt 到点会把续段提前掐掉。
		// 起点有两种语义（引擎 addAnimationWith）：delay > 0 = 从本段起点算的绝对秒数；
		// delay <= 0（缺省）= 接在本段播完之后（引擎会把本段时长加进 delay）
		if (conf.then && conf.then.action) {
			const thenData = skeleton.data.findAnimation(conf.then.action);
			if (thenData && thenData.duration > 0) {
				const thenDelay = Number(conf.then.delay) || 0;
				const thenEnd = thenDelay > 0 ? thenDelay + thenData.duration : animSeconds + thenData.duration;
				animSeconds = Math.max(animSeconds, thenEnd);
			}
		}
		// 非循环动画播完后自动收场（循环层随主体一起结束）
		if (!conf.loop) {
			if (animSeconds > 0) {
				this.effectEndAt = Math.max(this.effectEndAt || 0, Date.now() + animSeconds * 1000);
			}
		}
		this.nodes = this.nodes.filter((node) => node.skeleton !== skeleton && !node.skeleton.fxDone);
		this.nodes.push({ skeleton, conf, key: mediaKey, order: fxLayerOf(mediaKey), elapsed: 0, loopDuration: animSeconds * 1000, anchorPlayer: anchorPlayer || null, mvp: new spine.webgl.Matrix4() });
		if (this.canvas) {
			this.attachCanvasHost();
			// 每次播放都对齐一次层级，改完设置不用重启（按当前还在播的层重新算）
			this.refreshCanvasLayer();
			this.canvas.style.visibility = "visible";
		}
		if (this.requestId === undefined) {
			this.frameTime = undefined;
			if (fxPerfOn()) {
				this.requestId = -1;
				fxSharedAdd(this.tickFn || (this.tickFn = (time) => this.render(time)));
			} else {
				this.requestId = requestAnimationFrame((time) => this.render(time));
			}
		}
	}

	// 播放一条音效（自建 Audio，便于随动画一起暂停）
	// 原生性能：音效 Audio 复用池（避免每次触发都新建 / 重新解码）
	audioFromPool(src) {
		this.sfxPool = this.sfxPool || new Map();
		let audio = this.sfxPool.get(src);
		if (!audio) {
			audio = new Audio(src);
			audio.preload = "auto";
			this.sfxPool.set(src, audio);
		}
		try {
			audio.currentTime = 0;
		} catch (error) {}
		return audio;
	}
	// 原生性能：预热音效（预加载时提前把 Audio 建好，首次播放不卡）
	warmAudio(conf) {
		if (!conf || !conf.audio) {
			return;
		}
		const list = Array.isArray(conf.audio) ? conf.audio : [conf.audio];
		for (const item of list) {
			const src = resolveAudioSrc(item);
			if (src && !(this.sfxPool && this.sfxPool.has(src))) {
				this.audioFromPool(src);
			}
		}
	}
	playSfx(audioConf, mediaKey) {
		try {
			const list = Array.isArray(audioConf) ? audioConf.filter(Boolean) : [audioConf];
			if (!list.length) {
				return;
			}
			const pick = list.length > 1 ? list[Math.floor(Math.random() * list.length)] : list[0];
			const src = resolveAudioSrc(pick);
			if (!src) {
				return;
			}
			const audio = fxPerfOn() ? this.audioFromPool(src) : new Audio(src);
			const volume = Number(lib.config.volumn_audio);
			audio.volume = Math.max(0, Math.min(1, ((Number.isFinite(volume) ? volume : 8) / 8) * fxSfxScale()));
			this.sfxAudios = this.sfxAudios || [];
			this.sfxAudios.push(audio);
			const drop = () => {
				this.sfxAudios = (this.sfxAudios || []).filter((item) => item !== audio);
			};
			audio.onended = drop;
			const playing = audio.play();
			if (playing && typeof playing.catch === "function") {
				playing.catch(drop);
			}
		} catch (error) {
			fxWarn("播放音效失败：", mediaKey, error);
		}
	}

	// 延时启动一个叠加层（stop 时会被一并取消）
	scheduleLayer(layerKey, delayMs, force, anchorPlayer) {
		if (!(delayMs > 0)) {
			this.play(layerKey, force, true, anchorPlayer);
			return;
		}
		this.timers = this.timers || [];
		const id = setTimeout(() => {
			this.timers = (this.timers || []).filter((item) => item !== id);
			this.play(layerKey, force, true, anchorPlayer);
		}, delayMs);
		this.timers.push(id);
	}

	stopSfx() {
		for (const audio of this.sfxAudios || []) {
			try {
				audio.pause();
				audio.currentTime = 0;
			} catch (error) {}
		}
		this.sfxAudios = [];
	}

	// keepQueue = true：内部「这一段播完了」的收尾——只收自己的层 / rAF / 音效，
	// **保留队列与看门狗**，让排着队的下一条能接上（否则托管、连发等情况下排队的那条会被默默丢掉）。
	// 不带参数 / false = 彻底停（用户点停止、关测试台、测试台强制播放、卸载）：队列 / 看门狗 / 接续定时器一起清。
	stop(keepQueue) {
		if (this.requestId !== undefined && this.requestId !== -1) {
			cancelAnimationFrame(this.requestId);
		}
		if (this.tickFn) {
			fxSharedRemove(this.tickFn);
		}
		this.requestId = undefined;
		this.frameTime = undefined;
		this.effectEndAt = 0;
		this.pausedAt = 0;
		for (const id of this.timers || []) {
			clearTimeout(id);
		}
		if (this.drainTimer) {
			clearTimeout(this.drainTimer);
			this.drainTimer = null;
		}
		if (!keepQueue) {
			// 停止 = 彻底停：队列 / 看门狗一起清，否则 500ms 后看门狗会把排队的下一条又播起来
			if (this.queueWatchdog) {
				clearTimeout(this.queueWatchdog);
				this.queueWatchdog = null;
			}
			this.queue = [];
			if (this.queueAnchors) {
				this.queueAnchors.clear();
			}
		}
		this.timers = [];
		this.stopSfx();
		this.nodes = [];
		this.crop = null;
		if (this.canvas) {
			this.canvas.style.visibility = "hidden";
		}
	}

	// 每帧：推进动画 → 按层级排序绘制（order 0 主体先画，order 1 叠加层后画）
	// 播完一条后取出队列里的下一条（隔 80ms 再播，给上一段的 stop 留时间）
	// 队列看门狗：防止“手动停止/测试台播放”把队列卡死（stop 不会走 render 尾部）
	scheduleQueueWatchdog() {
		if (this.queueWatchdog) {
			return;
		}
		this.queueWatchdog = setTimeout(() => {
			this.queueWatchdog = null;
			if (!this.queue.length) {
				return;
			}
			if (!this.nodes.length) {
				this.drainQueue();
			} else {
				this.scheduleQueueWatchdog();
			}
		}, 500);
	}

	drainQueue() {
		if (!this.queue.length || this.nodes.length) {
			return;
		}
		if (this.drainTimer) {
			return; // 已经排了下一次接续
		}
		// 队列里的项到真开播时才出队（之前是倒数 80ms 内先 shift，一被 stop 就丢）
		this.drainTimer = setTimeout(() => {
			this.drainTimer = null;
			if (this.nodes.length || !this.queue.length) {
				return;
			}
			const next = this.queue.shift();
			const nextAnchor = this.queueAnchors ? this.queueAnchors.get(next) || null : null;
			if (this.queueAnchors) {
				this.queueAnchors.delete(next);
			}
			// 队列里取出的是一次新的播放，要清掉 600ms 去重标记
			this.lastPlayKey = "";
			this.lastPlayTime = 0;
			this.play(next, false, false, nextAnchor);
		}, 80);
	}

	// 性能优化：原地压掉已经播完的层（不新建数组）
	pruneNodesFast() {
		const nodes = this.nodes;
		let keep = 0;
		for (let i = 0; i < nodes.length; i++) {
			const node = nodes[i];
			if (node.skeleton && !node.skeleton.fxDone) {
				nodes[keep++] = node;
			}
		}
		nodes.length = keep;
	}
	// 性能优化：按层缓存 findAnimation 的结果（skeleton.data 不会变）
	findAnimCached(node, prop, name) {
		const cache = node[prop];
		if (cache && cache.name === name) {
			return cache.anim;
		}
		const anim = name ? node.skeleton.data.findAnimation(name) : null;
		node[prop] = { name, anim };
		return anim;
	}
	// 性能优化：用数组逐项比较代替 map().join(",")（没变就返回旧签名，引用相等）
	layerSigFast() {
		const nodes = this.nodes;
		const prev = this._layerKeys;
		if (prev && prev.length === nodes.length) {
			let same = true;
			for (let i = 0; i < prev.length; i++) {
				if (prev[i] !== (nodes[i].key || "")) {
					same = false;
					break;
				}
			}
			if (same) {
				return this._layerSig;
			}
		}
		this._layerKeys = nodes.map((node) => node.key || "");
		this._layerSig = this._layerKeys.join("|");
		return this._layerSig;
	}
	// 原生性能：所有层都静止（定格 / 静态骨架 / 非循环播完）且没有补间 → 这一帧可以只走计时、不重绘
	allNodesStill() {
		for (const node of this.nodes) {
			if (!node.drawn || !node.fxFrame) {
				return false;
			}
			if (node.conf.pingpong || node.conf.loop) {
				return false;
			}
			if (node.conf.fadeTo || node.conf.moveTo || node.conf.scaleTo || node.conf.rotateTo) {
				return false;
			}
			const holdMs = typeof node.conf.holdAt === "number" && node.conf.holdAt > 0 ? node.conf.holdAt * 1000 : 0;
			if (holdMs > 0 && node.elapsed >= holdMs) {
				continue;
			}
			const skeleton = node.skeleton;
			const cur = skeleton && skeleton.state ? skeleton.state.getCurrent(0) : null;
			const anim = cur && cur.animation;
			const dur = anim && anim.duration ? anim.duration : 0;
			const playSpeed = (typeof node.conf.speed === "number" && node.conf.speed > 0 ? node.conf.speed : 1) * fxVideoSpeed();
			if (dur > 0 && node.elapsed < (dur * 1000) / playSpeed) {
				return false;
			}
		}
		return true;
	}
	// 排下一帧（性能优化开着走共享 rAF，关着走自己的 rAF）；已排过的先撤掉，避免排两次
	scheduleNextFrame() {
		if (fxPerfOn()) {
			if (this.requestId === undefined) {
				this.requestId = -1;
			}
			fxSharedAdd(this.tickFn || (this.tickFn = (time) => this.render(time)));
			return;
		}
		if (this.requestId !== undefined) {
			cancelAnimationFrame(this.requestId);
		}
		this.requestId = requestAnimationFrame((timestamp) => this.render(timestamp));
	}

	// 渲染异常：连续 N 帧（设置项，默认 3）抛错就熔断 —— 停掉这次播放 + 持久禁用该素材（texfx_faultDisabled，
	// 不受预设锁定影响，测试台里点该条的「已关闭」就能开回来）；「渲染异常间歇警告」开着时，没到阈值也会
	// 给同一个素材每分钟最多留一条警告（免得间歇出错完全静默）
	onFrameError(error) {
		const node = this.nodes && this.nodes.length ? this.nodes[this.nodes.length - 1] : null;
		const key = (node && node.key) || "";
		if (this._errKey !== key) {
			this._errKey = key;
			this._errCount = 0;
			this._errFirst = error;
		}
		this._errCount = (this._errCount || 0) + 1;
		const threshold = fxFaultFrames();
		const first = this._errFirst || error;
		const detail = (first && first.message) || first;
		if (this._errCount >= threshold) {
			this._errCount = 0;
			this._errKey = null;
			this._errFirst = null;
			if (!key) {
				this.stop();
				this.warnFrameError(key, "渲染连续出错（没有正在播放的素材）", detail);
				return;
			}
			if (!fxFaultStopOn()) {
				// 关了自动停用：只记警告（同样每分钟最多一条），播放继续
				this.warnFrameError(key, `渲染连续出错（未停用：设置里关了「渲染异常自动停用」）`, detail);
				this.scheduleNextFrame();
				return;
			}
			this.stop();
			setMediaFault(key, true);
			fxWarn(`渲染连续出错，已停用该特效：${key}`, detail);
			pushTriggerLog(`渲染连续出错，已停用 ${key}`);
			return;
		}
		if (fxFaultLooseWarnOn()) {
			this.warnFrameError(key, `渲染出错（连续 ${this._errCount}/${threshold} 帧）`, detail);
		}
		this.scheduleNextFrame();
	}

	// 低频警告：同一个素材每分钟最多一条（免得每帧刷控制台与警告环）
	warnFrameError(key, label, detail) {
		const now = Date.now();
		this._warnAt = this._warnAt || new Map();
		const last = this._warnAt.get(key) || 0;
		if (last && now - last < 60000) {
			return;
		}
		this._warnAt.set(key, now);
		fxWarn(key ? `${label}：${key}` : label, detail);
		if (key) {
			pushTriggerLog(`${label} ${key}`);
		}
	}

	// 页面隐藏 / 失焦：把帧循环停下来（回焦时 resumeLoop 续上），这段时间不计入动画时长
	pauseLoop() {
		if (this.requestId !== undefined) {
			if (this.requestId !== -1) {
				cancelAnimationFrame(this.requestId);
			}
			if (this.tickFn) {
				fxSharedRemove(this.tickFn);
			}
			this.requestId = undefined;
		}
		this.frameTime = undefined;
		// 只在真有一层在播时记暂停起点：没节点时记了没人消费，下次暂停的顺延量会从旧时间戳算起
		if (!this.nodes.length) {
			this.pausedAt = 0;
			return;
		}
		if (!this.pausedAt) {
			this.pausedAt = Date.now();
		}
	}
	resumeLoop() {
		if (!this.nodes.length) {
			// 没有在播的层：把可能残留的暂停起点清掉（不然下次 pauseLoop 不会更新它）
			this.pausedAt = 0;
			return;
		}
		if (this.pausedAt) {
			const gapMs = Date.now() - this.pausedAt;
			if (this.effectEndAt) {
				this.effectEndAt += gapMs;
			}
			this.pausedAt = 0;
		}
		if (this.requestId === undefined) {
			this.scheduleNextFrame();
		}
	}

	render(time) {
		// 页面隐藏 / 失焦：帧循环停下来，不空转（回焦自动续上）
		if (fxAnimPaused()) {
			this.pauseLoop();
			return;
		}
		// 录像回放按了暂停（_status.paused2 / paused）：特效跟着冻住 —— 不推进动画、不重绘；
		// 帧时间对齐到当前，effectEndAt 顺延同样时长（不然暂停会把在播动画「到点收场」掉）
		if (_status && _status.video && (_status.paused || _status.paused2)) {
			if (typeof time === "number") {
				if (this.frameTime !== undefined && time > this.frameTime && this.effectEndAt) {
					this.effectEndAt += time - this.frameTime;
				}
				this.frameTime = time;
			}
			this.scheduleNextFrame();
			return;
		}
		// 特效帧率上限（设置项，默认不限）：没到间隔就跳过这一帧，只限骨骼画布
		const gap = fxFrameIntervalMs();
		if (gap > 0 && this._drawAt && typeof time === "number" && time - this._drawAt < gap - 1) {
			this.scheduleNextFrame();
			return;
		}
		if (typeof time === "number") {
			this._drawAt = time;
		}
		try {
			this.frame(time);
			this._errCount = 0;
			this._errKey = null;
			this._errFirst = null;
		} catch (error) {
			this.onFrameError(error);
		}
	}

	frame(time) {
		perfMode = fxPerfOn();
		frameVertCount = 0;
		colorFixFrame++;
		const startedAt = typeof performance !== "undefined" && performance.now ? performance.now() : 0;
		const frameOpacityScale = fxOpacityScale();
		if (perfMode) {
			this._barCache = null;
		}
		const spine = this.runtime;
		const gl = this.gl;
		if (!spine || !gl || !this.canvas) {
			this.stop();
			return;
		}
		// 渲染分辨率：可选上限（4K 屏按 dpr=2 渲染填充率很高，限制一下帧率明显提升）
		const deviceRatio = Math.max(window.devicePixelRatio || 1, 1);
		const ratioCap = fxPixelRatioCap();
		const cap = fxNativePerfOn() && autoRatioCap > 0 && (ratioCap === 0 || autoRatioCap < ratioCap) ? autoRatioCap : ratioCap;
		const ratio = cap > 0 ? Math.min(deviceRatio, cap) : deviceRatio;
		// 宿主节点尺寸取不到时用窗口尺寸兜底，避免画布变成 1x1 像素
		// 精准画布：把画布元素本身缩到锚点层实际用到的那块（上一帧算出的 union），连合成面积一起省
		if (fxCanvasClipOn() || this._cropStyleKey) {
			const crop = fxCanvasClipOn() ? this.crop || null : null;
			const cropKey = crop ? crop.left + "," + crop.top + "," + crop.w + "," + crop.h : "";
			if (cropKey !== this._cropStyleKey) {
				this._cropStyleKey = cropKey;
				if (crop) {
					this.canvas.style.left = crop.left + "px";
					this.canvas.style.top = crop.top + "px";
					this.canvas.style.width = crop.w + "px";
					this.canvas.style.height = crop.h + "px";
				} else {
					this.canvas.style.left = "0";
					this.canvas.style.top = "0";
					this.canvas.style.width = "100%";
					this.canvas.style.height = "100%";
				}
			}
		}
		const viewWidth = fxCanvasClipOn() && this.crop ? this.crop.w : perfMode && this.sizeObserver && this.viewW > 0 ? this.viewW : this.canvas.clientWidth || window.innerWidth || document.documentElement.clientWidth || 0;
		const viewHeight = fxCanvasClipOn() && this.crop ? this.crop.h : perfMode && this.sizeObserver && this.viewH > 0 ? this.viewH : this.canvas.clientHeight || window.innerHeight || document.documentElement.clientHeight || 0;
		const width = Math.max(Math.round(viewWidth * ratio), 1);
		const height = Math.max(Math.round(viewHeight * ratio), 1);
		const sizeChanged = this.canvas.width !== width || this.canvas.height !== height;
		if (this.canvas.width !== width) {
			this.canvas.width = width;
		}
		if (this.canvas.height !== height) {
			this.canvas.height = height;
		}
		// 非循环动画播完就自动收场；若还有常驻循环层（手牌区龙鳞 / 框粒子），只收掉非循环层
		if (this.effectEndAt && Date.now() > this.effectEndAt) {
			const hasLoop = this.nodes.some((node) => node.conf && node.conf.loop);
			if (!hasLoop) {
				// 这一段播完了：只收自己的层，排队里的下一条要接上（不能把队列清了）
				this.stop(true);
				if (this.queue.length) {
					this.drainQueue();
				}
				return;
			}
			for (const node of this.nodes) {
				if (node.conf && !node.conf.loop && node.skeleton) {
					node.skeleton.fxDone = true;
				}
			}
			this.effectEndAt = 0;
		}
		// 切窗口/失焦再回来：rAF 的时间戳可能跳一大段、甚至倒回去（时间线重启）
		// 倒回去会让 node.elapsed 变小 → 动画退回去又重放一遍，所以两头都要夹
		const delta = this.frameTime === undefined ? 0 : Math.max(0, Math.min(time - this.frameTime, 100));
		this.frameTime = time;
		if (perfMode) {
			this.pruneNodesFast();
		} else {
			this.nodes = this.nodes.filter((node) => node.skeleton && !node.skeleton.fxDone);
		}
		// 在播的层变了（比如龙鳞撤了）→ 重新算画布层级
		const layerSig = perfMode ? this.layerSigFast() : this.nodes.map((node) => node.key || "").join(",");
		if (layerSig !== this._layerSig) {
			this._layerSig = layerSig;
			this.refreshCanvasLayer();
		}
		if (perfMode && !sizeChanged && !fxPanelOpenFlag && this.allNodesStill()) {
			// 全都静止：只推进计时（stopAt / 自动收场），不清屏也不重画
			for (const node of this.nodes) {
				node.elapsed = (node.elapsed || 0) + delta;
				if (typeof node.conf.stopAt === "number" && node.conf.stopAt > 0 && node.elapsed >= node.conf.stopAt) {
					node.skeleton.fxDone = true;
				}
			}
			this.pruneNodesFast();
			if (!this.nodes.length) {
				this.drainQueue();
			}
			if (this.nodes.length) {
				fxSharedAdd(this.tickFn || (this.tickFn = (time) => this.render(time)));
			} else {
				this.stop(true);
			}
			return;
		}
		gl.viewport(0, 0, width, height);
		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		if (!this.nodes.length) {
			// 层已经空了（刚播完）：收尾但保留队列，接着播排队的下一条
			this.stop(true);
			if (this.queue.length) {
				this.drainQueue();
			}
			return;
		}
		if (!this.glEnabledBlend) {
			gl.enable(gl.BLEND);
			this.glEnabledBlend = true;
		}
		// 按层级排序绘制：叠加层（order 1）画在主体之后，不受加载先后影响
		const renderNodes = perfMode ? this.nodes.sort((a, b) => (a.order || 0) - (b.order || 0)) : this.nodes.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
		let frameCanvasRect = null;
		let frameSelfRect = null;
		let frameRects = null;
		// 精准画布：本帧所有层的 scissor 并集（没有就整屏）
		let clipFull = !fxCanvasClipOn();
		let clipBox = null;
		if (perfMode && viewWidth > 0 && viewHeight > 0) {
			const cssLeft = this.crop ? this.crop.left : 0;
			const cssTop = this.crop ? this.crop.top : 0;
			frameCanvasRect = { left: cssLeft, top: cssTop, right: cssLeft + viewWidth, bottom: cssTop + viewHeight, width: viewWidth, height: viewHeight };
		}
		for (const node of renderNodes) {
			const skeleton = node.skeleton;
			const bounds = skeleton.bounds;
			const size = bounds && bounds.size;
			const offset = (bounds && bounds.offset) || { x: 0, y: 0 };
			const playSpeed = (typeof node.conf.speed === "number" && node.conf.speed > 0 ? node.conf.speed : 1) * fxVideoSpeed();
			// holdAt：播到该秒后定格，保持画面直到整段特效结束
			const holdMs = typeof node.conf.holdAt === "number" && node.conf.holdAt > 0 ? node.conf.holdAt * 1000 : 0;
			node.elapsed = (node.elapsed || 0) + delta;
			// loopCount：循环动画播满指定次数就收场（按节点自己的动画时长算，受 speed 影响）
			if (node.conf.loop && typeof node.conf.loopCount === "number" && node.conf.loopCount > 0 && node.loopDuration > 0 && node.elapsed >= (node.loopDuration / playSpeed) * node.conf.loopCount) {
				skeleton.fxDone = true;
				continue;
			}
			// stopAt：播到该毫秒就把这一层撤掉（例如条带循环扫入，收尾交给淡出层）
			if (typeof node.conf.stopAt === "number" && node.conf.stopAt > 0 && node.elapsed >= node.conf.stopAt) {
				skeleton.fxDone = true;
				continue;
			}
			// pingpong：正放 → 倒放 → 正放……（自己按三角波设 trackTime；
			// 不走 state.update，所以不会因「播完」而被 mix=0 + setup pose 打回原形）
			const pingEntry = node.conf.pingpong ? skeleton.state.getCurrent(0) : null;
			const pingAnim = pingEntry ? (perfMode ? this.findAnimCached(node, "_ping", node.conf.action || skeleton.defaultAction) : skeleton.data.findAnimation(node.conf.action || skeleton.defaultAction)) : null;
			const pingSpan = pingAnim && pingAnim.duration > 0 ? pingAnim.duration * 2000 : 0;
			if (pingEntry && pingSpan > 0) {
				const phase = node.elapsed % pingSpan;
				pingEntry.trackTime = (phase <= pingSpan / 2 ? phase : pingSpan - phase) / 1000;
			} else if (!holdMs || node.elapsed < holdMs) {
				skeleton.state.update((delta / 1000) * playSpeed);
			}
			skeleton.state.apply(skeleton);
			skeleton.updateWorldTransform();
			// 优先用播放前采样好的固定取景框（按动画区分）；没有时回退到逐帧累积的实际绘制范围
			const framingKey = node.conf.framingAction || node.conf.action || skeleton.defaultAction;
			const framing = skeleton.fxFramingMap && skeleton.fxFramingMap[framingKey];
			const framingFlip = skeleton.fxFramingMap && skeleton.flipX ? skeleton.fxFramingMap[framingKey + "|fx"] : null;
			// 动画时长为 0 的静态骨架（如势周瑜雄姿字）采样不出取景框 → 用骨架自身 bounds，
			// 不能拿全局 this.drawBounds 兜底：它所有骨架共用、跟帧累积，别的特效一播就把取景框撑成整屏，这一层会缩到看不见
			const framingUse = framingFlip || framing;
			const framingAnim = framingKey ? (perfMode ? this.findAnimCached(node, "_framing", framingKey) : skeleton.data.findAnimation(framingKey)) : null;
			const staticSkeleton = !(framingAnim && framingAnim.duration > 0) && !!size && size.x > 1 && size.y > 1;
			if (!framingUse && !staticSkeleton) {
				this.boundsWanted = true;
			}
			const draw = framingUse || (staticSkeleton ? null : this.drawBounds);
			const drawWidth = draw ? draw.maxX - draw.minX : 0;
			const drawHeight = draw ? draw.maxY - draw.minY : 0;
			const useDraw = node.conf.boundsMode !== "setup" && drawWidth > 1 && drawHeight > 1;
			let frameSize = useDraw ? { x: drawWidth, y: drawHeight } : size;
			let frameOffset = useDraw ? { x: draw.minX, y: draw.minY } : offset;
			// follow：叠加层用主体的取景框 / 缩放 / 中心，保证与主体同一坐标系
			const followKey = node.conf.follow;
			const donorNode = followKey ? this.nodes.find((other) => other !== node && other.key === followKey && other.fxFrame) : null;
			const donorFrame = donorNode ? donorNode.fxFrame : null;
			// 跟随层：主体还没起播 / 已经结束时先不画（否则会退回自身取景框，一下糊成整屏）
			if (followKey && !donorFrame) {
				continue;
			}
			if (donorFrame) {
				frameSize = donorFrame.frameSize;
				frameOffset = donorFrame.frameOffset;
			}
			// 只取景框完全元数据都没时才跳过（单纯边框为 0 的骨架，如绝进条带层，靠实测取景框照常画）
			if (!frameSize || !frameSize.x || !frameSize.y) {
				continue;
			}
			// 本版运行时用 skeleton.opacity 参与 alpha 计算，默认 undefined 会让 alpha 变 NaN
			// fadeTo：透明度从 conf.opacity（默认 1）补间到目标
			// 全局不透明度（设置项）统一乘在素材自己的 opacity / fadeTo 之上
			skeleton.opacity = fxTweenValue(node.conf.fadeTo, typeof node.conf.opacity === "number" ? node.conf.opacity : 1, "to", node.elapsed) * frameOpacityScale;
			texFixColor(skeleton.color);
			for (const slot of skeleton.slots) {
				texFixColor(slot.color);
				const attachment = slot.getAttachment();
				if (attachment && attachment.color) {
					texFixColor(attachment.color);
				}
			}
			const scene = this.scene;
			if (!scene) {
				continue;
			}
			// 尺寸：测试台的覆盖值优先，否则用素材里的默认 scale
			let userScale = node.key ? effectiveScale(node.key) : typeof node.conf.scale === "number" && node.conf.scale > 0 ? node.conf.scale : 1;
			// 比例微调（测试台「比例」模式）：宽 / 高各自倍率，默认 1；靠投影矩阵的 x/y 分量做非等比缩放
			let aspectX = node.key ? effectiveAspect(node.key, "x") : 1;
			let aspectY = node.key ? effectiveAspect(node.key, "y") : 1;
			// 用绘制顶点的质心定位，比包围盒中心更贴近视觉重心；无数据时取景框中心回退
			let centerX = frameOffset.x + frameSize.x / 2;
			let centerY = frameOffset.y + frameSize.y / 2;
			if (draw && draw.count > 0) {
				centerX = Math.min(Math.max(draw.sumX / draw.count, frameOffset.x), frameOffset.x + frameSize.x);
				centerY = Math.min(Math.max(draw.sumY / draw.count, frameOffset.y), frameOffset.y + frameSize.y);
			}
			// offsetX/offsetY：正数表示把画面往右 / 往上移（单位：取景框尺寸的比例）
			const offsetXValue = node.key ? effectiveOffset(node.key, "x") : Number(node.conf.offsetX) || 0;
			const offsetYValue = node.key ? effectiveOffset(node.key, "y") : Number(node.conf.offsetY) || 0;
			// moveTo：偏移从当前值补间到目标（单位同 offsetX / offsetY）
			let moveX = fxTweenValue(node.conf.moveTo, offsetXValue, "x", node.elapsed);
			let moveY = fxTweenValue(node.conf.moveTo, offsetYValue, "y", node.elapsed);
			centerX -= frameSize.x * moveX;
			centerY -= frameSize.y * moveY;
			if (donorFrame) {
				// 完全跟随主体：中心点、缩放都用主体的
				centerX = donorFrame.centerX;
				centerY = donorFrame.centerY;
				// followScale：在主体缩放上再乘一个系数（叠加层比主体大/小一圈时用，如神姜维金边 1.0183）
				const followScale = typeof node.conf.followScale === "number" && node.conf.followScale > 0 ? node.conf.followScale : 1;
				userScale = donorFrame.userScale * followScale;
				if (node.conf.followOwn) {
					// followOwn：跟随层用自己的 offset / aspect（相对主体中心微调，不继承主体的）
					centerX -= frameSize.x * moveX;
					centerY -= frameSize.y * moveY;
				} else {
					// 位置 / 比例也跟着主体（否则跟随层用自己的 offset/aspect，会跟主体分开）
					if (typeof donorFrame.moveX === "number") {
						moveX = donorFrame.moveX;
					}
					if (typeof donorFrame.moveY === "number") {
						moveY = donorFrame.moveY;
					}
					if (typeof donorFrame.aspectX === "number") {
						aspectX = donorFrame.aspectX;
					}
					if (typeof donorFrame.aspectY === "number") {
						aspectY = donorFrame.aspectY;
					}
				}
			}
			// scaleTo：尺寸从当前值补间到目标
			userScale = Math.max(fxTweenValue(node.conf.scaleTo, userScale, "to", node.elapsed), 0.0001);
			// 角度（度）：angle 是基准，rotateTo 从它补间到目标
			const angleDeg = fxTweenValue(node.conf.rotateTo, Number(node.conf.angle) || 0, "to", node.elapsed);
			scene.camera.setViewport(width, height);
			// 有比例微调时同样要按 aspect 反算相机（不然非锚点素材一调比例也会偏）
			scene.camera.position.set(aspectX * centerX, aspectY * centerY, 0);
			let isStretch = node.conf.fit === "stretch";
			if (donorFrame) {
				isStretch = donorFrame.isStretch;
			}
			if (isStretch) {
				// 拉伸自适应：X/Y 分别铺满视口（允许变形），投影矩阵在 begin() 后再改
				scene.camera.zoom = 1;
				if (!perfMode) scene.camera.update();
			} else if (node.conf.fit === "width") {
				// 按宽度铺满：画面宽度 = 视口宽 × scale，等比、不裁切（适合横幅类素材）
				scene.camera.zoom = frameSize.x / (Math.max(width, 1) * userScale);
				if (!perfMode) scene.camera.update();
			} else {
				const widthRatio = frameSize.x / Math.max(width, 1);
				const heightRatio = frameSize.y / Math.max(height, 1);
				// contain：完整显示（可能有黑边）；cover（默认）：等比铺满并裁切
				const fitZoom = node.conf.fit === "contain" ? Math.max(widthRatio, heightRatio) : Math.min(widthRatio, heightRatio);
				scene.camera.zoom = fitZoom / userScale;
				if (!perfMode) scene.camera.update();
			}
			let anchorBoxW = 0;
			let anchorBoxH = 0;
			let scissorBox = null;
			// anchor：贴到 UI 元素上（"self" 武将框 / "hand" 手牌区）——每帧现测元素矩形，用 rect 比例换算
			// （涵盖 CSS zoom / DPR 上限；DOM y 向下、WebGL y 向上）
			// "player"：本次播放指定的角色（规则里的 anchorPlayer）；没指定到人（测试台预览等）→ 当全屏处理
			const anchorKind = node.conf.anchor;
			// 「player（指定角色）/ progressBar（进度条那块）」量不到时（测试台预览、/ 本地不是对应武将）→ 退回全屏，不再直接不画
			const anchorElDone = anchorKind && anchorKind !== "screen" ? this.anchorElement(anchorKind, node) : null;
			const anchorDeferred = (anchorKind === "player" || anchorKind === "progressBar") && !anchorElDone;
			// 对局里锚点这帧还没量到（极少见）→ 这一帧先不画；以前会回退成全屏 → 画面上闪一下
			// （菜单 / 测试台里没有 game.me，仍然按全屏预览）
			if (anchorDeferred && game && game.me) {
				continue;
			}
			if (anchorKind && anchorKind !== "screen" && (perfMode || fxNativePerfOn())) {
				fxFrameStats.anchor = (anchorDeferred ? "缺" : "有") + ":" + (node.key || "") + ":" + anchorKind + (node.anchorPlayer ? "" : "(无角色)");
			}
			if (anchorKind && anchorKind !== "screen" && !anchorDeferred) {
				const anchorEl = anchorElDone;
				let rect = fxNativePerfOn() && anchorEl ? this.elementRectCached(anchorEl) : null;
				if (perfMode && anchorEl && !rect) {
					if (!frameRects) {
						frameRects = new Map();
					}
					if (frameRects.has(anchorEl)) {
						rect = frameRects.get(anchorEl);
					} else {
						rect = anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : null;
						frameRects.set(anchorEl, rect);
					}
				} else {
					if (!rect) { rect = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : null; }
				}
				const canvasRect = frameCanvasRect || (this.canvas.getBoundingClientRect ? this.canvas.getBoundingClientRect() : null);
				if (perfMode) {
					frameCanvasRect = canvasRect;
				}
				const measurable = !!(rect && canvasRect && rect.width >= 4 && rect.height >= 4 && canvasRect.width > 0 && canvasRect.height > 0);
				if (!measurable && game && game.me) {
					// 对局中量不到锚点（容器暂缺 / 换局瞬间）→ 这一层先不画，避免闪一下全屏；菜单里没对局才退回全屏预览
					continue;
				}
				if (measurable) {
					const sxr = width / canvasRect.width;
					const syr = height / canvasRect.height;
					let aw = rect.width * sxr;
					let ah = rect.height * syr;
					const acx = (rect.left - canvasRect.left) * sxr + aw / 2;
					const acy = (canvasRect.bottom - rect.bottom) * syr + ah / 2;
					// "player" 锚点（按角色）：不同座位 / 敌我的将面框大小、宽高比都可能不一样（单挑时两边不同），
					// 同一套 offset 在两边会歪 → 统一成正方形，且边长优先取「本地玩家将面」的 min(宽,高)：
					// 自己 / 敌方 / 别的座位算出来的框完全同尺寸，调一次到处一致（中心仍然是目标角色将面中心）
					if (anchorKind === "player") {
						let side = Math.min(aw, ah);
						const meEl = this.anchorElement("self");
						if (meEl && meEl.getBoundingClientRect) {
							const meRect = perfMode && frameSelfRect ? frameSelfRect : fxNativePerfOn() ? this.elementRectCached(meEl) : meEl.getBoundingClientRect();
							if (perfMode) {
								frameSelfRect = meRect;
							}
							const meSide = Math.min(meRect.width * sxr, meRect.height * syr);
							if (meSide >= 4) {
								side = meSide;
							}
						}
						aw = side;
						ah = side;
					}
					const fcx = frameOffset.x + frameSize.x / 2;
					const fcy = frameOffset.y + frameSize.y / 2;
					const targetX = acx + moveX * aw;
					if (perfMode || fxNativePerfOn()) {
						fxFrameStats.anchor = "有:" + (node.key || "") + ":" + anchorKind + ":" + Math.round(aw) + "x" + Math.round(ah) + "@" + Math.round(targetX) + "," + Math.round(acy) + "/" + width + "x" + height + (anchorKind === "player" && node.anchorPlayer ? "|p" + node.anchorPlayer.playerid : "");
					}
					const targetY = acy + moveY * ah;
					if (isStretch) {
						// 锚点 + stretch：X/Y 各自铺满锚点框（矩阵在 begin() 后按锚点框宽高改）
						anchorBoxW = aw;
						anchorBoxH = ah;
						scene.camera.zoom = 1;
						scene.camera.position.set(aspectX * fcx - (targetX - width / 2), aspectY * fcy - (targetY - height / 2), 0);
						if (!perfMode) scene.camera.update();
					} else {
						// 与全屏 fit 同一套公式，只是把视口宽高换成锚点框的 aw / ah：
						// fitZoom = 世界单位/像素；camera.zoom 是「可见世界 = zoom × 视口」（px/单位 = 1/zoom）
						// 所以 zoom = fitZoom / userScale（userScale 越大画面越大）
						const wRatio = frameSize.x / Math.max(aw, 1);
						const hRatio = frameSize.y / Math.max(ah, 1);
						let anchorFit;
						if (node.conf.fit === "cover") {
							anchorFit = Math.min(wRatio, hRatio);
						} else if (node.conf.fit === "width") {
							anchorFit = wRatio;
						} else {
							anchorFit = Math.max(wRatio, hRatio);
						}
						const zoom = Math.max(anchorFit / userScale, 0.0001);
						scene.camera.zoom = zoom;
						// 屏幕坐标 = (世界 - 相机) / zoom + 视口/2 → 反推相机位置，让取景框中心落在 targetX / targetY
						// 有比例（aspect）时：投影矩阵乘的是线性项（values[0]/[5]），平移项不变，
						// 换算后屏幕 x = (aspectX * 世界x - 相机x) / zoom + w/2 → 相机应为 aspectX*fcx - (target - w/2)*zoom
						// （之前写成 fcx - (target - w/2)*zoom/aspectX，aspect≠1 时会把画面挪偏 = 「调比例像位置也变了」）
						scene.camera.position.set(aspectX * fcx - (targetX - width / 2) * zoom, aspectY * fcy - (targetY - height / 2) * zoom, 0);
						if (!perfMode) scene.camera.update();
					}
					// fxFrame 给 follow 层复用：锚点下记实际相机位置（不再用旧的质心 centerX/centerY）
					if (fxCanvasClipOn() && !node.conf.noClip) {
						// 按实际绘制范围算裁剪框（cover 溢出的部分也算进去，不然宽图会被裁没）
						let spanW = 0;
						let spanH = 0;
						if (isStretch) {
							spanW = anchorBoxW * userScale * Math.abs(aspectX);
							spanH = anchorBoxH * userScale * Math.abs(aspectY);
						} else {
							const clipZoom = scene.camera.zoom || 1;
							spanW = (frameSize.x / clipZoom) * Math.abs(aspectX);
							spanH = (frameSize.y / clipZoom) * Math.abs(aspectY);
						}
						if (angleDeg) {
							const spanMax = Math.max(spanW, spanH);
							spanW = spanMax;
							spanH = spanMax;
						}
						const halfW = Math.max(spanW / 2, aw / 2) + 16;
						const halfH = Math.max(spanH / 2, ah / 2) + 16;
						const boxX = Math.floor(targetX - halfW);
						const boxY = Math.floor(targetY - halfH);
						const boxW = Math.ceil(halfW * 2);
						const boxH = Math.ceil(halfH * 2);
						// targetX / targetY 本来就是 GL 坐标（y 向上，acy 已用 canvasRect.bottom - rect.bottom 翻过），不用再翻
						scissorBox = { x: boxX, y: boxY, w: boxW, h: boxH };
						if (!clipFull) {
							if (!clipBox) {
								clipBox = { x1: scissorBox.x, y1: scissorBox.y, x2: scissorBox.x + scissorBox.w, y2: scissorBox.y + scissorBox.h };
							} else {
								clipBox.x1 = Math.min(clipBox.x1, scissorBox.x);
								clipBox.y1 = Math.min(clipBox.y1, scissorBox.y);
								clipBox.x2 = Math.max(clipBox.x2, scissorBox.x + scissorBox.w);
								clipBox.y2 = Math.max(clipBox.y2, scissorBox.y + scissorBox.h);
							}
						}
					}
					centerX = scene.camera.position.x;
					centerY = scene.camera.position.y;
				}
			}
			scene.skeletonRenderer.premultipliedAlpha = !!node.conf.premultipliedAlpha;
			scene.skeletonRenderer.disableMask = node.conf.disableMask !== false;
			scene.skeletonRenderer.hideSlots = node.conf.hideSlots || undefined;
			scene.begin();
			if (isStretch) {
				// begin() 会重新 camera.update()，所以必须在这里改矩阵并重传 MVP
				const matrix = scene.camera.projectionView.values;
				// scale 越大画面越大：可见世界宽 = 取景框宽 / scale
				// 锚点 + stretch 时按锚点框宽高铺；普通 stretch 按整屏宽高
				matrix[0] *= ((anchorBoxW || width) / Math.max(frameSize.x, 1)) * userScale;
				matrix[5] *= ((anchorBoxH || height) / Math.max(frameSize.y, 1)) * userScale;
				if (scene.batcherShader) {
					scene.batcherShader.setUniform4x4f(spine.webgl.Shader.MVP_MATRIX, matrix);
				}
			}
			// 比例微调（非等比）：直接乘投影矩阵的 x / y 分量（在 begin() 之后，同 stretch 的做法）
			if (aspectX !== 1 || aspectY !== 1) {
				const aspectMatrix = scene.camera.projectionView.values;
				aspectMatrix[0] *= aspectX;
				aspectMatrix[5] *= aspectY;
				if (scene.batcherShader) {
					scene.batcherShader.setUniform4x4f(spine.webgl.Shader.MVP_MATRIX, aspectMatrix);
				}
			}
			// 角度（angle / rotateTo）：在投影矩阵上绕屏幕中心转（旋转整个画面）
			if (angleDeg) {
				const rad = (angleDeg * Math.PI) / 180;
				const cosA = Math.cos(rad);
				const sinA = Math.sin(rad);
				const rotMatrix = scene.camera.projectionView.values;
				for (let col = 0; col < 4; col++) {
					const idx = col * 4;
					const rx = rotMatrix[idx];
					const ry = rotMatrix[idx + 1];
					rotMatrix[idx] = cosA * rx - sinA * ry;
					rotMatrix[idx + 1] = sinA * rx + cosA * ry;
				}
				if (scene.batcherShader) {
					scene.batcherShader.setUniform4x4f(spine.webgl.Shader.MVP_MATRIX, rotMatrix);
				}
			}
			if (scissorBox) {
				gl.enable(gl.SCISSOR_TEST);
				gl.scissor(scissorBox.x, scissorBox.y, scissorBox.w, scissorBox.h);
			}
			scene.drawSkeleton(skeleton, !!node.conf.premultipliedAlpha);
			if (scissorBox) {
				gl.disable(gl.SCISSOR_TEST);
			}
			node.drawn = true;
			if (fxCanvasClipOn() && !scissorBox) {
				clipFull = true;
			}
			scene.end();
			// 缓存本帧的取景参数，供 follow 的叠加层复用
			if (perfMode) {
				const fxFrame = node.fxFrame || (node.fxFrame = {});
				fxFrame.frameSize = frameSize;
				fxFrame.frameOffset = frameOffset;
				fxFrame.userScale = userScale;
				fxFrame.isStretch = isStretch;
				fxFrame.centerX = centerX;
				fxFrame.centerY = centerY;
				fxFrame.moveX = moveX;
				fxFrame.moveY = moveY;
				fxFrame.aspectX = aspectX;
				fxFrame.aspectY = aspectY;
			} else {
				node.fxFrame = { frameSize, frameOffset, userScale, isStretch, centerX, centerY, moveX, moveY, aspectX, aspectY };
			}
		}
		if (fxCanvasClipOn()) {
			let nextCrop = null;
			if (!clipFull && clipBox && this.nodes.length) {
				const baseLeft = this.crop ? this.crop.left : 0;
				const baseTop = this.crop ? this.crop.top : 0;
				const cssPerDev = viewWidth / Math.max(width, 1);
				const cssX = baseLeft + clipBox.x1 * cssPerDev;
				const cssRight = baseLeft + clipBox.x2 * cssPerDev;
				const cssTop = baseTop + (viewHeight - clipBox.y2 * cssPerDev);
				const cssBottom = baseTop + (viewHeight - clipBox.y1 * cssPerDev);
				const fullW = window.innerWidth || document.documentElement.clientWidth || viewWidth;
				const fullH = window.innerHeight || document.documentElement.clientHeight || viewHeight;
				const left = Math.max(0, Math.floor(cssX));
				const top = Math.max(0, Math.floor(cssTop));
				const right = Math.min(fullW, Math.ceil(cssRight));
				const bottom = Math.min(fullH, Math.ceil(cssBottom));
				if (right - left > 4 && bottom - top > 4) {
					nextCrop = { left, top, w: right - left, h: bottom - top };
				}
			}
			this.crop = nextCrop;
		}
		if (!this.nodes.length) {
			// 播完了：把排队中的下一条接上
			this.drainQueue();
		}
		if (this.nodes.length) {
			if (startedAt > 0 && this.isPrimary) {
				const cost = (typeof performance !== "undefined" && performance.now ? performance.now() : 0) - startedAt;
				if (cost >= 0 && cost < 1000) {
					fxFrameStats.last = cost;
					fxFrameStats.avg = fxFrameStats.frames === 0 ? cost : fxFrameStats.avg * 0.9 + cost * 0.1;
					if (cost > fxFrameStats.max) {
						fxFrameStats.max = cost;
					}
					fxFrameStats.frames++;
					if (fxNativePerfOn()) {
						autoPerfTune();
					}
					if (this._firstFrameAt) {
						fxFrameStats.firstFrameMs = performance.now() - this._firstFrameAt;
						this._firstFrameAt = 0;
					}
					fxFrameStats.verts = frameVertCount;
					fxFrameStats.layers = renderNodes.length;
				}
			}
			if (perfMode) {
				fxSharedAdd(this.tickFn || (this.tickFn = (time) => this.render(time)));
			} else {
				this.requestId = requestAnimationFrame((timestamp) => this.render(timestamp));
			}
		} else {
			// 收尾：保留队列（上面 drainQueue 可能已经排了下一段）
			this.stop(true);
		}
	}

	dispose() {
		this.stop();
		const webgl = this.webgl;
		const gl = this.gl;
		const canvas = this.canvas;
		if (canvas && canvas.parentNode) {
			canvas.parentNode.removeChild(canvas);
		}
		if (this.sizeObserver) {
			this.sizeObserver.disconnect();
			this.sizeObserver = null;
		}
		this.scene = null;
		this.canvas = null;
		this.gl = null;
		this.webgl = null;
		this.tickFn = null;
		// 先把 assetManager 取出来再置空（以前先置空 webgl → 下面 if (this.webgl) 永远不成立，GL 资源没释放）
		try {
			const manager = webgl && webgl.assetManager;
			if (manager && typeof manager.dispose === "function") {
				manager.dispose();
			}
		} catch (error) {}
		// 主动丢弃 GL 上下文（不等 GC），卸载后不再占着一块 WebGL
		try {
			const lose = gl && typeof gl.getExtension === "function" ? gl.getExtension("WEBGL_lose_context") : null;
			if (lose && typeof lose.loseContext === "function") {
				lose.loseContext();
			}
		} catch (error) {}
		this.assets.clear();
		this.skeletons.clear();
		this.loading.clear();
		this.failed.clear();
		this.basePages.clear();
		this.lastUsed.clear();
	}
}

export const spinePlayer = new SpinePlayer();
// 诊断帧统计只算主画布（两块画布同时播时不把帧数算双份）
spinePlayer.isPrimary = true;
// 第二块画布：专放「层级在将面 / 手牌之下」的素材（层级覆盖或 FX_MEDIA.layer <= 0）
// 两块画布各管各的 → 同时间既有将面上又有将面下的特效时，不会再互相压下去
const spinePlayerLow = new SpinePlayer();

// 所有画布实例（一起 stop / dispose / 查节点用）
export const fxPlayers = [spinePlayer, spinePlayerLow];

// 结算收尾（src/settle.js）：撤掉常驻循环层；一次性动画继续放完（effectEndAt 到点自己收）
export function stopFxLoopLayers() {
	for (const player of fxPlayers) {
		for (const node of player.nodes || []) {
			if (node && node.conf && node.conf.loop && node.skeleton) {
				node.skeleton.fxDone = true;
			}
		}
	}
}

// 页面隐藏 / 失焦结束后把两块画布的帧循环续上
if (isBrowser) {
	fxAddPauseListener(() => {
		if (fxPaused()) {
			return;
		}
		for (const player of fxPlayers) {
			player.resumeLoop();
		}
	});
}

// 按素材层级选画布：层级覆盖（测试台）优先，其次 FX_MEDIA.layer；<= 0 走低层级画布
export function fxPlayerFor(mediaKey) {
	const override = mediaKey ? layerOverride(mediaKey) : null;
	const conf = mediaKey ? FX_MEDIA[mediaKey] : null;
	const value = override !== null && override !== undefined ? override : conf && typeof conf.layer === "number" ? conf.layer : null;
	if (typeof value === "number" && value <= 0) {
		return spinePlayerLow;
	}
	return spinePlayer;
}
