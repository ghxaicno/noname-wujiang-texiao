// 武将特效 · 配置读写与通用工具（从 extension.js 拆出）
// 包含：FX_CFG 键表 / 警告环 / 空闲调度 / 各覆盖表（尺寸·位置·比例·层级·开关·音频·暂停）/ 六套预设（锁定/内置/切换）/ 分辨率·闲置·预加载读取
import { lib, game } from "../../../noname.js";
import { FX_MEDIA, FX_Z_PRESETS } from "./data.js";
import { BUILTIN_PC_PRESET, BUILTIN_PC_VERSION, BUILTIN_MOBILE_PRESET, BUILTIN_MOBILE_VERSION } from "./presets.js";

export const FX_CFG = {
	lock: "extension_武将特效_锁定扩展",
	level: "extension_武将特效_特效层级",
	ratio: "extension_武将特效_渲染分辨率",
	preload: "extension_武将特效_预加载素材",
	idle: "extension_武将特效_贴图闲置释放",
	idleMinutes: "extension_武将特效_闲置时间",
	keep: "extension_武将特效_保留套数",
	muteSfx: "extension_武将特效_静音动画音效",
	muteBgm: "extension_武将特效_静音背景音",
	muteVictory: "extension_武将特效_静音胜利语音",
	// 下面这几张表故意不用 extension_ 前缀：引擎导入/移除扩展时会清掉
	// extension_<扩展名>* 的配置键，换个前缀后调好的参数就不会被清空
	scaleMap: "texfx_scaleMap",
	offsetMap: "texfx_offsetMap",
	disabled: "texfx_disabled",
	audioOff: "texfx_audioOff",
	engineVersion: "texfx_engineVersion",
	holdMap: "texfx_holdMap",
	layerMap: "texfx_layerMap",
	flipMap: "texfx_flipMap",
	anchorDone: "texfx_anchorDone",
	v2DefaultsDone: "texfx_v2DefaultsDone",
	aspectMap: "texfx_aspectMap",
	presets: "texfx_presets",
	presetDefaultOnce: "texfx_presetDefaultOnce",
	builtinPresetPc: "texfx_builtinPresetPc2",
	builtinPresetMobile: "texfx_builtinPresetMobile",
	enabled: "extension_武将特效_开启",
	sfxVolume: "extension_武将特效_音效音量",
	bgmVolume: "extension_武将特效_背景音音量",
	victoryVolume: "extension_武将特效_胜利语音音量",
	handShift: "extension_武将特效_进度条让位",
	tuneLog: "extension_武将特效_记录最近触发",
	selfOnly: "extension_武将特效_只播我自己的特效",
	opacity: "extension_武将特效_全局不透明度",
	perf: "extension_武将特效_性能优化",
	nativePerf: "extension_武将特效_原生性能",
	autoRatioMs: "extension_武将特效_自适应分辨率阈值",
	canvasClip: "extension_武将特效_精准画布",
	throttle: "extension_武将特效_同一特效最小间隔",
	fpsCap: "extension_武将特效_特效帧率上限",
	faultDisabled: "texfx_faultDisabled",
	faultStop: "extension_武将特效_渲染异常自动停用",
	faultFrames: "extension_武将特效_渲染异常连续帧数",
	faultLoose: "extension_武将特效_渲染异常间歇警告",
	customRules: "texfx_customRules",
	showAdvanced: "texfx_showAdvanced",
};

export const isBrowser = typeof window !== "undefined" && typeof document !== "undefined";

// 元素的布局盒（文档坐标）：走 offsetParent 链累加 offsetLeft/offsetTop，**不受 CSS transform 影响**。
// 受伤抖动（translate）、铁索连环（rotate -90deg）、回合高亮（scale）都打在 avatar 的 transform 上，
// 用 getBoundingClientRect 会把它们一起算进去 → 贴在将面上/旁边的常驻层（雄姿字、狂骨字、进度条）就用这个。
export function layoutBox(el) {
	if (!el || typeof el.offsetWidth !== "number") {
		return null;
	}
	let left = 0;
	let top = 0;
	let node = el;
	while (node) {
		left += node.offsetLeft || 0;
		top += node.offsetTop || 0;
		node = node.offsetParent;
	}
	const width = el.offsetWidth || 0;
	const height = el.offsetHeight || 0;
	return { left, top, right: left + width, bottom: top + height, width, height };
}


// 文档缩放（手机 / 高分屏）：documentZoom ≠ 1 时引擎给 body 加了 transform: scale(zoom)，
// 挂在 body 里的 position:fixed 元素用的是「局部坐标」= 视觉坐标 / zoom（气泡、可视区同理），
// 所以 getBoundingClientRect() 量出来的值要先除一下再写回 left/top/width/height。
export function fxDocZoom() {
	const zoom = game && typeof game.documentZoom === "number" && game.documentZoom > 0 ? game.documentZoom : 1;
	return zoom;
}

// 把一个元素量成「position:fixed（挂在 body 里）」能直接用的局部坐标矩形；量不到（太小）返回 null
export function fxFixedRect(el) {
	if (!el || typeof el.getBoundingClientRect !== "function") {
		return null;
	}
	const rect = el.getBoundingClientRect();
	if (!rect || rect.width < 8 || rect.height < 8) {
		return null;
	}
	const zoom = fxDocZoom();
	return {
		left: rect.left / zoom,
		top: rect.top / zoom,
		right: rect.right / zoom,
		bottom: rect.bottom / zoom,
		width: rect.width / zoom,
		height: rect.height / zoom,
	};
}

// 可视区大小（同样是局部坐标）
export function fxViewSize() {
	const zoom = fxDocZoom();
	return {
		width: (typeof window !== "undefined" && window.innerWidth ? window.innerWidth : 800) / zoom,
		height: (typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 600) / zoom,
	};
}

export const fxWarnings = [];


export function fxScheduleIdle(fn, delay) {
	if (!isBrowser) {
		return;
	}
	if (typeof window.requestIdleCallback === "function") {
		window.requestIdleCallback(() => fn(), { timeout: Math.max(delay || 0, 1500) });
		return;
	}
	setTimeout(fn, delay || 0);
}

export function fxInfo(message, ...details) {
	const text = [message, ...details.map((item) => (item && item.message) || (typeof item === "string" ? item : JSON.stringify(item)))].join(" ");
	console.log("[武将特效]", text);
}

export function fxWarn(message, ...details) {
	const text = [message, ...details.map((item) => (item && item.message) || (typeof item === "string" ? item : JSON.stringify(item)))].join(" ");
	console.warn("[武将特效]", text);
	fxWarnings.push(`${new Date().toLocaleTimeString()} ${text}`);
	if (fxWarnings.length > 8) {
		fxWarnings.shift();
	}
}

const SCALE_CONFIG_KEY = FX_CFG.scaleMap;


export function fxPixelRatioCap() {
	const value = lib.config[FX_CFG.ratio];
	if (value === undefined || value === "off" || value === "native") {
		return 0;
	}
	if (typeof FX_RATIO_BY_KEY[value] === "number") {
		return FX_RATIO_BY_KEY[value];
	}
	// 兼容旧版存的数字键（"2" / "1.5" 等）
	const legacy = Number(value);
	return Number.isFinite(legacy) && legacy > 0 ? legacy : 0;
}

function fxNumberConfig(key, fallback, min, max) {
	const num = Number(lib.config[key]);
	if (!Number.isFinite(num)) {
		return fallback;
	}
	return Math.min(Math.max(Math.round(num), min), max);
}

// 手牌区让位（给进度条腾位置）：开了才把本地手牌区 + 将面右移，把屏幕最左边空出来
export function fxHandShiftEnabled() {
	return !!lib.config[FX_CFG.handShift];
}

// 特效总开关（对局内可热关；默认开）。测试台预览（force）不受它影响
export function fxFxEnabled() {
	const value = lib.config[FX_CFG.enabled];
	return value === undefined ? true : !!value;
}

// —— 旧键迁移：早先把五张覆盖表存在 extension_武将特效_* 下（导入新版本会被引擎清掉），
// 现在改用 texfx_* 前缀；首次加载时把旧键里的数据搬过来 ——
const LEGACY_MAP_KEYS = {
	scaleMap: "extension_武将特效_scaleMap",
	offsetMap: "extension_武将特效_offsetMap",
	disabled: "extension_武将特效_disabled",
	audioOff: "extension_武将特效_audioOff",
	holdMap: "extension_武将特效_holdMap",
	// 「静音音效」改名「静音动画音效」：旧键的值搬到新键上
	muteSfx: "extension_武将特效_静音音效",
};

export function migrateLegacyMaps() {
	let moved = false;
	for (const name of Object.keys(LEGACY_MAP_KEYS)) {
		const target = FX_CFG[name];
		const legacy = LEGACY_MAP_KEYS[name];
		if (lib.config[target] !== undefined) {
			continue;
		}
		const old = lib.config[legacy];
		if (old === undefined) {
			continue;
		}
		lib.config[target] = old;
		try {
			game.saveConfig(target, old);
		} catch (error) {}
		moved = true;
	}
	return moved;
}

// 锚点自适应改版：这三条从「全屏 fit」改成「按锚点框 fit」，
// 之前在尺寸/位置里存的旧数据语义不对了 → 只把这三条的旧覆盖清掉（其它素材不动），只做一次
const ANCHOR_MEDIA_KEYS = ["szy_hand", "szy_frame_big", "szy_frame_particle"];

// —— 宽高比例微调（测试台「比例」模式）：每条素材 x / y 各自一个倍率，默认 1 ——
const ASPECT_CONFIG_KEY = FX_CFG.aspectMap;

function savedAspects() {
	const saved = lib.config[ASPECT_CONFIG_KEY];
	return saved && typeof saved === "object" ? saved : {};
}

export function effectiveAspect(mediaKey, axis) {
	const custom = savedAspects()[tuningKey(mediaKey)];
	const value = custom && typeof custom[axis] === "number" ? custom[axis] : 1;
	return value > 0 ? value : 1;
}

export function saveAspect(mediaKey, axis, value) {
	mediaKey = tuningKey(mediaKey);
	if (!presetEditable(mediaKey)) {
		return;
	}
	const map = Object.assign({}, savedAspects());
	const current = Object.assign({}, map[mediaKey] || {});
	if (typeof value === "number" && Number.isFinite(value) && value > 0) {
		current[axis] = Math.round(value * 100) / 100;
		map[mediaKey] = current;
	} else {
		const builtin = builtinResetValue(ASPECT_CONFIG_KEY, mediaKey, axis);
		if (builtin !== null) {
			current[axis] = builtin;
			map[mediaKey] = current;
		} else {
			delete current[axis];
			if (Object.keys(current).length) {
				map[mediaKey] = current;
			} else {
				delete map[mediaKey];
			}
		}
	}
	game.saveConfig(ASPECT_CONFIG_KEY, map);
}

// —— 参数预设（默认 / 电脑版 / 手机版 / 自定义1~3）——
// 七张覆盖表就是「当前正在用的那套」；切换预设 = 先存回当前 + 再载入目标
const PRESET_CONFIG_KEY = FX_CFG.presets;
export const PRESET_KEYS = ["default", "pc", "mobile", "c1", "c2", "c3"];
export const PRESET_LABELS = { default: "默认", pc: "电脑版", mobile: "手机版", c1: "自定义1", c2: "自定义2", c3: "自定义3" };
// 锁定的预设（不可调）：只有「默认」（基准）；电脑版 / 手机版 / 自定义1~3 都可调
// 12-20：手机版还要继续打碨 → 把电脑版 / 手机版也放开调（12-19 曾经三者全锁只读）
const PRESET_LOCKED = ["default"];

export function isPresetLocked(key) {
	return PRESET_LOCKED.includes(key);
}

// 能不能调：未锁（电脑版 / 手机版 / 自定义1~3）→ 能；锁定的（默认 = 基准）→ 一律不能
// 默认预设 = 素材本来的样子：连三条进度条（prog_*）与碎裂 / 寂灭光柱也不许调（12-20 去掉了原来的例外）
// 「跟着进度条」的素材：它们的全部调参（尺寸 / 位置 / 比例 / 层级 / 镜像 / 开关）
// 直接读对应那条进度条（prog_*）的 → 调进度条就等于调它们
export const PROGRESS_FOLLOW_KEYS = { wy_kuanggu_jdt: "prog_weiyan", smc_jimie_bar: "prog_smc" };
function tuningKey(mediaKey) {
	return (typeof mediaKey === "string" && PROGRESS_FOLLOW_KEYS[mediaKey]) || mediaKey;
}

export function presetEditable(mediaKey) {
	// 默认（基准）全部不可调：它代表素材本来的样子，没有任何例外
	return !isPresetLocked(presetActive());
}

// 「全部重置」能不能点：可调预设 → 能（电脑版 / 手机版 还原内置，自定义 清空）；默认（基准）→ 不能
export function presetResettable() {
	return !isPresetLocked(presetActive()) || !!builtinPresetData(presetActive());
}

// 内置预设数据（电脑版 / 手机版）
function builtinPresetData(key) {
	if (key === "pc") {
		return BUILTIN_PC_PRESET;
	}
	if (key === "mobile") {
		return BUILTIN_MOBILE_PRESET;
	}
	return null;
}

// 内置预设（电脑版 / 手机版）里点单项「重置」：不是删掉覆盖（会落回 1.0），
// 而是恢复成内置那套的值；内置里没有的才删。默认 / 自定义预设照旧删除覆盖。
function builtinResetValue(tableKey, mediaKey, axis) {
	const preset = builtinPresetData(presetActive());
	if (!preset) {
		return null;
	}
	const table = preset[tableKey];
	if (!table || typeof table !== "object") {
		return null;
	}
	const raw = axis ? (table[mediaKey] || {})[axis] : table[mediaKey];
	return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}
const PRESET_TABLES = [FX_CFG.scaleMap, FX_CFG.offsetMap, FX_CFG.aspectMap, FX_CFG.layerMap, FX_CFG.flipMap, FX_CFG.disabled, FX_CFG.audioOff, FX_CFG.holdMap];

function presetTableDefault(tableKey) {
	return tableKey === FX_CFG.disabled ? [] : {};
}

function snapshotPresetTables() {
	const out = {};
	for (const key of PRESET_TABLES) {
		const value = lib.config[key];
		out[key] = value === undefined || value === null ? presetTableDefault(key) : value;
	}
	return out;
}

function savedPresets() {
	const saved = lib.config[PRESET_CONFIG_KEY];
	if (saved && typeof saved === "object" && saved.slots && typeof saved.slots === "object") {
		return saved;
	}
	return { active: "default", slots: {} };
}

export function presetActive() {
	const active = savedPresets().active;
	return PRESET_KEYS.includes(active) ? active : "default";
}

// 首次安装/导入扩展：六个预设槽都是空的（= 全部默认 1.0），当前激活 = 「默认」
// 注意：`texfx_presetDefaultOnce` 标记无论是否命中迁移都必须记上！
// （以前只在迁移分支里记 → 新装/已 default 的设备没标记，之后切到电脑版再重启，
//   会被当成「老版本」又迁一次：active 改回 default + 七张表被清成 1.0）
export function initPresets() {
	const saved = lib.config[PRESET_CONFIG_KEY];
	if (saved && typeof saved === "object" && saved.slots && typeof saved.slots === "object") {
		if (!lib.config[FX_CFG.presetDefaultOnce]) {
			// 老设备（默认激活按设备 pc / mobile 设的）：把当前正在用的这套参数自动挪到「自定义1」，
			// 再把 active 改回「默认」（基线）并清空七张表
			if (saved.active !== "default") {
				const slots = Object.assign({}, saved.slots);
				slots.c1 = snapshotPresetTables();
				game.saveConfig(PRESET_CONFIG_KEY, Object.assign({}, saved, { active: "default", slots }));
				for (const key of PRESET_TABLES) {
					game.saveConfig(key, presetTableDefault(key));
				}
			}
			lib.config[FX_CFG.presetDefaultOnce] = true;
			try {
				game.saveConfig(FX_CFG.presetDefaultOnce, true);
			} catch (error) {}
		}
		return false;
	}
	game.saveConfig(PRESET_CONFIG_KEY, { active: "default", slots: { default: {}, pc: {}, mobile: {}, c1: {}, c2: {}, c3: {} } });
	// 新装也顺手把迁移标记记上（否则以后切到电脑版重启会被当成老数据再迁一次）
	lib.config[FX_CFG.presetDefaultOnce] = true;
	try {
		game.saveConfig(FX_CFG.presetDefaultOnce, true);
	} catch (error) {}
	return true;
}

export function switchPreset(target) {
	if (!PRESET_KEYS.includes(target)) {
		return false;
	}
	const data = savedPresets();
	const active = presetActive();
	if (target === active) {
		return false;
	}
	const slots = Object.assign({}, data.slots);
	// 当前这套存回它自己的槽（锁定预设里新素材的调整也要保住；刷新旧素材的值会被 guard 拦住）
	slots[active] = snapshotPresetTables();
	const picked = slots[target] && typeof slots[target] === "object" ? slots[target] : {};
	for (const key of PRESET_TABLES) {
		const value = picked[key];
		game.saveConfig(key, value === undefined || value === null ? presetTableDefault(key) : value);
	}
	game.saveConfig(PRESET_CONFIG_KEY, { active: target, slots });
	return true;
}

// 首次加载 / 换了版本（BUILTIN_PC_VERSION 变了）：把内置的「电脑版」预设（src/presets.js）写进 slots.pc；
// 如果当前激活就是 pc，顺便把七张表也刷成这套（pc 本身不锁死，之后还能继续调）
// 把内置预设（pc / mobile）落进对应槽；换版本号（或初次）才落一次
// 已应用过的两种标记都算「不用再落」：上一版的 true、或当前版本号字符串
// （之前只比版本号 → 老设备存的 true ≠ 版本号，会被当成「换了版本」重新覆盖掉主人调过的电脑版）
function applyBuiltinPreset(slotKey, preset, version, flagKey) {
	const applied = lib.config[flagKey];
	if (applied === true || applied === version) {
		return false;
	}
	const data = savedPresets();
	const slots = Object.assign({}, data.slots);
	slots[slotKey] = Object.assign({}, preset);
	game.saveConfig(PRESET_CONFIG_KEY, Object.assign({}, data, { slots }));
	if (presetActive() === slotKey) {
		for (const key of PRESET_TABLES) {
			const value = slots[slotKey][key];
			game.saveConfig(key, value === undefined || value === null ? presetTableDefault(key) : value);
		}
	}
	lib.config[flagKey] = version;
	try {
		game.saveConfig(flagKey, version);
	} catch (error) {}
	return true;
}

export function applyBuiltinPcPreset() {
	return applyBuiltinPreset("pc", BUILTIN_PC_PRESET, BUILTIN_PC_VERSION, FX_CFG.builtinPresetPc);
}

export function applyBuiltinMobilePreset() {
	return applyBuiltinPreset("mobile", BUILTIN_MOBILE_PRESET, BUILTIN_MOBILE_VERSION, FX_CFG.builtinPresetMobile);
}

// 重置当前预设的七张表：
//   电脑版（pc）→ 恢复成内置那套 BUILTIN_PC_PRESET（不会变 1.0）
//   其它可调预设 → 清空（回默认 1.0）
// 同时把该槽也写回（不留旧数据）
export function resetActivePresetTables() {
	const active = presetActive();
	const data = savedPresets();
	const slots = Object.assign({}, data.slots);
	const builtin = builtinPresetData(active);
	if (builtin) {
		slots[active] = Object.assign({}, builtin);
		game.saveConfig(PRESET_CONFIG_KEY, Object.assign({}, data, { slots }));
		for (const key of PRESET_TABLES) {
			const value = slots[active][key];
			game.saveConfig(key, value === undefined || value === null ? presetTableDefault(key) : value);
		}
		return "builtin";
	}
	slots[active] = {};
	game.saveConfig(PRESET_CONFIG_KEY, Object.assign({}, data, { slots }));
	for (const key of PRESET_TABLES) {
		game.saveConfig(key, presetTableDefault(key));
	}
	return "cleared";
}

// 2.0 新默认值的一次性迁移：引擎只在配置键「不存在」时才套 init，
// 所以 1.7 老安装已经把旧默认存进 lib.config 了（仍会是 全量预载 / 不回收 / 优化关 / 帧率不限）。
// 这里只把「值仍等于 1.7 旧默认」的四个键改成 2.0 新默认，用户主动选过的其它值一律不动；只做一次。
const V2_DEFAULT_MIGRATIONS = [
	{ name: "preload", from: ["all"], to: "match" },
	{ name: "idle", from: [false], to: true },
	{ name: "perf", from: [false], to: true },
	{ name: "fpsCap", from: ["off"], to: "f30" },
];

export function migrateV2Defaults() {
	if (lib.config[FX_CFG.v2DefaultsDone]) {
		return false;
	}
	let changed = false;
	for (const item of V2_DEFAULT_MIGRATIONS) {
		const key = FX_CFG[item.name];
		const current = lib.config[key];
		if (current === undefined || !item.from.includes(current)) {
			continue;
		}
		lib.config[key] = item.to;
		try {
			game.saveConfig(key, item.to);
		} catch (error) {}
		changed = true;
	}
	lib.config[FX_CFG.v2DefaultsDone] = true;
	try {
		game.saveConfig(FX_CFG.v2DefaultsDone, true);
	} catch (error) {}
	if (changed) {
		fxInfo("已把仍是 1.7 旧默认的设置项迁到 2.0 新默认（预加载素材 / 贴图闲置释放 / 性能优化 / 特效帧率上限）");
	}
	return changed;
}

export function migrateAnchorOverrides() {
	if (lib.config[FX_CFG.anchorDone]) {
		return false;
	}
	let changed = false;
	const scales = Object.assign({}, savedScales());
	const offsets = Object.assign({}, savedOffsets());
	for (const key of ANCHOR_MEDIA_KEYS) {
		if (key in scales) {
			delete scales[key];
			changed = true;
		}
		if (key in offsets) {
			delete offsets[key];
			changed = true;
		}
	}
	if (changed) {
		game.saveConfig(SCALE_CONFIG_KEY, scales);
		game.saveConfig(OFFSET_CONFIG_KEY, offsets);
	}
	lib.config[FX_CFG.anchorDone] = true;
	try {
		game.saveConfig(FX_CFG.anchorDone, true);
	} catch (error) {}
	return changed;
}

// 音效音量倍率（百分比，默认 100 = 跟随游戏设置）
export function fxSfxScale() {
	return fxNumberConfig(FX_CFG.sfxVolume, 100, 0, 200) / 100;
}

// 胜利语音音量倍率（百分比，默认 100）——与「音效音量」互不影响
export function fxVictoryScale() {
	return fxNumberConfig(FX_CFG.victoryVolume, 100, 0, 200) / 100;
}

// 背景音音量倍率（百分比，默认 100）
export function fxBgmScale() {
	return fxNumberConfig(FX_CFG.bgmVolume, 100, 0, 200) / 100;
}

export function fxIdleEnabled() {
	const value = lib.config[FX_CFG.idle];
	if (value === undefined) {
		return true;
	}
	if (typeof value === "boolean") {
		return value;
	}
	// 兼容旧版存的 "off" / "s60" 字符串
	if (typeof value === "string") {
		return value !== "" && value !== "off";
	}
	return !!value;
}


function savedHolds() {
	const saved = lib.config[FX_CFG.holdMap];
	return saved && typeof saved === "object" ? saved : {};
}

export function holdOverride(mediaKey) {
	const value = savedHolds()[mediaKey];
	const num = Number(value);
	// 与 saveHold 同一个上限（20 秒）：手改配置 / 导入来的极大值不会把对局卡住
	return Number.isFinite(num) && num >= 0 ? Math.min(num, 20) : null;
}

export function saveHold(mediaKey, seconds) {
	if (!presetEditable(mediaKey)) {
		return;
	}
	const map = Object.assign({}, savedHolds());
	if (seconds === null || seconds === undefined) {
		const builtin = builtinResetValue(FX_CFG.holdMap, mediaKey);
		if (builtin !== null) {
			map[mediaKey] = builtin;
		} else {
			delete map[mediaKey];
		}
	} else {
		map[mediaKey] = Math.round(Math.max(0, Math.min(20, seconds)) * 100) / 100;
	}
	game.saveConfig(FX_CFG.holdMap, map);
}

export function effectiveHoldSeconds(mediaKey) {
	const override = holdOverride(mediaKey);
	if (override !== null) {
		return override;
	}
	const conf = FX_MEDIA[mediaKey];
	const duration = conf && typeof conf.duration === "number" ? conf.duration / 1000 : 0;
	// 默认：动画播完前 1 秒就放行（时长短于 1s 的不暂停）
	return Math.max(duration - 1, 0);
}

export function fxIdleMinutes() {
	return fxNumberConfig(FX_CFG.idleMinutes, 5, 1, 120);
}

function fxSkeletonSetCount() {
	const dirs = new Set();
	for (const key of Object.keys(FX_MEDIA)) {
		const conf = FX_MEDIA[key];
		if (conf && conf.dir) {
			dirs.add(conf.dir);
		}
	}
	return Math.max(dirs.size, 1);
}

export function fxKeepLimit() {
	return Math.max(fxSkeletonSetCount() - 1, 1);
}

export function fxKeepCount() {
	return fxNumberConfig(FX_CFG.keep, 3, 1, fxKeepLimit());
}

export function preloadMode() {
	// 手机（touchscreen）固定「仅参战武将」：全量预载解码贴图约 1.7 GB，手机内存扛不住
	const value = lib.config[FX_CFG.preload];
	if (lib.config.touchscreen && value !== false && value !== "off") {
		return "match";
	}
	if (value === false || value === "off") {
		return "off";
	}
	if (value === undefined) {
		// 未设时的默认：仅参战武将（省内存）
		return "match";
	}
	if (value === "all" || value === true) {
		return "all";
	}
	// 其余当作「仅参战武将」
	return "match";
}

export function preloadEnabled() {
	return preloadMode() !== "off";
}

function savedScales() {
	const saved = lib.config[SCALE_CONFIG_KEY];
	return saved && typeof saved === "object" ? saved : {};
}

export function effectiveScale(mediaKey) {
	// 基础值始终取素材自己的（如 smc_jimie_bar 的 scale: 1.3）；只有测试台的覆盖值才走跟随别名
	const conf = FX_MEDIA[mediaKey];
	const base = conf && typeof conf.scale === "number" ? conf.scale : 1;
	const custom = savedScales()[tuningKey(mediaKey)];
	return typeof custom === "number" && custom > 0 ? custom : base;
}

export function saveScale(mediaKey, value) {
	mediaKey = tuningKey(mediaKey);
	if (!presetEditable(mediaKey)) {
		return;
	}
	const map = Object.assign({}, savedScales());
	if (typeof value === "number" && value > 0) {
		map[mediaKey] = Math.round(value * 100) / 100;
	} else {
		const builtin = builtinResetValue(SCALE_CONFIG_KEY, mediaKey);
		if (builtin !== null) {
			map[mediaKey] = builtin;
		} else {
			delete map[mediaKey];
		}
	}
	game.saveConfig(SCALE_CONFIG_KEY, map);
}

const DISABLED_CONFIG_KEY = FX_CFG.disabled;

// 自动熔断禁用（渲染连续出错）：单独一张表，不受「默认」预设锁定影响（默认预设下也生效、也能开回来）
const FAULT_CONFIG_KEY = FX_CFG.faultDisabled;
function savedFaults() {
	const saved = lib.config[FAULT_CONFIG_KEY];
	return Array.isArray(saved) ? saved.slice() : [];
}
export function setMediaFault(mediaKey, faulty) {
	mediaKey = tuningKey(mediaKey);
	const list = savedFaults().filter((key) => key !== mediaKey);
	if (faulty) {
		list.push(mediaKey);
	}
	game.saveConfig(FAULT_CONFIG_KEY, list);
}
export function clearAllMediaFaults() {
	game.saveConfig(FAULT_CONFIG_KEY, []);
}


function savedDisabled() {
	const saved = lib.config[DISABLED_CONFIG_KEY];
	return Array.isArray(saved) ? saved.slice() : [];
}

export function isMediaDisabled(mediaKey) {
	mediaKey = tuningKey(mediaKey);
	return savedDisabled().includes(mediaKey) || savedFaults().includes(mediaKey);
}

export function setMediaDisabled(mediaKey, disabled) {
	// 解除永远允许（渲染熔断的禁用也要能开回来）；「默认」预设的锁定只管「关掉」这一边
	if (!disabled) {
		setMediaFault(mediaKey, false);
	}
	mediaKey = tuningKey(mediaKey);
	if (!presetEditable(mediaKey)) {
		return;
	}
	const list = savedDisabled().filter((key) => key !== mediaKey);
	if (disabled) {
		list.push(mediaKey);
	}
	game.saveConfig(DISABLED_CONFIG_KEY, list);
}

const AUDIO_OFF_KEY = FX_CFG.audioOff;


function savedAudioOff() {
	const saved = lib.config[AUDIO_OFF_KEY];
	return saved && typeof saved === "object" ? saved : {};
}

export function isAudioOff(mediaKey, kind) {
	const conf = FX_MEDIA[mediaKey];
	if (kind === "bgm") {
		if (!conf || !conf.bgm) {
			return true;
		}
		if (lib.config[FX_CFG.muteBgm]) {
			return true;
		}
	} else {
		if (!conf || !conf.audio) {
			return true;
		}
		if (lib.config[FX_CFG.muteSfx]) {
			return true;
		}
	}
	const entry = savedAudioOff()[mediaKey];
	return !!(entry && entry[kind]);
}

export function setAudioOff(mediaKey, kind, off) {
	if (!presetEditable(mediaKey)) {
		return;
	}
	const map = Object.assign({}, savedAudioOff());
	const entry = Object.assign({}, map[mediaKey] || {});
	if (off) {
		entry[kind] = true;
	} else {
		delete entry[kind];
	}
	if (Object.keys(entry).length) {
		map[mediaKey] = entry;
	} else {
		delete map[mediaKey];
	}
	game.saveConfig(AUDIO_OFF_KEY, map);
}

const OFFSET_CONFIG_KEY = FX_CFG.offsetMap;


function savedOffsets() {
	const saved = lib.config[OFFSET_CONFIG_KEY];
	return saved && typeof saved === "object" ? saved : {};
}

export function effectiveOffset(mediaKey, axis) {
	const conf = FX_MEDIA[mediaKey];
	const key = axis === "y" ? "offsetY" : "offsetX";
	const base = conf && typeof conf[key] === "number" ? conf[key] : 0;
	const custom = savedOffsets()[tuningKey(mediaKey)];
	if (custom && typeof custom[axis] === "number") {
		return custom[axis];
	}
	return base;
}

export function saveOffset(mediaKey, axis, value) {
	mediaKey = tuningKey(mediaKey);
	if (!presetEditable(mediaKey)) {
		return;
	}
	const map = Object.assign({}, savedOffsets());
	const current = Object.assign({}, map[mediaKey] || {});
	if (typeof value === "number" && Number.isFinite(value)) {
		current[axis] = Math.round(value * 1000) / 1000;
		map[mediaKey] = current;
	} else {
		const builtin = builtinResetValue(OFFSET_CONFIG_KEY, mediaKey, axis);
		if (builtin !== null) {
			current[axis] = builtin;
			map[mediaKey] = current;
		} else {
			delete current[axis];
			if (Object.keys(current).length) {
				map[mediaKey] = current;
			} else {
				delete map[mediaKey];
			}
		}
	}
	game.saveConfig(OFFSET_CONFIG_KEY, map);
}

// —— 单个素材的层级（z-index）覆盖（测试台「层级」模式用）——
// 不填就用全局「特效层级」预设；填了就在播这个素材时把画布层级换成它
export function layerOverride(mediaKey) {
	mediaKey = tuningKey(mediaKey);
	const map = lib.config[FX_CFG.layerMap];
	const value = map && typeof map === "object" ? map[mediaKey] : undefined;
	return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function saveLayer(mediaKey, value) {
	mediaKey = tuningKey(mediaKey);
	if (!presetEditable(mediaKey)) {
		return;
	}
	const saved = lib.config[FX_CFG.layerMap];
	const map = saved && typeof saved === "object" ? Object.assign({}, saved) : {};
	if (typeof value === "number" && Number.isFinite(value)) {
		map[mediaKey] = Math.round(value);
	} else {
		const builtin = builtinResetValue(FX_CFG.layerMap, mediaKey);
		if (builtin !== null) {
			map[mediaKey] = builtin;
		} else {
			delete map[mediaKey];
		}
	}
	game.saveConfig(FX_CFG.layerMap, map);
}

// —— 单个素材的左右镜像覆盖（测试台「镜像」模式用）——
// 不填就用素材表里写的 flipX
function flipOverride(mediaKey) {
	const map = lib.config[FX_CFG.flipMap];
	const value = map && typeof map === "object" ? map[mediaKey] : undefined;
	return typeof value === "boolean" ? value : null;
}

export function effectiveFlip(mediaKey) {
	const custom = flipOverride(tuningKey(mediaKey));
	if (custom !== null) {
		return custom;
	}
	const conf = FX_MEDIA[mediaKey];
	return !!(conf && conf.flipX);
}

export function saveFlip(mediaKey, value) {
	mediaKey = tuningKey(mediaKey);
	if (!presetEditable(mediaKey)) {
		return;
	}
	const saved = lib.config[FX_CFG.flipMap];
	const map = saved && typeof saved === "object" ? Object.assign({}, saved) : {};
	if (typeof value === "boolean") {
		map[mediaKey] = value;
	} else {
		delete map[mediaKey];
	}
	game.saveConfig(FX_CFG.flipMap, map);
}

// —— 层级覆盖（测试台临时切换）与动画总开关 ——
// 模块导出的绑定对导入方是只读的，修改要走这个 setter（之前直接赋值报了 Assignment to constant variable）
export let zIndexOverride = "";

export function setZIndexOverride(value) {
	zIndexOverride = value ? String(value) : "";
}

export function resolvedZIndex() {
	if (zIndexOverride) {
		return zIndexOverride;
	}
	const value = lib.config[FX_CFG.level];
	return FX_Z_PRESETS[value] || FX_Z_PRESETS.cards;
}

export function fxAnimationAllowed() {
	return !lib.config.low_performance;
}

// 只播我自己的特效：开了以后，规则触发的特效只在触发者是本地玩家时播（默认关）
export function fxSelfOnly() {
	return !!lib.config[FX_CFG.selfOnly];
}

// 全局不透明度倍率（百分比，默认 100 → 1.0；叠在素材自己的 opacity / fadeTo 之上）
// 性能优化开关（设置项「性能优化」，默认开）
export function fxPerfOn() {
	const value = lib.config[FX_CFG.perf];
	return value === undefined ? true : !!value; // 默认开（纯省开销优化）
}

// 原生性能开关（设置项「原生性能」，默认关）
export function fxNativePerfOn() {
	return !!lib.config[FX_CFG.nativePerf];
}

// 精准画布开关（设置项「精准画布」，默认关）：锚点层只用 scissor 画它那块
// 自适应分辨率阈值（ms）：默认 12，6~40
export function fxAutoRatioMs() {
	const value = Number(lib.config[FX_CFG.autoRatioMs]);
	return Number.isFinite(value) && value >= 6 && value <= 40 ? value : 12;
}

export function fxCanvasClipOn() {
	return !!lib.config[FX_CFG.canvasClip];
}

// 同一特效最小间隔（秒）：同一条素材距上次触发不足这个秒数就直接跳过；默认 0 = 不限
export function fxThrottleMs() {
	const value = Number(lib.config[FX_CFG.throttle]);
	return Number.isFinite(value) && value > 0 ? Math.min(value, 60) * 1000 : 0;
}

// 特效帧率上限：两帧之间至少隔多少 ms（0 = 不限）；骨骼画布与进度条覆盖层共用
export function fxFrameIntervalMs() {
	const value = lib.config[FX_CFG.fpsCap];
	// 未设时默认 30（常驻循环层不再按屏幕刷新率空转）；显式选「不限 off」才是 0
	const cap = value === "off" ? 0 : value === "f60" ? 60 : value === "f45" ? 45 : 30;
	return cap > 0 ? 1000 / cap : 0;
}

// 渲染异常自动停用（默认开）：关掉后只记警告、不停用素材
export function fxFaultStopOn() {
	const value = lib.config[FX_CFG.faultStop];
	return value === undefined ? true : !!value;
}

// 渲染异常连续帧数：连续抛错几帧才熔断（默认 3，1~10）
export function fxFaultFrames() {
	const value = Number(lib.config[FX_CFG.faultFrames]);
	return Number.isFinite(value) && value >= 1 && value <= 10 ? Math.round(value) : 3;
}

// 渲染异常间歇警告（默认开）：没到阈值时同一素材每分钟最多留一条警告
export function fxFaultLooseWarnOn() {
	const value = lib.config[FX_CFG.faultLoose];
	return value === undefined ? true : !!value;
}

// —— 暂停状态（页面隐藏 / 窗口失焦）与测试台面板开关 ——
// 隐藏 / 失焦时各帧循环不再往 rAF 排队（回焦再续上）；测试台开着时不被「结算」挡住
const fxPauseFlags = { hidden: false, blur: false };
const fxPauseListeners = new Set();
export function fxSetPauseFlag(name, value) {
	const next = !!value;
	if (!(name in fxPauseFlags) || fxPauseFlags[name] === next) {
		return;
	}
	fxPauseFlags[name] = next;
	for (const fn of Array.from(fxPauseListeners)) {
		try {
			fn();
		} catch (error) {}
	}
}
export function fxPaused() {
	return fxPauseFlags.hidden || fxPauseFlags.blur;
}
export function fxAddPauseListener(fn) {
	if (typeof fn === "function") {
		fxPauseListeners.add(fn);
	}
}
export function fxRemovePauseListener(fn) {
	fxPauseListeners.delete(fn);
}
let fxPanelOpen = false;
export function fxSetPanelOpen(open) {
	fxPanelOpen = !!open;
}
export function fxPanelOpenNow() {
	return fxPanelOpen;
}
// 帧循环要不要暂停：页面隐藏 / 失焦（回焦由监听续上）
export function fxAnimPaused() {
	// 结算后的收尾不走帧循环：src/settle.js 在 game.over 时把循环层撤掉（一次性动画让它自己播完）
	return fxPaused();
}

// 多块画布 / 覆盖层共用一个 rAF 调度
const sharedTicks = new Set();
let sharedRafId = 0;
function sharedTick(time) {
	sharedRafId = 0;
	for (const tick of Array.from(sharedTicks)) {
		if (!sharedTicks.has(tick)) {
			continue;
		}
		try {
			tick(time);
		} catch (error) {
			fxWarn("渲染回调失败：", error);
		}
	}
	if (sharedTicks.size && !sharedRafId) {
		sharedRafId = requestAnimationFrame(sharedTick);
	}
}
export function fxSharedAdd(tick) {
	sharedTicks.add(tick);
	if (!sharedRafId) {
		sharedRafId = requestAnimationFrame(sharedTick);
	}
}
export function fxSharedRemove(tick) {
	sharedTicks.delete(tick);
	if (!sharedTicks.size && sharedRafId) {
		cancelAnimationFrame(sharedRafId);
		sharedRafId = 0;
	}
}

export function fxOpacityScale() {
	return fxNumberConfig(FX_CFG.opacity, 100, 0, 100) / 100;
}

// —— 最近触发记录（排查用）：默认关，跨局保留，只在内存里，最多 20 条 ——
const FX_TRIGGER_LOG_MAX = 20;
export const fxTriggerLog = [];

export function fxTriggerLogEnabled() {
	return !!lib.config[FX_CFG.tuneLog];
}

export function pushTriggerLog(text) {
	if (!fxTriggerLogEnabled() || !text) {
		return false;
	}
	fxTriggerLog.push(String(text));
	while (fxTriggerLog.length > FX_TRIGGER_LOG_MAX) {
		fxTriggerLog.shift();
	}
	return true;
}

// —— 渲染分辨率：选项键 → 倍率（键故意用非数字串，避免 JS 对象把整数键提前排）——
const FX_RATIO_BY_KEY = {
	native: 0,
	r200: 2,
	r175: 1.75,
	r150: 1.5,
	r125: 1.25,
	r100: 1,
	r085: 0.85,
};
