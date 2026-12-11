import type { SceneId } from "../game/types.ts";
import "./basementLantern.css";

export const BASEMENT_LANTERN_SCENES: ReadonlySet<SceneId> = new Set([
  "basementStairs", "basementShore", "floodedPassage", "drainHole", "fleshCorridor",
  "brokenPillar", "wallTap", "wallVoice", "wallVoiceReply",
]);

export interface BasementLanternHandle {
  playWalk: (choiceId: string, onComplete: () => void) => boolean;
  destroy: () => void;
}

export const BASEMENT_WALK_TARGETS: Record<string, {
  from: readonly SceneId[]; direction: "forward" | "back"; wet: boolean; target: string;
}> = {
  descend: { from: ["basementStairs"], direction: "forward", wet: false, target: "/scenes/basement.webp" },
  "back-basement-stairs": { from: ["basementShore"], direction: "back", wet: false, target: "/scenes/basement-stairs.webp" },
  wade: { from: ["basementShore"], direction: "forward", wet: true, target: "/scenes/basement-passage.webp" },
  "back-shore": { from: ["floodedPassage"], direction: "back", wet: true, target: "/scenes/basement.webp" },
  "look-hole": { from: ["floodedPassage"], direction: "forward", wet: true, target: "/scenes/basement-drain-hole.webp" },
  "follow-wall": { from: ["floodedPassage", "drainHole"], direction: "forward", wet: true, target: "/scenes/basement-flesh.webp" },
  "back-passage": { from: ["fleshCorridor", "drainHole"], direction: "back", wet: true, target: "/scenes/basement-passage.webp" },
};

export function mountBasementLantern(shell: HTMLElement, frame: HTMLElement, scene: SceneId): BasementLanternHandle {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const walks = Object.entries(BASEMENT_WALK_TARGETS).filter(([, walk]) => walk.from.includes(scene));
  const decoded = new Map<string, Promise<void>>();
  for (const src of new Set(walks.map(([, walk]) => walk.target))) {
    const image = new Image();
    image.src = src;
    decoded.set(src, image.decode().catch(() => {}));
  }
  const atmosphere = document.createElement("div");
  atmosphere.className = "bl-overlay bl-atmosphere";
  atmosphere.setAttribute("aria-hidden", "true");
  atmosphere.innerHTML = `<div class="bl-light-layer"><div class="bl-shadow"></div><div class="bl-glow"></div></div>
    <canvas class="bl-ripple-canvas" width="1536" height="512"></canvas>`;
  const veil = document.createElement("div");
  veil.className = "bl-veil";
  veil.setAttribute("aria-hidden", "true");
  const foreground = document.createElement("div");
  foreground.className = "bl-overlay bl-foreground";
  foreground.setAttribute("aria-hidden", "true");
  foreground.innerHTML = `<div class="bl-hand-wrap"><div class="bl-hand-breath">
    <img src="/ui/basement-lantern-hand.webp" alt="" draggable="false" /><span class="bl-flame-glow"></span>
    </div></div>`;
  const canvas = atmosphere.querySelector<HTMLCanvasElement>(".bl-ripple-canvas")!;
  const context = canvas.getContext("2d")!;
  const hand = foreground.querySelector<HTMLElement>(".bl-hand-wrap")!;
  const events = new AbortController();
  const timers = new Map<number, () => void>();
  const controls = Array.from(frame.querySelectorAll<HTMLElement>(".scene-hotspots, .scene-edges, .scene-text"));
  let savedInert: boolean[] = [];
  let targetX = 56;
  let targetY = 48;
  let lightX = 56;
  let lightY = 48;
  let animationFrame = 0;
  let lastFrame = performance.now();
  let nextRipple = lastFrame + 2400;
  let audio: AudioContext | undefined;
  let ripples: { x: number; y: number; born: number; strong: boolean }[] = [];
  shell.dataset.basementLantern = scene;
  frame.append(atmosphere, veil, foreground);

  function wait(ms: number): Promise<void> {
    return new Promise(resolve => {
      const timer = window.setTimeout(() => { timers.delete(timer); resolve(); }, ms);
      timers.set(timer, resolve);
    });
  }

  function restoreControls(): void {
    savedInert.forEach((inert, index) => { controls[index].inert = inert; });
    savedInert = [];
  }

  function positionLight(): void {
    atmosphere.style.setProperty("--lx", `${lightX}%`);
    atmosphere.style.setProperty("--ly", `${lightY}%`);
    if (!reducedMotion) {
      hand.style.setProperty("--hx", `${(lightX - 50) * .28}px`);
      hand.style.setProperty("--hy", `${(lightY - 50) * .16}px`);
      hand.style.setProperty("--hr", `${(lightX - 50) * .056}deg`);
    }
  }

  frame.addEventListener("pointermove", event => {
    const bounds = frame.getBoundingClientRect();
    targetX = Math.max(0, Math.min(100, (event.clientX - bounds.left) / bounds.width * 100));
    targetY = Math.max(0, Math.min(100, (event.clientY - bounds.top) / bounds.height * 100));
    if (reducedMotion) { lightX = targetX; lightY = targetY; positionLight(); }
  }, { signal: events.signal });
  frame.addEventListener("pointerleave", () => {
    targetX = 56;
    targetY = 48;
    if (reducedMotion) { lightX = targetX; lightY = targetY; positionLight(); }
  }, { signal: events.signal });

  function drawRipples(now: number): void {
    context.clearRect(0, 0, canvas.width, canvas.height);
    ripples = ripples.filter(ripple => now - ripple.born < 1700);
    for (const ripple of ripples) {
      const progress = (now - ripple.born) / 1700;
      if (progress < 0) continue;
      const radius = 18 + progress * (ripple.strong ? 360 : 130);
      const opacity = Math.sin(progress * Math.PI) * (ripple.strong ? .28 : .09);
      context.beginPath();
      context.ellipse(ripple.x, ripple.y, radius, radius * .16, 0, 0, Math.PI * 2);
      context.strokeStyle = `rgba(180, 199, 207, ${opacity})`;
      context.lineWidth = ripple.strong ? 1.5 : .8;
      context.stroke();
    }
  }

  function animate(now: number): void {
    const blend = 1 - Math.exp(-(now - lastFrame) / 145);
    lastFrame = now;
    lightX += (targetX - lightX) * blend;
    lightY += (targetY - lightY) * blend;
    positionLight();
    if (scene !== "basementStairs" && now >= nextRipple) {
      ripples.push({ x: 550 + Math.random() * 650, y: 210 + Math.random() * 220, born: now, strong: false });
      nextRipple = now + 2600 + Math.random() * 1400;
    }
    drawRipples(now);
    animationFrame = requestAnimationFrame(animate);
  }

  function stepSound(wet: boolean, direction: "forward" | "back"): void {
    try {
      audio ??= new AudioContext();
      void audio.resume().catch(() => {});
      const duration = wet ? .24 : .11;
      const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
      for (const delay of [0, .27]) {
        const source = audio.createBufferSource();
        const filter = audio.createBiquadFilter();
        const gain = audio.createGain();
        const start = audio.currentTime + delay;
        source.buffer = buffer;
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(wet ? (direction === "forward" ? 340 : 280) : 600, start);
        filter.frequency.exponentialRampToValueAtTime(wet ? 130 : 230, start + duration);
        filter.Q.value = .65;
        gain.gain.setValueAtTime(.001, start);
        gain.gain.linearRampToValueAtTime(wet ? .11 : .06, start + .03);
        gain.gain.exponentialRampToValueAtTime(.001, start + duration);
        source.connect(filter).connect(gain).connect(audio.destination);
        source.start(start);
      }
    } catch {
      // 声音被宿主禁用时，过渡与场景提交仍继续。
    }
  }

  function playWalk(choiceId: string, onComplete: () => void): boolean {
    const entry = walks.find(([id]) => id === choiceId);
    if (!entry) return false;
    if (reducedMotion) { onComplete(); return true; }
    const { direction, wet, target } = entry[1];
    shell.dataset.basementWalk = direction;
    savedInert = controls.map(control => control.inert);
    controls.forEach(control => { control.inert = true; });
    if (wet) {
      const now = performance.now();
      ripples.push(
        { x: 780, y: direction === "forward" ? 385 : 435, born: now, strong: true },
        { x: 870, y: direction === "forward" ? 375 : 445, born: now + 220, strong: true },
      );
    }
    stepSound(wet, direction);
    void (async () => {
      veil.classList.add("is-dimmed");
      await Promise.all([wait(320), Promise.race([decoded.get(target)!, wait(320)])]);
      if (events.signal.aborted) return;
      frame.querySelector<HTMLImageElement>(".scene-art-image")!.src = target;
      shell.querySelector<HTMLImageElement>(".scene-backdrop")!.src = target;
      await wait(40);
      if (events.signal.aborted) return;
      veil.classList.remove("is-dimmed");
      await wait(340);
      if (events.signal.aborted) return;
      delete shell.dataset.basementWalk;
      restoreControls();
      onComplete();
    })();
    return true;
  }

  function destroy(): void {
    cancelAnimationFrame(animationFrame);
    events.abort();
    for (const [timer, resolve] of timers) { window.clearTimeout(timer); resolve(); }
    timers.clear();
    restoreControls();
    if (audio) void audio.close().catch(() => {});
    delete shell.dataset.basementLantern;
    delete shell.dataset.basementWalk;
    atmosphere.remove();
    veil.remove();
    foreground.remove();
  }

  positionLight();
  if (!reducedMotion) animationFrame = requestAnimationFrame(animate);
  return { playWalk, destroy };
}
