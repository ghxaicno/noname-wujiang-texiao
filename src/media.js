// 武将特效 · 播放入口（playFxLocal / playEffect / holdForFx）+ 素材排序 / 标签 / 指纹 / 本体版本检查 / 缺失报告
import { lib, game, _status } from "../../../noname.js";
import { FX_MEDIA, FX_MEDIA_LABELS, FX_MEDIA_ORDER, FX_MEDIA_GROUPS, FX_ROOT, FX_VERSION } from "./data.js";
import { FX_CFG, isBrowser, isMediaDisabled, effectiveHoldSeconds, fxWarn, fxSelfOnly, fxThrottleMs, pushTriggerLog } from "./settings.js";
import { fxPlayers, fxPlayerFor } from "./spine.js";


export function fxLabel(mediaKey) {
	const label = FX_MEDIA_LABELS[mediaKey] || mediaKey;
	// 跟随层（follow）没有自己的位置/比例，跟着主体走 → 名字后面标一下（它自己那行的位置/尺寸对它是无效的）
	const conf = FX_MEDIA[mediaKey];
	if (conf && conf.follow && FX_MEDIA[conf.follow]) {
		return `${label}（跟随）`;
	}
	return label;
}


export function fxExtrasOf(mediaKey) {
	const conf = FX_MEDIA[mediaKey];
	const raw = conf && conf.extra;
	return Array.isArray(raw) ? raw.filter(Boolean) : typeof raw === "string" ? [raw] : [];
}

// 本地一次性播放（主体 + 叠加层；叠加层可配 delay 依次播放）
// 把「锚点角色」解析成本地的 player 对象：可传 player 对象 / playerid 字符串（联机广播用）/ 空
function resolveAnchorPlayer(anchor) {
	if (!anchor) {
		return null;
	}
	if (typeof anchor === "object") {
		return anchor;
	}
	const id = String(anchor);
	if (game && game.playerMap && game.playerMap[id]) {
		return game.playerMap[id];
	}
	const list = [];
	if (game && Array.isArray(game.players)) {
		list.push(...game.players);
	}
	if (game && game.me) {
		list.push(game.me);
	}
	return list.find((p) => p && p.playerid === id) || null;
}

// 同一特效最小间隔用的时间表（按素材键记上次触发时间）
const fxPlayStamps = new Map();

export function playFxLocal(mediaKey, force, anchor, keepPrevious) {
	// 被关掉的动画在游戏里不播（测试台用 force 仍可预览）
	if (!force && isMediaDisabled(mediaKey)) {
		return;
	}
	// 同一特效最小间隔（设置项，默认 0 = 不拦）：主素材距上次触发不足这个时间就整条跳过（叠加层一起跳）
	// 录像回放里不节流：回放只是照录像重演，被节流跳掉就不是录像里的样子了
	if (!force && !(_status && _status.video)) {
		const throttleMs = fxThrottleMs();
		if (throttleMs > 0) {
			const now = Date.now();
			const stamp = fxPlayStamps.get(mediaKey) || 0;
			if (stamp && now - stamp < throttleMs) {
				pushTriggerLog(`节流跳过 ${mediaKey}（最小间隔 ${Math.round(throttleMs / 100) / 10}s）`);
				return;
			}
			fxPlayStamps.set(mediaKey, now);
		}
	}
	const anchorPlayer = resolveAnchorPlayer(anchor);
	// 按层级选画布：将面下的走低层级画布（两块画布互不影响）
	// keepPrevious：true = 不排队、当场叠上去播（狂骨碎裂要和忠傲失败横幅同时出来）
	fxPlayerFor(mediaKey).play(mediaKey, force, !!keepPrevious, anchorPlayer);
	for (const layer of fxExtrasOf(mediaKey)) {
		const conf = FX_MEDIA[layer];
		const delay = conf && typeof conf.delay === "number" && conf.delay > 0 ? conf.delay * 1000 : 0;
		fxPlayerFor(layer).scheduleLayer(layer, delay, force, anchorPlayer);
	}
}

// 测试台里的「进度条」伪素材键（不是 spine 素材，只用来存调参；实际画在 src/progress.js 的 2D 覆盖层）
// prog_smc / prog_weiyan / prog_caomao = 三条进度条本体
// prog_num_smc / prog_num_caomao = 条顶数字（位置 x/y + 字高倍率）；prog_cm_btn = 曹髦左边四个按钮
export const PROGRESS_KEYS = ["prog_smc", "prog_weiyan", "prog_caomao", "prog_num_smc", "prog_num_caomao", "prog_cm_btn"];

// 全部素材键，**按武将分组排**：先 FX_MEDIA_GROUPS（每组的 keys 就是该武将的顺序，含 prog_* 伪键），
// 再 FX_MEDIA_ORDER 里没归组的，最后是则定义但两边都没列到的
export function fxOrderedKeys() {
	const all = Object.keys(FX_MEDIA);
	const grouped = [];
	for (const group of FX_MEDIA_GROUPS) {
		for (const key of group.keys) {
			if (!grouped.includes(key)) {
				grouped.push(key);
			}
		}
	}
	const rest = FX_MEDIA_ORDER.filter((key) => all.includes(key) && !grouped.includes(key));
	const tail = all.filter((key) => !grouped.includes(key) && !rest.includes(key));
	const out = grouped.concat(rest, tail);
	// 傅底：伪素材键（进度条 / 数字 / 按钮）没归到组里的也要出现，不能默默漏掉
	for (const key of PROGRESS_KEYS) {
		if (!out.includes(key)) {
			out.push(key);
		}
	}
	return out;
}


// —— 本体版本变化提醒：记录上次运行时的 lib.version，变了就提示一次 ——
export function fxEngineVersion() {
	const v1 = lib && lib.version ? String(lib.version) : "";
	const v2 = isBrowser && window.noname_update && window.noname_update.version ? String(window.noname_update.version) : "";
	return (v1 || v2).trim();
}

export function fxCheckEngineVersion() {
	if (!isBrowser) {
		return;
	}
	const current = fxEngineVersion();
	if (!current) {
		return;
	}
	const key = FX_CFG.engineVersion;
	const last = lib.config[key];
	if (last === current) {
		return;
	}
	game.saveConfig(key, current);
	if (!last) {
		return; // 首次只记录，不打扰
	}
	setTimeout(() => {
		try {
			if (typeof window.alert === "function") {
				window.alert(
					`【武将特效】检测到无名杀本体版本变化：\n  之前：${last}\n  现在：${current}\n\n升级本体后若特效失效或报错，通常是引擎接口变动导致。\n可先重新导入本扩展最新版（${FX_VERSION}）；仍报错请把错误信息与上面两个版本号一起反馈。`
				);
			}
		} catch (error) {}
	}, 3000);
}

// —— 素材清单校验：读 assets.manifest.json，算短指纹；缺失素材一次提示 ——
export let assetFingerprint = "";
let fingerprintPromise = null;

const reportedMissing = new Set();

export function fxComputeFingerprint() {
	if (fingerprintPromise) {
		return fingerprintPromise;
	}
	fingerprintPromise = (async () => {
		try {
			const url = `${lib.assetURL}${FX_ROOT}/assets.manifest.json`;
			const response = await fetch(url);
			if (!response.ok) {
				throw new Error(`HTTP ${response.status}`);
			}
			const manifest = await response.json();
			// 版本一致性自检：manifest / info.json 与代码里的 FX_VERSION 不同就警告
			if (manifest && manifest.version && manifest.version !== FX_VERSION) {
				fxWarn(`素材清单版本(${manifest.version}) 与代码版本(${FX_VERSION}) 不一致，可能忘了改 info.json`);
			}
			const files = (manifest && manifest.files) || {};
			const lines = Object.keys(files)
				.sort()
				.map((path) => `${path}:${files[path]}`);
			// FNV-1a 32 位，拼成 8 位十六进制，足够区分版本
			let hash = 0x811c9dc5;
			for (const line of lines) {
				for (let i = 0; i < line.length; i++) {
					hash ^= line.charCodeAt(i);
					hash = (hash * 0x01000193) >>> 0;
				}
			}
			assetFingerprint = hash.toString(16).padStart(8, "0");
		} catch (error) {
			fxWarn("素材清单读取失败（不影响播放，稍后重试）：", error);
			assetFingerprint = "unknown";
			fingerprintPromise = null; // 失败不缓存：下次调用再试一次
		}
		if (isBrowser && window.nnTexFx) {
			window.nnTexFx.fingerprint = assetFingerprint;
		}
		return assetFingerprint;
	})();
	return fingerprintPromise;
}

// 素材加载失败（缺 json/atlas/贴图）时一次性告知，避免“特效静默不播”无人察觉
export function fxReportMissingAssets() {
	if (!isBrowser) {
		return;
	}
	const failed = fxPlayers.flatMap((player) => Array.from(((player && player.failed) || new Map()).keys()));
	const fresh = failed.filter((base) => !reportedMissing.has(base));
	if (!fresh.length) {
		return;
	}
	for (const base of fresh) {
		reportedMissing.add(base);
	}
	const names = fresh.map((base) => String(base).split("/").pop());
	const head = names.slice(0, 5).join("\n");
	const more = names.length > 5 ? `\n…另有 ${names.length - 5} 项` : "";
	if (typeof window.alert === "function") {
		window.alert(`【武将特效】下列素材加载失败，对应特效不会播放：\n${head}${more}\n\n请确认扩展包 animation/ 目录的 .json / .atlas / 贴图完整。`);
	}
	fxWarn("素材加载失败：", names.join(", "));
}

// 广播时函数体只能访问 window，不能引用本模块的闭包变量
export function playEffect(mediaKey, player, anchorPlayer, keepPrevious) {
	if (!mediaKey) {
		return;
	}
	// localOnly 的素材（势赵云框放大 / 框粒子）只给本地玩家播：不是本地玩家的势赵云就不播、也不联机广播
	const fxConf = FX_MEDIA[mediaKey];
	if (fxConf && fxConf.localOnly) {
		if (!isBrowser || !player || player !== game.me) {
			return;
		}
		recordFxVideo(mediaKey, player, anchorPlayer, keepPrevious);
		playFxLocal(mediaKey, false, anchorPlayer, keepPrevious);
		return;
	}
	// extra：同时叠加的附加层（如绝进的黑色条带），后播的绘在上层；支持单个键名或数组
	// 锚点角色（"player" 锚点用）：广播里传 playerid（可序列化），各端本地按 id 找同一个人
	const anchorId = anchorPlayer && anchorPlayer.playerid ? String(anchorPlayer.playerid) : "";
	// 触发者 id：开了「只播我自己的特效」时，各端拿它跟自己的 game.me 比（判断在 playWithExtras 里做）
	const triggerId = player && player.playerid !== undefined && player.playerid !== null ? String(player.playerid) : "";
	game.broadcastAll(
		function (media, anchor, keep, who) {
			if (typeof window !== "undefined" && window.nnTexFx && window.nnTexFx.playWithExtras) {
				window.nnTexFx.playWithExtras(media, false, anchor, keep, who);
			}
		},
		mediaKey,
		anchorId,
		!!keepPrevious,
		triggerId
	);
	// 联机时 broadcastAll 不会在本机执行，这里补一次本地播放（同一套「只播我自己的」判断）
	if (game.online && isBrowser && (!fxSelfOnly() || !triggerId || (game.me && String(game.me.playerid) === triggerId))) {
		playFxLocal(mediaKey, false, anchorId, keepPrevious);
	}
	recordFxVideo(mediaKey, player, anchorPlayer, keepPrevious);
}

// 录像：回放不重跑技能（trigger 的内容不执行），特效得单独记一条视频操作。
// 统一走引擎自带的 "skill" 视频 op（lib.skill.tex_fx_video.video 回调，注册在 extension.js）——
// 没装 / 关了扩展的机器上 lib.skill["tex_fx_video"] 不存在 → videoContent.skill 直接跳过，
// 不会像自定义 op 那样抛 TypeError 把回放中断。
// addVideo 自己在 _status.video / 联机 时直接 return，不会重复记；player 会被引擎换成 dataset.position。
export function recordFxVideoOp(kind, player, payload) {
	if (typeof game.addVideo !== "function") {
		return;
	}
	// "skill" op 要走双参形态（player 能对应上），所以没有玩家对象时拿本地玩家顶
	const host = player || game.me || (game.players && game.players[0]);
	if (!host || !host.dataset) {
		return;
	}
	game.addVideo("skill", host, ["tex_fx_video", [kind].concat(payload || [])]);
}

function recordFxVideo(mediaKey, player, anchorPlayer, keepPrevious) {
	const anchorPos = anchorPlayer && anchorPlayer.dataset && anchorPlayer.dataset.position ? String(anchorPlayer.dataset.position) : "";
	// 第 4 个字段记「触发者是不是本地玩家」——回放里 playerid 变了没法比，「只播我自己的特效」靠这个字段
	const triggerIsMe = !!(player && game.me && String(player.playerid) === String(game.me.playerid));
	recordFxVideoOp("fx", anchorPlayer || player, [mediaKey, anchorPos, !!keepPrevious, triggerIsMe]);
}

// 播放期间让游戏停顿（与官方技能动画一致），时长取素材配置的 duration
export async function holdForFx(mediaKey) {
	const conf = mediaKey ? FX_MEDIA[mediaKey] : null;
	const duration = conf && typeof conf.duration === "number" ? conf.duration : 0;
	if (duration <= 0) {
		return;
	}
	// （speed 只影响动画播放速率，不再参与停顿计算）
	// 优先用测试台给这个素材设的秒数，否则 时长 × 全局倍率
	const holdMs = Math.max(effectiveHoldSeconds(mediaKey) * 1000, 0);
	if (holdMs <= 0) {
		return;
	}
	try {
		// 墙钟等待 + 登记到引擎 pauseManager：不受「游戏速度 / 出牌动画时长」缩放，单机联机一致
		const wait = new Promise((resolve) => setTimeout(resolve, holdMs));
		const pauseManager = _status && _status.pauseManager;
		if (pauseManager && typeof pauseManager.setDelay === "function") {
			await pauseManager.setDelay(wait);
		} else {
			await wait;
		}
	} catch (error) {
		fxWarn("特效等待失败：", mediaKey, error);
	}
}
