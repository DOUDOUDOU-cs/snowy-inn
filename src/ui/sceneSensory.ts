import type { GameState } from "../game/types.ts";
import "./sceneSensory.css";

export interface SensoryHandle {
  destroy: () => void;
}

export function mountSceneSensory(
  shell: HTMLElement,
  frame: HTMLElement,
  state: GameState,
  callbacks?: { onTapDrip?: () => void },
): SensoryHandle {
  const layer = document.createElement("div");
  layer.className = "ss-layer";
  const interactive = state.scene === "wallTap" || state.scene === "mirrorSamTally";
  if (!interactive) layer.setAttribute("aria-hidden", "true");
  const events = new AbortController();
  let tallyDialog: HTMLDialogElement | null = null;

  if (state.scene === "wallTap") {
    const tapBtn = document.createElement("button");
    tapBtn.type = "button";
    tapBtn.className = "ss-tap-trigger";
    tapBtn.setAttribute("aria-label", "轻拧旧铜龙头");
    tapBtn.innerHTML = `<span class="ss-tap-label">轻拧铜龙头</span>`;
    let dripHint: HTMLElement | null = null;
    tapBtn.addEventListener("click", event => {
      event.stopPropagation();
      callbacks?.onTapDrip?.();
      const drop = document.createElement("span");
      drop.className = "ss-tap-drop";
      layer.append(drop);
      window.setTimeout(() => drop.remove(), 1150);
      if (!dripHint) {
        dripHint = document.createElement("p");
        dripHint.className = "ss-tap-whisper";
        dripHint.setAttribute("role", "status");
        layer.append(dripHint);
      }
      dripHint.textContent = "铜阀生涩地转过半格，渗出一滴微温带甜腥酒气的暗水。";
      dripHint.classList.remove("is-flash");
      void dripHint.offsetWidth;
      dripHint.classList.add("is-flash");
    }, { signal: events.signal });
    layer.append(tapBtn);
  }

  if (state.scene === "mirrorSamTally") {
    const tallyBtn = document.createElement("button");
    tallyBtn.type = "button";
    tallyBtn.className = "ss-tally-card";
    tallyBtn.setAttribute("aria-label", "展开细看山姆的肉铺账条");
    tallyBtn.innerHTML = `<img src="/ui/desk-sam-tally.webp" alt="沾着油渍与炭笔字迹的山姆肉铺账条" draggable="false" /><span>展开细看账条</span>`;
    tallyDialog = document.createElement("dialog");
    tallyDialog.className = "ss-tally-dialog";
    tallyDialog.setAttribute("aria-label", "山姆的肉铺账条");
    tallyDialog.innerHTML = `
      <div class="ss-tally-sheet">
        <img src="/ui/desk-sam-tally.webp" alt="沾着油渍的旧肉铺账条" draggable="false" />
        <p class="ss-tally-transcript">「冬月婚宴：野猪半扇、盐、粗麻绳。<br>封雪后三日：鹿肉一、鹿肉二、鹿肉三——<strong>未见猎人。</strong>」</p>
        <button type="button" class="ss-tally-close">收起账条</button>
      </div>`;
    tallyDialog.querySelector<HTMLButtonElement>(".ss-tally-close")!.addEventListener("click", () => tallyDialog?.close(), { signal: events.signal });
    tallyDialog.addEventListener("click", event => {
      if (event.target === tallyDialog) tallyDialog?.close();
    }, { signal: events.signal });
    tallyBtn.addEventListener("click", event => {
      event.stopPropagation();
      if (tallyDialog && !tallyDialog.open) tallyDialog.showModal();
    }, { signal: events.signal });
    frame.append(tallyDialog);
    layer.append(tallyBtn);
  }

  if (state.scene === "neighborRoom") {
    layer.dataset.water = state.flags.neighborWaterDrank ? "drank" : "still";
    const glint = document.createElement("div");
    glint.className = "ss-water-glint";
    layer.append(glint);
  } else if (state.scene === "neighborWaterAfterDrink" && state.flags.neighborWaterDrank) {
    const ripple = document.createElement("div");
    ripple.className = "ss-water-ripple ss-water-ripple-closeup";
    layer.append(ripple);
  }

  if (state.scene === "hallPortrait") {
    const sheen = document.createElement("div");
    sheen.className = "ss-portrait-sheen";
    layer.append(sheen);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      frame.addEventListener("pointermove", event => {
        const bounds = frame.getBoundingClientRect();
        sheen.style.setProperty("--px", `${(.5 - (event.clientX - bounds.left) / bounds.width) * 48}px`);
        sheen.style.setProperty("--py", `${(.5 - (event.clientY - bounds.top) / bounds.height) * 28}px`);
      }, { signal: events.signal });
      frame.addEventListener("pointerleave", () => {
        sheen.style.setProperty("--px", "0px");
        sheen.style.setProperty("--py", "0px");
      }, { signal: events.signal });
    }
  }

  if (state.fusion >= 3) {
    const indoors = ["reception", "guestRoom", "morningRoom", "recoveryRoom", "lingeringNight", "hallway", "emptyDesk", "breakfastResult"].includes(state.scene);
    const outdoors = ["entrance", "forest", "forestRoad", "well"].includes(state.scene);
    const mood = indoors ? (state.fusion >= 4 ? "warm-high" : "warm-mid")
      : outdoors && state.fusion >= 4 ? "cold-out" : null;
    if (mood) {
      shell.dataset.fusionMood = mood;
      const aura = document.createElement("div");
      aura.className = "ss-fusion-aura";
      layer.append(aura);
    }
  }

  frame.append(layer);
  return {
    destroy: () => {
      events.abort();
      delete shell.dataset.fusionMood;
      if (tallyDialog?.open) tallyDialog.close();
      tallyDialog?.remove();
      layer.remove();
    },
  };
}
