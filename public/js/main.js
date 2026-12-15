import * as THREE from 'three';
import { createTerrainAndWater } from './terrain.js';
import { createWorld } from './world.js';
import { createSkyAndLighting } from './atmosphere.js';
import { createNightLights } from './nightlights.js';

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

// Detect software WebGL rasterizers to adjust pixel ratio & frame pacing cleanly
function detectSoftwareGl(renderer) {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const str = dbg
      ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    return /SwiftShader|llvmpipe|Software|ANGLE.*WARP/i.test(String(str || ''));
  } catch {
    return false;
  }
}

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
const isSoftwareGl = detectSoftwareGl(renderer);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
view.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.25, 4200);
camera.rotation.order = 'YXZ';

const atmosphere = createSkyAndLighting(scene, renderer, isSoftwareGl);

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

const keys = Object.create(null);
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const moveVec = new THREE.Vector3();

let worldApi = null;
let terrainApi = null;
let nightApi = null;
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

    setProgress(70, 'Cargando edificios, puentes y 6,982 árboles...');
    worldApi = await createWorld(renderer, manifestData, terrainApi.groundAt);
    scene.add(worldApi.structuresGroup);
    scene.add(worldApi.treesGroup);

    nightApi = createNightLights(scene, worldApi.streetlamps);

    // Spawn cleanly in Big City overlooking downtown and pre-compile all GPU shaders
    teleportToPoi(manifestData.pois[0]);
    camera.position.copy(playerPos);
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
    atmosphere.updateAtmosphere(0, playerPos);
    renderer.compile(scene, camera);

    worldReady = true;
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
});

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyV' && worldReady) {
    flyMode = !flyMode;
    playerVel.set(0, 0, 0);
    updateModeUi();
  } else if (e.code === 'KeyH') {
    dockWrap.classList.toggle('collapsed');
    dockToggle.textContent = dockWrap.classList.contains('collapsed')
      ? 'Panel (H) ▲'
      : 'Panel (H) ▼';
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
});

document.addEventListener('mousemove', (e) => {
  if (pointerLocked) {
    yaw -= e.movementX * 0.0022;
    pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0022, -1.48, 1.48);
  } else if (activeDrag) {
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    yaw -= dx * 0.0036;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.0036, -1.48, 1.48);
  }
});

renderer.domElement.addEventListener('mousedown', (e) => {
  if (!worldReady) return;
  if (!dragLookActive && startModal.classList.contains('hidden')) {
    renderer.domElement.requestPointerLock?.();
  } else if (dragLookActive) {
    activeDrag = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  }
});

window.addEventListener('mouseup', () => {
  activeDrag = false;
});

renderer.domElement.addEventListener(
  'touchstart',
  (e) => {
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
  renderer.domElement.requestPointerLock?.();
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
    atmosphere.applyPreset(btn.dataset.light);
  });
});

btnLayerStruct.addEventListener('click', () => {
  if (!worldApi) return;
  const next = !worldApi.structuresGroup.visible;
  worldApi.structuresGroup.visible = next;
  btnLayerStruct.classList.toggle('active', next);
});

btnLayerTrees.addEventListener('click', () => {
  if (!worldApi) return;
  const next = !worldApi.treesGroup.visible;
  worldApi.treesGroup.visible = next;
  btnLayerTrees.classList.toggle('active', next);
});

btnLayerWater.addEventListener('click', () => {
  if (!terrainApi) return;
  const next = !terrainApi.waterMesh.visible;
  terrainApi.waterMesh.visible = next;
  btnLayerWater.classList.toggle('active', next);
});

// Zero-GC render & physics loop
let prevTime = performance.now();
let elapsed = 0;
let hudTimer = 0;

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
    } else {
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

function tick(now) {
  const dt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;
  elapsed += dt;

  updatePlayer(dt);

  camera.position.copy(playerPos);
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;

  if (terrainApi) terrainApi.updateWater(dt, elapsed);
  if (worldApi) worldApi.updateTrees(elapsed);
  atmosphere.updateAtmosphere(elapsed, playerPos);
  if (nightApi) nightApi.updateNightLights(elapsed, playerPos, atmosphere.getNightFactor());

  hudTimer += dt;
  if (hudTimer >= 0.1) {
    hudTimer = 0;
    coordsEl.textContent = `X ${playerPos.x.toFixed(0)} · Z ${playerPos.z.toFixed(0)} · Alt ${playerPos.y.toFixed(1)} m`;
  }

  renderer.render(scene, camera);

  if (isSoftwareGl) {
    setTimeout(() => requestAnimationFrame(tick), 16);
  } else {
    requestAnimationFrame(tick);
  }
}

updateModeUi();
initWorld();
requestAnimationFrame(tick);
