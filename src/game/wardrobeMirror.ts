import { cordsUntangled, normalizeCordOrder } from "./cordPuzzle.ts";

export const DIAL_COUNT = 4;
export const SYMBOL_COUNT = 6;
export type WardrobeSymbolId = "crow" | "deer" | "glass" | "ring" | "door" | "chair";
export type WardrobeDials = readonly [number, number, number, number];

export const WARDROBE_SYMBOLS = Object.freeze([
  { id: "crow", label: "渡鸦" },
  { id: "deer", label: "鹿首" },
  { id: "glass", label: "半满水杯" },
  { id: "ring", label: "金戒指" },
  { id: "door", label: "雪松门框" },
  { id: "chair", label: "空餐椅" },
] as const);

export const TARGET_WARDROBE_DIALS: WardrobeDials = Object.freeze([0, 1, 2, 3] as const);
export type MirrorFrequencyId = "recess" | "wedding-night";
export const MIRROR_WORLD_DIALS: WardrobeDials = Object.freeze([5, 3, 1, 4] as const);
export const MIRROR_FREQUENCIES = Object.freeze([
  { id: "recess", label: "暗槽 · 古铜钥匙", dials: TARGET_WARDROBE_DIALS },
  { id: "wedding-night", label: "婚宴雪夜", dials: MIRROR_WORLD_DIALS },
] as const);
export const INITIAL_WARDROBE_DIALS: WardrobeDials = Object.freeze([3, 5, 5, 2] as const);
export const DIAL_COUPLINGS: readonly (readonly number[])[] = Object.freeze([[0, 1], [0, 1, 2], [1, 2, 3], [2, 3]]);

export function isWardrobeDials(value: unknown): value is WardrobeDials {
  return Array.isArray(value) && value.length === DIAL_COUNT
    && value.every(symbol => Number.isInteger(symbol) && symbol >= 0 && symbol < SYMBOL_COUNT);
}

export function isWardrobeMirrorSolved(dials: readonly number[]): boolean {
  return dials.length === DIAL_COUNT && dials.every((symbol, index) => symbol === TARGET_WARDROBE_DIALS[index]);
}

export function matchWardrobeFrequency(dials: readonly number[]): MirrorFrequencyId | null {
  return MIRROR_FREQUENCIES.find(frequency => dials.length === DIAL_COUNT
    && dials.every((symbol, index) => symbol === frequency.dials[index]))?.id ?? null;
}

export function isMirrorWorldTuned(dials: readonly number[]): boolean {
  return matchWardrobeFrequency(dials) === "wedding-night";
}

export function normalizeWardrobeDials(state: {
  wardrobeDials?: readonly number[];
  cordOrder?: readonly number[];
  inventory?: readonly string[];
}): WardrobeDials {
  if (isWardrobeDials(state.wardrobeDials)) return [...state.wardrobeDials];
  if (state.inventory?.includes("bronzeKey") || cordsUntangled(normalizeCordOrder(state.cordOrder))) {
    return TARGET_WARDROBE_DIALS;
  }
  return INITIAL_WARDROBE_DIALS;
}

export function turnWardrobeDial(dials: WardrobeDials, dialIndex: number, delta: 1 | -1): WardrobeDials {
  const next: [number, number, number, number] = [...dials];
  for (const index of DIAL_COUPLINGS[dialIndex]!) {
    next[index] = (next[index]! + delta + SYMBOL_COUNT) % SYMBOL_COUNT;
  }
  return next;
}
