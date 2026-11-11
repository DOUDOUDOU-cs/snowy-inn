// 找戒指机关（横梁平衡）的纯规则：不接触 DOM、存档或剧情记录。
// UI 把拖拽变成 Action，并读取 feedback / 阶段 / 转角来播放动画。

export type BeamPhase = "inspect" | "pin" | "balance" | "propped" | "wedged" | "taken";

export type BeamStoneWeight = 1 | 2 | 5;

export interface BeamPuzzleState {
  phase: BeamPhase;
  /** 0..2：已拂开的积雪处数，露出铁销与支点后才能继续。 */
  snowCleared: number;
  pinRemoved: boolean;
  nearSlot: BeamStoneWeight | null;
  farSlot: BeamStoneWeight | null;
  supportInserted: boolean;
  wedgeInserted: boolean;
}

export type BeamAction =
  | { type: "clear-snow" }
  | { type: "pull-pin" }
  | { type: "place-stone"; stone: BeamStoneWeight; slot: "near" | "far" }
  | { type: "remove-stone"; slot: "near" | "far" }
  | { type: "insert-support" }
  | { type: "insert-wedge" }
  | { type: "take-ring" };

export interface BeamStep {
  state: BeamPuzzleState;
  feedback: string;
  changed: boolean;
  solved: boolean;
}

// 三块石头的重量都不同，且两块凹槽的力臂为近 1、远 2（远槽更深，力臂更长）。
export const STONE_WEIGHTS: readonly BeamStoneWeight[] = [1, 2, 5];
export const NEAR_ARM = 1;
export const FAR_ARM = 2;
export const STAGE_ONE_WINDOW: readonly [number, number] = [4.5, 5.5];
export const STAGE_TWO_WINDOW: readonly [number, number] = [8.5, 9.5];
/** 超过这个力矩横梁翻转，配重复位。 */
export const OVERLOAD_TORQUE = 10;

/** 横梁在画面里的绝对角度（度，正值=右端向下）。UI 用它驱动跷跷板旋转。 */
export const BEAM_REST_ANGLE = 22.9;
export const BEAM_STAGE_ONE_ANGLE = -6;
export const BEAM_STAGE_TWO_ANGLE = -20;

export function createBeamPuzzle(): BeamPuzzleState {
  return {
    phase: "inspect",
    snowCleared: 0,
    pinRemoved: false,
    nearSlot: null,
    farSlot: null,
    supportInserted: false,
    wedgeInserted: false,
  };
}

export function beamTorque(state: BeamPuzzleState): number {
  return (state.nearSlot ?? 0) * NEAR_ARM + (state.farSlot ?? 0) * FAR_ARM;
}

export function stoneInSlot(state: BeamPuzzleState, slot: "near" | "far"): BeamStoneWeight | null {
  return slot === "near" ? state.nearSlot : state.farSlot;
}

/** 当前横梁角度。配重越重，压住微光的一端抬得越高（角度越小）。 */
export function beamAngle(state: BeamPuzzleState): number {
  if (state.phase === "inspect" || state.phase === "pin") return BEAM_REST_ANGLE;
  if (state.phase === "wedged" || state.phase === "taken") return BEAM_STAGE_TWO_ANGLE;
  const torque = beamTorque(state);
  if (state.phase === "propped") {
    const extra = Math.max(0, Math.min(1, (torque - 5) / 4));
    return BEAM_STAGE_ONE_ANGLE + (BEAM_STAGE_TWO_ANGLE - BEAM_STAGE_ONE_ANGLE) * extra;
  }
  if (torque <= 5) {
    return BEAM_REST_ANGLE + (BEAM_STAGE_ONE_ANGLE - BEAM_REST_ANGLE) * (torque / 5);
  }
  const extra = Math.min(1, (torque - 5) / 4);
  return BEAM_STAGE_ONE_ANGLE + (BEAM_STAGE_TWO_ANGLE - BEAM_STAGE_ONE_ANGLE) * extra;
}

function emptySlots(state: BeamPuzzleState): BeamPuzzleState {
  return { ...state, nearSlot: null, farSlot: null };
}

function inWindow(value: number, window: readonly [number, number]): boolean {
  return value >= window[0] && value <= window[1];
}

function unchanged(state: BeamPuzzleState, feedback: string): BeamStep {
  return { state, feedback, changed: false, solved: state.phase === "taken" };
}

export function beamAction(state: BeamPuzzleState, action: BeamAction): BeamStep {
  if (state.phase === "taken") return unchanged(state, "戒指已经收好了。");

  switch (action.type) {
    case "clear-snow": {
      if (state.phase !== "inspect") return unchanged(state, "雪已经拂开了。");
      if (state.snowCleared >= 2) return unchanged(state, "雪已经拂开了。");
      const snowCleared = state.snowCleared + 1;
      const done = snowCleared >= 2;
      const next: BeamPuzzleState = { ...state, snowCleared, phase: done ? "pin" : "inspect" };
      return {
        state: next,
        changed: true,
        solved: false,
        feedback: done
          ? "积雪扫开：石座上的铁销锈死了，横梁两端各有一道空凹槽。先想办法把铁销拔出来。"
          : "你把手套上的雪拍掉。石座的轮廓露出来一半，横梁上还有一道被雪填满的凹槽。",
      };
    }

    case "pull-pin": {
      if (state.phase !== "pin") return unchanged(state, state.pinRemoved ? "铁销已经拔出来了。" : "现在还用不上铁销。");
      const next: BeamPuzzleState = { ...state, phase: "balance", pinRemoved: true };
      return {
        state: next,
        changed: true,
        solved: false,
        feedback: "铁销“铮”地一声退了出来，横梁轻轻晃了晃。现在可以往凹槽里配重了——远处凹槽的力臂更长。",
      };
    }

    case "place-stone": {
      if (state.phase !== "balance" && state.phase !== "propped") return unchanged(state, "现在还不能往凹槽里放石头。");
      if (!STONE_WEIGHTS.includes(action.stone)) return unchanged(state, "这块石头不合适。");
      if (stoneInSlot(state, action.slot) === action.stone) return unchanged(state, "这块石头已经放在那里了。");
      let next: BeamPuzzleState = { ...state };
      if (next.nearSlot === action.stone) next = { ...next, nearSlot: null };
      if (next.farSlot === action.stone) next = { ...next, farSlot: null };
      next = action.slot === "near" ? { ...next, nearSlot: action.stone } : { ...next, farSlot: action.stone };
      const torque = beamTorque(next);
      if (torque > OVERLOAD_TORQUE) {
        return {
          state: emptySlots(next),
          changed: true,
          solved: false,
          feedback: "横梁“嘎吱”一响翻了过去：石头滚回雪地，积雪簌簌落下。还好横梁没断，可以重新配重。",
        };
      }
      const readyOne = state.phase === "balance" && next.nearSlot !== null && next.farSlot !== null && inWindow(torque, STAGE_ONE_WINDOW);
      const readyTwo = state.phase === "propped" && next.nearSlot !== null && next.farSlot !== null && inWindow(torque, STAGE_TWO_WINDOW);
      return {
        state: next,
        changed: true,
        solved: false,
        feedback: readyOne
          ? "横梁缓缓抬到第一道金色刻线，压着微光的一头离地了——支撑梁应该塞得进去。"
          : readyTwo
            ? "横梁又抬高了一截，正好停在第二道刻线上。木楔能塞进去了。"
            : state.phase === "balance"
              ? "横梁晃了晃，压着微光的一端松了一点。"
              : "横梁又动了动。也许该换一换石头的重量和位置。",
      };
    }

    case "remove-stone": {
      if (state.phase !== "balance" && state.phase !== "propped") return unchanged(state, "现在还不能取下石头。");
      if (stoneInSlot(state, action.slot) === null) return unchanged(state, "那个凹槽里没有石头。");
      const next = action.slot === "near" ? { ...state, nearSlot: null } : { ...state, farSlot: null };
      return { state: next, changed: true, solved: false, feedback: "你把石头抱回地上，横梁跟着落回一点。" };
    }

    case "insert-support": {
      if (state.phase !== "balance") {
        return unchanged(state, state.phase === "propped" ? "支撑梁已经架好了。" : "现在还不到架支撑梁的时候。");
      }
      const torque = beamTorque(state);
      if (state.nearSlot === null || state.farSlot === null) {
        return unchanged(state, "横梁只抬起一点，支撑梁塞不进去。两个凹槽都压上重量试试。");
      }
      if (!inWindow(torque, STAGE_ONE_WINDOW)) {
        return unchanged(state, torque < STAGE_ONE_WINDOW[0]
          ? "横梁压得太低，支撑梁塞不进去——还得再加重。"
          : "横梁翘得太高，支撑梁顶不到位置——重量过了。");
      }
      const next: BeamPuzzleState = { ...state, phase: "propped", supportInserted: true };
      return {
        state: next,
        changed: true,
        solved: false,
        feedback: "支撑梁“咚”地顶住横梁。横梁停在半空，但压着微光的那头还差一截才能取出东西。",
      };
    }

    case "insert-wedge": {
      if (state.phase !== "propped") {
        return unchanged(state, state.phase === "wedged" ? "木楔已经塞好了。" : "横梁还没架到能塞木楔的高度。");
      }
      const torque = beamTorque(state);
      if (state.nearSlot === null || state.farSlot === null || !inWindow(torque, STAGE_TWO_WINDOW)) {
        return unchanged(state, "木楔滑了出来——横梁的角度不对。得重新分配石头的重量。");
      }
      const next: BeamPuzzleState = { ...state, phase: "wedged", wedgeInserted: true };
      return {
        state: next,
        changed: true,
        solved: false,
        feedback: "木楔嵌进横梁下的缝隙，卡死了。雪里露出一点微光——是一枚戒指。",
      };
    }

    case "take-ring": {
      if (state.phase !== "wedged") return unchanged(state, "戒指还压在横梁下面。");
      const next: BeamPuzzleState = { ...state, phase: "taken" };
      return { state: next, changed: true, solved: true, feedback: "你捏起那枚冰凉的戒指，掸掉上面的雪。内侧似乎刻着什么。" };
    }

    default:
      return unchanged(state, "");
  }
}

/** 画面层用的派生状态：横梁被抬起的大致段位（用于旁白/提示）。 */
export function beamLift(state: BeamPuzzleState): "down" | "half" | "full" {
  if (state.phase === "wedged" || state.phase === "taken") return "full";
  if (state.phase === "propped") return "half";
  return "down";
}
