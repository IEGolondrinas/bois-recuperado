export const QUALITY_PRESETS = {
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    maxDpr: 1.5,
    anisotropy: 8,
    shadows: true,
    shadowRes: 2048,
    shadowDist: 145,
    shadowSnapStep: 3,
    shadowSmartCache: true,
    treeShadows: true,
    nightShadows: true,
    waterShadows: true,
    waterAnimated: true,
    waterFast: false,
    waterSunGlint: true,
    farClip: 2800,
    fogScale: 0.72,
    envIntensityScale: 1.25,
    terrainLod: 'full',
    terrainShaderLevel: 2,
    terrainBump: true,
    triplanarDetail: true,
    pbrMaps: true,
    potatoMode: false,
    skyClouds: true,
    skyQuality: 2,
    postBloom: true,
    grassDensity: 1.0,
    birdsCount: 72,
    fireflies: true,
    weatherDensity: 1.0,
    weatherSplashes: true,
    treeMaxDist: 1500,
    trunkMaxDist: 420,
    treeLodDist: 280,
    treeUltraLow: false,
    treeWind: true,
    propMaxDist: 1100,
    buildingMaxDist: 2200,
    idleFps: 0,
    defaultFpsCap: 0,
  },
  balanced: {
    id: 'balanced',
    label: 'Equilibrado',
    maxDpr: 1.1,
    anisotropy: 4,
    shadows: true,
    shadowRes: 1024,
    shadowDist: 90,
    shadowSnapStep: 4,
    shadowSmartCache: true,
    treeShadows: false,
    nightShadows: false,
    waterShadows: false,
    waterAnimated: true,
    waterFast: false,
    waterSunGlint: false,
    farClip: 1200,
    fogScale: 1.15,
    envIntensityScale: 0.75,
    terrainLod: 'full',
    terrainShaderLevel: 1,
    terrainBump: false,
    triplanarDetail: true,
    pbrMaps: true,
    potatoMode: false,
    skyClouds: true,
    skyQuality: 1,
    postBloom: false,
    grassDensity: 0.12,
    birdsCount: 16,
    fireflies: false,
    weatherDensity: 0.65,
    weatherSplashes: true,
    treeMaxDist: 500,
    trunkMaxDist: 110,
    treeLodDist: 90,
    treeUltraLow: false,
    treeWind: true,
    propMaxDist: 360,
    buildingMaxDist: 950,
    idleFps: 0,
    defaultFpsCap: 60,
  },
  eco: {
    id: 'eco',
    label: 'Laptop Eco',
    maxDpr: 0.85,
    anisotropy: 2,
    shadows: false,
    shadowRes: 512,
    shadowDist: 60,
    shadowSnapStep: 6,
    shadowSmartCache: true,
    treeShadows: false,
    nightShadows: false,
    waterShadows: false,
    waterAnimated: true,
    waterFast: true,
    waterSunGlint: false,
    farClip: 680,
    fogScale: 1.45,
    envIntensityScale: 0.0,
    terrainLod: 'half',
    terrainShaderLevel: 0,
    terrainBump: false,
    triplanarDetail: false,
    pbrMaps: false,
    potatoMode: false,
    skyClouds: true,
    skyQuality: 0,
    postBloom: false,
    grassDensity: 0,
    birdsCount: 0,
    fireflies: false,
    weatherDensity: 0.38,
    weatherSplashes: false,
    treeMaxDist: 250,
    trunkMaxDist: 48,
    treeLodDist: 38,
    treeUltraLow: false,
    treeWind: false,
    propMaxDist: 170,
    buildingMaxDist: 460,
    idleFps: 20,
    defaultFpsCap: 60,
  },
  cold: {
    id: 'cold',
    label: 'Modo Hielo',
    maxDpr: 0.45,
    anisotropy: 1,
    shadows: false,
    shadowRes: 256,
    shadowDist: 40,
    shadowSnapStep: 8,
    shadowSmartCache: true,
    treeShadows: false,
    nightShadows: false,
    waterShadows: false,
    waterAnimated: false,
    waterFast: true,
    waterSunGlint: false,
    farClip: 280,
    fogScale: 3.1,
    envIntensityScale: 0.0,
    terrainLod: 'potato',
    terrainShaderLevel: -1,
    terrainBump: false,
    triplanarDetail: false,
    pbrMaps: false,
    potatoMode: true,
    skyClouds: false,
    skyQuality: 0,
    postBloom: false,
    grassDensity: 0,
    birdsCount: 0,
    fireflies: false,
    weatherDensity: 0.12,
    weatherSplashes: false,
    treeMaxDist: 145,
    trunkMaxDist: 24,
    treeLodDist: 0,
    treeUltraLow: true,
    treeWind: false,
    propMaxDist: 65,
    buildingMaxDist: 220,
    idleFps: 12,
    defaultFpsCap: 30,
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
  const startedAt = performance.now();
  const recentEvents = [];

  function logEvent(type, detail) {
    recentEvents.push({
      tSec: Number(((performance.now() - startedAt) / 1000).toFixed(1)),
      type,
      detail,
    });
    if (recentEvents.length > 8) recentEvents.shift();
  }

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

    // Auto-adapt check every 4.5 seconds (does not override manual Ultra choice)
    if (autoAdapt && filled >= 60 && now - lastAutoAdaptAt > 4500) {
      const stats = getSnapshot();
      const idx = PRESET_ORDER.indexOf(activePreset);
      if (idx >= 1 && idx < PRESET_ORDER.length - 1) {
        // Account for 60Hz rAF quantization when intermediate caps (e.g. 40/45) are manually selected
        const capTargetMs = fpsCap > 0
          ? (fpsCap > 30 && fpsCap < 58 ? Math.max(33.34, 1000 / fpsCap) : 1000 / fpsCap)
          : 16.67;
        const slowThreshold = Math.max(36, capTargetMs * 1.32);
        const tooSlow = stats.avgMs > slowThreshold;
        const tooManyStutters = stats.stutters10s >= 6 || stats.severeStutters10s >= 3;
        if (tooSlow || tooManyStutters) {
          lastAutoAdaptAt = now;
          const nextPreset = PRESET_ORDER[idx + 1];
          logEvent('autoStepDown', `${activePreset}->${nextPreset} (${stats.fps.toFixed(0)}fps, ${stats.stutters10s} stutters)`);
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
    const rawTargetMs = fpsCap > 0 ? 1000 / fpsCap : 16.67;
    const capTargetMs =
      fpsCap > 30 && fpsCap < 58 ? Math.max(33.34, rawTargetMs) : rawTargetMs;
    const stutterThreshold = Math.max(36, capTargetMs * 1.6);
    const severeThreshold = Math.max(60, capTargetMs * 2.25);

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
    } else if (
      cpuAvgMs < 7.5 &&
      stutters10s === 0 &&
      (activePreset === 'cold' || (fpsCap > 0 && fpsCap <= 30) || (activePreset === 'eco' && cpuAvgMs < 5.5))
    ) {
      thermalState = 'Helado';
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
    const targetMs = s.fpsCap > 0 ? 1000 / s.fpsCap : 16.67;
    const presetCfg = QUALITY_PRESETS[s.preset] || QUALITY_PRESETS.balanced;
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
        framePacingRatio: Number((s.avgMs / targetMs).toFixed(2)),
        worstSpikeMs: Number(s.worstMs.toFixed(2)),
        cpuAvgMs: Number(s.cpuAvgMs.toFixed(2)),
        simMs: Number(s.simMs.toFixed(2)),
        renderMs: Number(s.renderMs.toFixed(2)),
        lastShadowMs: Number((s.lastShadowMs || 0).toFixed(2)),
        stuttersLast10s: s.stutters10s,
        severeStuttersLast10s: s.severeStutters10s,
        drawCalls: s.drawCalls,
        triangles: s.triangles,
        geometries: s.geometries,
        textures: s.textures,
        programs: renderer.info.programs ? renderer.info.programs.length : 0,
        renderConfig: {
          shadows: presetCfg.shadows,
          shadowRes: presetCfg.shadowRes,
          anisotropy: presetCfg.anisotropy,
          terrainLod: presetCfg.terrainLod,
          terrainShaderLevel: presetCfg.terrainShaderLevel,
          terrainBump: presetCfg.terrainBump,
          pbrMaps: presetCfg.pbrMaps,
          triplanarDetail: presetCfg.triplanarDetail,
          postBloom: presetCfg.postBloom,
          weatherSplashes: presetCfg.weatherSplashes,
        },
        likelyBottleneck: s.causeHint,
        thermalStatus: s.thermalState,
        recentEvents,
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
    logEvent,
    setConfig: ({ preset, cap, auto }) => {
      if (preset !== undefined) activePreset = preset;
      if (cap !== undefined) fpsCap = cap;
      if (auto !== undefined) autoAdapt = auto;
    },
    resetAutoAdaptTimer: () => {
      filled = 0;
      head = 0;
      lastAutoAdaptAt = performance.now();
    },
  };
}
