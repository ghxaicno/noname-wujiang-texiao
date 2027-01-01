// 武将特效 · 扩展入口（注册规则 / 设置项 / 钩子 / 进度条与常驻层 watcher；precontent 做旧配置迁移、预设初始化、布局切手杀）
import { lib, game, ui } from "../../noname.js";
import { FX_MEDIA, FX_VERSION } from "./src/data.js";
import { FX_CFG, isBrowser, fxWarnings, fxScheduleIdle, fxWarn, fxIdleEnabled, fxIdleMinutes, fxKeepCount, preloadMode, preloadEnabled, fxAnimationAllowed, migrateLegacyMaps, migrateAnchorOverrides, initPresets, applyBuiltinPcPreset, applyBuiltinMobilePreset, isMediaDisabled, setMediaDisabled, fxHandShiftEnabled, fxSelfOnly, fxPerfOn, fxSetPauseFlag, fxPaused, migrateV2Defaults } from "./src/settings.js";
import { stopBgm } from "./src/audio.js";
import { spinePlayer, fxPlayers, fxPlayerFor } from "./src/spine.js";
import { fxExtrasOf, playFxLocal, fxComputeFingerprint, fxCheckEngineVersion, fxReportMissingAssets } from "./src/media.js";
import { closeTestPanel } from "./src/panel.js";
import { showUpdateNotice } from "./src/notice.js";
import { activeRules, ruleSkillId, buildRuleSkill } from "./src/rules.js";
import { FX_CONFIG, fxSettingsHelp } from "./src/configItems.js";
import { installMenuCollapse, uninstallMenuCollapse } from "./src/menuCollapse.js";
import { installVictoryHook, uninstallVictoryHook } from "./src/victory.js";
import { installSettleHook, uninstallSettleHook } from "./src/settle.js";
import { startHandFxWatcher, stopHandFxWatcher } from "./src/handfx.js";
import { startProgressWatcher, stopProgressWatcher, progressHandShift, setSmcLockedReplay, setBarActiveReplay } from "./src/progress.js";
import { startHaloWatcher, stopHaloWatcher, setHaloReplay } from "./src/halo.js";
import { startWuyiIconWatcher, stopWuyiIconWatcher, setWuyiLevelReplay } from "./src/wuyiIcon.js";

export const type = "extension";

const MECHANIC_NAME = "武将特效";
const MECHANIC_DESCRIPTION = "为部分武将的技能补充 Spine 骨骼演出（技能动画、配音、背景音接管），可在扩展设置里逐个预览与微调尺寸。";

// 机制的公开入口；具体注册逻辑在下面的扩展工厂里装配（供 nnkMechanic_tex_.install 调用）
const texApi = {
	install: null,
	reload: null,
};

export const nnkMechanic_tex_ = {
	id: "tex_",
	name: "武将特效",
	kind: "global-rule",
	description: "为部分武将的技能补充 Spine 骨骼演出（技能动画、配音、背景音接管），可在扩展设置里逐个预览与微调尺寸。",
	install() {
		if (typeof texApi.install !== "function") {
			console.warn("[武将特效] 机制尚未装配，install() 已跳过");
			return false;
		}
		return texApi.install();
	},
};

export default function () {
	// 素材表 / 层级预设 / 显示名 / 胜利语音表：src/data.js
	// 配置读写、警告环、空闲调度、预设与覆盖表：src/settings.js

	// —— 防误删：锁定开启时直接屏蔽删除（菜单按钮 + removeExtension 双重拦截）——
	const FX_EXT_NAME = "武将特效";
	let deleteGuardState = null;
	let removeGuardState = null;

	function extLocked() {
		const value = lib.config[FX_CFG.lock];
		return value === undefined ? true : !!value;
	}

	function warnLocked() {
		if (typeof window.alert === "function") {
			window.alert("【武将特效】已锁定，删除已被屏蔽。\n如需删除，请先到 设置 → 扩展 → 武将特效 → 关闭「锁定扩展（防误删）」，再打开一次扩展菜单。");
		}
	}

	// ① 扩展菜单里的「删除此扩展」：锁定时把那一行从页面上隐掉
	// 引擎不支持 hidden 配置，所以在配置项上打个标记，再用 MutationObserver + CSS 隐藏对应的行。
	let deleteGuardObserver = null;
	let deleteGuardScanAt = 0;

	function hardenDeleteRow(force) {
		if (!isBrowser || typeof document === "undefined") {
			return;
		}
		const now = Date.now();
		if (!force && now - deleteGuardScanAt < 250) {
			return;
		}
		deleteGuardScanAt = now;
		try {
			const locked = extLocked();
			for (const row of document.querySelectorAll(".config")) {
				const cfg = row._link && row._link.config;
				if (!cfg || !cfg.__texDeleteItem) {
					continue;
				}
				row.style.display = locked ? "none" : "";
			}
		} catch (error) {
			fxWarn("隐藏删除选项失败：", error);
		}
	}

	function installDeleteGuard() {
		if (!isBrowser) {
			return;
		}
		const menuName = `extension_${FX_EXT_NAME}`;
		const menu = lib && lib.extensionMenu && lib.extensionMenu[menuName];
		const item = menu && menu.delete;
		if (!item || item.__texDeleteGuarded) {
			return;
		}
		item.__texDeleteGuarded = true;
		item.__texDeleteItem = true; // 供 DOM 层识别（get.copy 会一起拷过去）
		const originalOnclick = item.onclick;
		item.onclick = function (...args) {
			if (extLocked()) {
				warnLocked();
				return;
			}
			return originalOnclick.apply(this, args);
		};
		deleteGuardState = { item, originalOnclick };
		hardenDeleteRow(true);
		if (typeof MutationObserver === "function" && !deleteGuardObserver) {
			deleteGuardObserver = new MutationObserver(() => hardenDeleteRow(false));
			deleteGuardObserver.observe(document.body, { childList: true, subtree: true });
		}
	}

	function uninstallDeleteGuard() {
		if (deleteGuardObserver) {
			deleteGuardObserver.disconnect();
			deleteGuardObserver = null;
		}
		if (!deleteGuardState) {
			return;
		}
		try {
			deleteGuardState.item.onclick = deleteGuardState.originalOnclick;
			delete deleteGuardState.item.__texDeleteGuarded;
			delete deleteGuardState.item.__texDeleteItem;
		} catch (error) {}
		deleteGuardState = null;
		hardenDeleteRow(true);
	}

	// ② 底层 game.removeExtension：锁定且不是引擎内部清理（keepFile=true）时拒绝执行
	function installRemoveGuard() {
		if (!isBrowser || typeof game.removeExtension !== "function" || game.removeExtension.__texRemoveGuarded) {
			return;
		}
		const original = game.removeExtension.bind(game);
		const guarded = function (name, keepFile) {
			if (name === FX_EXT_NAME && keepFile !== true && extLocked()) {
				warnLocked();
				return;
			}
			return original(name, keepFile);
		};
		guarded.__texRemoveGuarded = true;
		game.removeExtension = guarded;
		removeGuardState = { original };
	}

	function uninstallRemoveGuard() {
		if (!removeGuardState) {
			return;
		}
		try {
			game.removeExtension = removeGuardState.original;
		} catch (error) {}
		removeGuardState = null;
	}

	// ③ 手牌区让位：把本地手牌区往右挑（宽度 = 进度条现在占的宽度，见 progress.js 的 progressHandShift），
	// 空出来的那条给进度条（贴在将面右缘）；条不显示时自动还原
	// 引擎 long2 布局：`#arena:not(.single-handcard):not(.chess) > #me #handcards1` 是 left:120px / width:calc(100% - 120px)；
	// 本地将面宽正好 120px、手牌区紧贴其右 → 把 left 加 HANDCARDS_SHIFT（width 同步减），右边就空出来了
	const HANDCARDS_SHIFT = 70;
	const HANDCARDS_SHIFT_ID = "texfx-handcards-shift";
	function installHandcardsShift() {
		if (!isBrowser || typeof document === "undefined" || !document.head) {
			return;
		}
		// 设置项「进度条让位」没开 → 不注入（手牌区还原）
		if (!fxHandShiftEnabled()) {
			uninstallHandcardsShift();
			return;
		}
		// 进度条现在在不在、占多宽：都问 progress.js 的 progressHandShift()
		// （势魏延忠傲达成/失败后条消失 → on:false → 手牌区还原；不是那三位 / 条被关 / 特效总开关关 → 也还原）
		const info = progressHandShift();
		if (!info || !info.on) {
			uninstallHandcardsShift();
			return;
		}
		// 让位多少 = 进度条现在实际占的宽度（已叠测试台调好的尺寸/比例/位置）+ 6 余量
		const shift = Math.max(16, Math.round(info.px || HANDCARDS_SHIFT));
		let style = document.getElementById(HANDCARDS_SHIFT_ID);
		if (style && style.__texShift === shift) {
			return;
		}
		if (!style) {
			style = document.createElement("style");
			style.id = HANDCARDS_SHIFT_ID;
			document.head.appendChild(style);
		}
		style.__texShift = shift;
		const left = 120 + shift;
		// 只挪手牌区（武将牌不动）：空出来的 [将面右缘, 手牌区左缘] 那条给进度条（贴着将面右缘）；
		// 「结束回合」那几个按钮（#control，跟手牌区同一个起始 left）也一起挪，不然会被进度条盖住
		style.textContent =
			`html body #arena:not(.single-handcard):not(.chess) > #me #handcards1 {` +
			` left: ${left}px !important; width: calc(100% - ${left}px) !important; }` +
			`html body #arena:not(.single-handcard):not(.chess) > #control {` +
			` left: calc(-150% / 47 + ${left}px) !important; }`;
	}
	let handShiftTimer = null;
	// 每秒对一次设置：菜单里把「手牌区让位」开关改完回到对局，最多 1 秒就生效/还原
	function startHandShiftWatcher() {
		if (!isBrowser) {
			return;
		}
		installHandcardsShift();
		if (handShiftTimer) {
			return;
		}
		// 250ms 对一次（以前 1000ms：选完将后要等一拍，那段手牌区还没让位、进度条位置也会对不上）
		handShiftTimer = setInterval(() => {
			try {
				installHandcardsShift();
			} catch (error) {
				fxWarn("手牌区让位刷新失败：", error);
			}
		}, 250);
	}
	function stopHandShiftWatcher() {
		if (handShiftTimer) {
			clearInterval(handShiftTimer);
			handShiftTimer = null;
		}
		uninstallHandcardsShift();
	}
	function uninstallHandcardsShift() {
		const el = isBrowser && typeof document !== "undefined" ? document.getElementById(HANDCARDS_SHIFT_ID) : null;
		if (el && el.parentNode) {
			el.parentNode.removeChild(el);
		}
	}

	// 页面隐藏 / 窗口失焦 → 特效帧循环暂停（回焦 / 回前台再续上）；监听在 onremove 里拆
	const fxPauseHandlers = { visibility: null, blur: null, focus: null };
	// 记暂停标志；要暂停时直接让两块画布停下并记下暂停起点
	// （隐藏页的 rAF 会被浏览器直接冻结，等 render() 自己去 pauseLoop 可能永远不执行）
	function applyFxPauseFlag(name, value) {
		fxSetPauseFlag(name, value);
		if (!fxPaused()) {
			return;
		}
		for (const player of fxPlayers) {
			try {
				player.pauseLoop();
			} catch (error) {}
		}
	}
	function installFxPauseWatch() {
		if (!isBrowser || typeof document === "undefined" || fxPauseHandlers.visibility) {
			return;
		}
		applyFxPauseFlag("hidden", !!document.hidden);
		fxPauseHandlers.visibility = () => applyFxPauseFlag("hidden", !!document.hidden);
		fxPauseHandlers.blur = () => applyFxPauseFlag("blur", true);
		fxPauseHandlers.focus = () => applyFxPauseFlag("blur", false);
		document.addEventListener("visibilitychange", fxPauseHandlers.visibility);
		window.addEventListener("blur", fxPauseHandlers.blur);
		window.addEventListener("focus", fxPauseHandlers.focus);
	}
	function uninstallFxPauseWatch() {
		if (!isBrowser || typeof document === "undefined") {
			return;
		}
		if (fxPauseHandlers.visibility) {
			document.removeEventListener("visibilitychange", fxPauseHandlers.visibility);
			fxPauseHandlers.visibility = null;
		}
		if (fxPauseHandlers.blur) {
			window.removeEventListener("blur", fxPauseHandlers.blur);
			fxPauseHandlers.blur = null;
		}
		if (fxPauseHandlers.focus) {
			window.removeEventListener("focus", fxPauseHandlers.focus);
			fxPauseHandlers.focus = null;
		}
		fxSetPauseFlag("hidden", false);
		fxSetPauseFlag("blur", false);
	}

	// Spine 播放器（画布 + 骨骼缓存 + 每帧渲染）：src/spine.js
	// 播放入口 / 素材清单指纹 / 缺失素材报告：src/media.js
	// 背景音接管：src/audio.js

	// ===== 6.5 渲染分辨率上限与开局面预加载 =====
	function collectPreloadKeys() {
		// 全部素材模式：不管本局有谁，把 FX_MEDIA 里所有素材（含叠加层）都预热
		if (preloadMode() === "all") {
			const all = new Set(Object.keys(FX_MEDIA));
			for (const key of Array.from(all)) {
				for (const layer of fxExtrasOf(key)) {
					all.add(layer);
				}
			}
			return Array.from(all).filter((key) => FX_MEDIA[key]);
		}
		const chars = new Set();
		const collect = (player) => {
			if (!player) {
				return;
			}
			for (const key of ["name", "name1", "name2"]) {
				if (typeof player[key] === "string" && player[key]) {
					chars.add(player[key]);
				}
			}
		};
		(game.players || []).forEach(collect);
		collect(game.me);
		if (game.me && game.me.next) {
			collect(game.me.next);
		}
		const keys = new Set();
		for (const rule of activeRules()) {
			const list = Array.isArray(rule.char) ? rule.char : rule.char ? [rule.char] : [];
			if (list.length && !list.some((char) => chars.has(char))) {
				continue;
			}
			for (const key of Array.isArray(rule.preload) ? rule.preload : []) {
				keys.add(key);
			}
			if (typeof rule.media === "string") {
				keys.add(rule.media);
			}
		}
		// 叠加层一起预热
		for (const key of Array.from(keys)) {
			for (const layer of fxExtrasOf(key)) {
				keys.add(layer);
			}
		}
		return Array.from(keys).filter((key) => FX_MEDIA[key]);
	}

	let idleTimer = null;

	// 每 15 秒扫一次；只在开了选项时才真正回收
	// —— 缺失素材自动重试：每 20 秒再试一次，连试 3 次仍失败就自动关闭该特效 ——
	const MISSING_RETRY_MS = 20000;
	const MISSING_RETRY_MAX = 3;
	const missingAttempts = new Map();
	let missingRetryTimer = null;
	function retryMissingAssets() {
		if (!fxPlayers.some((player) => player.failed && player.failed.size && typeof player.assetBase === "function")) {
			return;
		}
		if (!spinePlayer.retryInfo) {
			spinePlayer.retryInfo = { attempts: 0, lastAt: 0, keys: [] };
		}
		for (const mediaKey of Object.keys(FX_MEDIA)) {
			const conf = FX_MEDIA[mediaKey];
			if (!conf) {
				continue;
			}
			const player = fxPlayerFor(mediaKey);
			const base = player.assetBase(conf);
			if (!base || !player.failed.has(base)) {
				continue;
			}
			const tries = missingAttempts.get(mediaKey) || 0;
			if (tries >= MISSING_RETRY_MAX) {
				missingAttempts.delete(mediaKey);
				if (!isMediaDisabled(mediaKey)) {
					setMediaDisabled(mediaKey, true);
					fxWarn("素材连续 3 次加载失败，已自动关闭该特效：", mediaKey);
				}
				continue;
			}
			missingAttempts.set(mediaKey, tries + 1);
			player.failed.delete(base); // 解除 30 秒冷却，立刻重试
			player.preload(mediaKey, (ok) => {
				if (ok) {
					missingAttempts.delete(mediaKey);
				}
			});
			spinePlayer.retryInfo.attempts += 1;
			spinePlayer.retryInfo.lastAt = Date.now();
			spinePlayer.retryInfo.keys = [String(mediaKey)];
		}
	}
	function startMissingRetry() {
		if (!isBrowser || missingRetryTimer) {
			return;
		}
		missingRetryTimer = setInterval(() => {
			try {
				retryMissingAssets();
				fxReportMissingAssets(); // 迟到的缺失也弹一次提醒（内部去重，不会刷屏）
			} catch (error) {
				fxWarn("缺失素材重试失败：", error);
			}
		}, MISSING_RETRY_MS);
	}

	function startIdleSweeper() {
		if (!isBrowser || idleTimer) {
			return;
		}
		idleTimer = setInterval(() => {
			try {
				if (!fxIdleEnabled()) {
					return;
				}
				// 先按保留套数封顶，再按闲置时长回收（两块画布各自的贴图缓存）
				for (const player of fxPlayers) {
					player.trimToKeep(fxKeepCount());
					player.releaseIdle(fxIdleMinutes() * 60000);
				}
			} catch (error) {
				fxWarn("闲置素材回收失败：", error);
			}
		}, 15000);
	}

	// 预加载模式：扩展设置里的「预加载素材」= off / match（默认）/ all


	// 逐个预载（带间隔，避免一口气读完磁盘/显存）
	let preloadQueueRunning = false;
	const PRELOAD_BATCH = 2;
	function queuePreload(keys) {
		if (preloadQueueRunning) {
			return false;
		}
		preloadQueueRunning = true;
		const total = keys.length;
		spinePlayer.preloadProgress = { total, done: 0, running: true };
		let index = 0;
		const step = () => {
			if (index >= total) {
				preloadQueueRunning = false;
				spinePlayer.preloadProgress = { total, done: total, running: false };
				return;
			}
			const batchSize = fxPerfOn() ? 1 : PRELOAD_BATCH;
			const batch = keys.slice(index, index + batchSize);
			index += batch.length;
			let pending = batch.length;
			const finishOne = () => {
				pending--;
				if (pending > 0) {
					return;
				}
				if (spinePlayer.preloadProgress) {
					spinePlayer.preloadProgress.done = Math.min(index, total);
				}
				fxScheduleIdle(step, 120);
			};
			for (const key of batch) {
				fxPlayerFor(key).preload(key, finishOne);
			}
		};
		// 提前开始：不再等 400ms，预载越早完成首次越不卡
		setTimeout(step, 0);
		return true;
	}

	// 参战武将变化（每局开局）时重算需要预载的素材，已加载过的会直接跳过
	let preloadSignature = "";
	let preloadTimer = null;
	function startPreloadWatcher() {
		if (!isBrowser || preloadTimer) {
			return;
		}
		preloadTimer = setInterval(() => {
			if (preloadEnabled()) {
				preloadEffects();
			}
		}, 2000);
		preloadEffects();
	}

	// 检查一次当前对局需要的素材，签名未变则跳过
	function preloadEffects() {
		if (!isBrowser || !preloadEnabled() || !fxAnimationAllowed()) {
			return;
		}
		const keys = collectPreloadKeys();
		if (!keys.length) {
			return;
		}
		const signature = keys.slice().sort().join(",");
		if (signature === preloadSignature) {
			return;
		}
		// 只有真正入队了才记签名，否则下一 tick 会误判为「已预载」而跳过
		if (queuePreload(keys)) {
			preloadSignature = signature;
		}
	}

	// 素材覆盖（尺寸 / 位置 / 比例 / 层级 / 镜像 / 开关 / 音频 / 暂停）在 src/settings.js，测试台在 src/panel.js

	const installed = [];

	function uninstallRule(id) {
		try {
			game.removeGlobalSkill(id);
		} catch (error) {
			console.warn("[武将特效] 撤下全局规则失败：", id, error);
		}
		if (lib.skill.global && typeof lib.skill.global.remove === "function") {
			lib.skill.global.remove(id);
		}
		delete lib.skill[id];
		delete lib.translate[id];
		delete lib.translate[`${id}_info`];
	}

	// 先把要装的规则全部构造出来（只构造、不写 lib）：单条抛错返回 null，调用方据此保留旧规则
	// replacing = true 时，只允许替换「我们自己装上去的 id」（installed 里那些）——
	// 跟引擎 / 其它扩展重名的技能不抢（不然保存一次规则表就把人家覆盖/卸载时删掉）
	function buildRulePlan(replacing) {
		const plan = [];
		const planned = new Set();
		const own = new Set(installed);
		try {
			for (const rule of activeRules()) {
				if (!rule) {
					continue;
				}
				// media 可能是字符串键或 (event, player) => 键名；只能校验字符串形式
				if (typeof rule.media === "string" && !FX_MEDIA[rule.media]) {
					fxWarn("规则引用了未配置的素材：", ruleSkillId(rule), rule.media);
					continue;
				}
				const id = ruleSkillId(rule);
				if (planned.has(id)) {
					continue;
				}
				if (lib.skill[id] && !(replacing && own.has(id))) {
					continue;
				}
				plan.push({ id, skill: buildRuleSkill(rule) });
				planned.add(id);
			}
		} catch (error) {
			fxWarn("规则构造失败，保留原规则不动：", error);
			return null;
		}
		return plan;
	}
	function applyRulePlan(plan) {
		const created = [];
		try {
			for (const entry of plan) {
				// 打个标记：规则表校验时靠它认出「这是本扩展自己的规则技能」，不算重名
				entry.skill.__texfx = true;
				lib.skill[entry.id] = entry.skill;
				lib.translate[entry.id] = MECHANIC_NAME;
				lib.translate[`${entry.id}_info`] = MECHANIC_DESCRIPTION;
				created.push(entry.id);
				if (!game.addGlobalSkill(entry.id)) {
					fxWarn("注册全局规则技能失败：", entry.id);
				}
			}
		} catch (error) {
			fxWarn("安装全局规则失败：", error);
			for (const id of created) {
				uninstallRule(id);
			}
			return false;
		}
		installed.push(...created);
		return true;
	}
	texApi.install = function () {
		if (installed.length) {
			return true;
		}
		const plan = buildRulePlan(false);
		if (!plan) {
			return false;
		}
		return applyRulePlan(plan);
	};
	// 外部规则表在测试台里改完 → 按新表重装一遍（立刻生效）：
	// 先把新规则全部构造好（构造失败则旧规则原样保留、不会先拆再报错）
	texApi.reload = function () {
		const plan = buildRulePlan(true);
		if (!plan) {
			return false;
		}
		for (const id of installed.splice(0)) {
			uninstallRule(id);
		}
		return applyRulePlan(plan);
	};

	return {
		name: "武将特效",
		editable: false,
		connect: false,
		content(config, pack) {},
		precontent() {
			// 把早先的覆盖表配置搬到 texfx_ 前缀（导入新版本不再被清）
			try {
				migrateLegacyMaps();
			} catch (error) {
				fxWarn("旧配置迁移失败：", error);
			}
			// 锚点自适应改版：把三条锚点素材的旧尺寸/位置覆盖清掉（只做一次）
			try {
				migrateAnchorOverrides();
			} catch (error) {
				fxWarn("锚点配置迁移失败：", error);
			}
			// 2.0 新默认值：老安装里仍等于 1.7 旧默认的四个键改成新默认（只迁一次；用户主动选过的其它值不动）
			try {
				migrateV2Defaults();
			} catch (error) {
				fxWarn("2.0 默认值迁移失败：", error);
			}
			// 六套参数预设：初始化/迁移（老设备把当前参数挪进自定义1）+ 内置的电脑版 / 手机版预设落槽；1.5 起新素材直接加进 data.js 的 FX_MEDIA 即可
			try {
				initPresets();
				// 内置预设（src/presets.js）：版本号变了或初次才落一次
				applyBuiltinPcPreset();
				applyBuiltinMobilePreset();
			} catch (error) {
				fxWarn("预设初始化失败：", error);
			}
			// 主人要求：加载扩展时把无名杀的界面布局默认切成「手杀」（layout = long2）
			try {
				if (lib.config.layout !== "long2") {
					if (ui && ui.arena && lib.init && typeof lib.init.layout === "function") {
						lib.init.layout("long2");
					} else {
						game.saveConfig("layout", "long2");
					}
				}
			} catch (error) {
				try {
					game.saveConfig("layout", "long2");
				} catch (error2) {}
			}
			if (isBrowser) {
				window.nnTexFx = {
					media: FX_MEDIA,
					version: FX_VERSION,
					// 素材清单指纹（首次计算完成后才有值）
					fingerprint: "",
					warnings() {
						return fxWarnings.slice();
					},
					missing() {
						return fxPlayers.reduce((sum, player) => sum + (((player && player.failed) || new Map()).size), 0);
					},
					play(mediaKey) {
						fxPlayerFor(mediaKey).play(mediaKey);
					},
					// 主体 + 叠加层（含 delay 序列），游戏内与测试台统一走这个
					// triggerId：「只播我自己的特效」开着时，只播触发者是本地玩家的那条（force = 测试台预览，不看这个）
					playWithExtras(mediaKey, force, anchor, keepPrevious, triggerId) {
						if (!force && fxSelfOnly() && triggerId && !(game.me && String(game.me.playerid) === String(triggerId))) {
							return;
						}
						playFxLocal(mediaKey, force, anchor, keepPrevious);
					},
					stop() {
						for (const player of fxPlayers) {
							player.stop();
						}
					},
					stopBgm() {
						stopBgm();
					},
					// 外部规则表改完重新装配规则技（测试台「保存规则表」调它）
					reloadRules() {
						return typeof texApi.reload === "function" ? !!texApi.reload() : false;
					},
				};
			}
			// —— 录像回放 ——
			// 新录像：所有特效回放都走引擎自带的 "skill" 视频 op（lib.skill.tex_fx_video.video 回调）—
			// 没装 / 关了扩展的机器上 lib.skill["tex_fx_video"] 不存在 → videoContent.skill 直接跳过，不会报错中断回放。
			// 老录像（1.7.202612271250 起那几版）用的是自定义 op（nnTexFx 等）→ 下面照旧注册，兼容旧录像。
			const vcList = (a, b) => (Array.isArray(b) ? b : Array.isArray(a) ? a : null);
			const vcBool = (a, b) => (Array.isArray(b) ? !!b[0] : !!a);
			const fxReplay = {
				// 一次性特效：[mediaKey, anchorPos, keepPrevious, triggerIsMe]
				fx(list) {
					const key = list && list[0];
					if (!key || !FX_MEDIA[key]) {
						return;
					}
					// 「只播我自己的特效」：回放里 playerid 变了没法比，用录下的 triggerIsMe
					if (fxSelfOnly() && list[3] === false) {
						return;
					}
					// anchorPos 是 dataset.position，resolveAnchorPlayer 里 game.playerMap[pos] 能取回回放的人
					playFxLocal(key, false, list[1] || null, !!list[2]);
				},
				// 常驻层的挂 / 撤：[mediaKey, on, anchorPos]（on → 排队播；off → 该 key 的节点标 fxDone）
				layer(list) {
					const key = list && list[0];
					if (!key || !FX_MEDIA[key]) {
						return;
					}
					if (list[1]) {
						// 回放里跟正常玩一样排队（keepPrevious = false）
						playFxLocal(key, false, list[2] || null, false);
						return;
					}
					for (const player of fxPlayers) {
						for (const node of player.nodes || []) {
							if (node && node.key === key && node.skeleton) {
								node.skeleton.fxDone = true;
							}
						}
					}
				},
				halo(list) {
					setHaloReplay(!!list[0]);
				},
				smcLocked(list) {
					setSmcLockedReplay(!!list[0]);
				},
				barActive(list) {
					setBarActiveReplay(list[0], !!list[1]);
				},
				wuyiLevel(list) {
					setWuyiLevelReplay(Number(list[0]) || 0);
				},
			};
			try {
				lib.skill.tex_fx_video = {
					charlotte: true,
					silent: true,
					video(player, payload) {
						try {
							const kind = Array.isArray(payload) ? payload[0] : "";
							const handler = fxReplay[kind];
							if (handler) {
								handler(payload.slice(1));
							}
						} catch (error) {
							fxWarn("录像特效回放失败：", error);
						}
					},
				};
			} catch (error) {}
			if (game.videoContent) {
				// 旧录像的自定义 op（保留兼容）
				game.videoContent.nnTexFx = (arg1, arg2) => {
					const list = vcList(arg1, arg2);
					if (list) {
						fxReplay.fx(list);
					}
				};
				game.videoContent.nnTexFxLayer = (arg1, arg2) => {
					const list = vcList(arg1, arg2);
					if (list) {
						fxReplay.layer(list);
					}
				};
				game.videoContent.nnTexHalo = (arg1, arg2) => fxReplay.halo([vcBool(arg1, arg2)]);
				game.videoContent.nnTexSmcLocked = (arg1, arg2) => fxReplay.smcLocked([vcBool(arg1, arg2)]);
				game.videoContent.nnTexBarActive = (arg1, arg2) => {
					const list = vcList(arg1, arg2);
					if (list) {
						fxReplay.barActive(list);
					}
				};
				game.videoContent.nnTexWuyiLevel = (arg1, arg2) => fxReplay.wuyiLevel([Array.isArray(arg2) ? arg2[0] : arg1]);
			}
			nnkMechanic_tex_.install();
			// 空闲时提前把 spine 运行时 + WebGL 上下文准备好，消除首播卡顿
			fxScheduleIdle(() => {
				for (const player of fxPlayers) {
					player.warmUp();
				}
			}, 1200);
			// 页面隐藏 / 失焦 → 特效帧循环暂停（回焦再续）
			try {
				installFxPauseWatch();
			} catch (error) {
				fxWarn("帧循环暂停监听失败：", error);
			}
			// 结算收尾（先装）：game.over 时撤掉光环 / 徽记 / 循环层，交还本体 BGM
			try {
				installSettleHook();
			} catch (error) {
				fxWarn("结算收尾初始化失败：", error);
			}
			// 防误删：锁定后隐藏删除选项 + 拦截 removeExtension（失败不影响扩展其他功能）
			try {
				installDeleteGuard();
				installRemoveGuard();
				// 设置项：除「特效」外五组默认收起（安全 / 性能 / 预载与内存 / 声音 / 排查（高级）），点标题展开
				installMenuCollapse();
			} catch (error) {
				fxWarn("防误删初始化失败：", error);
			}
			// 胜利语音：钩住 game.over（失败不影响其他功能）
			try {
				installVictoryHook();
			} catch (error) {
				fxWarn("胜利语音初始化失败：", error);
			}
		},
		arenaReady() {
			// 手牌区让位（由设置项「手牌区让位」控制，开了才注入）：每秒对一次设置
			try {
				startHandShiftWatcher();
			} catch (error) {
				fxWarn("手牌区让位初始化失败：", error);
			}
			// 开局后按参战武将预热特效素材（只影响首次触发的流畅度，不改玩法）
			// 开局先把运行时/上下文热起来（首播不再临时编译着色器）
			for (const player of fxPlayers) {
				player.warmUp();
				player.resumeLoop();
			}
			startPreloadWatcher();
			startIdleSweeper();
			startMissingRetry();
			// 势赵云（武翊集齐 4 个基本牌名）：手牌区龙鳞 + 武将框框粒子（handfx 轮询）
			try {
				startHandFxWatcher();
			} catch (error) {
				fxWarn("手牌区特效初始化失败：", error);
			}
			// 进度条（只本地玩家）：神马超 霆竖条 / 势魏延 壮誓双列 / 曹髦 道心剑形条
			try {
				startProgressWatcher();
			} catch (error) {
				fxWarn("进度条初始化失败：", error);
			}
			// 向死存魏光环（手杀曹髦 决进后挂在本地武将牌上方）
			try {
				startHaloWatcher();
			} catch (error) {
				fxWarn("光环初始化失败：", error);
			}
			// 势赵云「武翊」阶段徽记（壹/贰/叁/肆）：本地玩家武将牌右上角
			try {
				startWuyiIconWatcher();
			} catch (error) {
				fxWarn("武翊徽记初始化失败：", error);
			}
			showUpdateNotice();
			// 素材清单指纹（异步，失败不影响播放）+ 延迟检查缺失素材
			fxComputeFingerprint();
			setTimeout(fxReportMissingAssets, 8000);
			// 记录/比对本体版本，变化时提醒（防本体升级后报错摸不着头）
			fxCheckEngineVersion();
			// 菜单可能在此之后才重建，再补一次防误删钩子
			try {
				installDeleteGuard();
				installRemoveGuard();
				installMenuCollapse();
			} catch (error) {
				fxWarn("防误删初始化失败：", error);
			}
		},
		onremove() {
			try {
				uninstallDeleteGuard();
				uninstallRemoveGuard();
				uninstallMenuCollapse();
				uninstallVictoryHook(); // 先拆后装的胜利钩，再拆结算钩（两层包装反序还原）
				uninstallSettleHook();
				uninstallFxPauseWatch();
				stopHandShiftWatcher();
				stopHandFxWatcher();
				stopProgressWatcher();
				stopHaloWatcher();
				stopWuyiIconWatcher();
			} catch (error) {
				fxWarn("卸载清理失败：", error);
			}
			closeTestPanel();
			for (const id of installed.splice(0)) {
				uninstallRule(id);
			}
			stopBgm();
			if (preloadTimer) {
				clearInterval(preloadTimer);
				preloadTimer = null;
			}
			if (idleTimer) {
				clearInterval(idleTimer);
				idleTimer = null;
			}
			if (missingRetryTimer) {
				clearInterval(missingRetryTimer);
				missingRetryTimer = null;
			}
			for (const player of fxPlayers) {
				player.dispose();
			}
			if (isBrowser && window.nnTexFx) {
				delete window.nnTexFx;
			}
		},
		/*
		 * 对外设置项（顺序 = 界面顺序，用 clear 行做分组标题）：
		 *   [安全] 锁定扩展      锁定时隐藏「删除此扩展」并拦截 removeExtension
		 *   [特效] 特效测试台    调参面板（尺寸/位置/比例/层级/镜像 + 开关/音频/暂停/胜利；按武将分组；进度条也可调）
		 *         特效层级      画布 z-index 预设（对应游戏内实测层值）
		 *   [性能] 渲染分辨率    像素密度上限：原生 → 最省 7 档
		 *         预加载素材    开局预热：全部素材 / 仅参战武将 / 关闭
		 *         贴图闲置释放  总开关；开了才启用下面两项
		 *         闲置时间      分钟输入框（1~120，默认 5）
		 *         保留套数      套数输入框（1 ~ 素材套数-1，默认 3）
		 *   [声音] 静音动画音效  只关技能动画音效（不影响本体 BGM，也不影响胜利语音）
		 *         静音背景音    全局关闭背景音接管
		 *         静音胜利语音  胜利后不播专属胜利语音（与静音动画音效互不影响）
		 *         音效音量      技能动画音效倍率（0~200%）
		 *         胜利语音音量  胜利语音倍率（0~200%，不跟音效音量联动）
		 *         背景音音量    背景音接管倍率（0~200%）
		 */
		config: FX_CONFIG,
		help: {
			武将特效:
				"<div style='line-height:1.75;font-size:13px'>" +
				"<div style='font-size:15px;font-weight:bold;color:#ffd76e;margin-bottom:6px'>武将特效 · 使用说明</div>" +
				"<div><b>是什么</b>：给部分武将的技能补 Spine 骨骼演出 / 配音 / 背景音接管，另有三根手杀式进度条（只显本地玩家）。素材来自三国杀移动版，仅限个人学习与欣赏。</div>" +
				"<div style='margin-top:6px'><b>已支持武将</b>（每位具体有哪些特效，可在测试台按武将筛选逐个试看）：</div>" +
				"<div>· <b>势周瑜</b>：亮剑、雄姿火 / 水（含三段 BGM）、雄姿艺术字（金 / 红 / 蓝）、技能名特效（炽沄 / 焚涛 / 焰洄，水=蓝·火=红）</div>" +
				"<div>· <b>势魏延</b>：壮誓横幅、忠傲成功 / 失败、狂骨艺术字（使命成功后常驻）、狂骨发动（成功后随机 3 选 1）、壮誓双列进度条、狂骨碎裂</div>" +
				"<div>· <b>手杀曹髦</b>：决进、阵亡、道心剑形进度条、向死存魏光环（武将牌上方，点一下看说明）</div>" +
				"<div>· <b>玄司马昭</b>：昭凶　· <b>势太史慈</b>：振锋四种将面横幅　· <b>谋关羽</b>：武圣横幅</div>" +
				"<div>· <b>势赵云</b>（本体 pot_zhaoyun）：武翊【杀】三配色（普通 / 雷 / 火）、【闪】、手牌区龙鳞、框放大 / 框粒子</div>" +
				"<div>· <b>手杀神马超</b>：寂灭、霆威·铁索连环、驭雳·免伤 / 雷杀受击、霆满格·寂灭光柱</div>" +
				"<div>· <b>手杀神姜维</b>：神霈、回天、回天死亡</div>" +
				"<div>· <b>谋吕布</b>（sb_lvbu）：无双（② 的 +1 加伤吃上且没被减掉时，敌方受到伤害那一下播）</div>" +
				"<div>· <b>胜利语音</b>：对局胜利后按「武将 + 已发动形态」播一条（势周瑜 / 势魏延 / 势太史慈 / 手杀曹髦 / 玄司马昭 / 势赵云 / 手杀神马超 / 手杀神姜维 / 谋吕布）</div>" +
				"<div style='margin-top:6px'><b>测试台</b>：设置 → 扩展 → 武将特效 → 特效测试台（再点一次关闭）。上面两排按钮：调参〔尺寸 / 位置 / 比例 / 层级 / 镜像〕、其它〔开关 / 音频 / 暂停 / 胜利〕；下面可按武将筛选、搜索、分页，还有六套预设与配置导出 / 导入。</div>" +
				"<div style='margin-top:6px'><b>调参怎么用</b>：点素材名试看 → 点 ± 微调（改动立刻存进当前预设）→ 想改回就点「重置」；「位置」模式还能按住锚点框拖（只有有锚点的素材，全屏的用按钮）或键盘 ←→↑↓ 微调；只有「默认」（基准）改不动，电脑版 / 手机版 / 自定义1~3 都能直接调（电脑版 / 手机版 里点【重置】是还原成内置参数）。</div>" +
				"<div style='margin-top:6px'><b>设置项</b>（除「特效」外五组默认收起：安全 / 性能 / 预载与内存 / 声音 / 排查（高级），点分组标题展开；每项的详细说明都在本页最后「设置项说明」那一节）：锁定扩展（防误删）、分组：安全（锁定扩展）、特效（启用特效总开关、特效测试台、只播我自己的特效、同一特效最小间隔、特效层级、全局不透明度、进度条让位）、性能（性能优化、原生性能、自适应分辨率阈值、渲染分辨率、特效帧率上限、精准画布）、预载与内存（预加载素材、贴图闲置释放 + 闲置时间 / 保留套数）、声音（三个静音开关 + 音效 / 胜利语音 / 背景音音量）、排查（高级）（记录最近触发、渲染异常自动停用 / 连续帧数 / 间歇警告）。</div>" +
				"<div style='margin-top:6px'><b>三根进度条</b>：手杀神马超（霆竖条）、势魏延（壮誓双列）、手杀曹髦（道心剑形条），只显本地玩家；“进度条让位”开 → 贴将面右缘并让手牌区挪位，关 → 手牌区最右端上方。</div>" +
				"<div style='margin-top:6px'><b>常见问题</b></div>" +
				"<div>· 特效不播：看测试台底部“缺失”是不是 0（非 0 就重装完整包）；再看“预设”是不是“默认”（基准全是 1.0）。</div>" +
				"<div>· 画面卡：设置里把“渲染分辨率”调到“推荐 1.5”，并确认“预加载素材”是「仅参战武将」（默认）；“全部素材”会一次解码约 1.7 GB 贴图。</div>" +
				"<div>· 想关掉某一条：测试台 → 开关 → 点该条的“启用中”变“已关闭”（游戏内不再播，测试台仍可预览）。</div>" +
				"<div>· 想关闭音效：设置里的“静音动画音效 / 静音背景音 / 静音胜利语音”，或测试台 → 音频 → 逐条开关（接管的背景音会在阵亡 / 对局结束 / 关总开关 / 开静音时交还本体）。</div>" +
				"<div>· 素材没播又不知道卡在哪：设置里打开“记录最近触发”，测试台底部会显示最近一次触发；再点“诊断”把版本 / 指纹 / 缺失 / 警告 / 最近触发一起复制出来。</div>" +
				"<div>· 删除扩展：先在设置里关掉“锁定扩展（防误删）”，重开扩展菜单才会出现删除按钮。</div>" +
				fxSettingsHelp() +
				"</div>",
		},
		package: {
			character: {
				character: {},
				translate: {},
			},
			card: {
				card: {},
				translate: {},
				list: [],
			},
			skill: {
				skill: {},
				translate: {},
			},
			author: "无名",
			version: FX_VERSION,
			intro: "<b style='color:#ffd76e'>【素材来源】</b>三国杀移动版（版权归官方，仅限个人学习与欣赏，勿商用或二次分发）<br><b style='color:#ffd76e'>【内容】</b>给 10 位武将的技能补 Spine 骨骼演出 / 配音 / 背景音接管，另有三根手杀式进度条（只显本地玩家）<br><b style='color:#ffd76e'>【已支持】</b>势周瑜 / 势魏延 / 手杀曹髦 / 玄司马昭 / 势太史慈 / 势赵云 / 手杀神马超 / 手杀神姜维 / 谋关羽 / 谋吕布<br><b style='color:#74c0fc'>【详细说明】</b>主菜单 → 其它 → 帮助 → 「武将特效」：每位武将有哪些特效、测试台怎么用、设置项、进度条、常见问题都在那一页<br><b style='color:#adb5bd'>【适配】</b>无名杀本体 1.11.6~1.11.7",
		},
	};
}
