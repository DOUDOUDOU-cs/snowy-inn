import "./registryBook.css";

export interface RegistryStageHandle { destroy: () => void; }

interface RegistryBookOptions {
  day: number;
  checkedIn: boolean;
  checkoutHintSeen: boolean;
  mondExodusDone?: boolean;
  fusion: number;
  onStartCheckIn?: () => void;
  onCheckout?: () => void;
  onFarewellCheckout?: () => void;
  onClose: () => void;
}

function registryTable(rows: readonly (readonly string[])[], lastRow = ""): string {
  return `<table class="rb-table"><colgroup><col /><col /><col /><col /></colgroup>
    <thead><tr><th scope="col">住客</th><th scope="col">房号</th><th scope="col">入住</th><th scope="col">退房</th></tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map(value => `<td>${value}</td>`).join("")}<td></td></tr>`).join("")}${lastRow}</tbody></table>`;
}

export function openRegistryBook(shell: HTMLElement, frame: HTMLElement, options: RegistryBookOptions): RegistryStageHandle {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const previousFocus = document.activeElement;
  const hud = shell.querySelector<HTMLElement>(".scene-hud")!;
  const hudWasInert = hud.inert;
  hud.inert = true;
  shell.dataset.registryStage = reducedMotion ? "active" : "entering";
  const stage = document.createElement("section");
  stage.className = "registry-book-stage";
  stage.setAttribute("role", "dialog");
  stage.setAttribute("aria-modal", "true");
  stage.setAttribute("aria-label", "前台住客登记簿");

  const farewellMode = Boolean(options.mondExodusDone && options.onFarewellCheckout);
  const maySign = !farewellMode && options.checkedIn && options.checkoutHintSeen && Boolean(options.onCheckout);
  const signingEnabled = farewellMode || maySign;

  const playerRow = !options.checkedIn ? '<tr class="rb-player-row"><td></td><td></td><td></td><td></td></tr>'
    : `<tr class="rb-player-row"><td>你</td><td>二楼客房</td><td>雪夜（第 1 天）</td><td class="rb-sign-cell">${maySign
      ? '<canvas class="rb-signature rb-signature--player" width="360" height="220" aria-label="你的退房签名预览"></canvas>'
      : '<button class="rb-empty-checkout" type="button" aria-label="查看你的空白退房栏"></button>'}</td></tr>`;

  const farewellRows = `
    <tr class="rb-mond-row is-active-row"><td>蒙德</td><td>二楼客房</td><td>1682 · 初雪</td><td class="rb-sign-cell">
      <canvas class="rb-signature rb-signature--mond" width="360" height="220" aria-label="蒙德的退房签名预览"></canvas>
    </td></tr>
    <tr class="rb-player-row"><td>你</td><td>二楼客房</td><td>雪夜（第 1 天）</td><td class="rb-sign-cell">
      <canvas class="rb-signature rb-signature--player" width="360" height="220" aria-label="你的退房签名预览"></canvas>
    </td></tr>
    <tr><td></td><td></td><td></td><td></td></tr>`;

  const oldSpreadHtml = farewellMode
    ? `<div class="rb-spread rb-old-spread">
      <section class="rb-page rb-left" aria-label="往年住客左页"><h2>往年 · 雪季</h2>
        ${registryTable([["", "", ""], ["", "", ""], ["", "", ""], ["", "", ""], ["", "", ""]])}
        <p class="rb-note">旧年风雪无客留名。</p></section>
      <section class="rb-page rb-right" aria-label="往年住客右页"><h2>雪季 · 续页</h2>
        ${registryTable([["", "", ""], ["", "", ""], ["", "", ""], ["", "", ""], ["", "", ""]])}
        <p class="rb-note">村灯已明，旧页空净。</p></section>
    </div>`
    : `<div class="rb-spread rb-old-spread">
      <section class="rb-page rb-left" aria-label="往年住客左页"><h2>往年 · 雪季</h2>
        ${registryTable([["爱德华", "东翼客房", "旧年 · 初雪"], ["蒙德", "二楼客房", "旧年 · 初雪"], ["艾米莉", "西翼客房", "旧年 · 冬月"], ["山姆", "东翼客房", "旧年 · 冬月"], ["劳埃德", "二楼客房", "旧年 · 冬月"]])}
        <p class="rb-note">婚庆备办，诸客同席。</p></section>
      <section class="rb-page rb-right" aria-label="往年住客右页"><h2>雪季 · 续页</h2>
        ${registryTable([["旅人", "西翼客房", "旧年 · 深冬"], ["商贩", "二楼客房", "旧年 · 深冬"], ["车夫", "东翼客房", "旧年 · 大雪"], ["旅人", "西翼客房", "旧年 · 封雪"], ["", "", ""]])}
        <p class="rb-note">封雪，道路未通。</p></section>
    </div>`;

  const signPadHtml = signingEnabled
    ? `<div class="rb-handwrite-dock" aria-label="手写签字区">
        <p class="rb-handwrite-prompt"></p>
        <div class="rb-pad-frame">
          <canvas class="rb-pad-canvas" width="540" height="176" tabindex="0" role="application" aria-label="蘸水钢笔手写签名板，按住鼠标左键自由书写多笔，写完点击确认落笔"></canvas>
          <span class="rb-pad-guide" aria-hidden="true">请用鼠标在此处落笔签名</span>
        </div>
        <div class="rb-pad-controls">
          <button class="rb-ink-action rb-pad-clear" type="button" disabled>重签</button>
          <button class="rb-ink-action rb-pad-confirm" type="button" disabled>确认落笔</button>
          <button class="rb-ink-action rb-pad-auto" type="button">代为落笔</button>
        </div>
      </div>`
    : "";

  const currentSpreadHtml = farewellMode
    ? `<div class="rb-spread rb-current-spread">
      <section class="rb-page rb-left" aria-label="近期住客左页"><h2>今冬 · 住客</h2>
        ${registryTable([["", "", ""], ["", "", ""], ["", "", ""], ["", "", ""], ["", "", ""]])}
        <p class="rb-note">原本挤满纸页的旧村名字，全都消失了。</p></section>
      <section class="rb-page rb-right rb-page--signing" aria-label="唯余两行退房记录"><h2>今冬 · 唯余两行</h2>
        ${registryTable([], farewellRows)}
        ${signPadHtml}
      </section>
    </div>`
    : `<div class="rb-spread rb-current-spread">
      <section class="rb-page rb-left" aria-label="近期住客左页"><h2>今冬 · 住客</h2>
        ${registryTable([["旅人", "二楼客房", "今冬 · 初雪"], ["商贩", "东翼客房", "今冬 · 冬月"], ["车夫", "西翼客房", "今冬 · 冬月"], ["旅人", "二楼客房", "今冬 · 大雪"], ["旅人", "东翼客房", "今冬 · 雪夜"]])}</section>
      <section class="rb-page rb-right ${maySign ? "rb-page--signing" : ""}" aria-label="当期末页与入住记录"><h2>今冬 · 末页</h2>
        ${registryTable(
          maySign
            ? [["旅人", "西翼客房", "今冬 · 雪夜"], ["商贩", "东翼客房", "今冬 · 雪夜"], ["车夫", "二楼客房", "今冬 · 雪夜"]]
            : [["旅人", "西翼客房", "今冬 · 雪夜"], ["商贩", "东翼客房", "今冬 · 雪夜"], ["车夫", "二楼客房", "今冬 · 雪夜"], ["旅人", "西翼客房", "今冬 · 雪夜"]],
          playerRow,
        )}
        ${!options.checkedIn && options.onStartCheckIn ? '<button class="rb-ink-action rb-check-in" type="button">执笔办理入住</button>' : ""}
        ${signPadHtml}
      </section>
    </div>`;

  stage.innerHTML = `
    <img class="rb-background" src="/ui/registry-spread.webp" alt="橡木桌上摊开的旧皮面登记簿，左手边放着墨水瓶与蘸水钢笔" draggable="false" />
    ${oldSpreadHtml}
    ${currentSpreadHtml}
    <nav class="rb-pager" aria-label="登记簿翻页"><button class="rb-prev" type="button">上一页</button><span class="rb-page-label" aria-live="polite"></span><button class="rb-next" type="button">下一页</button></nav>
    <p class="rb-whisper" role="status" aria-live="polite"></p>
    <button class="scene-edge rb-back" type="button" aria-label="合上登记簿">
      <svg class="scene-edge-icon" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18.5" fill="#100d09c4" stroke="#debe86" stroke-opacity=".62" stroke-width="1.3"/><circle cx="22" cy="22" r="14.5" fill="none" stroke="#debe86" stroke-opacity=".28"/><path d="M29.5 22H14.5L20.5 16M14.5 22L20.5 28" fill="none" stroke="#f4dfb6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span class="scene-edge-label" aria-hidden="true">合上登记簿</span>
    </button>`;

  const spreads = [...stage.querySelectorAll<HTMLElement>(".rb-spread")];
  const previous = stage.querySelector<HTMLButtonElement>(".rb-prev")!;
  const next = stage.querySelector<HTMLButtonElement>(".rb-next")!;
  const pageLabel = stage.querySelector<HTMLElement>(".rb-page-label")!;
  const status = stage.querySelector<HTMLElement>(".rb-whisper")!;
  const back = stage.querySelector<HTMLButtonElement>(".rb-back")!;
  const events = new AbortController();
  const { signal } = events;
  const timers = new Set<number>();
  let spread = options.checkedIn || farewellMode ? 1 : 0;
  let audio: AudioContext | undefined;
  let writingFrame = 0;
  let leaving = false;
  let destroyed = false;
  let signing = false;
  let mondSigned = false;
  let lastScratchAt = 0;

  function later(action: () => void, delay: number): void {
    const timer = window.setTimeout(() => { timers.delete(timer); action(); }, delay);
    timers.add(timer);
  }

  function paperSound(pen = false, gainLevel = .035): void {
    audio ??= new AudioContext();
    void audio.resume();
    const duration = pen ? .14 : .32;
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = buffer;
    filter.type = "bandpass";
    filter.frequency.value = pen ? 2250 : 950;
    gain.gain.setValueAtTime(gainLevel, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.0008, audio.currentTime + duration);
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start();
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    events.abort();
    timers.forEach(timer => window.clearTimeout(timer));
    timers.clear();
    cancelAnimationFrame(writingFrame);
    if (audio) void audio.close();
    delete shell.dataset.registryStage;
    hud.inert = hudWasInert;
    stage.remove();
  }

  function close(): void {
    if (leaving) return;
    leaving = true;
    timers.forEach(timer => window.clearTimeout(timer));
    timers.clear();
    cancelAnimationFrame(writingFrame);
    stage.inert = true;
    shell.dataset.registryStage = "leaving";
    const finish = () => {
      destroy();
      options.onClose();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
    if (reducedMotion) finish(); else later(finish, 380);
  }

  function showSpread(): void {
    spreads.forEach((page, index) => { page.hidden = index !== spread; });
    previous.disabled = spread === 0;
    next.disabled = spread === 1;
    pageLabel.textContent = spread === 0 ? "往年旧页" : farewellMode ? "唯余两行" : "当期末页";
    if (farewellMode) {
      status.textContent = spread === 0 ? "往年旧页一片空白——爱德华、艾米莉与旧村乡邻，全都回家了。"
        : mondSigned ? "木梁深处像松开了一口憋了两百年的气。现在，亲手写下你自己的退房落款吧。"
        : "整本登记簿只剩蒙德与你两行名字。请先用鼠标亲手替蒙德落笔退房。";
      return;
    }
    status.textContent = spread === 0 ? "许多名字留在纸上，退房那一列却全是空白。"
      : maySign ? "纸上没有锁，蘸水钢笔就在手边。用鼠标亲手写下你的退房落款吧。"
      : options.checkedIn ? "你的名字也在末行，右侧仍留着一格空白。" : "末行空着，笔就在手边。";
  }

  function turnPage(target: number): void {
    if (target < 0 || target > 1 || signing) return;
    spread = target;
    paperSound();
    showSpread();
    spreads[spread]!.classList.remove("is-turning");
    void spreads[spread]!.offsetWidth;
    spreads[spread]!.style.setProperty("--rb-turn-from", spread === 1 ? "8px" : "-8px");
    spreads[spread]!.classList.add("is-turning");
    (spread === 0 ? next : previous).focus({ preventScroll: true });
  }

  previous.addEventListener("click", () => turnPage(0), { signal });
  next.addEventListener("click", () => turnPage(1), { signal });
  stage.querySelector<HTMLButtonElement>(".rb-check-in")?.addEventListener("click", () => {
    destroy();
    options.onStartCheckIn!();
  }, { signal });
  stage.querySelector<HTMLButtonElement>(".rb-empty-checkout")?.addEventListener("click", () => {
    status.textContent = "退房那一栏依然空着。旁边没有锁，笔就在手边。";
  }, { signal });

  let triggerKeyboardFallback: () => void = () => {};

  if (signingEnabled) {
    const pad = stage.querySelector<HTMLCanvasElement>(".rb-pad-canvas")!;
    const padCtx = pad.getContext("2d")!;
    const padGuide = stage.querySelector<HTMLElement>(".rb-pad-guide")!;
    const promptEl = stage.querySelector<HTMLElement>(".rb-handwrite-prompt")!;
    const clearBtn = stage.querySelector<HTMLButtonElement>(".rb-pad-clear")!;
    const confirmBtn = stage.querySelector<HTMLButtonElement>(".rb-pad-confirm")!;
    const autoBtn = stage.querySelector<HTMLButtonElement>(".rb-pad-auto")!;
    const mondCell = stage.querySelector<HTMLCanvasElement>(".rb-signature--mond");
    const playerCell = stage.querySelector<HTMLCanvasElement>(".rb-signature--player")!;
    const mondRow = stage.querySelector<HTMLElement>(".rb-mond-row");
    const playerRowEl = stage.querySelector<HTMLElement>(".rb-player-row");
    const ink = "#2e1c0f";

    let inkLength = 0;
    let stroke: { pointerId: number; x: number; y: number; time: number } | null = null;

    const activeTargetCell = (): HTMLCanvasElement => (farewellMode && !mondSigned && mondCell ? mondCell : playerCell);

    const refreshPadPrompt = (): void => {
      if (farewellMode) {
        promptEl.textContent = mondSigned ? "第二行 · 亲手写下你的退房落款" : "第一行 · 替蒙德亲手写下退房落款";
        confirmBtn.textContent = mondSigned ? "落笔退房" : "确认蒙德退房";
        mondRow?.classList.toggle("is-active-row", !mondSigned);
        playerRowEl?.classList.toggle("is-active-row", mondSigned);
      } else {
        promptEl.textContent = "亲手落款 · 写下你的退房签名或日期";
        confirmBtn.textContent = "确认落笔退房";
        playerRowEl?.classList.add("is-active-row");
      }
    };

    const syncToCell = (): void => {
      const cell = activeTargetCell();
      const ctx = cell.getContext("2d")!;
      ctx.clearRect(0, 0, cell.width, cell.height);
      const padH = cell.height * 0.72;
      const offsetY = (cell.height - padH) / 2;
      ctx.drawImage(pad, 0, 0, pad.width, pad.height, 6, offsetY, cell.width - 12, padH);
    };

    const updateButtons = (): void => {
      const hasInk = inkLength >= 24;
      padGuide.hidden = inkLength > 0;
      clearBtn.disabled = signing || inkLength === 0;
      confirmBtn.disabled = signing || !hasInk;
      autoBtn.disabled = signing;
    };

    const drawInkBlot = (x: number, y: number, radius: number): void => {
      const wash = padCtx.createRadialGradient(x, y, 0, x, y, radius);
      wash.addColorStop(0, "rgba(46, 28, 15, .32)");
      wash.addColorStop(1, "rgba(46, 28, 15, 0)");
      padCtx.fillStyle = wash;
      padCtx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    };

    const resetPad = (): void => {
      padCtx.clearRect(0, 0, pad.width, pad.height);
      inkLength = 0;
      stroke = null;
      syncToCell();
      updateButtons();
    };

    const commitCurrentRow = (): void => {
      if (signing || inkLength < 24) return;
      paperSound(true, .042);
      if (farewellMode && !mondSigned) {
        mondSigned = true;
        padCtx.clearRect(0, 0, pad.width, pad.height);
        inkLength = 0;
        stroke = null;
        refreshPadPrompt();
        updateButtons();
        showSpread();
        pad.focus({ preventScroll: true });
        return;
      }
      signing = true;
      updateButtons();
      previous.disabled = true;
      next.disabled = true;
      if (farewellMode) {
        status.textContent = "两行退房皆已亲手落定，油灯轻轻熄灭……";
        later(() => { destroy(); options.onFarewellCheckout!(); }, reducedMotion ? 0 : 720);
      } else {
        later(() => { destroy(); options.onCheckout!(); }, reducedMotion ? 0 : 620);
      }
    };

    const autoWriteCurrentRow = (): void => {
      if (signing) return;
      signing = true;
      updateButtons();
      padCtx.clearRect(0, 0, pad.width, pad.height);
      const label = `第 ${options.day} 日 · 退房`;
      const inkLayer = document.createElement("canvas");
      inkLayer.width = pad.width;
      inkLayer.height = pad.height;
      const pen = inkLayer.getContext("2d")!;
      pen.font = '46px "KaiTi", "STKaiti", serif';
      pen.fillStyle = ink;
      pen.textBaseline = "middle";
      pen.shadowColor = "rgba(46, 28, 15, .36)";
      pen.shadowBlur = options.fusion >= 3 ? 2 : 1;
      const textWidth = pen.measureText(label).width;
      const startX = (pad.width - textWidth) / 2;
      let advance = startX;
      for (const ch of label) {
        const offset = options.fusion >= 3 ? Math.sin(advance * .1) * 2.2 : 0;
        pen.fillText(ch, advance, pad.height / 2 + offset);
        advance += pen.measureText(ch).width;
      }
      const start = performance.now();
      const anim = (now: number): void => {
        const progress = reducedMotion ? 1 : Math.min(1, (now - start) / 760);
        padCtx.clearRect(0, 0, pad.width, pad.height);
        padCtx.save();
        padCtx.beginPath();
        padCtx.rect(0, 0, startX + textWidth * progress, pad.height);
        padCtx.clip();
        padCtx.drawImage(inkLayer, 0, 0);
        padCtx.restore();
        syncToCell();
        if (progress < 1) {
          writingFrame = requestAnimationFrame(anim);
        } else {
          inkLength = 120;
          signing = false;
          commitCurrentRow();
        }
      };
      anim(start);
    };

    pad.addEventListener("pointerdown", event => {
      if (signing || event.button !== 0) return;
      event.preventDefault();
      pad.focus({ preventScroll: true });
      pad.setPointerCapture(event.pointerId);
      const bounds = pad.getBoundingClientRect();
      const x = (event.clientX - bounds.left) * pad.width / bounds.width;
      const y = (event.clientY - bounds.top) * pad.height / bounds.height;
      stroke = { pointerId: event.pointerId, x, y, time: event.timeStamp };
      drawInkBlot(x, y, options.fusion >= 3 ? 7 : 4.5);
      padCtx.fillStyle = ink;
      padCtx.beginPath();
      padCtx.arc(x, y, 1.9, 0, Math.PI * 2);
      padCtx.fill();
      inkLength += 4;
      syncToCell();
      updateButtons();
      if (!farewellMode && options.fusion >= 3) {
        status.textContent = "握住笔的那一刻，你竟有些不舍，仿佛要从一间熟悉的家里搬走。";
      }
      paperSound(true, .018);
      lastScratchAt = event.timeStamp;
    }, { signal });

    pad.addEventListener("pointermove", event => {
      if (!stroke || event.pointerId !== stroke.pointerId) return;
      const bounds = pad.getBoundingClientRect();
      const clampedX = Math.max(bounds.left, Math.min(bounds.right, event.clientX));
      const clampedY = Math.max(bounds.top, Math.min(bounds.bottom, event.clientY));
      const tremor = !farewellMode && options.fusion >= 3 ? Math.sin(event.timeStamp * .07) * 1.1 : 0;
      const x = (clampedX - bounds.left) * pad.width / bounds.width + tremor;
      const y = (clampedY - bounds.top) * pad.height / bounds.height + tremor;
      const dist = Math.hypot(x - stroke.x, y - stroke.y);
      if (dist < 0.8) return;
      const dt = Math.max(4, event.timeStamp - stroke.time);
      const velocity = dist / dt;
      // Realistic fountain-pen nib width: slower turns pool slightly thicker ink, swift strokes taper fine
      const nibWidth = Math.max(1.8, Math.min(4.6, 4.3 - velocity * 1.55));
      padCtx.strokeStyle = ink;
      padCtx.lineWidth = nibWidth;
      padCtx.lineCap = "round";
      padCtx.lineJoin = "round";
      padCtx.shadowColor = "rgba(46, 28, 15, .34)";
      padCtx.shadowBlur = 1.2;
      padCtx.beginPath();
      padCtx.moveTo(stroke.x, stroke.y);
      padCtx.lineTo(x, y);
      padCtx.stroke();
      inkLength += dist;
      stroke = { pointerId: event.pointerId, x, y, time: event.timeStamp };
      syncToCell();
      updateButtons();
      if (event.timeStamp - lastScratchAt > 110) {
        paperSound(true, .012);
        lastScratchAt = event.timeStamp;
      }
    }, { signal });

    const finishStroke = (event: PointerEvent): void => {
      if (!stroke || event.pointerId !== stroke.pointerId) return;
      if (options.fusion >= 3 && !farewellMode) drawInkBlot(stroke.x, stroke.y, 5.5);
      stroke = null;
      syncToCell();
      updateButtons();
    };
    pad.addEventListener("pointerup", finishStroke, { signal });
    pad.addEventListener("pointercancel", () => { stroke = null; }, { signal });

    clearBtn.addEventListener("click", resetPad, { signal });
    confirmBtn.addEventListener("click", commitCurrentRow, { signal });
    autoBtn.addEventListener("click", autoWriteCurrentRow, { signal });

    triggerKeyboardFallback = () => {
      if (inkLength >= 24) commitCurrentRow();
      else autoWriteCurrentRow();
    };

    refreshPadPrompt();
    updateButtons();
  }

  document.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    event.stopImmediatePropagation();
    if (leaving) { event.preventDefault(); return; }
    if (event.key === "Escape") { event.preventDefault(); close(); }
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      turnPage(spread + (event.key === "ArrowLeft" ? -1 : 1));
    } else if (event.key === "Tab") {
      const controls = [...stage.querySelectorAll<HTMLElement>('button:not(:disabled), canvas[tabindex="0"]')]
        .filter(control => !control.closest("[hidden]"));
      const index = controls.indexOf(document.activeElement as HTMLElement);
      event.preventDefault();
      controls[(index + (event.shiftKey ? controls.length - 1 : 1)) % controls.length]!.focus({ preventScroll: true });
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (document.activeElement instanceof HTMLCanvasElement && signingEnabled) triggerKeyboardFallback();
      else if (document.activeElement instanceof HTMLButtonElement) document.activeElement.click();
    } else if (event.key.startsWith("Arrow")) event.preventDefault();
  }, { capture: true, signal });

  stage.addEventListener("click", event => event.stopPropagation(), { signal });
  back.addEventListener("click", close, { signal });
  frame.append(stage);
  showSpread();
  if (signingEnabled && spread === 1) {
    stage.querySelector<HTMLElement>(".rb-pad-canvas")?.focus({ preventScroll: true });
  } else {
    (spread === 0 ? next : previous).focus({ preventScroll: true });
  }
  if (!reducedMotion) later(() => { shell.dataset.registryStage = "active"; }, 580);
  return { destroy };
}
