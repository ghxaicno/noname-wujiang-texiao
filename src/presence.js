// 武将特效 · 常驻层显隐的统一判定（武将名 + 拥有对应技能 + 未阵亡 + 对局进行中）
// 实况 / 回放 / 让位 / 录像四处共用同一套口径；光环的「阵亡后保留」是唯一显式豁免（见 src/halo.js）
import { _status } from "../../../noname.js";

export function fxNamesOf(player) {
	if (!player) {
		return [];
	}
	return [player.name, player.name1, player.name2].filter((name) => typeof name === "string" && name);
}

// 武将名命中（chars 可传字符串或数组；不传 = 不限武将）
export function fxIsChar(player, chars) {
	const list = Array.isArray(chars) ? chars : chars ? [chars] : [];
	if (!list.length) {
		return false;
	}
	const names = fxNamesOf(player);
	return names.some((name) => list.includes(name));
}

// 拥有技能（skills 可传字符串或数组；当前引擎 hasSkill 缺失时不拦）
export function fxHasSkill(player, skills) {
	if (!skills || !player) {
		return true;
	}
	const list = Array.isArray(skills) ? skills : [skills];
	return list.every((id) => (typeof player.hasSkill === "function" ? player.hasSkill(id) : true));
}

export function fxAlive(player) {
	if (!player) {
		return false;
	}
	return !(typeof player.isDead === "function" && player.isDead());
}

// 对局进行中：不在录像回放里，也还没结算（game.over 之后 _status.over = true）
export function fxGameRunning() {
	if (_status && _status.video) {
		return false;
	}
	return !(_status && _status.over);
}

// 四条统一判定：未阵亡 + 对局进行中 + 武将名命中 + 拥有技能
export function fxLayerVisible(player, chars, skills) {
	if (!fxAlive(player)) {
		return false;
	}
	if (!fxGameRunning()) {
		return false;
	}
	if (!fxIsChar(player, chars)) {
		return false;
	}
	return fxHasSkill(player, skills);
}
