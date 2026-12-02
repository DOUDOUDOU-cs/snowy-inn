import "./banquetTable.css";

export interface BanquetTableHandle {
  destroy: () => void;
}

export function mountBanquetTableLayer(frame: HTMLElement): BanquetTableHandle {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return { destroy: () => {} };
  }
  const layer = document.createElement("div");
  layer.className = "bt-layer";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = `
    <div class="bt-trails-hint"></div>
    <canvas class="bt-dust-canvas" width="900" height="600"></canvas>
    <canvas class="bt-motes-canvas" width="900" height="600"></canvas>
  `;
  frame.append(layer);

  const dustCanvas = layer.querySelector<HTMLCanvasElement>(".bt-dust-canvas")!;
  const dustCtx = dustCanvas.getContext("2d")!;
  const motesCanvas = layer.querySelector<HTMLCanvasElement>(".bt-motes-canvas")!;
  const motesCtx = motesCanvas.getContext("2d")!;
  const trails = layer.querySelector<HTMLElement>(".bt-trails-hint")!;

  // Soft veil of old winter dust concentrated across the oak tabletop (right half)
  const dustGrad = dustCtx.createLinearGradient(340, 140, 880, 560);
  dustGrad.addColorStop(0, "rgba(155, 146, 132, 0)");
  dustGrad.addColorStop(0.28, "rgba(150, 142, 130, 0.24)");
  dustGrad.addColorStop(0.65, "rgba(164, 154, 140, 0.34)");
  dustGrad.addColorStop(1, "rgba(145, 136, 122, 0.28)");
  dustCtx.fillStyle = dustGrad;
  dustCtx.beginPath();
  dustCtx.moveTo(370, 140);
  dustCtx.lineTo(900, 180);
  dustCtx.lineTo(900, 600);
  dustCtx.lineTo(540, 600);
  dustCtx.closePath();
  dustCtx.fill();

  for (let i = 0; i < 120; i++) {
    const x = 410 + Math.random() * 480;
    const y = 175 + Math.random() * 410;
    dustCtx.fillStyle = `rgba(182, 173, 158, ${0.06 + Math.random() * 0.1})`;
    dustCtx.beginPath();
    dustCtx.ellipse(x, y, 6 + Math.random() * 18, 2 + Math.random() * 6, -0.25, 0, Math.PI * 2);
    dustCtx.fill();
  }

  const motes: { x: number; y: number; vx: number; vy: number; r: number; a: number }[] = [];
  const events = new AbortController();
  let wiping = false;
  let raf = 0;
  let lastTs = performance.now();

  function wipeAt(clientX: number, clientY: number): void {
    const rect = dustCanvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * dustCanvas.width;
    const y = ((clientY - rect.top) / rect.height) * dustCanvas.height;
    if (x < 350 || y < 130) return;
    dustCtx.save();
    dustCtx.globalCompositeOperation = "destination-out";
    const brush = dustCtx.createRadialGradient(x, y, 6, x, y, 48);
    brush.addColorStop(0, "rgba(0,0,0,0.85)");
    brush.addColorStop(0.65, "rgba(0,0,0,0.35)");
    brush.addColorStop(1, "rgba(0,0,0,0)");
    dustCtx.fillStyle = brush;
    dustCtx.beginPath();
    dustCtx.arc(x, y, 48, 0, Math.PI * 2);
    dustCtx.fill();
    dustCtx.restore();
    if (motes.length < 48) {
      for (let i = 0; i < 2; i++) {
        motes.push({
          x: x + (Math.random() - 0.5) * 24,
          y: y + (Math.random() - 0.5) * 18,
          vx: (Math.random() - 0.5) * 28,
          vy: -14 - Math.random() * 24,
          r: 1.2 + Math.random() * 2,
          a: 0.42 + Math.random() * 0.25,
        });
      }
    }
  }

  frame.addEventListener("pointerdown", event => {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest("button, .scene-menu, .scene-text"))) return;
    const rect = frame.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width;
    if (nx > 0.4) {
      wiping = true;
      wipeAt(event.clientX, event.clientY);
    }
  }, { signal: events.signal });

  frame.addEventListener("pointermove", event => {
    const rect = frame.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width;
    const ny = (event.clientY - rect.top) / rect.height;
    trails.classList.toggle("is-lit", nx > 0.04 && nx < 0.42 && ny > 0.2 && ny < 0.92);
    if (wiping) wipeAt(event.clientX, event.clientY);
  }, { signal: events.signal });

  window.addEventListener("pointerup", () => { wiping = false; }, { signal: events.signal });
  frame.addEventListener("pointerleave", () => {
    wiping = false;
    trails.classList.remove("is-lit");
  }, { signal: events.signal });

  function animate(now: number): void {
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    raf = requestAnimationFrame(animate);
    if (!motes.length) return;
    motesCtx.clearRect(0, 0, motesCanvas.width, motesCanvas.height);
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i]!;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.a -= dt * 0.34;
      if (m.a <= 0) {
        motes.splice(i, 1);
        continue;
      }
      motesCtx.fillStyle = `rgba(218, 206, 186, ${m.a.toFixed(3)})`;
      motesCtx.beginPath();
      motesCtx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      motesCtx.fill();
    }
  }

  raf = requestAnimationFrame(animate);
  return {
    destroy: () => {
      cancelAnimationFrame(raf);
      events.abort();
      layer.remove();
    },
  };
}
