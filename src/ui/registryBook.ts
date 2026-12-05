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
  const playerRow = !options.checkedIn ? '<tr class="rb-player-row"><td></td><td></td><td></td><td></td></tr>'
    : `<tr class="rb-player-row"><td>你</td><td>二楼客房</td><td>雪夜（第 1 天）</td><td class="rb-sign-cell">${maySign
      ? '<canvas class="rb-signature" width="360" height="220" tabindex="0" role="button" aria-label="退房签字格，拖动落笔，或按回车写下退房日期"></canvas>'
      : '<button class="rb-empty-checkout" type="button" aria-label="查看你的空白退房栏"></button>'}</td></tr>`;
  const farewellRows = `
    <tr class="rb-mond-row"><td>蒙德</td><td>二楼客房</td><td>1682 · 初雪</td><td class="rb-sign-cell">
      <canvas class="rb-signature rb-signature--mond" width="360" height="220" tabindex="0" role="button" aria-label="替蒙德写下退房日期，拖动落笔或按回车"></canvas>
    </td></tr>
    <tr class="rb-player-row"><td>你</td><td>二楼客房</td><td>雪夜（第 1 天）</td><td class="rb-sign-cell">
      <canvas class="rb-signature rb-signature--player" width="360" height="220" tabindex="-1" role="button" aria-disabled="true" aria-label="写下你自己的退房日期，拖动落笔或按回车"></canvas>
    </td></tr>
    <tr><td></td><td></td><td></td><td></td></tr>
    <tr><td></td><td></td><td></td><td></td></tr>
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
  const currentSpreadHtml = farewellMode
    ? `<div class="rb-spread rb-current-spread">
      <section class="rb-page rb-left" aria-label="近期住客左页"><h2>今冬 · 住客</h2>
        ${registryTable([["", "", ""], ["", "", ""], ["", "", ""], ["", "", ""], ["", "", ""]])}
        <p class="rb-note">原本挤满纸页的旧村名字，全都消失了。</p></section>
      <section class="rb-page rb-right" aria-label="唯余两行退房记录"><h2>今冬 · 唯余两行</h2>
        ${registryTable([], farewellRows)}
        <button class="rb-ink-action rb-farewell-sign" type="button">替蒙德落笔退房</button>
      </section>
    </div>`
    : `<div class="rb-spread rb-current-spread">
      <section class="rb-page rb-left" aria-label="近期住客左页"><h2>今冬 · 住客</h2>
        ${registryTable([["旅人", "二楼客房", "今冬 · 初雪"], ["商贩", "东翼客房", "今冬 · 冬月"], ["车夫", "西翼客房", "今冬 · 冬月"], ["旅人", "二楼客房", "今冬 · 大雪"], ["旅人", "东翼客房", "今冬 · 雪夜"]])}</section>
      <section class="rb-page rb-right" aria-label="当期末页与入住记录"><h2>今冬 · 末页</h2>
        ${registryTable([["旅人", "西翼客房", "今冬 · 雪夜"], ["商贩", "东翼客房", "今冬 · 雪夜"], ["车夫", "二楼客房", "今冬 · 雪夜"], ["旅人", "西翼客房", "今冬 · 雪夜"]], playerRow)}
        ${!options.checkedIn && options.onStartCheckIn ? '<button class="rb-ink-action rb-check-in" type="button">执笔办理入住</button>' : ""}
        ${maySign ? '<button class="rb-ink-action rb-auto-sign" type="button">落笔写下退房日期</button>' : ""}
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

  function later(action: () => void, delay: number): void {
    const timer = window.setTimeout(() => { timers.delete(timer); action(); }, delay);
    timers.add(timer);
  }

  function paperSound(pen = false): void {
    audio ??= new AudioContext();
    void audio.resume();
    const duration = pen ? .19 : .32;
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = buffer;
    filter.type = "bandpass";
    filter.frequency.value = pen ? 2100 : 950;
    gain.gain.setValueAtTime(.035, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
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
        : mondSigned ? "木梁深处像松开了一口憋了两百年的气。现在，写下你自己的退房日期吧。"
        : "整本登记簿只剩蒙德与你两行名字。先替蒙德补上空白的退房栏。";
      return;
    }
    status.textContent = spread === 0 ? "许多名字留在纸上，退房那一列却全是空白。"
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

  let mondSigned = false;
  let writeDate: () => void = () => {};
  if (farewellMode) {
    const mondCanvas = stage.querySelector<HTMLCanvasElement>(".rb-signature--mond")!;
    const playerCanvas = stage.querySelector<HTMLCanvasElement>(".rb-signature--player")!;
    const farewellBtn = stage.querySelector<HTMLButtonElement>(".rb-farewell-sign")!;
    const ink = "#362518";

    const bindDualCanvas = (target: HTMLCanvasElement, labelText: string, onDone: () => void): (() => void) => {
      const ctx = target.getContext("2d")!;
      let localStroke: { pointerId: number; x: number; y: number; clientX: number; clientY: number } | null = null;
      let dist = 0;
      let done = false;

      const finish = (): void => {
        if (done) return;
        done = true;
        target.setAttribute("aria-disabled", "true");
        target.tabIndex = -1;
        paperSound(true);
        onDone();
      };

      target.addEventListener("pointerdown", event => {
        if (signing || done || target.getAttribute("aria-disabled") === "true" || event.button !== 0) return;
        event.preventDefault();
        target.focus({ preventScroll: true });
        target.setPointerCapture(event.pointerId);
        const bounds = target.getBoundingClientRect();
        const x = (event.clientX - bounds.left) * target.width / bounds.width;
        const y = (event.clientY - bounds.top) * target.height / bounds.height;
        localStroke = { pointerId: event.pointerId, x, y, clientX: event.clientX, clientY: event.clientY };
      }, { signal });
      target.addEventListener("pointermove", event => {
        if (!localStroke || event.pointerId !== localStroke.pointerId) return;
        const bounds = target.getBoundingClientRect();
        const clientX = Math.max(bounds.left, Math.min(bounds.right, event.clientX));
        const clientY = Math.max(bounds.top, Math.min(bounds.bottom, event.clientY));
        const x = (clientX - bounds.left) * target.width / bounds.width;
        const y = (clientY - bounds.top) * target.height / bounds.height;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(localStroke.x, localStroke.y);
        ctx.lineTo(x, y);
        ctx.stroke();
        dist += Math.hypot(clientX - localStroke.clientX, clientY - localStroke.clientY);
        localStroke = { ...localStroke, x, y, clientX, clientY };
      }, { signal });
      target.addEventListener("pointerup", event => {
        if (!localStroke || event.pointerId !== localStroke.pointerId) return;
        localStroke = null;
        if (dist >= 32) finish();
      }, { signal });
      target.addEventListener("pointercancel", () => { localStroke = null; }, { signal });

      return () => {
        if (signing || done) return;
        signing = true;
        farewellBtn.disabled = true;
        const inkLayer = document.createElement("canvas");
        inkLayer.width = target.width;
        inkLayer.height = target.height;
        const pen = inkLayer.getContext("2d")!;
        pen.font = '30px "KaiTi", "STKaiti", serif';
        pen.fillStyle = ink;
        pen.textBaseline = "middle";
        const textWidth = pen.measureText(labelText).width;
        const startX = (target.width - textWidth) / 2;
        pen.fillText(labelText, startX, target.height / 2);
        const start = performance.now();
        const anim = (now: number): void => {
          const progress = reducedMotion ? 1 : Math.min(1, (now - start) / 720);
          ctx.clearRect(0, 0, target.width, target.height);
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, startX + textWidth * progress, target.height);
          ctx.clip();
          ctx.drawImage(inkLayer, 0, 0);
          ctx.restore();
          if (progress < 1) writingFrame = requestAnimationFrame(anim);
          else { signing = false; finish(); }
        };
        anim(start);
      };
    };

    const writePlayer = bindDualCanvas(playerCanvas, `第 ${options.day} 日 · 退房`, () => {
      signing = true;
      farewellBtn.disabled = true;
      previous.disabled = true;
      next.disabled = true;
      status.textContent = "两行退房皆已落定，油灯轻轻熄灭……";
      later(() => { destroy(); options.onFarewellCheckout!(); }, reducedMotion ? 0 : 620);
    });

    const writeMond = bindDualCanvas(mondCanvas, `第 ${options.day} 日 · 退房`, () => {
      mondSigned = true;
      playerCanvas.removeAttribute("aria-disabled");
      playerCanvas.tabIndex = 0;
      farewellBtn.disabled = false;
      farewellBtn.textContent = "写下自己的退房日期";
      status.textContent = "木梁深处像松开了一口憋了两百年的气。现在，写下你自己的退房日期吧。";
      playerCanvas.focus({ preventScroll: true });
    });

    writeDate = () => {
      if (!mondSigned) writeMond();
      else writePlayer();
    };
    farewellBtn.addEventListener("click", writeDate, { signal });
  } else if (maySign) {
    const canvas = stage.querySelector<HTMLCanvasElement>(".rb-signature")!;
    const context = canvas.getContext("2d")!;
    const autoSign = stage.querySelector<HTMLButtonElement>(".rb-auto-sign")!;
    const ink = "#362518";
    let stroke: { pointerId: number; x: number; y: number; clientX: number; clientY: number } | null = null;
    let length = 0;

    function hesitate(): void {
      if (options.fusion >= 3) status.textContent = "握住笔的那一刻，你竟有些不舍，仿佛要从一间熟悉的家里搬走。";
    }

    function blot(x: number, y: number): void {
      if (options.fusion < 3) return;
      const wash = context.createRadialGradient(x, y, 0, x, y, 8);
      wash.addColorStop(0, "#36251835");
      wash.addColorStop(1, "#36251800");
      context.fillStyle = wash;
      context.fillRect(x - 8, y - 8, 16, 16);
    }

    function lockSignature(): void {
      signing = true;
      canvas.setAttribute("aria-disabled", "true");
      canvas.tabIndex = -1;
      autoSign.disabled = true;
      previous.disabled = true;
      next.disabled = true;
    }

    function finishSignature(): void {
      paperSound(true);
      later(() => { destroy(); options.onCheckout!(); }, reducedMotion ? 0 : 520);
    }

    canvas.addEventListener("pointerdown", event => {
      if (signing || event.button !== 0) return;
      event.preventDefault();
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      const bounds = canvas.getBoundingClientRect();
      const x = (event.clientX - bounds.left) * canvas.width / bounds.width;
      const y = (event.clientY - bounds.top) * canvas.height / bounds.height;
      stroke = { pointerId: event.pointerId, x, y, clientX: event.clientX, clientY: event.clientY };
      blot(x, y);
      hesitate();
    }, { signal });
    canvas.addEventListener("pointermove", event => {
      if (!stroke || event.pointerId !== stroke.pointerId) return;
      const bounds = canvas.getBoundingClientRect();
      const clientX = Math.max(bounds.left, Math.min(bounds.right, event.clientX));
      const clientY = Math.max(bounds.top, Math.min(bounds.bottom, event.clientY));
      const tremor = options.fusion >= 3 ? Math.sin(event.timeStamp * .08) * .9 : 0;
      const x = (clientX - bounds.left) * canvas.width / bounds.width + tremor;
      const y = (clientY - bounds.top) * canvas.height / bounds.height + tremor;
      context.strokeStyle = ink;
      context.lineWidth = 2.4;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.shadowColor = "#36251855";
      context.shadowBlur = 1.3;
      context.beginPath();
      context.moveTo(stroke.x, stroke.y);
      context.lineTo(x, y);
      context.stroke();
      length += Math.hypot(clientX - stroke.clientX, clientY - stroke.clientY);
      stroke = { ...stroke, x, y, clientX, clientY };
    }, { signal });
    canvas.addEventListener("pointerup", event => {
      if (!stroke || event.pointerId !== stroke.pointerId) return;
      blot(stroke.x, stroke.y);
      stroke = null;
      if (length >= 36) { lockSignature(); finishSignature(); }
    }, { signal });
    canvas.addEventListener("pointercancel", () => { stroke = null; }, { signal });

    writeDate = () => {
      if (signing) return;
      lockSignature();
      hesitate();
      stroke = null;
      const date = `第 ${options.day} 日 · 退房`;
      const inkLayer = document.createElement("canvas");
      inkLayer.width = canvas.width;
      inkLayer.height = canvas.height;
      const pen = inkLayer.getContext("2d")!;
      pen.font = '30px "KaiTi", "STKaiti", serif';
      pen.fillStyle = ink;
      pen.textBaseline = "middle";
      pen.shadowColor = "#36251855";
      pen.shadowBlur = options.fusion >= 3 ? 2 : 1;
      const textWidth = pen.measureText(date).width;
      const startX = (canvas.width - textWidth) / 2;
      let advance = startX;
      for (const character of date) {
        const offset = options.fusion >= 3 ? Math.sin(advance) * 1.5 : 0;
        pen.fillText(character, advance, canvas.height / 2 + offset);
        advance += pen.measureText(character).width;
      }
      const start = performance.now();
      const write = (now: number): void => {
        const progress = reducedMotion ? 1 : Math.min(1, (now - start) / 820);
        context.clearRect(0, 0, canvas.width, canvas.height);
        context.save();
        context.beginPath();
        context.rect(0, 0, startX + textWidth * progress, canvas.height);
        context.clip();
        context.drawImage(inkLayer, 0, 0);
        context.restore();
        if (progress < 1) writingFrame = requestAnimationFrame(write);
        else { blot(startX, canvas.height / 2); blot(advance, canvas.height / 2); finishSignature(); }
      };
      write(start);
    };
    autoSign.addEventListener("click", writeDate, { signal });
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
      if (document.activeElement instanceof HTMLCanvasElement && (maySign || farewellMode)) writeDate();
      else if (document.activeElement instanceof HTMLButtonElement) document.activeElement.click();
    } else if (event.key.startsWith("Arrow")) event.preventDefault();
  }, { capture: true, signal });
  stage.addEventListener("click", event => event.stopPropagation(), { signal });
  back.addEventListener("click", close, { signal });
  frame.append(stage);
  showSpread();
  (spread === 0 ? next : previous).focus({ preventScroll: true });
  if (!reducedMotion) later(() => { shell.dataset.registryStage = "active"; }, 580);
  return { destroy };
}
