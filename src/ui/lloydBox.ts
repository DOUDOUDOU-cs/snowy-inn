import { LLOYD_DIRECTIONS, LLOYD_SLOTS, isLloydBoxSolved, type LloydBoxDials } from "../game/lloydBox.ts";
import "./lloydBox.css";

export interface LloydBoxStageHandle { destroy: () => void; }
export interface LloydBoxOptions {
  initialDials: LloydBoxDials;
  alreadyHasWedge: boolean;
  mapSeen: boolean;
  isMuted: () => boolean;
  onTurn: (slotIndex: number, delta: 1 | -1) => { dials: LloydBoxDials; warning?: string };
  onTakeWedge: () => void;
  onClose: () => void;
}
const W = 1536, H = 1024, QUARTER = Math.PI / 2;
const CENTERS = [[707, 513], [883, 513], [1063, 515], [1247, 513]] as const;
const LABELS = LLOYD_SLOTS.map((slot, i) => i === 2 ? "爱德华与艾米莉之家" : slot.label);

export function openLloydBoxStage(shell: HTMLElement, frame: HTMLElement, options: LloydBoxOptions): LloydBoxStageHandle {
  const previousFocus = document.activeElement;
  const background = Array.from(shell.querySelectorAll<HTMLElement>("#app, .scene-hotspots, .scene-text, .scene-edges"))
    .map(element => ({ element, inert: element.inert }));
  background.forEach(({ element }) => { element.inert = true; });
  shell.dataset.lloydStage = "active";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let dials = options.initialDials;
  let solved = options.alreadyHasWedge || isLloydBoxSolved(dials);
  let opened = solved, unlockScheduled = solved;
  let pickupReady = solved && !options.alreadyHasWedge;
  let destroyed = false, raf = 0, lastFrame = performance.now();
  let audio: AudioContext | null = null;
  const timers = new Set<number>();
  const angles = dials.map(value => value * QUARTER), targets = [...angles];
  const velocities = [0, 0, 0, 0], glows = [0, 0, 0, 0];
  let hovered = -1, focused = -1;
  const stage = document.createElement("section");
  stage.className = "lb-stage";
  stage.classList.toggle("is-open", opened);
  stage.setAttribute("role", "dialog");
  stage.setAttribute("aria-modal", "true");
  stage.setAttribute("aria-label", "劳埃德的核桃木方位暗匣");
  stage.innerHTML = `
    <img class="lb-stage-bg lb-closed-bg" src="/ui/lloyd-box-closed.webp" alt="烛光下的核桃木暗匣，黄铜锁带嵌着四枚圆形铜槽，左侧桌面铺着旧村草图" draggable="false" />
    <img class="lb-stage-bg lb-open-bg" src="/ui/lloyd-box-open.webp" alt="掀开重木盖的暗匣，暗红绒布内膛露在烛光下" draggable="false" />
    <canvas class="lb-brass-canvas" width="1536" height="1024" aria-hidden="true"></canvas>
    <div class="lb-dial-controls" role="group" aria-label="四枚旧村方位罗盘锁">
      ${CENTERS.map(([x, y], i) => `<button class="lb-dial" type="button" role="spinbutton" style="left:${(x - 58) / W * 100}%;top:${(y - 58) / H * 100}%;" aria-valuemin="0" aria-valuemax="3" aria-label="${LABELS[i]}"></button>`).join("")}
    </div>
    <button class="lb-map-hit" type="button" aria-label="展开旧村草图细看" aria-haspopup="dialog"><span>展开旧村草图细看</span></button>
    <button class="lb-wedge-btn" type="button" hidden disabled aria-label="拾起锻铁门楔"><img src="/ui/desk-door-wedge.webp" alt="暗红绒布上的锻铁门楔" draggable="false" /><span>拾起锻铁门楔</span></button>
    <aside class="lb-whisper-bar"><p class="lb-status" role="status" aria-live="polite"></p><p class="lb-warning" role="status" hidden></p></aside>
    <button class="scene-edge lb-back-curio" type="button" aria-label="离开暗匣" title="离开暗匣">
      <svg class="scene-edge-icon" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18.5" fill="#100d09c4" stroke="#debe86" stroke-opacity=".62" stroke-width="1.3"/><circle cx="22" cy="22" r="14.5" fill="none" stroke="#debe86" stroke-opacity=".28" stroke-width=".9"/><path d="M29.5 22H14.5M14.5 22L20.5 16M14.5 22L20.5 28" fill="none" stroke="#f4dfb6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="scene-edge-label" aria-hidden="true">离开暗匣</span>
    </button>
    <dialog class="lb-map-dialog" aria-label="劳埃德的旧村手绘草图"><img src="/ui/lloyd-village-map.webp" alt="旧村羊皮草图，标着北与四处地标，罗盘、路牌、野猪招牌、缺柱石屋和酒渍可辨" draggable="false" /><p>“莫顺着旅馆转，按旧村原位归扣。”</p><button class="lb-map-close" type="button">收起草图</button></dialog>`;
  const brass = stage.querySelector<HTMLCanvasElement>(".lb-brass-canvas")!.getContext("2d")!;
  const status = stage.querySelector<HTMLElement>(".lb-status")!;
  const warning = stage.querySelector<HTMLElement>(".lb-warning")!;
  const back = stage.querySelector<HTMLButtonElement>(".lb-back-curio")!;
  const wedge = stage.querySelector<HTMLButtonElement>(".lb-wedge-btn")!;
  const dialButtons = Array.from(stage.querySelectorAll<HTMLButtonElement>(".lb-dial"));
  const mapHit = stage.querySelector<HTMLButtonElement>(".lb-map-hit")!;
  const map = stage.querySelector<HTMLDialogElement>(".lb-map-dialog")!;
  const mapClose = stage.querySelector<HTMLButtonElement>(".lb-map-close")!;
  let bronzePattern: CanvasPattern | null = null;
  const texture = new Image();
  texture.onload = () => {
    const aged = document.createElement("canvas");
    aged.width = W; aged.height = H;
    const ink = aged.getContext("2d")!;
    ink.filter = "saturate(0.52) brightness(0.72) contrast(1.14) sepia(0.24)";
    ink.drawImage(texture, 0, 0);
    ink.filter = "none";
    ink.fillStyle = "rgba(26,16,7,.16)"; ink.fillRect(0, 0, W, H);
    const patch = document.createElement("canvas");
    patch.width = 96; patch.height = 96;
    patch.getContext("2d")!.drawImage(aged, 448, 448, 96, 96, 0, 0, 96, 96);
    bronzePattern = brass.createPattern(patch, "repeat");
  };
  texture.src = "/ui/wardrobe-brass-symbols.webp";
  function later(action: () => void, delay: number): void {
    const timer = window.setTimeout(() => { timers.delete(timer); action(); }, delay);
    timers.add(timer);
  }
  function sound(kind: "turn" | "latch" | "lid"): void {
    if (options.isMuted()) return;
    if (!audio) audio = new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    const now = audio.currentTime;
    const duration = kind === "lid" ? .35 : kind === "latch" ? .22 : .09;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(kind === "lid" ? .13 : .045, now + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    gain.connect(audio.destination);
    if (kind === "lid") {
      const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audio.sampleRate * .09));
      const wood = audio.createBufferSource(), body = audio.createBiquadFilter();
      wood.buffer = buffer; body.type = "lowpass"; body.frequency.value = 380;
      wood.connect(body).connect(gain); wood.start(now);
      wood.onended = () => { wood.disconnect(); body.disconnect(); gain.disconnect(); };
    } else {
      const click = audio.createOscillator(); click.type = "triangle";
      click.frequency.setValueAtTime(kind === "latch" ? 1150 : 540, now);
      click.frequency.exponentialRampToValueAtTime(kind === "latch" ? 290 : 170, now + duration);
      click.connect(gain); click.start(now); click.stop(now + duration);
      click.onended = () => { click.disconnect(); gain.disconnect(); };
    }
  }
  function describe(index: number): void {
    status.textContent = `${LABELS[index]} · 指针朝${LLOYD_DIRECTIONS[dials[index]!]}`;
  }
  function syncControls(): void {
    dialButtons.forEach((button, i) => {
      button.disabled = solved;
      button.setAttribute("aria-valuenow", String(dials[i]));
      button.setAttribute("aria-valuetext", LLOYD_DIRECTIONS[dials[i]!]!);
    });
  }
  function turn(index: number, delta: 1 | -1): void {
    if (solved || destroyed) return;
    const previous = dials[index], result = options.onTurn(index, delta);
    dials = result.dials;
    if (dials[index] !== previous) { targets[index]! += delta * QUARTER; glows[index] = 1; sound("turn"); }
    warning.hidden = !result.warning; warning.textContent = result.warning || "";
    describe(index);
    solved = isLloydBoxSolved(dials);
    syncControls();
    if (solved) {
      status.textContent = "四枚铜针渐渐落稳，锁带深处传来一声轻响。";
      if (!map.open) back.focus({ preventScroll: true });
    }
  }
  function openLid(): void {
    opened = true;
    stage.classList.add("is-open");
    sound("lid");
    status.textContent = "重木盖缓缓掀开，暗红绒布里躺着一枚带环铁楔。";
    later(() => {
      pickupReady = true;
      wedge.hidden = false; wedge.disabled = false;
      if (!map.open) wedge.focus({ preventScroll: true });
    }, reducedMotion ? 0 : 700);
  }
  function drawCompass(index: number): void {
    const [cx, cy] = CENTERS[index]!;
    const light = solved ? .65 : Math.max(glows[index]!, hovered === index || focused === index ? .7 : 0);
    brass.save(); brass.translate(cx, cy);
    // 铭牌和指针都使用衣柜刻轮的氧化铜纹理；标牌压在锁带上方木面。
    brass.fillStyle = bronzePattern ?? "#47371f";
    brass.shadowColor = "#080503"; brass.shadowBlur = 4; brass.shadowOffsetY = 3;
    brass.beginPath(); brass.roundRect(-75, 364 - cy - 15, 150, 30, 2); brass.fill();
    brass.shadowBlur = 0; brass.shadowOffsetY = 0;
    brass.strokeStyle = "#96784a55"; brass.lineWidth = .8; brass.stroke();
    for (const x of [-68, 68]) {
      brass.beginPath(); brass.arc(x, 364 - cy, 1.8, 0, Math.PI * 2);
      brass.fillStyle = "#171009"; brass.fill();
    }
    brass.font = '13px "KaiTi", "STKaiti", "SimSun", serif';
    brass.textAlign = "center"; brass.textBaseline = "middle";
    brass.fillStyle = "#120c07"; brass.fillText(LABELS[index]!, .5, 364 - cy + 1, 128);
    brass.fillStyle = "#b397628f"; brass.fillText(LABELS[index]!, 0, 364 - cy, 128);
    brass.shadowColor = "#050302e6"; brass.shadowBlur = 6; brass.shadowOffsetY = 3;
    brass.fillStyle = bronzePattern ?? "#42331e";
    brass.beginPath(); brass.arc(0, 0, 54, 0, Math.PI * 2); brass.fill();
    brass.shadowBlur = 0; brass.shadowOffsetY = 0;
    const bowl = brass.createRadialGradient(-15, -20, 2, 0, 0, 55);
    bowl.addColorStop(0, "#89704445"); bowl.addColorStop(.58, "#21190c88"); bowl.addColorStop(.87, "#0a0805d9"); bowl.addColorStop(1, "#9b81515c");
    brass.fillStyle = bowl; brass.fill();
    brass.strokeStyle = `rgba(178,145,83,${.25 + light * .4})`;
    brass.lineWidth = 1.3; brass.stroke();
    brass.beginPath(); brass.arc(0, 0, 48, 0, Math.PI * 2);
    brass.strokeStyle = "#a28a543e"; brass.lineWidth = .8; brass.stroke();
    for (let tick = 0; tick < 12; tick++) {
      const angle = tick * Math.PI / 6 - QUARTER, cardinal = tick % 3 === 0;
      brass.beginPath();
      brass.moveTo(Math.cos(angle) * (cardinal ? 35 : 40), Math.sin(angle) * (cardinal ? 35 : 40));
      brass.lineTo(Math.cos(angle) * 45, Math.sin(angle) * 45);
      brass.strokeStyle = cardinal ? "#c2a369a6" : "#79613b8c";
      brass.lineWidth = cardinal ? 1.5 : .8; brass.stroke();
    }
    brass.beginPath(); brass.moveTo(-3, -37); brass.lineTo(0, -44); brass.lineTo(3, -37);
    brass.strokeStyle = "#c6ab7399"; brass.lineWidth = .9; brass.stroke();
    brass.save(); brass.rotate(angles[index]!);
    brass.shadowColor = light ? "#c59d4a65" : "#030201";
    brass.shadowBlur = 3 + light * 6; brass.shadowOffsetY = 2;
    brass.beginPath(); brass.moveTo(0, -33); brass.lineTo(8, 5); brass.lineTo(0, 23); brass.lineTo(-8, 5); brass.closePath();
    brass.fillStyle = bronzePattern ?? "#806239"; brass.fill();
    brass.shadowBlur = 0; brass.shadowOffsetY = 0;
    const needle = brass.createLinearGradient(-8, 0, 8, 0);
    needle.addColorStop(0, "#1c130bcc"); needle.addColorStop(.46, `rgba(196,160,96,${.65 + light * .2})`);
    needle.addColorStop(.54, "#71532b77"); needle.addColorStop(1, "#1a120adb");
    brass.fillStyle = needle; brass.fill();
    brass.strokeStyle = "#b8995e78"; brass.lineWidth = .8; brass.stroke(); brass.restore();
    const rivet = brass.createRadialGradient(-2, -3, .5, 0, 0, 7);
    rivet.addColorStop(0, "#c8af77"); rivet.addColorStop(.45, "#6c512e"); rivet.addColorStop(1, "#1a120a");
    brass.fillStyle = rivet; brass.beginPath(); brass.arc(0, 0, 6, 0, Math.PI * 2); brass.fill();
    brass.strokeStyle = "#100a06"; brass.beginPath(); brass.moveTo(-2, 1); brass.lineTo(2, -1); brass.stroke(); brass.restore();
  }
  function animate(now: number): void {
    const dt = Math.min((now - lastFrame) / 1000, .05); lastFrame = now;
    if (opened) return;
    raf = requestAnimationFrame(animate);
    if (document.hidden) return;
    for (let i = 0; i < 4; i++) {
      if (reducedMotion) { angles[i] = targets[i]!; velocities[i] = 0; }
      else {
        velocities[i]! += (targets[i]! - angles[i]!) * 125 * dt;
        velocities[i]! *= Math.exp(-19 * dt);
        angles[i]! += velocities[i]! * dt;
      }
      glows[i]! *= Math.exp(-3 * dt);
    }
    brass.clearRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) drawCompass(i);
    if (solved && !unlockScheduled && angles.every((angle, i) => Math.abs(angle - targets[i]!) < .005 && Math.abs(velocities[i]!) < .02)) {
      unlockScheduled = true; sound("latch"); later(openLid, reducedMotion ? 0 : 450);
    }
  }
  function closeMap(): void { map.close(); mapHit.focus({ preventScroll: true }); }
  dialButtons.forEach((button, i) => {
    button.addEventListener("click", () => turn(i, 1));
    button.addEventListener("contextmenu", event => { event.preventDefault(); event.stopPropagation(); turn(i, -1); });
    button.addEventListener("wheel", event => { event.preventDefault(); if (event.deltaY !== 0) turn(i, event.deltaY > 0 ? 1 : -1); }, { passive: false });
    button.addEventListener("pointerenter", () => { hovered = i; if (!solved) describe(i); });
    button.addEventListener("pointerleave", () => { hovered = -1; });
    button.addEventListener("focus", () => { focused = i; if (!solved) describe(i); });
    button.addEventListener("blur", () => { focused = -1; });
  });
  mapHit.addEventListener("click", () => { map.showModal(); mapClose.focus({ preventScroll: true }); });
  mapClose.addEventListener("click", closeMap);
  map.addEventListener("click", event => { if (event.target === map) closeMap(); });
  map.addEventListener("cancel", event => { event.preventDefault(); closeMap(); });
  wedge.addEventListener("click", () => { if (!pickupReady) return; wedge.disabled = true; destroy(); options.onTakeWedge(); });
  function onKeyDown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      event.preventDefault(); event.stopImmediatePropagation();
      if (map.open) closeMap(); else { destroy(); options.onClose(); }
      return;
    }
    if (map.open) { event.stopImmediatePropagation(); return; }
    if (event.key === "Tab") {
      const buttons = Array.from(stage.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"))
        .filter(button => !button.closest("[hidden], dialog:not([open])"));
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      event.preventDefault(); event.stopImmediatePropagation();
      buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]!.focus({ preventScroll: true });
      return;
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", " ", "h", "H"].includes(event.key) || /^[1-9]$/.test(event.key)) {
      event.stopImmediatePropagation();
      if (event.key.startsWith("Arrow")) {
        event.preventDefault(); const index = dialButtons.indexOf(event.target as HTMLButtonElement);
        if (index !== -1) turn(index, event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1);
      } else if ((event.key !== "Enter" && event.key !== " ")
        || (event.key === " " && !(event.target instanceof HTMLButtonElement))) event.preventDefault();
    }
  }
  function destroy(): void {
    if (destroyed) return;
    destroyed = true; cancelAnimationFrame(raf);
    timers.forEach(timer => window.clearTimeout(timer)); texture.onload = null;
    document.removeEventListener("keydown", onKeyDown, true);
    if (map.open) map.close();
    if (audio) void audio.close();
    stage.remove(); delete shell.dataset.lloydStage;
    background.forEach(({ element, inert }) => { element.inert = inert; });
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
  }
  stage.addEventListener("click", event => event.stopPropagation());
  back.addEventListener("click", () => { destroy(); options.onClose(); });
  document.addEventListener("keydown", onKeyDown, true);
  frame.append(stage); syncControls();
  wedge.hidden = !pickupReady; wedge.disabled = !pickupReady;
  status.textContent = options.alreadyHasWedge ? "暗红绒布上只剩一道铁楔压痕。" : opened ? "暗匣已经打开，带环铁楔静静躺在绒布上。" : "核桃木里传来细小铜响，旧村的方位还留在草图上。";
  (pickupReady ? wedge : solved ? back : dialButtons[0]!).focus({ preventScroll: true });
  raf = requestAnimationFrame(animate);
  return { destroy };
}
