import type { GameState, SceneId } from "../game/types.ts";

type ArtId = "forest" | "ruins" | "well" | "reception" | "guestRoom" | "upstairsHall"
  | "neighborRoom" | "groundHall" | "kitchen" | "banquet" | "basement" | "basementStairs" | "basementPassage"
  | "entrance" | "receptionAttended" | "hallPortrait" | "ruinsPortrait" | "registry"
  | "adultPhoto" | "breakfast" | "kitchenMorning" | "basementFlesh"
  | "guestRoomMorning" | "groundHallMorning" | "receptionMorning" | "receptionAttendedMorning" | "banquetDoorNight" | "basementDrainHole"
  | "neighborWaterFull" | "neighborWaterDrank" | "banquetTableCloseup" | "breakfastCut"
  | "forestMorning" | "forestAgedMorning" | "ruinsNight" | "wellMorning" | "neighborNight" | "upstairsHallNight" | "underwater"
  | "entranceMorning" | "entranceAged" | "entranceAgedMorning" | "forestRoadNight" | "forestRoadMorning"
  | "ruinsCreviceNight" | "ruinsCreviceMorning"
  | "ruinsRubbleNight" | "ruinsRubbleMorning" | "ruinsRubbleLiftedNight" | "ruinsRubbleLiftedMorning"
  | "mirrorNeighborRoom" | "mirrorHallway" | "mirrorSamRoom" | "mirrorLloydRoom" | "mirrorEdwardRoom" | "mirrorEdwardTalk" | "mirrorLobby" | "mirrorLobbyOpen" | "mirrorBanquetNight" | "mirrorMondTalk" | "mirrorCouncil" | "mirrorMondDoor" | "mirrorEscapeVillage"
  | "receptionTalkNight" | "receptionTalkMorning" | "nightKitchenTalk" | "basementWallListen"
  | "ruinsDoorplates" | "basementPillarCloseup" | "basementTapCloseup"
  | "endingEscape" | "endingDrowned" | "endingCheckout" | "endingInnkeeper" | "endingFarewell";
export type SceneTone = "frost" | "stone" | "hearth" | "ember" | "deep";

export const MIRROR_REALM_SCENES: ReadonlySet<SceneId> = new Set([
  "mirrorNeighbor", "mirrorHallway",
  "mirrorSamRoom", "mirrorSamTally",
  "mirrorLloydRoom", "mirrorLloydMap", "mirrorLloydBox",
  "mirrorEdwardRoom", "mirrorEdwardTalk", "mirrorEdwardWhy",
  "mirrorLobby", "mirrorLobbyDoor", "mirrorBanquet",
  "mirrorMondTalk", "mirrorCouncil", "mirrorExodus",
]);

interface ArtDefinition { src: string; alt: string; caption: string; tone: SceneTone }
export interface SceneArt extends ArtDefinition { age: number }

const artwork: Record<ArtId, ArtDefinition> = {
  guestRoomMorning: { src: "/scenes/guest-room-morning.webp", alt: "清晨雪光透进二楼客房，旧木床与床头灯静静留在窗边，窗外云杉覆着积雪。", caption: "二楼 · 清晨的客房", tone: "hearth" },
  groundHallMorning: { src: "/scenes/ground-hall-morning.webp", alt: "清晨冷光落在一楼石廊，厨房门、雕花双开门与地下室入口仍在原处。", caption: "一楼 · 清晨的石廊", tone: "stone" },
  receptionMorning: { src: "/scenes/reception-morning.webp", alt: "清晨冷光映着无人站立的旧木柜台，柜后肖像、上行楼梯与一楼走廊隐在暖暗影里。", caption: "一楼 · 清晨的空柜台", tone: "hearth" },
  receptionAttendedMorning: { src: "/scenes/reception-attended-morning.webp", alt: "清晨的前台大厅里，前台小姐站在旧木柜台后，旁边的楼梯与石廊浸着微冷天光。", caption: "一楼 · 清晨的前台接待", tone: "hearth" },
  banquetDoorNight: { src: "/scenes/banquet-door-night.webp", alt: "近看夜间紧闭的旧双开门，暗木板上刻着褪色花枝，两只旧铜门环垂在门缝两侧。", caption: "一楼 · 夜里的雕花双开门", tone: "stone" },
  basementDrainHole: { src: "/scenes/basement-drain-hole.webp", alt: "低头看积水中的圆形石洞，湿滑石沿围着深黑洞口，暗水沿洞壁旋转下沉。", caption: "地下室 · 水下的圆形石洞", tone: "deep" },
  neighborWaterFull: { src: "/scenes/neighbor-water-full.webp", alt: "床头旧橡木几上的厚玻璃杯里静静盛着半杯清水，杯壁映出冷灰窗影与油灯微光。", caption: "隔壁 · 床头半杯水", tone: "stone" },
  neighborWaterDrank: { src: "/scenes/neighbor-water-drank.webp", alt: "床头厚玻璃杯中的清水已明显少去一截，内壁挂着几滴细小水珠。", caption: "隔壁 · 喝过一口的水杯", tone: "stone" },
  banquetTableCloseup: { src: "/scenes/banquet-table-closeup.webp", alt: "蒙灰的旧橡木长桌表面留着几枚深色圆杯印，被推开的餐椅在木地板上拖出朝向双开门的浅痕。", caption: "旧宴会厅 · 长桌杯印与椅脚拖痕", tone: "hearth" },
  breakfastCut: { src: "/scenes/breakfast-cut.webp", alt: "早餐盘中一根煎香肠已被切开，切口露出比常见猪肉更深暗紧实的肉质纹理。", caption: "旅馆餐桌 · 切开的香肠", tone: "hearth" },
  forest: { src: "/scenes/forest-inn.webp", alt: "覆雪的云杉林中，一条小路通向亮着灯的石木旅馆。", caption: "云杉林 · 通往旅馆的小路", tone: "frost" },
  ruins: { src: "/scenes/ruins.webp", alt: "云杉林间，积雪覆盖着坍塌的村屋、旧门框和墓碑。", caption: "村庄遗迹 · 林间旧路", tone: "frost" },
  well: { src: "/scenes/well-night-v2.webp", alt: "旅馆旁的石井装着木轱辘，旅馆门口就在不远处。", caption: "旅馆外 · 井边", tone: "frost" },
  reception: { src: "/scenes/reception.webp", alt: "石墙旅馆的前台大厅：柜台后有肖像，楼梯上行，一楼走廊通向深处。", caption: "一楼 · 前台、楼梯与走廊", tone: "hearth" },
  guestRoom: { src: "/scenes/guest-room.webp", alt: "二楼客房有床、床头灯、旧木桌，窗外是覆雪云杉。", caption: "二楼 · 你的客房", tone: "hearth" },
  upstairsHall: { src: "/scenes/upstairs-hall.webp", alt: "二楼长廊有数扇客房门，一扇虚掩；远处是下行的楼梯。", caption: "二楼 · 客房长廊", tone: "stone" },
  neighborRoom: { src: "/scenes/neighbor-room.webp", alt: "隔壁客房的床边有半杯水，靠墙的衣柜虚掩着，房里没有看见人。", caption: "二楼 · 隔壁客房", tone: "stone" },
  groundHall: { src: "/scenes/ground-hall.webp", alt: "一楼走廊里，厨房门、宴会厅双开门和通往地下室的窄楼梯彼此相邻。", caption: "一楼 · 厨房、宴会厅与地下室", tone: "stone" },
  kitchen: { src: "/scenes/night-kitchen-attended-v2.webp", alt: "前台小姐在夜间厨房制作香肠，案板上有半只野猪和绞肉机，侧门通往宴会厅。", caption: "一楼 · 夜间厨房及宴会厅侧门", tone: "ember" },
  banquet: { src: "/scenes/banquet-hall-observed.webp", alt: "空着的旧宴会厅，长桌留下杯印，移开的餐椅与椅脚拖痕朝向双开门，一侧小门通向厨房。", caption: "一楼 · 旧宴会厅", tone: "hearth" },
  basement: { src: "/scenes/basement.webp", alt: "石阶降入积水的地下通道，水面消失在昏暗拐角。", caption: "地下室 · 湿冷石道", tone: "deep" },
  basementStairs: { src: "/scenes/basement-stairs.webp", alt: "古旧宽阔的石砌螺旋塔井中，粗凿湿滑石阶绕中央石柱分作上下两向：左上盘升至透出暖光的一楼木门，右下盘降入积水阴暗的地下拱道。", caption: "地下室 · 双向螺旋石阶", tone: "deep" },
  basementPassage: { src: "/scenes/basement-passage.webp", alt: "穿过石拱后的狭长积水石道，前景暗水中显露一口带湿石沿与漩涡的圆形孔洞，两侧潮湿石壁缠着暗根，冷灰水雾在深处弥漫。", caption: "地下室 · 积水通道", tone: "deep" },
  entrance: { src: "/scenes/inn-entrance.webp", alt: "雪夜旅馆门前，覆雪石阶通向厚木门，拱形石门框两侧挂着暖灯。", caption: "旅馆外 · 门前", tone: "frost" },
  receptionAttended: { src: "/scenes/reception-attended.webp", alt: "前台小姐在旧木柜台后，身后挂着男子肖像，旁边是楼梯与一楼走廊。", caption: "一楼 · 前台接待", tone: "hearth" },
  hallPortrait: { src: "/scenes/hall-portrait.webp", alt: "柜台后保养完好的男子肖像，灰发与胡须清楚，画中目光朝向观看的人。", caption: "前台 · 灯下的肖像", tone: "hearth" },
  ruinsPortrait: { src: "/scenes/ruins-family-portrait.webp", alt: "半塌小屋碎石旁的小幅全家福，画中的家人与小女孩微笑着。", caption: "半塌小屋 · 全家福画像", tone: "frost" },
  registry: { src: "/scenes/registry-detail.webp", alt: "柜台上摊开的旧登记簿与笔，纸页分成住客信息、入住日期和空白退房栏。", caption: "前台 · 登记簿", tone: "hearth" },
  adultPhoto: { src: "/scenes/adult-photo.webp", alt: "打开的下层锁柜中，叠好的衣物旁放着一张女子与男人并肩的旧合影。", caption: "前台锁柜 · 衣物下面的合影", tone: "hearth" },
  breakfast: { src: "/scenes/breakfast-detail.webp", alt: "旅馆餐桌上的早餐盘，几段煎香肠与面包摆在朴素的餐具旁。", caption: "旅馆餐桌 · 盘里的早餐", tone: "hearth" },
  kitchenMorning: { src: "/scenes/kitchen-morning-v2.webp", alt: "清晨厨房的案板已经擦净，旧绞肉机仍在，旁边侧门通向旧宴会厅。", caption: "一楼 · 清晨厨房门口", tone: "ember" },
  basementFlesh: { src: "/scenes/basement-flesh.webp", alt: "地下室深处的石壁混着木纹，食物形状的粉色肉瘤、墙上龙头与倒塌石柱映在浅水里。", caption: "地下室深处 · 异样的石壁", tone: "deep" },
  forestMorning: { src: "/scenes/forest-inn-morning.webp", alt: "清晨的覆雪云杉林中，小路通向石木旅馆，窗内仍透着暖光。", caption: "云杉林 · 清晨的旧路", tone: "frost" },
  forestAgedMorning: { src: "/scenes/forest-inn-aged-morning.webp", alt: "清晨的同一片云杉林里，旅馆屋檐破损，招牌褪色，一扇窗被旧木板钉住。", caption: "云杉林 · 清晨衰老的旅馆", tone: "frost" },
  ruinsNight: { src: "/scenes/ruins-night.webp", alt: "雪夜云杉林间，坍塌的村屋、旧门框和墓碑隐在暗处。", caption: "村庄遗迹 · 雪夜的石头", tone: "frost" },
  wellMorning: { src: "/scenes/well-morning.webp", alt: "清晨旅馆旁的石井装着木轱辘与井绳，潮湿石沿长着苔藓，门口就在不远处。", caption: "旅馆外 · 清晨井边", tone: "frost" },
  neighborNight: { src: "/scenes/neighbor-room-night.webp", alt: "没有亮灯的隔壁客房，床头有半杯水，靠墙衣柜虚掩，房里没有看见人。", caption: "二楼 · 夜里的隔壁客房", tone: "stone" },
  upstairsHallNight: { src: "/scenes/upstairs-hall-night.webp", alt: "夜间二楼长廊有数扇客房门，近处一扇虚掩，门内没有灯光；远处是下行楼梯。", caption: "二楼 · 夜间客房长廊", tone: "stone" },
  underwater: { src: "/scenes/basement-underwater.webp", alt: "地下室暗水包围视线，模糊水纹与气泡之间看不清出口，也看不清任何人的身份。", caption: "地下室 · 水下的黑暗", tone: "deep" },
  // 2026-11-09 正式图接入：用户用 GPT 生成、1536×1024、WebP q85；生成依据见 docs/场景图生成记录.md。
  entranceMorning: { src: "/scenes/inn-entrance-morning.webp", alt: "清晨的旅馆门前，阴天的石阶通向厚木门，石拱两侧的灯熄着。", caption: "旅馆外 · 清晨门前", tone: "frost" },
  entranceAged: { src: "/scenes/inn-entrance-aged.webp", alt: "雪夜旅馆门前，木墙剥漆、屋檐开裂，门内仍透出暖光。", caption: "旅馆外 · 衰老的门前", tone: "frost" },
  entranceAgedMorning: { src: "/scenes/inn-entrance-aged-morning.webp", alt: "清晨的旅馆门前，剥漆的木墙与开裂的屋檐覆着新雪。", caption: "旅馆外 · 清晨衰老的门前", tone: "frost" },
  forestRoadNight: { src: "/scenes/forest-road-night.webp", alt: "雪夜的林间道路，车辙与脚印伸向林间，远处只剩低矮的暗石与树影。", caption: "旅馆外 · 林间道路", tone: "frost" },
  forestRoadMorning: { src: "/scenes/forest-road-morning.webp", alt: "清晨的林间道路，旧车辙与脚印通向林深处，两侧是积雪的云杉。", caption: "旅馆外 · 清晨林间道路", tone: "frost" },
  ruinsCreviceNight: { src: "/scenes/ruins-crevice-night.webp", alt: "雪夜里坍塌村屋的石墙根与开裂石槛，雪地一直延伸向远处的云杉林。", caption: "村庄遗迹 · 石墙根与旧石槛", tone: "frost" },
  ruinsCreviceMorning: { src: "/scenes/ruins-crevice-morning.webp", alt: "清晨阴云下坍塌村屋的石墙根与开裂石槛，覆雪石缝已空无一物。", caption: "村庄遗迹 · 清晨的旧石槛", tone: "frost" },
  ruinsRubbleNight: { src: "/scenes/ruins-rubble-night.webp", alt: "雪夜的村屋墙根下，厚重的旧橡木门楣与带铁环的破门板压在石槛上，石缝深处透出微光，旁边散落着断木椽与乱石。", caption: "村庄遗迹 · 石槛边的断木", tone: "frost" },
  ruinsRubbleMorning: { src: "/scenes/ruins-rubble-morning.webp", alt: "清晨的村屋墙根下，覆雪的旧橡木门楣与破门板压住石槛裂缝，旁边散落着断木椽与几块乱石。", caption: "村庄遗迹 · 清晨石槛边的断木", tone: "frost" },
  ruinsRubbleLiftedNight: { src: "/scenes/ruins-rubble-lifted-night.webp", alt: "雪夜里，断木椽与尖头楔石将沉重的橡木门楣稳稳撬起，石槛裂缝中露出一枚泛着微光的旧金戒指。", caption: "村庄遗迹 · 撬开的石槛裂缝", tone: "frost" },
  ruinsRubbleLiftedMorning: { src: "/scenes/ruins-rubble-lifted-morning.webp", alt: "清晨天光下，断木椽与尖头楔石撑住抬起的橡木门楣，石槛裂缝中露出一枚旧金戒指。", caption: "村庄遗迹 · 清晨撬开的石缝", tone: "frost" },
  mirrorNeighborRoom: { src: "/scenes/mirror-neighbor-room.webp", alt: "镜中挑高宽阔的拱顶石木客房，床与旧衣柜隔得远了许多；左侧雕花木门微敞透出长廊暖光，右侧衣柜旁立着一面泛着微冷霜雾的古铜框穿衣银镜。", caption: "镜中 · 宏阔温热的隔壁客房", tone: "hearth" },
  mirrorHallway: { src: "/scenes/mirror-hallway.webp", alt: "镜中宽阔挑高的石拱长廊，二层回廊与无数虚掩的橡木房门向烛火薄雾深处延展，近处 201、202、204 门牌清晰，右侧宽阶通往楼下。", caption: "镜中 · 宏阔无尽的二楼长廊", tone: "hearth" },
  mirrorSamRoom: { src: "/scenes/mirror-sam-room.webp", alt: "镜中 201 宽大石室，左前油灯照着沾油肉铺账条、麻绳熏肉包与皮质刀卷，窗外风雪呼啸。", caption: "镜中 · 201 山姆的房间", tone: "hearth" },
  mirrorLloydRoom: { src: "/scenes/mirror-lloyd-room.webp", alt: "镜中 202 客房，椅背搭着袖口沾深褐酒渍的旧外套，烛光写字台摊着旧村草图，旁放四枚黄铜滑扣的核桃木暗匣。", caption: "镜中 · 202 劳埃德的房间", tone: "hearth" },
  mirrorEdwardRoom: { src: "/scenes/mirror-edward-room.webp", alt: "镜中 204 挑高新婚石室，爱德华背对门站在哥特雪窗前，玻璃映出模糊轮廓，桌上放着冬青婚束与半封信。", caption: "镜中 · 204 爱德华与艾米丽的新房", tone: "hearth" },
  mirrorEdwardTalk: { src: "/scenes/mirror-edward-talk.webp", alt: "哥特雪窗与暖烛光近景里，爱德华侧过身直视着你，眉宇急切疲惫，桌边摊着半封信与冬青婚束。", caption: "镜中 · 与爱德华低声交谈", tone: "hearth" },
  mirrorLobby: { src: "/scenes/mirror-lobby.webp", alt: "比现实宽大数倍的镜中一楼大厅，提琴手与成群旧村宾客举杯起舞；左侧弯曲宽梯上二楼，后中发光双开拱门通向宴会厅，右侧带铁铰链的厚重双开正门紧闭在暖火光下。", caption: "镜中 · 灯火喧腾的一楼大厅", tone: "hearth" },
  mirrorLobbyOpen: { src: "/scenes/mirror-lobby-open.webp", alt: "爱德华撞开宏阔大厅右侧厚重的铁铰链正门，蓝白风雪沿门槛灌入暖灯下的人群，门外露出旧村雪路。", caption: "镜中 · 风雪灌入的大厅正门", tone: "hearth" },
  mirrorBanquetNight: { src: "/scenes/mirror-banquet-night.webp", alt: "镜中挑高宏阔的婚宴内厅，二十余位旧村宾客沿丰盛长桌举杯、成对欢舞，蒙德端着麦酒穿行，艾米莉在灯火中微笑；左侧雕花双开门通向暖光大厅，前景偏左的餐椅微微推斜，留下椅脚擦痕。", caption: "镜中 · 宾客欢舞的婚宴厅", tone: "ember" },
  mirrorMondTalk: { src: "/scenes/mirror-mond-talk.webp", alt: "婚宴厅暖烛近景中，满面风霜、眉眼和善的老乡邻蒙德端着锡杯望向你，身后是隐在暖光薄雾里的喧闹宾客。", caption: "镜中 · 与蒙德低声交谈", tone: "ember" },
  mirrorCouncil: { src: "/scenes/mirror-council.webp", alt: "204 挑高哥特雪窗新房内，爱德华与神色凝重的蒙德俯身围在烛光橡木桌旁商议，桌上摆着锻铁门楔、沾油账条与旧村草图。", caption: "镜中 · 204 三人合议", tone: "hearth" },
  mirrorMondDoor: { src: "/scenes/mirror-mond-door.webp", alt: "空荡的宏阔镜中大厅里满是冷掉的锡杯，右侧厚重橡木正门边，蒙德独自扶门缓缓合上最后一缕风雪微光，眼角含泪却微带笑意。", caption: "镜中 · 含泪合上的门", tone: "hearth" },
  mirrorEscapeVillage: { src: "/scenes/mirror-escape-village.webp", alt: "1682 年尚未坍塌的雪夜旧村庄，完好的石屋窗透出暖灯、烟囱冒着炊烟，新鲜脚印沿雪路伸向远方。", caption: "1682 年 · 雪夜中的真实旧村", tone: "frost" },
  receptionTalkNight: { src: "/scenes/reception-talk-night.webp", alt: "烛火映照的旧橡木柜台近景，前台小姐双手轻放在摊开的登记簿旁，平静望向你。", caption: "旅馆前台 · 烛下交谈", tone: "hearth" },
  receptionTalkMorning: { src: "/scenes/reception-talk-morning.webp", alt: "清晨冷光透进柜台，前台小姐隔着摊开的旧登记簿望向你，神情平静而微带怅惘。", caption: "旅馆前台 · 晨光交谈", tone: "hearth" },
  nightKitchenTalk: { src: "/scenes/night-kitchen-talk.webp", alt: "壁炉火光近景中，前台小姐停下绞肉机旁的手，隔着案板上的香肠与野猪回望向你。", caption: "夜间厨房 · 案板前交谈", tone: "ember" },
  basementWallListen: { src: "/scenes/basement-wall-listen.webp", alt: "近景正对地下室尽头彻底封死的暗红血肉闭合处，湿亮筋络裹住两侧旧石与腐木向中央肉缝收拢，暗缝间渗出微冷薄雾，脚下浅水映着微弱暖光。", caption: "地下室深处 · 血肉闭合处细听", tone: "deep" },
  ruinsDoorplates: { src: "/scenes/ruins-doorplates.webp", alt: "坍塌石墙与破门框旁的积雪里散落着几块风化剥漆的旧木门牌，锈铁钉与模糊刻痕隐约可辨。", caption: "村庄遗迹 · 散落的旧门牌", tone: "frost" },
  basementPillarCloseup: { src: "/scenes/basement-pillar-closeup.webp", alt: "暖灯照亮横卧在地下室浅水里的倒塌雕花石柱，古典竖向凹槽与花叶柱头与旧村石屋如出一辙。", caption: "地下室深处 · 倒塌的雕花石柱", tone: "deep" },
  basementTapCloseup: { src: "/scenes/basement-tap-closeup.webp", alt: "一只氧化旧铜龙头突兀嵌在湿石与肉质木纹交错的墙面上，龙头口垂着一颗泛微光的暗水珠。", caption: "地下室深处 · 墙上的旧铜龙头", tone: "deep" },
  endingEscape: { src: "/scenes/ending-escape.webp", alt: "开阔的雪林长路通向微亮破晓，脚印一路向前，远处的古老旅馆已渐渐消散在云杉雪雾里。", caption: "结局 · 一直向前", tone: "frost" },
  endingDrowned: { src: "/scenes/ending-drowned.webp", alt: "深冷的地下暗水仰望上方，几缕苍白微光与细碎银泡缓缓升向远处水面，古老石拱沉入寂静黑影。", caption: "结局 · 水下的寂静", tone: "deep" },
  endingCheckout: { src: "/scenes/ending-checkout.webp", alt: "推开的旅馆厚木门洒出温暖灯光，门前一行清晰的脚印笔直延伸向覆雪云杉林外的开阔雪路。", caption: "结局 · 退房", tone: "frost" },
  endingInnkeeper: { src: "/scenes/ending-innkeeper.webp", alt: "从雕花暗木柜台内侧望向旅馆大门，面前摊着登记簿与暖烛，厚重木门推开一线，风雪中一位陌生旅人正步入暖光。", caption: "结局 · 前台", tone: "hearth" },
  endingFarewell: { src: "/scenes/ending-farewell.webp", alt: "雪停后的清晨破晓天光洒进敞开的旅馆厚木门，空荡柜台上摊着刚落笔的登记簿，油灯熄灭升起细烟，门外雪路明亮笔直伸向云杉林。", caption: "结局 · 两行退房", tone: "frost" },
};

// 环境调查共用画面；肖像、合影、面对面交谈、遗迹/地下室特写与全部结局均使用专属画面。
export const sceneArtwork: Record<SceneId, ArtId> = {
  arrival: "forest", forest: "forest", forestRoad: "forestRoadNight", entrance: "entrance", escape: "endingEscape",
  ruins: "ruins", tiredSearch: "ruins", ringFind: "ruinsRubbleNight", ringUncovered: "ruinsRubbleLiftedNight", portrait: "ruinsPortrait", doorplates: "ruinsDoorplates",
  well: "well", ropeSlips: "well", ropeOnWindlass: "well", ropeWrapped: "well", ropeWoundOnce: "well", ropeWoundTwice: "well", ringDropped: "well", silverKey: "well",
  reception: "reception", emptyDesk: "reception", newGuest: "endingInnkeeper", innkeeperEnding: "endingInnkeeper", hallPortrait: "hallPortrait", registry: "registry", checkIn: "registry", keyHandover: "receptionTalkNight", cabinet: "reception", photoFind: "adultPhoto", deskDrawer: "reception",
  confrontationOpening: "receptionTalkNight", emilyAnswer: "receptionTalkNight", truthHub: "receptionTalkNight", kitchenQuestion: "receptionTalkNight", banquetQuestion: "receptionTalkNight", emilySamQuestion: "receptionTalkNight", emilyEdwardNightQuestion: "receptionTalkNight", weddingMemory: "receptionTalkNight", snowNight: "receptionTalkNight", whyTheyStayed: "receptionTalkNight", edwardAnswer: "receptionTalkNight", identityAnswer: "receptionTalkNight", identityDoubt: "receptionTalkNight", innNature: "receptionTalkNight", checkoutHint: "receptionTalkNight", checkoutEnding: "endingCheckout", rescueQuestion: "receptionTalkNight", breakfastOffer: "receptionTalkNight", breakfastPlate: "breakfast", breakfastInspect: "breakfastCut", breakfastResult: "reception",
  guestRoom: "guestRoom", nightNoise: "guestRoom", morningRoom: "guestRoom", recoveryRoom: "guestRoom", lingeringNight: "guestRoom",
  hallway: "upstairsHall", hallwayNoteFind: "upstairsHall", neighborDoor: "upstairsHall",
  neighborRoom: "neighborRoom", neighborWater: "neighborWaterFull", neighborWaterAfterDrink: "neighborWaterDrank", wardrobe: "neighborRoom", wardrobeUntangled: "neighborRoom",
  mirrorNeighbor: "mirrorNeighborRoom", mirrorHallway: "mirrorHallway",
  mirrorSamRoom: "mirrorSamRoom", mirrorSamTally: "mirrorSamRoom",
  mirrorLloydRoom: "mirrorLloydRoom", mirrorLloydMap: "mirrorLloydRoom", mirrorLloydBox: "mirrorLloydRoom",
  mirrorEdwardRoom: "mirrorEdwardRoom", mirrorEdwardTalk: "mirrorEdwardTalk", mirrorEdwardWhy: "mirrorEdwardTalk",
  mirrorLobby: "mirrorLobby", mirrorLobbyDoor: "mirrorLobby", mirrorBanquet: "mirrorBanquetNight", mirrorMondTalk: "mirrorMondTalk", mirrorCouncil: "mirrorCouncil", mirrorExodus: "mirrorMondDoor", mirrorEscapeEnding: "mirrorEscapeVillage", farewellEnding: "endingFarewell",
  groundHall: "groundHall", banquetDoor: "groundHall", basementDoor: "groundHall",
  nightKitchen: "kitchen", nightKitchenTalk: "nightKitchenTalk", nightKitchenMeat: "nightKitchenTalk", kitchenThreshold: "kitchenMorning",
  banquetHall: "banquet", banquetTable: "banquetTableCloseup", banquetEcho: "banquet",
  basementStairs: "basementStairs", basementShore: "basement", floodedPassage: "basementPassage", drainHole: "basementDrainHole", fleshCorridor: "basementFlesh", brokenPillar: "basementPillarCloseup", wallTap: "basementTapCloseup", wallVoice: "basementWallListen", wallVoiceReply: "basementWallListen", underwater: "underwater", underwaterRescue: "underwater", drownedEnding: "endingDrowned",
};

export function artForScene(state: GameState | null): SceneArt {
  const id = state ? sceneArtwork[state.scene] : "forest";
  if (state?.scene === "mirrorLobbyDoor" && state.flags.edwardReasonHeard) {
    return { ...artwork.mirrorLobbyOpen, age: 0 };
  }
  if (state?.scene === "mirrorNeighbor") {
    return { ...artwork.mirrorNeighborRoom, age: 0 };
  }
  if (state?.scene === "reception") {
    // 对应剧情当前在场顺序；不改变选择、线索或存档状态。
    const attended = !state.flags.mondExodusDone && (!state.flags.checkedIn || !state.flags.firstNightSlept
      || (!(state.flags.choseToStay && state.fusion >= 5)
        && (state.flags.basementTruthSeen || state.flags.rescuedFromBasement || state.breakfast === "unresolved")));
    const receptionArt = state.time === "morning"
      ? artwork[attended ? "receptionAttendedMorning" : "receptionMorning"]
      : artwork[attended ? "receptionAttended" : "reception"];
    return { ...receptionArt, age: 0 };
  }
  if (state?.scene === "banquetDoor" && !state.flags.firstNightSlept && state.time === "night") {
    return { ...artwork.banquetDoorNight, age: 0 };
  }
  if (state?.scene === "neighborWater" && state.flags.neighborWaterDrank) {
    return { ...artwork.neighborWaterDrank, age: 0 };
  }
  if (state?.time === "morning") {
    if (id === "reception") return { ...artwork.receptionMorning, age: 0 };
    if (id === "receptionAttended") return { ...artwork.receptionAttendedMorning, age: 0 };
    if (id === "receptionTalkNight") return { ...artwork.receptionTalkMorning, age: 0 };
    if (id === "guestRoom") return { ...artwork.guestRoomMorning, age: 0 };
    if (id === "groundHall") return { ...artwork.groundHallMorning, age: 0 };
  }
  if (state?.scene === "ringFind") {
    if (state.flags.ringFound) {
      return { ...artwork[state.time === "morning" ? "ruinsCreviceMorning" : "ruinsCreviceNight"], age: 0 };
    }
    return { ...artwork[state.time === "morning" ? "ruinsRubbleMorning" : "ruinsRubbleNight"], age: 0 };
  }
  if (state?.scene === "ringUncovered") {
    return { ...artwork[state.time === "morning" ? "ruinsRubbleLiftedMorning" : "ruinsRubbleLiftedNight"], age: 0 };
  }
  if (state && id === "ruins" && state.time === "night") return { ...artwork.ruinsNight, age: 0 };
  if (state && id === "well" && state.time === "morning") return { ...artwork.wellMorning, age: 0 };
  if (state?.scene === "forestRoad" && state.time === "morning") return { ...artwork.forestRoadMorning, age: 0 };
  if (state && id === "upstairsHall" && !state.flags.firstNightSlept) return { ...artwork.upstairsHallNight, age: 0 };
  if (state && id === "neighborRoom" && !state.flags.firstNightSlept) return { ...artwork.neighborNight, age: 0 };
  const base = artwork[id];
  // 门前近处始终用同机位的近景：只按昼夜 × 衰老换图，不再回退成森林远景。
  // 三张新图与 inn-entrance.webp 同机位，沿用 47,51 / 93,55 / 50,91 的热点坐标。
  if (state && id === "entrance") {
    const age = state.flags.enteredInn ? 0 : state.forestSteps >= 8 ? 3 : state.forestSteps >= 5 ? 2 : state.forestSteps >= 2 ? 1 : 0;
    const morning = state.time === "morning";
    const chosen = age >= 2
      ? (morning ? artwork.entranceAgedMorning : artwork.entranceAged)
      : (morning ? artwork.entranceMorning : artwork.entrance);
    const caption = age >= 2
      ? (morning ? "旅馆外 · 清晨衰老的门前" : "旅馆外 · 衰老的门前")
      : (morning ? "旅馆外 · 清晨门前" : artwork.entrance.caption);
    return { ...chosen, caption, age };
  }
  if (id !== "forest" || !state) return { ...base, age: 0 };
  const age = state.flags.enteredInn ? 0 : state.forestSteps >= 8 ? 3 : state.forestSteps >= 5 ? 2 : state.forestSteps >= 2 ? 1 : 0;
  const outdoor = state.time === "morning" ? artwork[age >= 2 ? "forestAgedMorning" : "forestMorning"]
    : age >= 2 ? { ...artwork.forest, src: "/scenes/forest-inn-aged.webp", alt: "同一片云杉林里，旅馆的木墙变旧，屋顶破损，有窗户被木板钉住。" } : base;
  const caption = age >= 2 ? age === 3 ? "云杉林 · 旅馆仿佛老去了许多年" : "云杉林 · 招牌与屋檐褪了色"
    : age === 1 ? "旅馆外 · 门框开始剥漆" : outdoor.caption;
  return { ...outdoor, caption, age };
}

