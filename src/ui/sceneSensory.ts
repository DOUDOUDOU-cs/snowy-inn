import type { GameState } from "../game/types.ts";
import "./sceneSensory.css";

export interface SensoryHandle {
  destroy: () => void;
}

export function mountSceneSensory(shell: HTMLElement, frame: HTMLElement, state: GameState): SensoryHandle {
  const layer = document.createElement("div");
  layer.className = "ss-layer";
  layer.setAttribute("aria-hidden", "true");
  const events = new AbortController();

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
      layer.remove();
    },
  };
}
