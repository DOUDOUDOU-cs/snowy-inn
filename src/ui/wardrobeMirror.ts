import {
  DIAL_COUPLINGS, SYMBOL_COUNT, TARGET_WARDROBE_DIALS, WARDROBE_SYMBOLS,
  isWardrobeMirrorSolved, type WardrobeDials, type WardrobeSymbolId,
} from "../game/wardrobeMirror.ts";
import "./wardrobeMirror.css";

export interface WardrobeStageHandle {
  destroy: () => void;
}

const MIRROR_X = 920;
const MIRROR_Y = 118;
const MIRROR_W = 304;
const MIRROR_H = 588;
const DIAL_X = [993, 1053, 1113, 1173];
const DIAL_Y = 814;
const DIAL_W = 46;
const DIAL_H = 54;
const SYMBOL_CROPS: Record<WardrobeSymbolId, { cx: number; cy: number; s: number }> = {
  crow: { cx: 268, cy: 270, s: 380 },
  deer: { cx: 768, cy: 262, s: 380 },
  glass: { cx: 1246, cy: 268, s: 368 },
  ring: { cx: 278, cy: 742, s: 360 },
  door: { cx: 786, cy: 738, s: 380 },
  chair: { cx: 1236, cy: 738, s: 370 },
};

// 铜版线刻，坐标均为 64 × 64；与残片上的环境素描共用物件轮廓。
const SYMBOL_PATHS: Record<WardrobeSymbolId, string> = {
  crow: "M9 49L24 42Q15 29 29 23Q32 9 43 17L54 20L44 25Q47 38 35 43L30 51M17 51H46M34 43L38 51M24 38Q28 29 39 27M37 19H38M12 45L7 49",
  deer: "M26 35L20 27L16 18L9 14M20 27L9 26L6 20M16 18L18 8M38 35L44 27L48 18L55 14M44 27L55 26L58 20M48 18L46 8M25 33L17 31L22 40L27 43M39 33L47 31L42 40L37 43M26 35Q32 30 38 35L37 47L32 55L27 47ZM28 41H29M35 41H36M30 50H34",
  glass: "M18 11H46L42 53Q32 57 22 53ZM20 32Q32 35 44 32M23 36L25 49M23 15L25 27M24 53Q32 51 40 53",
  ring: "M43 28A19 19 0 1 1 22 15M43 28A14 14 0 1 1 22 20M22 15L30 7L40 10L45 19L43 28L32 25ZM22 15L34 17L40 10M34 17L43 28M30 7L34 17L32 25",
  door: "M14 55V10H50V55M19 55V15H45V55M12 55H52M26 20V48M37 20V48M40 34H41M19 16L14 10M45 16L50 10M21 50L43 20",
  chair: "M17 11V34H47V11M20 12H44V27H20ZM20 34L13 42H51L44 34M16 42L14 55M48 42L50 55M22 42V52M42 42V52M26 16V24M38 16V24",
};

const POCKET_SKETCH = `<svg viewBox="0 0 720 218" role="img" aria-label="四幅无字旧画：雪窗枝头的渡鸦、烛台与鹿角影、灯下半杯水、贴窗手指上的圆环">
  <defs><pattern id="wm-sketch-diamonds" width="32" height="44" patternUnits="userSpaceOnUse"><path d="M16 0L32 22L16 44L0 22Z" fill="none" stroke="currentColor" stroke-width=".8"/></pattern></defs>
  <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path opacity=".45" d="M181 18L177 196M360 12L363 200M542 20L538 196"/>
    <path d="M24 175V30H153V176M30 171V36H147V172M89 36V172"/>
    <path fill="url(#wm-sketch-diamonds)" opacity=".45" d="M30 36H147V171H30Z"/>
    <path d="M36 137Q96 111 151 112M52 132L41 116M102 116L121 92M43 125L67 119M112 103L135 96"/>
    <g transform="translate(64 62) scale(.85)"><path d="${SYMBOL_PATHS.crow}"/></g>
    <path opacity=".6" d="M43 57L48 54M118 65L122 62M134 133L139 130M60 150L65 147"/>
    <path d="M199 159L336 168M211 171L331 180M225 145V109H235V145M218 150H242M224 105Q216 96 230 83Q240 96 232 105M269 158Q292 145 322 158Q299 173 269 158Z"/>
    <g opacity=".48" transform="translate(264 36) scale(.8)"><path d="${SYMBOL_PATHS.deer}"/></g>
    <path opacity=".25" d="M204 62H251M249 119H329M214 36H262"/>
    <path d="M380 146L518 149L506 184L390 177ZM395 155L392 185M502 157V188M401 173L493 178M409 66Q391 91 413 107H432Q451 91 434 66ZM410 61H434M417 110V132M406 136H440M420 97Q414 90 423 83Q432 91 425 97"/>
    <g transform="translate(461 99) scale(.8)"><path d="${SYMBOL_PATHS.glass}"/></g>
    <path d="M558 30H700V185H557M565 38H692V176H565ZM633 38V176M565 91H692M583 176L596 143L589 114Q588 108 592 106L611 129L602 84Q602 78 607 81L624 119L619 68Q619 62 624 65L635 115L638 75Q639 69 643 74L646 122L653 101Q657 94 661 100L656 139L647 165L643 180"/>
    <ellipse cx="631" cy="119" rx="9" ry="4" transform="rotate(74 631 119)"/>
    <path d="M618 112L613 108M635 105L637 99M643 122L650 124"/>
    <path opacity=".25" d="M26 193L81 190M108 196L154 193M203 191L258 193M391 199L431 198M603 194L686 191"/>
  </g>
</svg>`;

function drawGear(
  ctx: CanvasRenderingContext2D,
  x: number,
  angle: number,
  glow: number,
  patina: CanvasPattern | null,
): void {
  ctx.save();
  ctx.translate(x, DIAL_Y);
  ctx.rotate(angle);
  ctx.beginPath();
  for (let i = 0; i < 40; i++) {
    const a = i * Math.PI / 20;
    const r = i % 4 < 2 ? 11.5 : 8.8;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.shadowColor = "rgba(3, 2, 1, 0.92)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = patina ?? "#42341f";
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  const rimGrad = ctx.createLinearGradient(-11, -11, 11, 11);
  rimGrad.addColorStop(0, `rgba(146, 122, 82, ${0.24 + glow * 0.22})`);
  rimGrad.addColorStop(0.55, "rgba(44, 34, 20, 0.25)");
  rimGrad.addColorStop(1, "rgba(10, 7, 4, 0.8)");
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.strokeStyle = `rgba(136, 113, 74, ${0.28 + glow * 0.22})`;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 5.8, 0, Math.PI * 2);
  ctx.fillStyle = "#17110b";
  ctx.fill();
  ctx.strokeStyle = "#5b482c88";
  ctx.lineWidth = 0.8;
  ctx.stroke();

  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI * 0.5);
    ctx.fillStyle = "#3c2e1b";
    ctx.fillRect(1.8, -0.9, 4, 1.8);
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
  ctx.fillStyle = "#241b10";
  ctx.fill();
  ctx.strokeStyle = "#7a623c88";
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-0.4, -0.4, 0.9, 0, Math.PI * 2);
  ctx.fillStyle = "#8a7048";
  ctx.fill();
  ctx.restore();
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
): void {
  const scaleY = height / image.height;
  const dw = Math.max(width, image.width * scaleY * 0.91);
  const dh = Math.max(height, image.height * (dw / image.width));
  ctx.drawImage(image, (width - dw) * 0.5, (height - dh) * 0.5, dw, dh);
}

export function openWardrobeMirror(
  shell: HTMLElement,
  frame: HTMLElement,
  initialDials: WardrobeDials,
  onTurn: (dialIndex: number, delta: 1 | -1) => { dials: WardrobeDials; warning?: string },
  onSolved: () => void,
  onClose: () => void,
): WardrobeStageHandle {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  shell.dataset.wardrobeStage = reducedMotion ? "active" : "entering";
  const previousFocus = document.activeElement;
  const stage = document.createElement("section");
  stage.className = "wm-stage";
  stage.setAttribute("aria-label", "衣柜里的老银镜与黄铜机关");
  stage.innerHTML = `
    <img class="wm-stage-bg" src="/ui/wardrobe-mirror-stage.webp" alt="敞开的陈旧深胡桃木高衣柜，左隔挂着厚旧大衣，右隔嵌着竖椭圆旧铜镜与镜底暗铜机关槽" draggable="false" />
    <svg class="wm-clip-defs" width="0" height="0" aria-hidden="true"><defs><clipPath id="wm-mirror-arch" clipPathUnits="objectBoundingBox"><ellipse cx=".5" cy=".5" rx=".5" ry=".5"/></clipPath></defs></svg>
    <div class="wm-mirror-opening">
      <div class="wm-recess">
        <button class="wm-bronze-key" type="button" disabled aria-label="取下暗槽里的古铜色钥匙"><img src="/ui/desk-key-bronze.webp" alt="" draggable="false" /></button>
      </div>
      <div class="wm-mirror-pane">
        <canvas class="wm-memory-canvas" width="304" height="588" aria-hidden="true"></canvas>
        <canvas class="wm-dust-canvas" width="304" height="588" aria-hidden="true"></canvas>
        <button class="wm-wipe" type="button" aria-label="擦去老银镜浮灰；按住拖擦，或轻点、按回车拭净"></button>
      </div>
    </div>
    <canvas class="wm-brass-canvas" width="1536" height="1024" aria-hidden="true"></canvas>
    <div class="wm-dial-controls" role="group" aria-label="四枚级联黄铜刻轮：上拨减一，下拨加一；也可拖动、滚轮或使用上下方向键">
      ${DIAL_X.map((x, i) => `<button class="wm-dial-zone" type="button" role="spinbutton" data-dial="${i}" style="left:${(x - 25) / 1536 * 100}%" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${initialDials[i]}" aria-describedby="wm-controls-help"></button>`).join("")}
    </div>
    <button class="wm-coat-pocket" type="button" aria-label="摸一摸旧大衣衣兜"><span>摸一摸旧大衣衣兜</span></button>
    <aside class="wm-whisper-bar">
      <p class="wm-status" role="status" aria-live="polite"></p>
      <button class="wm-detail-toggle" type="button" aria-expanded="false" aria-controls="wm-controls-help">察看细节</button>
      <p class="wm-controls-help" id="wm-controls-help" hidden>先摸一摸左面旧大衣衣兜里的线索，再轻拭镜灰。刻轮上半边向上拨，下半边向下拨（也支持拖动、滚轮或 ↑ / ↓、回车）；拨动任一铜轮会带动相邻齿轮一同转动。</p>
      <p class="wm-warning" role="status" hidden></p>
    </aside>
    <button class="scene-edge wm-back-curio" type="button" aria-label="收起衣柜" title="收起衣柜">
      <svg class="scene-edge-icon" viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="18.5" fill="#100d09c4" stroke="#debe86" stroke-opacity=".62" stroke-width="1.3"/>
        <circle cx="22" cy="22" r="14.5" fill="none" stroke="#debe86" stroke-opacity=".28" stroke-width=".9"/>
        <path d="M22 3.5V6.5M22 37.5V40.5M3.5 22H6.5M37.5 22H40.5" stroke="#debe86" stroke-opacity=".48"/>
        <path d="M29.5 22H14.5M14.5 22L20.5 16M14.5 22L20.5 28" fill="none" stroke="#f4dfb6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg><span class="scene-edge-label" aria-hidden="true">收起衣柜</span>
    </button>
    <dialog class="wm-pocket-note" aria-label="旧大衣衣兜里的无字手绘残片">
      <article class="wm-note-paper"><button class="wm-note-close" type="button" aria-label="收起残片">收起残片</button>${POCKET_SKETCH}</article>
    </dialog>`;

  const memory = stage.querySelector<HTMLCanvasElement>(".wm-memory-canvas")!;
  const memoryCtx = memory.getContext("2d")!;
  const dust = stage.querySelector<HTMLCanvasElement>(".wm-dust-canvas")!;
  const dustCtx = dust.getContext("2d", { willReadFrequently: true })!;
  const brass = stage.querySelector<HTMLCanvasElement>(".wm-brass-canvas")!.getContext("2d")!;
  const pane = stage.querySelector<HTMLElement>(".wm-mirror-pane")!;
  const wipe = stage.querySelector<HTMLButtonElement>(".wm-wipe")!;
  const key = stage.querySelector<HTMLButtonElement>(".wm-bronze-key")!;
  const pocket = stage.querySelector<HTMLButtonElement>(".wm-coat-pocket")!;
  const note = stage.querySelector<HTMLDialogElement>(".wm-pocket-note")!;
  const noteClose = stage.querySelector<HTMLButtonElement>(".wm-note-close")!;
  const back = stage.querySelector<HTMLButtonElement>(".wm-back-curio")!;
  const status = stage.querySelector<HTMLElement>(".wm-status")!;
  const warning = stage.querySelector<HTMLElement>(".wm-warning")!;
  const details = stage.querySelector<HTMLButtonElement>(".wm-detail-toggle")!;
  const help = stage.querySelector<HTMLElement>(".wm-controls-help")!;
  const dialButtons = Array.from(stage.querySelectorAll<HTMLButtonElement>(".wm-dial-zone"));
  let dials = initialDials;
  const positions = [...initialDials];
  const targets = [...initialDials];
  const velocities = [0, 0, 0, 0];
  let mirrorClarity = isWardrobeMirrorSolved(initialDials) ? 1 : 0;
  let latchProgress = isWardrobeMirrorSolved(initialDials) ? 1 : 0;
  const litGears = [0, 0, 0, 0];
  let closed = false;
  let releasing = false;
  let leaving = false;
  let dustCleared = false;
  let raf = 0;
  let enterTimer = 0;
  let leaveTimer = 0;
  let pauseTimer = 0;
  let slideTimer = 0;
  let lastFrame = performance.now();
  let lastScratch = 0;
  let audio: AudioContext | null = null;
  let audioBlocked = false;
  let noise: AudioBuffer;
  const sharpMemory = document.createElement("canvas");
  sharpMemory.width = MIRROR_W;
  sharpMemory.height = MIRROR_H;
  const veiledMemory = document.createElement("canvas");
  veiledMemory.width = MIRROR_W;
  veiledMemory.height = MIRROR_H;
  const agedSymbols = document.createElement("canvas");
  agedSymbols.width = 1536;
  agedSymbols.height = 1024;
  let bronzePattern: CanvasPattern | null = null;
  let symbolsReady = false;

  const symbolsImage = new Image();
  symbolsImage.onload = () => {
    const actx = agedSymbols.getContext("2d")!;
    actx.filter = "saturate(0.52) brightness(0.72) contrast(1.14) sepia(0.24)";
    actx.drawImage(symbolsImage, 0, 0);
    actx.filter = "none";
    actx.fillStyle = "rgba(26, 16, 7, 0.16)";
    actx.fillRect(0, 0, 1536, 1024);
    symbolsReady = true;
    const patch = document.createElement("canvas");
    patch.width = 96;
    patch.height = 96;
    patch.getContext("2d")!.drawImage(agedSymbols, 448, 448, 96, 96, 0, 0, 96, 96);
    bronzePattern = brass.createPattern(patch, "repeat");
  };
  symbolsImage.src = "/ui/wardrobe-brass-symbols.webp";

  const paintedGlass = document.createElement("canvas");
  paintedGlass.width = MIRROR_W;
  paintedGlass.height = MIRROR_H;
  let hasPaintedGlass = false;

  function paintDustBase(stageImg?: HTMLImageElement): void {
    dustCtx.globalCompositeOperation = "source-over";
    dustCtx.clearRect(0, 0, MIRROR_W, MIRROR_H);
    if (stageImg) {
      const pctx = paintedGlass.getContext("2d")!;
      pctx.clearRect(0, 0, MIRROR_W, MIRROR_H);
      pctx.drawImage(stageImg, MIRROR_X, MIRROR_Y, MIRROR_W, MIRROR_H, 0, 0, MIRROR_W, MIRROR_H);
      hasPaintedGlass = true;
      dustCtx.drawImage(paintedGlass, 0, 0);
    } else {
      const base = dustCtx.createRadialGradient(
        MIRROR_W * 0.56,
        MIRROR_H * 0.34,
        MIRROR_W * 0.08,
        MIRROR_W * 0.48,
        MIRROR_H * 0.54,
        MIRROR_H * 0.58,
      );
      base.addColorStop(0, "#515f5a");
      base.addColorStop(0.55, "#333c39");
      base.addColorStop(1, "#181d1b");
      dustCtx.fillStyle = base;
      dustCtx.fillRect(0, 0, MIRROR_W, MIRROR_H);
    }
    dustCtx.save();
    // Delicate antique mercury dust & silvering oxidation around oval rim
    dustCtx.globalAlpha = 0.12;
    for (let x = 18; x < MIRROR_W - 18; x += 22) {
      const h = 60 + ((x * 53) % 160);
      const y = (x * 97) % (MIRROR_H - h);
      const streak = dustCtx.createLinearGradient(0, y, 0, y + h);
      streak.addColorStop(0, "#cfd5cf00");
      streak.addColorStop(0.45, "#cfd5cf55");
      streak.addColorStop(1, "#cfd5cf00");
      dustCtx.fillStyle = streak;
      dustCtx.fillRect(x, y, 1.5, h);
    }
    dustCtx.translate(MIRROR_W * 0.5, MIRROR_H * 0.5);
    dustCtx.scale(MIRROR_W * 0.5, MIRROR_H * 0.5);
    const ovalFoxing = dustCtx.createRadialGradient(0, 0, 0.56, 0, 0, 1.04);
    ovalFoxing.addColorStop(0, "#0b100e00");
    ovalFoxing.addColorStop(0.76, "#11161452");
    ovalFoxing.addColorStop(1, "#070908e4");
    dustCtx.globalAlpha = 1;
    dustCtx.fillStyle = ovalFoxing;
    dustCtx.fillRect(-1, -1, 2, 2);
    dustCtx.restore();
  }

  paintDustBase();
  let initialDust = 1;
  function dustAmount(): number {
    const data = dustCtx.getImageData(0, 0, MIRROR_W, MIRROR_H).data;
    let amount = 0;
    for (let i = 3; i < data.length; i += 64) amount += data[i]!;
    return amount;
  }
  initialDust = dustAmount();

  const stageImage = new Image();
  stageImage.onload = () => {
    if (!dustCleared && wipeDistance === 0) {
      paintDustBase(stageImage);
      initialDust = dustAmount();
    }
  };
  stageImage.src = "/ui/wardrobe-mirror-stage.webp";

  // 首次手势才创建音频；浏览器限制声音时只跳过声音，不改变机关进度。
  function sound(kind: "dust" | "gear" | "latch" | "slide"): void {
    if (audioBlocked) return;
    try {
      if (!audio) {
        audio = new AudioContext();
        noise = audio.createBuffer(1, audio.sampleRate * 1.2, audio.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (audio.state === "suspended") void audio.resume().catch(() => { audioBlocked = true; });
      if (audio.state !== "running") return;
      const now = audio.currentTime;
      const duration = kind === "slide" ? 1.1 : kind === "dust" ? 0.09 : 0.13;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(kind === "slide" ? 0.045 : 0.025, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      gain.connect(audio.destination);
      if (kind === "dust" || kind === "slide") {
        const source = audio.createBufferSource();
        source.buffer = noise;
        const filter = audio.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = kind === "dust" ? 1800 : 170;
        filter.Q.value = 0.7;
        source.connect(filter).connect(gain);
        source.start(now);
        source.stop(now + duration);
      } else {
        const source = audio.createOscillator();
        source.type = "triangle";
        source.frequency.setValueAtTime(kind === "latch" ? 1250 : 520, now);
        source.frequency.exponentialRampToValueAtTime(160, now + duration);
        source.connect(gain);
        source.start(now);
        source.stop(now + duration);
      }
    } catch {
      audioBlocked = true;
    }
  }

  const memoryImage = new Image();
  memoryImage.onload = () => {
    // 整面镜子统一虚焦，不再通过局部显影透露单枚刻轮是否对齐。
    drawCover(sharpMemory.getContext("2d")!, memoryImage, MIRROR_W, MIRROR_H);
    const ctx = veiledMemory.getContext("2d")!;
    ctx.filter = "blur(6.8px) saturate(.34) brightness(.48)";
    drawCover(ctx, memoryImage, MIRROR_W, MIRROR_H);
    ctx.globalAlpha = 0.32;
    ctx.filter = "blur(3.2px) saturate(.38) brightness(.52)";
    drawCover(ctx, memoryImage, MIRROR_W, MIRROR_H);
    ctx.filter = "none";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#22292730";
    ctx.fillRect(0, 0, MIRROR_W, MIRROR_H);
  };
  memoryImage.src = "/ui/wardrobe-mirror-memory.webp";

  const brush = document.createElement("canvas");
  brush.width = 96;
  brush.height = 56;
  const brushCtx = brush.getContext("2d")!;
  for (const [bx, by, rx, ry, alpha] of [
    [48, 28, 42, 18, 0.92],
    [40, 21, 34, 11, 0.72],
    [56, 35, 32, 10, 0.68],
  ] as const) {
    brushCtx.save();
    brushCtx.translate(bx, by);
    brushCtx.scale(rx, ry);
    const feather = brushCtx.createRadialGradient(0, 0, 0.12, 0, 0, 1);
    feather.addColorStop(0, `rgba(0,0,0,${alpha})`);
    feather.addColorStop(1, "rgba(0,0,0,0)");
    brushCtx.fillStyle = feather;
    brushCtx.beginPath();
    brushCtx.arc(0, 0, 1, 0, Math.PI * 2);
    brushCtx.fill();
    brushCtx.restore();
  }

  function clearDust(): void {
    if (dustCleared) return;
    dustCleared = true;
    stage.classList.add("wm-dust-cleared");
    if (document.activeElement === wipe) dialButtons[0]!.focus({ preventScroll: true });
    wipe.disabled = true;
    status.textContent = "浮灰散开，镜里的旧夜仍不甚分明。";
  }

  let wiping: number | null = null;
  let lastWipe = { x: 0, y: 0 };
  let wipeDistance = 0;
  function wipePoint(event: PointerEvent): { x: number; y: number } {
    const rect = dust.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width * MIRROR_W, y: (event.clientY - rect.top) / rect.height * MIRROR_H };
  }
  function brushBetween(from: { x: number; y: number }, to: { x: number; y: number }): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    const angle = distance > 0.5 ? Math.atan2(dy, dx) : -0.35;
    const steps = Math.max(1, Math.ceil(distance / 8));
    dustCtx.globalCompositeOperation = "destination-out";
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      dustCtx.save();
      dustCtx.translate(from.x + dx * t, from.y + dy * t);
      dustCtx.rotate(angle);
      dustCtx.drawImage(brush, -48, -28);
      dustCtx.restore();
    }
    dustCtx.globalCompositeOperation = "source-over";
    if (performance.now() - lastScratch > 85) {
      sound("dust");
      lastScratch = performance.now();
    }
  }
  wipe.addEventListener("pointerdown", event => {
    if (event.button !== 0 || wiping !== null) return;
    wiping = event.pointerId;
    wipeDistance = 0;
    lastWipe = wipePoint(event);
    wipe.setPointerCapture(event.pointerId);
    brushBetween(lastWipe, lastWipe);
  });
  wipe.addEventListener("pointermove", event => {
    if (event.pointerId !== wiping) return;
    const next = wipePoint(event);
    wipeDistance += Math.hypot(next.x - lastWipe.x, next.y - lastWipe.y);
    brushBetween(lastWipe, next);
    lastWipe = next;
    if (dustAmount() <= initialDust * 0.6) clearDust();
  });
  wipe.addEventListener("pointerup", event => {
    if (event.pointerId !== wiping) return;
    wiping = null;
    if (wipeDistance < 6) clearDust();
  });
  wipe.addEventListener("pointercancel", () => { wiping = null; });
  wipe.addEventListener("click", event => {
    if (event.detail === 0) { sound("dust"); clearDust(); }
  });

  function updateDialLabels(): void {
    dialButtons.forEach((button, i) => {
      const symbol = WARDROBE_SYMBOLS[dials[i]!]!;
      button.setAttribute("aria-label", `第${i + 1}枚黄铜刻轮`);
      button.setAttribute("aria-valuenow", String(dials[i]));
      button.setAttribute("aria-valuetext", symbol.label);
      button.title = `${symbol.label} · 上拨 / 下拨`;
    });
  }

  function lowerMirror(): void {
    releasing = true;
    clearDust();
    dialButtons.forEach(button => { button.disabled = true; });
    if (!note.open) back.focus({ preventScroll: true });
    status.textContent = "四枚卡舌同时落稳，旧夜浮现。";
    pauseTimer = window.setTimeout(() => {
      pane.classList.add("wm-pane-lowered");
      if (audio) sound("slide");
      slideTimer = window.setTimeout(() => {
        key.disabled = false;
        stage.classList.add("wm-recess-revealed");
        status.textContent = "暗槽里悬着一把古铜色钥匙。";
        if (!note.open) key.focus({ preventScroll: true });
      }, reducedMotion ? 0 : 1100);
    }, reducedMotion ? 150 : 1400);
  }

  function turn(index: number, delta: 1 | -1): void {
    if (releasing) return;
    clearDust();
    const before = dials;
    const result = onTurn(index, delta);
    dials = result.dials;
    for (const coupled of DIAL_COUPLINGS[index]!) {
      if (dials[coupled] !== before[coupled]) {
        targets[coupled]! += delta;
        litGears[coupled] = 1;
      }
    }
    sound("gear");
    updateDialLabels();
    warning.hidden = !result.warning;
    warning.textContent = result.warning || "";
    const matched = dials.filter((value, i) => value === TARGET_WARDROBE_DIALS[i]).length;
    status.textContent = matched === 4 ? "四枚卡舌同时落稳，旧夜浮现。"
      : matched === 3 ? "镜面深处微微一震，似乎只差最后一点契合。"
      : "铜齿咬合轻响，相邻刻轮随之一同转动。";
    if (matched === 4) {
      sound("latch");
      lowerMirror();
    }
  }

  dialButtons.forEach((button, index) => {
    let pointer: number | null = null;
    let anchorY = 0;
    let dragged = false;
    button.addEventListener("pointerdown", event => {
      if (event.button !== 0 || pointer !== null) return;
      pointer = event.pointerId;
      anchorY = event.clientY;
      dragged = false;
      button.setPointerCapture(pointer);
      button.focus({ preventScroll: true });
    });
    button.addEventListener("pointermove", event => {
      if (event.pointerId !== pointer) return;
      const steps = Math.trunc((event.clientY - anchorY) / 22);
      if (steps === 0) return;
      dragged = true;
      anchorY += steps * 22;
      for (let i = 0; i < Math.abs(steps); i++) turn(index, steps > 0 ? 1 : -1);
    });
    button.addEventListener("pointerup", () => { pointer = null; });
    button.addEventListener("pointercancel", () => { pointer = null; dragged = true; });
    button.addEventListener("click", event => {
      if (dragged && event.detail !== 0) { dragged = false; return; }
      const rect = button.getBoundingClientRect();
      turn(index, event.detail === 0 || event.clientY >= rect.top + rect.height / 2 ? 1 : -1);
    });
    button.addEventListener("wheel", event => {
      event.preventDefault();
      if (event.deltaY !== 0) turn(index, event.deltaY > 0 ? 1 : -1);
    }, { passive: false });
  });

  function drawBrass(): void {
    brass.clearRect(0, 0, 1536, 1024);
    brass.save();
    brass.beginPath();
    brass.rect(944, 754, 278, 100);
    brass.clip();

    // Oiled wrought-iron drive axle inside the compact recessed plinth slot
    const shaft = brass.createLinearGradient(0, DIAL_Y - 2.5, 0, DIAL_Y + 2.5);
    shaft.addColorStop(0, "#4f473e");
    shaft.addColorStop(0.45, "#262019");
    shaft.addColorStop(1, "#090705");
    brass.fillStyle = shaft;
    brass.fillRect(966, DIAL_Y - 2.5, 234, 5);

    for (let i = 0; i < 3; i++) {
      drawGear(brass, DIAL_X[i]! + 30, -((positions[i]! + positions[i + 1]!) * 0.5) * Math.PI / 3,
        Math.max(litGears[i]!, litGears[i + 1]!), bronzePattern);
    }

    const halfW = DIAL_W * 0.5;
    const halfH = DIAL_H * 0.5;
    const dialTop = DIAL_Y - halfH;
    const winXOff = halfW - 3;
    const winW = DIAL_W - 6;
    const winH = DIAL_H - 6;
    const winTop = DIAL_Y - winH * 0.5;

    DIAL_X.forEach((x, i) => {
      const p = positions[i]!;
      const seated = latchProgress;

      // 1. Half-size matte oxidized bronze dial casing with darkened corner rivets
      brass.save();
      brass.shadowColor = "rgba(3, 2, 1, 0.92)";
      brass.shadowBlur = 6;
      brass.shadowOffsetX = 1.5;
      brass.shadowOffsetY = 3;
      brass.fillStyle = bronzePattern ?? "#352817";
      brass.beginPath();
      brass.roundRect(x - halfW, dialTop, DIAL_W, DIAL_H, 2.5);
      brass.fill();
      brass.shadowBlur = 0;
      brass.shadowOffsetX = 0;
      brass.shadowOffsetY = 0;

      const bezelGrad = brass.createLinearGradient(x - halfW, dialTop, x + halfW, dialTop + DIAL_H);
      bezelGrad.addColorStop(0, `rgba(176, 142, 92, ${0.26 + seated * 0.18})`);
      bezelGrad.addColorStop(0.5, "rgba(48, 34, 18, 0.16)");
      bezelGrad.addColorStop(1, "rgba(7, 5, 3, 0.76)");
      brass.fillStyle = bezelGrad;
      brass.beginPath();
      brass.roundRect(x - halfW, dialTop, DIAL_W, DIAL_H, 2.5);
      brass.fill();
      brass.strokeStyle = `rgba(166, 134, 86, ${0.32 + seated * 0.24})`;
      brass.lineWidth = 1;
      brass.stroke();

      for (const [rx, ry] of [[-halfW + 2.2, dialTop + 2.2], [halfW - 2.2, dialTop + 2.2], [-halfW + 2.2, dialTop + DIAL_H - 2.2], [halfW - 2.2, dialTop + DIAL_H - 2.2]] as const) {
        brass.fillStyle = "#100b06";
        brass.beginPath();
        brass.arc(x + rx, ry, 1.2, 0, Math.PI * 2);
        brass.fill();
      }

      brass.fillStyle = "#0b0805";
      brass.fillRect(x - winXOff, winTop, winW, winH);

      // 2. Half-size weathered drum relief & darkened 3px knurled edge strips
      brass.save();
      brass.beginPath();
      brass.rect(x - winXOff + 0.5, winTop + 0.5, winW - 1, winH - 1);
      brass.clip();

      brass.fillStyle = bronzePattern ?? "#3a2c19";
      brass.fillRect(x - winXOff, winTop, winW, winH);

      if (symbolsReady) {
        for (let slot = Math.floor(p) - 1; slot <= Math.ceil(p) + 1; slot++) {
          const offset = slot - p;
          if (Math.abs(offset) > 1.25) continue;
          const symbol = WARDROBE_SYMBOLS[((slot % SYMBOL_COUNT) + SYMBOL_COUNT) % SYMBOL_COUNT]!;
          const crop = SYMBOL_CROPS[symbol.id];
          const vScale = Math.max(0.32, Math.cos(offset * 0.96));
          const dw = 34;
          const dh = 34 * vScale;
          const dy = DIAL_Y + offset * 28 - dh * 0.5;
          brass.save();
          brass.globalAlpha = Math.max(0.28, 1 - Math.abs(offset) * 0.55);
          brass.drawImage(
            agedSymbols,
            crop.cx - crop.s * 0.5,
            crop.cy - crop.s * 0.5,
            crop.s,
            crop.s,
            x - dw * 0.5,
            dy,
            dw,
            dh,
          );
          brass.restore();
        }
      }

      for (const sideX of [x - winXOff + 0.5, x + winXOff - 3.5]) {
        const rimBase = brass.createLinearGradient(0, winTop, 0, winTop + winH);
        rimBase.addColorStop(0, "#120d07");
        rimBase.addColorStop(0.32, "#4c3b22");
        rimBase.addColorStop(0.5, "#6e5633");
        rimBase.addColorStop(0.75, "#3d2f1a");
        rimBase.addColorStop(1, "#0f0a05");
        brass.fillStyle = rimBase;
        brass.fillRect(sideX, winTop, 3, winH);

        const drift = ((p * 6) % 5 + 5) % 5;
        for (let y = winTop - drift; y < winTop + winH + 2; y += 5) {
          brass.fillStyle = "#0c0905d8";
          brass.fillRect(sideX, y, 3, 2);
          brass.fillStyle = "#8d744d38";
          brass.fillRect(sideX, y + 2, 3, 0.8);
        }
      }

      const cylShade = brass.createLinearGradient(0, winTop, 0, winTop + winH);
      cylShade.addColorStop(0, "rgba(5, 4, 2, 0.94)");
      cylShade.addColorStop(0.22, "rgba(7, 5, 3, 0.45)");
      cylShade.addColorStop(0.48, `rgba(164, 138, 92, ${0.04 + seated * 0.06})`);
      cylShade.addColorStop(0.8, "rgba(7, 5, 3, 0.52)");
      cylShade.addColorStop(1, "rgba(5, 4, 2, 0.95)");
      brass.fillStyle = cylShade;
      brass.fillRect(x - winXOff, winTop, winW, winH);

      const sideAo = brass.createLinearGradient(x - winXOff + 3.5, 0, x + winXOff - 3.5, 0);
      sideAo.addColorStop(0, "rgba(5, 4, 2, 0.7)");
      sideAo.addColorStop(0.16, "rgba(5, 4, 2, 0)");
      sideAo.addColorStop(0.84, "rgba(5, 4, 2, 0)");
      sideAo.addColorStop(1, "rgba(5, 4, 2, 0.72)");
      brass.fillStyle = sideAo;
      brass.fillRect(x - winXOff + 3.5, winTop, winW - 7, winH);

      brass.strokeStyle = "#100c07";
      brass.lineWidth = 1;
      for (const divX of [x - winXOff + 3.5, x + winXOff - 3.5]) {
        brass.beginPath();
        brass.moveTo(divX, winTop);
        brass.lineTo(divX, winTop + winH);
        brass.stroke();
      }
      brass.restore();
      brass.restore();

      // 3. Compact tarnished bronze keeper lug & oxidized plunger pin embedded into upper plinth collar
      const pinTop = 770 + latchProgress * 5;
      brass.save();
      brass.fillStyle = bronzePattern ?? "#362918";
      brass.strokeStyle = "#7a633f66";
      brass.lineWidth = 0.8;
      brass.beginPath();
      brass.roundRect(x - 8, 768, 16, 8, 1.5);
      brass.fill();
      brass.stroke();
      for (const rx of [x - 5.8, x + 5.8]) {
        brass.fillStyle = "#120d07";
        brass.beginPath();
        brass.arc(rx, 772, 0.9, 0, Math.PI * 2);
        brass.fill();
      }

      const boltGrad = brass.createLinearGradient(x - 4, 0, x + 4, 0);
      boltGrad.addColorStop(0, "#2a1f11");
      boltGrad.addColorStop(0.4, "#7a633d");
      boltGrad.addColorStop(0.75, "#4c3b22");
      boltGrad.addColorStop(1, "#1c140b");
      brass.fillStyle = boltGrad;
      brass.shadowColor = seated > 0.2 ? "rgba(168, 134, 78, 0.36)" : "rgba(4, 3, 2, 0.85)";
      brass.shadowBlur = 3 + seated * 4;
      brass.beginPath();
      brass.roundRect(x - 4, pinTop, 8, 9, 1.5);
      brass.fill();
      brass.strokeStyle = seated > 0.5 ? "#a78c5d99" : "#6b553488";
      brass.lineWidth = 0.8;
      brass.stroke();
      brass.restore();
    });
    brass.restore();
  }

  function glow(x: number, y: number, radius: number, color: string, strength: number): void {
    const gradient = memoryCtx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, "#0000");
    memoryCtx.globalAlpha = strength;
    memoryCtx.fillStyle = gradient;
    memoryCtx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function drawMemory(time: number): void {
    memoryCtx.clearRect(0, 0, MIRROR_W, MIRROR_H);
    memoryCtx.save();
    memoryCtx.globalCompositeOperation = "lighter";
    memoryCtx.globalAlpha = 1 - mirrorClarity;
    memoryCtx.drawImage(veiledMemory, 0, 0);
    memoryCtx.globalAlpha = mirrorClarity;
    memoryCtx.drawImage(sharpMemory, 0, 0);
    memoryCtx.restore();

    // Subtle painted antique mercury glass haze over still-defocused clues
    if (hasPaintedGlass) {
      memoryCtx.save();
      memoryCtx.globalAlpha = (1 - mirrorClarity) * 0.24;
      memoryCtx.drawImage(paintedGlass, 0, 0);
      memoryCtx.restore();
    }

    memoryCtx.save();
    memoryCtx.save();
    memoryCtx.translate(MIRROR_W * 0.5, MIRROR_H * 0.5);
    memoryCtx.scale(MIRROR_W * 0.5, MIRROR_H * 0.5);
    const borderPatina = memoryCtx.createRadialGradient(0, 0, 0.56, 0, 0, 1.03);
    borderPatina.addColorStop(0, "#0b100e00");
    borderPatina.addColorStop(0.75, "#0d131144");
    borderPatina.addColorStop(1, "#060908cc");
    memoryCtx.fillStyle = borderPatina;
    memoryCtx.fillRect(-1, -1, 2, 2);
    memoryCtx.restore();

    const sheen = memoryCtx.createLinearGradient(0, 0, MIRROR_W, MIRROR_H * 0.72);
    sheen.addColorStop(0.28, "#b7c8c200");
    sheen.addColorStop(0.45, "#d8e6e012");
    sheen.addColorStop(0.56, "#b7c8c200");
    memoryCtx.fillStyle = sheen;
    memoryCtx.fillRect(0, 0, MIRROR_W, MIRROR_H);
    memoryCtx.restore();
    if (reducedMotion) return;
    memoryCtx.save();
    memoryCtx.globalCompositeOperation = "screen";
    memoryCtx.fillStyle = "#d7e3df";
    for (let i = 0; i < 16; i++) {
      const x = (0.14 + ((i * 0.131 + time * 0.004) % 0.30)) * MIRROR_W;
      const y = (0.14 + ((i * 0.071 + time * 0.022) % 0.30)) * MIRROR_H;
      memoryCtx.globalAlpha = mirrorClarity * (0.08 + (i % 3) * 0.035);
      memoryCtx.fillRect(x, y, 0.8, 1.6);
    }
    glow(0.041 * MIRROR_W, 0.627 * MIRROR_H, 22, "#d2a15d", mirrorClarity * (0.085 + Math.sin(time * 3.7) * 0.025));
    glow(0.963 * MIRROR_W, 0.585 * MIRROR_H, 24, "#c89653", mirrorClarity * (0.075 + Math.sin(time * 2.3) * 0.02));
    memoryCtx.globalAlpha = mirrorClarity * Math.max(0, Math.sin(time * 0.85)) * 0.16;
    memoryCtx.strokeStyle = "#c4d6db";
    memoryCtx.lineWidth = 0.7;
    memoryCtx.beginPath();
    memoryCtx.ellipse(0.830 * MIRROR_W, 0.663 * MIRROR_H, 6 + Math.sin(time) * 1.4, 1.3, 0, 0, Math.PI * 2);
    memoryCtx.stroke();
    glow(0.492 * MIRROR_W, 0.386 * MIRROR_H, 5, "#e9c078", mirrorClarity * (0.15 + Math.sin(time * 1.6) * 0.08));
    memoryCtx.restore();
  }

  function animate(now: number): void {
    const dt = Math.min(64, now - lastFrame) / 1000;
    lastFrame = now;
    for (let i = 0; i < 4; i++) {
      if (reducedMotion) positions[i] = targets[i]!;
      else {
        velocities[i]! += (targets[i]! - positions[i]!) * 125 * dt;
        velocities[i]! *= Math.exp(-19 * dt);
        positions[i]! += velocities[i]! * dt;
      }
      litGears[i]! *= Math.exp(-dt * 3);
    }
    const matchedCount = dials.filter((value, i) => value === TARGET_WARDROBE_DIALS[i]).length;
    const clarityTarget = matchedCount === 4 ? 1 : matchedCount === 3 ? 0.26 : 0;
    const latchTarget = matchedCount === 4 ? 1 : 0;
    const blend = reducedMotion ? 1 : 1 - Math.exp(-dt * 7);
    mirrorClarity += (clarityTarget - mirrorClarity) * blend;
    latchProgress += (latchTarget - latchProgress) * blend;
    drawBrass();
    drawMemory(now / 1000);
    raf = requestAnimationFrame(animate);
  }

  function closeNote(): void {
    note.close();
    pocket.focus({ preventScroll: true });
  }
  pocket.addEventListener("click", () => {
    note.showModal();
    noteClose.focus({ preventScroll: true });
  });
  noteClose.addEventListener("click", closeNote);
  note.addEventListener("click", event => { if (event.target === note) closeNote(); });
  note.addEventListener("cancel", event => { event.preventDefault(); closeNote(); });
  details.addEventListener("click", () => {
    help.hidden = !help.hidden;
    details.setAttribute("aria-expanded", String(!help.hidden));
  });
  key.addEventListener("click", () => {
    key.disabled = true;
    destroy();
    onSolved();
  });

  function destroy(): void {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(enterTimer);
    window.clearTimeout(leaveTimer);
    window.clearTimeout(pauseTimer);
    window.clearTimeout(slideTimer);
    document.removeEventListener("keydown", onKeyDown, true);
    memoryImage.onload = null;
    stageImage.onload = null;
    symbolsImage.onload = null;
    if (note.open) note.close();
    if (audio) void audio.close().catch(() => {});
    delete shell.dataset.wardrobeStage;
    stage.remove();
  }

  function finishClose(): void {
    if (closed || leaving) return;
    if (reducedMotion) {
      destroy();
      onClose();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
      return;
    }
    leaving = true;
    window.clearTimeout(enterTimer);
    shell.dataset.wardrobeStage = "leaving";
    leaveTimer = window.setTimeout(() => {
      destroy();
      onClose();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    }, 440);
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (note.open) closeNote(); else finishClose();
      return;
    }
    // 拦截原场景的翻页、数字选项与 H 键；舞台按钮保留原生 Tab / 空格激活。
    const sceneKey = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", " ", "h", "H"].includes(event.key) || /^[1-9]$/.test(event.key);
    if (!sceneKey) return;
    event.stopImmediatePropagation();
    const target = event.target;
    if (target instanceof HTMLButtonElement && target.classList.contains("wm-dial-zone") && !target.disabled
      && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      turn(Number(target.dataset.dial), event.key === "ArrowUp" ? -1 : 1);
    } else if (event.key.startsWith("Arrow") || (event.key === " " && !(target instanceof HTMLButtonElement))) {
      event.preventDefault();
    }
  }

  stage.addEventListener("click", event => { event.stopPropagation(); });
  back.addEventListener("click", finishClose);
  document.addEventListener("keydown", onKeyDown, true);
  frame.append(stage);
  if (!reducedMotion) {
    enterTimer = window.setTimeout(() => {
      if (!closed && !leaving) shell.dataset.wardrobeStage = "active";
    }, 720);
  }
  updateDialLabels();
  status.textContent = "老银镜蒙灰，左面旧大衣衣兜微微鼓起。";
  wipe.focus({ preventScroll: true });
  raf = requestAnimationFrame(animate);
  if (isWardrobeMirrorSolved(dials)) lowerMirror();
  return { destroy };
}
