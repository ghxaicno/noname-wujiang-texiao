// 武将特效 · 常驻轮询（600ms）：势赵云手牌区龙鳞 / 框粒子；手杀神马超·霆威定格单帧（按条件挂/撤循环层，两块画布都找）
// 这个 600ms 心跳也兼着调 wuyiIcon.js 的 refreshWuyiIconNow()（武翊徽记不再自己开定时器），以及回放退出时的兜底清理
import { game, _status } from "../../../noname.js";
import { isBrowser, fxWarn, fxFxEnabled, fxAnimationAllowed, isMediaDisabled } from "./settings.js";
import { fxPlayers, fxPlayerFor } from "./spine.js";
import { FX_SMC_FULL } from "./data.js";
import { recordFxVideoOp } from "./media.js";
import { setHaloReplay } from "./halo.js";
import { setSmcLockedReplay, setBarActiveReplay } from "./progress.js";
import { refreshWuyiIconNow, setWuyiLevelReplay } from "./wuyiIcon.js";

// 本体版势赵云（武翊 potwuyi）
const HAND_CHAR = "pot_zhaoyun";
// 武翊记录的「已用基本牌名」存在 player.storage.potwuyi（数组）
const HAND_STORAGE = "potwuyi";
// 集齐 4 个基本牌名才挂手牌区特效
const HAND_NEED = 4;
const HAND_MEDIA = "szy_hand";
// 武翊四档击杀后，武将框上常驻的粒子
const FRAME_MEDIA = "szy_frame_particle";

// —— 势周瑜「雄姿」艺术字（常驻贴图，只本地玩家）：金 = 还没发动雄姿 / 红 = 火（选项一）/ 蓝 = 水（选项二）——
const XZ_CHAR = "pot_zhouyu";
const XZ_MEDIA_GOLD = "szy_xiongzi_gold";
const XZ_MEDIA_FIRE = "szy_xiongzi_fire";
const XZ_MEDIA_WATER = "szy_xiongzi_water";
const XZ_KEYS = [XZ_MEDIA_GOLD, XZ_MEDIA_FIRE, XZ_MEDIA_WATER];

// —— 势魏延「狂骨」艺术字（只本地玩家）：忠傲使命成功后先播显现段（play1），再接常驻循环（play2）——
const KGG_CHAR = "pot_weiyan";
const KGG_MEDIA_IN = "wy_kuanggu_in";
const KGG_MEDIA_HOLD = "wy_kuanggu_hold";
// 忠傲成功时的全屏横幅（在主画布上，会把低层级画布上的字盖住）——它播完再开始显现段
const KGG_BANNER = "wy_zhongao_achieve";
// play1 共 4 秒，提前 0.2 秒接常驻，不留空档
const KGG_INTRO_MS = 3800;
// 忠傲横幅（wy_zhongao_achieve）时长（毫秒）：等它播完再开始显现段
const KGG_BANNER_MS = 4000;

// —— 手杀神马超：寂灭光柱一直浮在「霓」进度条上（loop；位置由 progress.js 的 progressBarBox 算）——
const SMC_CHAR = "mb_shen_machao";
const SMC_JIMIE_BAR = "smc_jimie_bar";
// 「霓」满格的格数（与进度条共用一份，见 src/data.js 的 FX_SMC_FULL）：满格之后才出寂灭光柱

let watchTimer = null;
// 势魏延狂骨字：显现段开始的时间戳（0 = 还没开始）
let kuangguSince = 0;
// 第一次看到「使命成功」标记（storage.potkuanggu）的时间戳（0 = 还没成功）
let kuangguReadyAt = 0;

// —— 霆威·定格单帧：记录当前被霆威横置的目标（rules 触发时调 setTingweiHold），由 500ms 轮询挂/撤 ——
const HOLD_MEDIA = "smc_tingwei_hold";
let holdTarget = null;
let holdSince = 0;
let holdDelayTimer = null;

export function setTingweiHold(player) {
	holdTarget = player || null;
	holdSince = Date.now();
	// 不等 500ms 轮询：play1 快播完（≈ 850ms）时直接拉一次 tick，把定格接上（不空一段）
	if (holdDelayTimer) {
		clearTimeout(holdDelayTimer);
	}
	holdDelayTimer = setTimeout(() => {
		holdDelayTimer = null;
		try {
			handTick();
		} catch (error) {
			fxWarn("手牌区特效刷新失败：", error);
		}
	}, 850);
}

function handPlaying() {
	return nodesOfKey(HAND_MEDIA).length > 0;
}

// 只增删自己那一条，不动画布上其它层（比如别人的特效、框粒子）；两块画布都找
function nodesOfKey(mediaKey) {
	const out = [];
	for (const player of fxPlayers) {
		for (const node of player.nodes || []) {
			if (node && node.key === mediaKey) {
				out.push(node);
			}
		}
	}
	return out;
}

function dropNodes(mediaKey) {
	for (const node of nodesOfKey(mediaKey)) {
		if (node.skeleton) {
			node.skeleton.fxDone = true;
		}
	}
}

// 录像：把常驻层的「挂 / 撤」记成一条视频操作（回放里不重跑条件判断，照这份记录挂/撤）
function recordLayer(mediaKey, on, anchorPlayer) {
	const anchorPos = anchorPlayer && anchorPlayer.dataset && anchorPlayer.dataset.position ? String(anchorPlayer.dataset.position) : "";
	recordFxVideoOp("layer", anchorPlayer, [mediaKey, !!on, anchorPos]);
}

// 撤掉某层并记一条 off（有节点才记，避免每个 tick 重复）
function dropLayer(mediaKey) {
	if (nodesOfKey(mediaKey).length) {
		recordLayer(mediaKey, false);
	}
	dropNodes(mediaKey);
}

let videoStopped = false;
let lastVideoMode = false;

// 回放退出 / 被切走（_status.video 由 true → false，没走到 _status.over 的情况也兜住）：
// 停掉残留的 spine 节点（循环层会让渲染 rAF 一直转）+ 把各模块的回放标志复位
function cleanupAfterVideo() {
	videoStopped = false;
	for (const player of fxPlayers) {
		try {
			player.stop();
		} catch (error) {}
	}
	try {
		setHaloReplay(false);
	} catch (error) {}
	try {
		setSmcLockedReplay(false);
		setBarActiveReplay("smc", true);
		setBarActiveReplay("weiyan", true);
		setBarActiveReplay("caomao", true);
	} catch (error) {}
	try {
		setWuyiLevelReplay(0);
	} catch (error) {}
}

// 势周瑜该显示哪张雄姿字：发动雄姿选「保留选项一」→ 火（红）；「保留选项二」→ 水（蓝）；
// 不是势周瑜 / 已阵亡 → null（字要撤掉）
function xiongziMediaKey(player) {
	if (!player) {
		return null;
	}
	const names = [player.name, player.name1, player.name2];
	if (!names.some((name) => typeof name === "string" && name === XZ_CHAR)) {
		return null;
	}
	if (typeof player.isDead === "function" && player.isDead()) {
		return null;
	}
	const storage = player.storage || {};
	if (storage.potchiyun2 || storage.potyanhui2 || storage.potfentao2) {
		return XZ_MEDIA_FIRE;
	}
	if (storage.potchiyun1 || storage.potyanhui1 || storage.potfentao1) {
		return XZ_MEDIA_WATER;
	}
	return XZ_MEDIA_GOLD;
}

// 势魏延是否已「忠傲使命成功」：成功那刻游戏会把 storage.potkuanggu 置 1（狂骨升为二级）
function kuangguReady(player) {
	if (!player) {
		return false;
	}
	const names = [player.name, player.name1, player.name2];
	if (!names.some((name) => typeof name === "string" && name === KGG_CHAR)) {
		return false;
	}
	if (typeof player.isDead === "function" && player.isDead()) {
		return false;
	}
	return !!(player.storage && player.storage.potkuanggu);
}

function handCondition() {
	const player = game.me;
	if (!player) {
		return false;
	}
	const names = [player.name, player.name1, player.name2];
	if (!names.some((name) => typeof name === "string" && name === HAND_CHAR)) {
		return false;
	}
	const used = player.storage && player.storage[HAND_STORAGE];
	return Array.isArray(used) && used.length >= HAND_NEED;
}

function handTick() {
	if (!isBrowser) {
		return;
	}
	// 回放退出 / 被切走：兜底清一次（正常结束走 _status.over 那支，这里管没走到的）
	const inVideo = !!(_status && _status.video);
	if (lastVideoMode && !inVideo) {
		cleanupAfterVideo();
	}
	lastVideoMode = inVideo;
	// 势赵云武翊徽记跟这个 600ms 心跳一起刷（它自己不再开 setInterval）
	refreshWuyiIconNow();
	// 录像回放：条件判断靠不上（不跑技能、没存档状态）——回放里只按录下的开/关事件播，这里不挂也不撤
	// （回放结束 _status.over 后把常驻层停一次，别留在画面上）
	if (inVideo) {
		if (_status.over && !videoStopped) {
			videoStopped = true;
			// 回放结束：只撤常驻循环层（光柱 / 龙鳞 / 框粒子 / 艺术字），一次性动画（寂灭大招等）让它放完
			for (const player of fxPlayers) {
				for (const node of player.nodes || []) {
					if (node && node.conf && node.conf.loop && node.skeleton) {
						node.skeleton.fxDone = true;
					}
				}
			}
		}
		return;
	}
	videoStopped = false;
	const enabled = fxFxEnabled() && fxAnimationAllowed();
	const me = game.me;
	const ready = handCondition();
	// —— 手牌区龙鳞：本地玩家武翊集齐 4 个基本牌名 ——
	if (enabled && !isMediaDisabled(HAND_MEDIA) && ready) {
		if (!handPlaying()) {
			fxPlayerFor(HAND_MEDIA).play(HAND_MEDIA, false, true);
			recordLayer(HAND_MEDIA, true);
		}
	} else {
		dropLayer(HAND_MEDIA);
	}
	// —— 框粒子（击杀后常驻）：本地玩家不再满足条件（换局 / 无 4 牌名 / 阵亡）就撤掉 ——
	const keepParticle = enabled && me && ready && !(typeof me.isDead === "function" && me.isDead());
	if (!keepParticle) {
		dropLayer(FRAME_MEDIA);
	}
	// —— 霆威·定格单帧：目标还被横置（铁索连环）就浮在他将面上；解链 / 阵亡 / 停用就撤 ——
	const holdNodes = nodesOfKey(HOLD_MEDIA);
	const holdAlive =
		enabled &&
		holdTarget &&
		!isMediaDisabled(HOLD_MEDIA) &&
		!(typeof holdTarget.isLinked === "function" && !holdTarget.isLinked()) &&
		!(typeof holdTarget.isDead === "function" && holdTarget.isDead());
	if (!holdAlive) {
		holdTarget = null;
		dropLayer(HOLD_MEDIA);
	} else if (Date.now() - holdSince >= 800) {
		// play1（1 秒）快播完时把定格接上（重叠一点比空一段好）；目标换了 / 锚点不对就重挂
		const same = holdNodes.length && holdNodes[0].anchorPlayer === holdTarget;
		if (!same) {
			if (holdNodes.length) {
				dropLayer(HOLD_MEDIA);
			} else {
				fxPlayerFor(HOLD_MEDIA).play(HOLD_MEDIA, false, true, holdTarget);
				recordLayer(HOLD_MEDIA, true, holdTarget);
			}
		}
	}
	// —— 势周瑜「雄姿」艺术字：本地玩家是势周瑜且没阵亡就常驻；按形态换金 / 红 / 蓝 ——
	const xiongziKey = enabled ? xiongziMediaKey(me) : null;
	const xiongziWanted = xiongziKey && !isMediaDisabled(xiongziKey) ? xiongziKey : null;
	if (xiongziWanted) {
		for (const key of XZ_KEYS) {
			if (key !== xiongziWanted) {
				dropLayer(key);
			}
		}
		if (!nodesOfKey(xiongziWanted).length) {
			fxPlayerFor(xiongziWanted).play(xiongziWanted, false, true);
			recordLayer(xiongziWanted, true);
		}
	} else {
		for (const key of XZ_KEYS) {
			dropLayer(key);
		}
	}
	// —— 势魏延「狂骨」艺术字：忠傲使命成功后先播显现段，播到 3.8 秒再接常驻循环 ——
	const kuangguOn = enabled && kuangguReady(me);
	if (kuangguOn && !isMediaDisabled(KGG_MEDIA_HOLD)) {
		if (nodesOfKey(KGG_MEDIA_HOLD).length) {
			// 常驻段已经在播
		} else if (!kuangguSince) {
			// 刚成功：等忠傲横幅（4 秒，主画布，会盖住低层级画布上的字）播完再播显现段。
			// 光看横幅节点不够（它异步 setup，成功那一瞬可能还没建出来），所以同时跑一个 4 秒的保底计时。
			if (!kuangguReadyAt) {
				kuangguReadyAt = Date.now();
			}
			const bannerUp = nodesOfKey(KGG_BANNER).length > 0;
			if (!bannerUp && Date.now() - kuangguReadyAt >= KGG_BANNER_MS) {
				kuangguSince = Date.now();
				fxPlayerFor(KGG_MEDIA_IN).play(KGG_MEDIA_IN, false, true);
				recordLayer(KGG_MEDIA_IN, true);
			}
		} else if (Date.now() - kuangguSince >= KGG_INTRO_MS) {
			// 显现段播完（或快播完）→ 接常驻循环；没起来就下一跳接着试
			fxPlayerFor(KGG_MEDIA_HOLD).play(KGG_MEDIA_HOLD, false, true);
			recordLayer(KGG_MEDIA_HOLD, true);
		}
	} else {
		kuangguReadyAt = 0;
		kuangguSince = 0;
		dropLayer(KGG_MEDIA_IN);
		dropLayer(KGG_MEDIA_HOLD);
	}
	// —— 手杀神马超：寂灭光柱（本机是神马超且没阵亡就一直播，跟着进度条位置跑）——
	const smcNames = me ? [me.name, me.name1, me.name2] : [];
	const smcBarOn =
		enabled &&
		smcNames.includes(SMC_CHAR) &&
		!(me && typeof me.isDead === "function" && me.isDead()) &&
		me.countMark("tingwei") >= FX_SMC_FULL;
	if (smcBarOn && !isMediaDisabled(SMC_JIMIE_BAR)) {
		if (!nodesOfKey(SMC_JIMIE_BAR).length) {
			fxPlayerFor(SMC_JIMIE_BAR).play(SMC_JIMIE_BAR, false, true);
			recordLayer(SMC_JIMIE_BAR, true);
		}
	} else {
		dropLayer(SMC_JIMIE_BAR);
	}
}

export function startHandFxWatcher() {
	if (!isBrowser || watchTimer) {
		return;
	}
	watchTimer = setInterval(() => {
		try {
			handTick();
		} catch (error) {
			fxWarn("手牌区特效刷新失败：", error);
		}
	}, 600);
	try {
		handTick();
	} catch (error) {
		fxWarn("手牌区特效刷新失败：", error);
	}
}

// 雄姿选完选项（形态已写进 storage）后立刻刷一次，不等 500ms 轮询
// 事件驱动：规则触发时由外部立即刷一次（2s 的 setInterval 只作兜底）
export function refreshHandFxNow() {
	try {
		handTick();
	} catch (error) {
		fxWarn("手牌区特效刷新失败：", error);
	}
}

export function refreshXiongziArt() {
	try {
		handTick();
	} catch (error) {
		fxWarn("雄姿字刷新失败：", error);
	}
}

export function stopHandFxWatcher() {
	if (watchTimer) {
		clearInterval(watchTimer);
		watchTimer = null;
	}
	if (holdDelayTimer) {
		clearTimeout(holdDelayTimer);
		holdDelayTimer = null;
	}
	try {
		dropNodes(HAND_MEDIA);
		dropNodes(FRAME_MEDIA);
		dropNodes(HOLD_MEDIA);
		for (const key of XZ_KEYS) {
			dropNodes(key);
		}
		dropNodes(KGG_MEDIA_IN);
		dropNodes(KGG_MEDIA_HOLD);
		dropNodes(SMC_JIMIE_BAR);
		kuangguReadyAt = 0;
		kuangguSince = 0;
		holdTarget = null;
	} catch (error) {}
}
