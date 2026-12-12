import { addItem, hasItem } from "../game/state.ts";
import { isMirrorWorldTuned, isWardrobeMirrorSolved, normalizeWardrobeDials } from "../game/wardrobeMirror.ts";
import { isLloydBoxSolved, normalizeLloydBoxDials } from "../game/lloydBox.ts";
import type { Choice, GameState, Scene, SceneId } from "../game/types.ts";

// 这里只放剧情、选项和发生效果的时机；字号与背景在样式和页面入口中维护。
const walk: Choice = {
  id: "walk", text: "继续行进",
  available: state => !state.flags.enteredInn || state.forestSteps < 13,
  apply: state => ({ ...state, forestSteps: Math.min(13, state.forestSteps + 1) }),
  next: state => {
    if (state.forestSteps >= 10) {
      if (!state.flags.enteredInn) return "escape";
      return state.scene === "forest" ? "entrance" : "forest";
    }
    return state.forestSteps === 3 ? "ruins" : "forest";
  },
};
const toInn: Choice = { id: "approach", text: "向旅馆走去", next: "entrance" };
// 从旧村庄回旅馆先经过林间道路，保留 id 以免影响既有路线与存档语义。
const toInnFromRuins: Choice = { ...toInn, next: "forestRoad" };
const toRuins: Choice = { id: "ruins", text: "回到村庄遗迹", next: "ruins" };
// 玩家已经见过足够多的变化后，可以把剩余的赶路合并为一次明确决定。
const keepWalking: Choice = {
  id: "keep-walking", text: "不再停下，沿路一直走", next: "escape",
  available: state => !state.flags.enteredInn && state.forestSteps >= 5 && state.forestSteps < 10,
  apply: state => ({ ...state, forestSteps: 10 }),
};

const forestParagraphs: Record<number, string[]> = {
  1: ["你收回目光，继续向森林深处走去。", "暗夜的密林和乌鸦的叫声，逐渐扰乱了你的判断。你已经说不清自己走了多久。", "模模糊糊中，前方又出现了那间旅馆。"],
  2: ["你绕开路边折断的树枝，又走了很远。", "灯光再次浮现在树影之间。那根折断的树枝，就在你的脚边。", "旅馆门前的漆面有些剥落。你记得刚才走过时，那里还是光滑的。"],
  4: ["你沿着另一侧的林缘走去。", "雪地里留着一串脚印。你停下比了比，鞋底的缺口和你的完全一样。"],
  5: ["乌鸦从树枝上飞起，落向前方。", "走近后，你看见那棵树上仍蹲着一只乌鸦，脚下压着同一根弯曲的枝条。", "灯下的招牌褪了色，屋檐边垂着一块开裂的旧木板。树林却没有同样衰老。"],
  6: ["你选了背对灯光的方向。", "走过一段缓坡，窗里的光却从正前方照了过来。"],
  7: ["一块歪斜的路牌立在雪里，字迹已经磨损。", "你从左侧绕过去。再次碰到它时，牌面朝向了相反的方向。"],
  8: ["你低下头，只盯着自己的脚步。", "鞋尖踢到一根折断的树枝。你还记得它的形状。", "旅馆的一扇窗已被木板钉住。招牌斜挂着，像在风雪里站了几十年。唯独门内的灯仍亮着。"],
  9: ["旅馆又出现在前面，窗户里的光依然温暖。", "你没有停下。风把身后的脚印一点点填平。"],
};
// 进过旅馆后的林路仍可探索，但不再通向「一直向前」结局。
// 每次给出不同的环境反馈，让玩家从故事里察觉这条路已变。
const forestAfterEntry: Record<number, string> = {
  1: "你回头时，看见自己刚从旅馆门里出来时留下的脚印。它们一直延伸到这条路上。",
  2: "你绕过那根折断的树枝，回头再看时，它又躺在脚边；树缝里的灯光也没有离远。",
  4: "那串与你鞋底相同的脚印，最后消失在一片被人踩平的门前积雪里。",
  5: "乌鸦没有叫。远处却传来一声轻响，像有人替你合上了门。",
  6: "坡后的灯光比刚才更近，像整间旅馆悄悄挪到了路前。",
  7: "路牌背面有一道划痕，像有人沿着通往旅馆的那一面反复摸过。",
  8: "你低头走了很久，鞋尖仍碰到那根熟悉的断枝，灯光也没有被抛在身后。",
  9: "风抹掉了身后的脚印。那扇亮窗仍正对着你，像在等你回来。",
};

export const openingScenes: Record<SceneId, (state: GameState) => Scene> = {
  arrival: () => ({
    location: "森林边缘", title: "风雪中的灯光",
    paragraphs: ["1860 年的一个雪夜。经过长途跋涉，你的脚步已经越来越沉。", "风穿过暗处的树枝。前方，一间旅馆的窗户透出昏黄的灯光。", "你在路边停了下来。"],
    choices: [toInn, { ...walk, text: "不顾疲惫，继续赶路" }],
  }),
  forest: state => ({
    location: "林间小路", title: state.time === "morning" ? "林间的旧路" : "又一盏熟悉的灯",
    paragraphs: state.flags.enteredInn && state.forestSteps >= 10
      ? ["你向林外走到腿发麻，脚下的路却渐渐变成旅馆门前那条。", "你想起自己跨进那扇门时，靴底在门槛上磕了一下。现在无论朝哪边走，亮着灯的窗总会重新出现在前方。", ...(state.forestSteps >= 13 ? ["我已经沿这条路试了太多次。再往前，不过是再回到那扇门前。"] : [])]
      : [
          ...(state.time === "morning"
            ? ["天色已经亮了，你沿着林间的路继续走。", ...(forestParagraphs[state.forestSteps] ?? ["穿过树影，那间旅馆仍然出现在道路尽头。"]).slice(-1)]
            : forestParagraphs[state.forestSteps] ?? ["穿过树影，那间旅馆仍然出现在道路尽头。"]),
          ...(state.flags.enteredInn && forestAfterEntry[state.forestSteps] ? [forestAfterEntry[state.forestSteps]] : []),
        ],
    choices: [toInn, state.flags.enteredInn ? { ...walk, text: "继续寻找出路" } : walk, keepWalking, { ...toRuins, available: current => current.forestSteps >= 3 }],
  }),
  ruins: state => ({
    location: "村庄遗迹", title: state.time === "night" ? "雪下的石头" : "荒废的村庄",
    paragraphs: state.time === "night"
      ? ["林木之间，你看见了不一样的东西：几块墓碑，以及石材制成的村庄残骸。", "墙体大半已经坍塌。你靠近一处背风的角落，疲惫让视线有些模糊。", ...(state.flags.enteredInn ? ["你明明背对旅馆而行，却又走到了这些石头前。"] : [])]
      : ["天亮后，遗迹的轮廓逐渐清楚。这片地方以前似乎是一座村庄。", "几栋小屋已经半塌，门牌或悬挂在墙上，或落在积雪里。", ...(state.flags.enteredInn ? ["你从旅馆门前出发，还是绕回了这片遗迹。"] : state.forestSteps >= 5 ? ["林间那间旅馆的屋檐比初见时更旧，眼前的残屋却没有继续坍塌。"] : [])],
    choices: state.time === "night" ? [
      { id: "search", text: "强撑着调查一番", next: "tiredSearch" },
      { id: "rest", text: "稍作休息，再搜寻附近", next: "ringFind", available: current => !current.flags.ringFound },
      { id: "wait-morning", text: "在背风处休息到天亮", next: "ruins", apply: current => ({ ...current, day: current.day + 1, time: "morning", flags: { ...current.flags, ruinsSeen: true } }) },
      state.flags.enteredInn ? { ...walk, text: "继续寻找出路" } : walk, keepWalking, toInnFromRuins,
    ] : [
      { id: "house", text: state.flags.portraitSeen ? "再看看半塌的小屋" : "调查半塌的小屋", next: "portrait", apply: current => ({ ...addItem(current, "portrait"), flags: { ...current.flags, portraitSeen: true, ruinsSeen: true } }) },
      { id: "doorplates", text: "查看散落的门牌", next: "doorplates", apply: current => ({ ...current, flags: { ...current.flags, doorplatesSeen: true, ruinsSeen: true } }) },
      { id: "search-ring", text: "查看废墟中的亮点", next: "ringFind", available: current => !current.flags.ringFound },
      state.flags.enteredInn ? { ...walk, text: "继续寻找出路" } : walk, keepWalking, toInnFromRuins,
    ],
  }),
  tiredSearch: () => ({
    location: "村庄遗迹", title: "疲惫的侵扰",
    paragraphs: ["你试着沿墙摸索，可只能模模糊糊地感到石头硌着手掌。", "眼下的疲惫，让你无法再仔细分辨这里的东西。"],
    choices: [{ id: "rest", text: "先找个背风的地方休息", next: "ruins" }, toInnFromRuins],
  }),
  ringFind: state => ({
    location: "村庄遗迹", title: "石槛边的微光",
    paragraphs: state.flags.ringFound
      ? ["坍塌的橡木门楣旁边已经没有别的东西了。"]
      : ["稍微缓过气来后，你俯下身，走近坍塌的石墙根。", "厚重的旧橡木门楣与半扇破门板交错压在积雪里，底下的石槛裂缝深处透出一点金属微光，徒手根本搬不动。"],
    choices: [
      { id: "uncover-ring", text: "试着撬开压住石缝的断木", next: "ringUncovered", available: current => !current.flags.ringFound },
      { id: "leave-ring", text: "回到遗迹旁", next: "ruins" },
    ],
  }),
  ringUncovered: () => ({
    location: "村庄遗迹", title: "撬开的石缝",
    paragraphs: ["尖头楔石把沉重的橡木门楣稳稳撑住。散落的碎雪间，石槛裂缝里静静躺着一枚旧金戒指，边缘泛着微弱的光。"],
    choices: [
      { id: "take-ring", text: "拾起戒指", next: "ruins", apply: current => ({ ...addItem(current, "ring"), flags: { ...current.flags, ringFound: true } }) },
      { id: "leave-ring", text: "先回到遗迹旁", next: "ruins" },
    ],
  }),
  portrait: () => ({
    location: "半塌的小屋", title: "画中的一家人",
    paragraphs: ["你走进一间半塌的小屋。地上的碎石下面，掩埋着一幅小小的全家福画像。", "你轻轻拾起它。画中人笑得很幸福，画框背面有稚嫩的笔迹：", "艾米莉的全家福，1682。", "你将画像收好，记下了这个名字和年份。"],
    choices: [toRuins],
  }),
  doorplates: () => ({
    location: "村庄遗迹", title: "留下来的名字",
    paragraphs: ["爱德华与艾米莉之家。劳埃德的陋室。山姆的肉铺……", "你逐一辨认门牌上的字迹，把还能看清的名字记了下来。"],
    choices: [toRuins],
  }),
  entrance: state => ({
    location: "旅馆外", title: "孤零零的旅馆",
    paragraphs: ["旅馆的规模不小，周围却看不到完整的村庄。门前右侧不远处，立着一口带雪顶的石井。", ...(state.flags.ruinsSeen ? ["想起那片村庄遗迹，你忽然觉得水井离旅馆太近了。"] : []), ...(state.flags.enteredInn ? ["你已经认得门内的暖意。回头望向来路，林间的脚印却像都朝着旅馆而来。", ...(state.forestSteps >= 5 ? ["门框上的漆又平整了。你记得自己在林中看见过那些裂痕。"] : [])] : state.forestSteps >= 8 ? ["门边的木板已被风蚀得发灰，招牌斜挂着；灯光却像第一次看见时一样亮。"] : state.forestSteps >= 5 ? ["招牌上的字迹比初见时淡了许多，屋檐裂开一道细缝。"] : state.forestSteps >= 2 ? ["门框上的新漆不知何时起了皮。"] : []), ...(state.flags.enteredInn && state.forestSteps >= 13 ? ["我不想再踏上那条只会绕回这里的路。也许该从旅馆本身寻找答案。"] : []), "再往前，就是旅馆的门。"],
    choices: [
      { id: "well", text: "走近水井看看", next: "well" },
      { id: "enter", text: "进入旅馆", next: "reception", apply: current => ({ ...current, flags: { ...current.flags, enteredInn: true, emilySawRing: current.flags.emilySawRing || hasItem(current, "ring") } }) },
      { ...walk, text: state.flags.enteredInn ? "沿来路试着离开" : "离开门前，继续赶路" },
      keepWalking,
      { ...toRuins, next: "forestRoad", available: current => current.forestSteps >= 3 },
    ],
  }),
  // 旅馆近处与村庄遗迹之间的常态过渡场景；夜/晨图由 GPT 生成，未到位前 sceneArt 用森林图占位。
  forestRoad: state => ({
    location: "旅馆外 · 林间道路",
    title: state.time === "morning" ? "雪后的旧路" : "通往旧村的路",
    paragraphs: state.time === "morning"
      ? ["雪后的旧路比夜里清楚些。被压实的两道旧辙一直伸进林间，尽头被树影遮住。"]
      : ["道路沿着一道缓坡伸进云杉之间。风从树梢上筛下细雪，脚下的旧辙冻得发硬。"],
    choices: [
      { id: "road-to-inn", text: "沿路回旅馆近处", next: "entrance" },
      { id: "road-to-ruins", text: "沿路前往村庄遗迹", next: "ruins", available: current => current.forestSteps >= 3 || current.flags.ruinsSeen },
    ],
  }),
  well: state => {
    const keyReady = state.ringDroppedOnDay !== null && state.day > state.ringDroppedOnDay && !hasItem(state, "silverKey");
    return {
      location: "旅馆外 · 水井", title: keyReady ? "绷紧的井绳" : "平静的井水",
      paragraphs: [
        "井壁由石砖砌成，上面很潮湿，长满了苔藓。水面平静，看不出异样。",
        ...(state.time === "morning" ? ["天光下，你发现藤蔓已经爬到接近井沿的位置，像是很久没有人打理。"] : []),
        ...(state.flags.neighborWaterDrank ? ["潮湿的石沿让你想起隔壁那杯凉而微涩的水。这里只能闻到苔藓，无法确定它们是否相连。"] : state.flags.neighborWaterSeen ? ["井水的表面与你在隔壁客房看到的那杯水一样平静。"] : []),
        ...(keyReady ? ["井绳似乎被什么东西拉得很紧。"] : []),
      ],
      choices: [
        { id: "drop-ring", text: "把戒指丢下去试试", next: "ringDropped", available: current => hasItem(current, "ring"), apply: current => ({ ...current, inventory: current.inventory.filter(item => item !== "ring"), ringDroppedOnDay: current.day }) },
        { id: "pull-rope", text: "拉动井绳", next: "ropeSlips", available: () => keyReady },
        { id: "leave-well", text: "回到旅馆门前", next: "entrance" },
      ],
    };
  },
  ropeSlips: () => ({
    location: "旅馆外 · 水井", title: "滑开的井绳",
    paragraphs: ["你抓住井绳用力一拉。潮湿的绳子立刻从掌心滑过去，木桶只在井里轻轻晃了一下。", "井沿旁有一架旧轱辘，轮轴还算结实。"],
    choices: [{ id: "set-windlass", text: "把井绳搭上轱辘", next: "ropeOnWindlass" }, { id: "leave-rope", text: "先放开井绳", next: "well" }],
  }),
  ropeOnWindlass: () => ({
    location: "旅馆外 · 水井", title: "架在轮上的绳子",
    paragraphs: ["你将井绳压进轱辘的凹槽。绳子不再乱滑，可木桶的重量仍压着手指。", "若想稳住它，得先把松出的绳头绕在手上。"],
    choices: [{ id: "wrap-rope", text: "把绳头缠在手上", next: "ropeWrapped" }, { id: "leave-rope", text: "松开绳子，稍后再试", next: "well" }],
  }),
  ropeWrapped: () => ({
    location: "旅馆外 · 水井", title: "绷紧的掌心",
    paragraphs: ["你把绳头绕过掌心，握紧。井绳贴着皮肤绷住，轱辘可以转动了。", "木桶还沉在井下。"],
    choices: [{ id: "turn-windlass", text: "转动轱辘", next: "ropeWoundOnce" }, { id: "leave-rope", text: "松开绳子，稍后再试", next: "well" }],
  }),
  ropeWoundOnce: () => ({
    location: "旅馆外 · 水井", title: "井下的重量",
    paragraphs: ["轱辘缓缓转过半圈，湿绳一层层卷上木轴。井下传来木桶碰到石壁的闷响。", "你稳住手，再把轱辘往前带。"],
    choices: [{ id: "turn-windlass", text: "继续转动轱辘", next: "ropeWoundTwice" }, { id: "leave-rope", text: "松开绳子，稍后再试", next: "well" }],
  }),
  ropeWoundTwice: () => ({
    location: "旅馆外 · 水井", title: "井沿下的木桶",
    paragraphs: ["木桶的边缘终于出现在井口下方。绳子还勒着手，但重量已经压在轱辘上。", "再拉一把，就能把桶翻上来。"],
    choices: [{ id: "lift-bucket", text: "拉起木桶", next: "silverKey", apply: current => addItem(current, "silverKey") }, { id: "leave-rope", text: "先放下木桶", next: "well" }],
  }),
  ringDropped: () => ({
    location: "旅馆外 · 水井", title: "什么也没发生",
    paragraphs: ["你松开手，戒指坠入井中。", "你等了一会儿。什么也没发生。"],
    choices: [{ id: "look-well", text: "再看看水井", next: "well" }, { id: "leave-well", text: "回到旅馆门前", next: "entrance" }],
  }),
  silverKey: () => ({
    location: "旅馆外 · 水井", title: "木桶里的钥匙",
    paragraphs: ["木桶被慢慢拉了上来。里面没有水，只有一枚温润的银白色钥匙。", "你取出钥匙，放进随身物品里。"],
    choices: [{ id: "leave-well", text: "回到旅馆门前", next: "entrance" }],
  }),
  reception: state => ({
    location: "旅馆前台", title: state.flags.mondExodusDone ? "空荡的大厅" : state.flags.checkedIn ? "重新回到前台" : "门内的暖意",
    paragraphs: state.flags.mondExodusDone ? [
      "你走下楼梯，大厅静得出奇。柜台后空无一人，厨房方向也没有丝毫声响，连空气里常年不散的甜暖焦香都淡了下去。",
      "厚重的橡木正门外，风雪似乎比方才轻了许多。只有那本旧皮面登记簿仍摊在柜台正中，穿堂的冷风把纸页轻轻掀起一角。",
    ] : state.flags.checkedIn ? [
      state.flags.firstNightSlept
        ? state.flags.choseToStay && state.fusion >= 5
          ? "前台小姐见你下楼，轻轻点头，转身去了厨房。柜台暂时空着，登记簿和客房钥匙摆在惯常的位置。"
          : state.flags.basementTruthSeen
          ? "前台小姐已经回到柜台后。你踩在干燥的地板上，却仍觉得鞋里有地下室的凉水。她看了一眼你的鞋。"
          : state.flags.rescuedFromBasement
            ? "前台小姐在柜台后，神情和往常一样。你醒来时湿透的衣袖，她却像是没有看见。"
            : state.breakfast === "unresolved"
          ? "清晨的大厅安静得过分。前台小姐在柜台后整理纸页，抬头向你微笑。"
          : state.day > 2
            ? "大厅依旧温暖，柜台后暂时没人。登记簿仍摊在桌上，仿佛一直在等下一行名字。"
            : "柜台后暂时没人。厨房的方向传来轻微的碗碟声，登记簿仍摊在桌上。"
        : "前台的灯还亮着。前台小姐把手里的纸页放回登记簿。",
      ...(!state.flags.firstNightSlept && state.time === "night" ? ["右侧一楼走廊深处传来断续沉闷的剁切声，厨房门缝下透出暖光。"] : []),
      ...(state.flags.firstNightSlept && state.breakfast === "unresolved" && !(state.flags.choseToStay && state.fusion >= 5) ? [state.flags.basementTruthSeen || state.flags.rescuedFromBasement ? "桌边还留着早饭。她轻声问你要不要吃一点。" : "“昨晚休息得好吗？要不要吃点早饭？”她问。"] : []),
    ] : [
      "你推开旅馆的门，把风雪留在身后。前台的桌子后面，挂着一幅很大的肖像画。",
      "“还有空房吗？”",
      "前台的小姐抬起头：“……当然。”",
      ...(state.flags.portraitSeen ? ["她的眉眼，让你想起画像里那个叫艾米莉的孩子。"] : []),
      ...(hasItem(state, "ring") ? ["她的目光扫过你手里的戒指，脸上浮现了一瞬讶异，很快又恢复了原样。"] : []),
      ...(state.forestSteps >= 5 ? ["你回头看向门。室内的木框打磨得很平整，看不见刚才在外面见到的剥漆和裂痕。"] : []),
    ],
    choices: state.flags.mondExodusDone ? [
      { id: "look-registry", text: "翻看柜台上的登记簿", next: "registry", apply: current => ({ ...current, flags: { ...current.flags, registrySeen: true, ownEntrySeen: true } }) },
      { id: "return-room", text: "沿楼梯上二楼走廊", next: "hallway" },
      { id: "leave-inn", text: "到旅馆外看看", next: "entrance" },
    ] : state.flags.checkedIn ? [
      { id: "approach-empty-desk", text: "不知不觉走到柜台后", next: "emptyDesk", available: current => current.fusion >= 5 && current.flags.choseToStay },
      { id: "confront-basement", text: state.flags.emilyAdmittedHouse ? "继续追问地下室与旧村庄" : "问她地下室里究竟有什么", next: state.flags.emilyAdmittedHouse ? "truthHub" : "confrontationOpening", available: current => current.flags.basementTruthSeen },
      { id: "meet-mirror-evidence", text: hasItem(state, "edwardNote") ? "叫住前台小姐，给她看 204 门缝的便条" : state.flags.samTallyRead || hasItem(state, "samTally") ? "叫住前台小姐，问山姆账条上的事" : "叫住前台小姐，问爱德华那一夜的事", next: "truthHub", available: current => hasItem(current, "samTally") || !!current.flags.samTallyRead || !!current.flags.edwardReasonHeard || hasItem(current, "edwardNote") },
      { id: "ask-rescue", text: "问她是谁把你从水里救上来", next: "rescueQuestion", available: current => current.flags.rescuedFromBasement && !current.flags.basementTruthSeen },
      { id: "breakfast-offer", text: "回应早餐邀请", next: "breakfastOffer", available: current => current.flags.firstNightSlept && current.breakfast === "unresolved" && !(current.flags.choseToStay && current.fusion >= 5) },
      { id: "look-registry", text: "翻看登记簿", next: "registry", apply: current => ({ ...current, flags: { ...current.flags, registrySeen: true, ownEntrySeen: true } }) },
      { id: "look-hall-portrait", text: "查看柜台后的肖像画", next: "hallPortrait", apply: current => ({ ...current, flags: { ...current.flags, hallPortraitSeen: true } }) },
      { id: "ground-hall", text: state.flags.firstNightSlept ? "沿一楼走廊看看" : "沿一楼走廊循声查看", next: "groundHall", available: current => current.flags.firstNightSlept || current.time === "night" },
      { id: "search-desk", text: "趁前台没人，看看抽屉", next: "deskDrawer", available: current => current.flags.firstNightSlept && current.breakfast !== "unresolved" && !hasItem(current, "oldLedger"), apply: current => addItem(current, "oldLedger") },
      { id: "inspect-cabinet", text: "查看抽屉下方的锁柜", next: "cabinet", available: current => current.flags.firstNightSlept && current.breakfast !== "unresolved" },
      { id: "return-room", text: "沿楼梯上二楼走廊", next: "hallway", apply: current => current.flags.firstNightSlept ? current : { ...current, time: "night" } },
      { id: "leave-inn", text: "到旅馆外看看", next: "entrance" },
    ] : [
      { id: "start-check-in", text: "办理入住", next: "checkIn", apply: current => ({ ...current, flags: { ...current.flags, registrySeen: true } }) },
      { id: "look-registry", text: "先看看柜台上的登记簿", next: "registry", apply: current => ({ ...current, flags: { ...current.flags, registrySeen: true } }) },
      { id: "look-hall-portrait", text: "查看柜台后的肖像画", next: "hallPortrait", apply: current => ({ ...current, flags: { ...current.flags, hallPortraitSeen: true } }) },
      { id: "leave-inn", text: "暂时走出旅馆", next: "entrance" },
    ],
  }),
  emptyDesk: () => ({
    location: "旅馆前台 · 柜台后", title: "熟悉的位置",
    paragraphs: ["前台小姐刚刚离开。你原本只是想看看摊开的登记簿，却已经绕到柜台后面。", "纸、笔和客房钥匙各有位置，你不用寻找，就知道该从哪里拿起它们。", "那把椅子空着，像是一直留给你的。"],
    choices: [{ id: "sit-behind-desk", text: "在柜台后坐下", next: "newGuest" }, { id: "step-away-desk", text: "退回大厅，想一想", next: "reception" }],
  }),
  newGuest: () => ({
    location: "旅馆前台 · 柜台后", title: "门外的脚步",
    paragraphs: ["你坐下，把登记簿翻到空白的一页。楼上那阵挪动家具的声音停了。", "门响了。一个满身积雪的陌生旅人走进来，在门口迟疑片刻。", "“抱歉……还有空房吗？”"],
    choices: [{ id: "answer-guest", text: "回答旅人", next: "innkeeperEnding" }],
  }),
  innkeeperEnding: () => ({
    location: "旅馆前台 · 柜台后", title: "还有空房吗",
    paragraphs: ["你抬起头，看见他肩上的雪还没融化。", "你明明没有查看房间，却知道楼上还有一间空着。笔已经停在新的一行。", "“……当然。”"],
    choices: [],
    ending: "结局 · 前台",
  }),
  hallPortrait: () => ({
    location: "旅馆前台", title: "灯下的肖像",
    paragraphs: ["柜台后的肖像画保养得很好，清漆几乎没有开裂。", "画中人正看着你。你稍稍移开一步，仍觉得那目光落在自己身上。"],
    choices: [{ id: "back-reception", text: "回到柜台前", next: "reception" }],
  }),
  registry: state => ({
    location: "旅馆前台 · 登记簿",
    title: state.flags.mondExodusDone ? "唯余两行" : state.flags.checkoutHintSeen ? "最后一栏" : state.flags.checkedIn ? "多出的一行" : "空白的退房栏",
    paragraphs: state.flags.mondExodusDone ? [
      "你翻开厚厚的旧皮面登记簿。往年旧页一片空白——爱德华、艾米莉、山姆、劳埃德……那些原本挤满纸页的旧村名字，全都消失不见了。",
      "翻到末页，整本登记簿上只剩下两行字：第一行写着“蒙德”，入住日期是 1682 年初雪；第二行写着你的名字。两行右侧的退房栏，都安静地空着。",
      "蘸水钢笔就横在墨水瓶旁。这一回，你可以先替蒙德补上退房日期，再写下自己的名字。",
    ] : [
      "你翻开厚厚的登记簿。爱德华、蒙德、艾米莉……许多名字都留在这里，每个人旁边都有入住日期。",
      "再往右看，退房日期那一栏却整列空着。",
      ...(state.flags.checkedIn ? ["你的名字也在新的一行。入住日期写得清清楚楚，退房日期仍是一片空白。"] : []),
      ...(state.flags.checkoutHintSeen ? ["你想起刚才问怎样离开时，前台小姐的目光落在这里。纸上没有锁，笔就在旁边。", ...(state.fusion >= 3 ? ["握住笔的那一刻，你竟有些不舍，仿佛要从一间熟悉的家里搬走。"] : [])] : []),
    ],
    choices: state.flags.mondExodusDone
      ? [
        { id: "farewell-checkout", text: "先替蒙德、再替自己写下退房日期", next: "farewellEnding", apply: current => ({ ...current, flags: { ...current.flags, checkedOut: true } }) },
        { id: "back-reception", text: "暂且合上登记簿", next: "reception" },
      ]
      : state.flags.checkedIn
      ? [
        { id: "write-checkout", text: "写下今天的退房日期", next: "checkoutEnding", available: current => current.flags.checkoutHintSeen, apply: current => ({ ...current, flags: { ...current.flags, checkedOut: true } }) },
        { id: "back-reception", text: "合上登记簿", next: "reception" },
      ]
      : [{ id: "start-check-in", text: "办理入住", next: "checkIn" }, { id: "back-reception", text: "先放下登记簿", next: "reception" }],
  }),
  checkIn: () => ({
    location: "旅馆前台", title: "写下入住日期",
    paragraphs: ["前台小姐把登记簿推到你面前，指了指新的一行，等你写下名字和今天的日期。", "纸页上那些旧住客的退房栏，全都没有填写。你停了一下笔，她却只是在一旁等着。"],
    choices: [
      { id: "finish-check-in", text: "填好信息，接过钥匙", next: "keyHandover", apply: current => { const withKey = addItem(current, "roomKey"); return { ...withKey, flags: { ...withKey.flags, checkedIn: true } }; } },
      { id: "back-reception", text: "暂时放下笔", next: "reception" },
    ],
  }),
  keyHandover: () => ({
    location: "旅馆前台", title: "通往二楼的钥匙",
    paragraphs: ["你填好入住信息。前台小姐拿出一把铜钥匙，钥匙牌上写着房号。", "“楼梯在那边。”她说完，又垂眼看向登记簿。"],
    choices: [
      { id: "look-registry", text: "再看一眼登记簿", next: "registry", apply: current => ({ ...current, flags: { ...current.flags, registrySeen: true, ownEntrySeen: true } }) },
      { id: "go-room", text: "拿着钥匙上楼", next: "hallway", apply: current => ({ ...current, time: "night" }) },
      { id: "back-reception", text: "留在前台", next: "reception" },
    ],
  }),
  guestRoom: state => ({
    location: "二楼 · 客房", title: "第一夜的房间",
    paragraphs: [
      "钥匙转动后，门开了。房里有床、床头灯和一扇被雪遮住的窗。",
      ...(state.day > 1 ? ["你在客房里安顿下来。再抬头时，窗外已经暗了。"] : []),
      "你脱下外套，刚想躺下，楼下似乎传来家具被拖动的声音。",
      ...(state.flags.neighborRoomSeen ? ["你想起隔壁空着的房间，以及地板下面那阵闷响。"] : []),
    ],
    choices: [
      { id: "lie-down", text: "先躺下休息", next: "nightNoise" },
      { id: "investigate", text: "出去看看声音从哪里来", next: "hallway" },
    ],
  }),
  nightNoise: () => ({
    location: "二楼 · 客房", title: "隔着地板的响动",
    paragraphs: ["床头灯把昏黄的光投在你的脸上。那阵声响断断续续，像有人在挪动沉重的家具。", "你翻了几次身，仍然没有睡着。"],
    choices: [
      { id: "sleep", text: "用纸巾堵住耳朵，设法睡去", next: "morningRoom", apply: current => ({ ...current, day: current.day + 1, time: "morning", flags: { ...current.flags, firstNightSlept: true } }) },
      { id: "investigate", text: "起身到走廊看看", next: "hallway" },
    ],
  }),
  hallway: state => ({
    location: "二楼 · 房外走廊", title: state.flags.firstNightSlept ? "白天的长廊" : "一排紧闭的门",
    paragraphs: state.flags.firstNightSlept
      ? ["白天再看，走廊似乎比昨夜更长。大部分房门仍紧闭着。", "隔壁那扇门依旧虚掩，门缝里露出一线灯光。", ...(state.time === "morning" && state.flags.edwardNoteHidden && !hasItem(state, "edwardNote") ? ["紧闭的 204 门框缝隙里多了一角旧纸，黄得近乎褐色。你记得爱德华把便条塞进这里时，纸还是新的。"] : [])]
      : ["走廊比想象中长。门一扇接着一扇，大多紧闭，墙上挂着保养得很好的肖像画。", "远处安静下来，只有隔壁的一扇门没有完全合拢。"],
    choices: [
      { id: "neighbor-door", text: state.flags.neighborRoomSeen ? "走进隔壁 201 房" : "走近虚掩的房门", next: state.flags.neighborRoomSeen ? "neighborRoom" : "neighborDoor" },
      { id: "take-hallway-note", text: "从 204 门框缝隙抽出泛黄的旧纸", next: "hallwayNoteFind", available: current => current.time === "morning" && !!current.flags.edwardNoteHidden && !hasItem(current, "edwardNote"), apply: current => ({ ...addItem(current, "edwardNote"), flags: { ...current.flags, edwardNoteFound: true } }) },
      { id: "follow-night-sound", text: "沿楼梯下楼寻找响动", next: "reception", available: current => current.time === "night" },
      { id: "go-reception", text: "沿楼梯下楼回前台", next: "reception", available: current => current.time === "morning" },
      { id: "back-room", text: "回自己的房间", next: state.flags.rescuedFromBasement ? "recoveryRoom" : state.flags.firstNightSlept ? "morningRoom" : "guestRoom" },
    ],
  }),
  neighborDoor: state => ({
    location: "二楼 · 隔壁", title: "虚掩的门",
    paragraphs: state.flags.firstNightSlept
      ? ["你轻轻推了推门。屋里没人，床头灯却在白天亮着。", "门旁的衣柜并没有关严。"]
      : ["你轻轻推了推门。门内没有灯光，也没有脚步声。", "空气里有木头和灰尘的味道。那阵声音似乎又在更下方响了一下。"],
    choices: [
      { id: "enter-neighbor", text: "进去看一眼", next: "neighborRoom", apply: current => ({ ...current, flags: { ...current.flags, neighborRoomSeen: true } }) },
      { id: "follow-night-sound", text: "沿楼梯下楼寻找响动", next: "reception", available: current => current.time === "night" },
      { id: "go-reception", text: "沿楼梯下楼回前台", next: "reception", available: current => current.time === "morning" },
      { id: "back-room", text: "回自己的房间", next: state.flags.rescuedFromBasement ? "recoveryRoom" : state.flags.firstNightSlept ? "morningRoom" : "guestRoom" },
      { id: "back-hallway", text: "退回走廊", next: "hallway" },
    ],
  }),
  neighborRoom: state => ({
    location: "二楼 · 隔壁", title: "空着的房间",
    paragraphs: state.flags.firstNightSlept
      ? ["屋里没有人，床头灯却亮着。靠墙的衣柜门虚掩着，床边放着半杯水。", "你正要走近，木板下又响起一声轻微的摩擦。"]
      : ["屋里只有一张铺好的床、靠墙的衣柜和床边半杯水。你没有看见人，也找不到家具被拖动的痕迹。", "你屏住呼吸，木板下面传来一声短促的摩擦，然后又归于安静。"],
    choices: [
      { id: "inspect-neighbor-water", text: "观察床边的水", next: "neighborWater", apply: current => ({ ...current, flags: { ...current.flags, neighborWaterSeen: true } }) },
      { id: "search-wardrobe", text: hasItem(state, "bronzeKey") ? "再看衣柜里的老银镜" : "打开虚掩的衣柜", next: "wardrobe", available: current => current.flags.firstNightSlept },
      { id: "back-hallway", text: "回到走廊", next: "hallway" },
    ],
  }),
  neighborWater: state => ({
    location: "二楼 · 隔壁", title: "床头的半杯水",
    paragraphs: ["杯沿干净，杯壁却是凉的。水面静得看不出刚才那阵响动来自哪里。", state.flags.neighborWaterDrank
      ? "你喝过一口，水位比初见时低了些；屋里仍没有人出现。"
      : "长途赶路后，你有些口渴。杯中的水看不出异样，但你不知道它放在这里多久了。"],
    choices: [
      { id: "drink-neighbor-water", text: "喝一口水", next: "neighborWaterAfterDrink", available: current => !current.flags.neighborWaterDrank, apply: current => ({ ...current, flags: { ...current.flags, neighborWaterDrank: true } }) },
      { id: "leave-neighbor-water", text: "把水杯留在原处", next: "neighborRoom" },
    ],
  }),
  neighborWaterAfterDrink: () => ({
    location: "二楼 · 隔壁", title: "凉水的味道",
    paragraphs: ["水很凉，入口时有一点微涩，舌根留下很轻的铁味。你放下杯子，仍听见木板下传来断断续续的摩擦声。", "你没有看到屋里有别人。"],
    choices: [{ id: "leave-neighbor-water", text: "回头再看这间屋子", next: "neighborRoom" }],
  }),
  morningRoom: state => ({
    location: "二楼 · 客房", title: state.flags.peacefulSleepUsed ? "又一个清晨" : "雪后的清晨",
    paragraphs: state.flags.peacefulSleepUsed
      ? ["你在旅馆里又过了一夜。醒来时，床头灯还亮着，窗外的雪也没有停。", "这里的安静让你渐渐熟悉。"]
      : ["你醒来时，床头灯还亮着。昨晚的响动已经停了，窗外的雪却还在下。", "登记簿上那些空白的退房日期，忽然又浮现在你眼前。"],
    choices: [
      { id: "leave-room", text: "推门到走廊上", next: "hallway" },
      { id: "rest-another-night", text: "结束白天，在客房安心睡一晚", next: "morningRoom", available: current => current.breakfast !== "unresolved" || current.flags.peacefulSleepUsed, apply: current => ({ ...current, day: current.day + 1, time: "morning", breakfast: "unresolved", fusion: Math.min(6, current.fusion + (current.flags.peacefulSleepUsed ? 0 : 1)), flags: { ...current.flags, peacefulSleepUsed: true } }) },
    ],
  }),
  wardrobe: state => ({
    location: "二楼 · 隔壁", title: hasItem(state, "bronzeKey") ? isMirrorWorldTuned(normalizeWardrobeDials(state)) ? "镜面里的暖光" : "衣柜里的老银镜" : isWardrobeMirrorSolved(normalizeWardrobeDials(state)) ? "银镜后的暗槽" : "衣柜里的老银镜",
    paragraphs: hasItem(state, "bronzeKey")
      ? [
          "古铜色钥匙已经收好。老银镜后的胡桃木暗槽里，几道极浅的旧刀痕融在木纹中。镜框旁的铜栓仍能沿槽上下移动，底部四枚黄铜刻轮也没有锁死。",
          ...(state.flags.mirrorRecessClueSeen ? [
            "胡桃木背板上留着四道很浅的旧刀痕，由上至下，像有人匆匆记下的几幕旧事。不细看，它们几乎就融在木纹里。",
            "有些转折似乎在旅馆别处见过，另一些被深浅不一的木纹截断了。你还不能把这些片段连成一句完整的话。",
          ] : []),
          ...(isMirrorWorldTuned(normalizeWardrobeDials(state)) ? ["四枚刻轮传来一声低低的共鸣。老银镜没有沉下去，反而荡开一圈暖琥珀色的涟漪：镜里的屋子挑高得惊人，远处门外的灯火像排到了雾里。"] : []),
        ]
      : isWardrobeMirrorSolved(normalizeWardrobeDials(state))
        ? ["四枚黄铜刻轮已经停稳。老银镜沿着背板缓缓沉降，露出墙内一道暗槽，古铜色钥匙就躺在里面。"]
        : ["旧大衣旁的空衣架轻轻相碰。衣柜背板里嵌着一面蒙灰的老银镜，镜框下横排着四枚黄铜刻轮。", "你拭去一点镜面浮灰，镜里却没有自己的倒影。雪枝、席间的鹿影、床边的半杯水和窗前一道背影，像旅馆过去那一夜留下的错位片段。", "刻轮边缘露出彼此咬合的齿轮。你试着轻拨其中一枚，旁边的刻轮也跟着动了一下。"],
    choices: [
      { id: "inspect-ropes", text: "擦去镜面浮灰，查看黄铜刻轮", next: "wardrobe", available: current => !hasItem(current, "bronzeKey") && !isWardrobeMirrorSolved(normalizeWardrobeDials(current)) },
      { id: "untangle-wardrobe", text: "查看银镜后露出的暗槽", next: "wardrobeUntangled", available: current => !hasItem(current, "bronzeKey") && isWardrobeMirrorSolved(normalizeWardrobeDials(current)) },
      { id: "open-mirror-stage", text: "查看衣柜里的老银镜", next: "wardrobe", available: current => hasItem(current, "bronzeKey") },
      { id: "enter-mirror", text: "踏入荡开涟漪的银镜", next: "mirrorNeighbor", available: current => hasItem(current, "bronzeKey") && isMirrorWorldTuned(normalizeWardrobeDials(current)), apply: current => ({ ...current, flags: { ...current.flags, mirrorEntered: true } }) },
      { id: "back-neighbor", text: "退出衣柜", next: "neighborRoom" },
    ],
  }),
  wardrobeUntangled: () => ({
    location: "二楼 · 隔壁", title: "镜后的古铜钥匙",
    paragraphs: ["四枚黄铜刻轮停住后，老银镜缓缓沉进木背板下方，镜里那些错位的过去也随之隐去。", "墙内的暗槽露了出来，一把古铜色钥匙静静躺在里面。"],
    choices: [
      { id: "take-bronze-key", text: "从暗槽里取出古铜色钥匙", next: "wardrobe", apply: current => addItem(current, "bronzeKey") },
      { id: "back-neighbor", text: "先退出衣柜", next: "neighborRoom" },
    ],
  }),
  mirrorNeighbor: () => ({
    location: "镜中 · 隔壁客房", title: "水杯还冒着热气",
    paragraphs: [
      "你穿过冰凉的银面，脚下却落在温热木板上。同一张床和衣柜相隔得远了许多，石墙高高升起，梁上的烛影几乎没进雾里。",
      "床头水杯盛得满满的，杯口还浮着一丝微汽。楼下杯盏碰响，有人笑着接话；尾音绕过过分宽阔的房间，像从很远的厅堂折回来。",
      "你的手能抵住门板，指缝里却透过一点烛光。右侧衣柜旁立着一面古铜框穿衣银镜，镜面泛着微冷的水银霜雾，映出狭窄、安静的那间现实客房。",
    ],
    choices: [
      { id: "to-mirror-hallway", text: "推门走进镜中的长廊", next: "mirrorHallway" },
      { id: "leave-mirror", text: "穿过古铜银镜，回到原来的隔壁房", next: "neighborRoom" },
    ],
  }),
  mirrorHallway: () => ({
    location: "镜中 · 二楼长廊", title: "几乎数不尽的房门",
    paragraphs: [
      "门外的石拱顶高得让你停住脚步。现实里勉强容两人擦肩的走廊，在这里宽得像一条街，上面竟还悬着一层回廊。",
      "两排壁灯穿入烛火薄雾，照出一扇又一扇房门。你试着数，远处却又显出新的门框，长廊仿佛始终没有尽头。",
      "204 门边靠着一位拿麦酒杯的醉客，头一点一点地打着盹。长廊深处，一个背影步履微晃地经过灯下；更高一层的回廊栏杆边，还有人俯身望着楼下的热闹。零星的笑声散在这么宽大的地方，反而显得很远。",
      "近处 201、202、204 三扇门虚掩着，暖光落在宽阔石地上。右侧一道宽阶通向楼下，杯盏声正从那里传来；回头还能认出有银镜的那间房。",
    ],
    choices: [
      { id: "to-mirror-sam", text: "推开 201 的房门", next: "mirrorSamRoom" },
      { id: "to-mirror-lloyd", text: "推开 202 的房门", next: "mirrorLloydRoom" },
      { id: "to-mirror-edward", text: "推开 204 的房门", next: "mirrorEdwardRoom" },
      { id: "to-mirror-lobby", text: "沿宽阔石阶下楼，走进一楼大厅", next: "mirrorLobby" },
      { id: "return-mirror-neighbor", text: "回到有银镜的隔壁房", next: "mirrorNeighbor" },
    ],
  }),
  mirrorEdwardRoom: state => ({
    location: "镜中 · 204 新房", title: state.flags.edwardReasonHeard ? "窗前已经无人" : "高窗前的男人",
    paragraphs: [
      "204 里是一间宽敞得近乎小礼堂的新婚石室。高大的哥特雪窗一直伸到梁下，鲜润冬青婚束插在窗台，烛光从远处才照到桌上的半封信与刻戒工具。",
      ...(state.flags.edwardReasonHeard
        ? ["爱德华已经下楼。你记得他把折页塞进门框内侧木缝的动作，缝口现在只剩一道细影。敞开的房门外，无数灯盏向长廊深处延伸。"]
        : ["一个男人背对门站在窗前。你走近时，玻璃映出他清楚的肩膀，也映出你模糊、半透明的轮廓。", state.flags.edwardMirrorMet ? "爱德华从反光里看见你，目光落向你的手。" : "他慢慢转过一点身，先看了看你的倒影，才看向门口。"]),
    ],
    choices: [
      { id: "talk-mirror-edward", text: state.flags.edwardMirrorMet ? "再问他托付的事" : "低声向窗前的男人开口", next: "mirrorEdwardTalk", available: current => !current.flags.edwardReasonHeard, apply: current => ({ ...current, flags: { ...current.flags, edwardMirrorMet: true, edwardPlanHeard: true } }) },
      { id: "ask-edward-why", text: "拿出铁门楔，追问他找它的缘由", next: "mirrorEdwardWhy", available: current => hasItem(current, "doorWedge") && !!current.flags.edwardMirrorMet && !current.flags.edwardReasonHeard, apply: current => ({ ...current, flags: { ...current.flags, edwardReasonHeard: true, edwardNoteHidden: true } }) },
      { id: "return-mirror-hallway", text: "退出新房，回到长廊", next: "mirrorHallway" },
    ],
  }),
  mirrorEdwardTalk: state => ({
    location: "镜中 · 204 新房", title: "他托你找一件东西",
    paragraphs: [
      "“你不是村里的人。”男人压低声音，“我叫爱德华。窗子里……你的影子不太对。”他的声音被挑高石室吞去一截，走廊远处的欢笑却不断折回来。",
      "他紧绷着神色，听了听门外，才继续说：“请先帮我找一件东西。202 房，劳埃德的核桃木暗匣里，有一枚锻铁门楔，尾部带铁环。”",
      "你问他要做什么。他摇头，目光仍停在门边：“先把它带回 204 来见我。到时我把缘由告诉你。别在走廊上提这件事。”",
      hasItem(state, "doorWedge") ? "你把那枚沉甸甸的铁楔露出一角。他看见了，终于从门口收回目光，示意你走近。" : "他没有再说。敞开的门外，202 的暖光几乎与宽廊尽头层层叠叠的灯火重合。",
    ],
    choices: [
      { id: "ask-edward-why", text: "拿出铁门楔，问他究竟在怕什么", next: "mirrorEdwardWhy", available: current => hasItem(current, "doorWedge") && !!current.flags.edwardMirrorMet && !current.flags.edwardReasonHeard, apply: current => ({ ...current, flags: { ...current.flags, edwardReasonHeard: true, edwardNoteHidden: true } }) },
      { id: "back-mirror-edward", text: "暂时收住话，看看这间新房", next: "mirrorEdwardRoom" },
      { id: "return-mirror-hallway", text: "回长廊寻找 202 房", next: "mirrorHallway" },
    ],
  }),
  mirrorEdwardWhy: state => ({
    location: "镜中 · 204 新房", title: "门框里的折页",
    paragraphs: [
      "你带着铁门楔重新站到他面前。爱德华确认了尾部的铁环，才终于说：“我怕的不是雪。外面的路在闭合。前天还能看清村口，今天只剩一道越来越窄的雪缝。”",
      "“我们旧屋门前有根石柱，前几天不见了。邻家的墙也少了一段。可旅馆里越来越宽，拐过一处就多出一排房间……那些石头去了哪里？”高窗上的烛影被拉得很长，宽大的新房显得更空了。",
      "“雪封山后，没有猎人进村，地窖却总有新的肉。纹理深，带甜腥味，吃掉多少又多出多少。”他停了停，“去 201，看看山姆的账条。连他都不敢再进厨房了。”",
      ...(state.flags.samTallyRead ? ["你说自己已经读到那句‘未见猎人’。爱德华闭了一下眼：“他也写下来了。”"] : []),
      "“我想带艾米莉走。可我们才成婚，她还在楼下跟大家笑着跳舞，舍不得这场热闹。”他低头看着铁楔，“大厅正门总会自己合上。你带着它，才能挡住门缝。”",
      "他匆匆折好桌边的一页纸，塞进 204 门框内侧的木缝。“总得留点东西。我现在就去一楼大厅，把正门推开。”说完便朝楼下走去，身影穿过宽廊一重重烛火，消失在石阶转角。",
    ],
    choices: [{ id: "return-mirror-hallway", text: "记住藏纸的位置，回到长廊", next: "mirrorHallway" }],
  }),
  mirrorLloydRoom: state => ({
    location: "镜中 · 202 劳埃德的房间", title: "酒渍与暗匣",
    paragraphs: [
      "202 的墙比现实客房退得远得多，挑高的木梁在薄雾里横过头顶。一盏小油灯只照亮宽大房间的一角，椅背上的旧毛呢外套垂着深褐色酒渍袖口。",
      ...(state.flags.weddingStoryHeard ? ["艾米莉提过，劳埃德把酒洒在桌布上。外套袖口残留着同样浓重的麦酒味。"] : []),
      "写字台摊着一张旧村手绘草图，旁边是核桃木暗匣。匣盖嵌着四枚方位铜滑扣，每枚下面都刻着不同的地标。门外几乎数不尽的房间，隔着烛雾安静排列。",
      ...(hasItem(state, "doorWedge") ? ["暗匣已经空了，铁楔的重量还压在你的随身物里。"] : []),
    ],
    choices: [
      { id: "inspect-lloyd-map", text: "查看写字台上的旧村草图", next: "mirrorLloydMap", apply: current => ({ ...current, flags: { ...current.flags, lloydMapSeen: true } }) },
      { id: "open-lloyd-box", text: hasItem(state, "doorWedge") ? "再看空暗匣" : "查看四枚方位滑扣的暗匣", next: "mirrorLloydBox" },
      { id: "return-mirror-hallway", text: "退出 202，回到长廊", next: "mirrorHallway" },
    ],
  }),
  mirrorLloydMap: () => ({
    location: "镜中 · 202 写字台", title: "按旧村的方位归位",
    paragraphs: [
      "纸上画的是紧凑的旧村，屋与屋挨得很近。你抬头看了眼房间：镜中这间客房宽得几乎能放下图上的几栋屋子，门外的回廊更看不到尽头。",
      "羊皮纸左上角画着一枚罗盘，细针指向图缘。几处建筑只有寥寥炭线，却各自留下醒目的特征：歪斜路牌、野猪招牌、缺了一根石柱的石屋，还有一片洇开的酒杯渍。",
      "‘莫顺着旅馆转，按旧村原位归扣。’草图旁的短注提醒着你。先认清罗盘，再把图中的旧村地标与铜扣上的图样对照，或许能找回它们原先的位置。",
    ],
    choices: [
      { id: "open-lloyd-box", text: "依照旧村方位查看暗匣", next: "mirrorLloydBox" },
      { id: "back-mirror-lloyd", text: "放下草图，看看房间", next: "mirrorLloydRoom" },
    ],
  }),
  mirrorLloydBox: state => ({
    location: "镜中 · 202 暗匣", title: hasItem(state, "doorWedge") ? "空下来的核桃木匣" : isLloydBoxSolved(normalizeLloydBoxDials(state)) ? "扣舌退开了" : "四枚方位铜滑扣",
    paragraphs: [
      "你俯身靠近写字台。核桃木匣只有双掌宽，背后那片异常宽阔的石室却一直暗到远处，梁下的声音像走过另一条长廊才回来。",
      ...(hasItem(state, "doorWedge") ? ["四枚铜滑扣留在原位。掀起的匣盖下只剩一道铁楔压出的深痕。"]
        : isLloydBoxSolved(normalizeLloydBoxDials(state)) ? ["四处地标回到了旧村的方位，匣内扣舌轻响着退开。盖下躺着一枚厚重锻铁门楔，尾部带着铁环。"]
        : ["村口石路、山姆肉铺、爱德华与艾米丽之家、劳埃德的陋室，各占一个固定槽位。上面的铜滑扣可以转向北、东、南、西。", state.flags.lloydMapSeen ? "草图旁的短注提醒你：不要拿这座旅馆里会改变的方向来对照。" : "写字台旁的旧村草图，或许能说明这些地标原先的位置。"]),
    ],
    choices: [
      { id: "adjust-lloyd-box", text: "拨动暗匣上的方位铜滑扣", next: "mirrorLloydBox", available: current => !hasItem(current, "doorWedge") && !isLloydBoxSolved(normalizeLloydBoxDials(current)) },
      { id: "take-door-wedge", text: "从暗匣中取出锻铁门楔", next: "mirrorLloydBox", available: current => !hasItem(current, "doorWedge") && isLloydBoxSolved(normalizeLloydBoxDials(current)), apply: current => ({ ...addItem(current, "doorWedge"), flags: { ...current.flags, lloydBoxSolved: true } }) },
      { id: "inspect-lloyd-map", text: "再看旧村草图", next: "mirrorLloydMap", apply: current => ({ ...current, flags: { ...current.flags, lloydMapSeen: true } }) },
      { id: "return-mirror-hallway", text: "带上门楔，直接退回镜中长廊", next: "mirrorHallway", available: current => hasItem(current, "doorWedge") },
      { id: "back-mirror-lloyd", text: "离开写字台", next: "mirrorLloydRoom" },
    ],
  }),
  mirrorSamRoom: state => ({
    location: "镜中 · 201 山姆的房间", title: "油灯下的账条",
    paragraphs: [
      "201 的天花板高得像旧村仓房，床和桌子却仍是寻常大小，孤零零摆在宽大石室里。门外数不清的房门向烛雾深处排去，这里始终没有脚步回应。",
      hasItem(state, "samTally") ? "桌上的油灯烧得很低，一只熏肉布包仍被麻绳捆紧，旁边留下账条原先压着的位置。" : "桌上的油灯烧得很低，一只熏肉布包被麻绳捆紧，旁边压着沾油的羊皮纸账条。页角写着‘山姆’，几道记号深深划进纸面。",
      ...(state.flags.edwardReasonHeard ? ["爱德华说，连山姆都不敢再进厨房。你在门口等了片刻，没有看见账条的主人。"] : []),
      ...(hasItem(state, "samTally") ? ["账条已经收在你身上。桌面那块被纸压过的位置，比周围干净些。"] : []),
    ],
    choices: [
      { id: "take-sam-tally", text: "翻看并收起沾油的肉铺账条", next: "mirrorSamTally", available: current => !hasItem(current, "samTally"), apply: current => ({ ...addItem(current, "samTally"), flags: { ...current.flags, samTallyRead: true } }) },
      { id: "inspect-sam-tally", text: "再读山姆的账条", next: "mirrorSamTally", available: current => hasItem(current, "samTally") },
      { id: "return-mirror-hallway", text: "退出 201，回到长廊", next: "mirrorHallway" },
    ],
  }),
  mirrorSamTally: state => ({
    location: "镜中 · 201 灯下", title: "未见猎人",
    paragraphs: [
      "油灯只能照亮掌中一小片羊皮纸，远处宽大的石室沉在暗里。门外的杯盏声穿过层层高拱，听起来比这间房本身还要远。",
      "账条最前面写得很清楚：婚宴当晚，旧村只带来半扇野猪。后面却换成另一列：雪封后，地窖又有鹿肉，纹理深暗，闻着发甜。",
      "一次领完，下面便又记了一次；划痕挤成密密麻麻的一团，数量远远超过最初那半扇野猪。最后四个字用暗红墨水重重写着：‘未见猎人。’",
      ...(state.flags.edwardReasonHeard ? ["这与爱德华说的相同：路已被雪封住，肉却越吃越多。他的害怕有了另一份记录。"] : []),
      ...(state.flags.nightKitchenSeen ? [state.flags.breakfastEaten || state.breakfast === "eaten" ? "现实里的夜厨摆着半只野猪，早餐吃起来却像鹿肉。这张旧账条把同一处矛盾写在了百年前。" : state.flags.foodExamined ? "你想起现实厨房里的野猪，以及拨开早餐香肠时那截深色的肉。如今账条里也出现了同样的错位。" : "现实厨房里那半只野猪，恰好也是账条最初记下的数目。"] : []),
    ],
    choices: [
      { id: "return-mirror-hallway", text: "收好账条，直接退回镜中长廊", next: "mirrorHallway" },
      { id: "back-mirror-sam", text: "留在 201 房内", next: "mirrorSamRoom" },
    ],
  }),
  mirrorLobby: state => ({
    location: "镜中 · 一楼大厅", title: state.flags.mondExodusDone ? "散席后的空大厅" : "喧闹灯火中的大厅",
    paragraphs: state.flags.mondExodusDone ? [
      "宏阔的一楼大厅已空无一人，只剩满地冷掉的锡杯与被推斜的木椅。蒙德独自靠在紧闭的橡木正门边，听见脚步只轻轻点头，示意你回楼上穿过银镜。",
      "“去现实里看看吧，”他轻声说，“看看雪停了没有。”",
    ] : [
      "你走下左侧弯曲的宽梯。现实中狭窄安静的接待处，在这里张开成一座宏阔大厅，挑高木梁远在烛雾之上，十几位旧村宾客散在柜台和壁炉之间，宽敞得足够容下几场宴席。",
      "锡杯在柜台边碰得叮当响，有人仰头畅饮，有人拍着同伴大笑；几对男女挽着手在宽阔橡木地板上旋转，舞步与欢笑一圈圈穿过人群。蒙德端着麦酒招呼刚下楼的人，劝大家再留两夜。",
      "大厅后方正中发光的双开拱门通向婚宴厅，门内还有更多人影举杯起舞。最右侧是一扇带沉重铁铰链的橡木正门，门槛下渗进细细寒气，外面才是风雪。左侧宽梯仍通回二楼那条几乎没有尽头的长廊。",
    ],
    choices: [
      { id: "return-mirror-hallway", text: "沿左侧宽梯上楼，回镜中长廊", next: "mirrorHallway" },
      { id: "to-mirror-banquet", text: "穿过发光拱门，走入婚宴厅", next: "mirrorBanquet", apply: current => ({ ...current, flags: { ...current.flags, mirrorBanquetSeen: true } }) },
      { id: "inspect-lobby-door", text: "挤过人群，走近右侧旅馆正门", next: "mirrorLobbyDoor", available: current => !current.flags.mondExodusDone },
    ],
  }),
  mirrorBanquet: state => ({
    location: "镜中 · 旧宴会厅", title: state.flags.mondExodusDone ? "散席后的空厅" : "婚宴仍在欢舞",
    paragraphs: state.flags.mondExodusDone ? [
      "宏阔的婚宴厅此刻空无一人。长桌上还摆着未饮尽的二十余只锡杯与半块蛋糕，椅背歪斜在木地板上，笑声与提琴声已彻底熄灭。",
      "蒙德已经劝走了大伙，艾米莉与旧村乡邻都已踏上归途。左侧双开门通回同样空荡的一楼大厅。",
    ] : [
      "穿过双开拱门，宏阔得像教堂的婚宴厅又在眼前展开，远比现实宴会厅更宽、更高。三盏铁轮吊灯悬在极高木梁下，丰盛长桌与两旁的门一同延伸进烛火薄雾，几乎望不见尽头。",
      "二十余位旧村人围着长桌举杯，烤肉、蛋糕与麦酒挤满桌面。成对的男女在席间旋转，笑声盖过椅脚擦地的轻响；蒙德披着旧旅袍端着麦酒在人群间穿行，笑着劝道：“别顶着暴雪折腾。这里暖和，再多住两夜就是了。”",
      "艾米莉在灯火与舞影中笑着，冬青婚束上的红果随着裙摆轻晃。前景餐桌旁有一把微微推斜的餐椅，两道浅浅的擦痕从椅脚下伸出。",
      state.flags.edwardReasonHeard ? "爱德华刚才正是从这里猛推椅子起身，喊着“先把门打开”，穿过左侧雕花双开门奔向大厅正门。可席间的举杯与舞步仍没有停，大家都在听信蒙德的笑声。" : "椅背斜离桌沿，像有人在热闹中匆匆起身。杯盏重新碰响，转过来的裙摆又遮住那两道浅痕。",
      "这里四面都是温热的内墙，没有通向雪地的门。左侧发光的雕花双开门通回大厅，外面的笑声与厅里的欢呼混在一起。",
    ],
    choices: [
      { id: "talk-mond", text: state.flags.mondSpoken ? "再叫住端着麦酒的蒙德" : "走近端着麦酒招呼众人的蒙德", next: "mirrorMondTalk", available: current => !current.flags.mondExodusDone, apply: current => ({ ...current, flags: { ...current.flags, mondSpoken: true } }) },
      { id: "return-mirror-lobby", text: "穿过左侧双开门，回到一楼大厅", next: "mirrorLobby" },
    ],
  }),
  mirrorMondTalk: state => {
    const hasDoorplates = state.flags.doorplatesSeen;
    const hasSamProof = !!state.flags.samTallyRead || hasItem(state, "samTally");
    const hasEdwardProof = !!state.flags.edwardReasonHeard && hasItem(state, "doorWedge");
    const canConvince = hasDoorplates && hasSamProof && hasEdwardProof;
    return {
      location: "镜中 · 旧宴会厅", title: canConvince ? "他收住了笑意" : "游历归来的老乡邻",
      paragraphs: [
        "蒙德转过身，眉眼带着常年走南闯北磨出的热忱笑意，随手把锡杯递近半寸：“面生得很啊，也是避雪进来的？快喝口热的——别看我没挂门牌，我生在这村里，只是常年在外游历，早把老屋让给乡邻住了。”",
        "“这回赶上爱德华和艾米莉大喜，我见林边新开了这座暖和又气派的旅馆，便先临时落了脚。碰上这场怪雪，我才把婚礼和全村老小都招呼进来避寒——有酒有肉，总比在漏风的老石屋里硬熬强吧？”",
        ...(hasDoorplates ? ["你提到村里早已没有他的门牌。他爽朗一笑：“可不是，我跑了半辈子外头，头一回见这么舒坦的客栈，才劝大伙多住两夜。”"] : []),
        ...(canConvince
          ? [
            "你不再顺着话头，把山姆沾油的肉铺账条与沉甸甸的锻铁门楔摆到他眼前——雪封山后未见猎人、鹿肉越取越多、旧村的屋石正在消失、连退房日期也从未有人提过。",
            "蒙德的笑意一点点凝固。他捏紧锡杯，指节发白，半晌才哑着嗓子开口：“……爱德华前几天就跟我说过要走，说外面的路在变窄、旧屋的石柱不见了。是我笑着按住他的肩，说雪太大再住两夜……我一直没有信他。”",
            "他把锡杯重重搁回长桌，眼里满是自责与急切：“是我把全村人招呼进来的！走，你跟我去找爱德华——我们商量法子，今晚必须把大伙全都带出去！”",
          ]
          : [
            "他听出你语气里的迟疑，摇摇头轻叹：“爱德华前两天也跟我提过要走，可大雪封路，总不能凭几句猜测就把一屋子新婚宾客赶进冰天雪地里吧？”",
            ...(!hasDoorplates ? ["（你隐约觉得，他还漏掉了旧村门牌与他最早入住之间的联系。）"] : !hasSamProof ? ["（若能拿到地窖肉食异常的实证，或许才能让他真正动摇。）"] : !hasEdwardProof ? ["（爱德华还在 204 等着那枚能撑住正门的铁楔，以及把他真正担心的事说透。）"] : []),
          ]),
      ],
      choices: [
        { id: "convince-mond", text: "随蒙德去见爱德华，合议带全村突围", next: "mirrorCouncil", available: () => canConvince, apply: current => ({ ...current, flags: { ...current.flags, mondConvinced: true } }) },
        { id: "back-mirror-banquet", text: "暂且退回婚宴厅", next: "mirrorBanquet" },
      ],
    };
  },
  mirrorCouncil: () => ({
    location: "镜中 · 204 新房", title: "三人合议",
    paragraphs: [
      "烛光在 204 高阔的雪窗前晃动。爱德华起初满眼戒备，见蒙德神色沉重地推门进来、亲口承认自己错拦了他两日，紧绷的肩线终于松下一分。",
      "桌上摊着锻铁门楔、山姆的油渍账条与旧村草图。三人迅速定了法子：由爱德华拿着铁门楔先下楼卡死厚重橡木正门，撑住旅馆的回吸；由全村最信服的蒙德走进婚宴厅喊停酒席、把艾米莉和二十余位乡邻一并领出门去。",
      "蒙德深吸一口气，拍了拍爱德华的手臂：“是我把大伙迎进暖光的。这一回，换我把他们全都送回村里。”",
    ],
    choices: [
      { id: "launch-exodus", text: "与蒙德、爱德华下楼，打开大厅正门", next: "mirrorExodus", apply: current => ({ ...current, inventory: current.inventory.filter(item => item !== "doorWedge"), flags: { ...current.flags, mondExodusDone: true } }) },
      { id: "back-mirror-banquet-council", text: "再缓一缓，退回宴会厅", next: "mirrorBanquet" },
    ],
  }),
  mirrorExodus: () => ({
    location: "镜中 · 大厅正门", title: "含泪合上的门",
    paragraphs: [
      "爱德华一肩撞开厚重正门，俯身将锻铁门楔狠狠卡进门缝。暴雪裹着凛冽寒风卷进大厅，提琴声戛然而止。蒙德立在长桌旁，声音稳得盖过所有喧哗：“别喝了！旧屋正在消失，路快封死了——趁爱德华撑着门，快回家！”",
      "宾客们望着向来爽朗的蒙德，无人再怀疑。艾米莉放下酒杯，紧紧握住爱德华伸来的手；山姆、劳埃德与二十余位乡邻搀扶着，一道道身影接连跨过门槛，冲向 1682 年仍亮着暖窗的旧村雪路。",
      "最后几人出逃后，爱德华在风雪里回头大喊：“蒙德！快出来！”蒙德迈向门槛，靴底却像突然生了根。木梁深处传来闷沉的牵扯——他是最早临时住进来的第一位客人，吃过头几顿暖饭，早已与这座旅馆局部融合。只要他强行迈出去，整座屋子便会提前反扑，合死最后几人的退路。",
      "滚烫的泪水滑过他风霜满面的眼角，他却朝风雪里挥了挥手，硬挤出那副大伙最熟悉的笑脸：“你们快回村去！我行囊落楼上了，随后就来！”目送爱德华与艾米莉的背影安全没入旧村灯火，蒙德退回空荡的大厅，抽出铁楔，含泪缓缓合上了厚重的橡木大门。",
      "宏阔大厅骤然死寂，只余满地冷掉的锡杯。他背靠门板望向你，嗓音轻得像怕惊动木梁：“楼上那面银镜还能送你回去……替我看看外面，雪停了没有。若百年后我还留在纸上，别忘了替我补上那行空着的字。”",
    ],
    choices: [
      { id: "return-mirror-after-exodus", text: "上楼穿过古铜银镜，回到现实", next: "neighborRoom" },
    ],
  }),
  farewellEnding: () => ({
    location: "清晨 · 敞开的旅馆大门", title: "两行退房",
    paragraphs: [
      "你蘸饱墨水，先在“蒙德”那一行的空白处落下今天的日期。笔尖离开纸面的刹那，整座旅馆的木梁深处传来一声漫长而轻柔的松响，像是有人终于卸下了背负两百年的担子。",
      "接着，你在自己的名字旁也写下日期。墨迹尚未干透，柜台边那盏总亮着的油灯轻轻闪了一下，自己熄灭了，留下一缕微凉的细烟。",
      "你推开厚重的橡木大门。外面的风雪不知何时已经停了，久违的淡金晨光穿过云杉树梢，照亮一条不再绕回的宽阔雪路。",
      "回头再看时，旅馆的每一扇窗都暗了下来。它看起来只是一座真正老去、空无一人的旧石木房子，静静立在雪停后的森林里。",
    ],
    choices: [],
    ending: "结局 · 两行退房",
  }),
  mirrorLobbyDoor: state => ({
    location: "镜中 · 大厅正门", title: state.flags.edwardReasonHeard && hasItem(state, "doorWedge") ? "先把门打开" : "门后是风雪",
    paragraphs: state.flags.edwardReasonHeard && hasItem(state, "doorWedge") ? [
      "爱德华挤过大厅里举杯起舞的人群，冲到厚重正门前。他用肩重重撞上橡木门板：“……先把门打开！”喊声在过分高阔的大厅里一层层荡开。",
      "暴雪猛地灌进大厅。近处的舞步停了一拍，锡杯里溅出麦酒；门外露出亮着暖窗的旧村雪路。木梁却发出低鸣，沉重门扇正被整座旅馆往回吸合。",
      "爱德华死死撑着正门框。身后人群的欢笑仍在继续，壁炉与柜台之间的暖光深得像没有尽头。",
      "尾部带环的锻铁门楔压在你的掌心。趁门缝尚未合拢，可以把它卡进去。",
    ] : [
      "你挤过大厅里喝酒起舞的人群，来到最右侧带铁铰链的橡木正门前。身后的笑声在宏阔大厅里回旋，门槛缝隙却透进凛冽寒风。",
      "你抵住门板向外推。厚重门扇只颤了一下，像被整座旅馆死死往回吸住；凭你一人，根本推不开。",
      hasItem(state, "doorWedge") ? "铁楔能卡住门缝，却不能替你推开这扇门。爱德华还在 204 等你带它回去。" : "门缝太窄，连一只手也插不进去。你只得松开门板，退回喧闹灯火里。",
    ],
    choices: [
      { id: "wedge-and-escape", text: "用锻铁门楔卡住大厅正门，冲进风雪", next: "mirrorEscapeEnding", available: current => !!current.flags.edwardReasonHeard && hasItem(current, "doorWedge") },
      { id: "back-mirror-lobby", text: "暂不离开，退回大厅", next: "mirrorLobby" },
    ],
  }),
  mirrorEscapeEnding: () => ({
    location: "1682 年 · 旧村雪路", title: "他松开了扶门的手",
    paragraphs: [
      "你俯身将锻铁门楔狠狠卡进大厅正门的门缝。铁与木咬住的一声闷响，截住了旅馆回吸的力量。你侧身挤过爱德华，顺着暴雪冲出旅馆。",
      "雪路没有绕回去。1682 年的旧村仍然完整，石屋窗里亮着暖光，烟囱吐出细烟，路牌旁的石路通向一户又一户尚未坍塌的家。",
      "你回头看。爱德华扶着正门框站在风雪涌入的门口，静静目送你跑远。门后的大厅大得像要把整座村庄装进去，极高木梁下的灯火一层层退进烛雾。",
      "风吹起他的衣角。他望了一眼远处的自由，又回头看向温暖人群。厅里的舞步与举杯声渐缓，艾米莉穿着新婚的裙子，从人群中转身望向他。",
      "他松开了扶门的手。为了妻子，他最终反身退回喧闹灯火中的旅馆。铁楔在木梁低鸣中擦着地板移开，厚重的正门一点点合拢，将两个人留在暖光里。",
      "你攥紧衣领，沿没有消失的旧村雪路继续向前。",
    ],
    choices: [], ending: "结局 · 镜中出走",
  }),
  hallwayNoteFind: state => ({
    location: "二楼 · 204 门前", title: "纸在这里等了百年",
    paragraphs: [
      "折页从木缝里抽出时，边缘几乎要碎掉。镜中宽得像街道的走廊已经收回这条窄廊，204 仍紧闭着，藏纸的位置却完全相同。",
      "你刚看着爱德华折起的新纸，现在泛着百年后的黄。上面的字迹急促：‘门会自己合拢，唯有铁楔可挡。她还笑着，舍不得走。若后人拾此，切莫久留。——爱德华。’",
      "你把便条小心展平。镜里的那一页，确实在这里留下了东西。",
    ],
    choices: [
      { id: "neighbor-door", text: state.flags.neighborRoomSeen ? "走进隔壁 201 房" : "走近虚掩的房门", next: state.flags.neighborRoomSeen ? "neighborRoom" : "neighborDoor" },
      { id: "follow-night-sound", text: "沿楼梯下楼寻找响动", next: "reception", available: current => current.time === "night" },
      { id: "go-reception", text: "沿楼梯下楼回前台", next: "reception", available: current => current.time === "morning" },
      { id: "back-room", text: "回自己的房间", next: state.flags.rescuedFromBasement ? "recoveryRoom" : state.flags.firstNightSlept ? "morningRoom" : "guestRoom" },
      { id: "back-hallway", text: "收好便条，回到长廊", next: "hallway" },
    ],
  }),
  emilySamQuestion: state => ({
    location: "旅馆前台", title: "地窖里的肉没有断过",
    paragraphs: [
      hasItem(state, "samTally") ? "你把山姆的沾油账条放在柜台上，指给艾米莉看半扇野猪、后来一次次多出的鹿肉，以及末尾的‘未见猎人’。" : "你向艾米莉复述山姆账条上的记录：婚宴只带来半扇野猪，雪封后却不断添出鹿肉，末尾写着‘未见猎人’。",
      "她的目光停住了。“他连这个都记下来了。”过了一会儿，她才接着说：“雪封住路以后，地窖里的肉从来没断过。”",
      "“从哪儿来的？”你问。她拢了拢手指：“开始有人问。后来……连山姆自己都不再追问了。”",
      "账条写的是无人带来，她说的是人人仍在吃。两种说法贴在一起，中间留下的空白比那一柜地窖还冷。",
    ],
    choices: [{ id: "back-dialogue", text: "记下她的承认，继续问", next: "truthHub" }],
  }),
  emilyEdwardNightQuestion: state => ({
    location: "旅馆前台", title: "外面风太大了",
    paragraphs: [
      state.flags.edwardReasonHeard ? "你提起 204 新房里爱德华的低语：消失的石柱、没有来处的肉，以及他悄悄准备的铁门楔。艾米莉垂下眼睛。" : "你提起 204 门框里留下的字迹，问艾米莉是否知道爱德华曾准备离开。",
      ...(state.flags.mirrorBanquetSeen ? ["你还说起自己看见的那次推椅和撞门：他喊的是‘先把门打开’。"] : ["“那一夜，他有没有走到过大门口？”你问。"]),
      ...(hasItem(state, "edwardNote") ? ["你展开百年泛黄的折页。艾米莉的指尖碰到‘她还笑着，舍不得走’，微微颤了一下。"] : []),
      "“原来他那晚真的走到过门口……”她低声说，“可他回头时，只对我说外面风太大了。”",
      "“我还想着婚宴没有散，叫他回来坐。他看了我很久，最后还是走了回来。”她望着自己空着的手，“我那时以为，他也舍不得。”",
      hasItem(state, "edwardNote") ? "你没有见到那个选择的全部经过。可便条里的离意，与她记得的回头，终于拼出一种让人难以开口的可能。" : "你没有见到那个选择的全部经过。可你在 204 听到的离意，与她记得的回头，终于拼出一种让人难以开口的可能。",
    ],
    choices: [{ id: "back-dialogue", text: "把这段话记下，继续谈", next: "truthHub" }],
  }),
  cabinet: state => ({
    location: "旅馆前台 · 锁柜", title: hasItem(state, "adultPhoto") ? "已经打开的柜门" : "下层锁柜",
    paragraphs: hasItem(state, "adultPhoto")
      ? ["下层柜门还敞着。里面只剩几件叠好的衣物。"]
      : ["柜门上的锁孔很小，旁边的铜片已经磨得发亮。", ...(hasItem(state, "bronzeKey") ? ["你想起隔壁衣柜里的那把古铜色钥匙。"] : ["你手里的客房钥匙形状不对，插不进锁孔。"])],
    choices: [
      { id: "unlock-cabinet", text: "用古铜色钥匙打开锁柜", next: "photoFind", available: current => hasItem(current, "bronzeKey") && !hasItem(current, "adultPhoto"), apply: current => addItem(current, "adultPhoto") },
      { id: "back-reception", text: "回到前台", next: "reception" },
    ],
  }),
  photoFind: state => ({
    location: "旅馆前台 · 锁柜", title: "衣物下面的合影",
    paragraphs: ["钥匙轻轻一转，柜门开了。里面有几件女士的衣物和一套制服。", "你从衣物下面取出一张旧合影：一位女子站在一个男人身边。", ...(state.flags.portraitSeen ? ["女子的眉眼，和遗迹里那幅画像中的小女孩很像。"] : []), "合影背面写着：他终于向我表白了，还送我一枚亲手做的戒指。"],
    choices: [{ id: "back-reception", text: "收好合影，回到前台", next: "reception" }],
  }),
  breakfastOffer: () => ({
    location: "旅馆前台", title: "早饭的邀请",
    paragraphs: ["前台小姐把一本菜单放在一旁，端来一只盖着盖子的盘子。", "“外面还在下雪。先吃些东西，再考虑赶路吧。”"],
    choices: [
      { id: "accept-breakfast", text: "接受她的好意", next: "breakfastPlate" },
      { id: "decline-breakfast", text: "谢绝，还是想继续赶路", next: "breakfastResult", apply: current => ({ ...current, breakfast: "declined" }) },
      { id: "back-reception", text: "先放下这个决定", next: "reception" },
    ],
  }),
  breakfastPlate: state => ({
    location: "旅馆餐桌", title: "盖子下面",
    paragraphs: ["盘中是几段煎得金黄的香肠，旁边放着面包。", "香气很浓，却有一种你说不上来的甜味。", ...(state.flags.nightKitchenSeen ? ["你想起昨夜厨房案板上的半只野猪。"] : []), ...(state.flags.foodExamined ? ["切口处的肉色偏深，闻起来也不像你熟悉的猪肉。"] : [])],
    choices: [
      { id: "inspect-food", text: "仔细看看香肠", next: "breakfastInspect", apply: current => ({ ...current, flags: { ...current.flags, foodExamined: true } }) },
      { id: "eat-breakfast", text: "把早餐吃下去", next: "breakfastResult", apply: current => ({ ...current, breakfast: "eaten", fusion: Math.min(6, current.fusion + (current.flags.breakfastEaten ? 0 : 1)), flags: { ...current.flags, breakfastEaten: true } }) },
      { id: "pretend-breakfast", text: "假装吃了，悄悄放下餐具", next: "breakfastResult", apply: current => ({ ...current, breakfast: "pretended" }) },
    ],
  }),
  breakfastInspect: state => ({
    location: "旅馆餐桌", title: "不熟悉的肉香",
    paragraphs: ["你拨开香肠外层，肉色比想象中更深。", "那股甜味混在热气里，盖过了本该有的猪肉气味。", ...(state.flags.nightKitchenSeen ? ["昨夜那半只野猪就摆在案板上。现在盘里的肉，却让你无法把两者对上。"] : [])],
    choices: [{ id: "back-plate", text: "再看看盘子", next: "breakfastPlate" }, { id: "eat-breakfast", text: "还是把早餐吃下去", next: "breakfastResult", apply: current => ({ ...current, breakfast: "eaten", fusion: Math.min(6, current.fusion + (current.flags.breakfastEaten ? 0 : 1)), flags: { ...current.flags, breakfastEaten: true } }) }, { id: "pretend-breakfast", text: "假装吃了", next: "breakfastResult", apply: current => ({ ...current, breakfast: "pretended" }) }],
  }),
  breakfastResult: state => ({
    location: "旅馆餐桌", title: state.breakfast === "eaten" ? "留在胃里的暖意" : "没动的早餐",
    paragraphs: state.breakfast === "eaten"
      ? ["热气沿着喉咙落下，赶路的疲惫缓了些。", ...(state.flags.nightKitchenSeen ? ["肉的纤维和味道更像你尝过的鹿肉，不像昨夜她在厨房处理的野猪。你又咬了一口，仍然如此。"] : []), "你忽然觉得旅馆里比刚才更暖。那张餐桌，像是你已经坐过许多次。", "前台小姐端着餐盘去了厨房。"]
      : state.breakfast === "pretended"
        ? ["你趁她转身，悄悄把餐具放好，做出已经吃过的样子。", "前台小姐没有追问，端着盘子往厨房去了。"]
        : ["你谢绝了早餐。她只说“路上小心”，随后端着盘子往厨房去了。", "大厅里只剩下你的脚步声。"],
    choices: [
      { id: "back-reception", text: "回到前台", next: "reception" },
      { id: "ground-hall", text: "沿一楼走廊看看", next: "groundHall" },
      { id: "go-outside", text: "到旅馆外看看", next: "entrance" },
    ],
  }),
  groundHall: state => ({
    location: "一楼 · 走廊", title: "画框排成的长廊",
    paragraphs: ["走廊两侧挂着一幅幅肖像画，画框上的灰尘很少。", state.time === "night" ? "厨房门下透出光，断续的剁切声从里面传来。" : "尽头有一道通往厨房的门，里面传来碗碟相碰的轻响。", "厨房旁是一扇较宽的旧双开门。门楣上还留着褪色的花饰。", ...(state.flags.neighborRoomSeen ? ["你记起隔壁房间地板下的声音，发现墙角还有一道向下的窄楼梯。"] : ["墙角另有一道向下的窄楼梯。越往下，光线越暗。"])],
    choices: [
      { id: "kitchen-threshold", text: state.time === "night" ? "推开亮着灯的厨房门" : "走到厨房门口", next: state.time === "night" ? "nightKitchen" : "kitchenThreshold", apply: current => current.time === "night" ? { ...current, flags: { ...current.flags, nightKitchenSeen: true } } : current },
      { id: "banquet-door", text: state.flags.firstNightSlept ? "推开旧双开门走进宴会厅" : "查看厨房旁的旧双开门", next: state.flags.firstNightSlept ? "banquetHall" : "banquetDoor" },
      { id: "basement-door", text: state.flags.basementUnlocked ? "推门走下地下室螺旋楼梯" : "走到尽头的地下室门前", next: state.flags.basementUnlocked ? "basementStairs" : "basementDoor" },
      { id: "back-reception", text: "回到前台", next: "reception" },
    ],
  }),
  nightKitchen: () => ({
    location: "一楼 · 夜间厨房", title: "案板上的野猪",
    paragraphs: ["半只剥了皮的野猪横在案板上。切下的肉被分成小块，一部分已经没入绞肉机。", "前台小姐正在制作香肠，袖口和围裙上沾着血。刀落下时，你在楼上听见的闷响又响了一次。", "厨房另一侧有一道通向旧双开门方向的窄门。"],
    choices: [
      { id: "greet-night-kitchen", text: "和她打声招呼", next: "nightKitchenTalk", apply: current => ({ ...current, flags: { ...current.flags, nightKitchenSpoken: true } }) },
      { id: "peek-banquet-door", text: "从侧门看看那扇旧双开门", next: "banquetDoor" },
      { id: "leave-night-kitchen", text: "不惊动她，退回走廊", next: "groundHall" },
    ],
  }),
  nightKitchenTalk: () => ({
    location: "一楼 · 夜间厨房", title: "明天的早饭",
    paragraphs: ["她回头看见你，停下刀，笑了笑。", "“我在准备明天的早饭。是不是吵到你了？”", "案板上的野猪还在，血顺着木纹停在绞肉机旁。"],
    choices: [
      { id: "ask-night-meat", text: "问她这半只野猪从哪里来", next: "nightKitchenMeat" },
      { id: "leave-night-kitchen", text: "说自己睡不着，回到走廊", next: "groundHall" },
    ],
  }),
  nightKitchenMeat: () => ({
    location: "一楼 · 夜间厨房", title: "雪前留下的肉",
    paragraphs: ["“雪下大以前送来的。”她把手上的血擦在围裙上，视线又落回案板。", "你没有在旅馆外见过猎人，也不知道这场雪是什么时候开始的。"],
    choices: [{ id: "leave-night-kitchen", text: "不再打扰她，退回走廊", next: "groundHall" }],
  }),
  kitchenThreshold: state => ({
    location: "一楼 · 厨房门口", title: "门缝里的声音",
    paragraphs: ["厨房里有人在收拾碗碟。你从门边看见案板和绞肉机，台面被仔细擦过，木纹深处却仍有暗色痕迹。", ...(state.flags.foodExamined ? ["那股肉香与你在餐桌前闻到的一样。"] : []), "里面的脚步声渐渐靠近。侧门通向旁边的旧宴会厅。"],
    choices: [{ id: "back-ground-hall", text: "退回一楼走廊", next: "groundHall" }, { id: "through-banquet-side", text: "沿侧门回到旧宴会厅", next: "banquetHall", available: current => current.flags.firstNightSlept }],
  }),
  banquetDoor: state => ({
    location: "一楼 · 旧双开门", title: "褪色的花饰",
    paragraphs: state.flags.firstNightSlept
      ? ["双开门上的花饰褪了色。门闩已经松开，门缝里只见一张蒙灰的长桌。", ...(state.flags.nightKitchenSeen ? ["你记得昨夜从厨房侧门也能看见这里。"] : [])]
      : ["双开门上的花饰褪了色，门把却推不动。你贴近门板，听见一声很轻的杯盏碰响。", "厨房的侧门也通向这边，门内的声音很快又停了。"],
    choices: [
      { id: "enter-banquet", text: "走进旧宴会厅", next: "banquetHall", available: current => current.flags.firstNightSlept },
      { id: "back-night-kitchen", text: "从侧门回到夜间厨房", next: "nightKitchen", available: current => current.time === "night" && !current.flags.firstNightSlept },
      { id: "back-ground-hall", text: "退回一楼走廊", next: "groundHall" },
    ],
  }),
  banquetHall: state => ({
    location: "一楼 · 旧宴会厅", title: "留在桌边的座位",
    paragraphs: ["厅里没有人。长桌和餐椅积着薄灰，几把椅子却被推向门口，地上留着较新的拖痕。", "一端的桌面有几圈深色杯印，左侧墙上的厨房侧门虚掩着，透出些微暖光；右侧高耸的哥特雪窗外，只有无边的冷杉林。", ...(hasItem(state, "oldLedger") ? ["你想起账本里为婚宴准备的啤酒、蛋糕与香肠。"] : []), ...(state.flags.weddingStoryHeard ? ["艾米莉说过，婚宴之后大家在这里住了一晚。"] : [])],
    choices: [
      { id: "inspect-banquet-table", text: "查看杯印和椅脚拖痕", next: "banquetTable", apply: current => ({ ...current, flags: { ...current.flags, banquetTableSeen: true } }) },
      { id: "listen-banquet", text: "停下来听一听", next: "banquetEcho", available: current => !!current.flags.banquetTableSeen, apply: current => ({ ...current, flags: { ...current.flags, banquetEchoHeard: true } }) },
      { id: "through-kitchen-side", text: "从左侧门走到厨房门口", next: "kitchenThreshold" },
      { id: "back-banquet-door", text: "从双开门回到一楼走廊", next: "groundHall" },
    ],
  }),
  banquetTable: state => ({
    location: "一楼 · 旧宴会厅", title: "通向门口的拖痕",
    paragraphs: ["椅脚下的木地板有两道浅痕，一直朝双开门延伸。别处落着灰，浅痕里却很干净。", "桌上的杯印已经渗进木头。仅凭这些，你不知道那晚是谁移动了椅子。", ...(hasItem(state, "oldLedger") ? ["账本记录了婚宴用的几桶啤酒，却没有记下客人离席的时间。"] : [])],
    choices: [
      { id: "listen-banquet", text: "停下来，听一听空厅里的回声", next: "banquetEcho", apply: current => ({ ...current, flags: { ...current.flags, banquetEchoHeard: true } }) },
      { id: "back-banquet", text: "回到长桌旁", next: "banquetHall" },
    ],
  }),
  banquetEcho: () => ({
    location: "一楼 · 旧宴会厅", title: "杯盏之后",
    paragraphs: ["你站着没动，听见两只杯子轻轻碰在一起，随后是一段被椅脚声盖住的话。", "“……先把门打开。”", "声音停了。桌边仍然空着，通向门口的拖痕就在你脚下。"],
    choices: [
      { id: "inspect-banquet-table", text: "再看杯印和椅脚拖痕", next: "banquetTable", apply: current => ({ ...current, flags: { ...current.flags, banquetTableSeen: true } }) },
      { id: "through-kitchen-side", text: "从左侧门走到厨房门口", next: "kitchenThreshold" },
      { id: "back-banquet", text: "再看一眼空厅", next: "banquetHall" },
      { id: "back-banquet-door", text: "离开旧宴会厅", next: "groundHall" },
    ],
  }),
  deskDrawer: () => ({
    location: "旅馆前台", title: "抽屉里的旧账本",
    paragraphs: ["上层抽屉没有上锁。里面放着一本旧账本，页角已被翻得发软。", "你把它收好。抽屉下方还有一扇锁着的小柜门。"],
    choices: [{ id: "back-reception", text: "关上抽屉，回到前台", next: "reception" }],
  }),
  basementDoor: state => ({
    location: "旅馆 · 地下室门前", title: state.flags.basementUnlocked ? "已经打开的门" : "地下室的锁",
    paragraphs: state.flags.basementUnlocked
      ? ["地下室的门仍然开着。螺旋楼梯消失在昏暗之中，一股潮湿的酒香从下方浮上来。"]
      : ["窄楼梯尽头是一扇厚重的门。门后很安静，锁孔却像被人反复使用过。", ...(hasItem(state, "silverKey") ? ["你摸到口袋里的银白色钥匙。"] : ["你试了试客房钥匙，锁舌纹丝不动。"])],
    choices: [
      { id: "unlock-basement", text: "用银白色钥匙开门", next: "basementStairs", available: current => !current.flags.basementUnlocked && hasItem(current, "silverKey"), apply: current => ({ ...current, flags: { ...current.flags, basementUnlocked: true } }) },
      { id: "enter-basement", text: "走下螺旋楼梯", next: "basementStairs", available: current => current.flags.basementUnlocked },
      { id: "kitchen-threshold", text: state.time === "night" ? "推开亮着灯的厨房门" : "走到厨房门口", next: state.time === "night" ? "nightKitchen" : "kitchenThreshold", apply: current => current.time === "night" ? { ...current, flags: { ...current.flags, nightKitchenSeen: true } } : current },
      { id: "banquet-door", text: state.flags.firstNightSlept ? "推开旧双开门走进宴会厅" : "查看厨房旁的旧双开门", next: state.flags.firstNightSlept ? "banquetHall" : "banquetDoor" },
      { id: "back-ground-hall", text: "回到一楼走廊", next: "groundHall" },
    ],
  }),
  basementStairs: () => ({
    location: "旅馆 · 地下室螺旋梯", title: "湿冷的石砌螺旋塔井",
    paragraphs: ["你跨过门槛，步入一座古旧而湿冷的中世纪石砌螺旋塔井。粗凿不平的楔形石阶围绕中央圆石柱盘旋上下：抬头仍可见一楼走廊半掩的厚木门与暖光，脚下石阶则顺着柱身盘入漆黑积水的地底。", "弧形石壁上的铁壁灯摇曳不定，每往下踏一步，空气里潮湿的酒香与地底寒意便更沉一分。"],
    choices: [{ id: "descend", text: "沿螺旋石阶盘旋向下", next: "basementShore" }, { id: "back-basement-door", text: "沿螺旋石阶回到一楼走廊", next: "groundHall" }],
  }),
  basementShore: state => ({
    location: "旅馆 · 地下室底端", title: "没有酒桶的酒窖",
    paragraphs: ["转过二十多级粗糙湿滑的螺旋石阶，脚下终于踏入没过鞋底的冰凉黑水。身后窄塔没入深暗，眼前是一道低矮收束的石砌拱门，通向旅馆地基正下方的积水通道。", ...(state.flags.neighborWaterDrank ? ["潮气钻进嘴里，那一点凉涩让你想起隔壁床头的水。这里又混着酒香，你不能确定两处水是否相同。"] : [])],
    choices: [{ id: "wade", text: "涉水走向低矮拱道", next: "floodedPassage" }, { id: "back-basement-stairs", text: "沿螺旋石阶向上返回", next: "basementStairs" }],
  }),
  floodedPassage: state => ({
    location: "旅馆 · 地下 T 型路口", title: "分叉的暗道",
    paragraphs: ["水没过脚踝。沿积水拱道涉行十余步后，前方被一面古旧石墙截断，分作左右两条岔路。", "左侧拱口下，水面正缓缓打着旋涡汇入一只圆形石砌排水孔；右侧拱口的石砖缝隙间，暗红潮湿的肉质筋膜正像活物般顺着拱壁往外蔓延。", ...(state.flags.doorplatesSeen ? ["支撑通道的石料让你想起村庄遗迹里那些残存的墙。"] : [])],
    choices: [{ id: "look-hole", text: "向左岔路走近圆形排水孔", next: "drainHole" }, { id: "follow-wall", text: "向右岔路走入渗出血肉的长廊", next: "fleshCorridor", apply: current => ({ ...current, flags: { ...current.flags, basementTruthSeen: true } }) }, { id: "back-shore", text: "退回螺旋石阶底端", next: "basementShore" }],
  }),
  drainHole: state => ({
    location: "旅馆 · 地下室左岔", title: "圆形的洞口",
    paragraphs: ["洞口边缘被水磨得光滑。往下看，灯光照不到底。", "水流不断被卷进去，像有什么东西在下方缓慢地呼吸。", ...(state.flags.rescuedFromBasement ? ["你记得上一次落入水中时伸来的手，却不知道它还会不会出现。"] : [])],
    choices: [{ id: "jump", text: state.flags.rescuedFromBasement ? "再次跳入洞口" : "跳入洞口", next: "underwater" }, { id: "follow-wall", text: "转身走向右侧血肉长廊", next: "fleshCorridor", apply: current => ({ ...current, flags: { ...current.flags, basementTruthSeen: true } }) }, { id: "back-passage", text: "退回 T 型路口", next: "floodedPassage" }],
  }),
  fleshCorridor: state => ({
    location: "旅馆 · 地下室右岔", title: "被血肉闭合的长廊",
    paragraphs: ["越往深处走，石壁便越快被温热起伏的暗红血肉吞没。两侧墙体与低矮顶棚不断向内挤压收窄，直至尽头彻底被厚重蠕动的活体肉壁封死，再无前路。", "水里的酒香更浓了。右侧半石半肉的墙面上嵌着一只氧化的黄铜龙头，脚边水中横着一根被肉筋缠住的倒塌石柱。", ...(state.flags.doorplatesSeen ? ["石柱的雕纹像是你在村庄遗迹见过的样式。"] : [])],
    choices: [
      { id: "inspect-pillar", text: "仔细看倒塌的石柱", next: "brokenPillar", apply: current => ({ ...current, flags: { ...current.flags, pillarExamined: true } }) },
      { id: "inspect-tap", text: "查看墙上的龙头", next: "wallTap", apply: current => ({ ...current, flags: { ...current.flags, tapExamined: true } }) },
      { id: "listen-wall", text: "停下，听血肉闭合处传来的声音", next: "wallVoice", apply: current => ({ ...current, flags: { ...current.flags, basementVoiceHeard: true } }) },
      { id: "back-passage", text: "退回 T 型路口", next: "floodedPassage" },
    ],
  }),
  brokenPillar: state => ({
    location: "旅馆 · 地下室深处", title: "倒下的石柱",
    paragraphs: ["柱面上有磨损的花纹，被一层潮湿的膜覆住。石头的轮廓却还清楚。", ...(state.flags.doorplatesSeen ? ["你想起遗迹里“爱德华与艾米莉之家”附近的石料。纹路和刻痕几乎一样。"] : ["这石料看起来很熟悉，像旅馆外那些废弃房屋的一部分。"])],
    choices: [
      { id: "inspect-tap", text: "转去查看墙上的龙头", next: "wallTap", apply: current => ({ ...current, flags: { ...current.flags, tapExamined: true } }) },
      { id: "listen-wall", text: "停下，听血肉闭合处传来的声音", next: "wallVoice", apply: current => ({ ...current, flags: { ...current.flags, basementVoiceHeard: true } }) },
      { id: "back-flesh", text: "回到水道深处", next: "fleshCorridor" },
    ],
  }),
  wallTap: () => ({
    location: "旅馆 · 地下室深处", title: "墙上的龙头",
    paragraphs: ["龙头下滴着带有酒香的液体，滴落处泛起很慢的涟漪。", "你伸手扶住墙面，手掌下的纹理竟轻轻起伏了一下。"],
    choices: [
      { id: "inspect-pillar", text: "转去查看脚边倒塌的石柱", next: "brokenPillar", apply: current => ({ ...current, flags: { ...current.flags, pillarExamined: true } }) },
      { id: "listen-wall", text: "停下，听血肉闭合处传来的声音", next: "wallVoice", apply: current => ({ ...current, flags: { ...current.flags, basementVoiceHeard: true } }) },
      { id: "back-flesh", text: "离开龙头", next: "fleshCorridor" },
    ],
  }),
  wallVoice: () => ({
    location: "旅馆 · 地下室深处", title: "闭合处断续的声音",
    paragraphs: ["你避开滴水声，俯身贴近尽头那道温热起伏的暗红血肉闭合处。几下闷沉轻微的敲击之后，话语从肉缝更深处挤出来。", "“……外面……雪停了吗？”", "你分不清声音是从肉壁后面、楼上，还是沿着整座旅馆传来的。"],
    choices: [
      { id: "answer-wall-voice", text: "告诉它，外面还在下雪", next: "wallVoiceReply" },
      { id: "back-flesh", text: "不作声，退回通道", next: "fleshCorridor" },
    ],
  }),
  wallVoiceReply: () => ({
    location: "旅馆 · 地下室深处", title: "没有说完的话",
    paragraphs: ["你说雪还没有停。温热的血肉闭合处深处传来三下慢而轻的敲击。", "“还是……门……”后半句话被水声盖住。", "你再问是谁，肉缝里只剩潮冷薄雾与滴水。"],
    choices: [
      { id: "inspect-pillar", text: "转去查看倒塌的石柱", next: "brokenPillar", apply: current => ({ ...current, flags: { ...current.flags, pillarExamined: true } }) },
      { id: "inspect-tap", text: "转去查看墙上的龙头", next: "wallTap", apply: current => ({ ...current, flags: { ...current.flags, tapExamined: true } }) },
      { id: "back-flesh", text: "记下声音，回到水道", next: "fleshCorridor" },
    ],
  }),
  underwater: state => ({
    location: "地下室 · 水下", title: "灯光消失的地方",
    paragraphs: ["你跳入洞口。水猛地包住了你，手里的灯被冲走，头顶的圆洞转眼分辨不清。", "你奋力向上游，却只闻到越来越重的腥味。肺里最后一口气快要耗尽。", ...(state.flags.emilySawRing && !state.flags.rescuedFromBasement ? ["昏暗里，似乎有什么正在向你靠近。"] : [])],
    choices: [{ id: "seek-air", text: "挣扎着寻找出口", next: current => current.flags.emilySawRing && !current.flags.rescuedFromBasement ? "underwaterRescue" : "drownedEnding" }],
  }),
  underwaterRescue: () => ({
    location: "地下室 · 水下", title: "伸来的手",
    paragraphs: ["就在你快要失去意识时，一只手抓住你的手腕，把你拉离水流。", "你没能看清那是谁。冰冷的水声远了，眼前只剩黑暗。"],
    choices: [{ id: "wake", text: "睁开眼", next: "recoveryRoom", apply: current => ({ ...current, day: current.day + 1, time: "morning", fusion: Math.min(6, current.fusion + 2), flags: { ...current.flags, rescuedFromBasement: true } }) }],
  }),
  recoveryRoom: state => ({
    location: "二楼 · 客房", title: state.flags.choseToStay ? "熟悉的客房" : "像一场梦",
    paragraphs: state.flags.choseToStay
      ? ["你又回到客房。湿衣早已晾干，床头灯却仍在原来的位置亮着。", "你不需要看门上的号码，也知道这是自己的房间。"]
      : ["你在自己的床上醒来，头很沉。昨夜的水、黑暗和那只手都像一场噩梦。", "被单的一角仍然潮湿，袖口还有一股地下室的气味。", state.fusion >= 3 ? "房间的摆设已经熟悉得像是你自己的家。" : "窗外仍在下雪，旅馆却比从前更让你安心。"],
    choices: [
      { id: "stay-one-more-night", text: "把湿衣晾好，再住一晚", next: "lingeringNight", available: current => current.fusion >= 4 && !current.flags.choseToStay, apply: current => ({ ...current, day: current.day + 1, time: "morning", fusion: Math.min(6, current.fusion + 1), flags: { ...current.flags, choseToStay: true } }) },
      { id: "leave-room", text: "推门到走廊上", next: "hallway" },
    ],
  }),
  lingeringNight: () => ({
    location: "二楼 · 客房", title: "再留一夜",
    paragraphs: ["你把湿衣晾在床边。到傍晚时，衣角仍带着潮气。", "窗外的雪遮住了远处的路。你躺回床上，楼下有人走动，却没再分辨那是谁。", "一夜过去。醒来时，你知道从这里走到柜台需要转过几个弯。"],
    choices: [{ id: "leave-room", text: "沿熟悉的路走出客房", next: "hallway" }],
  }),
  drownedEnding: () => ({
    location: "地下室 · 水下", title: "再也没有浮上来",
    paragraphs: ["你伸手摸索，却碰不到石壁，也找不到来时的洞口。", "水声渐渐远了。旅馆的灯光再没有出现。"],
    choices: [],
    ending: "结局 · 水下的寂静",
  }),
  confrontationOpening: state => ({
    location: "旅馆前台", title: "她知道你去了下面",
    paragraphs: ["你提起地下室里像肉一样的墙，还有那股不散的酒香。", ...(state.flags.pillarExamined ? ["你又说起那根与旧村庄相似的石柱。"] : []), ...(state.flags.basementVoiceHeard ? ["你还听见墙后断续的人声，却不知道那是谁。"] : []), "前台小姐的手停在登记簿上。“你去了下面？”"],
    choices: [{ id: "press-emily", text: "问她那究竟是谁的房子", next: "emilyAnswer", apply: current => ({ ...current, flags: { ...current.flags, emilyAdmittedHouse: true } }) }, { id: "back-reception", text: "暂时不再追问", next: "reception" }],
  }),
  emilyAnswer: () => ({
    location: "旅馆前台", title: "以前不是它的",
    paragraphs: ["她沉默了很久。", "“那不是我们的房子。”她说完，又改口：“至少……以前不是它的。”", "你看向她身后的旅馆墙壁。木头深处传来一声很轻的响动。"],
    choices: [{ id: "continue-truth", text: "继续问她过去发生了什么", next: "truthHub" }, { id: "back-reception", text: "把疑问暂时收起来", next: "reception" }],
  }),
  truthHub: state => ({
    location: "旅馆前台", title: "她终于没有回避",
    paragraphs: [
      state.flags.emilyAdmittedHouse ? "前台小姐把手从登记簿上移开。她没有请你坐下，也没有催你回房。" : state.flags.samTallyRead || hasItem(state, "samTally") || state.flags.edwardReasonHeard || hasItem(state, "edwardNote") ? "你朝柜台与厨房之间唤了一声，提起刚带回来的旧事。前台小姐停下手里的活，走到柜台前听你说完。" : "前台小姐把手从登记簿上移开，等着你开口。",
      state.flags.weddingStoryHeard ? "婚礼当夜的雪，似乎还在窗外落着。" : "“你可以问。”她说，“我不一定都记得。”",
      ...(state.fusion >= 4 ? ["柜台后的地方莫名让你觉得熟悉，像是已经在这里站过许多年。"] : []),
    ],
    choices: [
      { id: "ask-wedding", text: "问旧村庄的人后来怎样了", next: "weddingMemory" },
      { id: "ask-edward", text: "问爱德华如今在哪里", next: "edwardAnswer", available: current => current.flags.weddingStoryHeard || current.flags.doorplatesSeen },
      { id: "ask-identity", text: "问她还记得自己是谁吗", next: "identityAnswer" },
      { id: "ask-kitchen", text: "问昨夜野猪和早餐为何对不上", next: "kitchenQuestion", available: current => !!current.flags.nightKitchenSeen && (current.breakfast === "eaten" || !!current.flags.breakfastEaten || current.flags.foodExamined) },
      { id: "ask-banquet", text: "问宴会厅里通向门口的拖痕", next: "banquetQuestion", available: current => !!current.flags.banquetTableSeen },
      { id: "ask-sam-tally", text: "问山姆账条上没有猎人的鹿肉", next: "emilySamQuestion", available: current => hasItem(current, "samTally") || !!current.flags.samTallyRead },
      { id: "ask-edward-night", text: hasItem(state, "edwardNote") ? "给她看爱德华留在 204 门缝的便条" : "问爱德华那一夜为什么想走", next: "emilyEdwardNightQuestion", available: current => !!current.flags.edwardReasonHeard || hasItem(current, "edwardNote") },
      { id: "ask-inn", text: "问旅馆究竟是什么", next: "innNature", available: current => current.flags.weddingStoryHeard, apply: current => ({ ...current, flags: { ...current.flags, innNatureHeard: true } }) },
      { id: "ask-leave", text: "问自己怎样才能离开", next: "checkoutHint", available: current => current.flags.innNatureHeard, apply: current => ({ ...current, flags: { ...current.flags, checkoutHintSeen: true } }) },
      { id: "back-reception", text: "暂时结束谈话", next: "reception" },
    ],
  }),
  kitchenQuestion: state => ({
    location: "旅馆前台", title: "昨夜与今晨",
    paragraphs: ["你说起昨夜厨房里的半只野猪，又说早餐香肠的肉色。", ...(state.breakfast === "eaten" || state.flags.breakfastEaten ? ["“我吃过。味道更像鹿肉。”"] : ["“我拨开看过，和案板上的肉不同。”"]), "艾米莉看向厨房门：“我昨晚做的就是香肠。”", "你问她用的究竟是什么肉。她张了张口，最后只是说：“你昨夜真的来过？”"],
    choices: [{ id: "back-dialogue", text: "把这句话记下，继续问", next: "truthHub" }],
  }),
  banquetQuestion: state => ({
    location: "旅馆前台", title: "椅脚留下的痕迹",
    paragraphs: ["你说起旧宴会厅里朝门口延伸的椅脚拖痕。", ...(state.flags.banquetEchoHeard ? ["你还提起那句没听清是谁说的“先把门打开”。"] : []), "“我记得大家坐到很晚。”艾米莉说。她想了想，又说：“那把椅子是谁挪的，我不记得了。”", "她没有否认你看到的痕迹，也没有看向宴会厅。"],
    choices: [{ id: "back-dialogue", text: "继续问她别的事", next: "truthHub" }],
  }),
  weddingMemory: state => ({
    location: "旅馆前台", title: "婚礼那天",
    paragraphs: [
      ...(hasItem(state, "oldLedger") ? ["你翻开旧账本，指给她看婚庆那页的蛋糕、猪肉香肠和啤酒。她看了一眼，像是闻到了那个夜晚厨房里的味道。"] : ["你问旧村庄的人后来去了哪里。她望向厨房：“我和爱德华结婚那天，大家都在这里。”"]),
      "“山姆喝多了，劳埃德把酒洒在桌布上。爱德华嫌蛋糕太甜，可最后还是吃了两块。”",
      "她说这些名字时很自然，仿佛他们只是刚刚离开餐桌。她轻轻笑了一下：“那大概是我这一辈子最开心的一天。”",
    ],
    choices: [{ id: "what-after-wedding", text: "后来发生了什么？", next: "snowNight" }, { id: "back-dialogue", text: "先问别的事", next: "truthHub" }],
  }),
  snowNight: () => ({
    location: "旅馆前台", title: "那场一直没停的雪",
    paragraphs: ["“后来雪越来越大。大家说，反正这里有的是房间，不如住一晚再走。”", "“第二天呢？”她没有回答。你又问了一遍。", "“我们没有离开。”"],
    choices: [{ id: "ask-why-stay", text: "问她为什么没走", next: "whyTheyStayed", apply: current => ({ ...current, flags: { ...current.flags, weddingStoryHeard: true } }) }, { id: "back-dialogue", text: "先问别的事", next: "truthHub" }],
  }),
  whyTheyStayed: () => ({
    location: "旅馆前台", title: "留下来的人",
    paragraphs: ["“一开始是雪。”", "“后来呢？”", "“后来……有人不想回去了。”她望着柜台上的木纹，“我不知道从哪一天起，我们都把这里当成了家。”"],
    choices: [{ id: "back-dialogue", text: "继续问她", next: "truthHub" }, { id: "back-reception", text: "暂时结束谈话", next: "reception" }],
  }),
  edwardAnswer: state => ({
    location: "旅馆前台", title: "他就在这里",
    paragraphs: [
      ...(hasItem(state, "ring") ? ["你把戒指放到柜台上，给她看内侧的名字。她的手指动了一下，却没有碰它。"] : state.ringDroppedOnDay !== null && hasItem(state, "silverKey") ? ["你说起投入井中的戒指，还有第二天从木桶里得到的银白色钥匙。她看着那把钥匙，很久没说话。"] : hasItem(state, "adultPhoto") ? ["你拿出锁柜里的合影，问起站在她身边的男人。"] : ["你问爱德华现在在哪里。她抬眼望了一眼楼上。"]),
      "“他就在这里。”",
      "楼上传来一声沉重的拖动。你问是哪间房，她摇头：“不是房间。”",
    ],
    choices: [{ id: "back-dialogue", text: "继续问她", next: "truthHub" }],
  }),
  identityAnswer: state => ({
    location: "旅馆前台", title: "她记得的事",
    paragraphs: [
      ...(state.flags.portraitSeen ? ["你说起旧屋里那幅标着 1682 年的全家福画像。她低声念出画背的名字：“艾米莉。”又说起小时候那间屋子的窗。"] : ["你问她还记不记得旅馆出现之前的家。“我叫艾米莉。”她说起小时候那间屋子的窗，仿佛那只是几年前的事。"]),
      "“我记得爱德华送我的戒指，也记得我们的婚礼。”她停了很久，“可是我不记得上一次离开这里是什么时候。”",
      "“有时候我在厨房，有时候在楼上。有时候，我以为自己一直站在这里。”",
    ],
    choices: [{ id: "ask-if-emily", text: "那你还是艾米莉吗？", next: "identityDoubt" }, { id: "back-dialogue", text: "继续问别的事", next: "truthHub" }],
  }),
  identityDoubt: () => ({
    location: "旅馆前台", title: "她是谁",
    paragraphs: ["“所以，你已经不是艾米莉了？”", "她看着自己的手，过了一会儿才问你：", "“如果我还记得她的一切，那我算不算她？”"],
    choices: [{ id: "back-dialogue", text: "继续问她", next: "truthHub" }],
  }),
  innNature: state => ({
    location: "旅馆前台", title: "房子与旅馆",
    paragraphs: [
      "“我不知道它是什么。我们谁都不知道。它来的时候，这里还没有旅馆。一夜之间，它就站在那里了。”",
      ...(state.flags.pillarExamined && state.flags.doorplatesSeen ? ["你提起旧村庄的门牌和地下室的石柱。她点点头：“那些原本是我们的屋子。现在，你也看见它们在哪里了。”"] : ["“后来，旧房子一间间不见了。我们还是能在这里找到它们的一些地方。”"]),
      "“后来我们怕它。大雪下起来的时候，我们又需要它。最后……”她环视大厅，“我分不清是谁需要谁。”",
    ],
    choices: [{ id: "ask-leave-now", text: "那我要怎么离开？", next: "checkoutHint", apply: current => ({ ...current, flags: { ...current.flags, checkoutHintSeen: true } }) }, { id: "back-dialogue", text: "继续问别的事", next: "truthHub" }],
  }),
  checkoutHint: () => ({
    location: "旅馆前台", title: "空着的日期",
    paragraphs: ["“所以没有人能离开？”你问。", "“我没有说过这个。”她回答。", "“那我要怎么走？”", "她没有指向门，只看了一眼柜台上摊开的登记簿。你的名字旁，退房日期仍然空着。"],
    choices: [{ id: "open-registry", text: "走到登记簿前", next: "registry", apply: current => ({ ...current, flags: { ...current.flags, registrySeen: true, ownEntrySeen: true } }) }, { id: "back-dialogue", text: "还有话想问", next: "truthHub" }],
  }),
  checkoutEnding: state => ({
    location: "旅馆外", title: "退房日期",
    paragraphs: [
      "你在自己的名字旁写下今天的日期。笔尖离开纸页时，脚下的木板深处传来一声闷响，像有什么东西松开了手。",
      "前台小姐望着那个日期，很久没有说话。最后，她向旁边让开一步，为你留出通往门口的路。",
      ...(state.fusion >= 3 ? ["你走过柜台时，仍能感到那股熟悉的暖意。但门已经开了。"] : []),
      "你推门走进雪里。前方的路没有绕回旅馆，也不再通向那片相同的树林。",
      "你回头时，门口还亮着灯。然后你继续向前走。",
    ],
    choices: [],
    ending: "结局 · 退房",
  }),
  rescueQuestion: () => ({
    location: "旅馆前台", title: "没人承认的救援",
    paragraphs: ["“是谁把我从水里拉出来的？”你问。", "前台小姐看了看你尚未干透的袖口，没有回答，只轻声说：“你醒来就好。”"],
    choices: [{ id: "back-reception", text: "回到大厅", next: "reception" }],
    previewEnd: "你还能回到地下室，沿墙寻找另一条路。",
  }),
  escape: state => ({
    location: "森林之外", title: "你确实离开了这片森林",
    paragraphs: [
      "你继续走，没有再向那盏灯靠近。旅馆的木框、招牌和窗在每次回望时都更旧一些，最后连灯也被雪遮住。",
      "脚下的道路渐渐开阔。等你再次回过头，身后只剩下树木，那间旅馆没有再出现。",
      state.time === "morning" ? "晨光落在前方的路上。你继续赶路。" : "风雪还在下。你把衣领拉紧，继续赶路。",
    ],
    choices: [],
    ending: "结局 · 一直向前",
  }),
};
