// 武将特效 · 设置项分组折叠：性能 / 预载与内存 / 排查（高级）三组默认收起，点分组标题展开
// 引擎把设置项一行一行平铺（没有「分组容器」可折叠）→ 这里按 configItems.js 打好的标记折叠：
//   可折叠标题带 __fxGroupToggle，该组里的选项带 __fxGroup（都是 configItems.js 装表时打的）；
//   引擎追加的「删除此扩展 / 作者 / 简介」行没这些标记，不会被误藏。
// 展开状态记在 lib.config[texfx_showAdvanced]（{ 组名: true }），记住上次的选择。
import { lib, game } from "../../../noname.js";
import { FX_CFG, isBrowser, fxWarn } from "./settings.js";

// 给标题行尾巴上加的提示（「▸ 点击展开 / ▾ 点击收起」）
function setArrow(row, expanded) {
	if (!isBrowser || typeof document === "undefined") {
		return;
	}
	let arrow = row.__fxArrow;
	if (!arrow) {
		arrow = document.createElement("span");
		row.__fxArrow = arrow;
		row.appendChild(arrow);
	}
	arrow.style.cssText = "display:inline-block;margin-left:6px;font-size:11px;opacity:0.85;white-space:nowrap;font-weight:normal";
	arrow.textContent = expanded ? "▾ 点击收起" : "▸ 点击展开";
}

export function groupExpanded(groupId) {
	const map = lib && lib.config ? lib.config[FX_CFG.showAdvanced] : null;
	return !!(map && typeof map === "object" && map[groupId]);
}

// 点分组标题：展开 / 收起，并把状态记进配置
export function toggleGroup(groupId) {
	const map = Object.assign({}, (lib && lib.config && lib.config[FX_CFG.showAdvanced]) || {});
	map[groupId] = !map[groupId];
	game.saveConfig(FX_CFG.showAdvanced, map);
	applyMenuCollapse();
}

// 扫一遍设置页：可折叠标题行 → 它后面的选项按状态显示 / 收起
export function applyMenuCollapse() {
	if (!isBrowser || typeof document === "undefined") {
		return;
	}
	try {
		for (const row of document.querySelectorAll(".config")) {
			const cfg = row._link && row._link.config;
			if (!cfg) {
				continue;
			}
			if (cfg.__fxGroupToggle) {
				row.style.display = "";
				setArrow(row, groupExpanded(String(cfg.__fxGroupToggle)));
				continue;
			}
			if (cfg.__fxGroup) {
				row.style.display = groupExpanded(String(cfg.__fxGroup)) ? "" : "none";
			}
		}
	} catch (error) {
		fxWarn("设置项分组折叠失败：", error);
	}
}

// 设置页每次进来都会重建行 → 用 MutationObserver 兜住新行（250ms 节流）
let observer = null;
let scanAt = 0;

export function installMenuCollapse() {
	if (!isBrowser || typeof document === "undefined" || !document.body) {
		return;
	}
	applyMenuCollapse();
	if (observer || typeof MutationObserver !== "function") {
		return;
	}
	observer = new MutationObserver(() => {
		const now = Date.now();
		if (now - scanAt < 250) {
			return;
		}
		scanAt = now;
		applyMenuCollapse();
	});
	observer.observe(document.body, { childList: true, subtree: true });
}

export function uninstallMenuCollapse() {
	if (observer) {
		observer.disconnect();
		observer = null;
	}
}
