// 村庄遗迹墙根取戒（纯连续物理与环境交互模型）：无文字提示、无选项槽位，完全靠物理位置与环境反应驱动。
// 要素：三处独立积雪块、带锈铁环破门板、压住断木椽的沉重墙石、平顶花岗岩块、圆滑河卵石、尖头板岩楔、旧金戒指。

export type FulcrumStone = "none" | "round" | "flat";

export type EnvironmentReaction =
  | "none"
  | "snow-chunk"
  | "ring-clink"
  | "beam-heavy-thud"
  | "pole-pinned-rattle"
  | "shutter-drag"
  | "boulder-thud"
  | "fulcrum-set"
  | "pole-inserted"
  | "lever-move"
  | "lever-strain"
  | "cobble-slip"
  | "beam-rebound"
  | "boulder-anchored"
  | "wedge-bump"
  | "wedge-locked"
  | "ring-taken";

export interface BeamPuzzleState {
  /** 三处真实积雪块的剩余厚度 0..1：[0]左木椽与巨石、[1]前侧破门板、[2]石槛与橡木门楣。<= 0.25 视为已滑落清开。 */
  snowMounds: readonly [number, number, number];
  /** 破门板当前位置（百分比）及是否已拖离撬口遮挡区。 */
  shutterPos: { x: number; y: number };
  shutterCleared: boolean;
  /** 沉重墙石当前位置（百分比）、是否已从断木椽上搬开、是否正压在撬杠尾端。 */
  heavyPos: { x: number; y: number };
  heavyStoneFreed: boolean;
  counterweightSet: boolean;
  /** 撬口前连续地面上的支点石种类及其连续横坐标 fulcrumX（32..52）。 */
  fulcrum: FulcrumStone;
  fulcrumX: number;
  /** 平顶花岗岩与圆卵石各自在地面上的当前位置。 */
  flatPos: { x: number; y: number };
  roundPos: { x: number; y: number };
  /** 断木椽是否已插入门楣底下的撬口。 */
  poleInserted: boolean;
  /** 手抓撬杠尾端下压的实时归一化行程 0..1。 */
  handPress: number;
  /** 尖头石楔是否已卡入抬起的门楣缝隙锁定。 */
  wedgeLocked: boolean;
  /** 门楣垫稳后，玩家是否已直接从石缝中拾起金戒指。 */
  ringTaken: boolean;
  /** 圆石受压滑脱的累计次数（供动画层触发滚飞轨迹）。 */
  slipCount: number;
}

export type BeamAction =
  | { type: "rub-snow"; index: 0 | 1 | 2; delta: number }
  | { type: "touch-trapped-ring" }
  | { type: "tug-beam" }
  | { type: "drag-shutter"; x: number; y: number }
  | { type: "drop-heavy"; x: number; y: number }
  | { type: "drop-stone"; stone: "flat" | "round"; x: number; y: number }
  | { type: "insert-pole" }
  | { type: "pull-pole-out" }
  | { type: "press-pole"; force: number }
  | { type: "release-pole" }
  | { type: "try-wedge"; x: number; y: number }
  | { type: "grab-ring" };

export interface BeamStep {
  state: BeamPuzzleState;
  reaction: EnvironmentReaction;
  changed: boolean;
  wedgeJustLocked: boolean;
  solved: boolean;
}

export const SNOW_CLEAR_THRESHOLD = 0.25;
export const BEAM_CONTACT_X = 58.8;
export const POLE_TAIL_X = 18.5;
export const LINTEL_MAX_LIFT_DEG = 10.2;
export const WEDGE_REQUIRED_LIFT = 0.80;
export const ROUND_SLIP_FORCE = 0.42;

export const INITIAL_POS = {
  shutter: { x: 54.5, y: 81.5 },
  heavyPinning: { x: 20.0, y: 60.5 },
  heavyRest: { x: 13.5, y: 76.0 },
  flatHome: { x: 33.0, y: 70.0 },
  roundHome: { x: 42.0, y: 66.0 },
  wedgeHome: { x: 56.5, y: 84.5 },
  wedgeSlot: { x: 61.5, y: 74.0 },
} as const;

export function createBeamPuzzle(): BeamPuzzleState {
  return {
    snowMounds: [1, 1, 1],
    shutterPos: { ...INITIAL_POS.shutter },
    shutterCleared: false,
    heavyPos: { ...INITIAL_POS.heavyPinning },
    heavyStoneFreed: false,
    counterweightSet: false,
    fulcrum: "none",
    fulcrumX: 48.0,
    flatPos: { ...INITIAL_POS.flatHome },
    roundPos: { ...INITIAL_POS.roundHome },
    poleInserted: false,
    handPress: 0,
    wedgeLocked: false,
    ringTaken: false,
    slipCount: 0,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

export function isMoundCleared(state: BeamPuzzleState, index: 0 | 1 | 2): boolean {
  return state.snowMounds[index] <= SNOW_CLEAR_THRESHOLD;
}

/** 连续地面高度曲线：撬口前冻土地面随 x（32..52）自然微倾。 */
export function fulcrumGroundY(x: number): number {
  const cx = clamp(x, 32, 52);
  return 80.6 - (cx - 32) * 0.22;
}

/**
 * 连续杠杆机械利益与行程上限（0..1）：
 * 支点越靠近门楣（fulcrumX 越接近 50），动力臂越长、阻力臂越短，可撬起的最大高度越高；
 * 当 fulcrumX < 44.5 时，因力臂不足与杠尾触地限制，无法撬开足以塞入石楔的高度。
 */
export function fulcrumLiftCap(fulcrumX: number): number {
  const fx = clamp(fulcrumX, 32, 52);
  const effortArm = Math.max(8, fx - POLE_TAIL_X);
  const loadArm = Math.max(5.5, BEAM_CONTACT_X - fx);
  const ratio = effortArm / loadArm;
  // ratio 在 fx=34 时约 0.66 -> cap ~0.28；fx=42 时约 1.51 -> cap ~0.58；fx=46.5 时约 2.54 -> cap 1.0
  return clamp((ratio - 0.35) / 2.05, 0.18, 1.0);
}

export function effectiveEffort(state: BeamPuzzleState): number {
  if (!state.poleInserted) return 0;
  return state.counterweightSet ? 1 : clamp(state.handPress, 0, 1);
}

/** 橡木门楣当前的归一化抬升比例（0..1）。 */
export function beamLiftRatio(state: BeamPuzzleState): number {
  if (state.wedgeLocked) return 0.92;
  if (!state.poleInserted) return 0;
  const effort = effectiveEffort(state);
  if (effort <= 0) return 0;
  if (state.fulcrum === "none") return effort * 0.06;
  if (state.fulcrum === "round") return Math.min(ROUND_SLIP_FORCE, effort) * 0.42;
  return effort * fulcrumLiftCap(state.fulcrumX);
}

export function lintelLiftDegrees(state: BeamPuzzleState): number {
  return beamLiftRatio(state) * LINTEL_MAX_LIFT_DEG;
}

export function canInsertWedge(state: BeamPuzzleState): boolean {
  return (
    !state.wedgeLocked &&
    state.shutterCleared &&
    state.poleInserted &&
    state.fulcrum === "flat" &&
    state.counterweightSet &&
    beamLiftRatio(state) >= WEDGE_REQUIRED_LIFT
  );
}

/** 精确求解插入撬口后的断木椽中心、倾角与左尾端压石锚点（保证撬杠右端始终紧贴门楣底面接触点）。 */
export function solveInsertedPoleKinematics(
  fulcrum: FulcrumStone,
  fulcrumX: number,
  liftRatio: number,
  handPress = 0,
): {
  centerX: number;
  centerY: number;
  deg: number;
  tailX: number;
  tailY: number;
} {
  const W = 1536;
  const H = 1024;
  const deltaRad = ((liftRatio * LINTEL_MAX_LIFT_DEG) * Math.PI) / 180;
  const dx = ((BEAM_CONTACT_X - 90.5) / 100) * W;
  const dy = ((76.2 - 73.5) / 100) * H;
  const bxPx = 0.905 * W + dx * Math.cos(deltaRad) - dy * Math.sin(deltaRad);
  const byPx = 0.735 * H + dx * Math.sin(deltaRad) + dy * Math.cos(deltaRad);

  const fx = fulcrum === "none" ? 46.0 : clamp(fulcrumX, 32, 52);
  const fy =
    fulcrum === "none"
      ? fulcrumGroundY(46.0) - 0.6 + clamp(handPress, 0, 1) * 1.4
      : fulcrumGroundY(fx) - 2.3;
  const fxPx = (fx / 100) * W;
  const fyPx = (fy / 100) * H;

  const rad = Math.atan2(byPx - fyPx, bxPx - fxPx);
  const halfTipPx = 0.196 * W;
  const cxPx = bxPx - Math.cos(rad) * halfTipPx;
  const cyPx = byPx - Math.sin(rad) * halfTipPx;
  const tailPxX = cxPx - Math.cos(rad) * (0.165 * W);
  const tailPxY = cyPx - Math.sin(rad) * (0.165 * W);

  return {
    centerX: (cxPx / W) * 100,
    centerY: (cyPx / H) * 100,
    deg: (rad * 180) / Math.PI,
    tailX: clamp((tailPxX / W) * 100, 13, 29),
    tailY: clamp((tailPxY / H) * 100 - 1.4, 63, 89),
  };
}

/** 当前撬杠尾端（重石落点）的坐标。 */
export function poleTailAnchor(state: BeamPuzzleState): { x: number; y: number } {
  if (!state.poleInserted) return { x: 18, y: 63 };
  const pose = solveInsertedPoleKinematics(
    state.fulcrum,
    state.fulcrumX,
    beamLiftRatio(state),
    effectiveEffort(state),
  );
  return { x: pose.tailX, y: pose.tailY };
}

function stepResult(
  state: BeamPuzzleState,
  reaction: EnvironmentReaction,
  changed: boolean,
  wedgeJustLocked = false,
): BeamStep {
  return {
    state,
    reaction,
    changed,
    wedgeJustLocked,
    solved: state.ringTaken,
  };
}

export function beamAction(state: BeamPuzzleState, action: BeamAction): BeamStep {
  if (state.ringTaken) {
    return stepResult(state, "none", false);
  }

  switch (action.type) {
    case "rub-snow": {
      const current = state.snowMounds[action.index];
      if (current <= 0) return stepResult(state, "none", false);
      const d = clamp(action.delta, 0.01, 1);
      const nextVal = current - d <= SNOW_CLEAR_THRESHOLD ? 0 : Math.max(0, current - d);
      const mounds: [number, number, number] = [...state.snowMounds];
      mounds[action.index] = nextVal;
      return stepResult({ ...state, snowMounds: mounds }, "snow-chunk", true);
    }

    case "touch-trapped-ring": {
      if (!isMoundCleared(state, 2)) return stepResult(state, "none", false);
      if (state.wedgeLocked) {
        const next: BeamPuzzleState = { ...state, ringTaken: true };
        return stepResult(next, "ring-taken", true);
      }
      return stepResult(state, "ring-clink", false);
    }

    case "tug-beam": {
      if (!isMoundCleared(state, 2) || state.wedgeLocked) return stepResult(state, "none", false);
      return stepResult(state, "beam-heavy-thud", false);
    }

    case "drag-shutter": {
      if (!isMoundCleared(state, 1) || state.wedgeLocked) {
        return stepResult(state, "none", false);
      }
      const x = clamp(action.x, 10, 72);
      const y = clamp(action.y, 70, 94);
      const distFromGap = Math.hypot(x - INITIAL_POS.shutter.x, y - INITIAL_POS.shutter.y);
      const cleared = distFromGap >= 11;
      const snapped = cleared && x > 34 ? { x: 16.0, y: 90.0 } : { x, y };
      return stepResult(
        { ...state, shutterPos: snapped, shutterCleared: cleared },
        "shutter-drag",
        true,
      );
    }

    case "drop-heavy": {
      if (!isMoundCleared(state, 0) || state.wedgeLocked) {
        return stepResult(state, "none", false);
      }
      const x = clamp(action.x, 9, 44);
      const y = clamp(action.y, 56, 88);

      // 若巨石原本已压在撬杠尾端，只要拖离当前压点超过 4.5% 即视为把重石从杠尾搬下来
      if (state.counterweightSet && Math.hypot(x - state.heavyPos.x, y - state.heavyPos.y) >= 4.5) {
        return stepResult(
          {
            ...state,
            counterweightSet: false,
            handPress: 0,
            heavyPos: { x: clamp(x, 10, 20), y: clamp(y, 71, 85) },
          },
          "boulder-thud",
          true,
        );
      }

      // 若撬杠已插入，检测是否把巨石放在撬杠左尾端上代手压杠
      if (state.poleInserted && !state.counterweightSet) {
        const tail = poleTailAnchor(state);
        const nearTail = Math.hypot(x - tail.x, y - tail.y) < 12.0 || (x >= 17 && x <= 31 && y >= 64 && y <= 89);
        if (nearTail) {
          if (state.fulcrum === "round") {
            return stepResult(
              {
                ...state,
                heavyStoneFreed: true,
                counterweightSet: false,
                heavyPos: { x: clamp(x, 13, 25), y: 78 },
                fulcrum: "none",
                roundPos: { ...INITIAL_POS.roundHome },
                handPress: 0,
                slipCount: state.slipCount + 1,
              },
              "cobble-slip",
              true,
            );
          }
          if (state.fulcrum === "none") {
            return stepResult(
              {
                ...state,
                heavyStoneFreed: true,
                counterweightSet: false,
                heavyPos: { x: 14.0, y: 77.0 },
                handPress: 0,
              },
              "lever-strain",
              true,
            );
          }
          const cap = fulcrumLiftCap(state.fulcrumX);
          const weightedPose = solveInsertedPoleKinematics(state.fulcrum, state.fulcrumX, cap, 1);
          const nextWithWeight: BeamPuzzleState = {
            ...state,
            heavyStoneFreed: true,
            counterweightSet: true,
            handPress: 1,
            heavyPos: { x: weightedPose.tailX, y: weightedPose.tailY },
          };
          return stepResult(
            nextWithWeight,
            cap >= WEDGE_REQUIRED_LIFT ? "boulder-anchored" : "lever-strain",
            true,
          );
        }
      }

      // 普通落回雪地（搬离木椽或从杠尾卸下）
      const freed = Math.hypot(x - INITIAL_POS.heavyPinning.x, y - INITIAL_POS.heavyPinning.y) >= 5.5 || state.heavyStoneFreed;
      const landPos = freed
        ? { x: clamp(x, 10, 26), y: clamp(y, 71, 84) }
        : { ...INITIAL_POS.heavyPinning };
      return stepResult(
        {
          ...state,
          heavyStoneFreed: freed,
          counterweightSet: false,
          handPress: 0,
          heavyPos: landPos,
        },
        "boulder-thud",
        true,
      );
    }

    case "drop-stone": {
      if (state.wedgeLocked) return stepResult(state, "none", false);
      // 石头原先紧邻左雪堆与前雪堆，任一清开即可捡起
      if (!isMoundCleared(state, 0) && !isMoundCleared(state, 1)) {
        return stepResult(state, "none", false);
      }
      if (state.counterweightSet && state.fulcrum === action.stone) {
        return stepResult(state, "lever-strain", false);
      }
      const x = clamp(action.x, 18, 56);
      const y = clamp(action.y, 62, 88);

      // 撬口前有效支点地面带（需先拖开破门板腾出地面）
      const inFulcrumBand = state.shutterCleared && !state.counterweightSet && x >= 32 && x <= 53 && y >= 68 && y <= 87;
      if (inFulcrumBand) {
        const fx = clamp(x, 33, 51.5);
        const fy = fulcrumGroundY(fx);
        const next: BeamPuzzleState = {
          ...state,
          fulcrum: action.stone,
          fulcrumX: fx,
          handPress: 0,
          flatPos: action.stone === "flat"
            ? { x: fx, y: fy }
            : state.fulcrum === "flat"
              ? { ...INITIAL_POS.flatHome }
              : state.flatPos,
          roundPos: action.stone === "round"
            ? { x: fx, y: fy }
            : state.fulcrum === "round"
              ? { ...INITIAL_POS.roundHome }
              : state.roundPos,
        };
        return stepResult(next, "fulcrum-set", true);
      }

      // 放到非支点雪地：若原本作为支点则撤出支点
      const wasActive = state.fulcrum === action.stone;
      const home = action.stone === "flat" ? INITIAL_POS.flatHome : INITIAL_POS.roundHome;
      const restPos = { x: clamp(x, 26, 46), y: clamp(y, 64, 73) };
      const next: BeamPuzzleState = {
        ...state,
        fulcrum: wasActive ? "none" : state.fulcrum,
        handPress: wasActive ? 0 : state.handPress,
        flatPos: action.stone === "flat" ? (inFulcrumBand ? home : restPos) : state.flatPos,
        roundPos: action.stone === "round" ? (inFulcrumBand ? home : restPos) : state.roundPos,
      };
      return stepResult(next, "boulder-thud", true);
    }

    case "insert-pole": {
      if (!isMoundCleared(state, 0) || state.wedgeLocked) {
        return stepResult(state, "none", false);
      }
      if (!state.heavyStoneFreed) {
        return stepResult(state, "pole-pinned-rattle", false);
      }
      if (!state.shutterCleared) {
        return stepResult(state, "lever-strain", false);
      }
      if (state.poleInserted) {
        return stepResult(state, "none", false);
      }
      return stepResult({ ...state, poleInserted: true, handPress: 0 }, "pole-inserted", true);
    }

    case "pull-pole-out": {
      if (!state.poleInserted || state.counterweightSet || state.wedgeLocked) {
        return stepResult(state, "none", false);
      }
      return stepResult({ ...state, poleInserted: false, handPress: 0 }, "lever-move", true);
    }

    case "press-pole": {
      if (!state.poleInserted || state.counterweightSet || state.wedgeLocked) {
        return stepResult(state, "none", false);
      }
      const force = clamp(action.force, 0, 1);
      if (state.fulcrum === "round" && force >= ROUND_SLIP_FORCE) {
        return stepResult(
          {
            ...state,
            fulcrum: "none",
            roundPos: { ...INITIAL_POS.roundHome },
            handPress: 0,
            slipCount: state.slipCount + 1,
          },
          "cobble-slip",
          true,
        );
      }
      const next: BeamPuzzleState = { ...state, handPress: force };
      const strained =
        force > 0.55 &&
        (state.fulcrum === "none" || (state.fulcrum === "flat" && fulcrumLiftCap(state.fulcrumX) < WEDGE_REQUIRED_LIFT));
      return stepResult(next, strained ? "lever-strain" : "lever-move", force !== state.handPress);
    }

    case "release-pole": {
      if (!state.poleInserted || state.counterweightSet || state.wedgeLocked || state.handPress === 0) {
        return stepResult(state, "none", false);
      }
      const hadLift = beamLiftRatio(state) > 0.25;
      return stepResult({ ...state, handPress: 0 }, hadLift ? "beam-rebound" : "none", true);
    }

    case "try-wedge": {
      if (!state.shutterCleared || state.wedgeLocked) {
        return stepResult(state, "none", false);
      }
      const nearGap = Math.hypot(action.x - INITIAL_POS.wedgeSlot.x, action.y - INITIAL_POS.wedgeSlot.y) < 15.5;
      if (!nearGap) {
        return stepResult(state, "none", false);
      }
      if (!canInsertWedge(state)) {
        return stepResult(state, "wedge-bump", false);
      }
      return stepResult({ ...state, wedgeLocked: true }, "wedge-locked", true, true);
    }

    case "grab-ring": {
      if (!state.wedgeLocked) {
        return stepResult(state, isMoundCleared(state, 2) ? "ring-clink" : "none", false);
      }
      return stepResult({ ...state, ringTaken: true }, "ring-taken", true);
    }

    default:
      return stepResult(state, "none", false);
  }
}
