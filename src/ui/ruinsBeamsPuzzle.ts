import {
  beamAction, beamAngle, beamTorque, createBeamPuzzle, stoneInSlot,
  BEAM_STAGE_ONE_ANGLE, BEAM_STAGE_TWO_ANGLE,
  STAGE_ONE_WINDOW, STAGE_TWO_WINDOW, STONE_WEIGHTS,
  type BeamAction, type BeamPuzzleState, type BeamStoneWeight,
} from "../game/ruinsBeams.ts";
import "./ruinsBeamsPuzzle.css";

const SCENE = "/scenes/ruins-beams-focus.webp";
const W = 1536;
const H = 1024;
const PIVOT = { x: 699, y: 517 };

interface Point { x: number; y: number }

const SLOT_REST: Record<"near" | "far", Point> = {
  near: { x: 0.335 * W, y: 0.391 * H },
  far: { x: 0.163 * W, y: 0.308 * H },
};
const BEAM_RIGHT_END = { x: 0.867 * W, y: 0.762 * H };
const GROUND: Record<BeamStoneWeight, Point> = {
  1: { x: 0.080 * W, y: 0.655 * H },
  2: { x: 0.140 * W, y: 0.745 * H },
  5: { x: 0.235 * W, y: 0.690 * H },
};
const PIN = { x: 0.445 * W, y: 0.555 * H };
const PIN_FALLEN = { x: 0.515 * W, y: 0.790 * H };
const SUPPORT_HOME = { x: 0.300 * W, y: 0.820 * H };
const SUPPORT_TARGET = { x: 0.680 * W, y: 0.685 * H };
const WEDGE_HOME = { x: 0.735 * W, y: 0.855 * H };
const WEDGE_TARGET = { x: 0.695 * W, y: 0.478 * H };
const RING = { x: 0.795 * W, y: 0.768 * H };
const SNOW = [
  { x: 0.250 * W, y: 0.360 * H, w: 0.300 * W, h: 0.140 * H },
  { x: 0.475 * W, y: 0.580 * H, w: 0.160 * W, h: 0.170 * H },
];
const STONE_NAMES: Record<BeamStoneWeight, string> = { 1: "小圆石", 2: "中石块", 5: "大扁石" };
const STONE_IMAGES: Record<BeamStoneWeight, string> = {
  1: "/items/stone-small.webp",
  2: "/items/stone-medium.webp",
  5: "/items/stone-large.webp",
};

function toPercent(point: Point): Point {
  return { x: (point.x / W) * 100, y: (point.y / H) * 100 };
}

/** Rotate a point (pixel space) around the pivot by a screen-space delta. */
function rotateAroundPivot(point: Point, deltaDeg: number): Point {
  const rad = (deltaDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = point.x - PIVOT.x;
  const dy = point.y - PIVOT.y;
  return { x: PIVOT.x + dx * cos - dy * sin, y: PIVOT.y + dx * sin + dy * cos };
}

function pointAtAngle(restPoint: Point, angleDeg: number): Point {
  return rotateAroundPivot(restPoint, angleDeg - 22.9);
}

function distancePercent(a: Point, b: Point): number {
  const dx = ((a.x - b.x) / 100) * W;
  const dy = ((a.y - b.y) / 100) * H;
  return Math.hypot(dx, dy);
}

/**
 * Full-frame seesaw puzzle. The beam is a textured plank rotated around the pivot;
 * stones, support, wedge and the iron pin are dragged with the pointer (click/keyboard
 * fallback keeps it playable without a mouse). All rules live in game/ruinsBeams.ts.
 */
export function openRuinsBeamsPuzzle(trigger: HTMLButtonElement, onSolved: () => void): void {
  const dialog = document.createElement("dialog");
  dialog.className = "beams-puzzle";
  dialog.setAttribute("aria-labelledby", "beams-title");
  dialog.innerHTML = `
    <div class="beams-frame" data-phase="inspect">
      <img class="beams-scene" src="${SCENE}" alt="">
      <div class="beams-vignette" aria-hidden="true"></div>
      <div class="beams-beam-layer" aria-hidden="true"><img class="beams-beam" src="/ui/beam-plank.webp" alt=""></div>
      <div class="beams-zone" data-zone="support" aria-hidden="true"><span>架支撑梁</span></div>
      <div class="beams-zone" data-zone="wedge" aria-hidden="true"><span>塞木楔</span></div>
      <div class="beams-notch" data-notch="one" aria-hidden="true"></div>
      <div class="beams-notch" data-notch="two" aria-hidden="true"></div>
      <div class="beams-token beams-support" role="button" tabindex="0" data-label="支撑梁"></div>
      <div class="beams-token beams-wedge" role="button" tabindex="0" data-label="木楔"></div>
      <button type="button" class="beams-token beams-pin" data-label="拔出铁销"></button>
      <button type="button" class="beams-snow" data-snow="0" data-label="拂开积雪"></button>
      <button type="button" class="beams-snow" data-snow="1" data-label="拂开积雪"></button>
      <button type="button" class="beams-slot" data-slot="near" data-label="近处凹槽"></button>
      <button type="button" class="beams-slot" data-slot="far" data-label="远处凹槽"></button>
      <button type="button" class="beams-ring" data-label="拾起戒指" hidden></button>
      <p class="beams-title" id="beams-title">雪下的微光</p>
      <p class="beams-step" aria-hidden="true"></p>
      <p class="beams-hint" aria-live="polite"></p>
      <button type="button" class="beams-close" aria-label="先放下这里，回到遗迹">×</button>
    </div>`;

  const frame = dialog.querySelector<HTMLElement>(".beams-frame")!;
  const hint = dialog.querySelector<HTMLElement>(".beams-hint")!;
  const step = dialog.querySelector<HTMLElement>(".beams-step")!;
  const pinEl = dialog.querySelector<HTMLElement>(".beams-pin")!;
  const supportEl = dialog.querySelector<HTMLElement>(".beams-support")!;
  const wedgeEl = dialog.querySelector<HTMLElement>(".beams-wedge")!;
  const ringEl = dialog.querySelector<HTMLButtonElement>(".beams-ring")!;
  const snowEls = [...dialog.querySelectorAll<HTMLElement>(".beams-snow")];
  const slotEls: Record<"near" | "far", HTMLButtonElement> = {
    near: dialog.querySelector<HTMLButtonElement>('.beams-slot[data-slot="near"]')!,
    far: dialog.querySelector<HTMLButtonElement>('.beams-slot[data-slot="far"]')!,
  };
  const zones: Record<"support" | "wedge", HTMLElement> = {
    support: dialog.querySelector<HTMLElement>('.beams-zone[data-zone="support"]')!,
    wedge: dialog.querySelector<HTMLElement>('.beams-zone[data-zone="wedge"]')!,
  };
  const notches: Record<"one" | "two", HTMLElement> = {
    one: dialog.querySelector<HTMLElement>('.beams-notch[data-notch="one"]')!,
    two: dialog.querySelector<HTMLElement>('.beams-notch[data-notch="two"]')!,
  };

  const stoneEls = new Map<BeamStoneWeight, HTMLButtonElement>();
  for (const weight of STONE_WEIGHTS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "beams-token beams-stone";
    button.dataset.stone = String(weight);
    button.dataset.label = `${STONE_NAMES[weight]} · ${weight === 1 ? "轻" : weight === 2 ? "中" : "重"}`;
    button.setAttribute("aria-label", `${STONE_NAMES[weight]}，${weight === 1 ? "较轻" : weight === 2 ? "中等" : "最重"}；拖动到横梁凹槽，或点击选中后再点凹槽`);
    const image = document.createElement("img");
    image.src = STONE_IMAGES[weight];
    image.alt = "";
    image.draggable = false;
    button.append(image);
    frame.append(button);
    stoneEls.set(weight, button);
  }

  let state: BeamPuzzleState = createBeamPuzzle();
  let selected: BeamStoneWeight | null = null;
  let finished = false;
  let renderEpoch = 0;
  let lastDragEnd = 0;
  let dragging: { el: HTMLElement; start: Point; moved: boolean } | null = null;

  function setPoint(el: HTMLElement, point: Point): void {
    el.style.left = `${(point.x / W) * 100}%`;
    el.style.top = `${(point.y / H) * 100}%`;
  }

  function framePoint(clientX: number, clientY: number): Point {
    const rect = frame.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100,
    };
  }

  function slotPoint(slot: "near" | "far"): Point {
    return pointAtAngle(SLOT_REST[slot], beamAngle(state));
  }

  function placedSlot(weight: BeamStoneWeight): "near" | "far" | null {
    if (stoneInSlot(state, "near") === weight) return "near";
    if (stoneInSlot(state, "far") === weight) return "far";
    return null;
  }

  function supportReady(): boolean {
    if (state.phase !== "balance") return false;
    if (state.nearSlot === null || state.farSlot === null) return false;
    const torque = beamTorque(state);
    return torque >= STAGE_ONE_WINDOW[0] && torque <= STAGE_ONE_WINDOW[1];
  }

  function wedgeReady(): boolean {
    if (state.phase !== "propped") return false;
    if (state.nearSlot === null || state.farSlot === null) return false;
    const torque = beamTorque(state);
    return torque >= STAGE_TWO_WINDOW[0] && torque <= STAGE_TWO_WINDOW[1];
  }

  function act(action: BeamAction): void {
    const before = state;
    const result = beamAction(state, action);
    state = result.state;
    hint.textContent = result.feedback;
    if (result.solved) {
      finish(true);
      return;
    }
    if (result.changed) selected = null;
    const afterTorque = beamTorque(state);
    const hadStones = before.nearSlot !== null || before.farSlot !== null;
    const overloaded = action.type === "place-stone" && result.changed && hadStones && afterTorque === 0;
    if (overloaded) {
      // 过载：先把横梁甩过一点点，再落回低处
      const epoch = ++renderEpoch;
      frame.classList.add("is-overload");
      frame.style.setProperty("--beam-angle", "-34deg");
      window.setTimeout(() => {
        if (epoch !== renderEpoch) return;
        frame.classList.remove("is-overload");
        render();
      }, 620);
      step.textContent = "";
      step.classList.add("is-warning");
      return;
    }
    render();
  }

  function finish(solved: boolean): void {
    if (finished) return;
    finished = true;
    dialog.close();
    dialog.remove();
    if (solved) onSolved();
    else trigger.focus({ preventScroll: true });
  }

  function render(): void {
    renderEpoch += 1;
    step.classList.remove("is-warning");
    const angle = beamAngle(state);
    const torque = beamTorque(state);
    frame.style.setProperty("--beam-angle", `${angle}deg`);
    frame.dataset.phase = state.phase;

    for (const slot of ["near", "far"] as const) {
      const button = slotEls[slot];
      const point = toPercent(slotPoint(slot));
      button.style.left = `${point.x}%`;
      button.style.top = `${point.y}%`;
      const filled = stoneInSlot(state, slot) !== null;
      button.classList.toggle("is-filled", filled);
      button.hidden = state.phase !== "balance" && state.phase !== "propped";
    }

    for (const weight of STONE_WEIGHTS) {
      const button = stoneEls.get(weight)!;
      const placed = placedSlot(weight);
      button.classList.toggle("is-placed", placed !== null);
      button.classList.toggle("is-selected", selected === weight);
      if (placed !== null) {
        const point = toPercent(slotPoint(placed));
        button.style.left = `${point.x}%`;
        button.style.top = `${point.y}%`;
        button.style.zIndex = "8";
      } else {
        const point = toPercent(GROUND[weight]);
        button.style.left = `${point.x}%`;
        button.style.top = `${point.y}%`;
        button.style.zIndex = "6";
      }
    }

    step.classList.remove("is-warning");
    if (state.pinRemoved) {
      pinEl.classList.add("is-pulled");
      setPoint(pinEl, PIN_FALLEN);
    } else {
      pinEl.classList.remove("is-pulled");
      setPoint(pinEl, PIN);
    }

    supportEl.classList.toggle("is-set", state.supportInserted);
    if (state.supportInserted) setPoint(supportEl, SUPPORT_TARGET);
    else if (!supportEl.classList.contains("is-dragging")) setPoint(supportEl, SUPPORT_HOME);

    wedgeEl.classList.toggle("is-set", state.wedgeInserted);
    if (state.wedgeInserted) setPoint(wedgeEl, WEDGE_TARGET);
    else if (!wedgeEl.classList.contains("is-dragging")) setPoint(wedgeEl, WEDGE_HOME);

    ringEl.hidden = state.phase !== "wedged";
    setPoint(ringEl, RING);

    for (const [index, snow] of snowEls.entries()) {
      const box = SNOW[index];
      snow.style.left = `${(box.x / W) * 100}%`;
      snow.style.top = `${(box.y / H) * 100}%`;
      snow.style.width = `${(box.w / W) * 100}%`;
      snow.style.height = `${(box.h / H) * 100}%`;
      snow.hidden = state.snowCleared > index;
    }

    const oneVisible = state.phase === "balance";
    const twoVisible = state.phase === "propped";
    const onePoint = toPercent(pointAtAngle(BEAM_RIGHT_END, BEAM_STAGE_ONE_ANGLE));
    const twoPoint = toPercent(pointAtAngle(BEAM_RIGHT_END, BEAM_STAGE_TWO_ANGLE));
    notches.one.hidden = !oneVisible;
    notches.one.style.left = `${onePoint.x}%`;
    notches.one.style.top = `${onePoint.y}%`;
    notches.two.hidden = !twoVisible;
    notches.two.style.left = `${twoPoint.x}%`;
    notches.two.style.top = `${twoPoint.y}%`;

    const nearOne = Math.abs(angle - BEAM_STAGE_ONE_ANGLE) <= 2.2;
    const nearTwo = Math.abs(angle - BEAM_STAGE_TWO_ANGLE) <= 2.2;
    frame.classList.toggle("is-on-mark", (oneVisible && nearOne) || (twoVisible && nearTwo));

    const readySupport = supportReady();
    const readyWedge = wedgeReady();
    zones.support.hidden = state.phase !== "balance";
    zones.wedge.hidden = state.phase !== "propped";
    zones.support.classList.toggle("is-ready", readySupport);
    zones.wedge.classList.toggle("is-ready", readyWedge);
    supportEl.classList.toggle("is-ready", readySupport);
    wedgeEl.classList.toggle("is-ready", readyWedge);
    setPoint(zones.support, SUPPORT_TARGET);
    setPoint(zones.wedge, WEDGE_TARGET);

    const bothFilled = state.nearSlot !== null && state.farSlot !== null;
    frame.classList.toggle("is-unbalanced", state.phase === "balance" && !bothFilled);
    frame.classList.toggle("is-heavy", state.phase === "balance" && bothFilled && torque > 5.5);

    if (state.phase === "inspect") {
      step.textContent = "拖动（或点击）雪堆，把两处积雪拂开。";
    } else if (state.phase === "pin") {
      step.textContent = "铁销锈死在石座里——抓住它向外拖。";
    } else if (state.phase === "balance") {
      step.textContent = "把石头拖进横梁凹槽，让右端抬到金色刻线。";
    } else if (state.phase === "propped") {
      step.textContent = "支撑梁顶住了横梁。换一次配重，抬到更高那道刻线。";
    } else if (state.phase === "wedged") {
      step.textContent = "木楔卡住了横梁，雪下的微光露了出来。";
    } else {
      step.textContent = "";
      step.classList.remove("is-warning");
    }
  }

  function attachDrag(el: HTMLElement, onDrop: (point: Point, moved: boolean) => void, onClick: () => void): void {
    el.addEventListener("pointerdown", event => {
      if (finished || event.button !== 0) return;
      event.preventDefault();
      el.setPointerCapture(event.pointerId);
      dragging = { el, start: framePoint(event.clientX, event.clientY), moved: false };
      el.classList.add("is-dragging");
      const move = (moveEvent: PointerEvent) => {
        if (!dragging || dragging.el !== el) return;
        const point = framePoint(moveEvent.clientX, moveEvent.clientY);
        if (!dragging.moved) {
          const rect = frame.getBoundingClientRect();
          const dx = ((point.x - dragging.start.x) / 100) * rect.width;
          const dy = ((point.y - dragging.start.y) / 100) * rect.height;
          if (Math.hypot(dx, dy) > 5) dragging.moved = true;
        }
        el.style.left = `${point.x}%`;
        el.style.top = `${point.y}%`;
      };
      const up = (upEvent: PointerEvent) => {
        const point = framePoint(upEvent.clientX, upEvent.clientY);
        const moved = dragging?.moved ?? false;
        dragging = null;
        el.classList.remove("is-dragging");
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", up);
        el.removeEventListener("pointercancel", up);
        lastDragEnd = performance.now();
        onDrop(point, moved);
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
    });
    el.addEventListener("click", () => {
      if (finished) return;
      if (performance.now() - lastDragEnd < 320) return;
      onClick();
    });
    el.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onClick();
      }
    });
  }

  function nearestSlot(point: Point): "near" | "far" | null {
    if (state.phase !== "balance" && state.phase !== "propped") return null;
    const rect = frame.getBoundingClientRect();
    const px = ((point.x - 0) / 100) * rect.width;
    const py = ((point.y - 0) / 100) * rect.height;
    let best: { slot: "near" | "far"; distance: number } | null = null;
    for (const slot of ["near", "far"] as const) {
      const target = toPercent(slotPoint(slot));
      const tx = (target.x / 100) * rect.width;
      const ty = (target.y / 100) * rect.height;
      const distance = Math.hypot(px - tx, py - ty);
      if (best === null || distance < best.distance) best = { slot, distance };
    }
    return best && best.distance < Math.min(rect.width, rect.height) * 0.14 ? best.slot : null;
  }

  for (const weight of STONE_WEIGHTS) {
    const el = stoneEls.get(weight)!;
    const originSlot = () => placedSlot(weight);
    attachDrag(el, (point, moved) => {
      const slot = moved ? nearestSlot(point) : null;
      if (slot !== null) {
        act({ type: "place-stone", stone: weight, slot });
        return;
      }
      const current = originSlot();
      if (current !== null) act({ type: "remove-stone", slot: current });
      else render();
    }, () => {
      const current = placedSlot(weight);
      if (current !== null) {
        act({ type: "remove-stone", slot: current });
        return;
      }
      selected = selected === weight ? null : weight;
      render();
      if (selected === weight) hint.textContent = "选中了石头。再点一个凹槽放进去，或直接拖过去。";
      else hint.textContent = "放下了石头。";
    });
  }

  for (const slot of ["near", "far"] as const) {
    slotEls[slot].addEventListener("click", () => {
      const current = stoneInSlot(state, slot);
      if (selected !== null && current !== selected) {
        act({ type: "place-stone", stone: selected, slot });
        return;
      }
      if (current !== null) {
        act({ type: "remove-stone", slot });
        return;
      }
      hint.textContent = "先选中一块石头（点一下或拖过来）。";
    });
    slotEls[slot].addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        slotEls[slot].click();
      }
    });
  }

  attachDrag(pinEl, (point, moved) => {
    const start = PIN;
    const target = toPercent(start);
    if (moved && distancePercent(point, target) > 7) act({ type: "pull-pin" });
    else render();
  }, () => act({ type: "pull-pin" }));

  attachDrag(supportEl, (point, moved) => {
    const target = toPercent(SUPPORT_TARGET);
    if (moved && distancePercent(point, target) < 12) act({ type: "insert-support" });
    else {
      const stepBefore = state;
      act({ type: "insert-support" });
      if (state === stepBefore) render();
    }
  }, () => act({ type: "insert-support" }));

  attachDrag(wedgeEl, (point, moved) => {
    const target = toPercent(WEDGE_TARGET);
    if (moved && distancePercent(point, target) < 12) act({ type: "insert-wedge" });
    else {
      const before = state;
      act({ type: "insert-wedge" });
      if (state === before) render();
    }
  }, () => act({ type: "insert-wedge" }));

  for (const snow of snowEls) {
    const index = Number(snow.dataset.snow);
    attachDrag(snow, () => act({ type: "clear-snow" }), () => act({ type: "clear-snow" }));
    snow.dataset.index = String(index);
  }

  ringEl.addEventListener("click", () => act({ type: "take-ring" }));
  dialog.querySelector<HTMLButtonElement>(".beams-close")!.addEventListener("click", () => finish(false));
  dialog.addEventListener("cancel", event => { event.preventDefault(); finish(false); });

  document.body.append(dialog);
  dialog.showModal();
  render();
  hint.textContent = "雪下压着一根横梁。拖动雪堆和石头，横梁会跟着倾斜。";
  snowEls[0].focus({ preventScroll: true });
}
