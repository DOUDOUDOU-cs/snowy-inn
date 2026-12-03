import type { SceneId } from "../game/types.ts";

export interface CrowdMotionHandle {
  destroy: () => void;
}

interface CrowdRegion {
  x: number;
  y: number;
  w: number;
  h: number;
  hz: number;
  amplitude: number;
  phase: number;
}

const W = 1536;
const H = 1024;
const SLICES = 18;
const CLOSEUP_STAGES = "[data-well-stage], [data-wardrobe-stage], [data-cabinet-stage], [data-drawer-stage], [data-registry-stage], [data-ruin-pry], [data-lloyd-stage]";
const BANQUET_REGIONS: readonly CrowdRegion[] = [
  { x: .70, y: .49, w: .09, h: .18, hz: 1.08, amplitude: 2.4, phase: .7 },
  { x: .56, y: .51, w: .14, h: .30, hz: .85, amplitude: 4.2, phase: 0 },
  { x: .71, y: .51, w: .15, h: .31, hz: .96, amplitude: 3.8, phase: Math.PI },
  { x: .14, y: .50, w: .10, h: .34, hz: .62, amplitude: 2.2, phase: .3 },
];
const LOBBY_REGIONS: readonly CrowdRegion[] = [
  { x: .49, y: .51, w: .09, h: .13, hz: 1.45, amplitude: 2.3, phase: .5 },
  { x: .37, y: .58, w: .11, h: .22, hz: .88, amplitude: 3.8, phase: 0 },
  { x: .49, y: .58, w: .11, h: .23, hz: .98, amplitude: 4.0, phase: Math.PI },
  { x: .23, y: .65, w: .15, h: .34, hz: .66, amplitude: 2.4, phase: .9 },
];

/** 局部人物剪切叠层；底图与镜头始终保持固定。调用方只在闭门大厅或宴会厅挂载。 */
export function mountMirrorCrowdMotion(
  shell: HTMLElement,
  frame: HTMLElement,
  scene: SceneId,
): CrowdMotionHandle {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches
    || !["mirrorBanquet", "mirrorLobby", "mirrorLobbyDoor"].includes(scene)) {
    return { destroy: () => {} };
  }

  const banquet = scene === "mirrorBanquet";
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;";
  const context = canvas.getContext("2d")!;
  const patches = (banquet ? BANQUET_REGIONS : LOBBY_REGIONS).map(region => {
    const x = Math.round(region.x * W);
    const y = Math.round(region.y * H);
    const width = Math.round(region.w * W);
    const height = Math.round(region.h * H);
    const patch = document.createElement("canvas");
    patch.width = width;
    patch.height = height;
    const ink = patch.getContext("2d")!;
    const mask = document.createElement("canvas");
    mask.width = width;
    mask.height = height;
    const maskInk = mask.getContext("2d")!;
    maskInk.translate(width / 2, height / 2);
    maskInk.scale(width / 2, height / 2);
    const feather = maskInk.createRadialGradient(0, 0, .64, 0, 0, 1);
    feather.addColorStop(0, "#fff");
    feather.addColorStop(.45, "#ffffffd9");
    feather.addColorStop(1, "#ffffff00");
    maskInk.fillStyle = feather;
    maskInk.fillRect(-1, -1, 2, 2);
    return { ...region, x, y, width, height, patch, ink, mask };
  });
  const image = new Image();
  let raf = 0;
  let elapsed = 0;
  let previous = performance.now();

  function animate(now: number): void {
    const dt = Math.min((now - previous) / 1000, .05);
    previous = now;
    raf = requestAnimationFrame(animate);
    if (document.hidden || shell.matches(CLOSEUP_STAGES)) return;
    elapsed += dt;
    context.clearRect(0, 0, W, H);
    for (const region of patches) {
      const { x, y, width, height, patch, ink, mask } = region;
      const beat = elapsed * region.hz * Math.PI * 2 + region.phase;
      ink.globalCompositeOperation = "source-over";
      ink.clearRect(0, 0, width, height);
      // 静态同源底先覆盖原人物；剪切层不会把未填区域露成重影或黑缝。
      ink.drawImage(image, x, y, width, height, 0, 0, width, height);
      for (let slice = 0; slice < SLICES; slice++) {
        const top = slice * height / SLICES;
        const bottom = (slice + 1) * height / SLICES;
        // 最下一条脚底完全固定，向肩头逐步增加剪切位移。
        const t = 1 - slice / (SLICES - 1);
        const sway = Math.sin(beat) * region.amplitude * t;
        const rise = Math.sin(beat * 2 + .4) * .65 * t;
        ink.drawImage(image, x, y + top, width, bottom - top + 1,
          sway, top + rise, width, bottom - top + 1);
      }
      ink.globalCompositeOperation = "destination-in";
      ink.drawImage(mask, 0, 0);
      context.drawImage(patch, x, y);
    }
  }

  image.onload = () => {
    previous = performance.now();
    frame.append(canvas);
    raf = requestAnimationFrame(animate);
  };
  image.src = banquet ? "/scenes/mirror-banquet-night.webp" : "/scenes/mirror-lobby.webp";
  return {
    destroy: () => {
      image.onload = null;
      cancelAnimationFrame(raf);
      canvas.remove();
    },
  };
}
