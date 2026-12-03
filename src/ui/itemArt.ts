import type { ItemId } from "../game/types.ts";

/** 物品在检视页使用的实物图与呈现方式；只描述显示，不改变物品规则。 */
export type ItemViewerMode = "zoom" | "open" | "flip";

export interface ItemArtDefinition {
  mode: ItemViewerMode;
  /** 正面 / 合上状态的主图。 */
  front: string;
  /** 翻开后的内页或照片背面。 */
  back?: string;
  /** 摆放在木案上的纯透明实物抠图与坐标。 */
  deskFront: string;
  deskBack?: string;
  deskPos: { x: number; y: number; w: number; rot: number };
  alt: string;
  backAlt?: string;
  /** 翻开 / 翻面后才显示的文字（DOM 渲染，避免图内中文乱码）。 */
  backText?: string[];
}

export const itemArt: Record<ItemId, ItemArtDefinition> = {
  ring: {
    mode: "zoom",
    front: "/items/ring.webp",
    deskFront: "/ui/desk-ring.webp",
    deskPos: { x: 25, y: 34, w: 3.8, rot: -10 },
    alt: "一枚旧金戒指立在深色石面上，内侧有一道很细的刻痕。",
  },
  portrait: {
    mode: "flip",
    front: "/items/portrait-front.webp",
    back: "/items/paper-back.webp",
    deskFront: "/ui/desk-portrait.webp",
    deskBack: "/ui/desk-paper-back.webp",
    deskPos: { x: 43, y: 27, w: 14.2, rot: 3.5 },
    alt: "半塌小屋里找到的全家福画像，画中一家人微笑着。",
    backAlt: "画像背面的旧纸与模糊墨迹。",
    backText: ["艾米莉的全家福，1682"],
  },
  silverKey: {
    mode: "zoom",
    front: "/items/key-silver.webp",
    deskFront: "/ui/desk-key-silver.webp",
    deskPos: { x: 15, y: 43, w: 4.2, rot: -68 },
    alt: "一把银白色的旧钥匙，表面温润，看不出明显锈迹。",
  },
  roomKey: {
    mode: "zoom",
    front: "/items/key-room.webp",
    deskFront: "/ui/desk-key-room.webp",
    deskPos: { x: 31.5, y: 42, w: 5.8, rot: 26 },
    alt: "一把普通铜钥匙，系着一块空白的木牌。",
  },
  oldLedger: {
    mode: "open",
    front: "/items/ledger-closed.webp",
    back: "/items/ledger-open.webp",
    deskFront: "/ui/desk-ledger-closed.webp",
    deskBack: "/ui/desk-ledger-open.webp",
    deskPos: { x: 24.5, y: 70, w: 20.0, rot: -5 },
    alt: "前台抽屉里的旧账本，深色皮革封面已经磨旧。",
    backAlt: "摊开的旧账本内页，上面有淡淡的墨迹。",
    backText: ["那一页记着：为了迎接婚庆，厨房要赶制蛋糕、猪肉香肠，还要准备几大桶啤酒。"],
  },
  bronzeKey: {
    mode: "zoom",
    front: "/items/key-bronze.webp",
    deskFront: "/ui/desk-key-bronze.webp",
    deskPos: { x: 42.5, y: 82, w: 4.9, rot: 78 },
    alt: "一把短齿的古铜色钥匙，握在手里有些沉。",
  },
  adultPhoto: {
    mode: "flip",
    front: "/items/photo-front.webp",
    back: "/items/paper-back.webp",
    deskFront: "/ui/desk-photo.webp",
    deskBack: "/ui/desk-paper-back.webp",
    deskPos: { x: 44.5, y: 58, w: 13.4, rot: -6.5 },
    alt: "一张旧合影，一位女子与一位男人并肩站着。",
    backAlt: "照片背面的旧纸与模糊墨迹。",
    backText: ["他终于向我表白了，还送我一枚亲手做的戒指。"],
  },
  doorWedge: {
    mode: "zoom",
    front: "/ui/desk-door-wedge.webp",
    deskFront: "/ui/desk-door-wedge.webp",
    deskPos: { x: 65, y: 78, w: 14, rot: -11 },
    alt: "一枚沉重的锻铁门楔，斜面锻有防滑横槽，尾部带着一只旧铁环。",
  },
  samTally: {
    mode: "zoom",
    front: "/ui/desk-sam-tally.webp",
    deskFront: "/ui/desk-sam-tally.webp",
    deskPos: { x: 81, y: 74, w: 10.6, rot: 4.5 },
    alt: "一张沾着油渍与暗红墨迹的山姆肉铺账条，末尾写着“未见猎人”。",
  },
  edwardNote: {
    mode: "zoom",
    front: "/ui/desk-edward-note.webp",
    deskFront: "/ui/desk-edward-note.webp",
    deskPos: { x: 56, y: 60, w: 9, rot: -4 },
    alt: "一张历经百年泛黄的折页便条，角落沾着碎火漆，字迹急促。",
  },
};
