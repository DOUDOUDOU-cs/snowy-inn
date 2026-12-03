export const LLOYD_DIRECTIONS = ["北", "东", "南", "西"] as const;
export const LLOYD_SLOTS = Object.freeze([
  { id: "road", label: "村口石路", hint: "歪斜路牌" },
  { id: "butcher", label: "山姆肉铺", hint: "半扇野猪" },
  { id: "house", label: "爱德华与艾米丽之家", hint: "缺柱石屋" },
  { id: "cottage", label: "劳埃德的陋室", hint: "酒渍门阶" },
] as const);
export type LloydBoxDials = readonly [number, number, number, number];
export const LLOYD_BOX_INITIAL: LloydBoxDials = Object.freeze([1, 2, 0, 3] as const);
export const LLOYD_BOX_TARGET: LloydBoxDials = Object.freeze([0, 3, 1, 2] as const);

export function isLloydBoxDials(value: unknown): value is LloydBoxDials {
  return Array.isArray(value) && value.length === LLOYD_SLOTS.length
    && value.every(direction => Number.isInteger(direction) && direction >= 0 && direction < LLOYD_DIRECTIONS.length);
}

export function normalizeLloydBoxDials(state: {
  lloydBoxDials?: readonly number[];
}): LloydBoxDials {
  if (isLloydBoxDials(state.lloydBoxDials)) return [...state.lloydBoxDials];
  return LLOYD_BOX_INITIAL;
}

export function cycleLloydBoxSlot(dials: LloydBoxDials, slotIndex: number, delta: 1 | -1): LloydBoxDials {
  const next: [number, number, number, number] = [...dials];
  next[slotIndex] = (next[slotIndex]! + delta + LLOYD_DIRECTIONS.length) % LLOYD_DIRECTIONS.length;
  return next;
}

export function isLloydBoxSolved(dials: readonly number[]): boolean {
  return dials.length === LLOYD_SLOTS.length && dials.every((direction, index) => direction === LLOYD_BOX_TARGET[index]);
}
