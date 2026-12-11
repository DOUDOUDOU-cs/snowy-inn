import "./receptionCabinet.css";

export interface CabinetStageHandle { destroy: () => void; }
export interface DrawerStageHandle { destroy: () => void; }
export interface BehindDeskStageHandle { destroy: () => void; }

interface BehindDeskOptions {
  time: "night" | "morning";
  canOpenRegistry: boolean;
  canSearchDrawer: boolean;
  alreadyHasLedger: boolean;
  canInspectCabinet: boolean;
  alreadyHasPhoto: boolean;
  canSitBehindDesk: boolean;
  onOpenRegistry: () => void;
  onOpenDrawer: () => void;
  onOpenCabinet: () => void;
  onSitBehindDesk: () => void;
  onClose: () => void;
}

interface CabinetOptions {
  hasBronzeKey: boolean;
  alreadyHasPhoto: boolean;
  startWithKeyInserted?: boolean;
  onTakePhoto: () => void;
  onClose: () => void;
}

interface DrawerOptions {
  onTakeLedger: () => void;
  onClose: () => void;
}

function mountReceptionStage(shell: HTMLElement, frame: HTMLElement, kind: "cabinet" | "drawer" | "behind-desk", onClose: () => void) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const datasetKey = kind === "cabinet" ? "cabinetStage" : kind === "drawer" ? "drawerStage" : "behindDeskStage";
  const previousFocus = document.activeElement;
  const hud = shell.querySelector<HTMLElement>(".scene-hud")!;
  const hudWasInert = hud.inert;
  hud.inert = true;
  shell.dataset[datasetKey] = reducedMotion ? "active" : "entering";
  const stage = document.createElement("section");
  stage.className = `reception-stage rc-${kind}`;
  stage.setAttribute("role", "dialog");
  stage.setAttribute("aria-modal", "true");
  stage.setAttribute("aria-label", kind === "cabinet" ? "前台的旧橡木锁柜" : kind === "drawer" ? "前台的旧橡木抽屉" : "旅馆前台柜台后");
  const backLabel = kind === "cabinet" ? "退回柜台后" : kind === "drawer" ? "合上抽屉" : "退回大厅";
  stage.innerHTML = `
    <div class="rc-contents"></div>
    <p class="rc-whisper" role="status" aria-live="polite"></p>
    <button class="scene-edge rc-back" type="button" aria-label="${backLabel}">
      <svg class="scene-edge-icon" viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="18.5" fill="#100d09c4" stroke="#debe86" stroke-opacity=".62" stroke-width="1.3"/>
        <circle cx="22" cy="22" r="14.5" fill="none" stroke="#debe86" stroke-opacity=".28"/>
        <path d="M29.5 22H14.5L20.5 16M14.5 22L20.5 28" fill="none" stroke="#f4dfb6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg><span class="scene-edge-label" aria-hidden="true">${backLabel}</span>
    </button>`;
  const content = stage.querySelector<HTMLElement>(".rc-contents")!;
  const status = stage.querySelector<HTMLElement>(".rc-whisper")!;
  const back = stage.querySelector<HTMLButtonElement>(".rc-back")!;
  const events = new AbortController();
  const timers = new Set<number>();
  let audio: AudioContext | undefined;
  let leaving = false;
  let destroyed = false;

  function later(action: () => void, delay: number): void {
    const timer = window.setTimeout(() => { timers.delete(timer); action(); }, delay);
    timers.add(timer);
  }

  function sound(kind: "locked" | "latch" | "rustle"): void {
    audio ??= new AudioContext();
    void audio.resume();
    const gain = audio.createGain();
    const now = audio.currentTime;
    const duration = kind === "rustle" ? .28 : .14;
    gain.gain.setValueAtTime(kind === "latch" ? .055 : .035, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    gain.connect(audio.destination);
    if (kind === "rustle") {
      const noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
      const samples = noise.getChannelData(0);
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1400;
      source.buffer = noise;
      source.connect(filter).connect(gain);
      source.start();
    } else {
      const oscillator = audio.createOscillator();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(kind === "latch" ? 1900 : 115, now);
      oscillator.frequency.exponentialRampToValueAtTime(kind === "latch" ? 620 : 55, now + duration);
      oscillator.connect(gain);
      oscillator.start();
      oscillator.stop(now + duration);
    }
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    events.abort();
    timers.forEach(timer => window.clearTimeout(timer));
    timers.clear();
    if (audio) void audio.close();
    delete shell.dataset[datasetKey];
    hud.inert = hudWasInert;
    stage.remove();
  }

  function close(): void {
    if (leaving) return;
    leaving = true;
    timers.forEach(timer => window.clearTimeout(timer));
    timers.clear();
    stage.inert = true;
    shell.dataset[datasetKey] = "leaving";
    const finish = () => {
      destroy();
      onClose();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
    if (reducedMotion) finish(); else later(finish, 380);
  }

  document.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    event.stopImmediatePropagation();
    if (leaving) { event.preventDefault(); return; }
    if (event.key === "Escape") { event.preventDefault(); close(); }
    else if (event.key === "Tab") {
      const controls = [...stage.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")].filter(button => !button.hidden);
      const index = controls.indexOf(document.activeElement as HTMLButtonElement);
      event.preventDefault();
      controls[(index + (event.shiftKey ? controls.length - 1 : 1)) % controls.length]!.focus({ preventScroll: true });
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.click();
    } else if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      if (event.key === "ArrowRight" && document.activeElement instanceof HTMLButtonElement
        && document.activeElement.classList.contains("rc-lock")) document.activeElement.click();
    }
  }, { capture: true, signal: events.signal });
  stage.addEventListener("click", event => event.stopPropagation(), { signal: events.signal });
  back.addEventListener("click", close, { signal: events.signal });
  frame.append(stage);
  if (!reducedMotion) later(() => { shell.dataset[datasetKey] = "active"; }, 580);
  return { stage, content, status, back, signal: events.signal, reducedMotion, later, sound, destroy };
}

export function openReceptionCabinet(shell: HTMLElement, frame: HTMLElement, options: CabinetOptions): CabinetStageHandle {
  const view = mountReceptionStage(shell, frame, "cabinet", options.onClose);
  const { stage, content, status, signal, reducedMotion, later, sound, destroy } = view;
  let mode: "locked" | "inserted" | "turning" | "open" = options.alreadyHasPhoto ? "open"
    : options.startWithKeyInserted && options.hasBronzeKey ? "inserted" : "locked";
  content.innerHTML = `
    <img class="rc-bg" src="/ui/cabinet-closed.webp" alt="雕花深橡木柜门上的暗铜锁孔" draggable="false" />
    <img class="rc-bg rc-open-bg" src="/ui/cabinet-open.webp" alt="敞开的橡木柜里叠放着陈旧衣物" draggable="false" />
    <button class="rc-lock" type="button"><img class="rc-key" src="/ui/desk-key-bronze.webp" alt="" draggable="false" /></button>
    <button class="rc-photo rc-object" type="button" disabled aria-label="取出旧合影"><img src="/ui/desk-photo.webp" alt="" draggable="false" /></button>
    <button class="rc-clothes" type="button" aria-label="翻开叠好的衣物"></button>`;
  const lock = content.querySelector<HTMLButtonElement>(".rc-lock")!;
  const photo = content.querySelector<HTMLButtonElement>(".rc-photo")!;
  const clothes = content.querySelector<HTMLButtonElement>(".rc-clothes")!;
  stage.dataset.lock = mode;
  photo.hidden = options.alreadyHasPhoto;
  clothes.hidden = mode !== "open" || options.alreadyHasPhoto;
  lock.hidden = mode === "open";
  lock.setAttribute("aria-label", mode === "inserted" ? "顺时针拧开锁芯" : "查看锁孔，插入古铜色钥匙");
  status.textContent = options.alreadyHasPhoto ? "下层柜门还敞着，里面只剩几件叠好的衣物。"
    : mode === "inserted" ? "顺时针拖转钥匙，或按回车 / → 拧开锁芯"
    : options.hasBronzeKey ? "点击锁孔插入古铜色钥匙" : "柜门紧闭，中央的铜锁已经磨得发亮。";

  function turnKey(): void {
    if (mode !== "inserted") return;
    mode = "turning";
    stage.dataset.lock = mode;
    lock.disabled = true;
    lock.style.setProperty("--key-turn", "90deg");
    const latch = () => {
      sound("latch");
      status.textContent = "锁舌轻弹，柜门松开了。";
      later(() => {
        mode = "open";
        stage.dataset.lock = mode;
        lock.hidden = true;
        clothes.hidden = false;
        clothes.focus({ preventScroll: true });
      }, reducedMotion ? 0 : 420);
    };
    if (reducedMotion) latch(); else later(latch, 288);
  }

  lock.addEventListener("click", () => {
    if (mode === "inserted") { turnKey(); return; }
    if (!options.hasBronzeKey) {
      stage.classList.remove("is-rattling");
      void stage.offsetWidth;
      stage.classList.add("is-rattling");
      sound("locked");
      status.textContent = "锁孔很小，客房钥匙插不进去。也许别处还藏着另一把钥匙。";
      return;
    }
    mode = "inserted";
    stage.dataset.lock = mode;
    lock.setAttribute("aria-label", "顺时针拧开锁芯");
    status.textContent = "顺时针拖转钥匙，或按回车 / → 拧开锁芯";
    sound("latch");
  }, { signal });
  let drag: { pointerId: number; x: number; y: number; centerX: number; centerY: number; angle: number } | null = null;
  lock.addEventListener("pointerdown", event => {
    if (mode !== "inserted" || event.button !== 0) return;
    const bounds = lock.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, centerX, centerY,
      angle: Math.atan2(event.clientY - centerY, event.clientX - centerX) };
    lock.setPointerCapture(event.pointerId);
  }, { signal });
  lock.addEventListener("pointermove", event => {
    if (!drag || drag.pointerId !== event.pointerId || mode !== "inserted") return;
    const angle = Math.atan2(event.clientY - drag.centerY, event.clientX - drag.centerX);
    const clockwise = Math.atan2(Math.sin(angle - drag.angle), Math.cos(angle - drag.angle)) * 180 / Math.PI;
    if (clockwise >= 72 || event.clientX - drag.x >= 42 || event.clientY - drag.y >= 42) {
      drag = null;
      turnKey();
    }
  }, { signal });
  lock.addEventListener("pointerup", () => { drag = null; }, { signal });
  lock.addEventListener("pointercancel", () => { drag = null; }, { signal });
  clothes.addEventListener("click", () => {
    clothes.disabled = true;
    stage.classList.add("is-uncovered");
    sound("rustle");
    photo.disabled = false;
    status.textContent = "叠好的衣物下压着一张旧合影。";
    photo.focus({ preventScroll: true });
  }, { signal });
  photo.addEventListener("click", () => { destroy(); options.onTakePhoto(); }, { signal });
  (lock.hidden ? view.back : lock).focus({ preventScroll: true });
  return { destroy };
}

export function openReceptionDrawer(shell: HTMLElement, frame: HTMLElement, options: DrawerOptions): DrawerStageHandle {
  const { content, status, signal, sound, destroy } = mountReceptionStage(shell, frame, "drawer", options.onClose);
  content.innerHTML = `
    <img class="rc-bg" src="/ui/desk-drawer.webp" alt="拉开的旧橡木抽屉，边缘散放着旧纸和封蜡" draggable="false" />
    <div class="rc-drawer-well">
      <button class="rc-ledger rc-object" type="button" disabled aria-label="取出旧账本"><img src="/ui/desk-ledger-closed.webp" alt="" draggable="false" /></button>
      <button class="rc-paper rc-paper-left" type="button" aria-label="拨开左边的旧收据"><img src="/ui/desk-receipt-left.webp" alt="" draggable="false" /></button>
      <button class="rc-paper rc-paper-right" type="button" aria-label="拨开右边的旧收据"><img src="/ui/desk-receipt-right.webp" alt="" draggable="false" /></button>
    </div>`;
  const ledger = content.querySelector<HTMLButtonElement>(".rc-ledger")!;
  const papers = [...content.querySelectorAll<HTMLButtonElement>(".rc-paper")];
  let cleared = 0;
  status.textContent = "几张发黄的收据叠在抽屉中央。试着把它们拨开。";
  for (const paper of papers) {
    const slide = (): void => {
      paper.disabled = true;
      paper.classList.add("is-moved");
      sound("rustle");
      cleared += 1;
      if (cleared === 2) {
        ledger.disabled = false;
        status.textContent = "杂纸下面压着一本深色皮面的旧账本。";
        ledger.focus({ preventScroll: true });
      } else {
        status.textContent = "纸角滑到一旁，下面还有一张旧收据。";
        papers.find(candidate => !candidate.disabled)!.focus({ preventScroll: true });
      }
    };
    let drag: { pointerId: number; x: number; y: number } | null = null;
    paper.addEventListener("click", slide, { signal });
    paper.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      paper.setPointerCapture(event.pointerId);
    }, { signal });
    paper.addEventListener("pointermove", event => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 42) {
        drag = null;
        slide();
      }
    }, { signal });
    paper.addEventListener("pointerup", () => { drag = null; }, { signal });
    paper.addEventListener("pointercancel", () => { drag = null; }, { signal });
  }
  ledger.addEventListener("click", () => { destroy(); options.onTakeLedger(); }, { signal });
  papers[0]!.focus({ preventScroll: true });
  return { destroy };
}

export function openReceptionBehindDesk(shell: HTMLElement, frame: HTMLElement, options: BehindDeskOptions): BehindDeskStageHandle {
  const { content, status, back, signal, destroy } = mountReceptionStage(shell, frame, "behind-desk", options.onClose);
  const bgSrc = options.time === "morning" ? "/ui/behind-desk-morning.webp" : "/ui/behind-desk-night.webp";
  content.innerHTML = `
    <img class="rc-bg" src="${bgSrc}" alt="站在空荡的旅馆前台柜台后，台面摊着登记簿，内侧可见木抽屉、下方锁柜与一旁空椅。" draggable="false" />
    <button class="rc-bd-spot rc-bd-registry" type="button" ${options.canOpenRegistry ? "" : "hidden"} aria-label="翻看台面上的登记簿">
      <span class="rc-bd-label">摊开的登记簿</span>
    </button>
    <button class="rc-bd-spot rc-bd-drawer" type="button" ${options.canSearchDrawer || options.alreadyHasLedger ? "" : "hidden"} aria-label="${options.alreadyHasLedger ? "查看已翻过的木抽屉" : "拉开台面内侧的木抽屉"}">
      <span class="rc-bd-label">${options.alreadyHasLedger ? "空木抽屉" : "微掩的木抽屉"}</span>
    </button>
    <button class="rc-bd-spot rc-bd-cabinet" type="button" ${options.canInspectCabinet ? "" : "hidden"} aria-label="${options.alreadyHasPhoto ? "查看敞开的木柜" : "查看抽屉下方的带锁木柜"}">
      <span class="rc-bd-label">${options.alreadyHasPhoto ? "敞开的木柜" : "带铜锁的木柜"}</span>
    </button>
    <button class="rc-bd-spot rc-bd-chair" type="button" ${options.canSitBehindDesk ? "" : "hidden"} aria-label="走近柜台后的空木椅">
      <span class="rc-bd-label">柜台后的空椅</span>
    </button>`;
  const registryBtn = content.querySelector<HTMLButtonElement>(".rc-bd-registry")!;
  const drawerBtn = content.querySelector<HTMLButtonElement>(".rc-bd-drawer")!;
  const cabinetBtn = content.querySelector<HTMLButtonElement>(".rc-bd-cabinet")!;
  const chairBtn = content.querySelector<HTMLButtonElement>(".rc-bd-chair")!;
  status.textContent = options.canSitBehindDesk
    ? "柜台后空着。登记簿、抽屉和那把木椅各自留在原位，像是在等你站回这里。"
    : "你绕到了空无一人的柜台后。台面摊着登记簿，内侧木板下还留着抽屉与一道带锁的小柜。";

  registryBtn.addEventListener("click", () => { destroy(); options.onOpenRegistry(); }, { signal });
  drawerBtn.addEventListener("click", () => {
    if (options.alreadyHasLedger || !options.canSearchDrawer) {
      status.textContent = "抽屉里只剩几张泛黄的旧收据，旧账本已经收进了行囊。";
      return;
    }
    destroy();
    options.onOpenDrawer();
  }, { signal });
  cabinetBtn.addEventListener("click", () => { destroy(); options.onOpenCabinet(); }, { signal });
  chairBtn.addEventListener("click", () => { destroy(); options.onSitBehindDesk(); }, { signal });
  (options.canOpenRegistry ? registryBtn : back).focus({ preventScroll: true });
  return { destroy };
}
