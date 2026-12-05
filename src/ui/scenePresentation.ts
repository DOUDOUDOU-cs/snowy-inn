import type { Choice, GameState, Scene, SceneId } from "../game/types.ts";
import type { SceneArt } from "./sceneArt.ts";

export interface SceneActionGroup {
  id: string;
  label: string;
  kind: "object" | "person" | "exit" | "decision";
  /** Centre of the object, in percent of the complete image. */
  anchor?: { x: number; y: number };
  /** Clickable extent around the anchor, in percent of the image; defaults by kind. */
  area?: { w: number; h: number };
  /** Off-picture exits leave from this side of the frame. */
  edge?: "left" | "right";
  choices: Choice[];
}

export type SceneMode = "environment" | "detail" | "dialogue" | "decision" | "ending";
type Mode = SceneMode;
interface GroupDefinition extends Omit<SceneActionGroup, "choices"> { choiceIds: readonly string[] }
interface PresentationDefinition { space: string; mode: Mode; groups: readonly GroupDefinition[] }

const group = (id: string, label: string, kind: SceneActionGroup["kind"], choiceIds: string[],
  x?: number, y?: number, w?: number, h?: number): GroupDefinition => ({
  id, label, kind, choiceIds,
  ...(x !== undefined && y !== undefined ? { anchor: { x, y } } : {}),
  ...(w !== undefined && h !== undefined ? { area: { w, h } } : {}),
});
const object = (id: string, label: string, ids: string[], x?: number, y?: number, w?: number, h?: number) => group(id, label, "object", ids, x, y, w, h);
const exit = (id: string, label: string, ids: string[], x?: number, y?: number, w?: number, h?: number) => group(id, label, "exit", ids, x, y, w, h);
const toward = (edge: "left" | "right", definition: GroupDefinition): GroupDefinition => ({ ...definition, edge });
const decision = (id: string, label: string, ids: string[]) => group(id, label, "decision", ids);
const frame = (space: string, mode: Mode, ...groups: GroupDefinition[]): PresentationDefinition => ({ space, mode, groups });

// These describe presentation, never availability. Only getScene's supplied choices become actions.
// Reused choice IDs are assigned in their own scene; no text matching or target execution is needed.
// Coordinates and extents follow the actual WebP pictures, including their day/night variants.
const forestRoad = exit("forest-road", "林间小路", ["walk", "keep-walking"], 44, 86, 24, 14);
const distantInn = exit("inn", "旅馆灯光", ["approach"], 64, 48, 22, 20);
const ruinsInnRoad = exit("inn-road", "回旅馆的旧路", ["approach"], 80, 86, 22, 14);
const forestRuinsRoad = exit("ruins-road", "村庄遗迹", ["ruins"], 18, 74, 18, 16);
const entranceRuinsRoad = exit("ruins-road", "村庄遗迹", ["ruins"], 12, 81, 18, 16);
const ruinsReturn = toward("left", exit("ruins-return", "回到遗迹旁", ["ruins", "leave-ring"]));
const receptionReturn = toward("left", exit("reception-return", "回到柜台前", ["back-reception"]));
const frontDesk = group("front-desk", "前台小姐", "person", ["start-check-in", "confront-basement", "meet-mirror-evidence", "ask-rescue", "breakfast-offer"], 23, 39, 11, 20);
const ledger = object("registry", "登记簿", ["look-registry", "open-registry"], 23, 53, 15, 6);
const portrait = object("hall-portrait", "柜台后的肖像", ["look-hall-portrait"], 16, 15, 13, 24);
const stairs = exit("stairs", "楼梯 · 二楼走廊", ["return-room", "go-room"], 59, 52, 14, 28);
const groundRoute = exit("ground-hall", "一楼走廊", ["ground-hall"], 84, 52, 12, 30);
const outdoors = exit("outside", "旅馆外", ["leave-inn", "go-outside"], 52, 92, 28, 11);
const drawer = object("desk-drawer", "柜台抽屉", ["search-desk"], 30, 63, 14, 7);
const cabinet = object("desk-cabinet", "柜台下的锁柜", ["inspect-cabinet", "unlock-cabinet"], 30, 75, 15, 11);
// All departures use the visible door; a separate left-edge exit would cover its hit area.
// Every room now offers at most one door action, which immediately leads to the corridor.
const roomDoor = exit("room-door", "房门 · 离开客房", ["investigate", "leave-room"], 6, 48, 10, 56);
const bed = object("bed", "床边休息", ["lie-down", "sleep", "rest-another-night", "stay-one-more-night"], 82, 60, 22, 34);
const neighborReturn = toward("left", exit("neighbor-return", "回到隔壁客房", ["back-neighbor", "leave-neighbor-water"]));
const hallwayReturn = toward("left", exit("hallway-return", "二楼走廊", ["back-hallway"]));
const neighborRoomExit = exit("hallway-return", "房门 · 二楼走廊", ["back-hallway"], 7, 55, 11, 52);
// The day/night hallway and neighbor-room pictures preserve the same composition.
const neighborDoor = exit("neighbor-door", "虚掩的房门", ["neighbor-door", "enter-neighbor"], 18, 48, 15, 62);
const water = object("water", "床边水杯", ["inspect-neighbor-water", "drink-neighbor-water"], 26, 52, 7, 10);
const wardrobe = object("wardrobe", "虚掩的衣柜", ["search-wardrobe", "inspect-ropes", "untangle-wardrobe", "take-bronze-key", "open-mirror-stage", "enter-mirror"], 84, 42, 15, 50);
const kitchenDoor = exit("kitchen-door", "厨房门", ["kitchen-threshold", "back-night-kitchen"], 19, 44, 13, 52);
const banquetDoor = exit("banquet-door", "旧双开门", ["banquet-door", "enter-banquet"], 42, 40, 15, 50);
const basementDoor = exit("basement-door", "地下室门", ["basement-door", "unlock-basement", "enter-basement"], 85, 65, 14, 22);
const kitchenPerson = group("kitchen-person", "案板旁的前台小姐", "person", ["greet-night-kitchen", "ask-night-meat"], 46, 38, 14, 28);
// Both kitchen pictures show the same side doorway and foreground wooden return doorframe on the right.
const kitchenSide = exit("kitchen-side", "宴会厅侧门", ["peek-banquet-door", "through-banquet-side"], 83, 40, 13, 34);
const kitchenExitDoor = exit("kitchen-exit-door", "厨房门 · 一楼走廊", ["leave-night-kitchen", "back-ground-hall"], 95.5, 56, 8, 52);
const banquetReturn = toward("left", exit("banquet-return", "回到长桌旁", ["back-banquet"]));
const banquetExit = exit("banquet-exit", "双开门 · 一楼走廊", ["back-banquet-door"], 4.5, 56, 8, 54);
const followWall = toward("right", exit("follow-wall", "沿墙继续寻找", ["follow-wall"]));
const passageReturn = exit("passage-return", "沿水道返回", ["back-passage"], 18, 44, 16, 24);
const fleshReturn = toward("left", exit("flesh-return", "回到水道深处", ["back-flesh"]));
const talk = (ids: string[]) => group("front-desk", "继续交谈", "person", ids, 24, 43);
const dialogue = (...groups: GroupDefinition[]) => frame("reception", "dialogue", ...groups);

const definitions: Record<SceneId, PresentationDefinition> = {
  arrival: frame("forest", "environment", distantInn, forestRoad),
  forest: frame("forest", "environment", distantInn, forestRoad, forestRuinsRoad),
  entrance: frame("entrance", "environment",
    exit("inn-door", "旅馆木门", ["enter"], 47, 51, 14, 34), exit("well-road", "门旁水井", ["well"], 93, 55, 9, 15),
    exit("forest-road", "林间小路", ["walk", "keep-walking"], 50, 90, 24, 11), entranceRuinsRoad),
  // 林间道路：旅馆近处与村庄遗迹之间的过渡场景。
  // 道路由左下弯向右上；两处方向均直接落于画面雪道之上。
  forestRoad: frame("forestRoad", "environment",
    exit("road-back", "沿路回旅馆近处", ["road-to-inn"], 18, 88, 22, 13),
    exit("road-ahead", "沿路前往村庄遗迹", ["road-to-ruins"], 75, 56, 16, 12)),
  escape: frame("forest", "ending"),
  ruins: frame("ruins", "environment",
    object("ruin-house", "半塌的小屋", ["house"], 20, 39, 24, 28),
    object("ruin-crevice", "石槛断木", ["rest", "search-ring"], 20, 72, 24, 22),
    object("ruin-rubble", "残墙与墓碑", ["search"], 56, 52.5, 20, 14),
    object("ruin-shelter", "背风石墙角", ["wait-morning"], 62, 68, 20, 15),
    object("doorplates", "散落的门牌", ["doorplates"], 81, 53, 13, 24),
    exit("forest-road", "林间小路", ["walk", "keep-walking"], 59, 38.5, 10, 10),
    ruinsInnRoad),
  tiredSearch: frame("ruins", "decision", object("ruin-shelter", "背风石墙角", ["rest"], 62, 68, 20, 15), ruinsInnRoad),
  ringFind: frame("ruins", "detail",
    object("debris", "石槛边的断木", ["uncover-ring"], 66, 76, 28, 16), ruinsReturn),
  ringUncovered: frame("ruins", "detail",
    object("ring", "石缝里的戒指", ["take-ring"], 69.5, 78.2, 10, 10), ruinsReturn),
  portrait: frame("ruins", "detail", ruinsReturn),
  doorplates: frame("ruins", "detail", ruinsReturn),
  well: frame("well", "environment",
    object("well-water", "井口", ["drop-ring"], 35, 76, 20, 11), object("well-rope", "井绳", ["pull-rope"], 34, 52, 7, 30),
    exit("well-return", "旅馆门前", ["leave-well"], 80, 44, 12, 16)),
  ropeSlips: frame("well", "detail", object("windlass", "旧轱辘", ["set-windlass"], 34, 34, 28, 16), toward("left", exit("rope-return", "放开井绳", ["leave-rope"]))),
  ropeOnWindlass: frame("well", "detail", object("well-rope", "井绳", ["wrap-rope"], 35, 55, 8, 28), toward("left", exit("rope-return", "松开井绳", ["leave-rope"]))),
  ropeWrapped: frame("well", "detail", object("windlass", "旧轱辘", ["turn-windlass"], 34, 34, 28, 16), toward("left", exit("rope-return", "松开井绳", ["leave-rope"]))),
  ropeWoundOnce: frame("well", "detail", object("windlass", "旧轱辘", ["turn-windlass"], 34, 34, 28, 16), toward("left", exit("rope-return", "松开井绳", ["leave-rope"]))),
  ropeWoundTwice: frame("well", "detail", object("bucket", "井沿下的木桶", ["lift-bucket"], 35, 72, 22, 16), toward("left", exit("rope-return", "放下木桶", ["leave-rope"]))),
  ringDropped: frame("well", "detail", object("well-water", "井口", ["look-well"], 32, 72, 20, 12), exit("well-return", "旅馆门前", ["leave-well"], 80, 41, 12, 16)),
  silverKey: frame("well", "detail", exit("well-return", "旅馆门前", ["leave-well"], 80, 41, 12, 16)),
  reception: frame("reception", "environment", frontDesk, ledger, portrait, stairs, groundRoute, drawer, cabinet,
    object("behind-desk", "柜台后", ["approach-empty-desk"], 22, 40, 14, 20), outdoors),
  emptyDesk: frame("reception", "decision",
    object("desk-seat", "柜台后的座位", ["sit-behind-desk"], 23, 42, 16, 22),
    exit("reception-return", "退回大厅", ["step-away-desk"], 52, 92, 28, 11)),
  newGuest: frame("reception", "dialogue", group("new-guest", "门口的旅人", "person", ["answer-guest"])),
  innkeeperEnding: frame("reception", "ending"),
  hallPortrait: frame("reception", "detail", receptionReturn),
  registry: frame("reception", "detail", object("registry", "登记簿上的日期", ["start-check-in", "write-checkout", "farewell-checkout"], 52, 58, 46, 28), receptionReturn),
  checkIn: frame("reception", "detail", object("registry", "登记簿与笔", ["finish-check-in"], 52, 58, 46, 28), receptionReturn),
  keyHandover: frame("reception", "dialogue",
    decision("registry", "登记簿", ["look-registry"]),
    decision("stairs", "楼梯 · 二楼走廊", ["go-room"]),
    receptionReturn),
  cabinet: frame("reception", "detail", cabinet, receptionReturn),
  photoFind: frame("reception", "detail", receptionReturn),
  deskDrawer: frame("reception", "detail", receptionReturn),
  guestRoom: frame("guest-room", "environment", bed, roomDoor),
  nightNoise: frame("guest-room", "decision", bed, roomDoor),
  morningRoom: frame("guest-room", "environment", bed, roomDoor),
  recoveryRoom: frame("guest-room", "environment", bed, roomDoor),
  lingeringNight: frame("guest-room", "decision", roomDoor),
  hallway: frame("upstairs-hall", "environment",
    neighborDoor,
    object("door-204-note", "204 门框缝隙里的旧纸", ["take-hallway-note"], 66, 52, 10, 26),
    exit("stairs", "楼梯 · 下楼", ["follow-night-sound", "go-reception"], 82, 56, 11, 16),
    exit("own-room", "你的客房", ["back-room"], 48, 49, 10, 44)),
  hallwayNoteFind: frame("upstairs-hall", "detail", hallwayReturn),
  neighborDoor: frame("upstairs-hall", "detail", neighborDoor, hallwayReturn),
  neighborRoom: frame("neighbor-room", "environment", water, wardrobe, neighborRoomExit),
  neighborWater: frame("neighbor-room", "detail", object("water", "床头半杯水", ["drink-neighbor-water"], 49.5, 45, 24, 46), neighborReturn),
  neighborWaterAfterDrink: frame("neighbor-room", "detail", neighborReturn),
  wardrobe: frame("neighbor-room", "detail", wardrobe, neighborReturn),
  wardrobeUntangled: frame("neighbor-room", "detail", wardrobe, neighborReturn),
  mirrorNeighbor: frame("mirror-neighbor", "environment",
    exit("mirror-portal-return", "古铜框银镜 · 回到现实", ["leave-mirror"], 79.5, 53, 20, 64),
    exit("mirror-room-door", "房门 · 镜中二楼长廊", ["to-mirror-hallway"], 9, 47, 14, 64)),
  mirrorHallway: frame("mirror-hallway", "environment",
    exit("mirror-sam-door", "201 房门", ["to-mirror-sam"], 16, 63, 15, 55),
    exit("mirror-edward-door", "204 房门", ["to-mirror-edward"], 38, 60, 10, 26),
    exit("mirror-lloyd-door", "202 房门", ["to-mirror-lloyd"], 68, 61, 10, 27),
    exit("mirror-lobby-stairs", "宽阔石阶 · 一楼大厅", ["to-mirror-lobby"], 89, 64, 18, 56),
    toward("left", exit("mirror-neighbor-return", "回有铜镜的隔壁房", ["return-mirror-neighbor"]))),
  mirrorSamRoom: frame("mirror-sam", "environment",
    object("sam-tally-desk", "油灯下的肉铺账条", ["take-sam-tally", "inspect-sam-tally"], 24, 78, 30, 25),
    toward("left", exit("mirror-hallway-return", "退出 201 · 镜中长廊", ["return-mirror-hallway"]))),
  mirrorSamTally: frame("mirror-sam", "detail",
    toward("left", exit("sam-room-return", "收好账条", ["back-mirror-sam"]))),
  mirrorLloydRoom: frame("mirror-lloyd", "environment",
    object("lloyd-map", "旧村手绘草图", ["inspect-lloyd-map"], 37, 62, 28, 18),
    object("lloyd-box", "核桃木方位暗匣", ["open-lloyd-box"], 58, 56, 18, 17),
    toward("left", exit("mirror-hallway-return", "退出 202 · 镜中长廊", ["return-mirror-hallway"]))),
  mirrorLloydMap: frame("mirror-lloyd", "detail",
    object("lloyd-box", "核桃木方位暗匣", ["open-lloyd-box"], 58, 56, 18, 17),
    toward("left", exit("lloyd-room-return", "放下草图", ["back-mirror-lloyd"]))),
  mirrorLloydBox: frame("mirror-lloyd", "detail",
    object("lloyd-box", "核桃木方位暗匣", ["adjust-lloyd-box", "take-door-wedge"], 58, 56, 20, 19),
    object("lloyd-map", "旧村手绘草图", ["inspect-lloyd-map"], 37, 62, 26, 18),
    toward("left", exit("lloyd-room-return", "离开写字台", ["back-mirror-lloyd"]))),
  mirrorEdwardRoom: frame("mirror-edward", "environment",
    group("mirror-edward", "高窗前的爱德华", "person", ["talk-mirror-edward", "ask-edward-why"], 61, 56, 17, 47),
    toward("left", exit("mirror-hallway-return", "退出 204 · 镜中长廊", ["return-mirror-hallway"]))),
  mirrorEdwardTalk: frame("mirror-edward", "dialogue",
    group("mirror-edward", "继续问爱德华", "person", ["ask-edward-why", "back-mirror-edward"], 61, 56, 17, 47),
    toward("left", exit("mirror-hallway-return", "回长廊寻找 202 房", ["return-mirror-hallway"]))),
  mirrorEdwardWhy: frame("mirror-edward", "dialogue",
    toward("left", exit("mirror-hallway-return", "记住藏纸的位置 · 回长廊", ["return-mirror-hallway"]))),
  mirrorLobby: frame("mirror-lobby", "environment",
    exit("mirror-hallway-stairs", "左弯宽梯 · 回到二楼长廊", ["return-mirror-hallway"], 11, 58, 20, 66),
    exit("mirror-banquet-door", "发光双开拱门 · 婚宴厅", ["to-mirror-banquet"], 41, 52, 16, 32),
    object("mirror-lobby-door", "旅馆正门", ["inspect-lobby-door"], 89, 55, 19, 68)),
  mirrorLobbyDoor: frame("mirror-lobby", "decision",
    exit("mirror-lobby-door", "用铁门楔卡住正门 · 冲进风雪", ["wedge-and-escape"], 91, 55, 18, 68),
    toward("left", exit("mirror-lobby-return", "暂不逃走 · 退回大厅", ["back-mirror-lobby"]))),
  mirrorBanquet: frame("mirror-banquet", "environment",
    group("mirror-mond", "端着麦酒的蒙德", "person", ["talk-mond"], 87, 72, 18, 46),
    exit("mirror-lobby-return", "左侧雕花双开门 · 回到大厅", ["return-mirror-lobby"], 11, 55, 18, 52)),
  mirrorMondTalk: frame("mirror-banquet", "dialogue",
    decision("mond-convince", "向蒙德摊开实证", ["convince-mond"]),
    toward("left", exit("mirror-banquet-return", "退回婚宴厅", ["back-mirror-banquet"]))),
  mirrorCouncil: frame("mirror-edward", "decision",
    decision("mond-exodus", "与蒙德、爱德华共赴正门", ["launch-exodus"]),
    toward("left", exit("mirror-banquet-return", "暂缓片刻 · 退回宴会厅", ["back-mirror-banquet-council"]))),
  mirrorExodus: frame("mirror-lobby", "decision",
    decision("mond-return-real", "回到现实 · 翻开登记簿", ["return-mirror-after-exodus"])),
  mirrorEscapeEnding: frame("mirror-escape", "ending"),
  farewellEnding: frame("entrance", "ending"),
  breakfastOffer: dialogue(decision("breakfast", "早餐邀请", ["accept-breakfast", "decline-breakfast"]), receptionReturn),
  breakfastPlate: frame("reception", "detail", object("breakfast-plate", "盘里的香肠", ["inspect-food"], 52, 70, 42, 22), decision("breakfast", "桌边的决定", ["eat-breakfast", "pretend-breakfast"])),
  breakfastInspect: frame("reception", "detail", object("breakfast-plate", "再看早餐盘", ["back-plate"], 52, 70, 42, 22), decision("breakfast", "桌边的决定", ["eat-breakfast", "pretend-breakfast"])),
  breakfastResult: frame("reception", "decision", exit("reception-return", "回到前台", ["back-reception"], 25, 48, 18, 20), groundRoute, outdoors),
  groundHall: frame("ground-hall", "environment", kitchenDoor, banquetDoor, basementDoor,
    exit("upstairs", "二楼走廊", ["back-hallway"], 64, 48, 12, 22),
    exit("reception-return", "回到前台", ["back-reception"], 42, 89, 28, 13)),
  nightKitchen: frame("kitchen", "environment", kitchenPerson, kitchenSide, kitchenExitDoor),
  nightKitchenTalk: frame("kitchen", "dialogue", kitchenPerson, toward("left", exit("kitchen-talk-return", "退出厨房", ["leave-night-kitchen"]))),
  nightKitchenMeat: frame("kitchen", "dialogue", toward("left", exit("kitchen-talk-return", "退出厨房", ["leave-night-kitchen"]))),
  kitchenThreshold: frame("kitchen", "environment", kitchenSide, kitchenExitDoor),
  banquetDoor: frame("ground-hall", "detail", banquetDoor, toward("left", exit("kitchen-door", "退回厨房", ["back-night-kitchen"])), exit("ground-return", "退回一楼走廊", ["back-ground-hall"])),
  banquetHall: frame("banquet", "environment",
    object("banquet-table", "杯印与椅脚拖痕", ["inspect-banquet-table"], 48, 57, 28, 20),
    object("banquet-listen", "空厅中的回声", ["listen-banquet"], 60, 38, 12, 14),
    exit("kitchen-side", "厨房侧门", ["through-kitchen-side"], 88, 42, 8, 32), banquetExit),
  banquetTable: frame("banquet", "detail", banquetReturn),
  banquetEcho: frame("banquet", "dialogue", banquetReturn, banquetExit),
  basementDoor: frame("ground-hall", "detail", basementDoor, exit("ground-return", "回到一楼走廊", ["back-ground-hall"])),
  basementStairs: frame("basement-entry", "environment", exit("descend", "台阶尽头", ["descend"], 34, 79, 28, 18), exit("upstairs", "地下室门前", ["back-basement-door"], 20, 14, 12, 18)),
  basementShore: frame("basement-entry", "environment", exit("passage", "积水通道", ["wade"], 60, 47, 14, 22), exit("upstairs", "沿台阶返回", ["back-basement-stairs"], 14, 46, 16, 38)),
  // The shared passage picture does not depict the drain opening: keep it a textual action.
  floodedPassage: frame("basement-passage", "environment", object("drain-hole", "圆形孔洞", ["look-hole"]), exit("follow-wall", "沿墙继续寻找", ["follow-wall"], 58, 48, 16, 22), exit("shore", "退回水边", ["back-shore"], 46, 86, 28, 13)),
  drainHole: frame("basement-passage", "detail", decision("jump", "洞口前的决定", ["jump"]), followWall, toward("left", exit("passage-return", "退回水道", ["back-passage"]))),
  fleshCorridor: frame("basement-flesh", "environment",
    object("pillar", "倒塌的石柱", ["inspect-pillar"], 76, 70, 22, 16),
    object("tap", "墙上的龙头", ["inspect-tap"], 89, 39, 9, 15),
    object("wall-voice", "墙里的声音", ["listen-wall"], 56, 40, 16, 18), passageReturn),
  brokenPillar: frame("basement-flesh", "detail", fleshReturn),
  wallTap: frame("basement-flesh", "detail", fleshReturn),
  wallVoice: frame("basement-flesh", "dialogue", decision("wall-answer", "回应墙后的声音", ["answer-wall-voice"]), fleshReturn),
  wallVoiceReply: frame("basement-flesh", "dialogue", fleshReturn),
  underwater: frame("underwater", "decision", decision("seek-air", "水中的挣扎", ["seek-air"])),
  underwaterRescue: frame("underwater", "decision", decision("wake", "恢复意识", ["wake"])),
  drownedEnding: frame("underwater", "ending"),
  confrontationOpening: dialogue(talk(["press-emily"]), receptionReturn),
  emilyAnswer: dialogue(talk(["continue-truth"]), receptionReturn),
  truthHub: dialogue(talk(["ask-wedding", "ask-edward", "ask-identity", "ask-kitchen", "ask-banquet", "ask-sam-tally", "ask-edward-night", "ask-inn", "ask-leave"]), receptionReturn),
  kitchenQuestion: dialogue(talk(["back-dialogue"])),
  banquetQuestion: dialogue(talk(["back-dialogue"])),
  emilySamQuestion: dialogue(talk(["back-dialogue"])),
  emilyEdwardNightQuestion: dialogue(talk(["back-dialogue"])),
  weddingMemory: dialogue(talk(["what-after-wedding", "back-dialogue"])),
  snowNight: dialogue(talk(["ask-why-stay", "back-dialogue"])),
  whyTheyStayed: dialogue(talk(["back-dialogue"]), receptionReturn),
  edwardAnswer: dialogue(talk(["back-dialogue"])),
  identityAnswer: dialogue(talk(["ask-if-emily", "back-dialogue"])),
  identityDoubt: dialogue(talk(["back-dialogue"])),
  innNature: dialogue(talk(["ask-leave-now", "back-dialogue"])),
  checkoutHint: dialogue(decision("registry", "登记簿", ["open-registry"]), talk(["back-dialogue"])),
  checkoutEnding: frame("entrance", "ending"),
  rescueQuestion: dialogue(receptionReturn),
};

/** Pure display adapter. It does not inspect Choice.available or run next/apply callbacks. */
export function presentationForScene(state: GameState, scene: Scene, art: SceneArt): { space: string; mode: Mode; groups: SceneActionGroup[] } {
  const definition = definitions[state.scene];
  const assigned = new Set<Choice>();
  const groups: SceneActionGroup[] = [];
  for (const configured of definition.groups) {
    const choices = scene.choices.filter(choice => configured.choiceIds.includes(choice.id) && !assigned.has(choice));
    if (!choices.length) continue;
    for (const choice of choices) assigned.add(choice);
    const { choiceIds: _ids, ...display } = configured;
    const current: SceneActionGroup = { ...display, ...(display.anchor ? { anchor: { ...display.anchor } } : {}),
      ...(display.area ? { area: { ...display.area } } : {}), choices };
    // A valid question may coexist with the empty-desk artwork. Do not put a person marker on air.
    if (current.id === "front-desk" && (art.src === "/scenes/reception.webp" || art.src === "/scenes/reception-morning.webp")) {
      delete current.anchor;
      delete current.area;
      current.label = "柜台前交谈";
    }
    groups.push(current);
  }
  // New content remains reachable before its explicit object configuration is added.
  // Each fallback retains the authored action label instead of masquerading as a spatial hotspot.
  for (const [index, choice] of scene.choices.entries()) {
    if (!assigned.has(choice)) groups.push({ id: `context-${index}-${choice.id}`, label: choice.text, kind: "decision", choices: [choice] });
  }
  return { space: definition.space, mode: definition.mode, groups };
}
