import * as THREE from 'three';
import { createElevators } from './elevators.js?v=opt1';
import { createSkyscraperWindows } from './skyscraperWindows.js?v=opt1';
import { createHouseRemodel } from './houseRemodel.js?v=opt1';
import { createFnafPizzeria } from './fnafPizzeria.js?v=opt1';
import { createFastfoodStore } from './fastfoodStore.js?v=opt2';
import { createCasa1Remodel } from './casa1Remodel.js?v=opt4';
import { createCasa2Remodel } from './casa2Remodel.js?v=opt5';
import { createCasa3Remodel } from './casa3Remodel.js?v=opt6';
import { createCasa4Remodel } from './casa4Remodel.js?v=opt7';
import { createCasa5Remodel } from './casa5Remodel.js?v=opt8';
import { createCasa6Remodel } from './casa6Remodel.js?v=opt9';
import { BATCH_HOUSES, createBatchHousesRemodel } from './housesBatchRemodel.js?v=opt10';
import { RESIDENTIAL_BUILDINGS, createResidentialBuildingsRemodel } from './buildingsBatchRemodel.js?v=opt11';
import { createInteriorLightRig, freezeStaticSubtree } from './renderOpt.js';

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
  const size = 256;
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
  const size = 256;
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

  // Fine organic timber grain fibers & subtle knots
  ctx.fillStyle = grainHex;
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const w = 0.8 + rand() * 2.4;
    ctx.globalAlpha = 0.14 + rand() * 0.34;
    ctx.fillRect(x, 0, w, size);
  }
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = grainHex;
  ctx.lineWidth = 1.3;
  for (let k = 0; k < 14; k++) {
    const kx = rand() * size;
    const ky = rand() * size;
    const rx = 2 + rand() * 3.5;
    const ry = 6 + rand() * 11;
    ctx.beginPath();
    ctx.ellipse(kx, ky, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;

  // Plank joints & bevel shadow
  ctx.fillStyle = 'rgba(24, 14, 7, 0.45)';
  for (let x = 64; x < size; x += 64) {
    ctx.fillRect(x, 0, 2.5, size);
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

  const normalMap = heightMapToNormalTexture(hMap, size, 2.8, maxAniso);
  return { map, normalMap };
}

function createPineNeedleMaps(maxAniso) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeSeededRand(5521);

  // Rich shaded spruce-green background so needle gaps read as deep branch shadow
  ctx.fillStyle = '#48663d';
  ctx.fillRect(0, 0, size, size);

  // Dark inner branch shadow clusters
  ctx.fillStyle = 'rgba(32, 50, 28, 0.28)';
  ctx.beginPath();
  for (let i = 0; i < 240; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = 3.5 + rand() * 7.5;
    ctx.moveTo(cx + rad, cy);
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  }
  ctx.fill();

  // Batched layered conifer needle clusters across 6 shade buckets
  const buckets = [
    'rgba(88,132,68,0.74)',
    'rgba(108,154,84,0.74)',
    'rgba(130,174,100,0.72)',
    'rgba(154,196,118,0.72)',
    'rgba(176,214,132,0.70)',
    'rgba(196,228,144,0.68)',
  ];
  ctx.lineWidth = 1.4;
  for (let b = 0; b < buckets.length; b++) {
    ctx.strokeStyle = buckets[b];
    ctx.beginPath();
    for (let i = 0; i < 360; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const len = 3.5 + rand() * 8.0;
      const ang = -Math.PI * 0.5 + (rand() - 0.5) * 1.8;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    }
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

  const normalMap = heightMapToNormalTexture(hMap, size, 2.6, maxAniso, 3, 2);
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

function applyWorldTriplanarDetail(mat, detailTex, activeUniform, opts = {}) {
  const {
    glassAware = false,
    isRoad = false,
    isTent = false,
    isWood = false,
    isMetalProp = false,
    detailStrength = 0.24,
  } = opts;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTriDetail = { value: detailTex };
    shader.uniforms.uTriActive = activeUniform;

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
        uniform float uTriActive;
        varying vec3 vTriPos;
        varying vec3 vTriNormal;

        vec3 sampleTri(vec3 wp, vec3 wn, float scale) {
          vec3 blend = abs(normalize(wn));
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
        float isTrueGlass = 0.0;
        ${
          isWood
            ? `
            if (uTriActive > -0.5) {
              // Crisp world-space timber grain & plank bevels regardless of mesh UV stretch
              vec3 woodA = sampleTri(vTriPos * vec3(1.0, 2.2, 1.0), vTriNormal, 0.95);
              vec3 woodB = sampleTri(vTriPos * vec3(0.45, 1.3, 0.45), vTriNormal, 0.35);
              float rings = 0.5 + 0.5 * sin((vTriPos.y * 16.0 + (vTriPos.x + vTriPos.z) * 14.0) + woodA.r * 5.2);
              float plankSeam = smoothstep(0.0, 0.07, abs(fract(vTriPos.y * 2.8) - 0.5));
              float woodTone = mix(0.70, 1.24, woodA.r * 0.55 + rings * 0.30 + woodB.g * 0.15);
              diffuseColor.rgb *= woodTone * mix(0.76, 1.0, plankSeam);
            }`
            : isMetalProp
              ? `
              if (uTriActive > 0.5) {
                vec3 mNear = sampleTri(vTriPos, vTriNormal, 0.85);
                vec3 mFar = sampleTri(vTriPos, vTriNormal, 0.16);
                float brushed = mix(0.82, 1.18, mNear.g * 0.65 + mFar.r * 0.35);
                diffuseColor.rgb *= brushed;
              }`
              : `if (uTriActive > 0.5) {
                vec3 baseAlbedo = diffuseColor.rgb;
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
                    float roadGrain = mix(0.84, 1.16, triNear.g) * mix(0.92, 1.08, triFar.g);
                    diffuseColor.rgb *= roadGrain;`
                    : isTent
                      ? `
                    float weave = mix(0.86, 1.14, triNear.r * 0.55 + triNear.b * 0.45);
                    diffuseColor.rgb *= weave;`
                      : `
                    float wallTex = mix(triNear.r, triNear.b, 0.42);
                    float roofTex = triNear.b;
                    float pat = mix(wallTex, roofTex, roofMask);
                    float modVal = mix(1.0 - ${(detailStrength * 0.85).toFixed(2)}, 1.0 + ${(detailStrength * 1.05).toFixed(2)}, pat);
                    modVal *= mix(0.95, 1.06, triFar.r);
                    diffuseColor.rgb *= mix(modVal, 1.0, isTrueGlass * 0.85);`
                }
              }`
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
  mat.customProgramCacheKey = () =>
    `tri_${glassAware}_${isRoad}_${isTent}_${isWood}_${isMetalProp}_${detailStrength}`;
}

function createCanopyGeometry(trunkMinY, trunkMaxY) {
  const height = Math.max(2.5, trunkMaxY - trunkMinY);
  const tiers = [
    { yBase: trunkMinY + height * 0.28, h: height * 0.34, r: height * 0.32, segs: 10, cx: -0.22, cz: -0.07, aoLow: 0.48 },
    { yBase: trunkMinY + height * 0.48, h: height * 0.31, r: height * 0.26, segs: 10, cx: -0.27, cz: -0.06, aoLow: 0.56 },
    { yBase: trunkMinY + height * 0.66, h: height * 0.28, r: height * 0.20, segs: 9, cx: -0.32, cz: -0.05, aoLow: 0.66 },
    { yBase: trunkMinY + height * 0.82, h: height * 0.25, r: height * 0.13, segs: 7, cx: -0.37, cz: -0.04, aoLow: 0.78 },
  ];

  const posArr = [];
  const nrmArr = [];
  const uvArr = [];
  const colArr = [];
  const idxArr = [];
  let vOffset = 0;

  for (let t = 0; t < tiers.length; t++) {
    const { yBase, h, r, segs, cx, cz, aoLow } = tiers[t];
    const cone = new THREE.ConeGeometry(r, h, segs, 2, false);
    cone.rotateY(t * 0.52);
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i);
      const py = p.getY(i);
      const pz = p.getZ(i);
      const radial = Math.hypot(px, pz);
      const normY = THREE.MathUtils.clamp((py + h * 0.5) / h, 0, 1);
      if (radial > 0.01 && normY < 0.75) {
        const angle = Math.atan2(pz, px);
        // Alternating scalloped pine bough tips + organic droop on outer needles
        const boughNotch = 1 + 0.19 * Math.cos(angle * Math.max(4, Math.floor(segs / 2)) + t * 1.9);
        p.setX(i, px * boughNotch);
        p.setZ(i, pz * boughNotch);
        p.setY(i, py - (1 - normY) * 0.12 * r * (0.6 + 0.4 * boughNotch));
      }
    }
    cone.translate(cx, yBase + h * 0.5, cz);
    cone.computeVertexNormals();

    const pAttr = cone.attributes.position;
    const nAttr = cone.attributes.normal;
    const uAttr = cone.attributes.uv;
    const idx = cone.index;
    for (let i = 0; i < pAttr.count; i++) {
      const rx = pAttr.getX(i) - cx;
      const rz = pAttr.getZ(i) - cz;
      const ry = pAttr.getY(i) - yBase;
      const radFrac = THREE.MathUtils.clamp(Math.hypot(rx, rz) / Math.max(0.01, r * 1.15), 0, 1);
      const hFrac = THREE.MathUtils.clamp(ry / h, 0, 1);
      const nY = nAttr.getY(i);
      // Darker shaded interior/underside, sunlit branch tips & crown top
      const ao = nY < -0.35
        ? aoLow * 0.78
        : THREE.MathUtils.clamp(aoLow + radFrac * 0.24 + hFrac * 0.34, 0.42, 1.08);
      posArr.push(pAttr.getX(i), pAttr.getY(i), pAttr.getZ(i));
      nrmArr.push(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
      uvArr.push(uAttr.getX(i), uAttr.getY(i));
      colArr.push(ao * 0.96, ao * 1.02, ao * 0.90);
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
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
  geo.setIndex(idxArr);
  geo.computeBoundingSphere();
  return geo;
}

function createLowPolyCanopyGeometry(trunkMinY, trunkMaxY) {
  const height = Math.max(2.5, trunkMaxY - trunkMinY);
  const tiers = [
    { yBase: trunkMinY + height * 0.32, h: height * 0.40, r: height * 0.31, segs: 6, cx: -0.24, cz: -0.07, aoLow: 0.56 },
    { yBase: trunkMinY + height * 0.64, h: height * 0.40, r: height * 0.21, segs: 5, cx: -0.34, cz: -0.05, aoLow: 0.72 },
  ];

  const posArr = [];
  const nrmArr = [];
  const uvArr = [];
  const colArr = [];
  const idxArr = [];
  let vOffset = 0;

  for (let t = 0; t < tiers.length; t++) {
    const { yBase, h, r, segs, cx, cz, aoLow } = tiers[t];
    const cone = new THREE.ConeGeometry(r, h, segs, 1, false);
    cone.rotateY(t * 0.6);
    cone.translate(cx, yBase + h * 0.5, cz);
    cone.computeVertexNormals();

    const pAttr = cone.attributes.position;
    const nAttr = cone.attributes.normal;
    const uAttr = cone.attributes.uv;
    const idx = cone.index;
    for (let i = 0; i < pAttr.count; i++) {
      const hFrac = THREE.MathUtils.clamp((pAttr.getY(i) - yBase) / h, 0, 1);
      const ao = THREE.MathUtils.clamp(aoLow + hFrac * 0.32, 0.5, 1.05);
      posArr.push(pAttr.getX(i), pAttr.getY(i), pAttr.getZ(i));
      nrmArr.push(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
      uvArr.push(uAttr.getX(i), uAttr.getY(i));
      colArr.push(ao * 0.96, ao * 1.02, ao * 0.90);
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
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
  geo.setIndex(idxArr);
  geo.computeBoundingSphere();
  return geo;
}

function createUltraLowCanopyGeometry(trunkMinY, trunkMaxY) {
  const height = Math.max(2.5, trunkMaxY - trunkMinY);
  const cone = new THREE.ConeGeometry(height * 0.30, height * 0.72, 4, 1, false);
  const baseY = trunkMinY + height * 0.34;
  cone.translate(-0.27, trunkMinY + height * 0.70, -0.06);
  cone.computeVertexNormals();
  const pAttr = cone.attributes.position;
  const col = new Float32Array(pAttr.count * 3);
  for (let i = 0; i < pAttr.count; i++) {
    const ao = THREE.MathUtils.clamp(0.66 + ((pAttr.getY(i) - baseY) / (height * 0.72)) * 0.36, 0.62, 1.02);
    col[i * 3] = ao * 0.96;
    col[i * 3 + 1] = ao * 1.02;
    col[i * 3 + 2] = ao * 0.90;
  }
  cone.setAttribute('color', new THREE.BufferAttribute(col, 3));
  cone.computeBoundingSphere();
  return cone;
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
      if (ny <= 0 || ny * ny < 0.115 * lenSq) continue;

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

  sampleSurfaceAt(x, z, footY, terrainGroundY, maxStep = 0.62) {
    let bestY = terrainGroundY;
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const list = this.cells.get(this._key(cx, cz));
    if (!list) return bestY;

    const tris = this.tris;
    const maxStepY = footY + maxStep;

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
    const yMin = footY + 0.48;
    const yMax = footY + 1.66;
    const yLow = footY + 0.86;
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

function buildBuildingCatalog() {
  const catalog = [
    {
      id: 'remodel_boismart',
      name: 'BoisMarket & Bistró (Tienda 24H)',
      category: 'remodel',
      badge: 'Remodelado',
      zone: 'Big City',
      cx: 76.5,
      cz: 18.8,
      spawnX: 76.0,
      spawnZ: -1.5,
      spawnY: 4.57,
      yaw: Math.PI,
      sizeLabel: '32×18m · Comercial',
    },
    {
      id: 'remodel_fnaf',
      name: "Freddy's Pizzeria (FNaF)",
      category: 'remodel',
      badge: 'Remodelado',
      zone: 'Big City',
      cx: 48.8,
      cz: -94.7,
      spawnX: 20.5,
      spawnZ: -99.0,
      spawnY: 4.5,
      yaw: -Math.PI * 0.5,
      sizeLabel: '45×34m · Pizzería',
    },
    {
      id: 'remodel_casa_piloto',
      name: 'Casa Piloto (Amueblada)',
      category: 'remodel',
      badge: 'Remodelado',
      zone: 'Big City',
      cx: -92.0,
      cz: 89.8,
      spawnX: -94.0,
      spawnZ: 80.5,
      spawnY: 4.52,
      yaw: Math.PI,
      sizeLabel: '19×9m · Casa 1 piso',
    },
    {
      id: 'remodel_casa_1',
      name: 'Casa #1 (Residencia Moderna)',
      category: 'remodel',
      badge: 'Remodelado',
      zone: 'Trailers',
      cx: -406.9,
      cz: -82.6,
      spawnX: -416.2,
      spawnZ: -80.6,
      spawnY: 4.50,
      yaw: -Math.PI * 0.5,
      sizeLabel: '9×19m · Casa 1 piso',
    },
    {
      id: 'remodel_casa_2',
      name: 'Casa #2 (Villa Nórdica)',
      category: 'remodel',
      badge: 'Remodelado',
      zone: 'Trailers',
      cx: -391.5,
      cz: -82.8,
      spawnX: -381.8,
      spawnZ: -84.9,
      spawnY: 4.50,
      yaw: Math.PI * 0.5,
      sizeLabel: '9×19m · Casa 1 piso',
    },
    {
      id: 'remodel_casa_3',
      name: 'Casa #3 (Loft Industrial)',
      category: 'remodel',
      badge: 'Remodelado',
      zone: 'Trailers',
      cx: -411.9,
      cz: -48.8,
      spawnX: -421.2,
      spawnZ: -46.7,
      spawnY: 4.57,
      yaw: -Math.PI * 0.5,
      sizeLabel: '9×19m · Casa 1 piso',
    },
    {
      id: 'remodel_casa_4',
      name: 'Casa #4 (Botánica Japandi)',
      category: 'remodel',
      badge: 'Remodelado',
      zone: 'Trailers',
      cx: -370.5,
      cz: -82.6,
      spawnX: -379.8,
      spawnZ: -80.5,
      spawnY: 4.54,
      yaw: -Math.PI * 0.5,
      sizeLabel: '9×19m · Casa 1 piso',
    },
    {
      id: 'remodel_casa_5',
      name: 'Casa #5 (Villa Costera)',
      category: 'remodel',
      badge: 'Remodelado',
      zone: 'Trailers',
      cx: -392.8,
      cz: -40.5,
      spawnX: -390.6,
      spawnZ: -31.8,
      spawnY: 4.55,
      yaw: 0,
      sizeLabel: '19×9m · Casa 1 piso',
    },
    {
      id: 'remodel_casa_6',
      name: 'Casa #6 (Mid-Century Palm)',
      category: 'remodel',
      badge: 'Remodelado',
      zone: 'Trailers',
      cx: -345.7,
      cz: -77.7,
      spawnX: -343.6,
      spawnZ: -69.0,
      spawnY: 4.55,
      yaw: 0,
      sizeLabel: '19×9m · Casa 1 piso',
    },
    ...BATCH_HOUSES.map((h) => ({
      id: `remodel_casa_${h.id}`,
      name: `Casa #${h.id} (${h.styleName})`,
      category: 'remodel',
      badge: 'Remodelado',
      zone: h.zone,
      cx: Number(h.cx.toFixed(1)),
      cz: Number(h.cz.toFixed(1)),
      spawnX: h.spawnX,
      spawnZ: h.spawnZ,
      spawnY: h.spawnY,
      yaw: h.yaw,
      sizeLabel: '19×9m · Casa 1 piso',
    })),
    ...RESIDENTIAL_BUILDINGS.map((b) => ({
      id: `remodel_edif_${b.id}`,
      name: `Edificio #${b.id} (${b.styleName})`,
      category: 'remodel',
      badge: 'Remodelado',
      zone: b.zone,
      cx: Number(b.cx.toFixed(1)),
      cz: Number(b.cz.toFixed(1)),
      spawnX: b.spawnX,
      spawnZ: b.spawnZ,
      spawnY: b.spawnY,
      yaw: b.yaw,
      sizeLabel: b.sizeLabel,
    })),
  ];

  return catalog;
}

export async function createWorld(renderer, manifest, groundAt, splatMaps = {}) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const texLoader = new THREE.TextureLoader();
  const texCache = new Map();

  const microGrainBump = createMicroGrainBump(maxAniso);
  const triDetailTex = createTriplanarDetailTexture(maxAniso);
  const triActiveUniform = { value: 1.0 };
  const worldTextures = [microGrainBump, triDetailTex];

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
        worldTextures.push(tex);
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
  worldTextures.push(
    chainLink.map, chainLink.alphaMap, chainLink.normalMap,
    galvanized.map, galvanized.normalMap,
    container1.map, container1.normalMap,
    container2.map, container2.normalMap,
    container3.map, container3.normalMap,
    treeBark.map, treeBark.normalMap,
    fenceWood.map, fenceWood.normalMap,
    pineNeedles.map, pineNeedles.normalMap
  );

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
      const mat = new THREE.MeshStandardMaterial({
        name,
        map: galvanized.map,
        normalMap: galvanized.normalMap,
        normalScale: new THREE.Vector2(0.6, 0.6),
        metalness: 0.48,
        roughness: 0.42,
        envMapIntensity: 1.05,
      });
      applyWorldTriplanarDetail(mat, triDetailTex, triActiveUniform, { isMetalProp: true });
      return mat;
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
      const mat = new THREE.MeshStandardMaterial({
        name,
        map: treeBark.map,
        normalMap: treeBark.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.86,
        metalness: 0.02,
      });
      applyWorldTriplanarDetail(mat, triDetailTex, triActiveUniform, { isWood: true });
      return mat;
    }

    if (name === 'FenceWood') {
      const mat = new THREE.MeshStandardMaterial({
        name,
        map: fenceWood.map,
        color,
        normalMap: fenceWood.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.78,
        metalness: 0.02,
      });
      applyWorldTriplanarDetail(mat, triDetailTex, triActiveUniform, { isWood: true });
      return mat;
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
      worldTextures.push(derivedNormal, derivedRough);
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
    applyWorldTriplanarDetail(mat, triDetailTex, triActiveUniform, {
      glassAware: GLASS_BUILDING_MATS.has(name),
      isRoad,
      isTent,
      detailStrength: isPalette ? 0.23 : 0.14,
    });

    return mat;
  }

  const fetchBin = (url) =>
    fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url} HTTP ${r.status}`);
      return r.arrayBuffer();
    });
  const [geomBuf, treesBuf, trunkBuf] = await Promise.all([
    fetchBin('/map/geometry.bin'),
    fetchBin('/map/trees.bin'),
    fetchBin('/map/tree_trunk.bin'),
  ]);

  const materialEntries = Object.entries(manifest.materials);
  const builtMaterials = new Map();
  const worldMaterialRecords = [];
  await Promise.all(
    materialEntries.map(async ([matId, matDef]) => {
      const built = await buildMaterial(matDef);
      builtMaterials.set(matId, built);
      worldMaterialRecords.push({
        mat: built,
        normalMap: built.normalMap || null,
        roughnessMap: built.roughnessMap || null,
        metalnessMap: built.metalnessMap || null,
        bumpMap: built.bumpMap || null,
        normalScaleX: built.normalScale ? built.normalScale.x : 0,
        normalScaleY: built.normalScale ? built.normalScale.y : 0,
        bumpScale: built.bumpScale || 0,
        envMapIntensity: built.envMapIntensity ?? 1.0,
      });
    })
  );

  const structuresGroup = new THREE.Group();
  structuresGroup.name = 'BoisCounty Structures';
  const surfaceIndex = new SpatialSurfaceIndex(8);
  const collider = new SpatialCollider(6);
  const streetlamps = [];
  const grayRungPts = [];
  const ladders = [];
  const cullableProps = [];
  const cullableBuildings = [];
  const cullableRoads = [];
  const skyscraperBatches = [];

  for (const b of manifest.batches) {
    const pos = new Float32Array(geomBuf, b.posOffset, b.vertices * 3);
    const nrm = new Float32Array(geomBuf, b.nrmOffset, b.vertices * 3);
    const uv = new Float32Array(geomBuf, b.uvOffset, b.vertices * 2);
    let idx = new Uint32Array(geomBuf, b.idxOffset, b.indices);

    // Lift Building_Stadium out of the 4.5m terrain basin so its field & lower steps sit cleanly above ground
    const yLift = b.matName === 'Building_Stadium' ? 1.55 : 0;
    if (yLift !== 0) {
      for (let i = 1; i < pos.length; i += 3) {
        pos[i] += yLift;
      }
    }

    if (b.matName === 'Gray') {
      const res = extractOriginalStreetlamps(pos, idx);
      idx = res.cleanIdx;
      for (let i = 0; i < res.lamps.length; i++) {
        const s = res.lamps[i];
        streetlamps.push(s);
        collider.addCylinder(s.bx, s.by, s.bz, 0.22, s.by + 4.8, 0);
      }
      if (idx.length === 0) continue;

      // Collect horizontal rung triangles in remaining Gray geometry for vertical ladder detection
      for (let i = 0; i < idx.length; i += 3) {
        const i0 = idx[i] * 3;
        const i1 = idx[i + 1] * 3;
        const i2 = idx[i + 2] * 3;
        const x0 = pos[i0], y0 = pos[i0 + 1], z0 = pos[i0 + 2];
        const x1 = pos[i1], y1 = pos[i1 + 1], z1 = pos[i1 + 2];
        const x2 = pos[i2], y2 = pos[i2 + 1], z2 = pos[i2 + 2];

        const ux = x1 - x0, uy = y1 - y0, uz = z1 - z0;
        const vx = x2 - x0, vy = y2 - y0, vz = z2 - z0;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const lenSq = nx * nx + ny * ny + nz * nz;
        if (lenSq < 1e-6 || ny * ny < 0.6 * lenSq) continue;

        const dx = Math.max(x0, x1, x2) - Math.min(x0, x1, x2);
        const dy = Math.max(y0, y1, y2) - Math.min(y0, y1, y2);
        const dz = Math.max(z0, z1, z2) - Math.min(z0, z1, z2);
        if (dx <= 1.8 && dz <= 1.8 && dy <= 0.4) {
          grayRungPts.push(
            (x0 + x1 + x2) / 3,
            (y0 + y1 + y2) / 3,
            (z0 + z1 + z2) / 3
          );
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    if (b.bounds) {
      geo.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(b.bounds[0], b.bounds[1] + yLift, b.bounds[2]),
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

    const sphere = geo.boundingSphere;
    if (sphere) {
      if (
        sphere.radius < 175 &&
        /^(Props_|FenceWood|Tile_1|Gray|Trash|Tent_|Hazard)/i.test(b.matName)
      ) {
        cullableProps.push({
          mesh,
          cx: sphere.center.x,
          cz: sphere.center.z,
          radius: sphere.radius,
        });
      } else if (sphere.radius < 180) {
        const entry = {
          mesh,
          cx: sphere.center.x,
          cz: sphere.center.z,
          radius: sphere.radius,
        };
        if (b.matName === 'SPW_Urban_Road') {
          cullableRoads.push(entry);
        } else {
          cullableBuildings.push(entry);
        }
      }
    }

    if (b.matName !== 'Tile_1') {
      surfaceIndex.addBatchGeometry(pos, idx);
    }
    collider.addBatchGeometry(pos, idx);
    if (b.matName === 'Skyscraper_0') {
      skyscraperBatches.push({ pos, nrm, idx, bounds: b.bounds });
    }
  }

  // Cluster detected Gray rungs into vertical climbable ladders and locate top platform exits
  if (grayRungPts.length > 0) {
    const clusters = [];
    const maxDistSq = 1.35 * 1.35;
    for (let i = 0; i < grayRungPts.length; i += 3) {
      const px = grayRungPts[i];
      const py = grayRungPts[i + 1];
      const pz = grayRungPts[i + 2];
      let matched = null;
      for (let c = 0; c < clusters.length; c++) {
        const cl = clusters[c];
        const dx = px - cl.x;
        const dz = pz - cl.z;
        if (dx * dx + dz * dz <= maxDistSq) {
          matched = cl;
          break;
        }
      }
      if (!matched) {
        clusters.push({
          sumX: px,
          sumZ: pz,
          count: 1,
          x: px,
          z: pz,
          minY: py,
          maxY: py,
          ys: [py],
        });
      } else {
        matched.sumX += px;
        matched.sumZ += pz;
        matched.count += 1;
        matched.x = matched.sumX / matched.count;
        matched.z = matched.sumZ / matched.count;
        if (py < matched.minY) matched.minY = py;
        if (py > matched.maxY) matched.maxY = py;
        matched.ys.push(py);
      }
    }

    for (let c = 0; c < clusters.length; c++) {
      const cl = clusters[c];
      cl.ys.sort((a, b) => a - b);
      let uniqueRungs = 1;
      let lastY = cl.ys[0];
      for (let k = 1; k < cl.ys.length; k++) {
        if (cl.ys[k] - lastY > 0.15) {
          uniqueRungs++;
          lastY = cl.ys[k];
        }
      }
      if (uniqueRungs < 6 || cl.maxY - cl.minY < 3.0) continue;

      let bestExitX = cl.x;
      let bestExitZ = cl.z - 2.0;
      let bestExitY = cl.maxY;
      let bestScore = -Infinity;

      const radii = [1.85, 2.55];
      for (let ri = 0; ri < radii.length; ri++) {
        const r = radii[ri];
        for (let ai = 0; ai < 16; ai++) {
          const ang = (ai / 16) * Math.PI * 2;
          const tx = cl.x + Math.cos(ang) * r;
          const tz = cl.z + Math.sin(ang) * r;
          const g = groundAt(tx, tz);
          const sy = surfaceIndex.sampleSurfaceAt(tx, tz, cl.maxY + 1.2, g, 1.5);
          if (sy >= cl.maxY - 2.2 && sy <= cl.maxY + 1.2) {
            const score = sy - ri * 0.25;
            if (score > bestScore) {
              bestScore = score;
              bestExitX = tx;
              bestExitZ = tz;
              bestExitY = sy;
            }
          }
        }
      }

      ladders.push({
        x: cl.x,
        z: cl.z,
        minY: cl.minY,
        maxY: cl.maxY,
        exitX: bestExitX,
        exitZ: bestExitZ,
        exitY: bestExitY,
      });
    }
  }

  // Freeze static geometry.bin batch meshes before attaching dynamic elevators/remodels/light rig
  freezeStaticSubtree(structuresGroup);
  structuresGroup.matrixWorldAutoUpdate = true;

  const interiorLightRig = createInteriorLightRig(structuresGroup);

  const elevatorsApi = createElevators(renderer, cullableBuildings, interiorLightRig);
  structuresGroup.add(elevatorsApi.group);

  const skyscraperWindowsApi = createSkyscraperWindows(
    skyscraperBatches,
    collider,
    cullableBuildings
  );
  structuresGroup.add(skyscraperWindowsApi.group);

  const houseRemodelApi = createHouseRemodel(
    renderer,
    collider,
    surfaceIndex,
    cullableBuildings,
    interiorLightRig
  );
  structuresGroup.add(houseRemodelApi.group);

  const fnafPizzeriaApi = createFnafPizzeria(
    renderer,
    collider,
    surfaceIndex,
    cullableBuildings,
    interiorLightRig
  );
  structuresGroup.add(fnafPizzeriaApi.group);

  const fastfoodStoreApi = createFastfoodStore(
    renderer,
    collider,
    surfaceIndex,
    cullableBuildings,
    interiorLightRig
  );
  structuresGroup.add(fastfoodStoreApi.group);

  const casa1RemodelApi = createCasa1Remodel(
    renderer,
    collider,
    surfaceIndex,
    cullableBuildings,
    interiorLightRig
  );
  structuresGroup.add(casa1RemodelApi.group);

  const casa2RemodelApi = createCasa2Remodel(
    renderer,
    collider,
    surfaceIndex,
    cullableBuildings,
    interiorLightRig
  );
  structuresGroup.add(casa2RemodelApi.group);

  const casa3RemodelApi = createCasa3Remodel(
    renderer,
    collider,
    surfaceIndex,
    cullableBuildings,
    interiorLightRig
  );
  structuresGroup.add(casa3RemodelApi.group);

  const casa4RemodelApi = createCasa4Remodel(
    renderer,
    collider,
    surfaceIndex,
    cullableBuildings,
    interiorLightRig
  );
  structuresGroup.add(casa4RemodelApi.group);

  const casa5RemodelApi = createCasa5Remodel(
    renderer,
    collider,
    surfaceIndex,
    cullableBuildings,
    interiorLightRig
  );
  structuresGroup.add(casa5RemodelApi.group);

  const casa6RemodelApi = createCasa6Remodel(
    renderer,
    collider,
    surfaceIndex,
    cullableBuildings,
    interiorLightRig
  );
  structuresGroup.add(casa6RemodelApi.group);

  const batchHousesRemodelApi = createBatchHousesRemodel(
    renderer,
    collider,
    surfaceIndex,
    cullableBuildings,
    interiorLightRig
  );
  structuresGroup.add(batchHousesRemodelApi.group);

  const residentialBuildingsRemodelApi = createResidentialBuildingsRemodel(
    renderer,
    collider,
    surfaceIndex,
    cullableBuildings,
    interiorLightRig
  );
  structuresGroup.add(residentialBuildingsRemodelApi.group);

  const remodelApis = [
    houseRemodelApi,
    fnafPizzeriaApi,
    fastfoodStoreApi,
    casa1RemodelApi,
    casa2RemodelApi,
    casa3RemodelApi,
    casa4RemodelApi,
    casa5RemodelApi,
    casa6RemodelApi,
    batchHousesRemodelApi,
    residentialBuildingsRemodelApi,
  ];

  const buildingCatalog = buildBuildingCatalog();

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
  const canopyLodGeo = createLowPolyCanopyGeometry(
    trunkGeo.boundingBox.min.y,
    trunkGeo.boundingBox.max.y
  );
  const canopyUltraGeo = createUltraLowCanopyGeometry(
    trunkGeo.boundingBox.min.y,
    trunkGeo.boundingBox.max.y
  );

  const treeWindTime = { value: 0 };
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: pineNeedles.map,
    normalMap: pineNeedles.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.78,
    metalness: 0.02,
  });

  worldMaterialRecords.push(
    {
      mat: trunkMat,
      normalMap: trunkMat.normalMap || null,
      roughnessMap: null,
      metalnessMap: null,
      bumpMap: null,
      normalScaleX: trunkMat.normalScale.x,
      normalScaleY: trunkMat.normalScale.y,
      bumpScale: 0,
      envMapIntensity: trunkMat.envMapIntensity ?? 1.0,
    },
    {
      mat: canopyMat,
      normalMap: canopyMat.normalMap || null,
      roughnessMap: null,
      metalnessMap: null,
      bumpMap: null,
      normalScaleX: canopyMat.normalScale.x,
      normalScaleY: canopyMat.normalScale.y,
      bumpScale: 0,
      envMapIntensity: canopyMat.envMapIntensity ?? 1.0,
    }
  );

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

  // Split 6,982 trees into 8x8 (125m x 125m) spatial sectors for tight frustum & LOD culling
  const SECTOR_GRID = 8;
  const SECTOR_SIZE = 1000 / SECTOR_GRID;
  const sectors = Array.from({ length: SECTOR_GRID * SECTOR_GRID }, () => []);
  for (let i = 0; i < treeCount; i++) {
    const o = i * 8;
    const wx = treeRecords[o];
    const wz = treeRecords[o + 1];
    const gx = Math.max(0, Math.min(SECTOR_GRID - 1, Math.floor((wx + 500) / SECTOR_SIZE)));
    const gz = Math.max(0, Math.min(SECTOR_GRID - 1, Math.floor((wz + 500) / SECTOR_SIZE)));
    sectors[gz * SECTOR_GRID + gx].push(i);
  }

  const treesGroup = new THREE.Group();
  treesGroup.name = 'BoisCounty Forest';
  const canopyMeshes = [];
  const treeSectors = [];

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const basePineGreen = new THREE.Color(0x3a6e2f);

  for (let s = 0; s < sectors.length; s++) {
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
        THREE.MathUtils.clamp(r, 0.25, 1.0),
        THREE.MathUtils.clamp(g, 0.34, 1.0),
        THREE.MathUtils.clamp(b, 0.24, 1.0)
      );
      tmpColor.lerp(basePineGreen, 0.45);
      const jitter = 0.86 + ((idxTree * 37) % 29) * 0.012;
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
    const radius = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const sphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), radius);
    trunkInst.boundingSphere = sphere;
    canopyInst.boundingSphere = sphere;

    treesGroup.add(trunkInst);
    treesGroup.add(canopyInst);
    treeSectors.push({
      cx,
      cz,
      radius,
      trunkInst,
      canopyInst,
      lodLevel: 0,
    });
  }

  // Ultra / Balanced Ambient Life: 14,000 grass tufts (8x8 sectors), 72 GPU-flapping seagulls, 900 fireflies
  const ambientGroup = new THREE.Group();
  ambientGroup.name = 'BoisCounty Ambient Life';

  const grassGroup = new THREE.Group();
  grassGroup.name = 'BoisCounty Grass';
  const grassSectors = [];

  if ((splatMaps.splatRgbPixels && splatMaps.splatRoadPixels) || (splatMaps.splatRgbImage && splatMaps.splatRoadImage)) {
    const readImgData = (img) => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const cx = c.getContext('2d');
      cx.drawImage(img, 0, 0);
      return { w: img.width, h: img.height, data: cx.getImageData(0, 0, img.width, img.height).data };
    };
    const rgbSplat = splatMaps.splatRgbPixels || readImgData(splatMaps.splatRgbImage);
    const roadSplat = splatMaps.splatRoadPixels || readImgData(splatMaps.splatRoadImage);

    // 4 crossed gracefully splayed meadow grass blades (8 tris total, zero DoubleSide backface blackening)
    const gPos = [];
    const gNrm = [];
    const gCol = [];
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI + 0.18;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const lean = 0.17 + (b % 2) * 0.06;
      const hw = 0.24;
      const bh = 0.56 + (b % 2) * 0.16;
      const x0 = -ca * hw;
      const z0 = -sa * hw;
      const x1 = ca * hw;
      const z1 = sa * hw;
      const xt = -sa * lean;
      const zt = ca * lean;
      gPos.push(x0, 0, z0, x1, 0, z1, xt, bh, zt);
      gNrm.push(0, 0.96, 0.14, 0, 0.96, 0.14, 0, 1, 0);
      // Warm luminous meadow gradient matching sunlit hill terrain (zero dark black roots)
      gCol.push(0.76, 0.88, 0.62, 0.76, 0.88, 0.62, 1.12, 1.20, 0.92);
    }
    const grassGeo = new THREE.BufferGeometry();
    grassGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
    grassGeo.setAttribute('normal', new THREE.Float32BufferAttribute(gNrm, 3));
    grassGeo.setAttribute('color', new THREE.Float32BufferAttribute(gCol, 3));
    grassGeo.computeBoundingSphere();

    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.76,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    grassMat.onBeforeCompile = (shader) => {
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
            vec3 gInstPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            float gTip = clamp(transformed.y / 0.72, 0.0, 1.0);
            float gPhase = gInstPos.x * 0.35 + gInstPos.z * 0.29;
            float gust = sin(uTreeTime * 2.2 + gPhase) * 0.11 + cos(uTreeTime * 3.7 + gPhase * 1.4) * 0.05;
            transformed.x += gust * gTip * gTip;
            transformed.z += cos(uTreeTime * 1.8 + gPhase * 0.8) * 0.08 * gTip * gTip;
          #endif`
        );
      // Prevent DoubleSide from flipping backface normals downward into shadow/black
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        normal = normalize( vNormal );
        nonPerturbedNormal = normal;`
      );
    };

    const gBuckets = Array.from({ length: 64 }, () => []);
    const gRand = makeSeededRand(918273);
    const waterMin = (manifest.terrain?.waterLevel ?? 2) + 0.9;
    let placed = 0;
    for (let tries = 0; tries < 56000 && placed < 14000; tries++) {
      const wx = (gRand() - 0.5) * 940;
      const wz = (gRand() - 0.5) * 940;
      const u = (wx + 500) / 1000;
      const v = (wz + 500) / 1000;
      const rx = Math.min(rgbSplat.w - 1, Math.max(0, Math.floor(u * (rgbSplat.w - 1))));
      const ry = Math.min(rgbSplat.h - 1, Math.max(0, Math.floor(v * (rgbSplat.h - 1))));
      const rIdx = (ry * rgbSplat.w + rx) * 4;
      const grassW = rgbSplat.data[rIdx + 2] / 255;
      if (grassW < 0.44) continue;

      const roadX = Math.min(roadSplat.w - 1, Math.max(0, Math.floor(u * (roadSplat.w - 1))));
      const roadY = Math.min(roadSplat.h - 1, Math.max(0, Math.floor(v * (roadSplat.h - 1))));
      const roadW = roadSplat.data[(roadY * roadSplat.w + roadX) * 4] / 255;
      if (roadW > 0.14) continue;

      const gy = groundAt(wx, wz);
      if (gy < waterMin) continue;
      // Avoid spawning grass inside buildings or on raised decks
      const surfY = surfaceIndex.sampleSurfaceAt(wx, wz, gy + 0.4, gy);
      if (surfY > gy + 0.18) continue;

      const gx = Math.max(0, Math.min(7, Math.floor((wx + 500) / 125)));
      const gz = Math.max(0, Math.min(7, Math.floor((wz + 500) / 125)));
      gBuckets[gz * 8 + gx].push(
        wx,
        gy - 0.04,
        wz,
        0.75 + gRand() * 0.85,
        gRand() * Math.PI * 2,
        gRand()
      );
      placed++;
    }

    const grassPalette = [
      new THREE.Color(0x63a235),
      new THREE.Color(0x76b640),
      new THREE.Color(0x88c44a),
      new THREE.Color(0x58942e),
      new THREE.Color(0x98c94b),
    ];

    for (let s = 0; s < 64; s++) {
      const arr = gBuckets[s];
      const cnt = arr.length / 6;
      if (cnt === 0) continue;

      const inst = new THREE.InstancedMesh(grassGeo, grassMat, cnt);
      inst.name = `GrassSector_${s}`;
      inst.castShadow = false;
      inst.receiveShadow = false;

      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      for (let k = 0; k < cnt; k++) {
        const o = k * 6;
        const wx = arr[o];
        const wy = arr[o + 1];
        const wz = arr[o + 2];
        const sc = arr[o + 3];
        const rot = arr[o + 4];
        const tint = arr[o + 5];

        dummy.position.set(wx, wy, wz);
        dummy.rotation.set(0, rot, 0);
        dummy.scale.set(sc, sc * (0.85 + tint * 0.4), sc);
        dummy.updateMatrix();
        inst.setMatrixAt(k, dummy.matrix);

        tmpColor.copy(grassPalette[k % grassPalette.length]);
        tmpColor.multiplyScalar(0.88 + tint * 0.28);
        inst.setColorAt(k, tmpColor);

        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wy < minY) minY = wy;
        if (wy + 1.2 > maxY) maxY = wy + 1.2;
        if (wz < minZ) minZ = wz;
        if (wz > maxZ) maxZ = wz;
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

      const cx = (minX + maxX) * 0.5;
      const cy = (minY + maxY) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const radius = Math.hypot(maxX - cx, maxY - cy, maxZ - cz) + 1.0;
      inst.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), radius);
      grassGroup.add(inst);
      grassSectors.push({
        inst,
        fullCount: cnt,
        lastCount: cnt,
        cx,
        cz,
        radius,
      });
    }
    ambientGroup.add(grassGroup);
  }

  // Animated Seagull Flock (72 birds circling over Big City, coast & harbor)
  const MAX_BIRDS = 72;
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        // Left wing
        0, 0, 0.22, -0.78, 0.08, -0.05, 0, 0, -0.22,
        // Right wing
        0, 0, 0.22, 0, 0, -0.22, 0.78, 0.08, -0.05,
        // Body tail
        -0.08, 0, -0.35, 0.08, 0, -0.35, 0, 0.04, 0.36,
      ],
      3
    )
  );
  birdGeo.computeVertexNormals();
  const birdTime = { value: 0 };
  const birdMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    roughness: 0.6,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  birdMat.onBeforeCompile = (shader) => {
    shader.uniforms.uBirdTime = birdTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBirdTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float bPhase = instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.23;
          float wingSpan = abs(transformed.x);
          transformed.y += sin(uBirdTime * 6.8 + bPhase) * wingSpan * 0.42;
        #endif`
      );
  };
  const birdsMesh = new THREE.InstancedMesh(birdGeo, birdMat, MAX_BIRDS);
  birdsMesh.name = 'BoisCounty Seagulls';
  birdsMesh.frustumCulled = false;
  birdsMesh.castShadow = false;
  const birdOrbits = [];
  const bRand = makeSeededRand(30317);
  const flockCenters = [
    [0, 0],
    [-140, -100],
    [-310, 150],
    [220, -240],
    [160, 260],
    [-260, -340],
  ];
  for (let i = 0; i < MAX_BIRDS; i++) {
    const fc = flockCenters[i % flockCenters.length];
    birdOrbits.push({
      cx: fc[0] + (bRand() - 0.5) * 90,
      cz: fc[1] + (bRand() - 0.5) * 90,
      alt: 46 + bRand() * 58,
      rad: 32 + bRand() * 78,
      speed: (0.14 + bRand() * 0.16) * (bRand() > 0.5 ? 1 : -1),
      phase: bRand() * Math.PI * 2,
      scale: 0.85 + bRand() * 0.55,
    });
  }
  ambientGroup.add(birdsMesh);

  // GPU-Wrapped Atmospheric Pollen & Fireflies around player (900 particles, zero CPU loop cost)
  const FIREFLY_COUNT = 900;
  const ffPos = new Float32Array(FIREFLY_COUNT * 3);
  const ffSeed = new Float32Array(FIREFLY_COUNT);
  const ffRand = makeSeededRand(77411);
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    ffPos[i * 3] = ffRand() * 140;
    ffPos[i * 3 + 1] = ffRand() * 24;
    ffPos[i * 3 + 2] = ffRand() * 140;
    ffSeed[i] = ffRand() * 62.8;
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  ffGeo.setAttribute('aSeed', new THREE.BufferAttribute(ffSeed, 1));
  const ffUniforms = {
    uTime: { value: 0 },
    uPlayerPos: { value: new THREE.Vector3() },
    uNightFactor: { value: 0 },
    uPixelRatio: { value: 1 },
  };
  const ffMat = new THREE.ShaderMaterial({
    uniforms: ffUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform vec3 uPlayerPos;
      uniform float uNightFactor;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 box = vec3(140.0, 24.0, 140.0);
        vec3 p = position;
        p.x += sin(uTime * 0.45 + aSeed) * 3.5;
        p.y += sin(uTime * 0.85 + aSeed * 1.7) * 1.4;
        p.z += cos(uTime * 0.42 + aSeed * 1.3) * 3.5;
        vec3 rel = mod(p - uPlayerPos + box * 0.5, box) - box * 0.5;
        vec3 worldP = uPlayerPos + rel;
        worldP.y = max(2.8, worldP.y);
        float distFade = 1.0 - smoothstep(32.0, 68.0, length(rel));
        float pulse = 0.45 + 0.55 * sin(uTime * 2.6 + aSeed * 3.0);
        vAlpha = distFade * pulse * mix(0.28, 0.95, uNightFactor);
        vec4 mv = modelViewMatrix * vec4(worldP, 1.0);
        gl_PointSize = clamp((mix(22.0, 42.0, uNightFactor) * uPixelRatio) / max(1.0, -mv.z), 1.5, 9.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uNightFactor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.04, d);
        vec3 dayCol = vec3(1.0, 0.94, 0.72);
        vec3 nightCol = vec3(0.75, 1.0, 0.46);
        gl_FragColor = vec4(mix(dayCol, nightCol, uNightFactor) * 1.35, glow * vAlpha);
      }
    `,
  });
  const firefliesPoints = new THREE.Points(ffGeo, ffMat);
  firefliesPoints.name = 'BoisCounty Fireflies';
  firefliesPoints.frustumCulled = false;
  ambientGroup.add(firefliesPoints);

  // Trees & ambient life stay stationary at world origin (birds animate via instanceMatrix, fireflies via shader)
  freezeStaticSubtree(treesGroup);
  freezeStaticSubtree(ambientGroup);

  let treeMaxDist = 750;
  let trunkMaxDist = 200;
  let treeLodDist = 150;
  let treeUltraLow = false;
  let treeWindEnabled = true;
  let propMaxDist = 780;
  let buildingMaxDist = 1600;
  let roadMaxDist = 1720;
  let grassDensity = 0.25;
  let activeBirdsCount = 20;
  let firefliesEnabled = false;
  let lastLodX = Infinity;
  let lastLodZ = Infinity;

  function updateLod(playerPos, force = false) {
    const px = playerPos.x;
    const pz = playerPos.z;
    if (!force) {
      const moveDx = px - lastLodX;
      const moveDz = pz - lastLodZ;
      if (moveDx * moveDx + moveDz * moveDz < 4) return;
    }
    lastLodX = px;
    lastLodZ = pz;
    const ultraDist = treeLodDist * 2.1;

    for (let i = 0; i < treeSectors.length; i++) {
      const sec = treeSectors[i];
      const dx = sec.cx - px;
      const dz = sec.cz - pz;
      const d2 = dx * dx + dz * dz;
      const r = sec.radius;
      const showR = treeMaxDist + r;
      const showCanopy = d2 <= showR * showR;
      sec.canopyInst.visible = showCanopy;

      if (showCanopy) {
        const trunkR = trunkMaxDist + r;
        sec.trunkInst.visible = trunkMaxDist > 0 && d2 <= trunkR * trunkR;
        const ultraR = ultraDist + r;
        const lodR = treeLodDist + r;
        const nextLevel =
          treeUltraLow && (treeLodDist <= 0 || d2 > lodR * lodR)
            ? 2
            : d2 > ultraR * ultraR
              ? 2
              : d2 > lodR * lodR
                ? 1
                : 0;
        if (nextLevel !== sec.lodLevel) {
          sec.lodLevel = nextLevel;
          sec.canopyInst.geometry =
            nextLevel === 2 ? canopyUltraGeo : nextLevel === 1 ? canopyLodGeo : canopyGeo;
        }
      } else {
        sec.trunkInst.visible = false;
      }
    }

    for (let i = 0; i < cullableProps.length; i++) {
      const pr = cullableProps[i];
      const dx = pr.cx - px;
      const dz = pr.cz - pz;
      const maxD = propMaxDist + pr.radius;
      pr.mesh.visible = dx * dx + dz * dz <= maxD * maxD;
    }

    for (let i = 0; i < cullableBuildings.length; i++) {
      const bl = cullableBuildings[i];
      const dx = bl.cx - px;
      const dz = bl.cz - pz;
      const maxD = buildingMaxDist + bl.radius;
      bl.mesh.visible = dx * dx + dz * dz <= maxD * maxD;
    }

    for (let i = 0; i < cullableRoads.length; i++) {
      const rd = cullableRoads[i];
      const dx = rd.cx - px;
      const dz = rd.cz - pz;
      const maxD = roadMaxDist + rd.radius;
      rd.mesh.visible = dx * dx + dz * dz <= maxD * maxD;
    }

    if (grassDensity > 0) {
      const gMaxDist = grassDensity >= 0.8 ? 190 : 95;
      const gMidDist = gMaxDist * 0.55;
      for (let i = 0; i < grassSectors.length; i++) {
        const gs = grassSectors[i];
        const dx = gs.cx - px;
        const dz = gs.cz - pz;
        const d2 = dx * dx + dz * dz;
        const maxR = gMaxDist + gs.radius;
        const vis = d2 <= maxR * maxR;
        gs.inst.visible = vis;
        if (vis) {
          const midR = gMidDist + gs.radius;
          const factor = d2 > midR * midR ? grassDensity * 0.55 : grassDensity;
          const nextCount = Math.max(1, Math.floor(gs.fullCount * factor));
          if (nextCount !== gs.lastCount) {
            gs.lastCount = nextCount;
            gs.inst.count = nextCount;
          }
        }
      }
    }
  }

  function updateAmbient(elapsed, playerPos, nightFactor) {
    if (treeWindEnabled) {
      treeWindTime.value = elapsed;
    }
    if (activeBirdsCount > 0) {
      birdTime.value = elapsed;
      for (let i = 0; i < activeBirdsCount; i++) {
        const b = birdOrbits[i];
        const ang = b.phase + elapsed * b.speed;
        const bx = b.cx + Math.cos(ang) * b.rad;
        const bz = b.cz + Math.sin(ang) * b.rad;
        const by = b.alt + Math.sin(elapsed * 0.9 + b.phase) * 3.5;
        const heading = b.speed >= 0 ? -ang : -ang + Math.PI;
        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0, heading, (b.speed >= 0 ? -0.18 : 0.18));
        dummy.scale.setScalar(b.scale);
        dummy.updateMatrix();
        birdsMesh.setMatrixAt(i, dummy.matrix);
      }
      birdsMesh.instanceMatrix.needsUpdate = true;
    }
    if (firefliesEnabled) {
      ffUniforms.uTime.value = elapsed;
      ffUniforms.uPlayerPos.value.copy(playerPos);
      ffUniforms.uNightFactor.value = nightFactor;
      ffUniforms.uPixelRatio.value = renderer.getPixelRatio();
    }
    skyscraperWindowsApi.update(nightFactor);
  }

  function setTreeShadows(enabled) {
    const val = Boolean(enabled);
    for (let i = 0; i < canopyMeshes.length; i++) {
      canopyMeshes[i].castShadow = val;
    }
  }

  let currentPbrMaps = null;
  let currentPotatoMode = null;
  let currentWorldAniso = maxAniso;

  function setQuality(preset) {
    setTreeShadows(preset.treeShadows);
    treeMaxDist = preset.treeMaxDist ?? 750;
    trunkMaxDist = preset.trunkMaxDist ?? 200;
    treeLodDist = preset.treeLodDist ?? 150;
    treeUltraLow = Boolean(preset.treeUltraLow);
    treeWindEnabled = preset.treeWind !== false;
    propMaxDist = preset.propMaxDist ?? 780;
    buildingMaxDist = preset.buildingMaxDist ?? 1600;
    roadMaxDist = Math.max(buildingMaxDist + 120, (preset.farClip ?? 1450) + 120);
    const isPotato = Boolean(preset.potatoMode);
    triActiveUniform.value = isPotato ? -1.0 : preset.triplanarDetail === false ? 0.0 : 1.0;

    const targetAniso = Math.max(1, Math.min(maxAniso, preset.anisotropy ?? 4));
    if (targetAniso !== currentWorldAniso) {
      currentWorldAniso = targetAniso;
      for (let i = 0; i < worldTextures.length; i++) {
        const tex = worldTextures[i];
        if (tex) {
          tex.anisotropy = targetAniso;
          tex.needsUpdate = true;
        }
      }
    }

    const usePbrMaps = preset.pbrMaps !== false && !isPotato;
    if (usePbrMaps !== currentPbrMaps || isPotato !== currentPotatoMode) {
      currentPbrMaps = usePbrMaps;
      currentPotatoMode = isPotato;
      trunkMat.color.setHex(isPotato ? 0x8d6e52 : 0xffffff);
      for (let i = 0; i < worldMaterialRecords.length; i++) {
        const rec = worldMaterialRecords[i];
        const m = rec.mat;
        const hadExtras = Boolean(m.normalMap || m.bumpMap || m.roughnessMap || m.metalnessMap);
        m.normalMap = usePbrMaps ? rec.normalMap : null;
        m.roughnessMap = usePbrMaps ? rec.roughnessMap : null;
        m.metalnessMap = usePbrMaps ? rec.metalnessMap : null;
        m.bumpMap = usePbrMaps ? rec.bumpMap : null;
        if (m.normalScale) {
          m.normalScale.set(
            usePbrMaps ? rec.normalScaleX : 0,
            usePbrMaps ? rec.normalScaleY : 0
          );
        }
        m.bumpScale = usePbrMaps ? rec.bumpScale : 0;
        m.envMapIntensity = usePbrMaps ? rec.envMapIntensity : 0.0;
        const hasExtras = Boolean(m.normalMap || m.bumpMap || m.roughnessMap || m.metalnessMap);
        if (hasExtras !== hadExtras) {
          m.needsUpdate = true;
        }
      }
      skyscraperWindowsApi.setQuality({ fastGlass: !usePbrMaps || isPotato, isPotato });
      interiorLightRig.setAllowLights(!isPotato);
      elevatorsApi.setAllowLights(!isPotato);
      const qOpts = { fastGlass: !usePbrMaps || isPotato, isPotato };
      for (let i = 0; i < remodelApis.length; i++) {
        remodelApis[i].setQuality(qOpts);
        remodelApis[i].setAllowLights(!isPotato);
      }
    }

    grassDensity = preset.grassDensity ?? 0;
    grassGroup.visible = grassDensity > 0;

    activeBirdsCount = Math.min(MAX_BIRDS, Math.max(0, preset.birdsCount ?? 0));
    birdsMesh.visible = activeBirdsCount > 0;
    birdsMesh.count = Math.max(1, activeBirdsCount);

    firefliesEnabled = Boolean(preset.fireflies);
    firefliesPoints.visible = firefliesEnabled;
    lastLodX = Infinity;
    lastLodZ = Infinity;
  }

  function sampleSurfaceAt(x, z, footY, maxStep = 0.62) {
    const g = groundAt(x, z);
    if (!structuresGroup.visible) return g;
    const s = surfaceIndex.sampleSurfaceAt(x, z, footY, g, maxStep);
    return elevatorsApi.sampleSurfaceAt(x, z, footY, s);
  }

  function sampleFootSurfaceAt(x, z, footY, maxStep = 0.62, dirX = 0, dirZ = 0) {
    if (!structuresGroup.visible) return groundAt(x, z);
    let best = sampleSurfaceAt(x, z, footY, maxStep);
    const r = 0.2;
    let s = sampleSurfaceAt(x + r, z, footY, maxStep);
    if (s > best) best = s;
    s = sampleSurfaceAt(x - r, z, footY, maxStep);
    if (s > best) best = s;
    s = sampleSurfaceAt(x, z + r, footY, maxStep);
    if (s > best) best = s;
    s = sampleSurfaceAt(x, z - r, footY, maxStep);
    if (s > best) best = s;
    if (dirX !== 0 || dirZ !== 0) {
      s = sampleSurfaceAt(x + dirX * 0.22, z + dirZ * 0.22, footY, maxStep);
      if (s > best) best = s;
    }
    return best;
  }

  function findNearbyLadder(pos, footY) {
    if (!structuresGroup.visible || ladders.length === 0) return null;
    let best = null;
    let bestD2 = 1.35 * 1.35;
    for (let i = 0; i < ladders.length; i++) {
      const lad = ladders[i];
      if (footY < lad.minY - 1.2 || footY > lad.maxY + 0.75) continue;
      const dx = pos.x - lad.x;
      const dz = pos.z - lad.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = lad;
      }
    }
    return best;
  }

  return {
    structuresGroup,
    treesGroup,
    ambientGroup,
    streetlamps,
    ladders,
    buildingCatalog,
    elevators: elevatorsApi,
    houseRemodel: houseRemodelApi,
    fnafPizzeria: fnafPizzeriaApi,
    fastfoodStore: fastfoodStoreApi,
    casa1Remodel: casa1RemodelApi,
    casa2Remodel: casa2RemodelApi,
    casa3Remodel: casa3RemodelApi,
    casa4Remodel: casa4RemodelApi,
    casa5Remodel: casa5RemodelApi,
    casa6Remodel: casa6RemodelApi,
    batchHousesRemodel: batchHousesRemodelApi,
    residentialBuildingsRemodel: residentialBuildingsRemodelApi,
    sampleSurfaceAt,
    sampleFootSurfaceAt,
    findNearbyLadder,
    resolveCollisions: (pos, footY, radius = 0.38) => {
      collider.resolveHorizontal(pos, footY, radius, structuresGroup.visible, treesGroup.visible);
      if (structuresGroup.visible) {
        elevatorsApi.resolveCollisions(pos, footY, radius);
        for (let i = 0; i < remodelApis.length; i++) {
          remodelApis[i].resolveCollisions(pos, footY, radius);
        }
      }
    },
    updateInteractive: (dt, playerPos, footY, flyMode, nightFactor) => {
      interiorLightRig.beginFrame();
      elevatorsApi.update(dt, playerPos, footY, flyMode);
      for (let i = 0; i < remodelApis.length; i++) {
        remodelApis[i].update(dt, playerPos, footY, flyMode, nightFactor);
      }
      interiorLightRig.commitFrame();
    },
    getDoorPrompt: () => {
      for (let i = 0; i < remodelApis.length; i++) {
        const prompt = remodelApis[i].getPrompt();
        if (prompt) return prompt;
      }
      return null;
    },
    toggleNearestDoor: () => {
      for (let i = 0; i < remodelApis.length; i++) {
        if (remodelApis[i].toggleNearestDoor()) return true;
      }
      return false;
    },
    sampleCeilingAt: (x, z, footY) => {
      if (!structuresGroup.visible) return Infinity;
      const c = collider.sampleCeilingAt(x, z, footY);
      return elevatorsApi.sampleCeilingAt(x, z, footY, c);
    },
    updateTrees: (elapsed) => {
      if (treeWindEnabled) treeWindTime.value = elapsed;
    },
    updateAmbient,
    setTreeShadows,
    setQuality,
    updateLod,
  };
}
