import type { GameState, SceneId } from "../game/types.ts";
import { MIRROR_REALM_SCENES, type SceneTone } from "./sceneArt.ts";
import { BASEMENT_LANTERN_SCENES } from "./basementLantern.ts";
import "./sceneAtmosphere.css";

export interface AtmosphereHandle {
  destroy: () => void;
}

const CLOSEUP_STAGES = "[data-well-stage], [data-wardrobe-stage], [data-cabinet-stage], [data-drawer-stage], [data-registry-stage], [data-ruin-pry], [data-lloyd-stage]";
const HEARTH_DETAILS = new Set(["hallPortrait", "registry", "checkIn", "adultPhoto", "photoFind", "breakfastPlate", "breakfastInspect"]);

export function mountSceneAtmosphere(
  shell: HTMLElement,
  frame: HTMLElement,
  params: { scene: SceneId; tone: SceneTone; time: GameState["time"]; edwardDoorOpen?: boolean },
): AtmosphereHandle {
  const { scene, tone, time } = params;
  const inMirror = MIRROR_REALM_SCENES.has(scene);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (BASEMENT_LANTERN_SCENES.has(scene) || (reducedMotion && !inMirror)) {
    return { destroy: () => {} };
  }
  const escapeSnow = scene === "mirrorEscapeEnding";
  const mirrorDoorSnow = scene === "mirrorLobbyDoor" && params.edwardDoorOpen === true;
  const mode = ["underwater", "underwaterRescue", "drownedEnding"].includes(scene) ? "underwater"
    : inMirror ? "mirror"
    : tone === "frost" && scene !== "portrait" && scene !== "doorplates" ? "snow"
    : (tone === "hearth" || tone === "ember") && !HEARTH_DETAILS.has(scene) ? "hearth"
    : tone === "stone" ? "stone" : null;
  if (mode === null) return { destroy: () => {} };

  const layer = document.createElement("div");
  layer.className = `sa-layer sa-${mode}`;
  layer.dataset.time = inMirror || escapeSnow ? "night" : time;
  layer.setAttribute("aria-hidden", "true");
  let animationFrame = 0;
  const destroy = (): void => {
    cancelAnimationFrame(animationFrame);
    layer.remove();
  };
  if (mode !== "snow") {
    const glow = document.createElement("div");
    glow.className = mode === "hearth" ? "sa-warm-glow"
      : mode === "mirror" ? "sa-mirror-glow"
      : mode === "stone" ? "sa-stone-glow" : "sa-water-caustic";
    layer.append(glow);
  }
  frame.append(layer);
  if (mode === "stone" || reducedMotion) return { destroy };

  const canvas = document.createElement("canvas");
  canvas.className = "sa-canvas";
  canvas.width = 1200;
  canvas.height = 800;
  layer.append(canvas);
  const context = canvas.getContext("2d")!;
  const snow = mode === "snow";
  const underwater = mode === "underwater";
  const morning = time === "morning" && !escapeSnow;
  const count = escapeSnow ? 168 : snow ? 96 : underwater ? 38 : mirrorDoorSnow ? 52 : 34;
  const particles = Array.from({ length: count }, (_, index) => {
    const depth = index % 3;
    const isDoorFlake = mirrorDoorSnow && index >= 26;
    return {
      isDoorFlake,
      x: isDoorFlake ? 760 + Math.random() * 440 : Math.random() * 1200,
      y: isDoorFlake ? 120 + Math.random() * 580 : Math.random() * 800,
      radius: snow || isDoorFlake ? 1.15 + depth * 1.05 + Math.random() * .7
        : underwater ? 1.8 + Math.random() * 3.4 : 1.05 + Math.random() * 1.35,
      alpha: snow ? .34 + depth * .19 + Math.random() * .14
        : isDoorFlake ? .32 + depth * .16
        : underwater ? .18 + Math.random() * .24 : .24 + Math.random() * .32,
      vx: snow ? (escapeSnow ? 48 : 12) + depth * 9 : isDoorFlake ? -42 - depth * 22 : 0,
      vy: snow ? (escapeSnow ? 28 : 16) + depth * 15 + Math.random() * 8
        : isDoorFlake ? 14 + depth * 12
        : underwater ? -14 - Math.random() * 18 : -6 - Math.random() * 9,
      phase: Math.random() * Math.PI * 2,
    };
  });
  let lastFrame = performance.now();
  let elapsed = 0;

  function animate(now: number): void {
    const dt = Math.min(.05, (now - lastFrame) / 1000);
    lastFrame = now;
    animationFrame = requestAnimationFrame(animate);
    if (document.hidden || shell.matches(CLOSEUP_STAGES)) return;
    elapsed += dt;
    context.clearRect(0, 0, 1200, 800);
    const windGust = snow ? Math.sin(elapsed * .42) * (escapeSnow ? 30 : 14) : 0;
    for (const particle of particles) {
      particle.x += (particle.vx + windGust + Math.sin(elapsed * .85 + particle.phase) * (snow ? 10 : particle.isDoorFlake ? 12 : 5)) * dt;
      particle.y += particle.vy * dt;
      if (particle.isDoorFlake) {
        if (particle.x < 680 || particle.y > 760) {
          particle.x = 1010 + Math.random() * 185;
          particle.y = 140 + Math.random() * 440;
        }
        const fadeX = Math.max(0, Math.min(1, (particle.x - 680) / 190));
        context.globalAlpha = particle.alpha * fadeX;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fillStyle = "#e6f2fa";
        context.fill();
        continue;
      }
      if (particle.x > 1208) particle.x = -8;
      if (particle.x < -8) particle.x = 1208;
      if (snow && particle.y > 808) { particle.y = -8; particle.x = Math.random() * 1200; }
      if (!snow && particle.y < -8) { particle.y = 808; particle.x = Math.random() * 1200; }
      const edgeFade = Math.max(0, Math.min(1, particle.y / 65, (800 - particle.y) / 65));
      const fade = snow ? (morning ? .78 : 1) : edgeFade * (.45 + .55 * Math.sin(elapsed * .55 + particle.phase));
      context.globalAlpha = particle.alpha * fade;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      if (underwater) {
        context.strokeStyle = "#9ab8c5";
        context.lineWidth = .95;
        context.stroke();
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius * .72, Math.PI * 1.08, Math.PI * 1.65);
        context.strokeStyle = "#d8ecf2";
        context.stroke();
      } else {
        context.fillStyle = snow ? (morning ? "#dce8f0" : "#eef5fa") : mode === "mirror" ? "#f5d79b" : "#f2cf8b";
        context.fill();
      }
    }
  }

  animationFrame = requestAnimationFrame(animate);
  return { destroy };
}
