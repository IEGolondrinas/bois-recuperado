import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createTerrainAndWater } from './terrain.js?v=opt1';
import { createWorld } from './world.js?v=opt6';
import { createSkyAndLighting } from './atmosphere.js?v=opt1';
import { createNightLights } from './nightlights.js?v=opt1';
import { createWeatherSystem } from './weather.js?v=opt1';
import { createMinimap } from './minimap.js?v=opt1';
import { ELEVATOR_BANKS } from './elevators.js?v=opt1';
import { QUALITY_PRESETS, createTelemetrySystem } from './telemetry.js?v=opt1';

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

const elevHudEl = document.getElementById('elev-hud');
const elevTitleEl = document.getElementById('elev-title');
const elevFloorBadgeEl = document.getElementById('elev-floor-badge');
const elevHintEl = document.getElementById('elev-hint');
const elevFloorsEl = document.getElementById('elev-floors');
const doorHudEl = document.getElementById('door-hud');

const btnHouses = document.getElementById('btn-houses');
const housesPanel = document.getElementById('houses-panel');
const housesCountEl = document.getElementById('houses-count');
const housesCloseBtn = document.getElementById('houses-close');
const housesSearchEl = document.getElementById('houses-search');
const housesTabButtons = document.querySelectorAll('[data-hfilter]');
const housesListEl = document.getElementById('houses-list');

// Probe WebGL renderer string prior to context creation so software GL skips MSAA
function probeGpuString() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return '';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = String(
      dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || ''
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return raw;
  } catch {
    return '';
  }
}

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

const probedGpuStr = probeGpuString();
const isSoftwareGlHint = detectSoftwareGl(probedGpuStr);

const renderer = new THREE.WebGLRenderer({
  antialias: !isSoftwareGlHint,
  powerPreference: 'high-performance',
});
const rawGpuStr = probedGpuStr || getRawGpuString(renderer);
const isSoftwareGl = isSoftwareGlHint || detectSoftwareGl(rawGpuStr);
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

// Lazy HDR Post-processing pipeline (allocated only when Ultra bloom is enabled on hardware GPUs)
let bloomTarget = null;
let composer = null;
let bloomPass = null;
let usePostBloom = false;

function ensurePostComposer(dpr) {
  if (!composer) {
    bloomTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(window.innerWidth * dpr)),
      Math.max(1, Math.floor(window.innerHeight * dpr)),
      { type: THREE.HalfFloatType }
    );
    composer = new EffectComposer(renderer, bloomTarget);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.28,
      0.55,
      0.9
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }
  composer.setPixelRatio(dpr);
  composer.setSize(window.innerWidth, window.innerHeight);
}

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
  usePostBloom = Boolean(p.postBloom) && !isSoftwareGl;
  if (usePostBloom) {
    ensurePostComposer(dpr);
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
  if (terrainApi) {
    terrainApi.setQuality(p);
    terrainApi.updateLod?.(playerPos, p.farClip);
  }
  if (nightApi) {
    nightApi.setAllowShadows(p.nightShadows);
    const maxNightLights = p.id === 'ultra' ? 8 : p.id === 'balanced' ? 4 : p.id === 'eco' ? 2 : 0;
    nightApi.setMaxLights(maxNightLights);
    nightApi.setQuality?.(p);
  }
  if (weatherApi) weatherApi.setDensity(p.weatherDensity ?? 0.72, Boolean(p.weatherSplashes));

  telemetry.setConfig({ preset: currentPresetKey, cap: fpsCap, auto: autoAdapt });
  if (worldReady && !isSoftwareGl) {
    renderer.compile(scene, camera);
  }
  if (!fromAuto || worldReady) telemetry.resetAutoAdaptTimer();
  updatePerfControlsUi();
  savePerfPrefs();
}

// Player state (pre-allocated math helpers for zero-GC render loop)
const playerPos = new THREE.Vector3(0, 12, 36);
const playerVel = new THREE.Vector3();
let yaw = 0; // Facing North (-Z) toward Downtown Big City
let pitch = -0.06;
let flyMode = false;
let activeLadder = null;
let ladderCooldown = 0;
let nearLadder = false;
let isGrounded = false;
let coyoteTimer = 0;
let jumpBufferTimer = 0;
let dragLookActive = false;
let pointerLocked = false;
let activeDrag = false;
let mouseDownOnCanvas = false;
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
const stepProbePos = new THREE.Vector3();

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

let lastElevUiSig = '';
let elevActiveFlag = false;

function formatFloorLabel(idx) {
  return idx === 0 ? 'PB' : `P${idx + 1}`;
}

function updateElevatorUi() {
  const state = worldApi?.elevators ? worldApi.elevators.getUiState() : null;
  if (!state) {
    if (lastElevUiSig !== 'hidden') {
      lastElevUiSig = 'hidden';
      elevHudEl.classList.add('hidden');
      elevFloorsEl.innerHTML = '';
      if (elevActiveFlag) {
        elevActiveFlag = false;
        updateModeUi();
      }
    }
    return;
  }

  const nextInside = state.mode === 'inside';
  if (nextInside !== elevActiveFlag) {
    elevActiveFlag = nextInside;
    updateModeUi();
  }

  const sig = `${state.id}|${state.mode}|${state.currentFloor}|${state.targetFloor}|${state.hallFloor ?? -1}|${state.moving ? 1 : 0}`;
  if (sig === lastElevUiSig) return;
  const rebuildButtons =
    !lastElevUiSig.startsWith(`${state.id}|${state.mode}|`) || elevFloorsEl.childElementCount === 0;
  lastElevUiSig = sig;

  elevHudEl.classList.remove('hidden');
  elevTitleEl.textContent = `${state.building} · ${state.label}`;
  const curLabel = formatFloorLabel(state.currentFloor);
  const tgtLabel = formatFloorLabel(state.targetFloor);
  const arrow = state.moving ? (state.targetFloor > state.currentFloor ? '▲ ' : '▼ ') : '';
  elevFloorBadgeEl.textContent =
    state.moving ? `${arrow}${curLabel} → ${tgtLabel}` : `${curLabel} / P${state.totalFloors}`;

  if (state.mode === 'outside') {
    elevHintEl.textContent = state.moving
      ? `Ascensor en camino (${arrow}${curLabel})...`
      : 'Presiona [E] o haz clic para llamar al ascensor';
    if (rebuildButtons) {
      elevFloorsEl.innerHTML = '';
      const callBtn = document.createElement('button');
      callBtn.className = 'btn elev-btn';
      callBtn.type = 'button';
      callBtn.textContent = 'Llamar [E]';
      callBtn.addEventListener('click', () => {
        if (worldApi?.elevators) {
          markActive();
          worldApi.elevators.callNearest();
        }
      });
      elevFloorsEl.appendChild(callBtn);
    }
  } else {
    elevHintEl.textContent = '[R] Subir · [F] Bajar · [E] Exprés (PB ↔ Último)';
    if (rebuildButtons) {
      elevFloorsEl.innerHTML = '';
      for (let i = 0; i < state.totalFloors; i++) {
        const btn = document.createElement('button');
        btn.className = 'btn elev-btn';
        btn.type = 'button';
        btn.dataset.floorIdx = String(i);
        btn.textContent = i === 0 ? 'PB' : String(i + 1);
        btn.addEventListener('click', () => {
          if (worldApi?.elevators) {
            markActive();
            worldApi.elevators.goFloor(i);
          }
        });
        elevFloorsEl.appendChild(btn);
      }
    }
    const btns = elevFloorsEl.children;
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      b.classList.toggle('active', i === state.currentFloor);
      b.classList.toggle('target', state.moving && i === state.targetFloor);
    }
  }
}

function updateModeUi() {
  btnModeWalk.classList.toggle('active', !flyMode);
  btnModeFly.classList.toggle('active', flyMode);
  if (elevActiveFlag && !flyMode) {
    modeBadgeEl.textContent = 'En Ascensor (R/F/E)';
    return;
  }
  modeBadgeEl.textContent = activeLadder
    ? 'Escalando (W/S · Espacio)'
    : flyMode
      ? 'Vuelo libre'
      : nearLadder
        ? 'Caminar · Escalera'
        : 'Caminar';
}

function teleportToPoi(poi) {
  activeLadder = null;
  ladderCooldown = 0;
  nearLadder = false;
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
  coyoteTimer = 0;
  jumpBufferTimer = 0;
  // Look toward island center when spawning on outer districts, north in Big City, or south at Casa Piloto
  if (poi.label === 'Big City') {
    yaw = 0;
    pitch = 0.04;
  } else if (poi.label === 'Casa Piloto' || poi.label === 'BoisMarket') {
    yaw = Math.PI;
    pitch = -0.02;
  } else if (poi.label === "Freddy's Pizzeria") {
    yaw = -Math.PI * 0.5;
    pitch = -0.02;
  } else {
    yaw = Math.atan2(-spawnX, -spawnZ) + Math.PI;
    pitch = -0.08;
  }
  isGrounded = !flyMode;
  updateModeUi();
  if (worldApi) worldApi.updateLod(playerPos);
  if (terrainApi) terrainApi.updateLod?.(playerPos, QUALITY_PRESETS[currentPresetKey].farClip);
  if (minimapApi) minimapApi.forceRedraw();
}

function teleportToCoords(wx, wz) {
  if (!worldReady) return;
  activeLadder = null;
  ladderCooldown = 0;
  nearLadder = false;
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
  coyoteTimer = 0;
  jumpBufferTimer = 0;
  isGrounded = !flyMode;
  updateModeUi();
  if (worldApi) worldApi.updateLod(playerPos);
  if (terrainApi) terrainApi.updateLod?.(playerPos, QUALITY_PRESETS[currentPresetKey].farClip);
  if (minimapApi) minimapApi.forceRedraw();
}

function teleportToBuilding(entry) {
  if (!worldReady || !entry) return;
  activeLadder = null;
  ladderCooldown = 0;
  nearLadder = false;
  const approxY = Math.max(entry.spawnY || 0, terrainApi.groundAt(entry.spawnX, entry.spawnZ));
  const surfaceY = Math.max(
    manifestData.terrain.waterLevel - 0.35,
    worldApi.sampleSurfaceAt(entry.spawnX, entry.spawnZ, approxY + 4.5)
  );
  playerPos.set(entry.spawnX, surfaceY + (flyMode ? 12 : 1.72), entry.spawnZ);
  if (!flyMode) {
    worldApi.resolveCollisions(playerPos, surfaceY, 0.38);
    const cleanGround = Math.max(
      manifestData.terrain.waterLevel - 0.35,
      worldApi.sampleSurfaceAt(playerPos.x, playerPos.z, surfaceY + 1.0)
    );
    playerPos.y = cleanGround + 1.72;
  }
  playerVel.set(0, 0, 0);
  coyoteTimer = 0;
  jumpBufferTimer = 0;
  yaw = entry.yaw ?? 0;
  pitch = -0.04;
  isGrounded = !flyMode;
  poiListEl.querySelectorAll('.poi-btn').forEach((b) => b.classList.remove('active'));
  if (minimapApi) minimapApi.setActivePoi(-1);
  updateModeUi();
  if (worldApi) worldApi.updateLod(playerPos);
  if (terrainApi) terrainApi.updateLod?.(playerPos, QUALITY_PRESETS[currentPresetKey].farClip);
  if (minimapApi) minimapApi.forceRedraw();
}

let housesFilter = 'all';
let housesQuery = '';

function renderHousesPanel() {
  if (!worldApi?.buildingCatalog) return;
  const q = housesQuery.trim().toLowerCase();
  const filtered = [];
  for (let i = 0; i < worldApi.buildingCatalog.length; i++) {
    const item = worldApi.buildingCatalog[i];
    if (housesFilter === 'house') {
      if (item.category !== 'house' && !item.id.startsWith('remodel_casa')) continue;
    } else if (housesFilter === 'building') {
      if (item.category !== 'building' && !item.id.startsWith('remodel_edif')) continue;
    } else if (housesFilter !== 'all' && item.category !== housesFilter) {
      continue;
    }
    if (q) {
      const hay = `${item.name} ${item.zone} ${item.sizeLabel} ${item.badge} ${item.cx} ${item.cz}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    const dist = Math.hypot(item.cx - playerPos.x, item.cz - playerPos.z);
    filtered.push({ item, dist });
  }

  filtered.sort((a, b) => {
    const ar = a.item.category === 'remodel' ? 0 : 1;
    const br = b.item.category === 'remodel' ? 0 : 1;
    if (ar !== br) return ar - br;
    return a.dist - b.dist;
  });

  housesCountEl.textContent = `${filtered.length}`;
  housesListEl.innerHTML = '';

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'houses-empty';
    empty.textContent = 'Sin coincidencias con ese filtro.';
    housesListEl.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  for (let i = 0; i < filtered.length; i++) {
    const { item, dist } = filtered[i];
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `house-item${item.category === 'remodel' ? ' is-remodel' : ''}`;

    const main = document.createElement('div');
    main.className = 'house-main';

    const nameEl = document.createElement('div');
    nameEl.className = 'house-name';
    nameEl.textContent = item.name;

    const metaEl = document.createElement('div');
    metaEl.className = 'house-meta';
    metaEl.textContent = `${item.zone} · X ${item.cx.toFixed(0)}, Z ${item.cz.toFixed(0)} · ${Math.round(dist)}m`;

    main.append(nameEl, metaEl);

    const right = document.createElement('div');
    right.className = 'house-right';

    const badgeEl = document.createElement('span');
    badgeEl.className = 'house-badge';
    badgeEl.textContent = item.badge;

    const goEl = document.createElement('span');
    goEl.className = 'house-go';
    goEl.textContent = 'Ir →';

    right.append(badgeEl, goEl);
    row.append(main, right);
    row.addEventListener('click', () => {
      markActive();
      teleportToBuilding(item);
      renderHousesPanel();
    });
    frag.appendChild(row);
  }
  housesListEl.appendChild(frag);
}

function toggleHousesPanel(forceState) {
  const willOpen = typeof forceState === 'boolean' ? forceState : housesPanel.classList.contains('hidden');
  housesPanel.classList.toggle('hidden', !willOpen);
  btnHouses.classList.toggle('active', willOpen);
  if (willOpen) {
    clearKeys();
    if (document.pointerLockElement) document.exitPointerLock?.();
    renderHousesPanel();
  }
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
      if (minimapApi) minimapApi.setActivePoi(idx);
      teleportToPoi(poi);
    });
    poiListEl.appendChild(btn);
  });
}

async function initWorld() {
  try {
    setProgress(15, 'Cargando manifiesto de BoisCounty...');
    const manifestRes = await fetch('/map/manifest.json');
    if (!manifestRes.ok) {
      throw new Error(`No se pudo cargar /map/manifest.json (${manifestRes.status})`);
    }
    manifestData = await manifestRes.json();
    manifestData.pois.splice(1, 0,
      { label: 'BoisMarket', x: 76.0, y: 4.57, z: -2.0 },
      { label: 'Casa Piloto', x: -94.0, y: 4.52, z: 80.5 },
      { label: "Freddy's Pizzeria", x: 20.5, y: 4.50, z: -99.0 }
    );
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
      manifestData.terrain.waterLevel,
      worldApi.sampleSurfaceAt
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
      elevators: ELEVATOR_BANKS,
      onInteract: markActive,
      onSelectPoi: (poi, idx) => {
        if (!worldReady) return;
        const buttons = poiListEl.querySelectorAll('.poi-btn');
        buttons.forEach((b, bIdx) => b.classList.toggle('active', bIdx === idx));
        minimapApi.setActivePoi(idx);
        teleportToPoi(poi);
      },
      onSelectElevator: (bank) => {
        if (!worldReady) return;
        activeLadder = null;
        ladderCooldown = 0;
        nearLadder = false;
        flyMode = false;
        playerPos.set(bank.x, bank.y + 1.72, bank.z);
        worldApi.resolveCollisions(playerPos, bank.y, 0.38);
        playerVel.set(0, 0, 0);
        coyoteTimer = 0;
        jumpBufferTimer = 0;
        isGrounded = true;
        yaw = bank.faceYaw;
        pitch = 0.02;
        poiListEl.querySelectorAll('.poi-btn').forEach((b) => b.classList.remove('active'));
        minimapApi.setActivePoi(-1);
        updateModeUi();
        if (worldApi) worldApi.updateLod(playerPos);
        if (terrainApi) terrainApi.updateLod?.(playerPos, QUALITY_PRESETS[currentPresetKey].farClip);
        if (minimapApi) minimapApi.forceRedraw();
      },
      onSelectPoint: (wx, wz) => {
        if (!worldReady) return;
        poiListEl.querySelectorAll('.poi-btn').forEach((b) => b.classList.remove('active'));
        minimapApi.setActivePoi(-1);
        teleportToCoords(wx, wz);
      },
    });
    minimapApi.setActivePoi(0);

    // Spawn cleanly in Big City overlooking downtown and pre-compile GPU shaders on hardware GPUs
    teleportToPoi(manifestData.pois[0]);
    camera.position.copy(playerPos);
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
    applyQualityPreset(currentPresetKey, { resetCap: false });
    atmosphere.updateAtmosphere(0, playerPos);
    renderer.shadowMap.needsUpdate = true;
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    worldReady = true;
    renderHousesPanel();
    telemetry.resetAutoAdaptTimer();
    setProgress(100, `${manifestData.objectsTotal.toLocaleString('es')} estructuras y ${manifestData.treesTotal.toLocaleString('es')} árboles listos.`);
    btnFps.disabled = false;
    btnDrag.disabled = false;
  } catch (err) {
    console.error(err);
    loadStatusEl.textContent = 'Error al cargar los datos del mapa.';
  }
}

function clearKeys() {
  for (const k in keys) keys[k] = false;
  activeDrag = false;
  mouseDownOnCanvas = false;
}

function enableDragFallback() {
  dragLookActive = true;
  if (mouseDownOnCanvas) {
    activeDrag = true;
  }
}

window.addEventListener('blur', clearKeys);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (usePostBloom && composer) {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
  }
});

window.addEventListener('keydown', (e) => {
  if (document.activeElement === housesSearchEl) {
    if (e.code === 'Escape') {
      housesSearchEl.blur();
    }
    return;
  }

  const modalOpen = !startModal.classList.contains('hidden');
  if (modalOpen) {
    if (e.code === 'Enter' && worldReady && document.activeElement !== btnDrag) {
      e.preventDefault();
      btnFps.click();
    }
    return;
  }

  if (
    e.code === 'Space' ||
    e.code === 'ArrowUp' ||
    e.code === 'ArrowDown' ||
    e.code === 'ArrowLeft' ||
    e.code === 'ArrowRight'
  ) {
    e.preventDefault();
  }

  if (e.code === 'Space' && !e.repeat && !flyMode) {
    jumpBufferTimer = 0.12;
  }
  keys[e.code] = true;
  markActive();

  if (e.code === 'KeyV' && worldReady) {
    flyMode = !flyMode;
    activeLadder = null;
    ladderCooldown = 0;
    nearLadder = false;
    playerVel.set(0, 0, 0);
    coyoteTimer = 0;
    jumpBufferTimer = 0;
    updateModeUi();
  } else if (e.code === 'KeyM' && worldReady) {
    dragLookActive = !dragLookActive;
    if (dragLookActive) {
      if (document.pointerLockElement) document.exitPointerLock?.();
      showPerfToast('Control: Modo Arrastrar');
    } else {
      activeDrag = false;
      requestFpsLock();
      showPerfToast('Control: Modo FPS (Mouse)');
    }
  } else if (e.code === 'KeyH') {
    toggleHousesPanel();
  } else if (e.code === 'KeyB') {
    dockWrap.classList.toggle('collapsed');
    dockToggle.textContent = dockWrap.classList.contains('collapsed')
      ? 'Controles (B) ▲'
      : 'Controles (B) ▼';
  } else if (e.code === 'KeyE' && !e.repeat && !flyMode && worldReady) {
    if (worldApi?.elevators && (worldApi.elevators.callNearest() || worldApi.elevators.expressRide())) {
      updateElevatorUi();
    } else if (
      worldApi?.houseRemodel?.toggleNearestDoor() ||
      worldApi?.fnafPizzeria?.toggleNearestDoor() ||
      worldApi?.fastfoodStore?.toggleNearestDoor() ||
      worldApi?.casa1Remodel?.toggleNearestDoor() ||
      worldApi?.casa2Remodel?.toggleNearestDoor() ||
      worldApi?.casa3Remodel?.toggleNearestDoor() ||
      worldApi?.casa4Remodel?.toggleNearestDoor() ||
      worldApi?.casa5Remodel?.toggleNearestDoor() ||
      worldApi?.casa6Remodel?.toggleNearestDoor() ||
      worldApi?.batchHousesRemodel?.toggleNearestDoor() ||
      worldApi?.residentialBuildingsRemodel?.toggleNearestDoor()
    ) {
      updateDoorUi();
    }
  } else if (e.code === 'KeyR' && !e.repeat && !flyMode && worldReady && worldApi?.elevators) {
    if (worldApi.elevators.stepFloor(1)) updateElevatorUi();
  } else if (e.code === 'KeyF' && !e.repeat && !flyMode && worldReady && worldApi?.elevators) {
    if (worldApi.elevators.stepFloor(-1)) updateElevatorUi();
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
    if (!res && typeof renderer.domElement.requestPointerLock !== 'function') {
      enableDragFallback();
    } else if (res && typeof res.catch === 'function') {
      res.catch(() => {
        enableDragFallback();
      });
    }
  } catch {
    enableDragFallback();
  }
}

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  if (!pointerLocked) {
    clearKeys();
  }
});

document.addEventListener('pointerlockerror', () => {
  enableDragFallback();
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
  if (!worldReady || !startModal.classList.contains('hidden')) return;
  mouseDownOnCanvas = true;
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
  if (!dragLookActive) {
    requestFpsLock();
  } else {
    activeDrag = true;
  }
});

window.addEventListener('mouseup', () => {
  activeDrag = false;
  mouseDownOnCanvas = false;
});

// Prevent focused toolbar/dock buttons from intercepting Spacebar jumps after mouse click
window.addEventListener(
  'click',
  (e) => {
    markActive();
    if (e.detail > 0 && e.target instanceof Element) {
      const btn = e.target.closest('button');
      if (btn) btn.blur();
    }
  },
  { passive: true }
);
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
    ? 'Controles (B) ▲'
    : 'Controles (B) ▼';
});

btnHouses.addEventListener('click', () => {
  markActive();
  toggleHousesPanel();
});

housesCloseBtn.addEventListener('click', () => {
  markActive();
  toggleHousesPanel(false);
});

housesSearchEl.addEventListener('input', () => {
  housesQuery = housesSearchEl.value;
  renderHousesPanel();
});

housesTabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    housesFilter = btn.dataset.hfilter || 'all';
    housesTabButtons.forEach((b) => b.classList.toggle('active', b === btn));
    renderHousesPanel();
  });
});

btnModeWalk.addEventListener('click', () => {
  flyMode = false;
  activeLadder = null;
  ladderCooldown = 0;
  nearLadder = false;
  playerVel.set(0, 0, 0);
  updateModeUi();
});

btnModeFly.addEventListener('click', () => {
  flyMode = true;
  activeLadder = null;
  ladderCooldown = 0;
  nearLadder = false;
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
    if (worldReady) {
      const nf = atmosphere.getNightFactor();
      if (nightApi) nightApi.updateNightLights(elapsed, playerPos, nf);
      if (!isSoftwareGl) renderer.compile(scene, camera);
      telemetry.resetAutoAdaptTimer();
    }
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
    if (worldReady && !isSoftwareGl) {
      renderer.compile(scene, camera);
      telemetry.resetAutoAdaptTimer();
    }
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
  if (document.hidden) {
    clearKeys();
  } else {
    prevTime = performance.now();
    lastRenderTime = 0;
  }
});

let lastDoorPrompt = '';
function updateDoorUi() {
  const prompt = !elevActiveFlag
    ? (
      worldApi?.houseRemodel?.getPrompt() ||
      worldApi?.fnafPizzeria?.getPrompt() ||
      worldApi?.fastfoodStore?.getPrompt() ||
      worldApi?.casa1Remodel?.getPrompt() ||
      worldApi?.casa2Remodel?.getPrompt() ||
      worldApi?.casa3Remodel?.getPrompt() ||
      worldApi?.casa4Remodel?.getPrompt() ||
      worldApi?.casa5Remodel?.getPrompt() ||
      worldApi?.casa6Remodel?.getPrompt() ||
      worldApi?.batchHousesRemodel?.getPrompt() ||
      worldApi?.residentialBuildingsRemodel?.getPrompt()
    )
    : null;
  if (!prompt) {
    if (lastDoorPrompt !== '') {
      lastDoorPrompt = '';
      doorHudEl.classList.add('hidden');
    }
    return;
  }
  if (prompt !== lastDoorPrompt) {
    lastDoorPrompt = prompt;
    doorHudEl.textContent = prompt;
    doorHudEl.classList.remove('hidden');
  }
}

function updatePlayer(dt) {
  if (!worldReady) return;
  const nightFactor = atmosphere.getNightFactor();
  if (worldApi?.elevators) {
    worldApi.elevators.update(dt, playerPos, playerPos.y - 1.72, flyMode);
    updateElevatorUi();
  }
  if (worldApi?.houseRemodel) {
    worldApi.houseRemodel.update(dt, playerPos, playerPos.y - 1.72, flyMode, nightFactor);
  }
  if (worldApi?.fnafPizzeria) {
    worldApi.fnafPizzeria.update(dt, playerPos, playerPos.y - 1.72, flyMode, nightFactor);
  }
  if (worldApi?.fastfoodStore) {
    worldApi.fastfoodStore.update(dt, playerPos, playerPos.y - 1.72, flyMode, nightFactor);
  }
  if (worldApi?.casa1Remodel) {
    worldApi.casa1Remodel.update(dt, playerPos, playerPos.y - 1.72, flyMode, nightFactor);
  }
  if (worldApi?.casa2Remodel) {
    worldApi.casa2Remodel.update(dt, playerPos, playerPos.y - 1.72, flyMode, nightFactor);
  }
  if (worldApi?.casa3Remodel) {
    worldApi.casa3Remodel.update(dt, playerPos, playerPos.y - 1.72, flyMode, nightFactor);
  }
  if (worldApi?.casa4Remodel) {
    worldApi.casa4Remodel.update(dt, playerPos, playerPos.y - 1.72, flyMode, nightFactor);
  }
  if (worldApi?.casa5Remodel) {
    worldApi.casa5Remodel.update(dt, playerPos, playerPos.y - 1.72, flyMode, nightFactor);
  }
  if (worldApi?.casa6Remodel) {
    worldApi.casa6Remodel.update(dt, playerPos, playerPos.y - 1.72, flyMode, nightFactor);
  }
  if (worldApi?.batchHousesRemodel) {
    worldApi.batchHousesRemodel.update(dt, playerPos, playerPos.y - 1.72, flyMode, nightFactor);
  }
  if (worldApi?.residentialBuildingsRemodel) {
    worldApi.residentialBuildingsRemodel.update(dt, playerPos, playerPos.y - 1.72, flyMode, nightFactor);
  }
  if (worldApi?.houseRemodel || worldApi?.fnafPizzeria || worldApi?.fastfoodStore || worldApi?.casa1Remodel || worldApi?.casa2Remodel || worldApi?.casa3Remodel || worldApi?.casa4Remodel || worldApi?.casa5Remodel || worldApi?.casa6Remodel || worldApi?.batchHousesRemodel || worldApi?.residentialBuildingsRemodel) {
    updateDoorUi();
  }
  const boost = keys.ShiftLeft || keys.ShiftRight;

  if (flyMode) {
    if (activeLadder || nearLadder) {
      activeLadder = null;
      nearLadder = false;
      updateModeUi();
    }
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
    const waterLevel = manifestData.terrain.waterLevel;
    const footYPre = playerPos.y - 1.72;
    ladderCooldown = Math.max(0, ladderCooldown - dt);

    const nearbyLad = worldApi.findNearbyLadder(playerPos, footYPre);
    const nextNearLadder = Boolean(nearbyLad);
    if (nextNearLadder !== nearLadder) {
      nearLadder = nextNearLadder;
      updateModeUi();
    }

    const wantForward = Boolean(keys.KeyW || keys.ArrowUp);
    const wantBackward = Boolean(keys.KeyS || keys.ArrowDown);
    const anyHorizKey = Boolean(
      wantForward || wantBackward ||
      keys.KeyA || keys.ArrowLeft ||
      keys.KeyD || keys.ArrowRight
    );

    if (!activeLadder && ladderCooldown <= 0 && nearbyLad) {
      const fromTop = footYPre >= nearbyLad.maxY - 0.5;
      const shouldGrab = fromTop
        ? (wantBackward || (pitch < -0.45 && wantForward))
        : (anyHorizKey || (!isGrounded && playerVel.y < -1.5));
      if (shouldGrab) {
        activeLadder = nearbyLad;
        playerVel.set(0, 0, 0);
        isGrounded = false;
        coyoteTimer = 0;
        jumpBufferTimer = 0;
        if (fromTop) {
          playerPos.y = Math.min(playerPos.y, nearbyLad.maxY + 1.55);
        }
        updateModeUi();
      }
    }

    if (activeLadder) {
      const blend = Math.min(1, dt * 12);
      playerPos.x = THREE.MathUtils.lerp(playerPos.x, activeLadder.x, blend);
      playerPos.z = THREE.MathUtils.lerp(playerPos.z, activeLadder.z, blend);

      const climbSpeed = boost ? 9.5 : 5.8;
      let climbVel = 0;
      if (wantForward) climbVel += climbSpeed;
      if (wantBackward) climbVel -= climbSpeed;

      if (jumpBufferTimer > 0) {
        const sinY = Math.sin(yaw);
        const cosY = Math.cos(yaw);
        playerPos.x = THREE.MathUtils.clamp(playerPos.x - sinY * 1.05, -580, 580);
        playerPos.z = THREE.MathUtils.clamp(playerPos.z - cosY * 1.05, -580, 580);
        worldApi.resolveCollisions(playerPos, playerPos.y - 1.72, 0.38);
        playerVel.set(0, 6.2, 0);
        activeLadder = null;
        ladderCooldown = 0.45;
        jumpBufferTimer = 0;
        isGrounded = false;
        updateModeUi();
        return;
      }

      playerPos.y += climbVel * dt;
      const footY = playerPos.y - 1.72;

      if (climbVel > 0 && footY >= activeLadder.maxY - 0.08) {
        playerPos.x = activeLadder.exitX;
        playerPos.z = activeLadder.exitZ;
        const exitGround = Math.max(activeLadder.exitY, activeLadder.maxY - 0.2);
        playerPos.y = exitGround + 1.72;
        worldApi.resolveCollisions(playerPos, exitGround, 0.38);
        playerVel.set(0, 0, 0);
        activeLadder = null;
        ladderCooldown = 0.55;
        isGrounded = true;
        updateModeUi();
        return;
      }

      if (climbVel <= 0 && footY <= activeLadder.minY - 0.2) {
        const groundHere = Math.max(
          waterLevel - 0.35,
          worldApi.sampleSurfaceAt(playerPos.x, playerPos.z, footY)
        );
        if (footY <= groundHere + 0.15) {
          playerPos.y = groundHere + 1.72;
          playerVel.set(0, 0, 0);
          activeLadder = null;
          ladderCooldown = 0.35;
          isGrounded = true;
          updateModeUi();
          return;
        }
      }

      playerPos.y = THREE.MathUtils.clamp(
        playerPos.y,
        activeLadder.minY + 1.4,
        activeLadder.maxY + 1.75
      );
      return;
    }

    const wasGrounded = isGrounded;
    coyoteTimer = wasGrounded ? 0.12 : Math.max(0, coyoteTimer - dt);
    jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);

    const preSupportY = worldApi.sampleFootSurfaceAt(playerPos.x, playerPos.z, footYPre);
    const inWater = preSupportY < waterLevel - 0.08 && footYPre <= waterLevel + 0.08;

    const speed = inWater ? (boost ? 9.2 : 5.4) : (boost ? 18 : 8.8);
    const sinY = Math.sin(yaw);
    const cosY = Math.cos(yaw);
    forwardVec.set(-sinY, 0, -cosY);
    rightVec.set(cosY, 0, -sinY);
    moveVec.set(0, 0, 0);

    if (wantForward) moveVec.add(forwardVec);
    if (wantBackward) moveVec.sub(forwardVec);
    if (keys.KeyD || keys.ArrowRight) moveVec.add(rightVec);
    if (keys.KeyA || keys.ArrowLeft) moveVec.sub(rightVec);

    let moveDirX = 0;
    let moveDirZ = 0;
    let footYStep = footYPre;
    let steppedUpY = -Infinity;

    if (moveVec.lengthSq() > 0) {
      moveVec.normalize();
      moveDirX = moveVec.x;
      moveDirZ = moveVec.z;
      moveVec.multiplyScalar(speed * dt);
      const moveLen = moveVec.length();
      const steps = Math.max(1, Math.ceil(moveLen / 0.2));
      const sx = moveVec.x / steps;
      const sz = moveVec.z / steps;
      const stepDot = sx * sx + sz * sz;

      for (let s = 0; s < steps; s++) {
        const startX = playerPos.x;
        const startZ = playerPos.z;
        playerPos.x = THREE.MathUtils.clamp(startX + sx, -580, 580);
        playerPos.z = THREE.MathUtils.clamp(startZ + sz, -580, 580);
        worldApi.resolveCollisions(playerPos, footYStep, 0.38);

        if (stepDot > 1e-8 && (isGrounded || coyoteTimer > 0)) {
          const progress = (playerPos.x - startX) * sx + (playerPos.z - startZ) * sz;
          if (progress < stepDot * 0.72) {
            const tryX = THREE.MathUtils.clamp(startX + sx * 1.15, -580, 580);
            const tryZ = THREE.MathUtils.clamp(startZ + sz * 1.15, -580, 580);
            const upY = worldApi.sampleFootSurfaceAt(tryX, tryZ, footYStep, 0.86, moveDirX, moveDirZ);
            if (upY > footYStep + 0.04 && upY <= footYStep + 0.86) {
              const ceilAtStep = worldApi.sampleCeilingAt(tryX, tryZ, upY);
              if (ceilAtStep >= upY + 1.66) {
                stepProbePos.set(tryX, upY + 1.72, tryZ);
                worldApi.resolveCollisions(stepProbePos, upY, 0.38);
                const stepProgress = (stepProbePos.x - startX) * sx + (stepProbePos.z - startZ) * sz;
                if (stepProgress > progress + stepDot * 0.12) {
                  playerPos.x = stepProbePos.x;
                  playerPos.z = stepProbePos.z;
                  footYStep = upY;
                  if (upY > steppedUpY) steppedUpY = upY;
                }
              }
            }
          }
        }
      }
      if (steppedUpY > -Infinity) {
        playerPos.y = Math.max(playerPos.y, steppedUpY + 1.72);
        playerVel.y = Math.max(0, playerVel.y);
      }
    } else if (!isGrounded) {
      worldApi.resolveCollisions(playerPos, footYPre, 0.38);
    }

    let justJumped = false;
    if ((jumpBufferTimer > 0 || keys.Space) && (isGrounded || coyoteTimer > 0 || steppedUpY > -Infinity)) {
      playerVel.y = inWater ? 7.2 : 8.6;
      isGrounded = false;
      coyoteTimer = 0;
      jumpBufferTimer = 0;
      justJumped = true;
    }

    playerVel.y = Math.max(-45, playerVel.y - 22.0 * dt);
    playerPos.y += playerVel.y * dt;

    const footY = playerPos.y - 1.72;
    if (playerVel.y > 0) {
      const ceilY = worldApi.sampleCeilingAt(playerPos.x, playerPos.z, footY);
      if (playerPos.y > ceilY - 0.06) {
        playerPos.y = ceilY - 0.06;
        playerVel.y = 0;
      }
    }

    // Swept vertical check prevents high-speed falls from tunneling through bridges or roofs
    const footYCheck = playerVel.y <= 0 ? Math.max(footYStep, footY) : footY;
    const stepAllowance = steppedUpY > -Infinity ? 0.86 : 0.62;
    const supportY = Math.max(
      waterLevel - 0.35,
      worldApi.sampleFootSurfaceAt(playerPos.x, playerPos.z, footYCheck, stepAllowance, moveDirX, moveDirZ)
    );
    const eyeMin = supportY + 1.72;
    if (playerPos.y <= eyeMin) {
      if (playerVel.y <= 0) {
        const stepDelta = eyeMin - playerPos.y;
        playerPos.y = stepDelta > 0.04 && stepDelta < 0.88
          ? THREE.MathUtils.lerp(playerPos.y, eyeMin, Math.min(1, dt * 18))
          : eyeMin;
        playerVel.y = 0;
        isGrounded = true;
      } else {
        isGrounded = false;
      }
    } else if (wasGrounded && !justJumped && playerVel.y <= 0 && (playerPos.y - eyeMin) <= 0.42) {
      // Smoothly follow downward stairs, curbs, and bridge slopes without micro-bouncing
      playerPos.y = THREE.MathUtils.lerp(playerPos.y, eyeMin, Math.min(1, dt * 20));
      playerVel.y = 0;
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

// Wait for software GPU command completion before scheduling the next frame
function afterDraw(cb) {
  const gl = renderer.getContext();
  if (gl && typeof gl.fenceSync === 'function') {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) {
      gl.flush();
      const poll = () => {
        if (gl.isContextLost()) return;
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.SIGNALED || status === gl.WAIT_FAILED) {
          gl.deleteSync(sync);
          cb();
        } else {
          setTimeout(poll, 8);
        }
      };
      setTimeout(poll, 8);
      return;
    }
  }
  setTimeout(cb, 80);
}

function scheduleNextFrame() {
  requestAnimationFrame(tick);
}

function tick(now) {
  if (!isSoftwareGl) {
    requestAnimationFrame(tick);
  }

  if (document.hidden) {
    if (isSoftwareGl) setTimeout(scheduleNextFrame, 120);
    return;
  }

  const preset = QUALITY_PRESETS[currentPresetKey];
  const anyMoveKey =
    keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD ||
    keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight ||
    keys.Space || keys.KeyE || keys.KeyC || keys.KeyQ;
  if (anyMoveKey) markActive();

  const elevUi = worldApi?.elevators ? worldApi.elevators.getUiState() : null;
  if (elevUi?.moving) markActive();

  const isIdleCooling =
    worldReady &&
    preset.idleFps > 0 &&
    !anyMoveKey &&
    !activeDrag &&
    !activeLadder &&
    !elevUi?.moving &&
    (isGrounded || flyMode) &&
    now - lastActivityAt > 1100;

  const effectiveCap = isIdleCooling
    ? (fpsCap > 0 ? Math.min(fpsCap, preset.idleFps) : preset.idleFps)
    : fpsCap;

  if (effectiveCap > 0 && lastRenderTime > 0) {
    const minInterval = 1000 / effectiveCap;
    const jitterSlack = Math.min(6.0, minInterval * 0.22);
    if (now - lastRenderTime < minInterval - jitterSlack) {
      if (isSoftwareGl) scheduleNextFrame();
      return;
    }
  }
  const wallMs = lastRenderTime > 0 ? now - lastRenderTime : 16.67;
  lastRenderTime = now;

  const frameStart = performance.now();
  const rawDt = Math.max(0.001, (now - prevTime) / 1000);
  const dt = Math.min(0.05, rawDt);
  const visualDt = Math.min(0.15, rawDt);
  prevTime = now;
  elapsed += visualDt;

  updatePlayer(dt);

  const isMoving = Boolean(
    keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD ||
    keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight
  );
  const isSprinting = Boolean(keys.ShiftLeft || keys.ShiftRight) && isMoving;
  const targetFov = isSprinting ? (flyMode ? 72 : 69) : 65;
  if (Math.abs(camera.fov - targetFov) > 0.02) {
    camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 10, dt);
    camera.updateProjectionMatrix();
  }

  camera.position.copy(playerPos);
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;

  const nightFactor = atmosphere.getNightFactor();
  if (terrainApi) terrainApi.updateWater(visualDt, elapsed, atmosphere.getSunDir(), camera.position.y);
  if (worldApi) {
    worldApi.updateAmbient(elapsed, playerPos, nightFactor);
    lodTimer += visualDt;
    if (lodTimer >= 0.2) {
      lodTimer = 0;
      worldApi.updateLod(playerPos);
      terrainApi?.updateLod?.(playerPos, preset.farClip);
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

  hudTimer += visualDt;
  if (hudTimer >= 0.12) {
    hudTimer = 0;
    coordsEl.textContent = `X ${playerPos.x.toFixed(0)} · Z ${playerPos.z.toFixed(0)} · Alt ${playerPos.y.toFixed(1)} m`;
  }

  renderer.info.reset();
  if (usePostBloom && composer) {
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

  perfUiTimer += visualDt;
  if (perfUiTimer >= (preset.id === 'cold' ? 0.45 : 0.25)) {
    perfUiTimer = 0;
    updateTelemetryUi(isIdleCooling);
  }

  if (isSoftwareGl) {
    afterDraw(scheduleNextFrame);
  }
}

updateModeUi();
applyQualityPreset(currentPresetKey, { resetCap: false });
initWorld();
requestAnimationFrame(tick);
