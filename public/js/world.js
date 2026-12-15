import * as THREE from 'three';

const PALETTE_TEXTURE_SET = new Set([
  'textures/House_0.png',
  'textures/house_1.png',
  'textures/house_2.png',
  'textures/Spyscraper.png',
  'textures/SStore_0.png',
  'textures/pizzeria_0.png',
  'textures/Greenhouse.png',
  'textures/hazard_0.png',
  'textures/hazard_1.png',
  'textures/plane.png',
  'textures/Tent_0.png',
  'textures/Tent_1.png',
  'textures/Fastfood.png',
]);

const GLASS_BUILDING_MATS = new Set([
  'Skyscraper_0',
  'SStore_0',
  'Greenhouse',
  'House_0',
  'House_1',
  'House_2',
  'Fastfood',
  'Pizzeria',
]);

function makeSeededRand(seedInit) {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function heightMapToNormalTexture(hMap, size, strength, maxAniso, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (hMap[y * size + xp] - hMap[y * size + xm]) * strength;
      const dy = (hMap[yp * size + x] - hMap[ym * size + x]) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.floor((-dx * inv * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.floor((-dy * inv * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.floor((inv * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

// 512x512 seamless triplanar detail atlas:
// R = stucco/plaster grain, G = asphalt/concrete aggregate, B = roof shingle / brick courses
function createTriplanarDetailTexture(maxAniso) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rand = makeSeededRand(8823);

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    const courseLine = (y % 32 === 0 || y % 32 === 1) ? -22 : 0;
    const shingleLine = (y % 16 === 0) ? -28 : 0;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const i = (y * size + x) * 4;
      const w1 = Math.sin(nx * Math.PI * 10) * Math.cos(ny * Math.PI * 10);
      const w2 = Math.sin((nx * 24 + ny * 18) * Math.PI);
      const g = rand();

      const brickOffset = (Math.floor(y / 32) % 2) * 32;
      const vertMortar = ((x + brickOffset) % 64 < 2) ? -18 : 0;

      const stucco = THREE.MathUtils.clamp(128 + w1 * 18 + (g - 0.5) * 58 + courseLine * 0.35, 50, 225);
      const aggregate = THREE.MathUtils.clamp(128 + w2 * 14 + (g - 0.5) * 78, 40, 230);
      const masonry = THREE.MathUtils.clamp(132 + w1 * 14 + (g - 0.5) * 44 + courseLine + vertMortar + shingleLine * 0.3, 45, 225);

      img.data[i] = Math.floor(stucco);
      img.data[i + 1] = Math.floor(aggregate);
      img.data[i + 2] = Math.floor(masonry);
      img.data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createMicroGrainBump(maxAniso) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rand = makeSeededRand(4419);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(96 + rand() * 64);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.anisotropy = maxAniso;
  return tex;
}

function createChainLinkTextures(maxAniso) {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = size;
  alphaCanvas.height = size;
  const aCtx = alphaCanvas.getContext('2d');

  const hMap = new Float32Array(size * size);

  cCtx.fillStyle = '#8b96a1';
  cCtx.fillRect(0, 0, size, size);
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);

  const step = 32;
  const drawDiamond = (ctx, stroke, width) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = -size; i <= size * 2; i += step) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.moveTo(i, size);
      ctx.lineTo(i + size, 0);
    }
    ctx.stroke();
  };

  drawDiamond(cCtx, '#6c7782', 7.5);
  drawDiamond(cCtx, '#b5c1cc', 4.5);
  drawDiamond(cCtx, '#e5ecf2', 1.8);
  drawDiamond(aCtx, '#ffffff', 6.0);

  const aData = aCtx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    hMap[i] = aData[i * 4] / 255;
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 3);
  map.anisotropy = maxAniso;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.wrapS = alphaMap.wrapT = THREE.RepeatWrapping;
  alphaMap.repeat.set(6, 3);
  alphaMap.anisotropy = maxAniso;

  const normalMap = heightMapToNormalTexture(hMap, size, 3.2, maxAniso, 6, 3);
  return { map, alphaMap, normalMap };
}

function createCorrugatedContainerMaps(baseRgb, ribRgb, maxAniso, seedOffset) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const hMap = new Float32Array(size * size);
  const rand = makeSeededRand(7100 + seedOffset);

  for (let y = 0; y < size; y++) {
    const seamY = (y < 6 || y > size - 6 || Math.abs(y - size / 2) < 2) ? -0.35 : 0;
    for (let x = 0; x < size; x++) {
      const wave = Math.sin((x / size) * Math.PI * 32);
      const rib = THREE.MathUtils.clamp(wave * 0.5 + 0.5, 0, 1);
      const grain = (rand() - 0.5) * 0.14;
      const wear = rand() > 0.992 ? -0.25 : 0;

      const r = THREE.MathUtils.clamp((baseRgb[0] * rib + ribRgb[0] * (1 - rib)) * (1 + grain + wear + seamY * 0.4), 0, 255);
      const g = THREE.MathUtils.clamp((baseRgb[1] * rib + ribRgb[1] * (1 - rib)) * (1 + grain + wear + seamY * 0.4), 0, 255);
      const b = THREE.MathUtils.clamp((baseRgb[2] * rib + ribRgb[2] * (1 - rib)) * (1 + grain + wear + seamY * 0.4), 0, 255);

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.floor(r);
      img.data[idx + 1] = Math.floor(g);
      img.data[idx + 2] = Math.floor(b);
      img.data[idx + 3] = 255;

      hMap[y * size + x] = rib * 0.85 + grain * 0.2 + seamY * 0.4;
    }
  }

  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const normalMap = heightMapToNormalTexture(hMap, size, 2.6, maxAniso);
  return { map, normalMap };
}

function createGalvanizedSteelMaps(maxAniso) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeSeededRand(3311);
  ctx.fillStyle = '#9aa5b0';
  ctx.fillRect(0, 0, size, size);

  const hMap = new Float32Array(size * size);
  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 3 + rand() * 14;
    const shade = Math.floor(128 + rand() * 62);
    ctx.fillStyle = `rgb(${shade},${shade + 5},${shade + 10})`;
    ctx.fillRect(x, y, w, 1.5);
  }
  // Subtle panel seam lines
  ctx.fillStyle = 'rgba(60, 70, 80, 0.35)';
  ctx.fillRect(0, size * 0.5, size, 2);

  const px = ctx.getImageData(0, 0, size, size).data;
  for (let i = 0; i < size * size; i++) {
    hMap[i] = px[i * 4] / 255;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const normalMap = heightMapToNormalTexture(hMap, size, 1.8, maxAniso);
  return { map, normalMap };
}

function createWoodGrainMaps(baseHex, grainHex, maxAniso, seedOffset = 1) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeSeededRand(990 + seedOffset);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = grainHex;
  for (let i = 0; i < 360; i++) {
    const x = rand() * size;
    const w = 1 + rand() * 3.5;
    ctx.globalAlpha = 0.14 + rand() * 0.28;
    ctx.fillRect(x, 0, w, size);
  }
  ctx.globalAlpha = 1.0;

  // Plank horizontal joints
  ctx.fillStyle = 'rgba(28, 18, 10, 0.35)';
  for (let x = 64; x < size; x += 64) {
    ctx.fillRect(x, 0, 2, size);
  }

  const px = ctx.getImageData(0, 0, size, size).data;
  const hMap = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    hMap[i] = (px[i * 4] * 0.5 + px[i * 4 + 1] * 0.5) / 255;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const normalMap = heightMapToNormalTexture(hMap, size, 2.4, maxAniso);
  return { map, normalMap };
}

function createPineNeedleMaps(maxAniso) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeSeededRand(5521);

  ctx.fillStyle = '#8fa87e';
  ctx.fillRect(0, 0, size, size);

  // Layered conifer needle clusters
  for (let i = 0; i < 4200; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const len = 6 + rand() * 14;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 1.6;
    const bright = rand();
    const r = Math.floor(95 + bright * 110);
    const g = Math.floor(135 + bright * 105);
    const b = Math.floor(80 + bright * 85);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.65)`;
    ctx.lineWidth = 1.6 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    ctx.stroke();
  }

  const px = ctx.getImageData(0, 0, size, size).data;
  const hMap = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    hMap[i] = px[i * 4 + 1] / 255;
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = maxAniso;

  const normalMap = heightMapToNormalTexture(hMap, size, 2.2, maxAniso, 3, 2);
  return { map, normalMap };
}

// Generate crisp normalMap & roughnessMap directly from loaded 256/512 PNG pixels
function derivePbrMapsFromImage(image, maxAniso, normalStrength = 2.0, baseRough = 0.72) {
  const w = image.width;
  const h = image.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;

  const lum = new Float32Array(w * h);
  const roughImg = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const l = (data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114) / 255;
    lum[i] = l;
    const rVal = Math.floor(THREE.MathUtils.clamp((baseRough + (0.5 - l) * 0.24) * 255, 65, 245));
    roughImg.data[o] = rVal;
    roughImg.data[o + 1] = rVal;
    roughImg.data[o + 2] = rVal;
    roughImg.data[o + 3] = 255;
  }

  // Sobel normal map
  const nCanvas = document.createElement('canvas');
  nCanvas.width = w;
  nCanvas.height = h;
  const nCtx = nCanvas.getContext('2d');
  const nImg = nCtx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const dx = (lum[y * w + xp] - lum[y * w + xm]) * normalStrength;
      const dy = (lum[yp * w + x] - lum[ym * w + x]) * normalStrength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const o = (y * w + x) * 4;
      nImg.data[o] = Math.floor((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[o + 1] = Math.floor((-dy * inv * 0.5 + 0.5) * 255);
      nImg.data[o + 2] = Math.floor((inv * 0.5 + 0.5) * 255);
      nImg.data[o + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  rCanvas.getContext('2d').putImageData(roughImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

  return { normalMap, roughnessMap };
}

function applyWorldTriplanarDetail(mat, detailTex, opts = {}) {
  const {
    glassAware = false,
    isRoad = false,
    isTent = false,
    detailStrength = 0.24,
  } = opts;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTriDetail = { value: detailTex };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTriPos;
        varying vec3 vTriNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTriPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTriNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uTriDetail;
        varying vec3 vTriPos;
        varying vec3 vTriNormal;

        vec3 sampleTri(vec3 wp, vec3 wn, float scale) {
          vec3 blend = abs(wn);
          blend = pow(blend, vec3(3.0));
          blend /= (blend.x + blend.y + blend.z + 0.0001);
          vec3 cx = texture2D(uTriDetail, wp.zy * scale).rgb;
          vec3 cy = texture2D(uTriDetail, wp.xz * scale).rgb;
          vec3 cz = texture2D(uTriDetail, wp.xy * scale).rgb;
          return cx * blend.x + cy * blend.y + cz * blend.z;
        }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 baseAlbedo = diffuseColor.rgb;
        float isTrueGlass = 0.0;
        ${
          glassAware
            ? `isTrueGlass =
              smoothstep(1.18, 1.30, baseAlbedo.b / max(0.01, baseAlbedo.r)) *
              step(0.09, baseAlbedo.b) *
              step(baseAlbedo.g * 0.78, baseAlbedo.b) *
              step(baseAlbedo.b, baseAlbedo.g * 2.1 + 0.02) *
              (1.0 - smoothstep(0.55, 0.80, abs(vTriNormal.y)));`
            : ''
        }
        vec3 triNear = sampleTri(vTriPos, vTriNormal, ${isRoad ? '0.68' : isTent ? '1.35' : '0.46'});
        vec3 triFar  = sampleTri(vTriPos, vTriNormal, 0.085);
        float roofMask = smoothstep(0.65, 0.92, vTriNormal.y);

        ${
          isRoad
            ? `
            // Asphalt aggregate & subtle worn tire track sheen
            float roadGrain = mix(0.84, 1.16, triNear.g) * mix(0.92, 1.08, triFar.g);
            diffuseColor.rgb *= roadGrain;`
            : isTent
              ? `
            // Woven canvas fabric cross-grain
            float weave = mix(0.86, 1.14, triNear.r * 0.55 + triNear.b * 0.45);
            diffuseColor.rgb *= weave;`
              : `
            // Stucco/masonry walls + roof shingle texture (kept smooth on glass panes)
            float wallTex = mix(triNear.r, triNear.b, 0.42);
            float roofTex = triNear.b;
            float pat = mix(wallTex, roofTex, roofMask);
            float modVal = mix(1.0 - ${(detailStrength * 0.85).toFixed(2)}, 1.0 + ${(detailStrength * 1.05).toFixed(2)}, pat);
            modVal *= mix(0.95, 1.06, triFar.r);
            diffuseColor.rgb *= mix(modVal, 1.0, isTrueGlass * 0.85);`
        }`
      );

    if (glassAware) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.11, isTrueGlass);`
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
          metalnessFactor = mix(metalnessFactor, 0.42, isTrueGlass);`
        );
    }
  };
  mat.customProgramCacheKey = () => `tri_${glassAware}_${isRoad}_${isTent}_${detailStrength}`;
}

function createCanopyGeometry(trunkMinY, trunkMaxY) {
  const height = Math.max(2.5, trunkMaxY - trunkMinY);
  const tiers = [
    { yBase: trunkMinY + height * 0.34, h: height * 0.36, r: height * 0.30, segs: 7, cx: -0.22, cz: -0.07 },
    { yBase: trunkMinY + height * 0.56, h: height * 0.33, r: height * 0.24, segs: 7, cx: -0.30, cz: -0.06 },
    { yBase: trunkMinY + height * 0.76, h: height * 0.30, r: height * 0.17, segs: 6, cx: -0.37, cz: -0.05 },
  ];

  const posArr = [];
  const nrmArr = [];
  const uvArr = [];
  const idxArr = [];
  let vOffset = 0;

  for (let t = 0; t < tiers.length; t++) {
    const { yBase, h, r, segs, cx, cz } = tiers[t];
    const cone = new THREE.ConeGeometry(r, h, segs, 1, false);
    cone.translate(cx, yBase + h * 0.5, cz);
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const py = p.getY(i);
      if (py < yBase + h * 0.2) {
        const angle = Math.atan2(p.getZ(i), p.getX(i));
        const wobble = 1 + 0.12 * Math.sin(angle * 3 + t * 1.7);
        p.setX(i, p.getX(i) * wobble);
        p.setZ(i, p.getZ(i) * wobble);
      }
    }
    cone.computeVertexNormals();

    const pAttr = cone.attributes.position;
    const nAttr = cone.attributes.normal;
    const uAttr = cone.attributes.uv;
    const idx = cone.index;
    for (let i = 0; i < pAttr.count; i++) {
      posArr.push(pAttr.getX(i), pAttr.getY(i), pAttr.getZ(i));
      nrmArr.push(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
      uvArr.push(uAttr.getX(i), uAttr.getY(i));
    }
    for (let i = 0; i < idx.count; i++) {
      idxArr.push(idx.getX(i) + vOffset);
    }
    vOffset += pAttr.count;
    cone.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrmArr, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  geo.setIndex(idxArr);
  geo.computeBoundingSphere();
  return geo;
}

class SpatialSurfaceIndex {
  constructor(cellSize = 8) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.tris = [];
  }

  _key(cx, cz) {
    return (cx + 128) * 256 + (cz + 128);
  }

  addBatchGeometry(posArray, idxArray) {
    const cs = this.cellSize;
    for (let i = 0; i < idxArray.length; i += 3) {
      const i0 = idxArray[i] * 3;
      const i1 = idxArray[i + 1] * 3;
      const i2 = idxArray[i + 2] * 3;

      const x0 = posArray[i0];
      const y0 = posArray[i0 + 1];
      const z0 = posArray[i0 + 2];
      const x1 = posArray[i1];
      const y1 = posArray[i1 + 1];
      const z1 = posArray[i1 + 2];
      const x2 = posArray[i2];
      const y2 = posArray[i2 + 1];
      const z2 = posArray[i2 + 2];

      const ux = x1 - x0;
      const uy = y1 - y0;
      const uz = z1 - z0;
      const vx = x2 - x0;
      const vy = y2 - y0;
      const vz = z2 - z0;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (lenSq < 1e-6) continue;
      if (ny <= 0 || ny * ny < 0.18 * lenSq) continue;

      const triIdx = this.tris.length;
      this.tris.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);

      const minX = Math.floor(Math.min(x0, x1, x2) / cs);
      const maxX = Math.floor(Math.max(x0, x1, x2) / cs);
      const minZ = Math.floor(Math.min(z0, z1, z2) / cs);
      const maxZ = Math.floor(Math.max(z0, z1, z2) / cs);

      for (let cx = minX; cx <= maxX; cx++) {
        for (let cz = minZ; cz <= maxZ; cz++) {
          const key = this._key(cx, cz);
          let list = this.cells.get(key);
          if (!list) {
            list = [];
            this.cells.set(key, list);
          }
          list.push(triIdx);
        }
      }
    }
  }

  sampleSurfaceAt(x, z, footY, terrainGroundY) {
    let bestY = terrainGroundY;
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const list = this.cells.get(this._key(cx, cz));
    if (!list) return bestY;

    const tris = this.tris;
    const maxStepY = footY + 0.72;

    for (let k = 0; k < list.length; k++) {
      const o = list[k];
      const x0 = tris[o];
      const y0 = tris[o + 1];
      const z0 = tris[o + 2];
      const x1 = tris[o + 3];
      const y1 = tris[o + 4];
      const z1 = tris[o + 5];
      const x2 = tris[o + 6];
      const y2 = tris[o + 7];
      const z2 = tris[o + 8];

      const v0x = x2 - x0;
      const v0z = z2 - z0;
      const v1x = x1 - x0;
      const v1z = z1 - z0;
      const v2x = x - x0;
      const v2z = z - z0;

      const dot00 = v0x * v0x + v0z * v0z;
      const dot01 = v0x * v1x + v0z * v1z;
      const dot02 = v0x * v2x + v0z * v2z;
      const dot11 = v1x * v1x + v1z * v1z;
      const dot12 = v1x * v2x + v1z * v2z;

      const denom = dot00 * dot11 - dot01 * dot01;
      if (Math.abs(denom) < 1e-8) continue;
      const inv = 1 / denom;
      const u = (dot11 * dot02 - dot01 * dot12) * inv;
      const v = (dot00 * dot12 - dot01 * dot02) * inv;
      if (u >= -0.01 && v >= -0.01 && u + v <= 1.02) {
        const y = y0 + u * (y2 - y0) + v * (y1 - y0);
        if (y <= maxStepY && y > bestY) {
          bestY = y;
        }
      }
    }

    return bestY;
  }
}

let _qx = 0;
let _qy = 0;
let _qz = 0;

function closestPointOnTri(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;

  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    _qx = ax; _qy = ay; _qz = az;
    return;
  }

  const bpx = px - bx;
  const bpy = py - by;
  const bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    _qx = bx; _qy = by; _qz = bz;
    return;
  }

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    _qx = ax + v * abx;
    _qy = ay + v * aby;
    _qz = az + v * abz;
    return;
  }

  const cpx = px - cx;
  const cpy = py - cy;
  const cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    _qx = cx; _qy = cy; _qz = cz;
    return;
  }

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    _qx = ax + w * acx;
    _qy = ay + w * acy;
    _qz = az + w * acz;
    return;
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    _qx = bx + w * (cx - bx);
    _qy = by + w * (cy - by);
    _qz = bz + w * (cz - bz);
    return;
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  _qx = ax + abx * v + acx * w;
  _qy = ay + aby * v + acy * w;
  _qz = az + abz * v + acz * w;
}

class SpatialCollider {
  constructor(cellSize = 6) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.cap = 262144;
    this.data = new Float32Array(this.cap * 11);
    this.triCount = 0;
    this.seen = new Int32Array(this.cap);
    this.stamp = 1;

    this.cylCells = new Map();
    this.cylData = [];
  }

  _key(cx, cz) {
    return (cx + 256) * 512 + (cz + 256);
  }

  _grow() {
    const nextCap = this.cap * 2;
    const nextData = new Float32Array(nextCap * 11);
    nextData.set(this.data);
    this.data = nextData;
    this.seen = new Int32Array(nextCap);
    this.cap = nextCap;
  }

  addBatchGeometry(posArray, idxArray) {
    const cs = this.cellSize;
    for (let i = 0; i < idxArray.length; i += 3) {
      const i0 = idxArray[i] * 3;
      const i1 = idxArray[i + 1] * 3;
      const i2 = idxArray[i + 2] * 3;

      const x0 = posArray[i0];
      const y0 = posArray[i0 + 1];
      const z0 = posArray[i0 + 2];
      const x1 = posArray[i1];
      const y1 = posArray[i1 + 1];
      const z1 = posArray[i1 + 2];
      const x2 = posArray[i2];
      const y2 = posArray[i2 + 1];
      const z2 = posArray[i2 + 2];

      const ux = x1 - x0;
      const uy = y1 - y0;
      const uz = z1 - z0;
      const vx = x2 - x0;
      const vy = y2 - y0;
      const vz = z2 - z0;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (lenSq < 1e-6) continue;

      // Skip gentle walkable floors/ramps so horizontal collider never snags on ground/stairs/bridges
      if (ny > 0 && ny * ny > 0.46 * lenSq) continue;

      if (this.triCount >= this.cap) this._grow();
      const tIdx = this.triCount++;
      const o = tIdx * 11;
      const d = this.data;
      d[o] = x0;
      d[o + 1] = y0;
      d[o + 2] = z0;
      d[o + 3] = x1;
      d[o + 4] = y1;
      d[o + 5] = z1;
      d[o + 6] = x2;
      d[o + 7] = y2;
      d[o + 8] = z2;
      d[o + 9] = Math.min(y0, y1, y2);
      d[o + 10] = Math.max(y0, y1, y2);

      const minCx = Math.floor(Math.min(x0, x1, x2) / cs);
      const maxCx = Math.floor(Math.max(x0, x1, x2) / cs);
      const minCz = Math.floor(Math.min(z0, z1, z2) / cs);
      const maxCz = Math.floor(Math.max(z0, z1, z2) / cs);

      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const key = this._key(cx, cz);
          let list = this.cells.get(key);
          if (!list) {
            list = [];
            this.cells.set(key, list);
          }
          list.push(tIdx);
        }
      }
    }
  }

  addCylinder(x, y, z, r, topY, isTree = 0) {
    const idx = this.cylData.length;
    this.cylData.push(x, y, z, r, topY, isTree);
    const cs = this.cellSize;
    const minCx = Math.floor((x - r) / cs);
    const maxCx = Math.floor((x + r) / cs);
    const minCz = Math.floor((z - r) / cs);
    const maxCz = Math.floor((z + r) / cs);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = this._key(cx, cz);
        let list = this.cylCells.get(key);
        if (!list) {
          list = [];
          this.cylCells.set(key, list);
        }
        list.push(idx);
      }
    }
  }

  resolveHorizontal(pos, footY, radius, checkStructures = true, checkTrees = true) {
    const cs = this.cellSize;
    const yMin = footY + 0.42;
    const yMax = footY + 1.66;
    const yLow = footY + 0.54;
    const yHigh = footY + 1.38;
    const rSq = radius * radius;
    const data = this.data;
    const cyls = this.cylData;

    for (let iter = 0; iter < 3; iter++) {
      if (checkStructures) {
        if (++this.stamp > 0x7ffffff0) {
          this.seen.fill(0);
          this.stamp = 1;
        }
        const stamp = this.stamp;
        const minCx = Math.floor((pos.x - radius) / cs);
        const maxCx = Math.floor((pos.x + radius) / cs);
        const minCz = Math.floor((pos.z - radius) / cs);
        const maxCz = Math.floor((pos.z + radius) / cs);

        for (let cx = minCx; cx <= maxCx; cx++) {
          for (let cz = minCz; cz <= maxCz; cz++) {
            const list = this.cells.get(this._key(cx, cz));
            if (!list) continue;
            for (let k = 0; k < list.length; k++) {
              const tIdx = list[k];
              if (this.seen[tIdx] === stamp) continue;
              this.seen[tIdx] = stamp;

              const o = tIdx * 11;
              const minY = data[o + 9];
              const maxY = data[o + 10];
              if (maxY < yMin || minY > yMax) continue;

              const ax = data[o];
              const bx = data[o + 3];
              const cxv = data[o + 6];
              if (Math.max(ax, bx, cxv) < pos.x - radius || Math.min(ax, bx, cxv) > pos.x + radius) continue;

              const az = data[o + 2];
              const bz = data[o + 5];
              const czv = data[o + 8];
              if (Math.max(az, bz, czv) < pos.z - radius || Math.min(az, bz, czv) > pos.z + radius) continue;

              const ay = data[o + 1];
              const by = data[o + 4];
              const cyv = data[o + 7];

              for (let s = 0; s < 2; s++) {
                const yTest = s === 0 ? yLow : yHigh;
                if (maxY < yTest - radius || minY > yTest + radius) continue;
                closestPointOnTri(pos.x, yTest, pos.z, ax, ay, az, bx, by, bz, cxv, cyv, czv);
                const dx = pos.x - _qx;
                const dy = yTest - _qy;
                const dz = pos.z - _qz;
                const d2 = dx * dx + dy * dy + dz * dz;
                if (d2 >= rSq) continue;

                const needH = Math.sqrt(Math.max(0, rSq - dy * dy));
                const hSq = dx * dx + dz * dz;
                if (hSq > 1e-8) {
                  const hLen = Math.sqrt(hSq);
                  if (hLen < needH) {
                    const push = (needH - hLen) / hLen;
                    pos.x += dx * push;
                    pos.z += dz * push;
                  }
                } else {
                  const ux = bx - ax;
                  const uy = by - ay;
                  const uz = bz - az;
                  const vx = cxv - ax;
                  const vy = cyv - ay;
                  const vz = czv - az;
                  const nx = uy * vz - uz * vy;
                  const nz = ux * vy - uy * vx;
                  const nLen = Math.hypot(nx, nz);
                  if (nLen > 1e-5) {
                    pos.x += (nx / nLen) * 0.05;
                    pos.z += (nz / nLen) * 0.05;
                  }
                }
              }
            }
          }
        }
      }

      const minCx2 = Math.floor((pos.x - radius - 0.6) / cs);
      const maxCx2 = Math.floor((pos.x + radius + 0.6) / cs);
      const minCz2 = Math.floor((pos.z - radius - 0.6) / cs);
      const maxCz2 = Math.floor((pos.z + radius + 0.6) / cs);
      for (let cx = minCx2; cx <= maxCx2; cx++) {
        for (let cz = minCz2; cz <= maxCz2; cz++) {
          const cList = this.cylCells.get(this._key(cx, cz));
          if (!cList) continue;
          for (let k = 0; k < cList.length; k++) {
            const co = cList[k];
            const isTree = cyls[co + 5];
            if (isTree && !checkTrees) continue;
            const cy0 = cyls[co + 1];
            const topY = cyls[co + 4];
            if (footY > topY - 0.1 || footY + 1.66 < cy0) continue;

            const dx = pos.x - cyls[co];
            const dz = pos.z - cyls[co + 2];
            const minD = radius + cyls[co + 3];
            const dSq = dx * dx + dz * dz;
            if (dSq < minD * minD && dSq > 1e-8) {
              const d = Math.sqrt(dSq);
              const push = (minD - d) / d;
              pos.x += dx * push;
              pos.z += dz * push;
            }
          }
        }
      }
    }
  }

  sampleCeilingAt(x, z, footY) {
    let minCeil = Infinity;
    const cs = this.cellSize;
    const cx = Math.floor(x / cs);
    const cz = Math.floor(z / cs);
    const list = this.cells.get(this._key(cx, cz));
    if (!list) return minCeil;

    const data = this.data;
    const yMin = footY + 0.85;
    const yMax = footY + 1.85;

    for (let k = 0; k < list.length; k++) {
      const o = list[k] * 11;
      if (data[o + 10] < yMin || data[o + 9] > yMax) continue;
      const x0 = data[o];
      const y0 = data[o + 1];
      const z0 = data[o + 2];
      const x1 = data[o + 3];
      const y1 = data[o + 4];
      const z1 = data[o + 5];
      const x2 = data[o + 6];
      const y2 = data[o + 7];
      const z2 = data[o + 8];

      const v0x = x2 - x0;
      const v0z = z2 - z0;
      const v1x = x1 - x0;
      const v1z = z1 - z0;
      const v2x = x - x0;
      const v2z = z - z0;

      const dot00 = v0x * v0x + v0z * v0z;
      const dot01 = v0x * v1x + v0z * v1z;
      const dot02 = v0x * v2x + v0z * v2z;
      const dot11 = v1x * v1x + v1z * v1z;
      const dot12 = v1x * v2x + v1z * v2z;

      const denom = dot00 * dot11 - dot01 * dot01;
      if (Math.abs(denom) < 1e-8) continue;
      const inv = 1 / denom;
      const u = (dot11 * dot02 - dot01 * dot12) * inv;
      const v = (dot00 * dot12 - dot01 * dot02) * inv;
      if (u >= -0.01 && v >= -0.01 && u + v <= 1.02) {
        const y = y0 + u * (y2 - y0) + v * (y1 - y0);
        if (y >= yMin && y <= yMax && y < minCeil) {
          minCeil = y;
        }
      }
    }
    return minCeil;
  }
}

function extractOriginalStreetlamps(pos, idx) {
  const vc = pos.length / 3;
  const vmap = new Map();
  const uid = new Int32Array(vc);
  const pts = [];

  for (let v = 0; v < vc; v++) {
    const x = pos[v * 3];
    const y = pos[v * 3 + 1];
    const z = pos[v * 3 + 2];
    const key = `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)}`;
    let wid = vmap.get(key);
    if (wid === undefined) {
      wid = pts.length;
      vmap.set(key, wid);
      pts.push([x, y, z]);
    }
    uid[v] = wid;
  }

  const n = pts.length;
  const adj = Array.from({ length: n }, () => []);
  for (let i = 0; i < idx.length; i += 3) {
    const a = uid[idx[i]];
    const b = uid[idx[i + 1]];
    const c = uid[idx[i + 2]];
    adj[a].push(b, c);
    adj[b].push(a, c);
    adj[c].push(a, b);
  }

  const vis = new Uint8Array(n);
  const removeWelded = new Uint8Array(n);
  const lamps = [];

  for (let v = 0; v < n; v++) {
    if (vis[v]) continue;
    const queue = [v];
    vis[v] = 1;
    let qHead = 0;
    let minY = Infinity;
    let maxY = -Infinity;

    while (qHead < queue.length) {
      const u = queue[qHead++];
      const py = pts[u][1];
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
      const nbs = adj[u];
      for (let k = 0; k < nbs.length; k++) {
        const nb = nbs[k];
        if (!vis[nb]) {
          vis[nb] = 1;
          queue.push(nb);
        }
      }
    }

    const dy = maxY - minY;
    if (queue.length === 16 && dy >= 4.4 && dy <= 5.2) {
      const compPts = queue.map((wid) => pts[wid]);
      compPts.sort((a, b) => a[1] - b[1]);
      let bx = 0;
      let by = 0;
      let bz = 0;
      for (let k = 0; k < 4; k++) {
        bx += compPts[k][0];
        by += compPts[k][1];
        bz += compPts[k][2];
      }
      bx *= 0.25;
      by *= 0.25;
      bz *= 0.25;

      compPts.sort((a, b) => {
        const da = (a[0] - bx) * (a[0] - bx) + (a[2] - bz) * (a[2] - bz);
        const db = (b[0] - bx) * (b[0] - bx) + (b[2] - bz) * (b[2] - bz);
        return db - da;
      });
      let tx = 0;
      let ty = 0;
      let tz = 0;
      for (let k = 0; k < 4; k++) {
        tx += compPts[k][0];
        ty += compPts[k][1];
        tz += compPts[k][2];
      }
      tx *= 0.25;
      ty *= 0.25;
      tz *= 0.25;

      lamps.push({
        bx,
        by,
        bz,
        tx,
        ty,
        tz,
        yaw: Math.atan2(tx - bx, tz - bz),
      });

      for (let k = 0; k < queue.length; k++) {
        removeWelded[queue[k]] = 1;
      }
    }
  }

  if (lamps.length === 0) {
    return { cleanIdx: idx, lamps };
  }

  const kept = [];
  for (let i = 0; i < idx.length; i += 3) {
    const i0 = idx[i];
    const i1 = idx[i + 1];
    const i2 = idx[i + 2];
    if (removeWelded[uid[i0]] || removeWelded[uid[i1]] || removeWelded[uid[i2]]) continue;
    kept.push(i0, i1, i2);
  }
  return { cleanIdx: new Uint32Array(kept), lamps };
}

export async function createWorld(renderer, manifest, groundAt) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const texLoader = new THREE.TextureLoader();
  const texCache = new Map();

  const microGrainBump = createMicroGrainBump(maxAniso);
  const triDetailTex = createTriplanarDetailTexture(maxAniso);

  const loadTex = (relPath, { srgb = true, palette = false } = {}) => {
    if (!relPath) return null;
    const key = `${relPath}|${srgb}|${palette}`;
    if (texCache.has(key)) return texCache.get(key);
    const p = texLoader.loadAsync(`/map/${relPath}`).then((tex) => {
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      if (palette) {
        tex.minFilter = THREE.NearestFilter;
        tex.magFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
      } else {
        tex.anisotropy = maxAniso;
      }
      tex.needsUpdate = true;
      return tex;
    });
    texCache.set(key, p);
    return p;
  };

  // Remastered procedural PBR maps for Crunched/untextured Unity materials
  const chainLink = createChainLinkTextures(maxAniso);
  const galvanized = createGalvanizedSteelMaps(maxAniso);
  const container1 = createCorrugatedContainerMaps([166, 66, 52], [116, 42, 33], maxAniso, 1);
  const container2 = createCorrugatedContainerMaps([58, 94, 126], [38, 66, 90], maxAniso, 2);
  const container3 = createCorrugatedContainerMaps([74, 106, 82], [50, 74, 57], maxAniso, 3);
  const treeBark = createWoodGrainMaps('#715036', '#462e1c', maxAniso, 5);
  const fenceWood = createWoodGrainMaps('#bc8f61', '#875f37', maxAniso, 9);
  const pineNeedles = createPineNeedleMaps(maxAniso);

  async function buildMaterial(matDef) {
    const name = matDef.name;
    const rawCol = matDef.color || [1, 1, 1, 1];
    const color = new THREE.Color(
      THREE.MathUtils.clamp(rawCol[0], 0, 1),
      THREE.MathUtils.clamp(rawCol[1], 0, 1),
      THREE.MathUtils.clamp(rawCol[2], 0, 1)
    );

    if (name === 'Tile_1') {
      return new THREE.MeshStandardMaterial({
        name,
        map: chainLink.map,
        alphaMap: chainLink.alphaMap,
        normalMap: chainLink.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        metalness: 0.62,
        roughness: 0.34,
        envMapIntensity: 1.2,
      });
    }

    if (name === 'Props_Props_01') {
      return new THREE.MeshStandardMaterial({
        name,
        map: galvanized.map,
        normalMap: galvanized.normalMap,
        normalScale: new THREE.Vector2(0.6, 0.6),
        metalness: 0.48,
        roughness: 0.42,
        envMapIntensity: 1.05,
      });
    }

    if (name === 'SPW_Urban_Props_Container_Color01') {
      return new THREE.MeshStandardMaterial({
        name,
        map: container1.map,
        normalMap: container1.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        metalness: 0.38,
        roughness: 0.50,
        envMapIntensity: 0.95,
      });
    }
    if (name === 'SPW_Urban_Props_Container_Color02') {
      return new THREE.MeshStandardMaterial({
        name,
        map: container2.map,
        normalMap: container2.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        metalness: 0.38,
        roughness: 0.50,
        envMapIntensity: 0.95,
      });
    }
    if (name === 'SPW_Urban_Props_Container_Color03') {
      return new THREE.MeshStandardMaterial({
        name,
        map: container3.map,
        normalMap: container3.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        metalness: 0.38,
        roughness: 0.50,
        envMapIntensity: 0.95,
      });
    }

    if (name === 'Tree') {
      return new THREE.MeshStandardMaterial({
        name,
        map: treeBark.map,
        normalMap: treeBark.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.88,
        metalness: 0.02,
      });
    }

    if (name === 'FenceWood') {
      return new THREE.MeshStandardMaterial({
        name,
        map: fenceWood.map,
        color,
        normalMap: fenceWood.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.82,
        metalness: 0.02,
      });
    }

    const isPalette = matDef.mainTex ? PALETTE_TEXTURE_SET.has(matDef.mainTex) : false;
    const [mainMap, normalMap, metalMap] = await Promise.all([
      loadTex(matDef.mainTex, { srgb: true, palette: isPalette }),
      loadTex(matDef.bumpMap, { srgb: false, palette: false }),
      loadTex(matDef.metalMap, { srgb: false, palette: false }),
    ]);

    const isArchitecturalGlass = name === 'Skyscraper_0' || name === 'SStore_0' || name === 'Greenhouse';
    const isMetal = name === 'Gold' || name === 'lightmetal' || name === 'Heli_1' || name === 'Plane';
    const isRoad = name === 'SPW_Urban_Road';
    const isTent = name === 'Tent_0' || name === 'Tent_1';

    let derivedNormal = normalMap || null;
    let derivedRough = null;
    if (mainMap && !isPalette && !normalMap && mainMap.image) {
      const derived = derivePbrMapsFromImage(
        mainMap.image,
        maxAniso,
        isRoad ? 1.5 : 2.1,
        isRoad ? 0.82 : 0.72
      );
      derivedNormal = derived.normalMap;
      derivedRough = derived.roughnessMap;
    }

    const matOpts = {
      name,
      color,
      map: mainMap || null,
      normalMap: derivedNormal,
      normalScale: derivedNormal ? new THREE.Vector2(0.65, 0.65) : undefined,
      roughnessMap: derivedRough,
      metalnessMap: metalMap || null,
      metalness: metalMap
        ? 0.65
        : isMetal
          ? 0.48
          : isArchitecturalGlass
            ? 0.14
            : Math.max(0.03, matDef.metallic || 0.04),
      roughness: derivedRough
        ? 1.0
        : isArchitecturalGlass
          ? 0.72
          : isMetal
            ? 0.34
            : isRoad
              ? 0.84
              : THREE.MathUtils.clamp(1.0 - (matDef.smoothness || 0.25) * 0.55, 0.42, 0.88),
      envMapIntensity: isArchitecturalGlass || isMetal ? 1.35 : 0.42,
    };

    if (!derivedNormal && !isPalette) {
      matOpts.bumpMap = microGrainBump;
      matOpts.bumpScale = 0.03;
    }

    const mat = new THREE.MeshStandardMaterial(matOpts);
    if (isRoad) {
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -1;
      mat.polygonOffsetUnits = -1;
    }

    // Layer crisp world-space triplanar architectural/asphalt/canvas detail & glass reflections
    applyWorldTriplanarDetail(mat, triDetailTex, {
      glassAware: GLASS_BUILDING_MATS.has(name),
      isRoad,
      isTent,
      detailStrength: isPalette ? 0.23 : 0.14,
    });

    return mat;
  }

  const [geomBuf, treesBuf, trunkBuf] = await Promise.all([
    fetch('/map/geometry.bin').then((r) => r.arrayBuffer()),
    fetch('/map/trees.bin').then((r) => r.arrayBuffer()),
    fetch('/map/tree_trunk.bin').then((r) => r.arrayBuffer()),
  ]);

  const materialEntries = Object.entries(manifest.materials);
  const builtMaterials = new Map();
  await Promise.all(
    materialEntries.map(async ([matId, matDef]) => {
      builtMaterials.set(matId, await buildMaterial(matDef));
    })
  );

  const structuresGroup = new THREE.Group();
  structuresGroup.name = 'BoisCounty Structures';
  const surfaceIndex = new SpatialSurfaceIndex(8);
  const collider = new SpatialCollider(6);
  const streetlamps = [];

  for (const b of manifest.batches) {
    const pos = new Float32Array(geomBuf, b.posOffset, b.vertices * 3);
    const nrm = new Float32Array(geomBuf, b.nrmOffset, b.vertices * 3);
    const uv = new Float32Array(geomBuf, b.uvOffset, b.vertices * 2);
    let idx = new Uint32Array(geomBuf, b.idxOffset, b.indices);

    if (b.matName === 'Gray') {
      const res = extractOriginalStreetlamps(pos, idx);
      idx = res.cleanIdx;
      for (let i = 0; i < res.lamps.length; i++) {
        const s = res.lamps[i];
        streetlamps.push(s);
        collider.addCylinder(s.bx, s.by, s.bz, 0.22, s.by + 4.8, 0);
      }
      if (idx.length === 0) continue;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    if (b.bounds) {
      geo.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(b.bounds[0], b.bounds[1], b.bounds[2]),
        b.bounds[3]
      );
    } else {
      geo.computeBoundingSphere();
    }

    const mat = builtMaterials.get(b.matId);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = b.matName;
    mesh.castShadow = b.matName !== 'SPW_Urban_Road';
    mesh.receiveShadow = true;
    structuresGroup.add(mesh);

    if (b.matName !== 'Tile_1') {
      surfaceIndex.addBatchGeometry(pos, idx);
    }
    collider.addBatchGeometry(pos, idx);
  }

  // Build 6,982 instanced pine trees with bark & pine needle PBR maps
  const treeCount = manifest.treesTotal;
  const treeRecords = new Float32Array(treesBuf);

  const trunkHeader = new Uint32Array(trunkBuf, 0, 2);
  const trunkVc = trunkHeader[0];
  const trunkIc = trunkHeader[1];
  let offset = 8;
  const trunkPos = new Float32Array(trunkBuf, offset, trunkVc * 3);
  offset += trunkVc * 3 * 4;
  const trunkNrm = new Float32Array(trunkBuf, offset, trunkVc * 3);
  offset += trunkVc * 3 * 4;
  const trunkUv = new Float32Array(trunkBuf, offset, trunkVc * 2);
  offset += trunkVc * 2 * 4;
  const trunkIdx = new Uint16Array(trunkBuf, offset, trunkIc);

  const trunkGeo = new THREE.BufferGeometry();
  trunkGeo.setAttribute('position', new THREE.BufferAttribute(trunkPos, 3));
  trunkGeo.setAttribute('normal', new THREE.BufferAttribute(trunkNrm, 3));
  trunkGeo.setAttribute('uv', new THREE.BufferAttribute(trunkUv, 2));
  trunkGeo.setIndex(new THREE.BufferAttribute(trunkIdx, 1));
  trunkGeo.computeBoundingBox();
  trunkGeo.computeBoundingSphere();

  const trunkMat = new THREE.MeshStandardMaterial({
    map: treeBark.map,
    normalMap: treeBark.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.90,
    metalness: 0.02,
  });

  const canopyGeo = createCanopyGeometry(
    trunkGeo.boundingBox.min.y,
    trunkGeo.boundingBox.max.y
  );

  const treeWindTime = { value: 0 };
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pineNeedles.map,
    normalMap: pineNeedles.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.80,
    metalness: 0.02,
  });

  canopyMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTreeTime = treeWindTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTreeTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float swayAmt = max(0.0, transformed.y - 2.0) * 0.025;
          float phase = instPos.x * 0.13 + instPos.z * 0.17;
          transformed.x += sin(uTreeTime * 1.6 + phase) * swayAmt;
          transformed.z += cos(uTreeTime * 1.3 + phase * 1.1) * swayAmt * 0.8;
        #endif`
      );
  };

  // Split 6,982 trees into 4x4 (250m x 250m) spatial sectors for tight camera & shadow frustum culling
  const sectors = Array.from({ length: 16 }, () => []);
  for (let i = 0; i < treeCount; i++) {
    const o = i * 8;
    const wx = treeRecords[o];
    const wz = treeRecords[o + 1];
    const gx = Math.max(0, Math.min(3, Math.floor((wx + 500) / 250)));
    const gz = Math.max(0, Math.min(3, Math.floor((wz + 500) / 250)));
    sectors[gz * 4 + gx].push(i);
  }

  const treesGroup = new THREE.Group();
  treesGroup.name = 'BoisCounty Forest';
  const canopyMeshes = [];

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const basePineGreen = new THREE.Color(0x3a6e2f);

  for (let s = 0; s < 16; s++) {
    const list = sectors[s];
    if (list.length === 0) continue;

    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
    trunkInst.name = `TreeTrunks_${s}`;
    trunkInst.castShadow = false; // Canopy casts full tree shadow; saves ~500k shadow tris/frame
    trunkInst.receiveShadow = true;

    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, list.length);
    canopyInst.name = `TreeCanopies_${s}`;
    canopyInst.castShadow = true;
    canopyInst.receiveShadow = true;
    canopyMeshes.push(canopyInst);

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (let k = 0; k < list.length; k++) {
      const idxTree = list[k];
      const o = idxTree * 8;
      const wx = treeRecords[o];
      const wz = treeRecords[o + 1];
      const ws = treeRecords[o + 2] || 1;
      const hs = treeRecords[o + 3] || 1;
      const rot = treeRecords[o + 4];
      const r = treeRecords[o + 5];
      const g = treeRecords[o + 6];
      const b = treeRecords[o + 7];

      const wy = groundAt(wx, wz);
      collider.addCylinder(wx, wy, wz, 0.25 * ws, wy + 7.2 * hs, 1);
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(ws, hs, ws);
      dummy.updateMatrix();

      trunkInst.setMatrixAt(k, dummy.matrix);
      canopyInst.setMatrixAt(k, dummy.matrix);

      const radPad = 3.5 * ws;
      const topPad = 11.0 * hs;
      if (wx - radPad < minX) minX = wx - radPad;
      if (wx + radPad > maxX) maxX = wx + radPad;
      if (wy < minY) minY = wy;
      if (wy + topPad > maxY) maxY = wy + topPad;
      if (wz - radPad < minZ) minZ = wz - radPad;
      if (wz + radPad > maxZ) maxZ = wz + radPad;

      tmpColor.setRGB(
        THREE.MathUtils.clamp(r, 0.22, 1.0),
        THREE.MathUtils.clamp(g, 0.28, 1.0),
        THREE.MathUtils.clamp(b, 0.22, 1.0)
      );
      tmpColor.lerp(basePineGreen, 0.42);
      const jitter = 0.88 + ((idxTree * 37) % 25) * 0.01;
      tmpColor.multiplyScalar(jitter);
      canopyInst.setColorAt(k, tmpColor);
    }

    trunkInst.instanceMatrix.needsUpdate = true;
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const dx = maxX - cx;
    const dy = maxY - cy;
    const dz = maxZ - cz;
    const sphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.sqrt(dx * dx + dy * dy + dz * dz));
    trunkInst.boundingSphere = sphere;
    canopyInst.boundingSphere = sphere;

    treesGroup.add(trunkInst);
    treesGroup.add(canopyInst);
  }

  function updateTrees(elapsed) {
    treeWindTime.value = elapsed;
  }

  function setTreeShadows(enabled) {
    const val = Boolean(enabled);
    for (let i = 0; i < canopyMeshes.length; i++) {
      canopyMeshes[i].castShadow = val;
    }
  }

  return {
    structuresGroup,
    treesGroup,
    streetlamps,
    sampleSurfaceAt: (x, z, footY) => surfaceIndex.sampleSurfaceAt(x, z, footY, groundAt(x, z)),
    resolveCollisions: (pos, footY, radius = 0.38) =>
      collider.resolveHorizontal(pos, footY, radius, structuresGroup.visible, treesGroup.visible),
    sampleCeilingAt: (x, z, footY) =>
      structuresGroup.visible ? collider.sampleCeilingAt(x, z, footY) : Infinity,
    updateTrees,
    setTreeShadows,
  };
}
