import {
  beamAction, beamLift, beamTorque, createBeamPuzzle, stoneInSlot,
  STAGE_ONE_WINDOW, STAGE_TWO_WINDOW,
  type BeamAction, type BeamPuzzleState, type BeamStoneWeight,
} from "../game/ruinsBeams.ts";
import "./ruinsBeamsPuzzle.css";

const INTACT = "/scenes/ruins-beams-intact.webp";
const UNPINNED = "/scenes/ruins-beams-unpinned.webp";
const PROPPED = "/scenes/ruins-beams-propped.webp";
const LIFTED = "/scenes/ruins-beams-lifted.webp";

interface Point { x: number; y: number }
const GROUND: Record<BeamStoneWeight, Point> = {
  1: { x: 6.5, y: 63 },
  2: { x: 12.5, y: 70.5 },
  5: { x: 21.5, y: 66 },
};
const FULCRUM: Point = { x: 19.5, y: 79 };
const SLOTS = {
  down: { near: { x: 34, y: 40.5 }, far: { x: 18, y: 33 } },
  half: { near: { x: 31, y: 48 }, far: { x: 16.5, y: 50.5 } },
} as const;
const SNOW = [
  { x: 25, y: 36, w: 30, h: 14 },
  { x: 47.5, y: 58, w: 16, h: 17 },
];
const PRY = { x: 15, y: 80, w: 24, h: 13 };
const SUPPORT = { x: 70, y: 60, w: 14, h: 32 };
const WEDGE = { x: 70.5, y: 84.5, w: 21, h: 12 };
const RING = { x: 80, y: 77.5, w: 10, h: 9 };

const STONE_LABELS: Record<BeamStoneWeight, string> = {
  1: "小圆石",
  2: "中石块",
  5: "大扁石",
};

function setPoint(element: HTMLElement, point: Point): void {
  element.style.left = `${point.x}%`;
  element.style.top = `${point.y}%`;
}

function setBox(element: HTMLElement, box: { x: number; y: number; w: number; h: number }): void {
  element.style.left = `${box.x}%`;
  element.style.top = `${box.y}%`;
  element.style.width = `${box.w}%`;
  element.style.height = `${box.h}%`;
}

/**
 * Full-frame, image-based beam puzzle. It reads/writes only the pure rules in
 * game/ruinsBeams.ts; closing it never changes the journey.
 */
export function openRuinsBeamsPuzzle(trigger: HTMLButtonElement, onSolved: () => void): void {
  const dialog = document.createElement("dialog");
  dialog.className = "beams-puzzle";
  dialog.setAttribute("aria-labelledby", "beams-title");
  dialog.innerHTML = `
    <div class="beams-frame" data-state="intact">
      <img class="beams-layer" data-layer="intact" src="${INTACT}" alt="">
      <img class="beams-layer" data-layer="unpinned" src="${UNPINNED}" alt="">
      <img class="beams-layer" data-layer="propped" src="${PROPPED}" alt="">
      <img class="beams-layer" data-layer="lifted" src="${LIFTED}" alt="">
      <p class="beams-title" id="beams-title">碎木下的微光</p>
      <div class="beams-hint" aria-live="polite"></div>
      <p class="beams-step"></p>
      <button type="button" class="beams-close" aria-label="先放下这里，回到遗迹">×</button>
    </div>`;

  const frame = dialog.querySelector<HTMLElement>(".beams-frame")!;
  const hint = dialog.querySelector<HTMLElement>(".beams-hint")!;
  const stepText = dialog.querySelector<HTMLElement>(".beams-step")!;

  const snowButtons: HTMLButtonElement[] = SNOW.map((box, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "beams-snow";
    button.dataset.mound = String(index);
    button.setAttribute("aria-label", "拂开积雪");
    setBox(button, box);
    frame.append(button);
    return button;
  });

  const pry = document.createElement("button");
  pry.type = "button";
  pry.className = "beams-hotspot beams-pry";
  pry.dataset.label = "撬出铁销";
  pry.setAttribute("aria-label", "用撬棍撬出固定横梁的铁销");
  setBox(pry, PRY);
  frame.append(pry);

  const support = document.createElement("button");
  support.type = "button";
  support.className = "beams-hotspot beams-support";
  support.dataset.label = "架上支撑梁";
  support.setAttribute("aria-label", "把支撑梁架上横梁");
  setBox(support, SUPPORT);
  frame.append(support);

  const wedge = document.createElement("button");
  wedge.type = "button";
  wedge.className = "beams-hotspot beams-wedge";
  wedge.dataset.label = "塞入木楔";
  wedge.setAttribute("aria-label", "把木楔塞进横梁下");
  setBox(wedge, WEDGE);
  frame.append(wedge);

  const ring = document.createElement("button");
  ring.type = "button";
  ring.className = "beams-hotspot beams-ring";
  ring.dataset.label = "拾起戒指";
  ring.setAttribute("aria-label", "拾起雪下的戒指");
  setBox(ring, RING);
  frame.append(ring);

  const slotButtons: Record<"near" | "far", HTMLButtonElement> = {
    near: document.createElement("button"),
    far: document.createElement("button"),
  };
  for (const slot of ["near", "far"] as const) {
    const button = slotButtons[slot];
    button.type = "button";
    button.className = "beams-slot";
    button.dataset.slot = slot;
    button.setAttribute("aria-label", slot === "near" ? "近处凹槽" : "远处凹槽");
    frame.append(button);
  }

  const stoneButtons = new Map<BeamStoneWeight, HTMLButtonElement>();
  for (const weight of [1, 2, 5] as const) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "beams-stone";
    button.dataset.stone = String(weight);
    button.setAttribute("aria-label", `${STONE_LABELS[weight]}（重量${weight}）`);
    const image = document.createElement("img");
    image.src = weight === 1 ? "/items/stone-small.webp" : weight === 2 ? "/items/stone-medium.webp" : "/items/stone-large.webp";
    image.alt = "";
    image.draggable = false;
    button.append(image);
    frame.append(button);
    stoneButtons.set(weight, button);
  }

  let state: BeamPuzzleState = createBeamPuzzle();
  let selected: BeamStoneWeight | null = null;
  let finished = false;

  function act(action: BeamAction): boolean {
    const step = beamAction(state, action);
    state = step.state;
    hint.textContent = step.feedback;
    if (step.solved) {
      finish(true);
      return true;
    }
    if (step.changed && selected !== null && (action.type === "place-stone" || action.type === "remove-stone" || action.type === "lever-pin")) {
      selected = null;
    }
    render();
    return step.changed;
  }

  function finish(solved: boolean): void {
    if (finished) return;
    finished = true;
    dialog.close();
    dialog.remove();
    if (solved) onSolved();
    else trigger.focus({ preventScroll: true });
  }

  function activeImage(): "intact" | "unpinned" | "propped" | "lifted" {
    if (state.phase === "wedged" || state.phase === "taken") return "lifted";
    if (state.phase === "propped") return "propped";
    if (state.phase === "balance") return "unpinned";
    return state.pinRemoved ? "unpinned" : "intact";
  }

  function slotPoint(slot: "near" | "far"): Point {
    return beamLift(state) === "down" ? SLOTS.down[slot] : SLOTS.half[slot];
  }

  function slotForWeight(weight: BeamStoneWeight): "near" | "far" | null {
    if (stoneInSlot(state, "near") === weight) return "near";
    if (stoneInSlot(state, "far") === weight) return "far";
    return null;
  }

  function render(): void {
    const lift = beamLift(state);
    frame.dataset.state = activeImage();

    for (const [index, button] of snowButtons.entries()) {
      const visible = state.phase === "inspect" && index >= state.snowCleared;
      button.hidden = !visible;
    }

    const torque = beamTorque(state);
    const bothFilled = state.nearSlot !== null && state.farSlot !== null;
    const readyOne = state.phase === "balance" && bothFilled && torque >= STAGE_ONE_WINDOW[0] && torque <= STAGE_ONE_WINDOW[1];
    const readyTwo = state.phase === "propped" && bothFilled && torque >= STAGE_TWO_WINDOW[0] && torque <= STAGE_TWO_WINDOW[1];

    pry.hidden = state.phase !== "pin";
    support.hidden = !readyOne;
    wedge.hidden = !readyTwo;
    ring.hidden = state.phase !== "wedged";

    const slotVisible = lift !== "full" && (state.phase === "balance" || state.phase === "propped");
    for (const slot of ["near", "far"] as const) {
      const button = slotButtons[slot];
      button.hidden = !slotVisible;
      setPoint(button, slotPoint(slot));
      button.classList.toggle("is-filled", stoneInSlot(state, slot) !== null);
    }

    for (const [weight, button] of stoneButtons) {
      const placed = slotForWeight(weight);
      button.classList.toggle("is-placed", placed !== null);
      button.classList.toggle("is-selected", selected === weight || state.fulcrum === weight);
      button.hidden = state.phase === "wedged" || state.phase === "taken";
      if (state.phase === "pin" && state.fulcrum === weight) {
        setPoint(button, FULCRUM);
      } else if (placed !== null) {
        setPoint(button, slotPoint(placed));
      } else {
        setPoint(button, GROUND[weight]);
      }
      button.style.zIndex = placed === null ? "6" : "7";
    }

    support.classList.add("is-ready");
    wedge.classList.add("is-ready");
    ring.classList.add("is-ready");

    if (state.phase === "inspect") stepText.textContent = "拂开积雪，看看横梁下压着什么。";
    else if (state.phase === "pin") stepText.textContent = "先选一块石头垫在撬棍下，再撬出铁销。";
    else if (state.phase === "balance") stepText.textContent = "把石头放进横梁凹槽，抬起压住微光的一端。";
    else if (state.phase === "propped") stepText.textContent = "支撑梁顶住了半抬的横梁；再调一次配重，把木楔塞进去。";
    else if (state.phase === "wedged") stepText.textContent = "横梁架稳了，雪下的微光露了出来。";
    else stepText.textContent = "";
  }

  snowButtons.forEach(button => {
    button.addEventListener("click", () => { selected = null; act({ type: "clear-snow" }); });
  });

  for (const [weight, button] of stoneButtons) {
    button.addEventListener("click", () => {
      if (state.phase === "pin") {
        act({ type: "choose-fulcrum", stone: weight });
        return;
      }
      const placed = slotForWeight(weight);
      if (placed !== null) {
        selected = null;
        act({ type: "remove-stone", slot: placed });
        return;
      }
      if (state.phase === "balance" || state.phase === "propped") {
        selected = selected === weight ? null : weight;
        render();
      }
    });
  }

  for (const slot of ["near", "far"] as const) {
    slotButtons[slot].addEventListener("click", () => {
      if (stoneInSlot(state, slot) !== null) {
        selected = null;
        act({ type: "remove-stone", slot });
        return;
      }
      if (selected === null) {
        hint.textContent = "先点一块石头，再点凹槽。";
        return;
      }
      act({ type: "place-stone", stone: selected, slot });
    });
  }

  pry.addEventListener("click", () => act({ type: "lever-pin" }));
  support.addEventListener("click", () => act({ type: "insert-support" }));
  wedge.addEventListener("click", () => act({ type: "insert-wedge" }));
  ring.addEventListener("click", () => act({ type: "take-ring" }));
  dialog.querySelector<HTMLButtonElement>(".beams-close")!.addEventListener("click", () => finish(false));
  dialog.addEventListener("cancel", event => { event.preventDefault(); finish(false); });

  document.body.append(dialog);
  dialog.showModal();
  render();
  hint.textContent = "横梁压得很稳。先看看支点和凹槽的周围。";
  const first = state.phase === "inspect" ? snowButtons[0] : null;
  (first ?? dialog.querySelector<HTMLButtonElement>(".beams-close"))?.focus({ preventScroll: true });
}


