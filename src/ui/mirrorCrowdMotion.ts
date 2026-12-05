import type { SceneId } from "../game/types.ts";

export interface CrowdMotionHandle {
  destroy: () => void;
}

interface CrowdRegion {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Natural waltz / breathing cadence in cycles per second. */
  hz: number;
  /** Rigid-body pivot sway angle around foot contact point, in degrees. */
  maxDeg: number;
  /** Gentle vertical heel-step bounce in source pixels (0..1px). */
  bounce: number;
  phase: number;
}

const W = 1536;
const H = 1024;
const CLOSEUP_STAGES = "[data-well-stage], [data-wardrobe-stage], [data-cabinet-stage], [data-drawer-stage], [data-registry-stage], [data-ruin-pry], [data-lloyd-stage]";

// Strictly non-overlapping full-body bounds: each person/couple pivots coherently around their feet.
const BANQUET_REGIONS: readonly CrowdRegion[] = [
  { x: .135, y: .50, w: .105, h: .35, hz: .30, maxDeg: .32, bounce: .25, phase: .9 },
  { x: .555, y: .49, w: .155, h: .33, hz: .42, maxDeg: .60, bounce: .85, phase: 0 },
  { x: .715, y: .50, w: .145, h: .32, hz: .42, maxDeg: .58, bounce: .85, phase: 2.1 },
];

const LOBBY_REGIONS: readonly CrowdRegion[] = [
  { x: .20, y: .48, w: .19, h: .51, hz: .26, maxDeg: .26, bounce: .20, phase: 1.0 },
  { x: .39, y: .34, w: .135, h: .40, hz: .42, maxDeg: .60, bounce: .85, phase: 0 },
  { x: .535, y: .37, w: .135, h: .39, hz: .42, maxDeg: .58, bounce: .85, phase: 1.8 },
  { x: .525, y: .27, w: .125, h: .095, hz: .54, maxDeg: .42, bounce: .30, phase: .7 },
  { x: .765, y: .40, w: .13, h: .38, hz: .28, maxDeg: .30, bounce: .20, phase: 2.5 },
];

/**
 * 脚底锚定刚体摆动叠层：人物/舞伴整体围绕脚底支点做柔和圆弧轻摇与微弱踏步起伏，
 * 不横向剪切脸部或重叠切分身体；底图与建筑始终保持静止。
 */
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
    const feather = maskInk.createRadialGradient(0, 0, .52, 0, 0, 1);
    feather.addColorStop(0, "#fff");
    feather.addColorStop(.58, "#ffffffd8");
    feather.addColorStop(1, "#ffffff00");
    maskInk.fillStyle = feather;
    maskInk.fillRect(-1, -1, 2, 2);
    return {
      ...region,
      x,
      y,
      width,
      height,
      maxRad: (region.maxDeg * Math.PI) / 180,
      patch,
      ink,
      mask,
    };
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
      const angle = Math.sin(beat) * region.maxRad;
      // 舞步在摆动经过中点时轻微抬起，在两侧停顿处落稳脚跟。
      const lift = -Math.pow(Math.cos(beat), 2) * region.bounce;
      ink.globalCompositeOperation = "source-over";
      ink.clearRect(0, 0, width, height);
      // 围绕脚底中点做刚体小角度旋转与柔和起伏，脸部与服饰保持自然比例不扭曲。
      ink.save();
      ink.translate(width / 2, height);
      ink.rotate(angle);
      ink.translate(-width / 2, -height + lift);
      ink.drawImage(image, x, y, width, height, 0, 0, width, height);
      ink.restore();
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
