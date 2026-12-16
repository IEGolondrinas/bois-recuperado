import * as THREE from 'three';
import { freezeStaticSubtree } from './renderOpt.js';

function createGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.18, 'rgba(255, 244, 214, 0.72)');
  grad.addColorStop(0.45, 'rgba(255, 210, 140, 0.24)');
  grad.addColorStop(1.0, 'rgba(255, 180, 90, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGunmetalPbrMaps() {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d');

  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d');

  const cImg = cCtx.createImageData(size, size);
  const lum = new Float32Array(size * size);

  let seed = 4177;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < size; y++) {
    const seam = (y % 64 < 2) ? -0.18 : 0;
    for (let x = 0; x < size; x++) {
      const brush = Math.sin((y / size) * Math.PI * 36) * 0.04 + (rand() - 0.5) * 0.09 + seam;
      const v = THREE.MathUtils.clamp(0.32 + brush, 0.14, 0.52);
      lum[y * size + x] = v;
      const o = (y * size + x) * 4;
      cImg.data[o] = Math.floor(v * 235);
      cImg.data[o + 1] = Math.floor(v * 244);
      cImg.data[o + 2] = Math.floor(v * 255);
      cImg.data[o + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);

  const nImg = nCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (lum[y * size + xp] - lum[y * size + xm]) * 2.4;
      const dy = (lum[yp * size + x] - lum[ym * size + x]) * 2.4;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const o = (y * size + x) * 4;
      nImg.data[o] = Math.floor((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[o + 1] = Math.floor((-dy * inv * 0.5 + 0.5) * 255);
      nImg.data[o + 2] = Math.floor((inv * 0.5 + 0.5) * 255);
      nImg.data[o + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  return { map, normalMap };
}

function createRemasteredStreetlampGeometry() {
  // Remasters the original bent-arm streetlamp (4.78m high, 1.70m reach)
  // into a chamfered cast-iron pedestal, tapered octagonal column, curved gooseneck,
  // and die-cast Cobra-head luminaire housing.
  const posArr = [];
  const nrmArr = [];
  const uvArr = [];
  const idxArr = [];
  let vOff = 0;

  function appendPart(geo) {
    const g = geo.index ? geo : geo.toNonIndexed();
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      posArr.push(p.getX(i), p.getY(i), p.getZ(i));
      nrmArr.push(n.getX(i), n.getY(i), n.getZ(i));
      uvArr.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
    if (g.index) {
      const ix = g.index;
      for (let i = 0; i < ix.count; i++) {
        idxArr.push(ix.getX(i) + vOff);
      }
    } else {
      for (let i = 0; i < p.count; i++) {
        idxArr.push(i + vOff);
      }
    }
    vOff += p.count;
    geo.dispose();
    if (g !== geo) g.dispose();
  }

  // Swept octagonal tube helper along points in the YZ plane: { y, z, r }
  function appendSweptTube(stations, segs = 8) {
    const ringCount = stations.length;
    const vertsPerRing = segs + 1;
    const startOff = vOff;

    for (let s = 0; s < ringCount; s++) {
      const cur = stations[s];
      const prev = stations[Math.max(0, s - 1)];
      const next = stations[Math.min(ringCount - 1, s + 1)];
      let ty = next.y - prev.y;
      let tz = next.z - prev.z;
      const tLen = Math.hypot(ty, tz) || 1;
      ty /= tLen;
      tz /= tLen;
      // Normal in YZ plane perpendicular to tangent
      const ny = -tz;
      const nz = ty;

      for (let k = 0; k <= segs; k++) {
        const ang = (k / segs) * Math.PI * 2 + Math.PI / segs;
        const cx = Math.cos(ang);
        const cy = Math.sin(ang);
        const px = cx * cur.r;
        const py = cur.y + ny * (cy * cur.r);
        const pz = cur.z + nz * (cy * cur.r);
        posArr.push(px, py, pz);
        nrmArr.push(cx, ny * cy, nz * cy);
        uvArr.push(k / segs, s / Math.max(1, ringCount - 1));
      }
    }

    for (let s = 0; s < ringCount - 1; s++) {
      for (let k = 0; k < segs; k++) {
        const a = startOff + s * vertsPerRing + k;
        const b = a + 1;
        const c = a + vertsPerRing;
        const d = c + 1;
        idxArr.push(a, c, b, b, c, d);
      }
    }
    vOff += ringCount * vertsPerRing;
  }

  // 1. Anchor base plate + 4 corner anchor bolts
  const flange = new THREE.CylinderGeometry(0.22, 0.24, 0.055, 8);
  flange.rotateY(Math.PI / 8);
  flange.translate(0, 0.0275, 0);
  appendPart(flange);

  for (const [bx, bz] of [[0.145, 0.145], [-0.145, 0.145], [0.145, -0.145], [-0.145, -0.145]]) {
    const bolt = new THREE.CylinderGeometry(0.022, 0.024, 0.04, 6);
    bolt.translate(bx, 0.068, bz);
    appendPart(bolt);
  }

  // 2. Decorative lower & upper collars
  const lowerCollar = new THREE.CylinderGeometry(0.145, 0.165, 0.065, 8);
  lowerCollar.rotateY(Math.PI / 8);
  lowerCollar.translate(0, 0.60, 0);
  appendPart(lowerCollar);

  const upperCollar = new THREE.CylinderGeometry(0.095, 0.102, 0.055, 8);
  upperCollar.rotateY(Math.PI / 8);
  upperCollar.translate(0, 4.15, 0);
  appendPart(upperCollar);

  // 3. Swept pedestal -> tapered shaft -> smooth curved gooseneck -> outreach arm
  appendSweptTube([
    { y: 0.05, z: 0.00, r: 0.175 },
    { y: 0.58, z: 0.00, r: 0.132 },
    { y: 0.63, z: 0.00, r: 0.115 },
    { y: 2.40, z: 0.00, r: 0.096 },
    { y: 4.14, z: 0.00, r: 0.080 },
    { y: 4.30, z: 0.04, r: 0.075 },
    { y: 4.46, z: 0.12, r: 0.072 },
    { y: 4.58, z: 0.24, r: 0.068 },
    { y: 4.66, z: 0.39, r: 0.065 },
    { y: 4.68, z: 0.58, r: 0.063 },
    { y: 4.68, z: 1.44, r: 0.054 },
  ], 8);

  // 4. Sculpted Cobra-Head die-cast luminaire housing at tip (z=1.38..1.94, y=4.62..4.78)
  const knuckle = new THREE.BoxGeometry(0.14, 0.12, 0.18);
  knuckle.translate(0, 4.685, 1.43);
  appendPart(knuckle);

  const hoodMain = new THREE.CylinderGeometry(0.19, 0.17, 0.50, 8);
  hoodMain.rotateX(Math.PI * 0.5);
  hoodMain.scale(1.0, 0.36, 1.0);
  hoodMain.translate(0, 4.695, 1.69);
  appendPart(hoodMain);

  const hoodCowl = new THREE.BoxGeometry(0.22, 0.045, 0.36);
  hoodCowl.translate(0, 4.745, 1.66);
  appendPart(hoodCowl);

  const hoodTip = new THREE.CylinderGeometry(0.08, 0.15, 0.10, 8);
  hoodTip.rotateX(Math.PI * 0.5);
  hoodTip.scale(1.0, 0.35, 1.0);
  hoodTip.translate(0, 4.69, 1.94);
  appendPart(hoodTip);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrmArr, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  geo.setIndex(idxArr);
  geo.computeBoundingSphere();
  return geo;
}

export function createNightLights(scene, streetlamps = []) {
  const nightGroup = new THREE.Group();
  nightGroup.name = 'BoisCounty NightLights';
  scene.add(nightGroup);

  const lightAnchors = []; // { x, y, z, color, intensity, distance, haloScale, pulse }

  // 1. Register the 32 remastered original Big City streetlamps (no duplicate poles)
  for (let i = 0; i < streetlamps.length; i++) {
    const s = streetlamps[i];
    lightAnchors.push({
      x: s.tx,
      y: s.by + 4.54,
      z: s.tz,
      color: 0xffca78,
      intensity: 44,
      distance: 42,
      haloScale: 5.4,
      pulse: 0,
    });
  }

  // 2. Landmark floodlights & beacons (Stadium, Skyscraper roof, Gas Stations, Airport, Military, Big Bridge)
  const landmarks = [
    // Stadium 4 tall floodlight towers + bright pitch fill
    { x: -71.0, y: 38.6, z: -97.0, color: 0xe6f2ff, intensity: 140, distance: 120, haloScale: 13.0, pulse: 0 },
    { x: -107.0, y: 38.6, z: -144.0, color: 0xe6f2ff, intensity: 140, distance: 120, haloScale: 13.0, pulse: 0 },
    { x: -170.0, y: 38.6, z: -144.0, color: 0xe6f2ff, intensity: 140, distance: 120, haloScale: 13.0, pulse: 0 },
    { x: -201.0, y: 38.6, z: -97.0, color: 0xe6f2ff, intensity: 140, distance: 120, haloScale: 13.0, pulse: 0 },
    { x: -136.5, y: 20.0, z: -93.3, color: 0xdff0ff, intensity: 185, distance: 115, haloScale: 0.0, pulse: 0 },

    // Skyscraper summit red aviation beacon
    { x: 62.2, y: 77.6, z: -24.1, color: 0xff2b2b, intensity: 35, distance: 40, haloScale: 9.5, pulse: 1 },

    // Two Gas Stations
    { x: 369.0, y: 9.2, z: -40.0, color: 0xfff1d4, intensity: 52, distance: 46, haloScale: 7.5, pulse: 0 },
    { x: -331.0, y: 8.2, z: 168.0, color: 0xfff1d4, intensity: 52, distance: 46, haloScale: 7.5, pulse: 0 },

    // Airport Hangars + Runway edge guide beacons
    { x: -383.6, y: 15.0, z: -408.0, color: 0xdbeeff, intensity: 65, distance: 55, haloScale: 8.5, pulse: 0 },
    { x: -358.0, y: 15.0, z: -410.0, color: 0xdbeeff, intensity: 65, distance: 55, haloScale: 8.5, pulse: 0 },
    { x: -405.0, y: 10.6, z: -385.0, color: 0x52a8ff, intensity: 18, distance: 26, haloScale: 4.5, pulse: 0 },
    { x: -365.0, y: 10.6, z: -385.0, color: 0x52a8ff, intensity: 18, distance: 26, haloScale: 4.5, pulse: 0 },
    { x: -405.0, y: 10.6, z: -348.0, color: 0xffaa44, intensity: 18, distance: 26, haloScale: 4.5, pulse: 0 },
    { x: -365.0, y: 10.6, z: -348.0, color: 0xffaa44, intensity: 18, distance: 26, haloScale: 4.5, pulse: 0 },

    // Military Base perimeter floodlights
    { x: -374.0, y: 15.5, z: -250.0, color: 0xffdca0, intensity: 55, distance: 54, haloScale: 7.5, pulse: 0 },
    { x: -396.0, y: 13.5, z: -268.0, color: 0xffdca0, intensity: 40, distance: 45, haloScale: 6.5, pulse: 0 },

    // Big Bridge span deck lamps
    { x: -318.0, y: 9.8, z: 143.9, color: 0xffc870, intensity: 34, distance: 38, haloScale: 6.0, pulse: 0 },
    { x: -299.1, y: 9.8, z: 143.9, color: 0xffc870, intensity: 34, distance: 38, haloScale: 6.0, pulse: 0 },
    { x: -280.0, y: 9.8, z: 143.9, color: 0xffc870, intensity: 34, distance: 38, haloScale: 6.0, pulse: 0 },
  ];

  for (const lm of landmarks) {
    lightAnchors.push(lm);
  }

  // Build InstancedMesh for the 32 remastered original streetlamp poles (visible day & night)
  const gunmetal = createGunmetalPbrMaps();
  const poleGeo = createRemasteredStreetlampGeometry();
  const poleMat = new THREE.MeshStandardMaterial({
    map: gunmetal.map,
    normalMap: gunmetal.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    color: 0xffffff,
    metalness: 0.78,
    roughness: 0.36,
    envMapIntensity: 1.15,
  });

  const lampCount = streetlamps.length;
  const polesMesh = new THREE.InstancedMesh(poleGeo, poleMat, Math.max(1, lampCount));
  polesMesh.name = 'Remastered Streetlamps';
  polesMesh.castShadow = true;
  polesMesh.receiveShadow = true;

  // Frosted glass luminaire diffuser lenses tucked inside the Cobra-head housings
  const bulbGeo = new THREE.SphereGeometry(1, 10, 6);
  bulbGeo.scale(0.13, 0.048, 0.21);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    roughness: 0.22,
    metalness: 0.06,
    emissive: new THREE.Color(0xffd288),
    emissiveIntensity: 0.06,
  });
  const bulbsMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, Math.max(1, lampCount));
  bulbsMesh.name = 'Streetlamp Diffusers';

  const dummy = new THREE.Object3D();
  for (let i = 0; i < lampCount; i++) {
    const s = streetlamps[i];
    dummy.position.set(s.bx, s.by, s.bz);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    polesMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(s.tx, s.by + 4.62, s.tz);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.updateMatrix();
    bulbsMesh.setMatrixAt(i, dummy.matrix);
  }
  polesMesh.instanceMatrix.needsUpdate = true;
  bulbsMesh.instanceMatrix.needsUpdate = true;

  const islandSphere = new THREE.Sphere(new THREE.Vector3(0, 30, 0), 750);
  polesMesh.boundingSphere = islandSphere;
  bulbsMesh.boundingSphere = islandSphere;
  if (lampCount > 0) {
    nightGroup.add(polesMesh);
    nightGroup.add(bulbsMesh);
  }

  // GPU-billboarded additive glow halos across streetlamps & landmarks
  const haloAnchors = lightAnchors.filter((a) => a.haloScale > 0);
  const haloTex = createGlowTexture();
  const haloOpacityUniform = { value: 0 };
  const haloTimeUniform = { value: 0 };

  const haloGeo = new THREE.PlaneGeometry(1, 1);
  const haloPulseArr = new Float32Array(Math.max(1, haloAnchors.length));
  for (let i = 0; i < haloAnchors.length; i++) {
    haloPulseArr[i] = haloAnchors[i].pulse ? 1.0 : 0.0;
  }
  haloGeo.setAttribute('aPulse', new THREE.InstancedBufferAttribute(haloPulseArr, 1));

  const haloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });

  haloMat.onBeforeCompile = (shader) => {
    shader.uniforms.uHaloOpacity = haloOpacityUniform;
    shader.uniforms.uHaloTime = haloTimeUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aPulse;
        varying float vIsBeacon;`
      )
      .replace(
        '#include <project_vertex>',
        `#ifdef USE_INSTANCING
          vec4 instWorld = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float hScale = length(instanceMatrix[0].xyz);
          vIsBeacon = aPulse;
          vec4 mvPosition = viewMatrix * instWorld;
          mvPosition.xy += position.xy * hScale;
          gl_Position = projectionMatrix * mvPosition;
        #else
          vIsBeacon = 0.0;
          #include <project_vertex>
        #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uHaloOpacity;
        uniform float uHaloTime;
        varying float vIsBeacon;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float beaconPulse = vIsBeacon > 0.5 ? (0.25 + 0.75 * pow(0.5 + 0.5 * sin(uHaloTime * 3.8), 2.0)) : 1.0;
        diffuseColor.a *= uHaloOpacity * beaconPulse;`
      );
  };

  const halosMesh = new THREE.InstancedMesh(haloGeo, haloMat, Math.max(1, haloAnchors.length));
  halosMesh.name = 'Night Light Halos';
  halosMesh.visible = false;
  halosMesh.boundingSphere = islandSphere;

  const tmpCol = new THREE.Color();
  for (let i = 0; i < haloAnchors.length; i++) {
    const a = haloAnchors[i];
    dummy.position.set(a.x, a.y, a.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(a.haloScale, a.haloScale, a.haloScale);
    dummy.updateMatrix();
    halosMesh.setMatrixAt(i, dummy.matrix);
    tmpCol.setHex(a.color);
    halosMesh.setColorAt(i, tmpCol);
  }
  halosMesh.instanceMatrix.needsUpdate = true;
  if (halosMesh.instanceColor) halosMesh.instanceColor.needsUpdate = true;
  if (haloAnchors.length > 0) nightGroup.add(halosMesh);

  // Dynamic pool: up to 8 consistent 360-degree PointLights for the nearest active fixtures
  // Hidden during daytime so daytime fragment shaders incur zero PointLight evaluations
  const POOL_SIZE = 8;
  let maxActiveLights = POOL_SIZE;
  let nightActive = false;
  let currentPotatoMode = false;
  let currentPbrMaps = true;
  const poleNormalMap = gunmetal.normalMap;
  const lightPool = [];

  for (let i = 0; i < POOL_SIZE; i++) {
    const pl = new THREE.PointLight(0xffc670, 0, 46, 1.45);
    pl.castShadow = false;
    pl.visible = false;
    nightGroup.add(pl);
    lightPool.push(pl);
  }

  freezeStaticSubtree(nightGroup, lightPool);

  function syncPoolVisibility() {
    const activeCap = nightActive ? Math.min(POOL_SIZE, maxActiveLights) : 0;
    for (let i = 0; i < POOL_SIZE; i++) {
      const vis = i < activeCap;
      if (lightPool[i].visible !== vis) {
        lightPool[i].visible = vis;
      }
      if (!vis) {
        lightPool[i].intensity = 0;
      }
    }
  }

  const nearestIdx = new Int32Array(POOL_SIZE);
  const nearestDistSq = new Float64Array(POOL_SIZE);

  function updateNightLights(elapsed, playerPos, nightFactor) {
    const nextActive = nightFactor > 0.02;
    if (nextActive !== nightActive) {
      nightActive = nextActive;
      syncPoolVisibility();
    }

    bulbsMesh.visible = !currentPotatoMode;
    if (!currentPotatoMode) {
      bulbMat.emissiveIntensity = nightActive ? 0.25 + nightFactor * 2.4 : 0.04;
    }
    halosMesh.visible = nightActive;
    haloOpacityUniform.value = THREE.MathUtils.clamp(nightFactor * 0.96, 0, 1);
    haloTimeUniform.value = elapsed;

    const activeCap = nightActive ? Math.min(POOL_SIZE, maxActiveLights) : 0;
    if (activeCap <= 0) {
      return;
    }

    for (let i = 0; i < activeCap; i++) {
      nearestIdx[i] = -1;
      nearestDistSq[i] = 1e12;
    }

    const px = playerPos.x;
    const py = playerPos.y;
    const pz = playerPos.z;
    for (let i = 0; i < lightAnchors.length; i++) {
      const a = lightAnchors[i];
      const dx = a.x - px;
      const dy = a.y - py;
      const dz = a.z - pz;
      const d2 = dx * dx + dy * dy * 0.35 + dz * dz;
      if (d2 >= nearestDistSq[activeCap - 1]) continue;

      let pos = activeCap - 1;
      while (pos > 0 && d2 < nearestDistSq[pos - 1]) {
        nearestDistSq[pos] = nearestDistSq[pos - 1];
        nearestIdx[pos] = nearestIdx[pos - 1];
        pos--;
      }
      nearestDistSq[pos] = d2;
      nearestIdx[pos] = i;
    }

    // Never flip lgt.visible inside the active pool: keep intensity=0 instead so NUM_POINT_LIGHTS never recompiles shaders mid-walk
    for (let i = 0; i < activeCap; i++) {
      const lgt = lightPool[i];
      const idx = nearestIdx[i];
      if (idx < 0) {
        lgt.intensity = 0;
        continue;
      }
      const a = lightAnchors[idx];
      const fade = 1.0 - THREE.MathUtils.smoothstep(Math.sqrt(nearestDistSq[i]), 85, 165);
      const pulseMul = a.pulse ? 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 3.8), 2) : 1.0;
      const finalIntensity = a.intensity * nightFactor * fade * pulseMul;
      if (finalIntensity <= 0.01) {
        lgt.intensity = 0;
        continue;
      }
      lgt.position.set(a.x, a.y, a.z);
      if (lgt.userData.lastHex !== a.color) {
        lgt.color.setHex(a.color);
        lgt.userData.lastHex = a.color;
      }
      lgt.distance = a.distance;
      lgt.intensity = finalIntensity;
    }
  }

  return {
    nightGroup,
    lampCount,
    updateNightLights,
    setMaxLights: (count) => {
      const nextCap = Math.max(0, Math.min(POOL_SIZE, count | 0));
      if (nextCap !== maxActiveLights) {
        maxActiveLights = nextCap;
        syncPoolVisibility();
      }
    },
    setQuality: ({ pbrMaps = true, potatoMode = false, shadows = true, poleShadows = false } = {}) => {
      currentPotatoMode = Boolean(potatoMode);
      const usePbr = pbrMaps !== false && !currentPotatoMode;
      if (usePbr !== currentPbrMaps) {
        currentPbrMaps = usePbr;
        const hadNormal = Boolean(poleMat.normalMap);
        poleMat.normalMap = usePbr ? poleNormalMap : null;
        poleMat.normalScale.set(usePbr ? 0.7 : 0, usePbr ? 0.7 : 0);
        poleMat.envMapIntensity = usePbr ? 1.15 : 0.0;
        if (Boolean(poleMat.normalMap) !== hadNormal) {
          poleMat.needsUpdate = true;
        }
      }
      const allowReceive = Boolean(shadows && !currentPotatoMode);
      polesMesh.castShadow = Boolean(poleShadows && allowReceive);
      polesMesh.receiveShadow = allowReceive;
      bulbsMesh.visible = !currentPotatoMode;
    },
    setAllowShadows: () => {},
  };
}
