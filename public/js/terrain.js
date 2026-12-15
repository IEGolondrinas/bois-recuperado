import * as THREE from 'three';

function createTerrainDetailTexture(maxAnisotropy) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  let seed = 91042;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = x / size;
      const ny = y / size;
      // Multi-frequency seamless noise for grass/earth/asphalt/sand micro-detail
      const wave1 = Math.sin(nx * Math.PI * 16) * Math.cos(ny * Math.PI * 16);
      const wave2 = Math.sin((nx + ny) * Math.PI * 24);
      const grain = rand();
      const grassVal = Math.floor(THREE.MathUtils.clamp(128 + wave1 * 28 + (grain - 0.5) * 70, 35, 235));
      const roadVal = Math.floor(THREE.MathUtils.clamp(128 + (grain - 0.5) * 48 + wave2 * 10, 65, 195));
      const rockVal = Math.floor(THREE.MathUtils.clamp(128 + wave2 * 34 + (grain - 0.5) * 65, 30, 235));
      img.data[i] = grassVal;
      img.data[i + 1] = roadVal;
      img.data[i + 2] = rockVal;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Crisp subtle grass strokes in R channel
  for (let k = 0; k < 2800; k++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = Math.floor(155 + rand() * 85);
    ctx.fillStyle = `rgba(${v},${Math.floor(110 + rand() * 30)},${Math.floor(110 + rand() * 35)},0.35)`;
    ctx.fillRect(x, y, 1.5, 3 + rand() * 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createWaterBumpTexture(maxAnisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const h =
        Math.sin(u * 4 + Math.cos(v * 3)) * 0.4 +
        Math.cos(v * 5 - Math.sin(u * 2)) * 0.35 +
        Math.sin((u + v) * 8) * 0.25;
      const val = Math.floor(THREE.MathUtils.clamp(128 + h * 58, 0, 255));
      const idx = (y * size + x) * 4;
      img.data[idx] = val;
      img.data[idx + 1] = val;
      img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(72, 72);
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

  // Build 513x513 Terrain BufferGeometry
  const pos = new Float32Array(N * N * 3);
  const uv = new Float32Array(N * N * 2);
  const idx = new Uint32Array((N - 1) * (N - 1) * 6);

  let p = 0;
  let u = 0;
  for (let gz = 0; gz < N; gz++) {
    for (let gx = 0; gx < N; gx++) {
      const h = (heights[gx * N + gz] / hDivisor) * hScale;
      pos[p++] = -size / 2 + (gx / (N - 1)) * size;
      pos[p++] = h;
      pos[p++] = size / 2 - (gz / (N - 1)) * size;
      uv[u++] = gx / (N - 1);
      uv[u++] = gz / (N - 1);
    }
  }

  let k = 0;
  for (let hz = 0; hz < N - 1; hz++) {
    for (let hx = 0; hx < N - 1; hx++) {
      const a = hz * N + hx;
      const b = a + 1;
      const c = a + N;
      const d = c + 1;
      // Front-facing upward (+Y) in RH space
      idx[k++] = a;
      idx[k++] = b;
      idx[k++] = c;
      idx[k++] = b;
      idx[k++] = d;
      idx[k++] = c;
    }
  }

  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  terrainGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  terrainGeo.setIndex(new THREE.BufferAttribute(idx, 1));
  terrainGeo.computeVertexNormals();

  const detailTex = createTerrainDetailTexture(maxAniso);

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    bumpMap: detailTex,
    bumpScale: 0.12,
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

        vec3 dNear = texture2D(uDetailTex, vTerrainUv * 185.0).rgb;
        vec3 dFar  = texture2D(uDetailTex, vTerrainUv * 32.0).rgb;

        // Layer 0 (R): warm sandy dirt
        vec3 dirtCol = vec3(0.45, 0.37, 0.25) * (0.78 + 0.44 * dNear.b) * (0.9 + 0.2 * dFar.r);
        // Layer 1 (G): rich earth / dry ground
        vec3 groundCol = vec3(0.35, 0.32, 0.24) * (0.76 + 0.48 * dNear.r) * (0.9 + 0.2 * dFar.b);
        // Layer 2 (B): vibrant island grass with macro meadow variation
        vec3 grassCol = mix(vec3(0.24, 0.41, 0.16), vec3(0.32, 0.50, 0.20), dFar.r) * (0.78 + 0.44 * dNear.r);
        // Layer 3 (A): crisp asphalt road
        vec3 roadCol = vec3(0.19, 0.20, 0.22) * (0.84 + 0.32 * dNear.g);

        vec3 baseCol = dirtCol * splat.r + groundCol * splat.g + grassCol * splat.b + roadCol * roadMask;

        // Shoreline wet sand transition near water level (2.0m)
        float shoreBlend = 1.0 - smoothstep(1.9, 3.6, vTerrainWorldPos.y);
        vec3 sandCol = vec3(0.60, 0.55, 0.42) * (0.85 + 0.3 * dNear.b);
        float wetShore = 1.0 - smoothstep(1.6, 2.35, vTerrainWorldPos.y);
        sandCol *= mix(1.0, 0.68, wetShore);
        baseCol = mix(baseCol, sandCol, shoreBlend * (1.0 - roadMask * 0.85));

        // Steep cliff rock stratification
        float slope = 1.0 - clamp(vTerrainWorldNormal.y, 0.0, 1.0);
        float rockMask = smoothstep(0.14, 0.34, slope);
        float strata = 0.85 + 0.15 * sin(vTerrainWorldPos.y * 2.2 + dFar.b * 4.0);
        vec3 cliffCol = vec3(0.36, 0.35, 0.33) * (0.76 + 0.46 * dNear.b) * strata;
        baseCol = mix(baseCol, cliffCol, rockMask * 0.9);

        diffuseColor.rgb *= baseCol;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float rWet = 1.0 - smoothstep(1.7, 2.45, vTerrainWorldPos.y);
        roughnessFactor = mix(roughnessFactor, 0.32, rWet * 0.7);`
      );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.name = 'BoisCounty Terrain';

  // Remastered animated ocean surrounding the island
  const waterBumpTex = createWaterBumpTexture(maxAniso);
  const waterTime = { value: 0 };
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x20607a,
    bumpMap: waterBumpTex,
    bumpScale: 0.14,
    roughness: 0.12,
    metalness: 0.25,
    envMapIntensity: 1.45,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });

  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterTime;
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
        float wv = sin(wp.x * 0.08 + uTime * 1.3) * 0.07 + cos(wp.z * 0.09 - uTime * 1.1) * 0.06;
        transformed.z += wv;
        vWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWaterWorld;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float distFromIsland = max(abs(vWaterWorld.x), abs(vWaterWorld.z));
        float deepBlend = smoothstep(340.0, 620.0, distFromIsland);
        vec3 shallowCol = vec3(0.16, 0.48, 0.56);
        vec3 deepCol = vec3(0.06, 0.20, 0.31);
        diffuseColor.rgb = mix(shallowCol, deepCol, deepBlend);`
      );
  };

  const waterGeo = new THREE.PlaneGeometry(4200, 4200, 96, 96);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = terrainMeta.waterLevel;
  waterMesh.receiveShadow = true;
  waterMesh.name = 'BoisCounty Ocean';

  function updateWater(dt, elapsed) {
    waterBumpTex.offset.x = (waterBumpTex.offset.x + dt * 0.018) % 1;
    waterBumpTex.offset.y = (waterBumpTex.offset.y + dt * 0.012) % 1;
    waterTime.value = elapsed;
  }

  return {
    terrainMesh,
    waterMesh,
    groundAt,
    updateWater,
  };
}
