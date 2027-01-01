// 武将特效 · 纯数据表（素材表 FX_MEDIA / 层级预设 / 显示名与顺序 / 皮肤映射 / 胜利语音表）
// 从 extension.js 拆出：新增武将只改这个文件，不用碰逻辑。

export const FX_ROOT = "extension/武将特效";
export const FX_RUNTIME = `${FX_ROOT}/libs/spine.js`;
export const FX_ANIM = `${FX_ROOT}/animation/`;
export const FX_IMAGE = `${FX_ROOT}/image/`;


// 每段素材：dir 为 animation/ 下的骨骼目录名（与 .atlas/.json 同名）
// type 目前只实现 spine；action 留空则用骨骼的第一个动作
// skelType: json 为 .json 骨骼，skel 为二进制骨骼；fit: contain 完整显示 / cover 铺满屏幕
// fit: "stretch" 非等比拉伸铺满 / "cover" 等比铺满裁切（默认）/ "contain" 完整显示
// 官方表现：全屏铺满（cover）、保留骨骼自带的遮罩与全部舞台槽位（倾斜分块留缝）
// hideSlots：需要隐藏某些槽位时填槽位/附件名数组，默认不隐藏
/*
 * FX_MEDIA：素材表，一个键 = 一种演出。支持的字段（均可选，未填用默认）：
 *   dir            骨骼目录（animation/<dir>/，目录名必须与 <dir>.json/.atlas 同名）
 *   action         动画名，默认取骨骼里的第一条
 *   framingAction  取景框用另一条动画的（如单帧定格沿用 play1 的框 → 尺寸/位置跟主段一致，不会忽大忽小）
 *   skelType       "json"（默认）| "skel"
 *   fit            "cover"（默认，等比铺满并裁切）/ "contain" / "stretch" / "width"（按宽度铺满）
 *   scale          缩放，越大画面越大
 *   offsetX/offsetY  取景偏移，正数向右 / 向上
 *   duration       播放期间让游戏停顿时长（ms），0 = 不等待
 *   loop           循环播放
 *   holdAt         播到该秒（秒）后定格，用于「展开后保持」的效果
 *   follow         跟随另一个素材的取景框与缩放（叠加层用）
 *   flipX          左右镜像（默认 false；条带类素材靠它改「从哪边扫进来」）
 *   pingpong       正放→倒放→正放…（不走 state.update，不会播完被打回 setup pose）
 *   followScale    跟随主体取景框时在它的缩放上再乘一个系数（默认 1）
 *   followOwn      跟随层不继承主体的 offset/aspect，用自己的（相对主体中心微调）
 *   then           同一骨骼续播下一段动画：{ action: 动画名, delay: 从本段起点算的秒数, loop: 是否循环 }
 *   stopAt         播到该毫秒时把这一层撤掉（交给后续层，如条带收尾淡出）
 *   extra          同时叠加的层（键名或数组），配 delay（秒）可依次入场
 *   opacity        整体透明度
 *   speed          播放速率（默认 1，停顿计时按它换算）
 *   anchor         "screen"（默认，全屏 fit）/ "self"（本地玩家武将框）/ "hand"（手牌区）/ "player"（本次播放指定的角色，规则里的 anchorPlayer；没指定到人 → 当全屏）
 *   noClip         true = 「精准画布」时该素材不做 scissor 裁剪（个别宽图被裁时给单个素材关掉）
 *                  ——每帧现测元素矩形，按它自适应
 *                  也支持："arena" / "me" / "turn"（当前回合角色框）/ "seat:0"~"seat:7" / CSS 选择器（"#arena" 等）
 *   localOnly      只给本地玩家播（不联机广播；不是 game.me 的势赵云就不播）
 *   allowRepeat    不去 600ms 同素材去重，每次触发都真的播
 *   layer          默认画布层级覆盖（如 -1 = 压在将面 / 手牌下面）；不填走全局层级设置，测试台「层级」覆盖优先
 *   flipY          上下镜像（跟 flipX 对称）
 *   loopCount      loop 时最多循环几次后收场（不填 = 无限循环）
 *   angle          整体旋转角度（度，绕屏幕中心）
 *   fadeTo         透明度补间：{ to, time?, delay? } 或数组；从 opacity（默认 1）过渡到 to
 *   moveTo         位置补间：{ x?, y?, time?, delay? }，单位同 offsetX/offsetY（取景框或锚点框比例）
 *   scaleTo        尺寸补间：{ to, time?, delay? }，从当前 scale 过渡到 to
 *   rotateTo       角度补间：{ to, time?, delay? }，从 angle 基准过渡到 to（度）
 *                  四个补间段的 time 默认 500ms，delay 为段前等待；数组按顺序执行
 *   audio          音效（字符串或数组，路径相对游戏 audio/，支持 ext: 前缀）
 *   bgm            接管游戏背景音（ext: 前缀），bgmLoop 控制是否循环
 *   disableMask    是否禁用骨骼内 clipping（默认 false = 启用）
 */
export const FX_MEDIA = {
	// —— 势周瑜 ——
	szy_enter: {
		type: "spine",
		dir: "势周瑜_亮剑",
		action: "play",
		skelType: "json",
		fit: "cover",
		scale: 1,
		duration: 2400,
		audio: "ext:武将特效/audio/skill/势周瑜_亮剑_音效.mp3",
		bgm: "ext:武将特效/audio/skill/势周瑜_亮剑_BGM.mp3",
		disableMask: false,
	},
	szy_huo: { type: "spine", dir: "势周瑜_雄姿火", action: "play", skelType: "json", fit: "cover", scale: 1, duration: 2150, bgm: "ext:武将特效/audio/skill/势周瑜_雄姿火_BGM.mp3", disableMask: false },
	szy_shui: { type: "spine", dir: "势周瑜_雄姿水", action: "play", skelType: "json", fit: "cover", scale: 1, duration: 2150, bgm: "ext:武将特效/audio/skill/势周瑜_雄姿水_BGM.mp3", disableMask: false },

	// 势周瑜「雄姿」艺术字（常驻贴图，贴在手牌区上方 + 武将牌右手边）：金=还没发动雄姿 / 红=火（选项一）/ 蓝=水（选项二）
	// 极简骨架：1 骨 1 槽，区域附件就是整张 122×64 图；loop 常驻、duration 0 不卡流程
	szy_xiongzi_gold: { type: "spine", dir: "势周瑜_雄姿金", action: "play", skelType: "json", fit: "contain", scale: 1, duration: 0, loop: true, anchor: "handAvatar", layer: 0, disableMask: false },
	szy_xiongzi_fire: { type: "spine", dir: "势周瑜_雄姿红", action: "play", skelType: "json", fit: "contain", scale: 1, duration: 0, loop: true, anchor: "handAvatar", layer: 0, disableMask: false },
	szy_xiongzi_water: { type: "spine", dir: "势周瑜_雄姿蓝", action: "play", skelType: "json", fit: "contain", scale: 1, duration: 0, loop: true, anchor: "handAvatar", layer: 0, disableMask: false },

	// 势周瑜 技能名特效：炽沄(play1) / 焚涛(play2) / 焰洄(play3)，水形态=蓝、火形态=红；锚在发动者武将牌正中（anchor: player）
	szy_chiyun_water: { type: "spine", dir: "势周瑜_技能名_蓝", action: "play1", skelType: "json", fit: "contain", scale: 1, duration: 0, anchor: "player", disableMask: false },
	szy_chiyun_fire: { type: "spine", dir: "势周瑜_技能名_红", action: "play1", skelType: "json", fit: "contain", scale: 1, duration: 0, anchor: "player", disableMask: false },
	szy_fentao_water: { type: "spine", dir: "势周瑜_技能名_蓝", action: "play2", skelType: "json", fit: "contain", scale: 1, duration: 0, anchor: "player", disableMask: false },
	szy_fentao_fire: { type: "spine", dir: "势周瑜_技能名_红", action: "play2", skelType: "json", fit: "contain", scale: 1, duration: 0, anchor: "player", disableMask: false },
	szy_yanhui_water: { type: "spine", dir: "势周瑜_技能名_蓝", action: "play3", skelType: "json", fit: "contain", scale: 1, duration: 0, anchor: "player", disableMask: false },
	szy_yanhui_fire: { type: "spine", dir: "势周瑜_技能名_红", action: "play3", skelType: "json", fit: "contain", scale: 1, duration: 0, anchor: "player", disableMask: false },

	// —— 势魏延（壮誓横幅用 fit "width"：等比按宽度铺满、居中不裁切）——
	wy_tongchang: { type: "spine", dir: "势魏延_壮誓", action: "play", skelType: "json", fit: "width", scale: 1, duration: 2170, disableMask: false },
	wy_yinzhan: { type: "spine", dir: "势魏延_壮誓_觉醒", action: "play", skelType: "json", fit: "width", scale: 1, duration: 2170, disableMask: false },
	// 忠傲使命演出：同一骨骼两条动画（play1 失败 / play2 成功，各 4s）
	wy_zhongao_fail: { type: "spine", dir: "势魏延_忠傲", action: "play1", skelType: "json", fit: "cover", scale: 1, duration: 4000, disableMask: false },
	wy_zhongao_achieve: { type: "spine", dir: "势魏延_忠傲", action: "play2", skelType: "json", fit: "cover", scale: 1, duration: 4000, disableMask: false },

	// 势魏延「狂骨」艺术字（忠傲使命成功后常驻，锦在 handAvatar 那个角）：先播 play1 显现（4s）→ 再接 play2 循环
	wy_kuanggu_in: { type: "spine", dir: "势魏延_狂骨", action: "play1", skelType: "json", fit: "contain", scale: 1, duration: 0, anchor: "handAvatar", layer: 0, disableMask: false },
	// 常驻段：play2 循环；framingAction 沿用 play1 的取景框，尺寸/位置不会跳
	wy_kuanggu_hold: { type: "spine", dir: "势魏延_狂骨", action: "play2", framingAction: "play1", skelType: "json", fit: "contain", scale: 1, duration: 0, loop: true, anchor: "handAvatar", layer: 0, disableMask: false },

	// 势魏延「狂骨」发动时的技能名特效（随机三选一，1.5s）：同一骰架三条动画 play1/2/3
	wy_kgfd1: { type: "spine", dir: "势魏延_狂骨发动", action: "play1", skelType: "json", fit: "contain", scale: 1, duration: 0, anchor: "player", disableMask: false },
	wy_kgfd2: { type: "spine", dir: "势魏延_狂骨发动", action: "play2", skelType: "json", fit: "contain", scale: 1, duration: 0, anchor: "player", disableMask: false },
	wy_kgfd3: { type: "spine", dir: "势魏延_狂骨发动", action: "play3", skelType: "json", fit: "contain", scale: 1, duration: 0, anchor: "player", disableMask: false },

	// 势魏延 忠傲使命失败时：在进度条那块位置播的「狂骨碎裂」动画（anchor: progressBar = 进度条的位置）
	// fit: cover（填满条高）——contain 会被条宽限制得只有条那么宽，且被 2D 进度条盖住看不见
	wy_kuanggu_jdt: { type: "spine", dir: "势魏延_狂骨碎裂", action: "play", skelType: "json", fit: "cover", scale: 1, duration: 0, localOnly: true, anchor: "progressBar", disableMask: false },

	// —— 手杀曹髦（决进 5.67s / 阵亡 12.8s，阵亡只停 1s 以免卡住宿死流程）——
	cm_juejin: { type: "spine", dir: "手杀曹髦_决进", action: "play", skelType: "json", fit: "cover", scale: 1, duration: 5670, audio: "ext:武将特效/audio/skill/手杀曹髦_决进_音效.mp3", extra: [], disableMask: false }, // 决进：条带已并入主体骨架（合并版 8 页 / 699 骨 / 258 槽），不再有单独的条带层
	cm_zhenwang: { type: "spine", dir: "手杀曹髦_阵亡", action: "play", skelType: "json", fit: "cover", scale: 1, duration: 2000, disableMask: false }, // duration 2000 - 1s = 实际停顿 1 秒（注释说的「只停 1s」）

	// —— 玄司马昭（昭凶全屏演出 3.33s）——
	xzsz_zhaoxiong: { type: "spine", dir: "玄司马昭_昭凶", action: "play", skelType: "json", fit: "cover", scale: 1, duration: 3330, audio: "ext:武将特效/audio/skill/玄司马昭_昭凶_音效.mp3", disableMask: false },

	// —— 势太史慈（振锋四将面：同一骨骼 4 条动画 play2~play5）——
	tsj_banner1: { type: "spine", dir: "势太史慈_振锋", action: "play2", skelType: "json", fit: "width", scale: 1, duration: 2130, disableMask: false },
	tsj_banner2: { type: "spine", dir: "势太史慈_振锋", action: "play3", skelType: "json", fit: "width", scale: 1, duration: 2130, disableMask: false },
	tsj_banner3: { type: "spine", dir: "势太史慈_振锋", action: "play4", skelType: "json", fit: "width", scale: 1, duration: 2100, disableMask: false },
	tsj_banner4: { type: "spine", dir: "势太史慈_振锋", action: "play5", skelType: "json", fit: "width", scale: 1, duration: 2130, disableMask: false },

	// —— 势赵云（手杀素材；本体 pot_zhaoyun，武翊 potwuyi / 摧锋 potcuifeng）——
	// 手牌区龙鳞：flipbook 逐帧换图，循环播（条件写在 src/handfx.js：武翊集齐 4 个基本牌名）
	// anchor: "hand" → 按手牌区元素的屏幕矩形自适应（每帧现取，不缓存）
	szy_hand: { type: "spine", dir: "势赵云_手牌区", action: "play", skelType: "skel", fit: "cover", scale: 1, duration: 0, loop: true, anchor: "hand", disableMask: false },
	// 武翊「视为使用」的杀/闪：普通杀（黑金）/ 雷杀（蓝银）/ 火杀（红金）/ 闪
	szy_sha: { type: "spine", dir: "势赵云_杀", action: "play", skelType: "skel", fit: "cover", scale: 1, duration: 0, disableMask: false },
	szy_leisha: { type: "spine", dir: "势赵云_雷杀", action: "play", skelType: "skel", fit: "cover", scale: 1, duration: 0, disableMask: false },
	szy_huosha: { type: "spine", dir: "势赵云_火杀", action: "play", skelType: "skel", fit: "cover", scale: 1, duration: 0, disableMask: false },
	szy_shan: { type: "spine", dir: "势赵云_闪", action: "play", skelType: "skel", fit: "cover", scale: 1, duration: 0, disableMask: false },
	// 势赵云「武翊」四档：框放大（四档摸到 4 之后那一下）+ 框粒子（击杀后常驻）
	// 跟其他特效一样全屏播（位置/大小用测试台调）；localOnly: 只给本地玩家播
	// allowRepeat：不去 600ms 同素材去重，每次发动都真的播
	// anchor: "self" → 按本地玩家武将框（game.me.node.avatar）的屏幕矩形自适应
	szy_frame_big: { type: "spine", dir: "势赵云_框放大", action: "play", skelType: "skel", fit: "contain", scale: 1, duration: 0, localOnly: true, allowRepeat: true, anchor: "self", disableMask: false },
	szy_frame_particle: { type: "spine", dir: "势赵云_框粒子", action: "play", skelType: "skel", fit: "contain", scale: 1, duration: 0, loop: true, localOnly: true, anchor: "self", disableMask: false },
	// 手杀神马超（mb_shen_machao）：寂灭 / 霆威 / 驭雳（雷杀受击 + 免伤）
	// 寂灭：duration 5830 → 默认停顿 4.83s（= 动画全长，「造成伤害前放完动画」）
	smc_jimie: { type: "spine", dir: "手杀神马超_寂灭", action: "play", skelType: "json", fit: "cover", scale: 1, duration: 5830, disableMask: false },
	// 霆威：play1 → then play2 定格；只在目标真的被横置（link 事件发生）时播
	smc_tingwei: { type: "spine", dir: "手杀神马超_霆威", action: "play1", skelType: "json", fit: "cover", scale: 1, duration: 0, anchor: "player", disableMask: false },
	// 霆威·定格单帧（play2）：一直浮在被横置的目标将面上（loop；handfx 的 600ms 轮询按「目标还横着没」增减）
	smc_tingwei_hold: { type: "spine", dir: "手杀神马超_霆威_定格", action: "play2", framingAction: "play1", skelType: "json", fit: "cover", scale: 1, duration: 0, loop: true, anchor: "player", disableMask: false },
	// 驭雳②：受到雷电伤害、免伤时
	smc_huixue: { type: "spine", dir: "手杀神马超_驭雳免伤", action: "play", skelType: "json", fit: "cover", scale: 1, duration: 0, anchor: "player", disableMask: false },
	// 驭雳①：他造成的伤害（改成雷电 / +1）→ 两条雷杀受击一起播（2 为 1 的 extra）；层级压到将面下
	smc_leisha1: { type: "spine", dir: "手杀神马超_驭雳雷杀1", action: "play", skelType: "json", fit: "cover", scale: 1, duration: 0, extra: "smc_leisha2", anchor: "player", layer: -1, disableMask: false },
	smc_leisha2: { type: "spine", dir: "手杀神马超_驭雳雷杀2", action: "play", skelType: "json", fit: "cover", scale: 1, duration: 0, anchor: "player", layer: -1, follow: "smc_leisha1", disableMask: false },
	// 神马超：寂灭光柱——一直浮在「霓」进度条上（loop；锚点 progressBar = 进度条那块位置；管理在 handfx 600ms 轮询里）
	// fit: cover（填满条高 → 比进度条宽，才看得到；contain 时只有条那么宽、被 2D 进度条完全盖住）
	// scale 1.3：光柱素材自身带透明边，×1.3 才包得住整条进度条（长度多于条高）
	smc_jimie_bar: { type: "spine", dir: "神马超_寂灭柱", action: "play", skelType: "json", fit: "cover", scale: 1.3, duration: 0, loop: true, anchor: "progressBar", disableMask: false },
	// 手杀神姜维（mb_shen_jiangwei）：神霈（横幅+金边）/ 回天（全身像+金边）/ 回天死亡
	// duration 比动画时长多 1000 → 默认停顿 = 动画全长（神霈/回天 2.83s → 3830；死亡 5.0s → 6000），让游戏等播完
	sjw_shenpei: { type: "spine", dir: "手杀神姜维_神霈", action: "play", skelType: "json", fit: "contain", scale: 1, duration: 3830, extra: ["sjw_shenpei_mask"], disableMask: false },
	// 神霈的金边：play1 展开(0.767s) → then play2 从 0.8s 起循环；跟主体取景框（followScale 1.0187）
	sjw_shenpei_mask: { type: "spine", dir: "手杀神姜维_金边", action: "play1", skelType: "json", fit: "contain", scale: 1, duration: 0, follow: "sjw_shenpei", followScale: 1.0187, then: { action: "play2", delay: 0.8, loop: true }, disableMask: false },
	// 回天（普通分支）：启用骨架自带裁切（只露一条脸的横窗，disableMask:false）
	sjw_huitian: { type: "spine", dir: "手杀神姜维_回天", action: "play", skelType: "json", fit: "contain", scale: 1, duration: 3830, extra: ["sjw_huitian_mask"], disableMask: false },
	// 回天的金边：跟神霈一样 play1 → then play2（0.8s 起循环，12-19 06:10 更正）；按【启用裁切后的脸窗】（1358×358）定比例 ×1.0183；followOwn 留着可微调
	sjw_huitian_mask: { type: "spine", dir: "手杀神姜维_金边", action: "play1", then: { action: "play2", delay: 0.8, loop: true }, skelType: "json", fit: "contain", scale: 1, duration: 0, follow: "sjw_huitian", followScale: 1.0183, followOwn: true, disableMask: false },
	// 回天·死亡（roundStart 分支）：5s
	sjw_die: { type: "spine", dir: "手杀神姜维_回天死亡", action: "play", skelType: "json", fit: "contain", scale: 1, duration: 6000, disableMask: false },

	// 谋关羽（sb_guanyu）：武圣横幅（出牌阶段开始时选定目标那一刻播）
	// duration 3167 → 默认停顿 2.167s（＝动画全长），可在测试台「暂停」模式单独改
	mgy_wusheng: { type: "spine", dir: "手杀谋关羽_武圣", action: "play", skelType: "json", fit: "width", scale: 1, duration: 3167, disableMask: false },

	// 谋吕布（sb_lvbu）：无双② 的 +1 加伤吃上且没被减掉 → 敌方（受击者）受到伤害时播
	// 结构照神马超雷杀那对：两条素材两个目录（各一套骨架）、主体带 extra、第二条 follow 跟随（位置 / 大小 / 调参全跟主体走）
	// 播放顺序不变：play1 戟旋斩先播，到它 0.6333s 的 Bomb 事件（方天画戟劈下去那一下）才起 2 = play2 金色爆裂（1.0s）
	// （用叠加层的 delay 0.6333s 起播）——不能同目录：同骨架会让 play2 把 play1 顶掉
	mlb_wushuang1: { type: "spine", dir: "谋吕布_无双1", action: "play1", skelType: "skel", fit: "cover", scale: 1, duration: 933, anchor: "player", disableMask: false, extra: "mlb_wushuang2" },
	mlb_wushuang2: { type: "spine", dir: "谋吕布_无双2", action: "play2", skelType: "skel", fit: "cover", scale: 1, duration: 0, delay: 0.6333, anchor: "player", follow: "mlb_wushuang1", disableMask: false },
};

// ===== 胜利语音表（对局胜利后按「武将 + 形态」播一条）=====
// 顺序即优先级：带 when 的形态条目写在同武将的兜底条目之前
// when 支持的字段：awaken（技能在 awakenedSkills 里）/ skin（皮肤名命中）/ notSkin（皮肤名不命中）
export const FX_VICTORY = [
	{ id: "szy_xiongzi", label: "势周瑜·已发动雄姿", char: ["pot_zhouyu"], when: { awaken: "potxiongzi" }, audio: "ext:武将特效/audio/victory/势周瑜_胜利_已发动雄姿.mp3" },
	{ id: "szy_none", label: "势周瑜·未发动雄姿", char: ["pot_zhouyu"], audio: "ext:武将特效/audio/victory/势周瑜_胜利_未发动雄姿.mp3" },
	{ id: "wy_achieve", label: "势魏延·忠傲成功", char: ["pot_weiyan"], when: { awaken: "potzhongao", notSkin: "pot_weiyan_fail" }, audio: "ext:武将特效/audio/victory/势魏延_胜利_使命成功.mp3" },
	{ id: "wy_fail", label: "势魏延·忠傲失败", char: ["pot_weiyan"], when: { awaken: "potzhongao", skin: "pot_weiyan_fail" }, audio: "ext:武将特效/audio/victory/势魏延_胜利_使命失败.mp3" },
	{ id: "wy_none", label: "势魏延·未觉醒", char: ["pot_weiyan"], audio: "ext:武将特效/audio/victory/势魏延_胜利_未觉醒.mp3" },
	{ id: "tsj", label: "势太史慈", char: ["pot_taishici"], audio: "ext:武将特效/audio/victory/势太史慈_胜利.mp3" },
	{ id: "cm", label: "手杀曹髦", char: ["mb_caomao"], audio: "ext:武将特效/audio/victory/手杀曹髦_胜利.mp3" },
	{ id: "szz_zhaoxiong", label: "玄司马昭·已发动昭凶", char: ["mb_simazhao"], when: { awaken: "mbzhaoxiong" }, audio: "ext:武将特效/audio/victory/玄司马昭_胜利_已发动昭凶.mp3" },
	{ id: "szz_none", label: "玄司马昭·未发动昭凶", char: ["mb_simazhao"], audio: "ext:武将特效/audio/victory/玄司马昭_胜利_未发动昭凶.mp3" },
	{ id: "weiz_szy", label: "势赵云", char: ["pot_zhaoyun"], audio: "ext:武将特效/audio/victory/势赵云_胜利.mp3" },
	{ id: "sjw", label: "手杀神姜维", char: ["mb_shen_jiangwei"], audio: "ext:武将特效/audio/victory/手杀神姜维_胜利.mp3" },
	{ id: "smc", label: "手杀神马超", char: ["mb_shen_machao"], audio: "ext:武将特效/audio/victory/手杀神马超_胜利.mp3" },
	{ id: "sb_lvbu", label: "谋吕布", char: ["sb_lvbu"], audio: "ext:武将特效/audio/victory/谋吕布_胜利.mp3" },
];

// ===== 2. 层级与规则常量 =====
// 特效画布的层级：需要盖住对话框等界面时调大（相对 CSS 层叠，不是同层比较）
const FX_Z_INDEX = 9999999;

/*
 * 特效画布挂在 body，#window 自身没有 z-index（不是一个独立层叠上下文），
 * 所以游戏内各层的 z-index 会直接与画布比较。layout/*.css 实测值：
 *   #system 3 / .dialog 4 / .dialog.popped 5 / #control 5 / #window > .damage 5
 *   .player / 卡面 / 手牌类 6~7 / #shortcut 10 / #arena > canvas 10
 *   #window > .poplayer 20 / .dice-container 50 / .connectlayer 100
 *   .loading-screen 31415926
 * 阈值参考：≥8 盖住棋盘与卡面，≥21 盖住弹窗层，≥101 盖住联网/分页层，
 * > 31415926 连加载画面一起盖住。
 */
export const FX_Z_PRESETS = {
	same: "0", // 最低档：与 #window 同级，会被卡面(6~7)盖住，仅调试用
	cards: "8", // 盖住棋盘/卡面/对话框，弹窗层(20)以上仍会盖住它
	poplayer: "21", // 盖住 .poplayer(20)
	normal: String(FX_Z_INDEX), // 盖住全部游戏界面
	loading: "31415927", // 连 .loading-screen（31415926）也压过去
	top: "2147483000", // 顶到 z-index 上限量级
};


// 手杀神马超「霆」进度条满格数：progress.js 的竖条 与 handfx.js 的寂灭光柱 共用一份
export const FX_SMC_FULL = 6;

// 势魏延「壮誓」横幅：同一骨架、只换图集的逐帧动画（49 帧 / 2.167s）
export const FX_WEIYAN_LOSE = "wy_tongchang"; // 未觉醒
export const FX_WEIYAN_AWAKEN = "wy_yinzhan"; // 已觉醒（pot_weiyan_achieve 皮肤）
export const FX_WEIYAN_SKIN = "pot_weiyan_achieve";

// 测试台显示名与顺序（素材内部键名不变，只影响面板显示）
// 完整排序（按武将分组，extra / 跟随层紧跟在各自主体后面）
export const FX_MEDIA_ORDER = [
	// 势周瑜
	"szy_enter", "szy_huo", "szy_shui",
	"szy_xiongzi_gold", "szy_xiongzi_fire", "szy_xiongzi_water",
	"szy_chiyun_water", "szy_chiyun_fire", "szy_fentao_water", "szy_fentao_fire", "szy_yanhui_water", "szy_yanhui_fire",
	// 势魏延
	"wy_tongchang", "wy_yinzhan", "wy_zhongao_achieve", "wy_zhongao_fail",
	"wy_kuanggu_in", "wy_kuanggu_hold",
	"wy_kgfd1", "wy_kgfd2", "wy_kgfd3", "wy_kuanggu_jdt",
	// 手杀曹髦
	"cm_juejin", "cm_zhenwang",
	// 玄司马昭
	"xzsz_zhaoxiong",
	// 势太史慈
	"tsj_banner1", "tsj_banner2", "tsj_banner3", "tsj_banner4",
	// 势赵云
	"szy_hand", "szy_sha", "szy_leisha", "szy_huosha", "szy_shan", "szy_frame_big", "szy_frame_particle",
	// 手杀神马超
	"smc_jimie", "smc_tingwei", "smc_tingwei_hold", "smc_huixue", "smc_leisha1", "smc_leisha2", "smc_jimie_bar",
	// 手杀神姜维
	"sjw_shenpei", "sjw_shenpei_mask", "sjw_huitian", "sjw_huitian_mask", "sjw_die",
	// 谋关羽
	"mgy_wusheng",
	// 谋吕布
	"mlb_wushuang1", "mlb_wushuang2",
];

// 测试台「武将」筛选行：一个武将一组（keys 同时决定列表里的先后——按武将分组排）
// 伪素材键（prog_* 进度条 / 数字）也归到对应武将组里
export const FX_MEDIA_GROUPS = [
	{
		label: "势周瑜",
		keys: ["szy_enter", "szy_huo", "szy_shui", "szy_xiongzi_gold", "szy_xiongzi_fire", "szy_xiongzi_water", "szy_chiyun_water", "szy_chiyun_fire", "szy_fentao_water", "szy_fentao_fire", "szy_yanhui_water", "szy_yanhui_fire"],
	},
	{
		label: "势魏延",
		keys: ["wy_tongchang", "wy_yinzhan", "wy_zhongao_achieve", "wy_zhongao_fail", "wy_kuanggu_in", "wy_kuanggu_hold", "wy_kgfd1", "wy_kgfd2", "wy_kgfd3", "wy_kuanggu_jdt", "prog_weiyan"],
	},
	{ label: "手杀曹髦", keys: ["cm_juejin", "cm_zhenwang", "prog_caomao", "prog_num_caomao", "prog_cm_btn", "halo_cm"] },
	{ label: "玄司马昭", keys: ["xzsz_zhaoxiong"] },
	{ label: "势太史慈", keys: ["tsj_banner1", "tsj_banner2", "tsj_banner3", "tsj_banner4"] },
	{ label: "势赵云", keys: ["szy_hand", "szy_sha", "szy_leisha", "szy_huosha", "szy_shan", "szy_frame_big", "szy_frame_particle", "wuyi_szy"] },
	{
		label: "手杀神马超",
		keys: ["smc_jimie", "smc_tingwei", "smc_tingwei_hold", "smc_huixue", "smc_leisha1", "smc_leisha2", "smc_jimie_bar", "prog_smc", "prog_num_smc"],
	},
	{ label: "手杀神姜维", keys: ["sjw_shenpei", "sjw_shenpei_mask", "sjw_huitian", "sjw_huitian_mask", "sjw_die"] },
	{ label: "谋关羽", keys: ["mgy_wusheng"] },
	{ label: "谋吕布", keys: ["mlb_wushuang1", "mlb_wushuang2"] },
];

// 伪素材键：手杀曹髦「向死存魏」光环（DOM 图标，不是 spine 素材；只在测试台存调参，实际画在 src/halo.js）
export const FX_HALO_KEYS = ["halo_cm"];

// 伪素材键：势赵云「武翊」阶段徽记（壹/贰/叁/肆，DOM 图标；测试台存调参，实际画在 src/wuyiIcon.js）
export const FX_WUYI_KEYS = ["wuyi_szy"];

export const FX_MEDIA_LABELS = {
	szy_enter: "势周瑜亮剑",
	szy_huo: "势周瑜雄姿火",
	szy_shui: "势周瑜雄姿水",
	szy_xiongzi_gold: "势周瑜雄姿字（金）",
	szy_xiongzi_fire: "势周瑜雄姿字（火）",
	szy_xiongzi_water: "势周瑜雄姿字（水）",
	szy_chiyun_water: "势周瑜炽沄（水）",
	szy_chiyun_fire: "势周瑜炽沄（火）",
	szy_fentao_water: "势周瑜焚涛（水）",
	szy_fentao_fire: "势周瑜焚涛（火）",
	szy_yanhui_water: "势周瑜焰洄（水）",
	szy_yanhui_fire: "势周瑜焰洄（火）",
	wy_tongchang: "势魏延壮誓",
	wy_yinzhan: "势魏延壮誓（使命成功）",
	wy_zhongao_achieve: "势魏延忠傲（使命成功）",
	wy_kuanggu_in: "势魏延狂骨（显现）",
	wy_kuanggu_hold: "势魏延狂骨（常驻）",
	wy_kgfd1: "势魏延狂骨发动 1",
	wy_kgfd2: "势魏延狂骨发动 2",
	wy_kgfd3: "势魏延狂骨发动 3",
	wy_kuanggu_jdt: "势魏延狂骨碎裂",
	wy_zhongao_fail: "势魏延忠傲（使命失败）",
	cm_zhenwang: "手杀曹髦阵亡",
	cm_juejin: "手杀曹髦决进",
	xzsz_zhaoxiong: "玄司马昭昭凶",
	tsj_banner1: "势太史慈弓形态",
	tsj_banner2: "势太史慈短刀形态",
	tsj_banner3: "势太史慈剑形态",
	tsj_banner4: "势太史慈长枪形态",
	szy_hand: "势赵云手牌区龙鳞",
	szy_sha: "势赵云杀（普通）",
	szy_leisha: "势赵云杀（雷杀）",
	szy_huosha: "势赵云杀（火杀）",
	szy_shan: "势赵云闪",
	szy_frame_big: "势赵云框放大",
	szy_frame_particle: "势赵云框粒子",
	smc_jimie: "神马超寂灭",
	smc_tingwei: "神马超霆威连环",
	smc_tingwei_hold: "神马超霆威连环·定格",
	smc_huixue: "神马超驭雳免伤",
	smc_leisha1: "神马超驭雳雷杀1",
	smc_leisha2: "神马超驭雳雷杀2",
	smc_jimie_bar: "神马超寂灭光柱",
	sjw_shenpei: "神姜维神霈",
	sjw_huitian: "神姜维回天",
	sjw_die: "神姜维回天死亡",
	sjw_shenpei_mask: "神姜维神霈·金边",
	sjw_huitian_mask: "神姜维回天·金边",
	mgy_wusheng: "谋关羽武圣",
	mlb_wushuang1: "谋吕布无双1",
	mlb_wushuang2: "谋吕布无双2",
	// —— 测试台里的「进度条」伪素材键（不是 spine 素材，只存调参；画在 src/progress.js）——
	prog_smc: "神马超进度条",
	prog_num_smc: "神马超进度条数字",
	prog_weiyan: "势魏延进度条",
	prog_caomao: "曹髦进度条",
	prog_num_caomao: "曹髦进度条数字",
	prog_cm_btn: "曹髦进度条按钮",
	halo_cm: "手杀曹髦光环",
	wuyi_szy: "势赵云武翊徽记",
};


// 势太史慈振锋：将面（皮肤）→ 横幅动画名
export const FX_TSJ_SKIN_ANIM = {
	pot_taishici_shadow1: "tsj_banner1", // 弓形态（回复 2 点体力 / 未修改）
	pot_taishici_shadow2: "tsj_banner2", // 短刀形态（X = 已损失体力值）
	pot_taishici_shadow3: "tsj_banner3", // 剑形态（X = 当前体力值）
	pot_taishici_shadow4: "tsj_banner4", // 长枪形态（X = 场上存活角色数）
};

// 叠加层（被别的素材 extra 引用的）层级为 1，保证绘在主体之上
export function fxLayerOf(mediaKey) {
	for (const key of Object.keys(FX_MEDIA)) {
		const conf = FX_MEDIA[key];
		const extra = conf && conf.extra;
		if (extra === mediaKey || (Array.isArray(extra) && extra.includes(mediaKey))) {
			return 1;
		}
	}
	return 0;
}

// 扩展版本（改这里 + info.json 的 version + assets.manifest.json 的 version，三处必须一致）
// 2.0 = 正式版（整体修复版）：不再带时间戳；发仓库的包另外单独编号
export const FX_VERSION = "2.0";
