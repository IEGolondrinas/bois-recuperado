import * as THREE from 'three';

function makeRand(seedInit) {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function createTerrainDetailTextures(maxAnisotropy) {
  const size = 1024;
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
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = x / size;
      const ny = y / size;

      // Seamless multi-frequency harmonic noise
      const w1 = Math.sin(nx * Math.PI * 16) * Math.cos(ny * Math.PI * 16);
      const w2 = Math.sin((nx + ny) * Math.PI * 32) * 0.6 + Math.cos((nx - ny) * Math.PI * 24) * 0.4;
      const w3 = Math.sin(nx * Math.PI * 64 + Math.cos(ny * Math.PI * 48));
      const g1 = rand();
      const g2 = rand();

      // R: grass blade & clover variation, G: fine asphalt aggregate, B: cliff rock & pebble grit
      const grassVal = Math.floor(THREE.MathUtils.clamp(132 + w1 * 26 + w3 * 14 + (g1 - 0.5) * 86, 30, 242));
      const roadVal = Math.floor(THREE.MathUtils.clamp(128 + (g2 - 0.5) * 68 + w3 * 10, 55, 205));
      const rockVal = Math.floor(THREE.MathUtils.clamp(128 + w2 * 36 + w3 * 22 + (g1 - 0.5) * 76, 25, 245));

      cImg.data[i] = grassVal;
      cImg.data[i + 1] = roadVal;
      cImg.data[i + 2] = rockVal;
      cImg.data[i + 3] = 255;

      const bumpH = Math.floor(THREE.MathUtils.clamp(128 + w2 * 26 + w3 * 20 + (g1 - 0.5) * 90, 15, 245));
      bImg.data[i] = bumpH;
      bImg.data[i + 1] = bumpH;
      bImg.data[i + 2] = bumpH;
      bImg.data[i + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Crisp grass blade micro-strokes & pebbles
  for (let k = 0; k < 12000; k++) {
    const x = rand() * size;
    const y = rand() * size;
    const bright = rand() > 0.4;
    const r = bright ? Math.floor(170 + rand() * 75) : Math.floor(65 + rand() * 45);
    cCtx.fillStyle = `rgba(${r},${Math.floor(105 + rand() * 40)},${Math.floor(105 + rand() * 55)},0.34)`;
    cCtx.fillRect(x, y, 1.5, 2.5 + rand() * 5.5);

    const bShade = bright ? 195 : 70;
    bCtx.fillStyle = `rgba(${bShade},${bShade},${bShade},0.28)`;
    bCtx.fillRect(x, y, 1.5, 2.5 + rand() * 5);
  }

  const detailTex = new THREE.CanvasTexture(colorCanvas);
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  detailTex.anisotropy = maxAnisotropy;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(220, 220);
  bumpTex.anisotropy = maxAnisotropy;

  return { detailTex, bumpTex };
}

function createWaterNormalMap(maxAnisotropy) {
  const size = 512;
  const hMap = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const h =
        Math.sin(u * 3 + Math.cos(v * 2)) * 0.34 +
        Math.cos(v * 4 - Math.sin(u * 3)) * 0.28 +
        Math.sin((u * 6 + v * 5)) * 0.18 +
        Math.cos((u * 9 - v * 8)) * 0.12 +
        Math.sin(u * 14 + v * 11) * 0.08;
      hMap[y * size + x] = h;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const strength = 2.8;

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
  tex.repeat.set(96, 96);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export async function createTerrainAndWater(renderer, terrainMeta) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const loader = new THREE.TextureLoader();

  const [heightBuf, splatRgbTex, splatRoadTex] = await Promise.all([
    fetch('/map/heightmap.bin').then((r) => r.arrayBuffer()),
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

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    bumpMap: bumpTex,
    bumpScale: 0.16,
  });

  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSplatRgb = { value: splatRgbTex };
    shader.uniforms.uSplatRoad = { value: splatRoadTex };
    shader.uniforms.uDetailTex = { value: detailTex };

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
        varying vec2 vTerrainUv;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainWorldNormal;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 splat = texture2D(uSplatRgb, vTerrainUv).rgb;
        float roadMask = texture2D(uSplatRoad, vTerrainUv).r;
        float totalW = splat.r + splat.g + splat.b + roadMask + 0.0001;
        splat /= totalW;
        roadMask /= totalW;

        vec3 dNear = texture2D(uDetailTex, vTerrainUv * 240.0).rgb;
        vec3 dMid  = texture2D(uDetailTex, vTerrainUv * 54.0).rgb;
        vec3 dFar  = texture2D(uDetailTex, vTerrainUv * 12.0).rgb;

        vec3 dirtCol = mix(vec3(0.41, 0.34, 0.23), vec3(0.50, 0.42, 0.29), dMid.b) * (0.76 + 0.48 * dNear.b) * (0.90 + 0.20 * dFar.r);
        vec3 groundCol = mix(vec3(0.32, 0.29, 0.21), vec3(0.39, 0.36, 0.26), dMid.r) * (0.75 + 0.50 * dNear.r) * (0.90 + 0.20 * dFar.b);
        vec3 grassCol = mix(vec3(0.18, 0.36, 0.11), vec3(0.34, 0.55, 0.18), dFar.r * 0.65 + dMid.r * 0.35) * (0.74 + 0.52 * dNear.r);
        float roadEdge = smoothstep(0.15, 0.58, roadMask);
        vec3 asphaltCol = mix(vec3(0.24, 0.23, 0.22), vec3(0.16, 0.17, 0.19), roadEdge) * (0.80 + 0.40 * dNear.g) * (0.93 + 0.14 * dMid.g);

        vec3 baseCol = dirtCol * splat.r + groundCol * splat.g + grassCol * splat.b + asphaltCol * roadMask;

        float shoreBlend = 1.0 - smoothstep(1.9, 3.8, vTerrainWorldPos.y);
        vec3 sandCol = mix(vec3(0.62, 0.56, 0.42), vec3(0.55, 0.49, 0.37), dMid.b) * (0.84 + 0.32 * dNear.b);
        float wetShore = 1.0 - smoothstep(1.55, 2.38, vTerrainWorldPos.y);
        sandCol *= mix(1.0, 0.64, wetShore);
        baseCol = mix(baseCol, sandCol, shoreBlend * (1.0 - roadMask * 0.85));

        float slope = 1.0 - clamp(vTerrainWorldNormal.y, 0.0, 1.0);
        float rockMask = smoothstep(0.13, 0.33, slope);
        float strata = 0.80 + 0.20 * sin(vTerrainWorldPos.y * 2.5 + dFar.b * 4.5 + dMid.b * 2.0);
        vec3 cliffCol = mix(vec3(0.32, 0.31, 0.29), vec3(0.42, 0.40, 0.38), dMid.b) * (0.72 + 0.54 * dNear.b) * strata;
        baseCol = mix(baseCol, cliffCol, rockMask * 0.92);

        diffuseColor.rgb *= baseCol;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float rRoad = texture2D(uSplatRoad, vTerrainUv).r;
        float rWet = 1.0 - smoothstep(1.65, 2.45, vTerrainWorldPos.y);
        roughnessFactor = mix(roughnessFactor, 0.76, smoothstep(0.25, 0.7, rRoad));
        roughnessFactor = mix(roughnessFactor, 0.26, rWet * 0.78);`
      );
  };

  // Slice 513x513 grid into 4x4 (16) frustum-culled terrain tiles of 129x129 vertices
  const terrainMesh = new THREE.Group();
  terrainMesh.name = 'BoisCounty Terrain';
  const tileQuads = (N - 1) / 4; // 128
  const tileVerts = tileQuads + 1; // 129

  const sharedTileIdx = new Uint16Array(tileQuads * tileQuads * 6);
  let tk = 0;
  for (let tz = 0; tz < tileQuads; tz++) {
    for (let tx = 0; tx < tileQuads; tx++) {
      const a = tz * tileVerts + tx;
      const b = a + 1;
      const c = a + tileVerts;
      const d = c + 1;
      sharedTileIdx[tk++] = a;
      sharedTileIdx[tk++] = b;
      sharedTileIdx[tk++] = c;
      sharedTileIdx[tk++] = b;
      sharedTileIdx[tk++] = d;
      sharedTileIdx[tk++] = c;
    }
  }
  const sharedTileIdxAttr = new THREE.BufferAttribute(sharedTileIdx, 1);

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
      tileGeo.setIndex(sharedTileIdxAttr);
      tileGeo.computeBoundingSphere();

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
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    normalMap: waterNormalTex,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.11,
    metalness: 0.24,
    envMapIntensity: 1.5,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });

  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterTime;
    shader.uniforms.uBathTex = { value: bathTex };
    shader.uniforms.uWaterLevel = { value: terrainMeta.waterLevel };
    shader.uniforms.uSizeXZ = { value: size };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vWaterWorld;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        float wv = sin(wp.x * 0.08 + uTime * 1.35) * 0.07 + cos(wp.z * 0.09 - uTime * 1.1) * 0.06;
        transformed.z += wv;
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
        varying vec3 vWaterWorld;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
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
        float ripple = 0.5 + 0.5 * sin(waterDepth * 20.0 - uTime * 2.8 + sin(vWaterWorld.x * 0.35 + vWaterWorld.z * 0.35));
        float foam = foamZone * smoothstep(0.32, 0.85, ripple + foamZone * 0.45);
        waterCol = mix(waterCol, vec3(0.86, 0.93, 0.96), foam * 0.75);

        diffuseColor.rgb = waterCol;
        diffuseColor.a = mix(0.66, 0.90, smoothstep(0.0, 2.2, waterDepth));`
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

  function updateWater(dt, elapsed) {
    waterNormalTex.offset.x = (waterNormalTex.offset.x + dt * 0.014) % 1;
    waterNormalTex.offset.y = (waterNormalTex.offset.y + dt * 0.009) % 1;
    waterTime.value = elapsed;
  }

  function setWaterShadows(enabled) {
    innerWater.receiveShadow = Boolean(enabled);
  }

  return {
    terrainMesh,
    waterMesh,
    groundAt,
    updateWater,
    setWaterShadows,
    splatRoadImage: splatRoadTex.image,
  };
}
