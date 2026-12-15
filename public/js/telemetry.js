export const QUALITY_PRESETS = {
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    maxDpr: 2.0,
    shadows: true,
    shadowRes: 2048,
    shadowDist: 115,
    shadowSmartCache: false,
    treeShadows: true,
    nightShadows: true,
    waterShadows: true,
    farClip: 3600,
    fogScale: 1.0,
    envIntensityScale: 1.0,
    defaultFpsCap: 0,
  },
  balanced: {
    id: 'balanced',
    label: 'Equilibrado',
    maxDpr: 1.25,
    shadows: true,
    shadowRes: 1024,
    shadowDist: 95,
    shadowSmartCache: true,
    treeShadows: true,
    nightShadows: false,
    waterShadows: false,
    farClip: 1800,
    fogScale: 1.15,
    envIntensityScale: 0.9,
    defaultFpsCap: 60,
  },
  eco: {
    id: 'eco',
    label: 'Laptop Eco',
    maxDpr: 1.0,
    shadows: true,
    shadowRes: 768,
    shadowDist: 75,
    shadowSmartCache: true,
    treeShadows: false,
    nightShadows: false,
    waterShadows: false,
    farClip: 1150,
    fogScale: 1.35,
    envIntensityScale: 0.75,
    defaultFpsCap: 45,
  },
  cold: {
    id: 'cold',
    label: 'Modo Frío',
    maxDpr: 0.75,
    shadows: false,
    shadowRes: 512,
    shadowDist: 60,
    shadowSmartCache: true,
    treeShadows: false,
    nightShadows: false,
    waterShadows: false,
    farClip: 820,
    fogScale: 1.75,
    envIntensityScale: 0.65,
    defaultFpsCap: 40,
  },
};

export const PRESET_ORDER = ['ultra', 'balanced', 'eco', 'cold'];

const HISTORY_LEN = 120;
const STUTTER_WINDOW_MS = 10000;

export function getGpuRendererString(renderer) {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = dbg
      ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    return String(raw || 'WebGL GPU');
  } catch {
    return 'WebGL GPU';
  }
}

export function createTelemetrySystem({
  renderer,
  sparkCanvas,
  onAutoStepDown,
}) {
  const gpuName = getGpuRendererString(renderer);
  const frameTimes = new Float32Array(HISTORY_LEN);
  const cpuTimes = new Float32Array(HISTORY_LEN);
  const frameTimestamps = new Float64Array(HISTORY_LEN);
  let head = 0;
  let filled = 0;

  let activePreset = 'balanced';
  let fpsCap = 60;
  let autoAdapt = true;
  let lastAutoAdaptAt = 0;
  let lastShadowMs = 0;
  let lastRenderMs = 0;
  let lastSimMs = 0;

  // Reusable scratch buffer for 1% low calculation
  const sortScratch = new Float32Array(HISTORY_LEN);
  const ctx = sparkCanvas ? sparkCanvas.getContext('2d') : null;

  function recordFrame({ wallMs, cpuMs, simMs, renderMs, shadowUpdated }) {
    const now = performance.now();
    const clampedWall = Math.min(250, Math.max(1, wallMs));
    frameTimes[head] = clampedWall;
    cpuTimes[head] = cpuMs;
    frameTimestamps[head] = now;
    head = (head + 1) % HISTORY_LEN;
    if (filled < HISTORY_LEN) filled++;

    lastSimMs = simMs;
    lastRenderMs = renderMs;
    if (shadowUpdated) lastShadowMs = renderMs;

    // Auto-adapt check every 4.5 seconds if enabled and not already on lowest preset
    if (autoAdapt && filled >= 45 && now - lastAutoAdaptAt > 4500) {
      const stats = getSnapshot();
      const idx = PRESET_ORDER.indexOf(activePreset);
      if (idx >= 0 && idx < PRESET_ORDER.length - 1) {
        const capTargetMs = fpsCap > 0 ? 1000 / fpsCap : 16.67;
        const slowThreshold = Math.max(30, capTargetMs * 1.28);
        const tooSlow = stats.avgMs > slowThreshold;
        const tooManyStutters = stats.stutters10s >= 4 || stats.severeStutters10s >= 2;
        if (tooSlow || tooManyStutters) {
          lastAutoAdaptAt = now;
          const nextPreset = PRESET_ORDER[idx + 1];
          onAutoStepDown?.(nextPreset, stats);
        }
      }
    }
  }

  function getSnapshot() {
    if (filled === 0) {
      return {
        fps: 0,
        low1Fps: 0,
        avgMs: 0,
        cpuAvgMs: 0,
        worstMs: 0,
        stutters10s: 0,
        severeStutters10s: 0,
        drawCalls: 0,
        triangles: 0,
        geometries: 0,
        textures: 0,
        dpr: renderer.getPixelRatio(),
        width: renderer.domElement.width,
        height: renderer.domElement.height,
        thermalState: 'Fresco',
        causeHint: 'Estable',
        gpuName,
        preset: activePreset,
        fpsCap,
        simMs: lastSimMs,
        renderMs: lastRenderMs,
      };
    }

    const now = performance.now();
    const capTargetMs = fpsCap > 0 ? 1000 / fpsCap : 16.67;
    const stutterThreshold = Math.max(32, capTargetMs * 1.48);
    const severeThreshold = Math.max(55, capTargetMs * 2.1);

    let sum = 0;
    let cpuSum = 0;
    let worst = 0;
    let stutters10s = 0;
    let severeStutters10s = 0;

    for (let i = 0; i < filled; i++) {
      const ms = frameTimes[i];
      sum += ms;
      cpuSum += cpuTimes[i];
      if (ms > worst) worst = ms;
      sortScratch[i] = ms;

      if (now - frameTimestamps[i] <= STUTTER_WINDOW_MS) {
        if (ms > stutterThreshold) stutters10s++;
        if (ms > severeThreshold) severeStutters10s++;
      }
    }

    const avgMs = sum / filled;
    const cpuAvgMs = cpuSum / filled;
    const fps = avgMs > 0.01 ? 1000 / avgMs : 0;

    const sub = sortScratch.subarray(0, filled);
    sub.sort();
    const p99Idx = Math.min(filled - 1, Math.floor(filled * 0.99));
    const p99Ms = Math.max(avgMs, sub[p99Idx]);
    const low1Fps = p99Ms > 0.01 ? 1000 / p99Ms : 0;

    const info = renderer.info;
    const drawCalls = info.render.calls;
    const triangles = info.render.triangles;

    let thermalState = 'Fresco';
    if (
      cpuAvgMs > 18 ||
      severeStutters10s >= 2 ||
      (fpsCap === 0 && renderer.getPixelRatio() > 1.3) ||
      (avgMs > Math.max(36, capTargetMs * 1.3))
    ) {
      thermalState = 'Carga Alta';
    } else if (cpuAvgMs > 10 || stutters10s >= 2 || drawCalls > 220) {
      thermalState = 'Moderado';
    }

    let causeHint = 'Estable';
    if (stutters10s > 0 || avgMs > Math.max(28, capTargetMs * 1.25)) {
      if (lastSimMs > lastRenderMs * 0.9 && lastSimMs > 10) {
        causeHint = 'CPU / Colisiones';
      } else if (triangles > 350000 || drawCalls > 190) {
        causeHint = 'GPU Geometría / Sombras';
      } else if (renderer.getPixelRatio() > 1.1) {
        causeHint = 'Fillrate / Resolución';
      } else if (worst > 70) {
        causeHint = 'Pico GC / Shader';
      } else {
        causeHint = 'GPU Shader / Carga';
      }
    }

    return {
      fps,
      low1Fps,
      avgMs,
      cpuAvgMs,
      worstMs: worst,
      stutters10s,
      severeStutters10s,
      drawCalls,
      triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      dpr: renderer.getPixelRatio(),
      width: renderer.domElement.width,
      height: renderer.domElement.height,
      thermalState,
      causeHint,
      gpuName,
      preset: activePreset,
      fpsCap,
      simMs: lastSimMs,
      renderMs: lastRenderMs,
      lastShadowMs,
    };
  }

  function drawSparkline() {
    if (!ctx || !sparkCanvas) return;
    const w = sparkCanvas.width;
    const h = sparkCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background + 16.6ms / 33.3ms target guide lines
    ctx.fillStyle = 'rgba(7, 13, 21, 0.85)';
    ctx.fillRect(0, 0, w, h);

    const maxScaleMs = 60;
    const y60 = h - (16.67 / maxScaleMs) * h;
    const y30 = h - (33.33 / maxScaleMs) * h;

    ctx.strokeStyle = 'rgba(84, 184, 138, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, y60);
    ctx.lineTo(w, y60);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(245, 166, 66, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, y30);
    ctx.lineTo(w, y30);
    ctx.stroke();

    if (filled === 0) return;

    const barW = w / HISTORY_LEN;
    for (let i = 0; i < filled; i++) {
      const idx = (head - filled + i + HISTORY_LEN) % HISTORY_LEN;
      const ms = frameTimes[idx];
      const norm = Math.min(1, ms / maxScaleMs);
      const bh = Math.max(2, norm * (h - 2));
      const x = (HISTORY_LEN - filled + i) * barW;

      if (ms > 38) {
        ctx.fillStyle = '#ff5c6c';
      } else if (ms > 22) {
        ctx.fillStyle = '#f5b041';
      } else {
        ctx.fillStyle = '#4cd98c';
      }
      ctx.fillRect(x, h - bh, Math.max(1, barW - 0.5), bh);
    }
  }

  function buildReport(extra = {}) {
    const s = getSnapshot();
    return JSON.stringify(
      {
        app: 'BoisCounty Build91',
        timestamp: new Date().toISOString(),
        gpu: s.gpuName,
        preset: s.preset,
        fpsCap: s.fpsCap,
        autoAdapt,
        resolution: `${s.width}x${s.height}`,
        dpr: Number(s.dpr.toFixed(2)),
        fpsAvg: Number(s.fps.toFixed(1)),
        fps1PercentLow: Number(s.low1Fps.toFixed(1)),
        frameTimeAvgMs: Number(s.avgMs.toFixed(2)),
        worstSpikeMs: Number(s.worstMs.toFixed(2)),
        stuttersLast10s: s.stutters10s,
        severeStuttersLast10s: s.severeStutters10s,
        drawCalls: s.drawCalls,
        triangles: s.triangles,
        geometries: s.geometries,
        textures: s.textures,
        likelyBottleneck: s.causeHint,
        thermalStatus: s.thermalState,
        ...extra,
      },
      null,
      2
    );
  }

  return {
    recordFrame,
    getSnapshot,
    drawSparkline,
    buildReport,
    setConfig: ({ preset, cap, auto }) => {
      if (preset !== undefined) activePreset = preset;
      if (cap !== undefined) fpsCap = cap;
      if (auto !== undefined) autoAdapt = auto;
    },
    resetAutoAdaptTimer: () => {
      lastAutoAdaptAt = performance.now();
    },
  };
}
