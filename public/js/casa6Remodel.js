import * as THREE from 'three';
import {
  freezeStaticSubtree,
  getCachedCanvasTexture,
  getSharedGlassMaterials,
  getSharedStandardMaterial,
} from './renderOpt.js';

// Remodeled Casa #6 — "Casa Mid-Century Palm #06" (House_1 in chunk [0,1] · Trailers / East of Casa #4):
// Exterior shell: X in [-355.023, -336.343], Z in [-81.950, -73.450], Floor Y = 4.64, Ceiling Y = 8.14.
// Interior clear: X in [-354.773, -336.773], Z in [-81.700, -73.700].
const FLOOR_Y = 4.64;
const CEIL_Y = 8.14;

function createBuilder() {
  return { pos: [], nrm: [], uv: [], idx: [], vCount: 0 };
}

function addBox(b, cx, cy, cz, w, h, d, ry = 0) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  const cos = ry === 0 ? 1 : Math.cos(ry);
  const sin = ry === 0 ? 0 : Math.sin(ry);

  const pushFace = (verts, fnx, fny, fnz, uScale, vScale) => {
    const base = b.vCount;
    const rnx = fnx * cos + fnz * sin;
    const rnz = -fnx * sin + fnz * cos;
    for (let i = 0; i < 4; i++) {
      const [lx, ly, lz, u, v] = verts[i];
      b.pos.push(cx + lx * cos + lz * sin, cy + ly, cz - lx * sin + lz * cos);
      b.nrm.push(rnx, fny, rnz);
      b.uv.push(u * uScale, v * vScale);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    b.vCount += 4;
  };

  pushFace([[-hw, -hh, hd, 0, 0], [hw, -hh, hd, 1, 0], [hw, hh, hd, 1, 1], [-hw, hh, hd, 0, 1]], 0, 0, 1, w, h);
  pushFace([[hw, -hh, -hd, 0, 0], [-hw, -hh, -hd, 1, 0], [-hw, hh, -hd, 1, 1], [hw, hh, -hd, 0, 1]], 0, 0, -1, w, h);
  pushFace([[hw, -hh, hd, 0, 0], [hw, -hh, -hd, 1, 0], [hw, hh, -hd, 1, 1], [hw, hh, hd, 0, 1]], 1, 0, 0, d, h);
  pushFace([[-hw, -hh, -hd, 0, 0], [-hw, -hh, hd, 1, 0], [-hw, hh, hd, 1, 1], [-hw, hh, -hd, 0, 1]], -1, 0, 0, d, h);
  pushFace([[-hw, hh, hd, 0, 0], [hw, hh, hd, 1, 0], [hw, hh, -hd, 1, 1], [-hw, hh, -hd, 0, 1]], 0, 1, 0, w, d);
  pushFace([[-hw, -hh, -hd, 0, 0], [hw, -hh, -hd, 1, 0], [hw, -hh, hd, 1, 1], [-hw, -hh, hd, 0, 1]], 0, -1, 0, w, d);
}

function addSpanBox(b, x0, x1, y0, y1, z0, z1) {
  addBox(b, (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5, x1 - x0, y1 - y0, z1 - z0);
}

function addAtlasPlane(b, x, y, z, w, h, ry, col, row, cols = 2, rows = 2) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const pad = 0.01;
  const u0 = col / cols + pad;
  const u1 = (col + 1) / cols - pad;
  const v1 = 1 - row / rows - pad;
  const v0 = 1 - (row + 1) / rows + pad;
  const nx = sin;
  const nz = cos;
  const corners = [
    [-hw, -hh, u0, v0],
    [hw, -hh, u1, v0],
    [hw, hh, u1, v1],
    [-hw, hh, u0, v1],
  ];
  const base = b.vCount;
  for (let i = 0; i < 4; i++) {
    const [lx, ly, u, v] = corners[i];
    b.pos.push(x + lx * cos, y + ly, z - lx * sin);
    b.nrm.push(nx, 0, nz);
    b.uv.push(u, v);
  }
  b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  b.vCount += 4;
}

function finalizeBuilder(b) {
  if (b.vCount === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  geo.setIndex(b.idx);
  geo.computeBoundingSphere();
  return geo;
}

function createTeakParquetTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b5732';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#966039', '#7f4d2a', '#a16b43', '#875430'];
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const off = (r % 2) * 64;
    for (let col = -1; col < 3; col++) {
      ctx.fillStyle = tones[(r * 3 + col + 4) % tones.length];
      ctx.fillRect(col * 128 + off, y, 128, 32);
      ctx.strokeStyle = 'rgba(38, 20, 8, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(col * 128 + off, y, 128, 32);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createTerrazzoTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ebe4d6';
  ctx.fillRect(0, 0, 256, 256);
  const chips = ['#4f705c', '#c7724c', '#d5b982', '#52575e', '#c9bfae'];
  let seed = 6061;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 360; i++) {
    ctx.fillStyle = chips[i % chips.length];
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 2 + rand() * 5;
    const h = 2 + rand() * 5;
    ctx.fillRect(x, y, w, h);
  }
  ctx.strokeStyle = 'rgba(136, 126, 110, 0.42)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGeometricTileTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e6dfd1';
  ctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      const x = col * step;
      const y = r * step;
      ctx.fillStyle = (r + col) % 2 === 0 ? '#4d6f5c' : '#d6b472';
      ctx.beginPath();
      ctx.arc(x + step * 0.5, y + step * 0.5, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2ece0';
      ctx.beginPath();
      ctx.arc(x + step * 0.5, y + step * 0.5, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c5baa7';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, step, step);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCasa6Atlas(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b2421';
  ctx.fillRect(0, 0, 512, 512);

  const cell = (col, row, fn) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(col * 256, row * 256, 256, 256);
    ctx.clip();
    ctx.translate(col * 256, row * 256);
    fn();
    ctx.restore();
  };

  // (0,0) Mid-Century Desert Lounge Screen
  cell(0, 0, () => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#f4c87a');
    g.addColorStop(0.56, '#df744a');
    g.addColorStop(0.58, '#3b5d4f');
    g.addColorStop(1, '#21372f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#fff1be';
    ctx.beginPath();
    ctx.arc(178, 92, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a2923';
    ctx.beginPath();
    ctx.moveTo(0, 152);
    ctx.lineTo(90, 108);
    ctx.lineTo(185, 152);
    ctx.lineTo(256, 122);
    ctx.lineTo(256, 256);
    ctx.lineTo(0, 256);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText('CASA PALM · 06', 20, 32);
  });

  // (1,0) Modernist Arch Print "BOIS PALM 1962"
  cell(1, 0, () => {
    ctx.fillStyle = '#f4ede0';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#8b5732';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);
    ctx.fillStyle = '#d48f3e';
    ctx.beginPath();
    ctx.arc(128, 106, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f6753';
    ctx.beginPath();
    ctx.arc(128, 146, 46, Math.PI, 0);
    ctx.lineTo(174, 188);
    ctx.lineTo(82, 188);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#202b27';
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOIS PALM · 62', 128, 224);
  });

  // (0,1) Address Plaque "PALM #06"
  cell(0, 1, () => {
    ctx.fillStyle = '#263a33';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#e0be79';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 24, 228, 208);
    ctx.fillStyle = '#e0be79';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MID-CENTURY', 128, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText('#06', 128, 178);
  });

  // (1,1) Studio Architect Screen
  cell(1, 1, () => {
    ctx.fillStyle = '#15221e';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#34584b';
    ctx.lineWidth = 2;
    for (let i = 32; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8c170';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText('ESTUDIO PALM · 06', 28, 42);
    ctx.strokeStyle = '#73b996';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 68, 184, 132);
    ctx.fillStyle = '#cbead8';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('PLANO ARQUITECTÓNICO', 44, 124);
    ctx.fillText('SECCIÓN TRAILERS', 44, 156);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCasa6Remodel(renderer, collider, surfaceIndex, cullableBuildings, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group();
  group.name = 'Casa #6 Remodelada (Mid-Century Palm)';

  const teakTex = getCachedCanvasTexture('plank_teak_warm', 256, maxAniso, (ctx) => {
    ctx.fillStyle = '#8b5732';
    ctx.fillRect(0, 0, 256, 256);
    const tones = ['#966039', '#7f4d2a', '#a16b43', '#875430'];
    for (let r = 0; r < 8; r++) {
      const y = r * 32;
      const off = (r % 2) * 64;
      for (let col = -1; col < 3; col++) {
        ctx.fillStyle = tones[(r * 3 + col + 4) % tones.length];
        ctx.fillRect(col * 128 + off, y, 128, 32);
        ctx.strokeStyle = 'rgba(38, 20, 8, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(col * 128 + off, y, 128, 32);
      }
    }
  });
  const terrazzoTex = getCachedCanvasTexture('floor_terrazzo', 256, maxAniso, (ctx) => {
    ctx.fillStyle = '#ebe4d6';
    ctx.fillRect(0, 0, 256, 256);
    const chips = ['#4f705c', '#c7724c', '#d5b982', '#52575e', '#c9bfae'];
    let seed = 6061;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = chips[i % chips.length];
      ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 5, 2 + rand() * 5);
    }
    ctx.strokeStyle = 'rgba(136, 126, 110, 0.42)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
  });
  const geoTileTex = getCachedCanvasTexture('floor_geotile', 256, maxAniso, (ctx) => {
    ctx.fillStyle = '#e6dfd1';
    ctx.fillRect(0, 0, 256, 256);
    const step = 64;
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        const x = col * step;
        const y = r * step;
        ctx.fillStyle = (r + col) % 2 === 0 ? '#4d6f5c' : '#d6b472';
        ctx.beginPath(); ctx.arc(x + step * 0.5, y + step * 0.5, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f2ece0';
        ctx.beginPath(); ctx.arc(x + step * 0.5, y + step * 0.5, 10, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#c5baa7'; ctx.lineWidth = 2; ctx.strokeRect(x, y, step, step);
      }
    }
  });
  const atlasTex = createCasa6Atlas(maxAniso);
  const { glass: sharedGlass, ecoGlass: sharedEcoGlass } = getSharedGlassMaterials();

  const materials = {
    teakFloor: getSharedStandardMaterial('casa6_teakFloor', { map: teakTex, roughness: 0.46, metalness: 0.04 }),
    terrazzo: getSharedStandardMaterial('shared_terrazzoMat', { map: terrazzoTex, roughness: 0.32, metalness: 0.04 }),
    geoTile: getSharedStandardMaterial('casa6_geoTile', { map: geoTileTex, roughness: 0.44, metalness: 0.04 }),
    walnut: getSharedStandardMaterial('casa6_walnut', { color: 0x7d4c2b, roughness: 0.52, metalness: 0.04 }),
    warmPlaster: getSharedStandardMaterial('shared_plaster', { color: 0xf1eadc, roughness: 0.88, metalness: 0.01 }),
    sageGreen: getSharedStandardMaterial('casa6_sageGreen', { color: 0x456b58, roughness: 0.68, metalness: 0.04 }),
    mustardOchre: getSharedStandardMaterial('casa6_mustardOchre', { color: 0xd19438, roughness: 0.82, metalness: 0.02 }),
    terracotta: getSharedStandardMaterial('casa6_terracotta', { color: 0xc26948, roughness: 0.72, metalness: 0.02 }),
    charcoalMetal: getSharedStandardMaterial('shared_charcoalMetal', { color: 0x26292d, roughness: 0.34, metalness: 0.80 }),
    brass: getSharedStandardMaterial('shared_brass', { color: 0xd9af62, roughness: 0.24, metalness: 0.88 }),
    marbleWhite: getSharedStandardMaterial('shared_marble', { color: 0xf6f3ec, roughness: 0.20, metalness: 0.04 }),
    creamBoucle: getSharedStandardMaterial('casa6_creamBoucle', { color: 0xe7dfd1, roughness: 0.92, metalness: 0.01 }),
    palmFoliage: getSharedStandardMaterial('casa6_palmFoliage', { color: 0x3f7045, roughness: 0.72, metalness: 0.02 }),
    glowWarm: getSharedStandardMaterial('shared_glowWarm', {
      color: 0xfff3d8,
      emissive: 0xffcc80,
      emissiveIntensity: 1.45,
      roughness: 0.24,
    }),
    glass: sharedGlass,
    ecoGlass: sharedEcoGlass,
  };

  const B = {
    teakFloor: createBuilder(),
    terrazzo: createBuilder(),
    geoTile: createBuilder(),
    walnut: createBuilder(),
    warmPlaster: createBuilder(),
    sageGreen: createBuilder(),
    mustardOchre: createBuilder(),
    terracotta: createBuilder(),
    charcoalMetal: createBuilder(),
    brass: createBuilder(),
    marbleWhite: createBuilder(),
    creamBoucle: createBuilder(),
    palmFoliage: createBuilder(),
    glowWarm: createBuilder(),
    glass: createBuilder(),
  };
  const collSolid = createBuilder();
  const signsB = createBuilder();

  const F = FLOOR_Y;
  const C = CEIL_Y;

  const addPlant = (px, py, pz, potW = 0.44, potH = 0.44, leafW = 0.56, leafH = 0.72, addColl = true) => {
    addBox(B.terracotta, px, py + potH * 0.5 + 0.14, pz, potW, potH, potW);
    // Mid-century brass tripod stand legs
    addBox(B.brass, px - potW * 0.36, py + 0.18, pz - potW * 0.36, 0.04, 0.36, 0.04);
    addBox(B.brass, px + potW * 0.36, py + 0.18, pz - potW * 0.36, 0.04, 0.36, 0.04);
    addBox(B.brass, px, py + 0.18, pz + potW * 0.40, 0.04, 0.36, 0.04);
    addBox(B.walnut, px, py + potH + 0.24, pz, 0.07, 0.22, 0.07);
    addBox(B.palmFoliage, px, py + potH + leafH * 0.5 + 0.16, pz, leafW, leafH, leafW);
    addBox(B.palmFoliage, px + leafW * 0.18, py + potH + leafH * 0.76, pz - leafW * 0.15, leafW * 0.64, leafH * 0.52, leafW * 0.64, 0.48);
    if (addColl) {
      addSpanBox(collSolid, px - potW * 0.55, px + potW * 0.55, py, py + potH + leafH + 0.16, pz - potW * 0.55, pz + potW * 0.55);
    }
  };

  // =========================================================================
  // 1. ALL 6 EXTERIOR WINDOWS & SOUTH MID-CENTURY CANTILEVER PORCH
  // =========================================================================
  const addWindow = (axis, fixedPos, s0, s1, y0, y1) => {
    const span = s1 - s0;
    const h = y1 - y0;
    const midY = (y0 + y1) * 0.5;
    const midS = (s0 + s1) * 0.5;
    const placeBox = (builder, sc, yc, sw, yh, dp) => {
      if (axis === 'z') addBox(builder, sc, yc, fixedPos, sw, yh, dp);
      else addBox(builder, fixedPos, yc, sc, dp, yh, sw);
    };
    placeBox(B.charcoalMetal, s0 + 0.035, midY, 0.07, h, 0.25);
    placeBox(B.charcoalMetal, s1 - 0.035, midY, 0.07, h, 0.25);
    placeBox(B.charcoalMetal, midS, y1 - 0.035, span, 0.07, 0.25);
    placeBox(B.walnut, midS, y0 + 0.03, span + 0.06, 0.06, 0.30);
    // Asymmetric mid-century brass/charcoal divider bar
    placeBox(B.charcoalMetal, midS, midY, 0.045, h - 0.08, 0.12);
    placeBox(B.brass, midS, midY + 0.28, span - 0.10, 0.035, 0.10);
    placeBox(B.glass, midS - span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(B.glass, midS + span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(collSolid, midS, midY, span, h, 0.18);
  };

  // Exact 6 window openings of Casa #6
  addWindow('z', -81.825, -344.898, -342.898, 5.64, 7.64); // North Kitchen window
  addWindow('z', -81.825, -340.273, -338.273, 5.64, 7.64); // North East Lounge window
  addWindow('x', -336.648, -80.700, -78.700, 5.64, 7.64); // East N Lounge window
  addWindow('x', -336.648, -76.700, -74.700, 5.64, 7.64); // East S Dining window
  addWindow('z', -73.575, -353.273, -351.273, 5.64, 7.64); // South W Spa Bath window
  addWindow('z', -73.575, -349.898, -347.898, 5.64, 7.64); // South Mid-W Studio window

  // South Front Door Frame (Z = -73.575, X[-344.773..-342.523])
  addSpanBox(B.charcoalMetal, -344.773, -344.693, F, 7.14, -73.70, -73.45);
  addSpanBox(B.charcoalMetal, -342.603, -342.523, F, 7.14, -73.70, -73.45);
  addSpanBox(B.charcoalMetal, -344.773, -342.523, 7.06, 7.14, -73.70, -73.45);

  // Exterior South Mid-Century Terrazzo Porch (X[-346.40..-340.90], Z[-73.45..-71.35])
  addSpanBox(B.terrazzo, -346.40, -340.90, 4.48, F + 0.015, -73.45, -71.35);
  addSpanBox(B.marbleWhite, -344.90, -342.40, 4.48, 4.58, -71.35, -70.75); // wide entry step
  for (const px of [-346.22, -341.08]) {
    addSpanBox(B.charcoalMetal, px - 0.08, px + 0.08, 4.50, 7.18, -71.60, -71.44);
    addSpanBox(collSolid, px - 0.10, px + 0.10, 4.50, 7.18, -71.62, -71.42);
  }
  // Decorative Mid-Century geometric screen fin on West porch side
  addSpanBox(B.geoTile, -346.30, -345.35, F + 0.02, 7.18, -71.60, -71.44);
  addSpanBox(collSolid, -346.34, -345.32, F, 7.18, -71.62, -71.42);
  // Flat cantilevered teak-lined porch canopy
  addSpanBox(B.charcoalMetal, -346.48, -340.82, 7.18, 7.34, -73.45, -71.30);
  addSpanBox(B.walnut, -346.36, -340.94, 7.16, 7.20, -73.45, -71.38);

  // Brass Cylinder Sconces & Address Plaque "#06"
  for (const lx of [-345.10, -342.18]) {
    addBox(B.charcoalMetal, lx, 6.68, -73.41, 0.20, 0.42, 0.08);
    addBox(B.glowWarm, lx, 6.68, -73.39, 0.14, 0.30, 0.06);
  }
  addAtlasPlane(signsB, -345.20, 6.18, -73.40, 0.44, 0.44, 0, 0, 1);

  // Porch Bench & Potted Palms
  addSpanBox(B.walnut, -342.20, -341.22, F + 0.38, F + 0.44, -72.90, -72.35);
  addSpanBox(B.charcoalMetal, -342.14, -342.06, F, F + 0.38, -72.85, -72.40);
  addSpanBox(B.charcoalMetal, -341.36, -341.28, F, F + 0.38, -72.85, -72.40);
  addSpanBox(collSolid, -342.24, -341.18, F, F + 0.50, -72.94, -72.31);
  addPlant(-345.80, F, -72.30, 0.46, 0.42, 0.62, 0.78, true);
  addPlant(-340.48, F, -72.40, 0.46, 0.42, 0.58, 0.72, true);
  addPlant(-346.82, F, -72.40, 0.46, 0.42, 0.58, 0.72, true);

  // =========================================================================
  // 2. FLOORING, WALNUT CEILING BEAMS & MASTER SUITE / SPA BATH PARTITIONS
  // =========================================================================
  addSpanBox(B.teakFloor, -341.75, -336.79, F - 0.01, F + 0.016, -81.68, -73.72); // East Lounge & Dining
  addSpanBox(B.terrazzo, -346.00, -342.04, F - 0.01, F + 0.018, -76.94, -73.72); // Central Foyer
  addSpanBox(B.terrazzo, -345.75, -342.04, F - 0.01, F + 0.018, -81.68, -77.22); // North-Mid Gourmet Kitchen
  addSpanBox(B.teakFloor, -350.45, -346.00, F - 0.01, F + 0.016, -81.68, -73.72); // Mid-West Architect & Vinyl Studio
  addSpanBox(B.teakFloor, -354.75, -350.65, F - 0.01, F + 0.016, -81.68, -77.88); // NW Master Suite
  addSpanBox(B.terrazzo, -354.75, -350.65, F - 0.01, F + 0.018, -77.72, -73.72); // SW Spa Bath

  // Mid-Century Walnut Ceiling Beams & Brass Flush Canopy Fixtures
  for (let cx = -353.2; cx <= -338.0; cx += 2.6) {
    addSpanBox(B.walnut, cx - 0.06, cx + 0.06, C - 0.14, C - 0.02, -81.68, -73.72);
  }
  for (const [lx, lz] of [
    [-339.3, -79.4],
    [-339.3, -75.3],
    [-344.0, -79.4],
    [-348.2, -77.7],
    [-352.7, -79.8],
    [-352.7, -75.7],
  ]) {
    addBox(B.brass, lx, C - 0.04, lz, 0.90, 0.05, 0.90);
    addBox(B.glowWarm, lx, C - 0.07, lz, 0.76, 0.03, 0.76);
  }

  // Partition 1: West Master Suite Wall (X = -350.55, Z[-81.70..-73.70], doorway Z[-79.60..-78.15])
  addSpanBox(B.warmPlaster, -350.65, -350.45, F, C, -81.70, -79.60);
  addSpanBox(B.warmPlaster, -350.65, -350.45, F, C, -78.15, -73.70);
  addSpanBox(B.warmPlaster, -350.65, -350.45, F + 2.30, C, -79.60, -78.15);
  addSpanBox(collSolid, -350.67, -350.43, F, C, -81.70, -79.60);
  addSpanBox(collSolid, -350.67, -350.43, F, C, -78.15, -73.70);

  // Partition 2: Master Bedroom / SW Spa Bath Wall (Z = -77.80, X[-354.773..-350.65], doorway X[-353.30..-352.10])
  addSpanBox(B.warmPlaster, -354.773, -353.30, F, C, -77.88, -77.72);
  addSpanBox(B.warmPlaster, -352.10, -350.65, F, C, -77.88, -77.72);
  addSpanBox(B.warmPlaster, -353.30, -352.10, F + 2.30, C, -77.88, -77.72);
  addSpanBox(collSolid, -354.773, -353.30, F, C, -77.90, -77.70);
  addSpanBox(collSolid, -352.10, -350.65, F, C, -77.90, -77.70);

  // =========================================================================
  // 3. EAST LOUNGE & DINING PAVILION (X[-341.773..-336.773], Z[-81.70..-73.70])
  // =========================================================================
  // Walnut Slatted Feature Panel & Media Credenza on West Lounge Wall (X=-341.75, Z[-80.80..-77.70])
  addSpanBox(B.sageGreen, -341.76, -341.68, F + 0.02, C - 0.14, -81.68, -77.00);
  addSpanBox(B.walnut, -341.66, -341.10, F + 0.02, F + 0.56, -80.70, -77.85);
  addSpanBox(B.charcoalMetal, -341.66, -341.58, F + 0.78, F + 1.86, -80.25, -78.30);
  addAtlasPlane(signsB, -341.56, F + 1.32, -79.28, 1.82, 0.98, Math.PI * 0.5, 0, 0);
  addSpanBox(collSolid, -341.76, -341.06, F, F + 0.66, -80.74, -77.81);

  // Cream Bouclé Rug + Mustard Ochre Mid-Century Sofa facing West
  addSpanBox(B.creamBoucle, -340.90, -337.95, F + 0.016, F + 0.032, -80.95, -77.65);
  addSpanBox(B.mustardOchre, -339.20, -338.24, F + 0.14, F + 0.44, -80.65, -77.95);
  addSpanBox(B.mustardOchre, -338.52, -338.24, F + 0.44, F + 0.86, -80.65, -77.95);
  addSpanBox(B.brass, -339.12, -339.04, F + 0.02, F + 0.14, -80.55, -80.47);
  addSpanBox(B.brass, -339.12, -339.04, F + 0.02, F + 0.14, -78.13, -78.05);
  addSpanBox(B.brass, -338.40, -338.32, F + 0.02, F + 0.14, -80.55, -80.47);
  addSpanBox(B.brass, -338.40, -338.32, F + 0.02, F + 0.14, -78.13, -78.05);
  addSpanBox(B.sageGreen, -338.78, -338.50, F + 0.44, F + 0.66, -80.30, -79.82);
  addSpanBox(B.creamBoucle, -338.78, -338.50, F + 0.44, F + 0.66, -78.78, -78.30);
  addSpanBox(collSolid, -339.24, -338.20, F, F + 0.90, -80.70, -77.90);

  // Walnut & Brass Coffee Table
  addSpanBox(B.walnut, -340.38, -339.58, F + 0.34, F + 0.40, -79.95, -78.65);
  addSpanBox(B.brass, -340.28, -339.68, F + 0.02, F + 0.34, -79.85, -78.75);
  addSpanBox(collSolid, -340.42, -339.54, F, F + 0.44, -80.00, -78.60);

  // South Dining Nook (clear of Lounge door Z[-76.45..-74.20] & East window Z[-76.70..-74.70])
  addSpanBox(B.walnut, -339.65, -337.95, F + 0.72, F + 0.78, -76.10, -74.50);
  addBox(B.brass, -338.80, F + 0.37, -75.30, 0.24, 0.70, 0.24);
  addBox(B.brass, -338.80, F + 0.03, -75.30, 0.72, 0.04, 0.72);
  for (const cz of [-75.65, -74.95]) {
    addBox(B.creamBoucle, -340.05, F + 0.46, cz, 0.44, 0.08, 0.44);
    addBox(B.walnut, -340.25, F + 0.72, cz, 0.08, 0.46, 0.42);
    addBox(B.creamBoucle, -337.55, F + 0.46, cz, 0.44, 0.08, 0.44);
    addBox(B.walnut, -337.35, F + 0.72, cz, 0.08, 0.46, 0.42);
  }
  addSpanBox(collSolid, -340.32, -337.28, F, F + 0.96, -76.16, -74.44);

  // Brass Sputnik Chandelier over Dining & Arc Lamp + Palm in Corners
  addBox(B.brass, -338.80, C - 0.32, -75.30, 0.06, 0.56, 0.06);
  addBox(B.brass, -338.80, C - 0.62, -75.30, 0.76, 0.05, 0.76);
  addBox(B.glowWarm, -339.15, C - 0.62, -75.30, 0.14, 0.14, 0.14);
  addBox(B.glowWarm, -338.45, C - 0.62, -75.30, 0.14, 0.14, 0.14);
  addBox(B.glowWarm, -338.80, C - 0.62, -75.65, 0.14, 0.14, 0.14);
  addBox(B.glowWarm, -338.80, C - 0.62, -74.95, 0.14, 0.14, 0.14);

  addBox(B.charcoalMetal, -337.32, F + 0.90, -81.15, 0.14, 1.76, 0.14);
  addBox(B.glowWarm, -337.32, F + 1.78, -81.15, 0.38, 0.30, 0.38);
  addPlant(-337.35, F, -74.22, 0.44, 0.42, 0.58, 0.74, true);

  // =========================================================================
  // 4. NORTH-MID GOURMET KITCHEN (X[-345.773..-342.023], Z[-81.70..-77.20])
  // =========================================================================
  // North Under-Window Marble & Sage Sink Counter (Z[-81.68..-80.96], X[-345.75..-342.95])
  addSpanBox(B.sageGreen, -345.75, -342.95, F + 0.02, F + 0.86, -81.68, -80.98);
  addSpanBox(B.marbleWhite, -345.75, -342.92, F + 0.86, F + 0.92, -81.68, -80.94);
  addSpanBox(B.charcoalMetal, -344.28, -343.52, F + 0.88, F + 0.94, -81.48, -81.12);
  addSpanBox(B.brass, -343.94, -343.86, F + 0.92, F + 1.24, -81.56, -81.48);
  addBox(B.brass, -345.32, F + 1.08, -81.30, 0.32, 0.34, 0.32); // espresso maker

  // West Wall Induction Stove + Brass Hood + Walnut Upper Cabinets (X[-345.75..-345.00], Z[-80.96..-78.10])
  addSpanBox(B.sageGreen, -345.75, -345.02, F + 0.02, F + 0.86, -80.96, -78.10);
  addSpanBox(B.marbleWhite, -345.75, -344.98, F + 0.86, F + 0.92, -80.98, -78.08);
  addSpanBox(B.charcoalMetal, -345.62, -345.10, F + 0.92, F + 0.95, -80.05, -79.05);
  addSpanBox(B.brass, -345.73, -345.06, F + 1.84, F + 2.12, -80.15, -78.95);
  addSpanBox(B.charcoalMetal, -345.73, -345.34, F + 2.12, C - 0.05, -79.75, -79.35);
  addSpanBox(B.walnut, -345.75, -345.32, F + 1.78, F + 2.46, -78.85, -77.45);

  // NE Corner Double Fridge & East Coffee Bar
  addSpanBox(B.creamBoucle, -342.88, -342.04, F + 0.02, F + 2.12, -81.68, -80.82);
  addSpanBox(B.brass, -342.48, -342.44, F + 0.24, F + 1.98, -80.82, -80.78);
  addSpanBox(B.walnut, -342.58, -342.04, F + 0.02, F + 0.88, -79.75, -78.05);
  addSpanBox(B.marbleWhite, -342.62, -342.04, F + 0.88, F + 0.93, -79.78, -78.02);
  addSpanBox(collSolid, -345.76, -342.90, F, F + 1.00, -81.68, -80.92);
  addSpanBox(collSolid, -345.76, -344.96, F, F + 1.00, -80.98, -78.06);
  addSpanBox(collSolid, -342.90, -342.04, F, F + 2.14, -81.68, -80.78);
  addSpanBox(collSolid, -342.64, -342.04, F, F + 0.98, -79.80, -78.00);

  // =========================================================================
  // 5. MID-WEST ARCHITECT STUDIO & VINYL GALLERY (X[-350.45..-346.023], Z[-81.70..-73.70])
  // =========================================================================
  // Walnut Bookshelf & Vinyl Credenza along East Divider Wall (X[-346.72..-346.04], Z[-81.30..-77.50])
  addSpanBox(B.walnut, -346.72, -346.04, F + 0.02, F + 0.76, -80.60, -77.60);
  addSpanBox(B.charcoalMetal, -346.55, -346.12, F + 0.76, F + 0.84, -79.55, -79.05); // turntable
  addSpanBox(B.brass, -346.50, -346.16, F + 0.84, F + 0.88, -79.50, -79.10);
  // Floating walnut shelves & Modernist Art Poster above
  addSpanBox(B.walnut, -346.46, -346.04, F + 2.08, F + 2.14, -80.50, -77.70);
  addAtlasPlane(signsB, -346.06, F + 1.44, -79.10, 1.05, 0.84, -Math.PI * 0.5, 1, 0);
  addSpanBox(collSolid, -346.75, -346.02, F, F + 0.90, -80.64, -77.56);

  // North Wall Architect Desk + Drafting Chair (Z[-81.68..-80.92], X[-349.95..-347.50])
  addSpanBox(B.walnut, -349.95, -347.50, F + 0.72, F + 0.78, -81.68, -80.92);
  addSpanBox(B.charcoalMetal, -349.90, -349.82, F + 0.02, F + 0.72, -81.62, -80.98);
  addSpanBox(B.charcoalMetal, -347.63, -347.55, F + 0.02, F + 0.72, -81.62, -80.98);
  addBox(B.charcoalMetal, -348.72, F + 1.06, -81.48, 0.78, 0.46, 0.06);
  addAtlasPlane(signsB, -348.72, F + 1.06, -81.44, 0.72, 0.40, 0, 1, 1);
  addBox(B.sageGreen, -348.72, F + 0.46, -80.35, 0.48, 0.08, 0.48);
  addBox(B.sageGreen, -348.72, F + 0.74, -80.12, 0.46, 0.50, 0.08);
  addSpanBox(collSolid, -349.98, -347.46, F, F + 1.15, -81.70, -80.06);

  // South Reading Lounge Corner under S2 Window (X[-349.90..-347.80], Z[-76.00..-74.20])
  addSpanBox(B.creamBoucle, -349.95, -347.65, F + 0.016, F + 0.032, -76.50, -74.35);
  addBox(B.mustardOchre, -349.40, F + 0.36, -75.40, 0.78, 0.30, 0.78, 0.35);
  addBox(B.mustardOchre, -349.68, F + 0.64, -75.56, 0.16, 0.48, 0.74, 0.35);
  addBox(B.walnut, -348.20, F + 0.46, -74.55, 0.52, 0.06, 0.52);
  addBox(B.brass, -348.20, F + 0.23, -74.55, 0.10, 0.44, 0.10);
  addSpanBox(collSolid, -349.90, -348.90, F, F + 0.90, -75.95, -74.90);
  addSpanBox(collSolid, -348.48, -347.92, F, F + 0.52, -74.83, -74.27);
  addPlant(-346.50, F, -74.22, 0.42, 0.40, 0.54, 0.68, true);

  // =========================================================================
  // 6. NW MASTER SUITE (X[-354.773..-350.65], Z[-81.70..-77.88])
  // =========================================================================
  // Sage Green Feature North Wall
  addSpanBox(B.sageGreen, -354.74, -350.68, F + 0.02, C - 0.14, -81.68, -81.60);
  // Platform King Bed facing South (Z[-81.56..-79.42], X[-354.05..-352.00])
  addSpanBox(B.walnut, -354.05, -352.00, F + 0.04, F + 0.34, -81.56, -79.42);
  addSpanBox(B.creamBoucle, -354.18, -351.87, F + 0.34, F + 1.24, -81.62, -81.48);
  addSpanBox(B.marbleWhite, -353.97, -352.08, F + 0.34, F + 0.62, -81.46, -79.50);
  addSpanBox(B.mustardOchre, -353.99, -352.06, F + 0.56, F + 0.65, -80.28, -79.48);
  addSpanBox(B.creamBoucle, -353.82, -353.12, F + 0.62, F + 0.76, -81.36, -80.90);
  addSpanBox(B.creamBoucle, -352.92, -352.22, F + 0.62, F + 0.76, -81.36, -80.90);
  addSpanBox(collSolid, -354.10, -351.95, F, F + 0.86, -81.62, -79.38);

  // Mid-Century Floating Nightstands + Globe Lamps
  for (const nx of [-354.44, -351.55]) {
    addBox(B.walnut, nx, F + 0.34, -81.30, 0.48, 0.44, 0.46);
    addBox(B.brass, nx, F + 0.64, -81.30, 0.12, 0.18, 0.12);
    addBox(B.glowWarm, nx, F + 0.80, -81.30, 0.24, 0.22, 0.24);
    addSpanBox(collSolid, nx - 0.26, nx + 0.26, F, F + 0.88, -81.56, -81.04);
  }

  // West Wall Walnut Dresser (clear of South bathroom doorway X[-353.30..-352.10])
  addSpanBox(B.walnut, -354.75, -354.22, F + 0.12, F + 0.86, -79.15, -78.00);
  addSpanBox(B.brass, -354.68, -354.26, F + 0.02, F + 0.12, -79.08, -78.07);
  addSpanBox(collSolid, -354.76, -354.18, F, F + 0.90, -79.18, -77.96);

  // =========================================================================
  // 7. SW SPA BATHROOM (X[-354.773..-350.65], Z[-77.72..-73.70])
  // =========================================================================
  // Walk-In Glass Rain Shower (NW Corner X[-354.75..-353.45], Z[-77.70..-75.95])
  addSpanBox(B.geoTile, -354.75, -353.45, F + 0.018, F + 0.07, -77.70, -75.95);
  addSpanBox(B.glass, -353.49, -353.45, F + 0.07, F + 2.20, -77.70, -76.50);
  addSpanBox(B.charcoalMetal, -353.52, -353.42, F + 0.07, F + 2.22, -76.54, -76.48);
  addSpanBox(B.brass, -354.75, -354.28, F + 2.02, F + 2.18, -76.88, -76.78);
  addSpanBox(collSolid, -353.54, -353.40, F, F + 2.20, -77.70, -76.46);

  // Double Walnut Vanity & Lit Brass Mirror (West Wall X[-354.75..-354.04], Z[-75.70..-73.95])
  addSpanBox(B.walnut, -354.75, -354.06, F + 0.44, F + 0.86, -75.70, -73.95);
  addSpanBox(B.marbleWhite, -354.75, -354.02, F + 0.86, F + 0.92, -75.74, -73.92);
  addSpanBox(B.glowWarm, -354.75, -354.67, F + 1.15, F + 2.08, -75.56, -74.08);
  addSpanBox(B.glass, -354.67, -354.63, F + 1.21, F + 2.02, -75.50, -74.14);
  addSpanBox(collSolid, -354.76, -354.00, F, F + 1.10, -75.76, -73.90);

  // Modern Toilet & Teak Spa Bench (East Wall X[-351.45..-350.67])
  addSpanBox(B.marbleWhite, -351.42, -350.70, F + 0.02, F + 0.44, -77.40, -76.68);
  addSpanBox(B.marbleWhite, -351.02, -350.67, F + 0.44, F + 0.88, -77.48, -76.60);
  addSpanBox(collSolid, -351.46, -350.66, F, F + 0.95, -77.50, -76.58);
  addSpanBox(B.walnut, -351.14, -350.68, F + 0.36, F + 0.44, -75.40, -74.25);
  addSpanBox(collSolid, -351.16, -350.66, F, F + 0.48, -75.44, -74.21);

  if (collSolid.vCount > 0 && collider) {
    collider.addBatchGeometry(new Float32Array(collSolid.pos), new Uint32Array(collSolid.idx));
  }
  for (const fb of [B.teakFloor, B.terrazzo, B.geoTile]) {
    if (fb.vCount > 0 && surfaceIndex) {
      surfaceIndex.addBatchGeometry(new Float32Array(fb.pos), new Uint32Array(fb.idx));
    }
  }

  let glassMesh = null;
  for (const [key, builder] of Object.entries(B)) {
    const geo = finalizeBuilder(builder);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, materials[key]);
    mesh.name = `Casa6_${key}`;
    mesh.castShadow = key !== 'teakFloor' && key !== 'terrazzo' && key !== 'geoTile' && key !== 'glass';
    mesh.receiveShadow = key !== 'glowWarm';
    if (key === 'glass') {
      mesh.renderOrder = 4;
      glassMesh = mesh;
    }
    group.add(mesh);
  }

  const signsGeo = finalizeBuilder(signsB);
  if (signsGeo) {
    const signsMat = new THREE.MeshBasicMaterial({ map: atlasTex, side: THREE.DoubleSide });
    const signsMesh = new THREE.Mesh(signsGeo, signsMat);
    signsMesh.name = 'Casa6_Atlas';
    group.add(signsMesh);
  }

  if (cullableBuildings) {
    cullableBuildings.push({ mesh: group, cx: -345.68, cz: -77.7, radius: 22 });
  }

  // =========================================================================
  // 8. INTERACTIVE DOORS ([E] Abrir / Cerrar, start open)
  // =========================================================================
  const doors = [];
  const addDoor = (id, label, axis, fixedPos, s0, s1, isGlass = true, isDouble = false) => {
    const totalW = s1 - s0 - 0.14;
    const leafW = isDouble ? totalW * 0.5 : totalW;
    const doorH = 2.26;
    const panes = [];

    const makeLeaf = (pivot, sign) => {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(leafW, doorH, 0.055),
        isGlass ? materials.charcoalMetal : materials.walnut
      );
      frame.position.set(sign * leafW * 0.5, doorH * 0.5, 0);
      const pane = isGlass
        ? new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.16, doorH - 0.24, 0.024), materials.glass)
        : new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.14, doorH - 0.14, 0.042), materials.teakFloor);
      pane.position.set(sign * leafW * 0.5, doorH * 0.5 + 0.02, 0);
      if (isGlass) pane.renderOrder = 4;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.09), materials.brass);
      handle.position.set(sign * (leafW - 0.12), 1.02, 0);
      pivot.add(frame, pane, handle);
      group.add(pivot);
      panes.push(pane);
    };

    const pivotA = new THREE.Group();
    makeLeaf(pivotA, 1);
    if (axis === 'z') pivotA.position.set(s0 + 0.07, F, fixedPos);
    else pivotA.position.set(fixedPos, F, s0 + 0.07);

    let pivotB = null;
    if (isDouble) {
      pivotB = new THREE.Group();
      makeLeaf(pivotB, -1);
      if (axis === 'z') pivotB.position.set(s1 - 0.07, F, fixedPos);
      else pivotB.position.set(fixedPos, F, s1 - 0.07);
    }

    const baseRot = axis === 'z' ? 0 : -Math.PI * 0.5;
    const openAngle = Math.PI * 0.45;
    pivotA.rotation.y = baseRot + openAngle;
    if (pivotB) pivotB.rotation.y = baseRot - openAngle;

    doors.push({
      id,
      label,
      axis,
      fixedPos,
      s0: s0 + 0.07,
      s1: s1 - 0.07,
      midX: axis === 'z' ? (s0 + s1) * 0.5 : fixedPos,
      midZ: axis === 'z' ? fixedPos : (s0 + s1) * 0.5,
      baseRot,
      openAngle,
      angle: openAngle,
      isOpen: true,
      isGlass,
      pivotA,
      pivotB,
      panes,
    });
  };

  addDoor('front', 'Puerta Principal (Casa #6)', 'z', -73.575, -344.773, -342.523, true, true);
  addDoor('lounge', 'Puerta Salón (Casa #6)', 'x', -341.898, -76.45, -74.20, true, true);
  addDoor('kitchen', 'Puerta Cocina (Casa #6)', 'z', -77.075, -345.273, -343.023, true, true);
  addDoor('suite', 'Puerta Suite (Casa #6)', 'x', -350.55, -79.60, -78.15, false, false);
  addDoor('bath', 'Puerta Baño (Casa #6)', 'z', -77.80, -353.30, -352.10, false, false);

  const dynPivots = [];
  for (let i = 0; i < doors.length; i++) {
    dynPivots.push(doors[i].pivotA);
    if (doors[i].pivotB) dynPivots.push(doors[i].pivotB);
  }
  freezeStaticSubtree(group, dynPivots);

  let nearestDoor = null;
  let animatingDoors = 0;
  let closedDoorCount = 0;
  let currentFastGlass = false;

  const recountClosed = () => {
    let c = 0;
    for (let i = 0; i < doors.length; i++) {
      if (doors[i].angle <= 0.65 || !doors[i].isOpen) c++;
    }
    closedDoorCount = c;
  };

  function update(dt, playerPos, footY, flyMode, nightFactor = 0) {
    if (!group.visible) {
      nearestDoor = null;
      return;
    }

    if (animatingDoors > 0) {
      let still = 0;
      for (let i = 0; i < doors.length; i++) {
        const d = doors[i];
        const target = d.isOpen ? d.openAngle : 0;
        if (Math.abs(d.angle - target) > 0.002) {
          d.angle = THREE.MathUtils.damp(d.angle, target, 10, dt);
          d.pivotA.rotation.y = d.baseRot + d.angle;
          if (d.pivotB) d.pivotB.rotation.y = d.baseRot - d.angle;
          still++;
        } else if (d.angle !== target) {
          d.angle = target;
          d.pivotA.rotation.y = d.baseRot + target;
          if (d.pivotB) d.pivotB.rotation.y = d.baseRot - target;
        }
      }
      animatingDoors = still;
      recountClosed();
    }

    const dxC = playerPos.x + 345.68;
    const dzC = playerPos.z + 77.7;
    const distSq = dxC * dxC + dzC * dzC;

    if (!flyMode && distSq <= 20 * 20 && Math.abs(footY - F) < 1.8) {
      let bestDoor = null;
      let bestD2 = 2.6 * 2.6;
      for (let i = 0; i < doors.length; i++) {
        const d = doors[i];
        const dx = playerPos.x - d.midX;
        const dz = playerPos.z - d.midZ;
        const d2 = dx * dx + dz * dz;
        if (d2 <= bestD2) {
          bestD2 = d2;
          bestDoor = d;
        }
      }
      nearestDoor = bestDoor;
    } else {
      nearestDoor = null;
    }

    if (!interiorLightRig || distSq > 28 * 28) return;
    const dist = Math.sqrt(distSq);
    const fade = THREE.MathUtils.clamp(1 - (dist - 16) / 12, 0, 1);
    const boost = THREE.MathUtils.lerp(1.25, 2.35, nightFactor);
    interiorLightRig.submit(distSq, {
      ax: -340.8,
      ay: C - 0.55,
      az: -77.7,
      colorA: 0xffe5b8,
      intensityA: boost * fade,
      distA: 15,
      decayA: 1.45,
      hasB: true,
      bx: -350.8,
      by: C - 0.55,
      bz: -77.7,
      colorB: 0xffe8c0,
      intensityB: boost * 0.92 * fade,
      distB: 15,
      decayB: 1.45,
    });
  }

  function resolveCollisions(pos, footY, radius) {
    if (closedDoorCount === 0 || !group.visible) return;
    if (footY < F - 0.6 || footY > C + 0.5) return;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (d.angle > 0.65) continue;
      const ax = d.axis === 'z' ? d.s0 : d.fixedPos;
      const az = d.axis === 'z' ? d.fixedPos : d.s0;
      const bx = d.axis === 'z' ? d.s1 : d.fixedPos;
      const bz = d.axis === 'z' ? d.fixedPos : d.s1;
      const abx = bx - ax;
      const abz = bz - az;
      const abLenSq = abx * abx + abz * abz;
      if (abLenSq < 1e-6) continue;
      const t = THREE.MathUtils.clamp(((pos.x - ax) * abx + (pos.z - az) * abz) / abLenSq, 0, 1);
      const cx = ax + abx * t;
      const cz = az + abz * t;
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const minD = radius + 0.05;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 1e-8) {
        const dist = Math.sqrt(dSq);
        const push = (minD - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }

  function toggleNearestDoor() {
    if (!nearestDoor) return false;
    nearestDoor.isOpen = !nearestDoor.isOpen;
    animatingDoors = doors.length;
    recountClosed();
    return true;
  }

  function getPrompt() {
    if (!nearestDoor) return null;
    return `${nearestDoor.label} · [E] ${nearestDoor.isOpen ? 'Cerrar' : 'Abrir'}`;
  }

  return {
    group,
    cx: -345.68,
    cz: -77.7,
    radius: 18,
    update,
    resolveCollisions,
    toggleNearestDoor,
    getPrompt,
    setQuality: ({ fastGlass = false, isPotato = false } = {}) => {
      const useFast = Boolean(fastGlass || isPotato);
      if (useFast !== currentFastGlass) {
        currentFastGlass = useFast;
        const gm = useFast ? materials.ecoGlass : materials.glass;
        if (glassMesh) glassMesh.material = gm;
        for (let i = 0; i < doors.length; i++) {
          if (doors[i].isGlass) {
            for (let p = 0; p < doors[i].panes.length; p++) {
              doors[i].panes[p].material = gm;
            }
          }
        }
      }
    },
    setAllowLights: () => {},
  };
}
