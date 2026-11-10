// 找戒指机关（横梁平衡）的纯规则：不接触 DOM、存档或剧情记录。
// UI 只把点击变成 Action，并读取 feedback / 阶段来播放动画。

export type BeamPhase = "inspect" | "pin" | "balance" | "propped" | "wedged" | "taken";

export type BeamStoneWeight = 1 | 2 | 5;

export interface BeamPuzzleState {
  phase: BeamPhase;
  /** 0..2：已拂开的积雪处数，露出支点与凹槽后才能继续。 */
  snowCleared: number;
  pinRemoved: boolean;
  /** 玩家选中、准备垫在撬棍下的石块重量。 */
  fulcrum: BeamStoneWeight | null;
  nearSlot: BeamStoneWeight | null;
  farSlot: BeamStoneWeight | null;
  supportInserted: boolean;
  wedgeInserted: boolean;
}

export type BeamAction =
  | { type: "clear-snow" }
  | { type: "choose-fulcrum"; stone: BeamStoneWeight }
  | { type: "lever-pin" }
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

// 三块石头的重量都不同，且两块凹槽的力臂为近 1、远 2。
export const STONE_WEIGHTS: readonly BeamStoneWeight[] = [1, 2, 5];
export const NEAR_ARM = 1;
export const FAR_ARM = 2;
export const STAGE_ONE_WINDOW: readonly [number, number] = [4.5, 5.5];
export const STAGE_TWO_WINDOW: readonly [number, number] = [8.5, 9.5];
/** 超过这个力矩横梁翻转，配重复位。 */
export const OVERLOAD_TORQUE = 10;

export function createBeamPuzzle(): BeamPuzzleState {
  return {
    phase: "inspect",
    snowCleared: 0,
    pinRemoved: false,
    fulcrum: null,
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
      if (state.phase !== "inspect") return unchanged(state, "雪已经拂开了，支点和凹槽都露在外面。");
      if (state.snowCleared >= 2) return unchanged(state, "雪已经拂开了。");
      const snowCleared = state.snowCleared + 1;
      const done = snowCleared >= 2;
      const next: BeamPuzzleState = {
        ...state,
        snowCleared,
        phase: done ? "pin" : "inspect",
      };
      return {
        state: next,
        changed: true,
        solved: false,
        feedback: done
          ? "支点、两个凹槽和一枚固定横梁的铁销都露了出来。铁销锈得很死，得用撬棍。"
          : "你拨开一层积雪。石支点和横梁上两道空着的凹槽露了出来。",
      };
    }

    case "choose-fulcrum": {
      if (state.phase !== "pin") return unchanged(state, "现在还用不上垫石。");
      if (!STONE_WEIGHTS.includes(action.stone)) return unchanged(state, "这块石头不合适。");
      const next = { ...state, fulcrum: action.stone };
      return { state: next, changed: true, solved: false, feedback: `你把${action.stone >= 5 ? "大扁石" : action.stone === 2 ? "中石块" : "小圆石"}挪到撬棍下。` };
    }

    case "lever-pin": {
      if (state.phase !== "pin") return unchanged(state, "铁销已经拔出来了。");
      if (state.fulcrum === null) return unchanged(state, "撬棍下面还缺一块垫石。");
      if (state.fulcrum !== 2) {
        const next = { ...state, fulcrum: null };
        return {
          state: next,
          changed: true,
          solved: false,
          feedback: state.fulcrum === 1
            ? "垫石太矮，撬棍使不上力，滑开了。"
            : "垫石太高，撬棍卡不住铁销，弹了回来。",
        };
      }
      const next: BeamPuzzleState = { ...state, phase: "balance", pinRemoved: true, fulcrum: null };
      return {
        state: next,
        changed: true,
        solved: false,
        feedback: "铁销“咔”地一声退了出来，横梁松动了。要抬起压住微光的那一端，得在另一端的凹槽里加重。",
      };
    }

    case "place-stone": {
      if (state.phase !== "balance" && state.phase !== "propped") return unchanged(state, "现在还不能往凹槽里放石头。");
      if (!STONE_WEIGHTS.includes(action.stone)) return unchanged(state, "这块石头不合适。");
      if (stoneInSlot(state, action.slot) === action.stone) return unchanged(state, "这块石头已经放在那里了。");
      let next: BeamPuzzleState = { ...state };
      // 同一块石头只能出现在一个凹槽里；放到另一槽时视为搬运。
      if (next.nearSlot === action.stone) next = { ...next, nearSlot: null };
      if (next.farSlot === action.stone) next = { ...next, farSlot: null };
      next = action.slot === "near" ? { ...next, nearSlot: action.stone } : { ...next, farSlot: action.stone };
      const torque = beamTorque(next);
      if (torque > OVERLOAD_TORQUE) {
        const reset = emptySlots(next);
        return {
          state: reset,
          changed: true,
          solved: false,
          feedback: "横梁上的重量猛地偏了过去——石块滚落，积雪簌簌落下。还好横梁没有断，可以重新配重。",
        };
      }
      const readyOne = state.phase === "balance" && next.nearSlot !== null && next.farSlot !== null && inWindow(torque, STAGE_ONE_WINDOW);
      const readyTwo = state.phase === "propped" && next.nearSlot !== null && next.farSlot !== null && inWindow(torque, STAGE_TWO_WINDOW);
      return {
        state: next,
        changed: true,
        solved: false,
        feedback: readyOne
          ? "横梁抬起来了！压着微光的一头离地了，也许塞得进支撑梁。"
          : readyTwo
            ? "横梁又抬高了一点，木楔应该能塞进去了。"
            : state.phase === "balance"
              ? "横梁轻轻响了一声，压着微光的一端似乎松了一点。"
              : "横梁动了动。也许还需要再调整一次重量。",
      };
    }

    case "remove-stone": {
      if (state.phase !== "balance" && state.phase !== "propped") return unchanged(state, "现在还不能取下石头。");
      if (stoneInSlot(state, action.slot) === null) return unchanged(state, "那个凹槽里没有石头。");
      const next = action.slot === "near" ? { ...state, nearSlot: null } : { ...state, farSlot: null };
      return { state: next, changed: true, solved: false, feedback: "你把石块搬回地上。" };
    }

    case "insert-support": {
      if (state.phase !== "balance") {
        return unchanged(state, state.phase === "propped" ? "支撑梁已经架好了。" : "现在还不到架支撑梁的时候。");
      }
      const torque = beamTorque(state);
      if (state.nearSlot === null || state.farSlot === null) {
        return unchanged(state, "横梁只抬起一点，支撑梁还塞不进去。两个凹槽或许都该放上重量。");
      }
      if (!inWindow(torque, STAGE_ONE_WINDOW)) {
        return unchanged(state, torque < STAGE_ONE_WINDOW[0]
          ? "横梁几乎是平的，支撑梁塞不进去。重量还不够。"
          : "横梁翘得太偏，支撑梁对不准位置。重量太多了。");
      }
      const next: BeamPuzzleState = { ...state, phase: "propped", supportInserted: true };
      return {
        state: next,
        changed: true,
        solved: false,
        feedback: "支撑梁稳稳顶住了横梁。横梁抬起一半，但压着微光的那头还差一点。",
      };
    }

    case "insert-wedge": {
      if (state.phase !== "propped") {
        return unchanged(state, state.phase === "wedged" ? "木楔已经塞好了。" : "横梁还没架到能塞木楔的高度。");
      }
      const torque = beamTorque(state);
      if (state.nearSlot === null || state.farSlot === null || !inWindow(torque, STAGE_TWO_WINDOW)) {
        return unchanged(state, "木楔塞不进去——横梁的角度还不对。也许该换一换石头的位置。");
      }
      const next: BeamPuzzleState = { ...state, phase: "wedged", wedgeInserted: true };
      return {
        state: next,
        changed: true,
        solved: false,
        feedback: "木楔滑进横梁下，卡住了。雪下那点微光终于露了出来——是一枚戒指。",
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

/** 画面层用的派生状态：横梁当前抬起的程度。 */
export function beamLift(state: BeamPuzzleState): "down" | "half" | "full" {
  if (state.phase === "wedged" || state.phase === "taken") return "full";
  if (state.phase === "propped") return "half";
  return "down";
}
