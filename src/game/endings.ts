import type { GameRecords } from "./records.ts";
import type { SceneId } from "./types.ts";

export interface EndingEntry {
  readonly id: string;
  readonly scene: SceneId;
  readonly title: string;
  readonly seal: string;
  readonly artSrc: string;
  readonly hint: string;
  readonly epilogue: string;
}

export const ENDINGS_CATALOG: readonly EndingEntry[] = [
  {
    id: "escape",
    scene: "escape",
    title: "结局 · 一直向前",
    seal: "林",
    artSrc: "/scenes/ending-escape.webp",
    hint: "若始终不推开那扇暖门，顶着风雪一再前行，森林尽头仍有出路。",
    epilogue: "你没有回头，旅馆在雪雾里渐渐老去，最终消散在云杉深处。",
  },
  {
    id: "drowned",
    scene: "drownedEnding",
    title: "结局 · 水下的寂静",
    seal: "渊",
    artSrc: "/scenes/ending-drowned.webp",
    hint: "地下积水藏着无声的洞口；若无人认得你的旧物，或一再跃入，暗水便不再放手。",
    epilogue: "暗水吞没了石阶与灯火，再没有谁伸手拉住你的衣袖。",
  },
  {
    id: "checkout",
    scene: "checkoutEnding",
    title: "结局 · 退房",
    seal: "契",
    artSrc: "/scenes/ending-checkout.webp",
    hint: "听完那场婚礼与旅馆的过往，再翻开柜台上的登记簿，补上名字旁空着的那一格。",
    epilogue: "墨迹落定，木梁深处像松开了手。你推门走入不再绕回的雪路。",
  },
  {
    id: "innkeeper",
    scene: "innkeeperEnding",
    title: "结局 · 前台",
    seal: "灯",
    artSrc: "/scenes/ending-innkeeper.webp",
    hint: "若一次次收下旅馆的款待与庇护，直到觉得这里像家，不妨再多留一夜。",
    epilogue: "门外风雪又至，新的旅人推门而入；你站在柜台后，轻声问他是否住店。",
  },
  {
    id: "mirrorEscape",
    scene: "mirrorEscapeEnding",
    title: "结局 · 镜中出走",
    seal: "镜",
    artSrc: "/scenes/mirror-escape-village.webp",
    hint: "取走古铜钥匙后，隔壁衣柜的老银镜仍能拨向另一重刻度；暗槽木刻与旧村地图藏着出路。",
    epilogue: "你带着铁门楔冲进 1682 年尚未坍塌的雪村，而他最终回头，把门轻轻合上。",
  },
  {
    id: "farewell",
    scene: "farewellEnding",
    title: "结局 · 两行退房",
    seal: "归",
    artSrc: "/scenes/ending-farewell.webp",
    hint: "在镜中婚宴向那位没有门牌却满怀热忱的游历乡邻摊开实证，陪他上楼寻爱德华同走正门，归来后再翻开登记簿。",
    epilogue: "登记簿上只剩蒙德与你两行名字。笔尖相继落定，雪终于停了，旅馆彻底空了下来。",
  },
];

/** Pure: collects unlocked ending titles across current journey, past archives, and manual slots. */
export function unlockedEndingsFromRecords(records: GameRecords): ReadonlySet<string> {
  const unlocked = new Set<string>();
  const addTitle = (ending?: string): void => {
    if (ending && ENDINGS_CATALOG.some(entry => entry.title === ending)) unlocked.add(ending);
  };
  const addScene = (scene?: SceneId): void => {
    const match = ENDINGS_CATALOG.find(entry => entry.scene === scene);
    if (match) unlocked.add(match.title);
  };
  addScene(records.current?.state.scene);
  for (const entry of records.current?.entries ?? []) addTitle(entry.ending);
  for (const archive of records.archives) {
    for (const entry of archive.entries) addTitle(entry.ending);
  }
  for (const slot of records.saves ?? []) {
    addScene(slot.snapshot.state.scene);
    for (const entry of slot.snapshot.entries) addTitle(entry.ending);
  }
  return unlocked;
}
