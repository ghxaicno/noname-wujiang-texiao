// 武将特效 · 触发规则表与规则技能生成（FX_RULES / buildRuleSkill）
import { lib, game } from "../../../noname.js";
import { FX_MEDIA, FX_WEIYAN_LOSE, FX_WEIYAN_AWAKEN, FX_WEIYAN_SKIN, FX_TSJ_SKIN_ANIM } from "./data.js";
import { stopBgmEffect } from "./audio.js";
import { playEffect, holdForFx } from "./media.js";
import { setTingweiHold, refreshXiongziArt, refreshHandFxNow } from "./handfx.js";
import { refreshHaloNow } from "./halo.js";
import { refreshWuyiIconNow } from "./wuyiIcon.js";
import { FX_CFG, pushTriggerLog, fxWarn, fxPerfOn, fxNativePerfOn, fxCanvasClipOn } from "./settings.js";
import { fxFrameStats } from "./spine.js";

// 势周瑜技能名特效选色：火形态（雄姿选选项一 → storage …2）= 红，水形态（选选项二 → …1）= 蓝；
// 两个都没置（还没发动雄姿）= null → 不播
function szySkillNameMedia(player, name) {
	const storage = (player && player.storage) || {};
	if (storage.potchiyun2 || storage.potyanhui2 || storage.potfentao2) {
		return `szy_${name}_fire`;
	}
	if (storage.potchiyun1 || storage.potyanhui1 || storage.potfentao1) {
		return `szy_${name}_water`;
	}
	return null;
}

// 每条规则 = 一个武将 + 一个技能 + 一个触发点
// char 为空数组表示任意角色触发该技能都播放；point 可为 costAfter / After / 任意引擎事件名
// option 用于按选择结果分播：key 取事件上的 result 字段名，map 把取值映射到素材
export const FX_RULES = [
	// 势周瑜阵亡：立即交还本体背景音
	{
		id: "tex_fx_szy_die",
		char: ["pot_zhouyu"],
		skill: "pot_zhouyu",
		point: "dieAfter",
		stopBgm: true,
	},
	{
		char: ["pot_zhouyu"],
		skill: "potxiongzi",
		point: "costAfter",
		option: {
			key: "cost_data",
			map: {
				保留选项一: "szy_huo",
				保留选项二: "szy_shui",
			},
		},
		// 选项式 media 无法静态推导，预载时直接声明可能用到的键
		preload: ["szy_huo", "szy_shui"],
	},
	// 势周瑜「雄姿」艺术字换色：选项选完、content 把形态写进 storage 之后立刻刷一次（不等 600ms 心跳）
	{
		id: "tex_fx_szy_xiongzi_art",
		char: ["pot_zhouyu"],
		skill: "potxiongzi",
		point: "After",
		refresh: () => refreshXiongziArt(),
	},
	// 势周瑜「亮剑」：自己的准备阶段开始前播放（整局一次）
	{
		id: "tex_fx_szy_enter",
		char: ["pot_zhouyu"],
		skill: "pot_zhouyu",
		point: "phaseZhunbeiBegin",
		once: true,
		media: "szy_enter",
	},
	// 势魏延「壮誓」横幅：发动后播放，按是否已觉醒选不同图集
	{
		id: "tex_fx_wy_zhuangshi",
		char: ["pot_weiyan"],
		skill: "potzhuangshi",
		point: "After",
		media: (event, player) => (player.skin && player.skin.name === FX_WEIYAN_SKIN ? FX_WEIYAN_AWAKEN : FX_WEIYAN_LOSE),
		preload: ["wy_tongchang", "wy_yinzhan"],
	},
	// 势魏延「忠傲」：使命成功/失败后播放对应演出
	{
		id: "tex_fx_wy_zhongao_achieve",
		char: ["pot_weiyan"],
		skill: "potzhongao_achieve",
		point: "After",
		media: "wy_zhongao_achieve",
	},
	{
		id: "tex_fx_wy_zhongao_fail",
		char: ["pot_weiyan"],
		skill: "potzhongao_fail",
		point: "After",
		// 不排队：碎裂动画（Begin 那一下）已经在播了，不能等它播完（1 秒）才轮到横幅
		keepPrevious: true,
		media: "wy_zhongao_fail",
	},
	// 手杀曹髦阵亡（死亡前）
	{
		id: "tex_fx_cm_die",
		char: ["mb_caomao"],
		skill: "mb_caomao",
		point: "dieBefore",
		media: "cm_zhenwang",
	},
	// 手杀曹髦发动「决进」时（useSkill 触发点：确认使用之后、contentBefore/结算之前）
	// 之前挂的 useSkillBegin 太早（还没确定使用就播了）
	{
		id: "tex_fx_cm_juejin",
		char: ["mb_caomao"],
		skill: "mbjuejin",
		point: "useSkill",
		filter: (event) => event.skill === "mbjuejin",
		media: "cm_juejin",
	},
	// 玄司马昭发动「昭凶」时
	{
		id: "tex_fx_xzsz_zhaoxiong",
		char: ["mb_simazhao"],
		skill: "mbzhaoxiong",
		point: "Begin",
		media: "xzsz_zhaoxiong",
	},
	// 势太史慈发动「振锋」：按换过的将面选横幅
	{
		id: "tex_fx_tsj_zhenfeng",
		char: ["pot_taishici"],
		skill: "potzhenfeng_backup",
		point: "After",
		media: (event, player) => {
			const skinName = player.skin && player.skin.name;
			return FX_TSJ_SKIN_ANIM[skinName] || "tsj_banner1";
		},
		preload: ["tsj_banner1", "tsj_banner2", "tsj_banner3", "tsj_banner4"],
	},
	// 势赵云「武翊」：视为使用【杀】/【闪】时播对应特效（本体版：pot_zhaoyun / 武翊 potwuyi）
	// 杀、闪在 noname 里都走 useCard（standard.js：闪是 chooseToUse + type "respondShan"），所以只盯 useCard
	// 武翊的视为牌来自子技能 potwuyi_weijing 的 chooseButton.backup，useCard.skill === "potwuyi_weijing_backup"
	{
		id: "tex_fx_szy_wuyi",
		char: ["pot_zhaoyun"],
		skill: "potwuyi_weijing",
		point: "useCard",
		filter: (event) => {
			if (event.skill !== "potwuyi_weijing_backup") {
				return false;
			}
			const name = event.card && event.card.name;
			return name === "sha" || name === "shan";
		},
		media: (event) => {
			const card = event.card || {};
			if (card.name === "shan") {
				return "szy_shan";
			}
			if (card.nature === "thunder") {
				return "szy_leisha";
			}
			if (card.nature === "fire") {
				return "szy_huosha";
			}
			return "szy_sha";
		},
		preload: ["szy_sha", "szy_leisha", "szy_huosha", "szy_shan"],
	},
	// 势赵云「武翊」四档（集齐四个基本牌名）：手牌不足 4 → 摸到 4 的「摸完之后」那一下播（弃到 4 那支不播）
	// 判定照本体 potwuyi_gaoda（那个子技能负责把手牌数调成 4）：这次 gain 发生在 potwuyi_gaoda 的 draw 里，
	// 或武翊主技能（potwuyi）记录完第 4 个牌名后直接 drawTo(4) 那一次；getParent 找不到时返回 {}，要比 .name
	{
		id: "tex_fx_szy_frame_big",
		char: ["pot_zhaoyun"],
		skill: "potwuyi",
		events: ["gainAfter"],
		filter: (event, player) => {
			const used = player.storage && player.storage.potwuyi;
			if (!Array.isArray(used) || used.length < 4) {
				return false;
			}
			if (event.player !== player) {
				return false;
			}
			if (player.countCards("h") !== 4) {
				return false;
			}
			const gaoda = event.getParent("potwuyi_gaoda");
			if (gaoda && gaoda.name === "potwuyi_gaoda") {
				return true;
			}
			const wuyi = event.getParent("potwuyi");
			return !!(wuyi && wuyi.name === "potwuyi");
		},
		media: "szy_frame_big",
	},
	// 势赵云「武翊」四档：杀掉一名角色后，武将框上常驻框粒子
	{
		id: "tex_fx_szy_frame_particle",
		char: ["pot_zhaoyun"],
		skill: "potwuyi",
		role: "source",
		point: "dieAfter",
		filter: (event, player) => {
			const used = player.storage && player.storage.potwuyi;
			return Array.isArray(used) && used.length >= 4;
		},
		media: "szy_frame_particle",
	},
	// 手杀神马超「寂灭」：发动时（<jimie>Begin，早于造成伤害）播大招，等动画播完（≈ 4.83s）再结算
	{
		id: "tex_fx_smc_jimie",
		char: ["mb_shen_machao"],
		skill: "jimie",
		point: "Begin",
		media: "smc_jimie",
	},
	// 手杀神马超「霆威」：敌方没选按钮（取消）→ 被横置（target.link(true) 的 link 事件）时播
	// 目标本来就已横置时 link(true) 会被引擎直接丢弃（根本没有 link 事件）→ 什么都不播（play2 自然也不播）
	{
		id: "tex_fx_smc_tingwei",
		char: [],
		skill: "tingwei",
		events: ["linkBegin"],
		filter: (event) => {
			const parent = event.getParent && event.getParent("tingwei");
			if (!parent || !parent.player) {
				return false;
			}
			const p = parent.player;
			const names = [p.name, p.name1, p.name2];
			return names.includes("mb_shen_machao");
		},
		// 锚到「被横置的那个敌方」（link 事件的 player = 本规则的 player）
		anchorPlayer: (event, player) => player,
		// 触发后记下这个目标：之后由 handfx 轮询把「定格单帧」一直挂在他将面上，解链就撤
		afterFire: (event, player) => setTingweiHold(player),
		media: "smc_tingwei",
	},
	// 手杀神马超「驭雳」②：受到雷电伤害时（damageBegin4 会取消伤害并摸牌）→ 免伤演出
	{
		id: "tex_fx_smc_yuli_huixue",
		char: ["mb_shen_machao"],
		skill: "yuli",
		events: ["damageBegin4"],
		filter: (event) => typeof event.hasNature === "function" && event.hasNature("thunder"),
		// 锚到神马超自己的将面
		anchorPlayer: (event, player) => player,
		media: "smc_huixue",
	},
	// 手杀神马超「驭雳」①：他造成的伤害（damageBegin1：改成雷电 / 已是雷电 +1）→ 两条雷杀受击一起播（层级在将面下）
	{
		id: "tex_fx_smc_yuli_leisha",
		char: ["mb_shen_machao"],
		skill: "yuli",
		role: "source",
		// damageEnd：伤害真落实后才播（取消的伤害不会走 End → 免伤了就不播）；比 damageAfter 早，不会拖到阵亡之后
		events: ["damageEnd"],
		// 锚到受击者（damage 事件的 player）
		anchorPlayer: (event) => event.player,
		media: "smc_leisha1",
	},
	// 手杀神姜维「神霈」：发动时（dying 触发、回应滨死）→ 横幅 + 金边
	{
		id: "tex_fx_sjw_shenpei",
		char: ["mb_shen_jiangwei"],
		skill: "mbshenpei",
		point: "Begin",
		media: "sjw_shenpei",
	},
	// 手杀神姜维「回天」普通分支（phaseEnd）：全身像 + 金边循环
	{
		id: "tex_fx_sjw_huitian",
		char: ["mb_shen_jiangwei"],
		skill: "mbhuitian",
		point: "Begin",
		filter: (event) => event.triggername !== "roundStart",
		media: "sjw_huitian",
	},
	// 手杀神姜维「回天」死亡分支（每轮开始 roundStart → 你死亡）：5s 死亡演出
	{
		id: "tex_fx_sjw_huitian_die",
		char: ["mb_shen_jiangwei"],
		skill: "mbhuitian",
		point: "Begin",
		filter: (event) => event.triggername === "roundStart",
		media: "sjw_die",
	},
	// 谋关羽「武圣」：出牌阶段开始时选定目标那一刻（sbwusheng 的 content 里 player.logSkill("sbwusheng", target)）
	// 只有真的选了人才播（取消选择不会走 logSkill）；把牌当【杀】使用/打出（sbwusheng_wusheng）不播
	{
		id: "tex_fx_mgy_wusheng",
		char: ["sb_guanyu"],
		skill: "sbwusheng",
		role: "player",
		events: ["logSkillBegin"],
		filter: (event) => event.skill === "sbwusheng",
		media: "mgy_wusheng",
	},
	// 谋吕布（sb_lvbu）「无双」②：+1 加伤吃上、而且没被减掉 → 敌方（受击者）受到伤害时播
	// 分两段判定：damageBegin1 先记「伤害初始值 + 无双本回合已用次数」（firstDo 排到无双前面），
	// damage（造成伤害时）再确认：① 无双这次真的发动了（getStat 的 sbwushuang 次数 +1）② 最终伤害 ≥ 初始 + 1（+1 没被减伤）
	// （damage 在 damageBegin4 之后、扣血那一刻触发，num 已经算完）
	{
		id: "tex_fx_mlb_wushuang_mark",
		char: ["sb_lvbu"],
		role: "source",
		events: ["damageBegin1"],
		firstDo: true,
		refresh: (trigger, player) => {
			const stat = (player && player.getStat && player.getStat("triggerSkill")) || {};
			trigger.__fxMlbWushuang = { num: Number(trigger.num) || 0, stat: Number(stat.sbwushuang) || 0 };
		},
	},
	{
		id: "tex_fx_mlb_wushuang",
		char: ["sb_lvbu"],
		role: "source",
		events: ["damage"],
		anchorPlayer: (event) => event.player,
		media: "mlb_wushuang1",
		filter: (event, player) => {
			const rec = event && event.__fxMlbWushuang;
			if (!rec) {
				return false;
			}
			const stat = (player.getStat && player.getStat("triggerSkill")) || {};
			if ((Number(stat.sbwushuang) || 0) <= rec.stat) {
				return false;
			}
			return (Number(event.num) || 0) >= rec.num + 1;
		},
	},
	// 势周瑜「炽沄 / 焚涛 / 焰洄」技能名特效：发动时在发动者武将牌正中播（不停顿）
	// 炽沄：框架自动 log（popup 未关）→ logSkillBegin
	{
		id: "tex_fx_szy_chiyun",
		char: ["pot_zhouyu"],
		skill: "potchiyun",
		role: "player",
		events: ["logSkillBegin"],
		filter: (event) => event.skill === "potchiyun",
		anchorPlayer: (event, player) => player,
		media: (event, player) => szySkillNameMedia(player, "chiyun"),
		preload: ["szy_chiyun_water", "szy_chiyun_fire"],
	},
	// 焰洄：popup: false，只在 content 里 log 一次 → logSkillBegin
	{
		id: "tex_fx_szy_yanhui",
		char: ["pot_zhouyu"],
		skill: "potyanhui",
		role: "player",
		events: ["logSkillBegin"],
		filter: (event) => event.skill === "potyanhui",
		anchorPlayer: (event, player) => player,
		media: (event, player) => szySkillNameMedia(player, "yanhui"),
		preload: ["szy_yanhui_water", "szy_yanhui_fire"],
	},
	// 焚涛：forced 技能，用技能自己的 Begin（logSkillBegin 在「目标弃牌后」还会再 log 一次，会双播）
	{
		id: "tex_fx_szy_fentao",
		char: ["pot_zhouyu"],
		skill: "potfentao",
		role: "player",
		events: ["potfentaoBegin"],
		anchorPlayer: (event, player) => player,
		media: (event, player) => szySkillNameMedia(player, "fentao"),
		preload: ["szy_fentao_water", "szy_fentao_fire"],
	},
	// 势魏延「狂骨」发动：三条技能名特效随机出一张——只在忠傲使命成功（狂骨升为二级，storage.potkuanggu 置 1）之后播
	{
		id: "tex_fx_wy_kuanggu_fd",
		char: ["pot_weiyan"],
		skill: "potkuanggu",
		role: "player",
		events: ["logSkillBegin"],
		filter: (event, player) => event.skill === "potkuanggu" && !!(player && player.storage && player.storage.potkuanggu),
		anchorPlayer: (event, player) => player,
		media: () => "wy_kgfd" + (1 + Math.floor(Math.random() * 3)),
		preload: ["wy_kgfd1", "wy_kgfd2", "wy_kgfd3"],
	},
	// 势魏延「忠傲」使命失败：进度条消失（progress.js 自己隐藏），同时在进度条那块位置播「狂骨碎裂」动画
	// 用 Begin（早于横幅那条 After）：横幅那条会 await 停顿 3 秒，排到 After 里就变成「横幅快没了才碎」
	{
		id: "tex_fx_wy_kuanggu_jdt",
		char: ["pot_weiyan"],
		skill: "potzhongao_fail",
		point: "Begin",
		// 不排队：跟忠傲失败横幅（wy_zhongao_fail，4 秒）同时出来
		keepPrevious: true,
		media: "wy_kuanggu_jdt",
	},
	// 以后加武将示例（改这里 + 放素材即可）：
	// { char: ["xxx"], skill: "yyy", point: "After", media: "xxx_fx" },
	// { char: ["zzz"], skill: "www", point: "phaseZhunbeiBegin", media: "zzz_fx" },
	// C2 卡牌规则（不绑武将，按牌触发）：
	// { card: "sha", media: "card_sha" },                              // 任何人使用【杀】
	// { card: ["sha", "huosha"], point: "respond", media: "card_sha" }, // 打出杀 / 火杀
	// { cardType: "trick", point: "useCard", media: "card_trick" },     // 任何人使用锦囊
	// { nature: "thunder", point: "damageEnd", role: "source", media: "card_thunder" }, // 雷属性伤害
];

// —— B3：规则表放宽 ——
// 1) 简化写法：point 省略 = "After"；char 省略 = 任意角色；media 省略 = 取与 skill 同名的素材键
//    （option / stopBgm / refresh 这类本来就不带 media 的规则照旧，不会因为省略 media 被当成漏写）
// 2) 外部规则表：lib.config[texfx_customRules] 里存一段 JSON 数组，跟 FX_RULES 合并（只留白名单字段，不能写函数）
// 3) C2 卡牌规则：不写 skill，用 card / cardType / nature 筛牌（省略 point = useCard）
export const CUSTOM_RULE_FIELDS = ["id", "char", "skill", "point", "media", "preload", "once", "stopBgm", "keepPrevious", "events", "role", "firstDo", "option", "card", "cardType", "nature"];

function isRuleObject(value) {
	return !!value && typeof value === "object" && !Array.isArray(value);
}
function isRuleNameList(value) {
	const list = Array.isArray(value) ? value : [value];
	return list.every((item) => typeof item === "string" && item);
}
// 内置规则自己用掉的 id（外部规则写重名只会被 activeRules 去重跳过，不算抢人家技能）
let builtinRuleIdsCache = null;
function builtinRuleIds() {
	if (!builtinRuleIdsCache) {
		builtinRuleIdsCache = new Set();
		for (const rule of FX_RULES) {
			try {
				builtinRuleIdsCache.add(ruleSkillId(rule));
			} catch (error) {}
		}
	}
	return builtinRuleIdsCache;
}

// 单条外部规则校验：只认白名单字段，逐个查类型 / 结构（以前不查 → point 写数字会在建 trigger 时抛错，把整套规则一起搞挂）
export function validateRuleEntry(raw) {
	if (!isRuleObject(raw)) {
		return { rule: null, errors: ["不是对象"] };
	}
	const errors = [];
	const rule = {};
	for (const key of Object.keys(raw)) {
		if (!CUSTOM_RULE_FIELDS.includes(key)) {
			errors.push(`不认识的字段 ${key}（只支持：${CUSTOM_RULE_FIELDS.join(" / ")}）`);
			continue;
		}
		rule[key] = raw[key];
	}
	if (rule.id !== undefined && typeof rule.id !== "string" && typeof rule.id !== "number") {
		errors.push("id 要是字符串");
	}
	// 显式写 id 时不能跟引擎 / 其它扩展的技能重名（重装会顶掉人家，卸载还会把它删掉）
	if (rule.id !== undefined && (typeof rule.id === "string" || typeof rule.id === "number")) {
		const existing = lib && lib.skill ? lib.skill[ruleSkillId(rule)] : null;
		if (existing && !existing.__texfx && !builtinRuleIds().has(ruleSkillId(rule))) {
			errors.push(`id ${ruleSkillId(rule)} 与已有技能重名（引擎或其它扩展的技能；换一个 id，或不写 id 让系统自动生成）`);
		}
	}
	if (rule.char !== undefined && !isRuleNameList(rule.char)) {
		errors.push("char 要是武将名（字符串或字符串数组）");
	}
	if (rule.skill !== undefined && typeof rule.skill !== "string") {
		errors.push("skill 要是字符串");
	}
	if (rule.point !== undefined && typeof rule.point !== "string") {
		errors.push("point 要是引擎事件名（字符串），如 After / costAfter / useCard");
	}
	if (rule.media !== undefined && (typeof rule.media !== "string" || !FX_MEDIA[rule.media])) {
		errors.push(`media 要是已配置的素材键（${rule.media} 不存在）`);
	}
	if (rule.preload !== undefined && (!Array.isArray(rule.preload) || !rule.preload.every((key) => typeof key === "string" && FX_MEDIA[key]))) {
		errors.push("preload 要是已配置素材键的数组");
	}
	for (const key of ["once", "stopBgm", "keepPrevious", "firstDo"]) {
		if (rule[key] !== undefined && typeof rule[key] !== "boolean") {
			errors.push(`${key} 要是 true / false`);
		}
	}
	if (rule.events !== undefined && (!Array.isArray(rule.events) || !rule.events.every((name) => typeof name === "string" && name))) {
		errors.push("events 要是引擎事件名数组");
	}
	if (rule.role !== undefined && typeof rule.role !== "string") {
		errors.push("role 要是字符串（player / source / target…）");
	}
	if (rule.card !== undefined && !isRuleNameList(rule.card)) {
		errors.push("card 要是牌名（字符串或字符串数组）");
	}
	if (rule.cardType !== undefined && typeof rule.cardType !== "string") {
		errors.push("cardType 要是字符串（basic / trick / equip）");
	}
	if (rule.nature !== undefined && typeof rule.nature !== "string") {
		errors.push("nature 要是字符串（fire / thunder）");
	}
	if (rule.option !== undefined) {
		const option = rule.option;
		if (!isRuleObject(option) || typeof option.key !== "string" || !option.key || !isRuleObject(option.map)) {
			errors.push("option 要是 { key: 结果字段名, map: { 取值: 素材键 } }");
		} else if (!Object.values(option.map).every((key) => typeof key === "string" && FX_MEDIA[key])) {
			errors.push("option.map 的值要是已配置的素材键");
		}
	}
	return { rule: errors.length ? null : rule, errors };
}

// 校验整张外部规则表（测试台保存前跑一次，加载时再跑一次）：errors 非空就整表不保存
export function validateCustomRules(input) {
	if (!Array.isArray(input)) {
		return { rules: [], errors: ["规则表要是一个 JSON 数组"] };
	}
	const rules = [];
	const errors = [];
	input.forEach((raw, index) => {
		const checked = validateRuleEntry(raw);
		if (checked.errors.length) {
			for (const message of checked.errors) {
				errors.push(`第 ${index + 1} 条：${message}`);
			}
			return;
		}
		rules.push(checked.rule);
	});
	return { rules, errors };
}

// C2：卡牌规则 —— 不写 skill，用 card / cardType / nature 筛牌
function isCardRule(rule) {
	return !!(rule && (rule.card !== undefined || rule.cardType !== undefined || rule.nature !== undefined));
}

function fillRuleDefaults(input) {
	const rule = Object.assign({}, input || {});
	const cardRule = isCardRule(rule);
	// 不写 skill 也能用：卡牌规则（card / cardType / nature）或直接给 events 的规则（如谋吕布无双那两条）
	const hasEvents = Array.isArray(rule.events) && rule.events.length > 0;
	if (!cardRule && !hasEvents && (typeof rule.skill !== "string" || !rule.skill)) {
		return null;
	}
	if (!rule.point && !(Array.isArray(rule.events) && rule.events.length)) {
		// 卡牌规则省略 point → 使用该牌时（useCard）；老规则仍是 After
		rule.point = cardRule ? "useCard" : "After";
	}
	if (rule.char === undefined || rule.char === null) {
		rule.char = [];
	} else if (!Array.isArray(rule.char)) {
		rule.char = [rule.char];
	}
	if (rule.card !== undefined && !Array.isArray(rule.card)) {
		rule.card = [rule.card];
	}
	if (!rule.option && !rule.stopBgm && !rule.refresh && rule.media === undefined) {
		// media 省略 → 同名素材键（卡牌规则没有同名素材键，得自己写 media）；又没写、又没同名素材 → 这条跳过
		if (rule.skill && FX_MEDIA[rule.skill]) {
			rule.media = rule.skill;
		} else {
			return null;
		}
	}
	return rule;
}

function readCustomRuleList() {
	let custom = lib.config[FX_CFG.customRules];
	if (typeof custom === "string") {
		const text = custom.trim();
		if (!text) {
			return [];
		}
		try {
			custom = JSON.parse(text);
		} catch (error) {
			fxWarn("外部规则表不是合法 JSON，已忽略：", (error && error.message) || error);
			return [];
		}
	}
	if (custom === undefined || custom === null) {
		return [];
	}
	if (!Array.isArray(custom)) {
		fxWarn("外部规则表要是一个数组，已忽略");
		return [];
	}
	return custom;
}

// 当前生效的规则表 = FX_RULES（补齐默认值）+ 外部规则表
export function activeRules() {
	const out = [];
	const seen = new Set();
	const add = (rule) => {
		const id = ruleSkillId(rule);
		if (seen.has(id)) {
			fxWarn("规则 id 重复，已跳过：", id);
			return;
		}
		seen.add(id);
		out.push(rule);
	};
	for (const rule of FX_RULES) {
		const filled = fillRuleDefaults(rule);
		if (!filled) {
			fxWarn("内置规则写法不完整，已跳过：", rule && (rule.id || rule.skill));
			continue;
		}
		add(filled);
	}
	readCustomRuleList().forEach((raw, index) => {
		const checked = validateRuleEntry(raw);
		if (checked.errors.length) {
			fxWarn(`外部规则表第 ${index + 1} 条有错，已跳过：`, checked.errors.join("；"));
			return;
		}
		const filled = fillRuleDefaults(checked.rule);
		if (!filled) {
			fxWarn(`外部规则表第 ${index + 1} 条缺少 skill / card 或 media，已跳过`);
			return;
		}
		add(filled);
	});
	return out;
}

// —— 最近触发记录（排查用）：设置里开「记录最近触发」后才真的记 ——
function triggerLogText(rule, mediaKey, player) {
	const now = new Date();
	const pad = (value) => String(value).padStart(2, "0");
	const clock = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
	const name = (player && (player.name || player.name1 || player.name2)) || "?";
	const local = game && game.me === player ? "本地" : "他人";
	return `${clock}  ${ruleSkillId(rule)}  ${mediaKey || "-"}  ${name}(${local})  ｜ 优化${fxPerfOn() ? "开" : "关"}/原生${fxNativePerfOn() ? "开" : "关"}/精准${fxCanvasClipOn() ? "开" : "关"} ｜ 锚点 ${fxFrameStats.anchor || "-"}`;
}

// ===== 8. 触发规则装配 =====
export function ruleSkillId(rule) {
	if (rule.id) {
		return String(rule.id).replace(/[^a-zA-Z0-9_]/g, "_");
	}
	const owner = rule.char && rule.char.length ? rule.char[0] : "any";
	if (!rule.skill) {
		// 卡牌规则：tex_fx_card_<第一个牌名 / 类型 / 属性>[_<武将>]_<事件>
		const card = Array.isArray(rule.card) && rule.card.length ? rule.card[0] : rule.cardType || rule.nature || "any";
		const ownerPart = rule.char && rule.char.length ? `_${rule.char[0]}` : "";
		return `tex_fx_card_${card}${ownerPart}_${rule.point || "useCard"}`.replace(/[^a-zA-Z0-9_]/g, "_");
	}
	return `tex_fx_${owner}_${rule.skill}_${rule.point || "After"}`.replace(/[^a-zA-Z0-9_]/g, "_");
}

// costAfter -> <技能>_costAfter（选项选定后、技能内容结算前）
// After/End/Begin/Before -> 直接接在技能事件名后面；其他值当作完整引擎事件名
function ruleTriggerName(rule) {
	const skill = rule.skill;
	// point 不是字符串（脏数据 / 外部规则写错）时回落到 After，不让 ruleTriggerName 抛错把整套规则带挂
	const point = typeof rule.point === "string" && rule.point ? rule.point : "After";
	if (!skill) {
		// 卡牌规则没有 skill：point 本身就是引擎事件名（默认 useCard）
		return point;
	}
	if (point.startsWith("cost")) {
		const tail = point.slice(4);
		return `${skill}_cost${["After", "End", "Begin", "Before"].includes(tail) ? tail : ""}`;
	}
	if (["After", "End", "Begin", "Before"].includes(point)) {
		return `${skill}${point}`;
	}
	return point;
}

// C2 卡牌规则：属性筛选（火 / 雷）—— 牌看 card.hasNature / card.nature，伤害事件看 event.hasNature
function matchNature(event, card, nature) {
	if (card && typeof card.hasNature === "function") {
		try {
			if (card.hasNature(nature)) {
				return true;
			}
		} catch (error) {}
	}
	if (event && typeof event.hasNature === "function") {
		try {
			if (event.hasNature(nature)) {
				return true;
			}
		} catch (error) {}
	}
	const sep = (lib && lib.natureSeparator) || "|";
	for (const source of [event && event.nature, card && card.nature]) {
		if (typeof source === "string" && source && source.split(sep).includes(nature)) {
			return true;
		}
	}
	return false;
}

// 依据 FX_RULES 里的一条配置生成一个全局监听技能（player/global 触发 + 播放 + 停顿）
export function buildRuleSkill(rule) {
	const option = rule.option;
	// once: true —— 整局只触发一次（标记存在角色身上，随对局重建）
	const onceKey = rule.once ? `tex_fx_once_${ruleSkillId(rule)}` : "";
	return {
		// events：直接给引擎事件名数组（多个事件共用一个规则，如武翊四档的 6 个事件）
		trigger: { [rule.role || "player"]: Array.isArray(rule.events) && rule.events.length ? rule.events : [ruleTriggerName(rule)] },
		...(rule.firstDo ? { firstDo: true } : {}),
		forced: true,
		direct: true,
		popup: false,
		silent: true,
		filter(event, player) {
			if (onceKey && player.storage && player.storage[onceKey]) {
				return false;
			}
			// C2 卡牌规则：按牌名 / 牌类型 / 属性筛（多个条件是「且」）
			if (rule.card || rule.cardType || rule.nature) {
				const card = event && event.card;
				const cardName = card && card.name ? card.name : "";
				const cardType = card && card.type ? card.type : "";
				if (rule.card) {
					const cardList = Array.isArray(rule.card) ? rule.card : [rule.card];
					if (!cardList.includes(cardName)) {
						return false;
					}
				}
				if (rule.cardType && cardType !== rule.cardType) {
					return false;
				}
				if (rule.nature && !matchNature(event, card, rule.nature)) {
					return false;
				}
			}
			if (rule.char && rule.char.length) {
				const names = [player.name, player.name1, player.name2];
				if (!names.some((name) => typeof name === "string" && rule.char.includes(name))) {
					return false;
				}
			}
			if (option && option.key) {
				const result = event.result;
				if (!result || !result.bool) {
					return false;
				}
				const value = result[option.key];
				if (!value || !option.map || !option.map[value]) {
					return false;
				}
			}
			if (typeof rule.filter === "function") {
				return !!rule.filter(event, player);
			}
			return true;
		},
		async content(event, trigger, player) {
			if (onceKey) {
				player.storage[onceKey] = true;
			}
			// refresh：只做刷新、不播素材的规则（如势周瑜雄姿字换色）——不管有没有 media 都先跑一次
			if (typeof rule.refresh === "function") {
				rule.refresh(trigger, player);
			}
			// 事件驱动：任意规则触发时顺手把光环 / 手牌区特效 / 武翊徽记刷一次（省掉轮询的延迟）
			refreshHaloNow();
			refreshHandFxNow();
			refreshWuyiIconNow();
			if (rule.stopBgm) {
				pushTriggerLog(triggerLogText(rule, "-", player));
				stopBgmEffect();
				return;
			}
			// media 可以是键名，也可以是 (event, player) => 键名 的动态选择
			let mediaKey = rule.media;
			if (option && option.key) {
				mediaKey = option.map[trigger.result[option.key]];
			} else if (typeof rule.media === "function") {
				// 传 trigger（触发事件本身，如 useCard），不是技能自己的 content 事件
				mediaKey = rule.media(trigger, player);
			}
			pushTriggerLog(triggerLogText(rule, mediaKey, player));
			if (rule.pre) {
				playEffect(rule.pre);
				await holdForFx(rule.pre);
			}
			if (mediaKey) {
				// anchorPlayer：锚点角色（"player" 锚点的素材用，如神马超的连环/免伤/雷杀）；返回 null 就按全屏
				const anchorPlayer = typeof rule.anchorPlayer === "function" ? rule.anchorPlayer(trigger, player) : null;
				playEffect(mediaKey, player, anchorPlayer, !!rule.keepPrevious);
				// 规则触发后的附加动作（如霆威：记下被横置的目标，给常驻定格单帧用）
				if (typeof rule.afterFire === "function") {
					rule.afterFire(trigger, player);
				}
				await holdForFx(mediaKey);
			}
		},
	};
}
