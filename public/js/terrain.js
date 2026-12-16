import * as THREE from 'three';
import { freezeStaticSubtree } from './renderOpt.js';

function makeRand(seedInit) {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function hash2(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicValueNoise(nx, ny, period, seed) {
  const px = nx * period;
  const py = ny * period;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const fx = px - x0;
  const fy = py - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, period, seed);
  const b = hash2(x0 + 1, y0, period, seed);
  const c = hash2(x0, y0 + 1, period, seed);
  const d = hash2(x0 + 1, y0 + 1, period, seed);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}

function periodicFbm(nx, ny, basePeriod, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += periodicValueNoise(nx, ny, p, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function createTerrainDetailTextures(maxAnisotropy) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');
  const cImg = cCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  const bImg = bCtx.createImageData(size, size);

  const rand = makeRand(91042);

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const i = (y * size + x) * 4;

      // Multi-octave seamless organic noise (zero regular grid or checkerboard artifacts)
      const fbmGrass = periodicFbm(nx, ny, 8, 4, 17);
      const fbmRoad = periodicFbm(nx, ny, 16, 4, 53);
      const fbmRock = periodicFbm(nx, ny, 6, 4, 109);
      const g1 = rand();
      const g2 = rand();

      // R: organic meadow tufts, G: crushed asphalt aggregate, B: cliff strata & stone grit
      const grassVal = Math.floor(THREE.MathUtils.clamp(fbmGrass * 195 + g1 * 62, 18, 245));
      const roadVal = Math.floor(THREE.MathUtils.clamp(85 + fbmRoad * 105 + (g2 - 0.5) * 72, 24, 232));
      const rockVal = Math.floor(THREE.MathUtils.clamp(fbmRock * 200 + (g1 - 0.5) * 64, 16, 246));

      cImg.data[i] = grassVal;
      cImg.data[i + 1] = roadVal;
      cImg.data[i + 2] = rockVal;
      cImg.data[i + 3] = 255;

      const bumpH = Math.floor(
        THREE.MathUtils.clamp(fbmGrass * 115 + fbmRock * 95 + (g1 - 0.5) * 58, 12, 246)
      );
      bImg.data[i] = bumpH;
      bImg.data[i + 1] = bumpH;
      bImg.data[i + 2] = bumpH;
      bImg.data[i + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Batched organic grass blade streaks & small pebbles (avoids 18k save/restore calls)
  cCtx.lineWidth = 1.4;
  bCtx.lineWidth = 1.6;
  const drawBladeBatch = (count, colorStyle, bumpStyle) => {
    cCtx.strokeStyle = colorStyle;
    bCtx.strokeStyle = bumpStyle;
    cCtx.beginPath();
    bCtx.beginPath();
    for (let k = 0; k < count; k++) {
      const x = rand() * size;
      const y = rand() * size;
      const ang = (rand() - 0.5) * 0.7;
      const len = 2.5 + rand() * 5.0;
      const dx = Math.sin(ang) * len;
      const dy = Math.cos(ang) * len;
      cCtx.moveTo(x, y);
      cCtx.lineTo(x + dx, y + dy);
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + dx * 0.85, y + dy * 0.85);
    }
    cCtx.stroke();
    bCtx.stroke();
  };
  drawBladeBatch(2600, 'rgba(210, 132, 128, 0.28)', 'rgba(205, 205, 205, 0.24)');
  drawBladeBatch(2600, 'rgba(68, 118, 110, 0.28)', 'rgba(62, 62, 62, 0.24)');

  const detailTex = new THREE.CanvasTexture(colorCanvas);
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  detailTex.anisotropy = maxAnisotropy;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(170, 170);
  bumpTex.anisotropy = maxAnisotropy;

  return { detailTex, bumpTex };
}

function createWaterNormalMap(maxAnisotropy) {
  const size = 256;
  const hMap = new Float32Array(size * size);
  const rand = makeRand(40419);

  // Sum 12 randomized periodic wave components at varied angles to prevent diagonal stripe moire
  const waves = [];
  for (let w = 0; w < 12; w++) {
    const freqScale = w < 4 ? 2 : w < 8 ? 5 : 9;
    let kx = Math.round((rand() - 0.5) * 2 * freqScale);
    let ky = Math.round((rand() - 0.5) * 2 * freqScale);
    if (kx === 0 && ky === 0) kx = freqScale;
    waves.push({
      kx,
      ky,
      phase: rand() * Math.PI * 2,
      amp: 1 / (1 + Math.hypot(kx, ky) * 0.65),
    });
  }

  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      let h = 0;
      for (let w = 0; w < waves.length; w++) {
        const wv = waves[w];
        h += Math.sin(u * wv.kx + v * wv.ky + wv.phase) * wv.amp;
      }
      hMap[y * size + x] = h;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const strength = 1.9;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (hMap[y * size + xp] - hMap[y * size + xm]) * strength;
      const dy = (hMap[yp * size + x] - hMap[ym * size + x]) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const nx = -dx * inv;
      const ny = -dy * inv;
      const nz = inv;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(52, 52);
  tex.anisotropy = maxAnisoCheck(maxAnisotropy);
  return tex;
}

function maxAnisoCheck(maxAnisotropy) {
  return Math.max(1, maxAnisotropy || 1);
}

function extractImagePixels(img) {
  if (!img || !img.width || !img.height) return null;
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  return {
    w: img.width,
    h: img.height,
    data: ctx.getImageData(0, 0, img.width, img.height).data,
  };
}

export async function createTerrainAndWater(renderer, terrainMeta) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const loader = new THREE.TextureLoader();

  const [heightBuf, splatRgbTex, splatRoadTex] = await Promise.all([
    fetch('/map/heightmap.bin').then((r) => {
      if (!r.ok) throw new Error(`heightmap.bin HTTP ${r.status}`);
      return r.arrayBuffer();
    }),
    loader.loadAsync('/map/splat_rgb.png'),
    loader.loadAsync('/map/splat_road.png'),
  ]);

  splatRgbTex.wrapS = splatRgbTex.wrapT = THREE.ClampToEdgeWrapping;
  splatRoadTex.wrapS = splatRoadTex.wrapT = THREE.ClampToEdgeWrapping;
  splatRgbTex.anisotropy = maxAniso;
  splatRoadTex.anisotropy = maxAniso;

  const N = terrainMeta.width;
  const size = terrainMeta.sizeXZ;
  const hScale = terrainMeta.heightScale;
  const hDivisor = terrainMeta.heightDivisor;
  const heights = new Int16Array(heightBuf);

  function groundAt(x, z) {
    // Unity TerrainData heightmap is stored transposed [x, z] relative to Three.js (x, -z)
    const fx = THREE.MathUtils.clamp(((size / 2 - z) / size) * (N - 1), 0, N - 1);
    const fz = THREE.MathUtils.clamp(((x + size / 2) / size) * (N - 1), 0, N - 1);
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const x1 = Math.min(N - 1, x0 + 1);
    const z1 = Math.min(N - 1, z0 + 1);
    const tx = fx - x0;
    const tz = fz - z0;
    const h00 = heights[z0 * N + x0];
    const h10 = heights[z0 * N + x1];
    const h01 = heights[z1 * N + x0];
    const h11 = heights[z1 * N + x1];
    const h0 = h00 + (h10 - h00) * tx;
    const h1 = h01 + (h11 - h01) * tx;
    return ((h0 + (h1 - h0) * tz) / hDivisor) * hScale;
  }

  // Precompute full 513x513 positions, UVs, and seamless normals before slicing into 4x4 chunks
  const fullPos = new Float32Array(N * N * 3);
  const fullUv = new Float32Array(N * N * 2);
  const fullNrm = new Float32Array(N * N * 3);

  let p = 0;
  let u = 0;
  for (let gz = 0; gz < N; gz++) {
    for (let gx = 0; gx < N; gx++) {
      const h = (heights[gx * N + gz] / hDivisor) * hScale;
      fullPos[p++] = -size / 2 + (gx / (N - 1)) * size;
      fullPos[p++] = h;
      fullPos[p++] = size / 2 - (gz / (N - 1)) * size;
      fullUv[u++] = gx / (N - 1);
      fullUv[u++] = gz / (N - 1);
    }
  }

  // Central-difference smooth terrain normals across the entire island (zero chunk-seam artifacts)
  const cellStep = size / (N - 1);
  for (let gz = 0; gz < N; gz++) {
    const gz0 = Math.max(0, gz - 1);
    const gz1 = Math.min(N - 1, gz + 1);
    const dzSpan = (gz1 - gz0) * cellStep;
    for (let gx = 0; gx < N; gx++) {
      const gx0 = Math.max(0, gx - 1);
      const gx1 = Math.min(N - 1, gx + 1);
      const dxSpan = (gx1 - gx0) * cellStep;

      const hL = (heights[gx0 * N + gz] / hDivisor) * hScale;
      const hR = (heights[gx1 * N + gz] / hDivisor) * hScale;
      const hD = (heights[gx * N + gz0] / hDivisor) * hScale;
      const hU = (heights[gx * N + gz1] / hDivisor) * hScale;

      // Tangent X = (dxSpan, hR - hL, 0), Tangent Z = (0, hU - hD, -dzSpan)
      // Cross(TangentX, TangentZ) = (-(hR - hL) * dzSpan, dxSpan * dzSpan, dxSpan * (hU - hD))
      let nx = -(hR - hL) / dxSpan;
      let ny = 1.0;
      let nz = (hU - hD) / dzSpan;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const o = (gz * N + gx) * 3;
      fullNrm[o] = nx * inv;
      fullNrm[o + 1] = ny * inv;
      fullNrm[o + 2] = nz * inv;
    }
  }

  const { detailTex, bumpTex } = createTerrainDetailTextures(maxAniso);
  const terrainShaderQuality = { value: 2.0 };

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    bumpMap: bumpTex,
    bumpScale: 0.42,
  });

  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSplatRgb = { value: splatRgbTex };
    shader.uniforms.uSplatRoad = { value: splatRoadTex };
    shader.uniforms.uDetailTex = { value: detailTex };
    shader.uniforms.uTerrainQuality = terrainShaderQuality;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vTerrainUv;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTerrainUv = uv;
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uSplatRgb;
        uniform sampler2D uSplatRoad;
        uniform sampler2D uDetailTex;
        uniform float uTerrainQuality;
        varying vec2 vTerrainUv;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNormal;

        float tHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }

        float tNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x),
            mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float tFbm(vec2 p) {
          float s = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 3; i++) {
            s += a * tNoise(p);
            p = rot * p * 2.07;
            a *= 0.5;
          }
          return s;
        }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 splat = texture2D(uSplatRgb, vTerrainUv).rgb;
        float roadMask = texture2D(uSplatRoad, vTerrainUv).r;
        float splatSum = splat.r + splat.g + splat.b + 0.0001;
        splat /= splatSum;

        float tMicroH = 0.5;
        float tRoadAlpha = 0.0;
        if (uTerrainQuality < -0.5) {
          // Modo Hielo: flat untextured low-poly PS1 colors with zero detail/noise cost
          vec3 flatGrass = vec3(0.14, 0.31, 0.07);
          vec3 flatDirt = vec3(0.28, 0.21, 0.13);
          vec3 flatGround = vec3(0.21, 0.19, 0.12);
          vec3 flatCol = flatDirt * splat.r + flatGround * splat.g + flatGrass * splat.b;
          float flatShore = 1.0 - smoothstep(2.0, 3.1, vTerrainWorldPos.y);
          flatCol = mix(flatCol, vec3(0.45, 0.39, 0.28), flatShore);
          float flatRoad = step(0.38, roadMask);
          diffuseColor.rgb *= mix(flatCol, vec3(0.14, 0.145, 0.155), flatRoad);
        } else {
          // World-space multi-scale detail + non-repeating procedural FBM (zero grid tiling)
          vec3 dNear = texture2D(uDetailTex, vTerrainWorldPos.xz * (uTerrainQuality > 0.5 ? 0.24 : 0.11)).rgb;
          vec3 dMid = uTerrainQuality > 0.5 ? texture2D(uDetailTex, vTerrainWorldPos.xz * 0.052).rgb : vec3(0.5);
          vec3 dFar = uTerrainQuality > 1.5 ? texture2D(uDetailTex, vTerrainWorldPos.xz * 0.012).rgb : dMid;

          float macroPatch = uTerrainQuality > 0.5 ? tFbm(vTerrainWorldPos.xz * 0.038) : 0.5;
          float mesoPatch = uTerrainQuality > 0.5 ? tFbm(vTerrainWorldPos.xz * 0.28 + 11.3) : 0.5;
          float edgeBreak = uTerrainQuality > 0.5 ? (mesoPatch - 0.5) * 0.14 : 0.0;

          vec3 dirtCol = mix(vec3(0.28, 0.20, 0.12), vec3(0.42, 0.31, 0.19), macroPatch * 0.65 + dMid.b * 0.35) * (0.76 + 0.48 * dNear.b);
          vec3 groundCol = mix(vec3(0.20, 0.18, 0.11), vec3(0.30, 0.26, 0.16), dMid.r * 0.55 + macroPatch * 0.45) * (0.76 + 0.48 * dNear.r);

          // Rich multi-tone sunlit meadow (deep forest clover <-> warm olive-emerald pasture)
          vec3 deepMeadow = vec3(0.085, 0.215, 0.045);
          vec3 lushGrass = vec3(0.165, 0.345, 0.075);
          vec3 sunlitGrass = vec3(0.265, 0.435, 0.105);
          vec3 grassBase = mix(deepMeadow, lushGrass, smoothstep(0.22, 0.72, macroPatch * 0.65 + dFar.r * 0.35));
          grassBase = mix(grassBase, sunlitGrass, smoothstep(0.52, 0.88, mesoPatch * 0.60 + dMid.r * 0.40) * 0.72);
          vec3 grassCol = grassBase * (0.76 + 0.48 * dNear.r);

          vec3 baseCol = dirtCol * splat.r + groundCol * splat.g + grassCol * splat.b;

          float shoreBlend = 1.0 - smoothstep(1.9, 3.8, vTerrainWorldPos.y);
          vec3 sandCol = mix(vec3(0.52, 0.45, 0.32), vec3(0.42, 0.35, 0.24), dMid.b) * (0.82 + 0.36 * dNear.b);
          float wetShore = 1.0 - smoothstep(1.55, 2.38, vTerrainWorldPos.y);
          sandCol *= mix(1.0, 0.56, wetShore);
          baseCol = mix(baseCol, sandCol, shoreBlend * (1.0 - smoothstep(0.18, 0.55, roadMask) * 0.92));

          // Crisp dark charcoal-slate asphalt + organic earthy gravel shoulder (eliminates blurry pale halo)
          float perturbedRoad = clamp(roadMask + edgeBreak * smoothstep(0.06, 0.55, roadMask), 0.0, 1.0);
          float roadAlpha = smoothstep(0.26, 0.52, perturbedRoad);
          float roadCenter = smoothstep(0.52, 0.88, perturbedRoad);
          float vergeBand = smoothstep(0.12, 0.25, perturbedRoad) * (1.0 - smoothstep(0.27, 0.46, perturbedRoad));
          vec3 vergeCol = mix(vec3(0.15, 0.13, 0.095), vec3(0.24, 0.21, 0.16), dNear.b) * (0.82 + 0.36 * mesoPatch);

          float tarmacPatch = mix(0.84, 1.14, macroPatch * 0.55 + dMid.g * 0.45);
          vec3 edgeAsphalt = vec3(0.135, 0.140, 0.150);
          vec3 wornAsphalt = vec3(0.088, 0.092, 0.102);
          vec3 asphaltCol = mix(edgeAsphalt, wornAsphalt, roadCenter) * tarmacPatch * (0.80 + 0.42 * dNear.g);

          baseCol = mix(baseCol, vergeCol, vergeBand * 0.82);
          baseCol = mix(baseCol, asphaltCol, roadAlpha);

          float slope = 1.0 - clamp(vTerrainWorldNormal.y, 0.0, 1.0);
          float rockMask = smoothstep(0.11, 0.29, slope);
          float strata = uTerrainQuality > 1.5
            ? 0.72 + 0.28 * sin(vTerrainWorldPos.y * 2.9 + dFar.b * 5.2 + macroPatch * 3.4)
            : 0.90;
          vec3 cliffCol = mix(vec3(0.21, 0.20, 0.19), vec3(0.36, 0.34, 0.31), dMid.b) * (0.68 + 0.62 * dNear.b) * strata;
          baseCol = mix(baseCol, cliffCol, rockMask * (1.0 - roadAlpha * 0.72) * 0.94);

          tMicroH = mix(dNear.r * 0.48 + mesoPatch * 0.34 + dMid.r * 0.18, dNear.b * 0.62 + strata * 0.38, rockMask);
          tMicroH = mix(tMicroH, dNear.g * 0.42, roadAlpha);
          tRoadAlpha = roadAlpha;

          diffuseColor.rgb *= baseCol;
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (uTerrainQuality > 0.5) {
          vec3 dPdx = dFdx(vViewPosition);
          vec3 dPdy = dFdy(vViewPosition);
          float dHdx = dFdx(tMicroH);
          float dHdy = dFdy(tMicroH);
          vec3 surfGrad = cross(normal, dPdy) * dHdx + cross(dPdx, normal) * dHdy;
          float det = dot(dPdx, dPdx) + dot(dPdy, dPdy);
          if (det > 1e-8) {
            float reliefAmt = mix(0.32, 0.52, step(1.5, uTerrainQuality)) * mix(1.0, 0.34, tRoadAlpha);
            normal = normalize(normal - surfGrad * (reliefAmt / sqrt(det)));
          }
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uTerrainQuality > 0.5) {
          float rRoad = texture2D(uSplatRoad, vTerrainUv).r;
          float rWet = 1.0 - smoothstep(1.65, 2.45, vTerrainWorldPos.y);
          roughnessFactor = mix(roughnessFactor, 0.78, smoothstep(0.24, 0.65, rRoad));
          roughnessFactor = mix(roughnessFactor, 0.26, rWet * 0.78);
        }`
      );
  };

  // Slice 513x513 grid into 4x4 (16) frustum-culled terrain tiles of 129x129 vertices
  const terrainMesh = new THREE.Group();
  terrainMesh.name = 'BoisCounty Terrain';
  const tileQuads = (N - 1) / 4; // 128
  const tileVerts = tileQuads + 1; // 129

  function buildStridedTileIndex(stride) {
    const q = tileQuads / stride;
    const idx = new Uint16Array(q * q * 6);
    let tk = 0;
    for (let tz = 0; tz < tileQuads; tz += stride) {
      for (let tx = 0; tx < tileQuads; tx += stride) {
        const a = tz * tileVerts + tx;
        const b = a + stride;
        const c = a + tileVerts * stride;
        const d = c + stride;
        idx[tk++] = a;
        idx[tk++] = b;
        idx[tk++] = c;
        idx[tk++] = b;
        idx[tk++] = d;
        idx[tk++] = c;
      }
    }
    return new THREE.BufferAttribute(idx, 1);
  }

  const fullTileIdxAttr = buildStridedTileIndex(1);
  const halfTileIdxAttr = buildStridedTileIndex(2);
  const quarterTileIdxAttr = buildStridedTileIndex(4);
  const potatoTileIdxAttr = buildStridedTileIndex(8);
  const tileGeos = [];

  for (let cz = 0; cz < 4; cz++) {
    const gzStart = cz * tileQuads;
    for (let cx = 0; cx < 4; cx++) {
      const gxStart = cx * tileQuads;
      const tPos = new Float32Array(tileVerts * tileVerts * 3);
      const tNrm = new Float32Array(tileVerts * tileVerts * 3);
      const tUv = new Float32Array(tileVerts * tileVerts * 2);

      let tp = 0;
      let tu = 0;
      for (let tz = 0; tz < tileVerts; tz++) {
        const gz = gzStart + tz;
        for (let tx = 0; tx < tileVerts; tx++) {
          const gx = gxStart + tx;
          const src3 = (gz * N + gx) * 3;
          const src2 = (gz * N + gx) * 2;
          tPos[tp] = fullPos[src3];
          tPos[tp + 1] = fullPos[src3 + 1];
          tPos[tp + 2] = fullPos[src3 + 2];
          tNrm[tp] = fullNrm[src3];
          tNrm[tp + 1] = fullNrm[src3 + 1];
          tNrm[tp + 2] = fullNrm[src3 + 2];
          tp += 3;
          tUv[tu] = fullUv[src2];
          tUv[tu + 1] = fullUv[src2 + 1];
          tu += 2;
        }
      }

      const tileGeo = new THREE.BufferGeometry();
      tileGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
      tileGeo.setAttribute('normal', new THREE.BufferAttribute(tNrm, 3));
      tileGeo.setAttribute('uv', new THREE.BufferAttribute(tUv, 2));
      tileGeo.setIndex(fullTileIdxAttr);
      tileGeo.computeBoundingSphere();
      tileGeos.push(tileGeo);

      const tileMesh = new THREE.Mesh(tileGeo, terrainMat);
      tileMesh.receiveShadow = true;
      tileMesh.name = `TerrainTile_${cx}_${cz}`;
      terrainMesh.add(tileMesh);
    }
  }

  // Encode exact bathymetry DataTexture (256x256) so water shader renders coastal shallows & shoreline foam
  const B = 256;
  const bathData = new Uint8Array(B * B * 4);
  for (let iz = 0; iz < B; iz++) {
    const wz = -size / 2 + (iz / (B - 1)) * size;
    for (let ix = 0; ix < B; ix++) {
      const wx = -size / 2 + (ix / (B - 1)) * size;
      const h = groundAt(wx, wz);
      const encoded = Math.floor(THREE.MathUtils.clamp(((h + 10) / 80) * 255, 0, 255));
      const o = (iz * B + ix) * 4;
      bathData[o] = encoded;
      bathData[o + 1] = encoded;
      bathData[o + 2] = encoded;
      bathData[o + 3] = 255;
    }
  }
  const bathTex = new THREE.DataTexture(bathData, B, B, THREE.RGBAFormat);
  bathTex.minFilter = THREE.LinearFilter;
  bathTex.magFilter = THREE.LinearFilter;
  bathTex.wrapS = bathTex.wrapT = THREE.ClampToEdgeWrapping;
  bathTex.needsUpdate = true;

  // Remastered animated ocean with real wave normalMap + shoreline depth foam
  const waterNormalTex = createWaterNormalMap(maxAniso);
  const waterTime = { value: 0 };
  const waterGlint = { value: 0 };
  const waterFastUniform = { value: 0 };
  const waterPotatoUniform = { value: 0 };
  const waterSunDir = { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() };
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: waterNormalTex,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.11,
    metalness: 0.24,
    envMapIntensity: 1.5,
    transparent: true,
    opacity: 0.9,
    side: THREE.FrontSide,
  });

  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterTime;
    shader.uniforms.uBathTex = { value: bathTex };
    shader.uniforms.uWaterLevel = { value: terrainMeta.waterLevel };
    shader.uniforms.uSizeXZ = { value: size };
    shader.uniforms.uWaterGlint = waterGlint;
    shader.uniforms.uWaterFast = waterFastUniform;
    shader.uniforms.uWaterPotato = waterPotatoUniform;
    shader.uniforms.uSunDir = waterSunDir;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWaterPotato;
        varying vec3 vWaterWorld;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        if (uWaterPotato < 0.5) {
          float edgeDist = max(abs(wp.x), abs(wp.z));
          float waveFade = 1.0 - smoothstep(555.0, 598.0, edgeDist);
          float wv = (sin(wp.x * 0.08 + uTime * 1.35) * 0.07 + cos(wp.z * 0.09 - uTime * 1.1) * 0.06) * waveFade;
          transformed.z += wv;
        }
        vWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform sampler2D uBathTex;
        uniform float uWaterLevel;
        uniform float uSizeXZ;
        uniform float uWaterGlint;
        uniform float uWaterFast;
        uniform float uWaterPotato;
        uniform vec3 uSunDir;
        varying vec3 vWaterWorld;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        if (uWaterPotato > 0.5) {
          diffuseColor.rgb = vec3(0.08, 0.28, 0.42);
          diffuseColor.a = 1.0;
        } else {
          vec2 bathUv = (vWaterWorld.xz + uSizeXZ * 0.5) / uSizeXZ;
          float inside = step(0.0, bathUv.x) * step(bathUv.x, 1.0) * step(0.0, bathUv.y) * step(bathUv.y, 1.0);
          float encH = texture2D(uBathTex, clamp(bathUv, 0.0, 1.0)).r;
          float terrY = mix(-18.0, encH * 80.0 - 10.0, inside);
          float waterDepth = max(0.0, uWaterLevel - terrY);

          float shallowT = smoothstep(0.2, 5.5, waterDepth);
          float deepT = smoothstep(5.5, 18.0, waterDepth);
          vec3 shoreTurquoise = vec3(0.16, 0.56, 0.62);
          vec3 midAzure = vec3(0.09, 0.37, 0.49);
          vec3 deepOcean = vec3(0.04, 0.16, 0.28);
          vec3 waterCol = mix(shoreTurquoise, midAzure, shallowT);
          waterCol = mix(waterCol, deepOcean, deepT);

          float foamZone = 1.0 - smoothstep(0.0, 0.72, waterDepth);
          if (uWaterFast < 0.5) {
            float ripple = 0.5 + 0.5 * sin(waterDepth * 20.0 - uTime * 2.8 + sin(vWaterWorld.x * 0.35 + vWaterWorld.z * 0.35));
            float foam = foamZone * smoothstep(0.32, 0.85, ripple + foamZone * 0.45);
            waterCol = mix(waterCol, vec3(0.86, 0.93, 0.96), foam * 0.75);
          } else {
            waterCol = mix(waterCol, vec3(0.76, 0.88, 0.92), foamZone * 0.42);
          }

          if (uWaterGlint > 0.5) {
            vec3 viewVec = cameraPosition - vWaterWorld;
            float camDist = length(viewVec);
            vec3 viewDir = viewVec / max(0.001, camDist);
            float distFade = 1.0 - smoothstep(120.0, 520.0, camDist);
            float fresnel = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 3.6);
            waterCol = mix(waterCol, vec3(0.24, 0.52, 0.72), fresnel * 0.56);
            float wnx = (cos(vWaterWorld.x * 0.47 + vWaterWorld.z * 0.19 + uTime * 1.6) * 0.08 +
                         sin(vWaterWorld.z * 0.81 - vWaterWorld.x * 0.27 - uTime * 1.3) * 0.05) * distFade;
            float wnz = (sin(vWaterWorld.z * 0.63 - vWaterWorld.x * 0.21 - uTime * 1.45) * 0.08 +
                         cos(vWaterWorld.x * 0.57 + vWaterWorld.z * 0.31 + uTime * 1.1) * 0.05) * distFade;
            vec3 microN = normalize(vec3(wnx, 1.0, wnz));
            vec3 reflDir = reflect(-viewDir, microN);
            float spec = pow(max(dot(reflDir, normalize(uSunDir)), 0.0), 140.0);
            waterCol += vec3(1.35, 1.18, 0.90) * spec * (0.45 + 0.95 * distFade);
          }

          diffuseColor.rgb = waterCol;
          diffuseColor.a = mix(0.66, 0.92, smoothstep(0.0, 2.2, waterDepth));
        }`
      );
  };

  // Concentric 2-zone ocean: crisp 72x72 (16.6m) inner island grid + low-poly outer horizon ring
  const waterMesh = new THREE.Group();
  waterMesh.name = 'BoisCounty Ocean';

  const innerGeo = new THREE.PlaneGeometry(1200, 1200, 72, 72);
  const innerWater = new THREE.Mesh(innerGeo, waterMat);
  innerWater.rotation.x = -Math.PI / 2;
  innerWater.position.y = terrainMeta.waterLevel;
  innerWater.receiveShadow = true;
  waterMesh.add(innerWater);

  // Outer ocean skirt covering [-2100, 2100] outside [-600, 600] with only 8 quads
  const outerPos = [];
  const outerUv = [];
  const outerIdx = [];
  const xs = [-2100, -600, 600, 2100];
  const ys = [-2100, -600, 600, 2100];
  let ov = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (r === 1 && c === 1) continue; // Inner ocean occupies [-600, 600]
      const x0 = xs[c];
      const x1 = xs[c + 1];
      const y0 = ys[r];
      const y1 = ys[r + 1];
      outerPos.push(x0, y0, 0, x1, y0, 0, x0, y1, 0, x1, y1, 0);
      outerUv.push(0, 0, (x1 - x0) / 1200, 0, 0, (y1 - y0) / 1200, (x1 - x0) / 1200, (y1 - y0) / 1200);
      outerIdx.push(ov, ov + 1, ov + 2, ov + 1, ov + 3, ov + 2);
      ov += 4;
    }
  }
  const outerGeo = new THREE.BufferGeometry();
  outerGeo.setAttribute('position', new THREE.Float32BufferAttribute(outerPos, 3));
  outerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(outerUv, 2));
  outerGeo.setIndex(outerIdx);
  outerGeo.computeVertexNormals();
  const outerWater = new THREE.Mesh(outerGeo, waterMat);
  outerWater.rotation.x = -Math.PI / 2;
  outerWater.position.y = terrainMeta.waterLevel;
  waterMesh.add(outerWater);

  freezeStaticSubtree(terrainMesh);
  freezeStaticSubtree(waterMesh);

  const splatRgbPixels = extractImagePixels(splatRgbTex.image);
  const splatRoadPixels = extractImagePixels(splatRoadTex.image);

  let waterAnimEnabled = true;
  function updateWater(dt, elapsed, sunDir, camY = Infinity) {
    if (sunDir) waterSunDir.value.copy(sunDir);
    const desiredSide = camY < terrainMeta.waterLevel + 0.35 ? THREE.DoubleSide : THREE.FrontSide;
    if (waterMat.side !== desiredSide) {
      waterMat.side = desiredSide;
    }
    if (!waterAnimEnabled) return;
    waterNormalTex.offset.x = (waterNormalTex.offset.x + dt * 0.014) % 1;
    waterNormalTex.offset.y = (waterNormalTex.offset.y + dt * 0.009) % 1;
    waterTime.value = elapsed;
  }

  let lastLodX = NaN;
  let lastLodZ = NaN;
  let lastLodFar = -1;
  function updateLod(playerPos, farClip = 1450) {
    const px = playerPos.x;
    const pz = playerPos.z;
    if (
      farClip === lastLodFar &&
      Math.abs(px - lastLodX) < 3 &&
      Math.abs(pz - lastLodZ) < 3
    ) {
      return;
    }
    lastLodX = px;
    lastLodZ = pz;
    lastLodFar = farClip;

    outerWater.visible = farClip > 450;
    const padDist = farClip + 40;
    const tiles = terrainMesh.children;
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const sp = tile.geometry.boundingSphere;
      if (!sp) continue;
      const dx = sp.center.x - px;
      const dz = sp.center.z - pz;
      const maxD = padDist + sp.radius;
      tile.visible = dx * dx + dz * dz <= maxD * maxD;
    }
  }

  const terrainTextures = [splatRgbTex, splatRoadTex, detailTex, bumpTex, waterNormalTex];
  let currentAniso = maxAniso;
  let currentLod = 'full';
  function setQuality({
    terrainLod = 'full',
    terrainShaderLevel = 2,
    terrainBump = true,
    waterShadows = true,
    waterAnimated = true,
    waterFast = false,
    waterSunGlint = false,
    potatoMode = false,
    anisotropy = 4,
  } = {}) {
    const targetAniso = Math.max(1, Math.min(maxAniso, anisotropy));
    if (targetAniso !== currentAniso) {
      currentAniso = targetAniso;
      for (let i = 0; i < terrainTextures.length; i++) {
        terrainTextures[i].anisotropy = targetAniso;
        terrainTextures[i].needsUpdate = true;
      }
    }
    terrainShaderQuality.value = terrainShaderLevel;

    const nextLod =
      terrainLod === 'potato'
        ? 'potato'
        : terrainLod === 'quarter'
          ? 'quarter'
          : terrainLod === 'half'
            ? 'half'
            : 'full';
    if (nextLod !== currentLod) {
      currentLod = nextLod;
      const attr =
        nextLod === 'potato'
          ? potatoTileIdxAttr
          : nextLod === 'quarter'
            ? quarterTileIdxAttr
            : nextLod === 'half'
              ? halfTileIdxAttr
              : fullTileIdxAttr;
      for (let i = 0; i < tileGeos.length; i++) {
        tileGeos[i].setIndex(attr);
      }
    }
    const wantTerrainBump = Boolean(terrainBump && !potatoMode);
    if (Boolean(terrainMat.bumpMap) !== wantTerrainBump) {
      terrainMat.bumpMap = wantTerrainBump ? bumpTex : null;
      terrainMat.needsUpdate = true;
    }
    terrainMat.bumpScale = wantTerrainBump ? 0.42 : 0.0;

    waterAnimEnabled = Boolean(waterAnimated);
    waterFastUniform.value = waterFast ? 1.0 : 0.0;
    waterPotatoUniform.value = potatoMode ? 1.0 : 0.0;
    waterGlint.value = waterSunGlint ? 1.0 : 0.0;
    const useWaterNormal = waterAnimEnabled && !waterFast && !potatoMode;
    if (Boolean(waterMat.normalMap) !== useWaterNormal) {
      waterMat.normalMap = useWaterNormal ? waterNormalTex : null;
      waterMat.needsUpdate = true;
    }
    const nrmAmp = useWaterNormal ? 0.55 : 0.0;
    waterMat.normalScale.set(nrmAmp, nrmAmp);
    waterMat.roughness = potatoMode ? 0.85 : waterFast ? 0.28 : waterAnimEnabled ? 0.11 : 0.24;
    waterMat.metalness = potatoMode ? 0.0 : 0.24;
    waterMat.envMapIntensity = potatoMode || waterFast ? 0.0 : waterAnimEnabled ? 1.5 : 0.35;
    innerWater.receiveShadow = Boolean(waterShadows);
  }

  function setWaterShadows(enabled) {
    innerWater.receiveShadow = Boolean(enabled);
  }

  return {
    terrainMesh,
    waterMesh,
    groundAt,
    updateWater,
    updateLod,
    setWaterShadows,
    setQuality,
    splatRoadImage: splatRoadTex.image,
    splatRgbImage: splatRgbTex.image,
    splatRgbPixels,
    splatRoadPixels,
  };
}
