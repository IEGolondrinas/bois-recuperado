import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createTerrainAndWater } from './terrain.js';
import { createWorld } from './world.js';
import { createSkyAndLighting } from './atmosphere.js';
import { createNightLights } from './nightlights.js';
import { createWeatherSystem } from './weather.js';
import { createMinimap } from './minimap.js';
import { QUALITY_PRESETS, createTelemetrySystem } from './telemetry.js';

const view = document.getElementById('view');
const coordsEl = document.getElementById('coords');
const modeBadgeEl = document.getElementById('mode-badge');
const startModal = document.getElementById('start');
const loadStatusEl = document.getElementById('load-status');
const loadBarEl = document.getElementById('load-bar-fill');
const btnFps = document.getElementById('btn-fps');
const btnDrag = document.getElementById('btn-drag');
const dockWrap = document.getElementById('dock-wrap');
const dockToggle = document.getElementById('dock-toggle');
const poiListEl = document.getElementById('poi-list');

const btnModeWalk = document.getElementById('mode-walk');
const btnModeFly = document.getElementById('mode-fly');
const btnLayerStruct = document.getElementById('layer-struct');
const btnLayerTrees = document.getElementById('layer-trees');
const btnLayerWater = document.getElementById('layer-water');
const lightButtons = document.querySelectorAll('[data-light]');
const weatherButtons = document.querySelectorAll('[data-weather]');

const hudFpsDot = document.getElementById('hud-fps-dot');
const hudFpsText = document.getElementById('hud-fps-text');
const btnPerf = document.getElementById('btn-perf');
const perfPanel = document.getElementById('perf-panel');
const perfThermalEl = document.getElementById('perf-thermal');
const statFpsEl = document.getElementById('stat-fps');
const statMsEl = document.getElementById('stat-ms');
const statStutterEl = document.getElementById('stat-stutter');
const statDrawEl = document.getElementById('stat-draw');
const statResEl = document.getElementById('stat-res');
const statGpuEl = document.getElementById('stat-gpu');
const perfSpark = document.getElementById('perf-spark');
const qualityButtons = document.querySelectorAll('[data-preset]');
const fpsCapButtons = document.querySelectorAll('[data-cap]');
const btnAutoAdapt = document.getElementById('btn-auto-adapt');
const btnCopyReport = document.getElementById('btn-copy-report');
const perfToastEl = document.getElementById('perf-toast');

const minimapCanvas = document.getElementById('minimap-canvas');
const minimapTooltip = document.getElementById('minimap-tooltip');
const minimapZoomIn = document.getElementById('minimap-zoom-in');
const minimapZoomOut = document.getElementById('minimap-zoom-out');
const minimapModeBtn = document.getElementById('minimap-mode');

// Detect software WebGL rasterizers and integrated laptop GPUs
function getRawGpuString(renderer) {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return String(
      dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || ''
    );
  } catch {
    return '';
  }
}

function detectSoftwareGl(gpuStr) {
  return /SwiftShader|llvmpipe|Software|ANGLE.*WARP/i.test(gpuStr);
}

function detectIntegratedGpu(gpuStr) {
  if (/RTX|GTX|RX\s?\d|Radeon Pro|Quadro|Arc\sA\d/i.test(gpuStr)) return false;
  return /Radeon\(TM\) Graphics|Radeon.*Vega|Intel.*(UHD|Iris|HD Graphics|Xe)|Apple M\d|Mali|Adreno/i.test(gpuStr);
}

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
const rawGpuStr = getRawGpuString(renderer);
const isSoftwareGl = detectSoftwareGl(rawGpuStr);
const isIntegratedGpu = !isSoftwareGl && detectIntegratedGpu(rawGpuStr);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl || isIntegratedGpu ? 1 : 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isIntegratedGpu ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.info.autoReset = false;
view.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.25, 1800);
camera.rotation.order = 'YXZ';

const atmosphere = createSkyAndLighting(scene, renderer, isSoftwareGl);

// HDR Post-processing pipeline (activated exclusively in Ultra preset)
const bloomTarget = new THREE.WebGLRenderTarget(
  Math.max(1, Math.floor(window.innerWidth * renderer.getPixelRatio())),
  Math.max(1, Math.floor(window.innerHeight * renderer.getPixelRatio())),
  { type: THREE.HalfFloatType }
);
const composer = new EffectComposer(renderer, bloomTarget);
const renderPass = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.28,
  0.55,
  0.9
);
const outputPass = new OutputPass();
composer.addPass(renderPass);
composer.addPass(bloomPass);
composer.addPass(outputPass);
let usePostBloom = false;

const PERF_STORAGE_KEY = 'bois_perf_v2';
function loadPerfPrefs() {
  try {
    const raw = localStorage.getItem(PERF_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
function savePerfPrefs() {
  try {
    localStorage.setItem(
      PERF_STORAGE_KEY,
      JSON.stringify({ preset: currentPresetKey, fpsCap, autoAdapt })
    );
  } catch {
    // ignore storage errors
  }
}

const savedPrefs = loadPerfPrefs();
let currentPresetKey =
  savedPrefs?.preset && QUALITY_PRESETS[savedPrefs.preset]
    ? savedPrefs.preset
    : isSoftwareGl || isIntegratedGpu
      ? 'eco'
      : 'balanced';
let fpsCap =
  typeof savedPrefs?.fpsCap === 'number'
    ? savedPrefs.fpsCap
    : QUALITY_PRESETS[currentPresetKey].defaultFpsCap;
let autoAdapt = typeof savedPrefs?.autoAdapt === 'boolean' ? savedPrefs.autoAdapt : true;
let activeLightKey = 'day';
let activeWeather = 'clear';
let toastTimeout = null;

function showPerfToast(msg) {
  perfToastEl.textContent = msg;
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    perfToastEl.textContent = '';
  }, 3500);
}

const telemetry = createTelemetrySystem({
  renderer,
  sparkCanvas: perfSpark,
  onAutoStepDown: (nextPreset, stats) => {
    applyQualityPreset(nextPreset, { resetCap: true, fromAuto: true });
    showPerfToast(
      `Auto-Laptop → ${QUALITY_PRESETS[nextPreset].label} (${stats.fps.toFixed(0)} FPS, ${stats.stutters10s} tirones)`
    );
  },
});

function updatePerfControlsUi() {
  qualityButtons.forEach((b) => b.classList.toggle('active', b.dataset.preset === currentPresetKey));
  fpsCapButtons.forEach((b) => b.classList.toggle('active', Number(b.dataset.cap) === fpsCap));
  btnAutoAdapt.classList.toggle('active', autoAdapt);
  btnAutoAdapt.textContent = autoAdapt ? 'Auto-Laptop: ON' : 'Auto-Laptop: OFF';
}

function applyQualityPreset(key, { resetCap = true, fromAuto = false } = {}) {
  const p = QUALITY_PRESETS[key] || QUALITY_PRESETS.balanced;
  currentPresetKey = p.id;
  if (resetCap) fpsCap = p.defaultFpsCap;

  const maxDprCap = isSoftwareGl || (isIntegratedGpu && p.id !== 'ultra')
    ? Math.min(1.0, p.maxDpr)
    : p.maxDpr;
  const dpr = Math.min(window.devicePixelRatio || 1, maxDprCap);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  usePostBloom = Boolean(p.postBloom);
  if (usePostBloom) {
    composer.setPixelRatio(dpr);
    composer.setSize(window.innerWidth, window.innerHeight);
  }

  const desiredShadowType = isIntegratedGpu && p.id !== 'ultra'
    ? THREE.PCFShadowMap
    : THREE.PCFSoftShadowMap;
  if (renderer.shadowMap.type !== desiredShadowType) {
    renderer.shadowMap.type = desiredShadowType;
  }
  renderer.shadowMap.enabled = p.shadows;
  renderer.shadowMap.autoUpdate = !p.shadowSmartCache;
  if (p.shadows) {
    renderer.shadowMap.needsUpdate = true;
  }

  camera.far = p.farClip;
  camera.updateProjectionMatrix();

  atmosphere.setQuality(p);
  if (worldApi) {
    worldApi.setQuality(p);
    worldApi.updateLod(playerPos);
  }
  if (terrainApi) terrainApi.setQuality(p);
  if (nightApi) nightApi.setAllowShadows(p.nightShadows);
  if (weatherApi) weatherApi.setDensity(p.weatherDensity ?? 0.72, Boolean(p.weatherSplashes));

  telemetry.setConfig({ preset: currentPresetKey, cap: fpsCap, auto: autoAdapt });
  if (!fromAuto) telemetry.resetAutoAdaptTimer();
  updatePerfControlsUi();
  savePerfPrefs();
}

// Player state (pre-allocated math helpers for zero-GC render loop)
const playerPos = new THREE.Vector3(0, 12, 36);
const playerVel = new THREE.Vector3();
let yaw = 0; // Facing North (-Z) toward Downtown Big City
let pitch = -0.06;
let flyMode = false;
let isGrounded = false;
let dragLookActive = false;
let pointerLocked = false;
let activeDrag = false;
let lastPointerX = 0;
let lastPointerY = 0;
let worldReady = false;
let lastActivityAt = performance.now();
function markActive() {
  lastActivityAt = performance.now();
}

const keys = Object.create(null);
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const moveVec = new THREE.Vector3();

let worldApi = null;
let terrainApi = null;
let nightApi = null;
let weatherApi = null;
let minimapApi = null;
let manifestData = null;

function setProgress(pct, text) {
  loadBarEl.style.width = `${pct}%`;
  loadStatusEl.textContent = text;
}

function updateModeUi() {
  btnModeWalk.classList.toggle('active', !flyMode);
  btnModeFly.classList.toggle('active', flyMode);
  modeBadgeEl.textContent = flyMode ? 'Vuelo libre' : 'Caminar';
}

function teleportToPoi(poi) {
  const spawnX = poi.x;
  const spawnZ = poi.label === 'Big City' ? poi.z + 36 : poi.z;
  const approxY = Math.max(poi.y || 0, terrainApi.groundAt(spawnX, spawnZ));
  const surfaceY = worldApi.sampleSurfaceAt(spawnX, spawnZ, approxY + 3.5);
  playerPos.set(spawnX, surfaceY + (flyMode ? 12 : 1.72), spawnZ);
  if (!flyMode) {
    worldApi.resolveCollisions(playerPos, surfaceY, 0.38);
    const cleanGround = worldApi.sampleSurfaceAt(playerPos.x, playerPos.z, surfaceY + 1.0);
    playerPos.y = cleanGround + 1.72;
  }
  playerVel.set(0, 0, 0);
  // Look toward island center when spawning on outer districts, or north in Big City
  if (poi.label === 'Big City') {
    yaw = 0;
    pitch = 0.04;
  } else {
    yaw = Math.atan2(-spawnX, -spawnZ) + Math.PI;
    pitch = -0.08;
  }
  isGrounded = !flyMode;
  if (worldApi) worldApi.updateLod(playerPos);
  if (minimapApi) minimapApi.forceRedraw();
}

function teleportToCoords(wx, wz) {
  if (!worldReady) return;
  const approxY = terrainApi.groundAt(wx, wz);
  const surfaceY = Math.max(
    manifestData.terrain.waterLevel - 0.35,
    worldApi.sampleSurfaceAt(wx, wz, approxY + 6.0)
  );
  playerPos.set(wx, surfaceY + (flyMode ? 14 : 1.72), wz);
  if (!flyMode) {
    worldApi.resolveCollisions(playerPos, surfaceY, 0.38);
    const cleanGround = Math.max(
      manifestData.terrain.waterLevel - 0.35,
      worldApi.sampleSurfaceAt(playerPos.x, playerPos.z, surfaceY + 1.0)
    );
    playerPos.y = cleanGround + 1.72;
  }
  playerVel.set(0, 0, 0);
  isGrounded = !flyMode;
  if (worldApi) worldApi.updateLod(playerPos);
  if (minimapApi) minimapApi.forceRedraw();
}

function buildPoiButtons(pois) {
  poiListEl.innerHTML = '';
  pois.forEach((poi, idx) => {
    const btn = document.createElement('button');
    btn.className = 'btn poi-btn';
    btn.type = 'button';
    btn.textContent = poi.label;
    if (idx === 0) btn.classList.add('active');
    btn.addEventListener('click', () => {
      if (!worldReady) return;
      poiListEl.querySelectorAll('.poi-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      teleportToPoi(poi);
    });
    poiListEl.appendChild(btn);
  });
}

async function initWorld() {
  try {
    setProgress(15, 'Cargando manifiesto de BoisCounty...');
    manifestData = await fetch('/map/manifest.json').then((r) => r.json());
    buildPoiButtons(manifestData.pois);

    setProgress(38, 'Construyendo terreno 513×513 y océano...');
    terrainApi = await createTerrainAndWater(renderer, manifestData.terrain);
    scene.add(terrainApi.terrainMesh);
    scene.add(terrainApi.waterMesh);

    setProgress(70, 'Cargando edificios, puentes, flora, fauna y 6,982 árboles...');
    worldApi = await createWorld(renderer, manifestData, terrainApi.groundAt, {
      splatRgbImage: terrainApi.splatRgbImage,
      splatRoadImage: terrainApi.splatRoadImage,
    });
    scene.add(worldApi.structuresGroup);
    scene.add(worldApi.treesGroup);
    scene.add(worldApi.ambientGroup);

    nightApi = createNightLights(scene, worldApi.streetlamps);
    weatherApi = createWeatherSystem(
      scene,
      renderer,
      terrainApi.groundAt,
      manifestData.terrain.waterLevel
    );
    weatherApi.setWeather(activeWeather);

    minimapApi = createMinimap({
      canvas: minimapCanvas,
      tooltipEl: minimapTooltip,
      zoomInBtn: minimapZoomIn,
      zoomOutBtn: minimapZoomOut,
      modeBtn: minimapModeBtn,
      terrainMeta: manifestData.terrain,
      groundAt: terrainApi.groundAt,
      splatRgbImage: terrainApi.splatRgbImage,
      splatRoadImage: terrainApi.splatRoadImage,
      pois: manifestData.pois,
      onInteract: markActive,
      onSelectPoi: (poi, idx) => {
        if (!worldReady) return;
        const buttons = poiListEl.querySelectorAll('.poi-btn');
        buttons.forEach((b, bIdx) => b.classList.toggle('active', bIdx === idx));
        teleportToPoi(poi);
      },
      onSelectPoint: (wx, wz) => {
        if (!worldReady) return;
        poiListEl.querySelectorAll('.poi-btn').forEach((b) => b.classList.remove('active'));
        teleportToCoords(wx, wz);
      },
    });

    // Spawn cleanly in Big City overlooking downtown and pre-compile all GPU shaders
    teleportToPoi(manifestData.pois[0]);
    camera.position.copy(playerPos);
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
    applyQualityPreset(currentPresetKey, { resetCap: false });
    atmosphere.updateAtmosphere(0, playerPos);
    renderer.shadowMap.needsUpdate = true;
    renderer.compile(scene, camera);

    worldReady = true;
    telemetry.resetAutoAdaptTimer();
    setProgress(100, `${manifestData.objectsTotal.toLocaleString('es')} estructuras y ${manifestData.treesTotal.toLocaleString('es')} árboles listos.`);
    btnFps.disabled = false;
    btnDrag.disabled = false;
  } catch (err) {
    console.error(err);
    loadStatusEl.textContent = 'Error al cargar los datos del mapa.';
  }
}

// Input & camera handlers
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (usePostBloom) {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
  }
});

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  markActive();
  if (e.code === 'KeyV' && worldReady) {
    flyMode = !flyMode;
    playerVel.set(0, 0, 0);
    updateModeUi();
  } else if (e.code === 'KeyH') {
    dockWrap.classList.toggle('collapsed');
    dockToggle.textContent = dockWrap.classList.contains('collapsed')
      ? 'Panel (H) ▲'
      : 'Panel (H) ▼';
  } else if (e.code === 'KeyT') {
    const hidden = perfPanel.classList.toggle('hidden');
    btnPerf.classList.toggle('active', !hidden);
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

function requestFpsLock() {
  try {
    const res = renderer.domElement.requestPointerLock?.();
    if (res && typeof res.catch === 'function') {
      res.catch(() => {
        dragLookActive = true;
      });
    }
  } catch {
    dragLookActive = true;
  }
}

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
});

document.addEventListener('pointerlockerror', () => {
  dragLookActive = true;
});

document.addEventListener('mousemove', (e) => {
  if (pointerLocked) {
    markActive();
    yaw -= e.movementX * 0.0022;
    pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0022, -1.48, 1.48);
  } else if (activeDrag) {
    markActive();
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    yaw -= dx * 0.0036;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.0036, -1.48, 1.48);
  }
});

renderer.domElement.addEventListener('mousedown', (e) => {
  markActive();
  if (!worldReady) return;
  if (!dragLookActive && startModal.classList.contains('hidden')) {
    requestFpsLock();
  } else if (dragLookActive) {
    activeDrag = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  }
});

window.addEventListener('mouseup', () => {
  activeDrag = false;
});

window.addEventListener('click', markActive, { passive: true });
window.addEventListener('wheel', markActive, { passive: true });

renderer.domElement.addEventListener(
  'touchstart',
  (e) => {
    markActive();
    if (!worldReady || e.touches.length === 0) return;
    activeDrag = true;
    lastPointerX = e.touches[0].clientX;
    lastPointerY = e.touches[0].clientY;
  },
  { passive: true }
);

renderer.domElement.addEventListener(
  'touchmove',
  (e) => {
    markActive();
    if (!activeDrag || e.touches.length === 0) return;
    const dx = e.touches[0].clientX - lastPointerX;
    const dy = e.touches[0].clientY - lastPointerY;
    lastPointerX = e.touches[0].clientX;
    lastPointerY = e.touches[0].clientY;
    yaw -= dx * 0.0042;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.0042, -1.48, 1.48);
  },
  { passive: true }
);

window.addEventListener('touchend', () => {
  activeDrag = false;
});

// UI controls
btnFps.addEventListener('click', () => {
  if (!worldReady) return;
  dragLookActive = false;
  startModal.classList.add('hidden');
  requestFpsLock();
});

btnDrag.addEventListener('click', () => {
  if (!worldReady) return;
  dragLookActive = true;
  startModal.classList.add('hidden');
});

dockToggle.addEventListener('click', () => {
  dockWrap.classList.toggle('collapsed');
  dockToggle.textContent = dockWrap.classList.contains('collapsed')
    ? 'Panel (H) ▲'
    : 'Panel (H) ▼';
});

btnModeWalk.addEventListener('click', () => {
  flyMode = false;
  playerVel.set(0, 0, 0);
  updateModeUi();
});

btnModeFly.addEventListener('click', () => {
  flyMode = true;
  playerVel.set(0, 0, 0);
  updateModeUi();
});

lightButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    lightButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeLightKey = btn.dataset.light || 'day';
    atmosphere.applyPreset(activeLightKey);
    renderer.shadowMap.needsUpdate = true;
    telemetry.logEvent('light', activeLightKey);
  });
});

weatherButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    markActive();
    weatherButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeWeather = btn.dataset.weather || 'clear';
    if (weatherApi) weatherApi.setWeather(activeWeather);
    atmosphere.setWeather(activeWeather);
    renderer.shadowMap.needsUpdate = true;
    telemetry.logEvent('weather', activeWeather);
  });
});

btnLayerStruct.addEventListener('click', () => {
  if (!worldApi) return;
  const next = !worldApi.structuresGroup.visible;
  worldApi.structuresGroup.visible = next;
  btnLayerStruct.classList.toggle('active', next);
  atmosphere.markShadowsDirty();
});

btnLayerTrees.addEventListener('click', () => {
  if (!worldApi) return;
  const next = !worldApi.treesGroup.visible;
  worldApi.treesGroup.visible = next;
  btnLayerTrees.classList.toggle('active', next);
  atmosphere.markShadowsDirty();
});

btnLayerWater.addEventListener('click', () => {
  if (!terrainApi) return;
  const next = !terrainApi.waterMesh.visible;
  terrainApi.waterMesh.visible = next;
  btnLayerWater.classList.toggle('active', next);
});

btnPerf.addEventListener('click', () => {
  const hidden = perfPanel.classList.toggle('hidden');
  btnPerf.classList.toggle('active', !hidden);
});

qualityButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.preset;
    applyQualityPreset(key, { resetCap: true });
    telemetry.logEvent('preset', key);
    showPerfToast(`Perfil aplicado: ${QUALITY_PRESETS[key].label}`);
  });
});

fpsCapButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    fpsCap = Number(btn.dataset.cap) || 0;
    telemetry.setConfig({ cap: fpsCap });
    telemetry.resetAutoAdaptTimer();
    updatePerfControlsUi();
    savePerfPrefs();
    showPerfToast(fpsCap > 0 ? `Límite fijado a ${fpsCap} FPS` : 'FPS sin límite');
  });
});

btnAutoAdapt.addEventListener('click', () => {
  autoAdapt = !autoAdapt;
  telemetry.setConfig({ auto: autoAdapt });
  telemetry.resetAutoAdaptTimer();
  updatePerfControlsUi();
  savePerfPrefs();
});

btnCopyReport.addEventListener('click', async () => {
  const groundY = worldReady && terrainApi ? terrainApi.groundAt(playerPos.x, playerPos.z) : 0;
  const surfaceY = worldReady && worldApi
    ? worldApi.sampleSurfaceAt(playerPos.x, playerPos.z, playerPos.y)
    : groundY;
  const yawNorm = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
  const cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const facing = cardinals[Math.round(yawNorm / 45) % 8];

  let nearestPoi = null;
  let nearestDist = Infinity;
  if (manifestData?.pois) {
    for (const poi of manifestData.pois) {
      const d = Math.hypot(poi.x - playerPos.x, poi.z - playerPos.z);
      if (d < nearestDist) {
        nearestDist = d;
        nearestPoi = poi.label;
      }
    }
  }

  const report = telemetry.buildReport({
    gpuTier: isSoftwareGl ? 'software' : isIntegratedGpu ? 'integrated' : 'discrete',
    viewportCss: `${window.innerWidth}x${window.innerHeight}`,
    devicePixelRatio: Number((window.devicePixelRatio || 1).toFixed(2)),
    shadowMapType: renderer.shadowMap.type === THREE.PCFSoftShadowMap ? 'PCFSoft' : 'PCF',
    sessionTimeSec: Number(elapsed.toFixed(1)),
    lightPreset: activeLightKey,
    weather: activeWeather,
    flyMode,
    worldReady,
    layers: {
      structures: worldApi ? worldApi.structuresGroup.visible : true,
      trees: worldApi ? worldApi.treesGroup.visible : true,
      water: terrainApi ? terrainApi.waterMesh.visible : true,
    },
    pos: {
      x: Number(playerPos.x.toFixed(1)),
      y: Number(playerPos.y.toFixed(1)),
      z: Number(playerPos.z.toFixed(1)),
      yawDeg: Number(yawNorm.toFixed(1)),
      pitchDeg: Number(((pitch * 180) / Math.PI).toFixed(1)),
      facing,
      terrainGroundY: Number(groundY.toFixed(2)),
      walkableSurfaceY: Number(surfaceY.toFixed(2)),
      heightAboveGround: Number((playerPos.y - surfaceY).toFixed(2)),
      nearestPoi,
      distToNearestPoiM: Number.isFinite(nearestDist) ? Number(nearestDist.toFixed(1)) : null,
    },
  });
  try {
    await navigator.clipboard.writeText(report);
    showPerfToast('Reporte copiado al portapapeles');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = report;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showPerfToast('Reporte copiado');
  }
});

// Zero-GC render & physics loop with FPS pacing and tab-idle cooling
let prevTime = performance.now();
let lastRenderTime = 0;
let elapsed = 0;
let hudTimer = 0;
let perfUiTimer = 0;
let lodTimer = 0;

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    prevTime = performance.now();
    lastRenderTime = 0;
  }
});

function updatePlayer(dt) {
  if (!worldReady) return;
  const boost = keys.ShiftLeft || keys.ShiftRight;

  if (flyMode) {
    const speed = boost ? 54 : 24;
    camera.getWorldDirection(forwardVec);
    rightVec.crossVectors(forwardVec, camera.up).normalize();
    moveVec.set(0, 0, 0);

    if (keys.KeyW || keys.ArrowUp) moveVec.add(forwardVec);
    if (keys.KeyS || keys.ArrowDown) moveVec.sub(forwardVec);
    if (keys.KeyD || keys.ArrowRight) moveVec.add(rightVec);
    if (keys.KeyA || keys.ArrowLeft) moveVec.sub(rightVec);
    if (keys.Space || keys.KeyE) moveVec.y += 1;
    if (keys.KeyC || keys.KeyQ || keys.ControlLeft) moveVec.y -= 1;

    if (moveVec.lengthSq() > 0) {
      moveVec.normalize().multiplyScalar(speed * dt);
      playerPos.add(moveVec);
    }
    playerPos.x = THREE.MathUtils.clamp(playerPos.x, -950, 950);
    playerPos.z = THREE.MathUtils.clamp(playerPos.z, -950, 950);
    playerPos.y = THREE.MathUtils.clamp(playerPos.y, -5, 420);
  } else {
    const speed = boost ? 18 : 8.8;
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    forwardVec.set(-sinY, 0, -cosY);
    rightVec.set(cosY, 0, -sinY);
    moveVec.set(0, 0, 0);

    if (keys.KeyW || keys.ArrowUp) moveVec.add(forwardVec);
    if (keys.KeyS || keys.ArrowDown) moveVec.sub(forwardVec);
    if (keys.KeyD || keys.ArrowRight) moveVec.add(rightVec);
    if (keys.KeyA || keys.ArrowLeft) moveVec.sub(rightVec);

    const footYPre = playerPos.y - 1.72;
    if (moveVec.lengthSq() > 0) {
      moveVec.normalize().multiplyScalar(speed * dt);
      const moveLen = moveVec.length();
      const steps = Math.max(1, Math.ceil(moveLen / 0.2));
      const sx = moveVec.x / steps;
      const sz = moveVec.z / steps;
      for (let s = 0; s < steps; s++) {
        playerPos.x = THREE.MathUtils.clamp(playerPos.x + sx, -580, 580);
        playerPos.z = THREE.MathUtils.clamp(playerPos.z + sz, -580, 580);
        worldApi.resolveCollisions(playerPos, footYPre, 0.38);
      }
    } else if (!isGrounded) {
      worldApi.resolveCollisions(playerPos, footYPre, 0.38);
    }

    if (keys.Space && isGrounded) {
      playerVel.y = 8.6;
      isGrounded = false;
    }

    playerVel.y -= 22.0 * dt;
    playerPos.y += playerVel.y * dt;

    const footY = playerPos.y - 1.72;
    if (playerVel.y > 0) {
      const ceilY = worldApi.sampleCeilingAt(playerPos.x, playerPos.z, footY);
      if (playerPos.y > ceilY - 0.06) {
        playerPos.y = ceilY - 0.06;
        playerVel.y = 0;
      }
    }

    const supportY = Math.max(
      manifestData.terrain.waterLevel - 0.35,
      worldApi.sampleSurfaceAt(playerPos.x, playerPos.z, playerPos.y - 1.72)
    );
    const eyeMin = supportY + 1.72;
    if (playerPos.y <= eyeMin) {
      if (playerVel.y <= 0) {
        const stepDelta = eyeMin - playerPos.y;
        playerPos.y = stepDelta > 0.04 && stepDelta < 0.75
          ? THREE.MathUtils.lerp(playerPos.y, eyeMin, Math.min(1, dt * 18))
          : eyeMin;
        playerVel.y = 0;
      }
      isGrounded = true;
    } else {
      isGrounded = false;
    }
  }
}

function updateTelemetryUi(isIdleCooling = false) {
  const s = telemetry.getSnapshot();
  const fpsStr = s.fps > 0 ? s.fps.toFixed(0) : '--';
  const lowStr = s.low1Fps > 0 ? s.low1Fps.toFixed(0) : '--';
  hudFpsText.textContent = s.fps > 0
    ? (isIdleCooling ? `Reposo · ${fpsStr} FPS` : `${fpsStr} FPS · ${s.avgMs.toFixed(0)}ms`)
    : 'Cargando...';

  hudFpsDot.classList.remove('warn', 'bad');
  if (s.fps > 0 && (s.stutters10s >= 3 || s.fps < 24)) {
    hudFpsDot.classList.add('bad');
  } else if (s.fps > 0 && (s.stutters10s >= 1 || (s.fps < 40 && (fpsCap === 0 || fpsCap >= 45)))) {
    hudFpsDot.classList.add('warn');
  }

  if (!perfPanel.classList.contains('hidden')) {
    statFpsEl.textContent = `${fpsStr} / ${lowStr}`;
    statMsEl.textContent = `${s.avgMs.toFixed(1)} / ${s.worstMs.toFixed(0)}ms`;
    statStutterEl.textContent =
      s.severeStutters10s > 0
        ? `${s.stutters10s} (${s.severeStutters10s} graves)`
        : String(s.stutters10s);
    statDrawEl.textContent = `Calls ${s.drawCalls} · Tris ${(s.triangles / 1000).toFixed(1)}k`;
    statResEl.textContent = `${s.width}×${s.height} · DPR ${s.dpr.toFixed(2)} · ${s.causeHint}`;
    statGpuEl.textContent = `GPU: ${s.gpuName}`;

    perfThermalEl.textContent = isIdleCooling ? 'Helado (Reposo)' : s.thermalState;
    perfThermalEl.classList.remove('warm', 'hot', 'ice');
    if (isIdleCooling || s.thermalState === 'Helado') perfThermalEl.classList.add('ice');
    else if (s.thermalState === 'Carga Alta') perfThermalEl.classList.add('hot');
    else if (s.thermalState === 'Moderado') perfThermalEl.classList.add('warm');

    telemetry.drawSparkline();
  }
}

function tick(now) {
  if (isSoftwareGl) {
    setTimeout(() => requestAnimationFrame(tick), 16);
  } else {
    requestAnimationFrame(tick);
  }

  if (document.hidden) return;

  const preset = QUALITY_PRESETS[currentPresetKey];
  const anyMoveKey =
    keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD ||
    keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight ||
    keys.Space || keys.KeyE || keys.KeyC || keys.KeyQ;
  if (anyMoveKey) markActive();

  const isIdleCooling =
    worldReady &&
    preset.idleFps > 0 &&
    !anyMoveKey &&
    !activeDrag &&
    (isGrounded || flyMode) &&
    now - lastActivityAt > 1100;

  const effectiveCap = isIdleCooling
    ? (fpsCap > 0 ? Math.min(fpsCap, preset.idleFps) : preset.idleFps)
    : fpsCap;

  if (effectiveCap > 0 && lastRenderTime > 0) {
    const minInterval = 1000 / effectiveCap;
    const jitterSlack = Math.min(6.0, minInterval * 0.22);
    if (now - lastRenderTime < minInterval - jitterSlack) {
      return;
    }
  }
  const wallMs = lastRenderTime > 0 ? now - lastRenderTime : 16.67;
  lastRenderTime = now;

  const frameStart = performance.now();
  const dt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  elapsed += dt;

  updatePlayer(dt);

  camera.position.copy(playerPos);
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;

  const nightFactor = atmosphere.getNightFactor();
  if (terrainApi) terrainApi.updateWater(dt, elapsed, atmosphere.getSunDir());
  if (worldApi) {
    worldApi.updateAmbient(elapsed, playerPos, nightFactor);
    lodTimer += dt;
    if (lodTimer >= 0.2) {
      lodTimer = 0;
      worldApi.updateLod(playerPos);
    }
  }
  const shadowNeeded = atmosphere.updateAtmosphere(elapsed, playerPos);
  if (shadowNeeded && preset.shadowSmartCache) {
    renderer.shadowMap.needsUpdate = true;
  }
  if (nightApi) nightApi.updateNightLights(elapsed, playerPos, nightFactor);
  if (weatherApi) weatherApi.update(elapsed, playerPos, nightFactor);
  if (minimapApi) minimapApi.update(now, playerPos, yaw);

  const simDone = performance.now();

  hudTimer += dt;
  if (hudTimer >= 0.12) {
    hudTimer = 0;
    coordsEl.textContent = `X ${playerPos.x.toFixed(0)} · Z ${playerPos.z.toFixed(0)} · Alt ${playerPos.y.toFixed(1)} m`;
  }

  renderer.info.reset();
  if (usePostBloom) {
    bloomPass.strength = nightFactor > 0.3 ? 0.56 : 0.26;
    bloomPass.threshold = nightFactor > 0.3 ? 0.72 : 0.9;
    composer.render();
  } else {
    renderer.render(scene, camera);
  }

  const frameEnd = performance.now();
  if (worldReady && !isIdleCooling) {
    telemetry.recordFrame({
      wallMs,
      cpuMs: frameEnd - frameStart,
      simMs: simDone - frameStart,
      renderMs: frameEnd - simDone,
      shadowUpdated: shadowNeeded,
    });
  }

  perfUiTimer += dt;
  if (perfUiTimer >= (preset.id === 'cold' ? 0.45 : 0.25)) {
    perfUiTimer = 0;
    updateTelemetryUi(isIdleCooling);
  }
}

updateModeUi();
applyQualityPreset(currentPresetKey, { resetCap: false });
initWorld();
requestAnimationFrame(tick);
