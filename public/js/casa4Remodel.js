import * as THREE from 'three';
import {
  freezeStaticSubtree,
  getSharedGlassMaterials,
  getSharedStandardMaterial,
} from './renderOpt.js';

// Remodeled Casa #4 — "Casa Botánica Japandi #04" (House_1 in chunk [0,1] · Trailers / East of Casa #2):
// Exterior shell: X in [-374.70, -366.20], Z in [-91.91, -73.41], Floor Y = 4.54, Ceiling Y = 8.04.
// Interior clear: X in [-374.45, -366.45], Z in [-91.66, -73.66].
const FLOOR_Y = 4.54;
const CEIL_Y = 8.04;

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

function createHinokiWoodTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#bd9667';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#c9a476', '#b58d5e', '#c29b6d', '#ad8456'];
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const off = (r % 2) * 64;
    for (let col = -1; col < 3; col++) {
      ctx.fillStyle = tones[(r * 5 + col + 4) % tones.length];
      ctx.fillRect(col * 128 + off, y, 128, 32);
      ctx.strokeStyle = 'rgba(72, 48, 24, 0.34)';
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

function createTravertineTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dcd4c6';
  ctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = ((x + y) / step) % 2 === 0 ? '#e3dcd0' : '#d6cebf';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      ctx.fillStyle = 'rgba(155, 142, 122, 0.22)';
      ctx.fillRect(x + 8, y + 18, step - 18, 4);
      ctx.fillRect(x + 12, y + 40, step - 24, 3);
    }
  }
  ctx.strokeStyle = '#b4aa9a';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += step) {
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

function createTatamiTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c4be92';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    ctx.fillStyle = (y / 4) % 2 === 0 ? 'rgba(165, 160, 114, 0.35)' : 'rgba(218, 214, 174, 0.28)';
    ctx.fillRect(0, y, 256, 2);
  }
  ctx.strokeStyle = '#334639';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCasa4Atlas(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181e1a';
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

  // (0,0) Lounge Botanical Sun & Mountain Screen / Art
  cell(0, 0, () => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#efe7d6');
    g.addColorStop(0.65, '#d9cdb6');
    g.addColorStop(1, '#8ea18a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#c85a3a';
    ctx.beginPath();
    ctx.arc(174, 82, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3e5444';
    ctx.beginPath();
    ctx.moveTo(0, 256);
    ctx.lineTo(86, 138);
    ctx.lineTo(164, 212);
    ctx.lineTo(256, 146);
    ctx.lineTo(256, 256);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#222b24';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText('JAPANDI · ZEN 04', 20, 32);
  });

  // (1,0) Botanical Leaf Print Frame
  cell(1, 0, () => {
    ctx.fillStyle = '#f3eee4';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#6c5136';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);
    ctx.fillStyle = '#4c7352';
    ctx.beginPath();
    ctx.ellipse(128, 108, 46, 72, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f3eee4';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(128, 46);
    ctx.lineTo(128, 172);
    ctx.stroke();
    ctx.fillStyle = '#2e3830';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CASA BOTÁNICA', 128, 216);
  });

  // (0,1) Address Plaque "JAPANDI #04"
  cell(0, 1, () => {
    ctx.fillStyle = '#232824';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#c9a063';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 24, 228, 208);
    ctx.fillStyle = '#b9ccb4';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CASA BOTÁNICA', 128, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText('#04', 128, 178);
  });

  // (1,1) Studio Desk Monitor (Botanical Greenhouse Monitor)
  cell(1, 1, () => {
    ctx.fillStyle = '#121b18';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#33594b';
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
    ctx.fillStyle = '#7ed4a4';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText('FLORA STUDIO · 04', 28, 42);
    ctx.strokeStyle = '#d4b483';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 68, 184, 132);
    ctx.fillStyle = '#9ce6ba';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText('TEMP 22°C · HUM 54%', 46, 126);
    ctx.fillText('LUZ NATURAL: ÓPTIMA', 44, 158);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCasa4Remodel(renderer, collider, surfaceIndex, cullableBuildings, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group();
  group.name = 'Casa #4 Remodelada (Casa Botánica Japandi)';

  const hinokiTex = createHinokiWoodTexture(maxAniso);
  const travertineTex = createTravertineTexture(maxAniso);
  const tatamiTex = createTatamiTexture(maxAniso);
  const atlasTex = createCasa4Atlas(maxAniso);
  const { glass: sharedGlass, ecoGlass: sharedEcoGlass } = getSharedGlassMaterials();

  const materials = {
    hinokiFloor: getSharedStandardMaterial('casa4_hinokiFloor', { map: hinokiTex, roughness: 0.48, metalness: 0.03 }),
    travertine: getSharedStandardMaterial('casa4_travertine', { map: travertineTex, roughness: 0.36, metalness: 0.05 }),
    tatami: getSharedStandardMaterial('casa4_tatami', { map: tatamiTex, roughness: 0.88, metalness: 0.01 }),
    cedarWood: getSharedStandardMaterial('casa4_cedarWood', { color: 0xa47449, roughness: 0.56, metalness: 0.03 }),
    walnutDark: getSharedStandardMaterial('casa4_walnutDark', { color: 0x563925, roughness: 0.52, metalness: 0.04 }),
    sagePlaster: getSharedStandardMaterial('casa4_sagePlaster', { color: 0x768976, roughness: 0.88, metalness: 0.01 }),
    creamPlaster: getSharedStandardMaterial('casa4_creamPlaster', { color: 0xece6da, roughness: 0.88, metalness: 0.01 }),
    charcoalMetal: getSharedStandardMaterial('shared_charcoalMetal', { color: 0x26292d, roughness: 0.34, metalness: 0.80 }),
    bronze: getSharedStandardMaterial('casa4_bronze', { color: 0xb98d52, roughness: 0.26, metalness: 0.86 }),
    marbleWhite: getSharedStandardMaterial('casa4_marbleWhite', { color: 0xf4f1ea, roughness: 0.20, metalness: 0.04 }),
    linenSand: getSharedStandardMaterial('casa4_linenSand', { color: 0xd9d0c1, roughness: 0.92, metalness: 0.01 }),
    mossFabric: getSharedStandardMaterial('casa4_mossFabric', { color: 0x4c6650, roughness: 0.90, metalness: 0.01 }),
    terracotta: getSharedStandardMaterial('casa4_terracotta', { color: 0xb56648, roughness: 0.72, metalness: 0.02 }),
    foliage: getSharedStandardMaterial('casa4_foliage', { color: 0x3b7f4a, roughness: 0.70, metalness: 0.02 }),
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
    hinokiFloor: createBuilder(),
    travertine: createBuilder(),
    tatami: createBuilder(),
    cedarWood: createBuilder(),
    walnutDark: createBuilder(),
    sagePlaster: createBuilder(),
    creamPlaster: createBuilder(),
    charcoalMetal: createBuilder(),
    bronze: createBuilder(),
    marbleWhite: createBuilder(),
    linenSand: createBuilder(),
    mossFabric: createBuilder(),
    terracotta: createBuilder(),
    foliage: createBuilder(),
    glowWarm: createBuilder(),
    glass: createBuilder(),
  };
  const collSolid = createBuilder();
  const signsB = createBuilder();

  const F = FLOOR_Y;
  const C = CEIL_Y;

  // Helper to build a lush potted botanical plant
  const addPlant = (px, py, pz, potW = 0.44, potH = 0.44, leafW = 0.58, leafH = 0.68, addColl = true) => {
    addBox(B.terracotta, px, py + potH * 0.5, pz, potW, potH, potW);
    addBox(B.walnutDark, px, py + potH + 0.14, pz, 0.08, 0.28, 0.08);
    addBox(B.foliage, px, py + potH + leafH * 0.5 + 0.06, pz, leafW, leafH, leafW);
    addBox(B.foliage, px + leafW * 0.18, py + potH + leafH * 0.72, pz - leafW * 0.14, leafW * 0.62, leafH * 0.5, leafW * 0.62, 0.4);
    if (addColl) {
      addSpanBox(collSolid, px - potW * 0.55, px + potW * 0.55, py, py + potH + leafH, pz - potW * 0.55, pz + potW * 0.55);
    }
  };

  // =========================================================================
  // 1. ALL 6 EXTERIOR WINDOWS (SHOJI-INSPIRED) & WEST CEDAR PERGOLA PORCH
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
    placeBox(B.cedarWood, midS, y0 + 0.03, span + 0.06, 0.06, 0.30);
    // Shoji-style asymmetrical cedar lattice mullions
    placeBox(B.cedarWood, midS, midY, 0.045, h - 0.08, 0.12);
    placeBox(B.cedarWood, midS, y0 + h * 0.30, span - 0.10, 0.035, 0.10);
    placeBox(B.cedarWood, midS, y0 + h * 0.72, span - 0.10, 0.035, 0.10);
    placeBox(B.glass, midS - span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(B.glass, midS + span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(collSolid, midS, midY, span, h, 0.18);
  };

  // Exact 6 window openings of Casa #4
  addWindow('x', -374.575, -90.16, -88.16, 5.54, 7.54); // West N bedroom window
  addWindow('x', -374.575, -86.785, -84.785, 5.54, 7.54); // West mid bedroom window
  addWindow('x', -366.325, -81.785, -79.785, 5.54, 7.54); // East kitchen window
  addWindow('x', -366.325, -77.16, -75.16, 5.54, 7.54); // East lounge window
  addWindow('z', -73.535, -373.45, -371.45, 5.54, 7.54); // South lounge W window
  addWindow('z', -73.535, -369.45, -367.45, 5.54, 7.54); // South lounge E window

  // West Front Door Frame (X = -374.575, Z[-81.66..-79.41])
  addSpanBox(B.charcoalMetal, -374.70, -374.45, F, 7.04, -81.66, -81.58);
  addSpanBox(B.charcoalMetal, -374.70, -374.45, F, 7.04, -79.49, -79.41);
  addSpanBox(B.charcoalMetal, -374.70, -374.45, 6.96, 7.04, -81.66, -79.41);

  // Exterior West Cedar & Travertine Zen Porch Deck (X[-376.85..-374.70], Z[-83.25..-77.85])
  addSpanBox(B.travertine, -376.85, -374.70, 4.46, F + 0.015, -83.25, -77.85);
  addSpanBox(B.marbleWhite, -377.45, -376.85, 4.46, 4.56, -81.70, -79.35); // entry step
  for (const pz of [-83.10, -78.00]) {
    addSpanBox(B.cedarWood, -376.76, -376.58, 4.50, 7.12, pz - 0.09, pz + 0.09);
    addSpanBox(collSolid, -376.80, -376.54, 4.50, 7.12, pz - 0.11, pz + 0.11);
  }
  addSpanBox(B.charcoalMetal, -376.92, -374.70, 7.12, 7.24, -83.35, -77.75);
  for (let bz = -83.15; bz <= -77.95; bz += 0.56) {
    addSpanBox(B.cedarWood, -376.88, -374.70, 7.24, 7.36, bz - 0.035, bz + 0.035);
  }
  // Shoji Wall Lanterns & Address Plaque "#04"
  for (const lz of [-82.00, -79.05]) {
    addBox(B.charcoalMetal, -374.74, 6.62, lz, 0.06, 0.42, 0.22);
    addBox(B.glowWarm, -374.76, 6.62, lz, 0.05, 0.32, 0.16);
  }
  addAtlasPlane(signsB, -374.74, 6.14, -82.08, 0.44, 0.44, -Math.PI * 0.5, 0, 1);

  // Porch Zen Cedar Bench & Outdoor Botanical Planters
  addSpanBox(B.cedarWood, -376.42, -375.92, F + 0.38, F + 0.44, -82.90, -81.95);
  addSpanBox(B.charcoalMetal, -376.38, -375.96, F, F + 0.38, -82.84, -82.76);
  addSpanBox(B.charcoalMetal, -376.38, -375.96, F, F + 0.38, -82.09, -82.01);
  addSpanBox(collSolid, -376.45, -375.90, F, F + 0.50, -82.92, -81.93);
  addPlant(-376.25, F, -78.55, 0.48, 0.46, 0.62, 0.72, true);
  addPlant(-375.15, F, -83.65, 0.46, 0.44, 0.58, 0.64, true);
  addPlant(-375.15, F, -77.45, 0.46, 0.44, 0.58, 0.64, true);

  // =========================================================================
  // 2. FLOORING, CEDAR CEILING BEAMS & SPA BATHROOM PARTITION
  // =========================================================================
  addSpanBox(B.hinokiFloor, -374.43, -366.47, F - 0.01, F + 0.016, -78.64, -73.68); // South Lounge
  addSpanBox(B.hinokiFloor, -374.43, -371.22, F - 0.01, F + 0.016, -82.88, -78.93); // Entry Hall
  addSpanBox(B.hinokiFloor, -374.43, -369.75, F - 0.01, F + 0.016, -91.64, -82.68); // North Bedroom
  addSpanBox(B.travertine, -370.93, -366.47, F - 0.01, F + 0.018, -82.64, -78.93); // East Kitchen
  addSpanBox(B.travertine, -369.56, -366.47, F - 0.01, F + 0.018, -91.64, -82.93); // NE Spa Bath

  // Architectural Cedar Ceiling Beams + Warm Shoji Light Panels
  for (let cz = -90.2; cz <= -74.6; cz += 2.6) {
    addSpanBox(B.cedarWood, -374.43, -366.47, C - 0.14, C - 0.02, cz - 0.06, cz + 0.06);
  }
  for (const [lx, lz] of [
    [-370.4, -76.2],
    [-368.7, -80.8],
    [-372.8, -80.8],
    [-372.1, -87.3],
    [-368.0, -87.3],
  ]) {
    addBox(B.cedarWood, lx, C - 0.04, lz, 0.96, 0.05, 0.96);
    addBox(B.glowWarm, lx, C - 0.07, lz, 0.80, 0.03, 0.80);
  }

  // Bathroom Partition Wall (X = -369.65, Z[-91.66..-82.91], doorway Z[-85.40..-84.20])
  addSpanBox(B.sagePlaster, -369.73, -369.57, F, C, -91.66, -85.40);
  addSpanBox(B.sagePlaster, -369.73, -369.57, F, C, -84.20, -82.91);
  addSpanBox(B.sagePlaster, -369.73, -369.57, F + 2.25, C, -85.40, -84.20);
  addSpanBox(collSolid, -369.75, -369.55, F, C, -91.66, -85.40);
  addSpanBox(collSolid, -369.75, -369.55, F, C, -84.20, -82.91);

  // Entry Hall Floating Cedar Console & Ceramic Vase (North of Kitchen Wall / South of Bedroom opening)
  addSpanBox(B.cedarWood, -372.60, -371.40, F + 0.72, F + 0.80, -79.45, -78.95);
  addBox(B.terracotta, -372.00, F + 0.94, -79.20, 0.22, 0.28, 0.22);
  addBox(B.foliage, -372.00, F + 1.20, -79.20, 0.28, 0.28, 0.28);

  // =========================================================================
  // 3. SOUTH BOTANICAL JAPANDI LOUNGE (X[-374.45..-366.45], Z[-78.66..-73.66])
  // =========================================================================
  // Sage-Olive Plaster Feature Wall + Cedar Slat Strips on North Lounge Wall
  addSpanBox(B.sagePlaster, -371.40, -366.75, F + 0.02, C - 0.14, -78.65, -78.57);
  for (let sx = -371.25; sx <= -370.55; sx += 0.14) {
    addSpanBox(B.cedarWood, sx - 0.03, sx + 0.03, F + 0.04, C - 0.16, -78.57, -78.52);
  }
  for (let sx = -367.55; sx <= -366.85; sx += 0.14) {
    addSpanBox(B.cedarWood, sx - 0.03, sx + 0.03, F + 0.04, C - 0.16, -78.57, -78.52);
  }

  // Low Cedar Credenza + Framed Zen Mountain Art
  addSpanBox(B.cedarWood, -370.45, -367.65, F + 0.02, F + 0.52, -78.52, -77.96);
  addSpanBox(B.charcoalMetal, -370.00, -368.10, F + 0.68, F + 1.76, -78.52, -78.44);
  addAtlasPlane(signsB, -369.05, F + 1.22, -78.42, 1.80, 0.98, 0, 0, 0);
  addSpanBox(collSolid, -370.50, -367.60, F, F + 0.64, -78.56, -77.92);

  // Woven Tatami Lounge Rug + Modular Sand Linen L-Sofa + Moss Cushions
  addSpanBox(B.tatami, -371.20, -367.55, F + 0.016, F + 0.034, -77.50, -74.45);
  addSpanBox(B.linenSand, -370.75, -367.85, F + 0.10, F + 0.44, -75.30, -74.30);
  addSpanBox(B.linenSand, -370.75, -367.85, F + 0.44, F + 0.84, -74.55, -74.30);
  addSpanBox(B.linenSand, -370.75, -369.85, F + 0.10, F + 0.44, -76.50, -75.30);
  addSpanBox(B.mossFabric, -370.45, -369.98, F + 0.44, F + 0.64, -74.76, -74.50);
  addSpanBox(B.mossFabric, -368.65, -368.18, F + 0.44, F + 0.64, -74.76, -74.50);
  addSpanBox(collSolid, -370.80, -367.80, F, F + 0.88, -76.55, -74.26);

  // Low Walnut & Travertine Tea Table + Ceramic Tea Set
  addSpanBox(B.walnutDark, -369.55, -368.25, F + 0.30, F + 0.36, -76.75, -75.95);
  addSpanBox(B.charcoalMetal, -369.48, -368.32, F + 0.03, F + 0.30, -76.68, -76.02);
  addBox(B.marbleWhite, -368.90, F + 0.42, -76.35, 0.24, 0.12, 0.24); // teapot
  addSpanBox(collSolid, -369.60, -368.20, F, F + 0.45, -76.80, -75.90);

  // Cedar Botanical Bookshelf along West Lounge Wall (Z[-77.65..-75.20])
  addSpanBox(B.charcoalMetal, -374.40, -373.88, F + 0.02, F + 2.15, -77.65, -75.20);
  for (let sy = 0.55; sy <= 1.75; sy += 0.40) {
    addSpanBox(B.cedarWood, -374.36, -373.90, F + sy - 0.04, F + sy, -77.61, -75.24);
    addSpanBox(B.mossFabric, -374.28, -373.92, F + sy, F + sy + 0.24, -77.35, -76.60);
    addSpanBox(B.terracotta, -374.28, -373.92, F + sy, F + sy + 0.22, -76.25, -75.55);
  }
  addSpanBox(collSolid, -374.44, -373.84, F, F + 2.18, -77.70, -75.15);
  addAtlasPlane(signsB, -374.40, F + 1.64, -74.55, 0.92, 0.72, Math.PI * 0.5, 1, 0);

  // Warm Paper Lantern Floor Lamp (SW Corner) & Indoor Monstera (SE Corner)
  addBox(B.charcoalMetal, -373.90, F + 0.85, -74.18, 0.14, 1.68, 0.14);
  addBox(B.glowWarm, -373.90, F + 1.72, -74.18, 0.36, 0.38, 0.36);
  addPlant(-367.00, F, -74.22, 0.48, 0.52, 0.68, 0.82, true);

  // =========================================================================
  // 4. EAST TRAVERTINE & SAGE KITCHEN (X[-370.95..-366.45], Z[-82.66..-78.91])
  // =========================================================================
  // North Kitchen Counter + Sage Cabinetry + Waterfall Marble Countertop + Induction Range
  addSpanBox(B.sagePlaster, -370.20, -366.48, F + 0.02, F + 0.86, -82.64, -81.94);
  addSpanBox(B.marbleWhite, -370.24, -366.46, F + 0.86, F + 0.92, -82.64, -81.90);
  addSpanBox(B.charcoalMetal, -369.05, -368.05, F + 0.92, F + 0.95, -82.52, -82.02); // induction cooktop
  addSpanBox(B.charcoalMetal, -369.15, -367.95, F + 1.85, F + 2.12, -82.62, -82.00); // range hood
  addSpanBox(B.charcoalMetal, -368.75, -368.35, F + 2.12, C - 0.05, -82.62, -82.24);
  addSpanBox(B.cedarWood, -367.85, -366.48, F + 1.78, F + 2.46, -82.64, -82.22); // upper cedar cabinets

  // East Under-Window Sink & Matcha/Espresso Bar
  addSpanBox(B.sagePlaster, -367.18, -366.46, F + 0.02, F + 0.86, -81.94, -79.16);
  addSpanBox(B.marbleWhite, -367.22, -366.46, F + 0.86, F + 0.92, -81.94, -79.12);
  addSpanBox(B.charcoalMetal, -366.98, -366.60, F + 0.88, F + 0.94, -81.10, -80.40); // sink basin
  addSpanBox(B.bronze, -366.66, -366.58, F + 0.92, F + 1.24, -80.78, -80.70); // bronze faucet
  addBox(B.bronze, -366.88, F + 1.08, -79.55, 0.34, 0.34, 0.34); // espresso brewer

  // Matte Charcoal Double Fridge on South Kitchen Wall (leaves doorway Z[-82.16..-79.91] wide open)
  addSpanBox(B.charcoalMetal, -370.18, -369.28, F + 0.02, F + 2.12, -79.72, -78.95);
  addSpanBox(B.bronze, -369.75, -369.71, F + 0.14, F + 2.02, -79.75, -79.72);
  addSpanBox(collSolid, -370.24, -366.46, F, F + 2.15, -82.64, -81.88);
  addSpanBox(collSolid, -367.24, -366.46, F, F + 1.00, -81.94, -79.12);
  addSpanBox(collSolid, -370.22, -369.24, F, F + 2.14, -79.76, -78.93);

  // =========================================================================
  // 5. NORTH MASTER BOTANICAL BEDROOM (X[-374.45..-369.75], Z[-91.66..-82.91])
  // =========================================================================
  // Sage Plaster North Accent Wall + Tatami Bed Carpet
  addSpanBox(B.sagePlaster, -374.42, -369.76, F + 0.02, C - 0.14, -91.64, -91.56);
  addSpanBox(B.tatami, -373.85, -370.40, F + 0.016, F + 0.032, -91.45, -88.20);

  // Low Hinoki Platform King Bed + Vertical Cedar Slat Headboard
  addSpanBox(B.cedarWood, -373.15, -371.05, F + 0.04, F + 0.30, -91.48, -89.20);
  addSpanBox(B.walnutDark, -373.32, -370.88, F + 0.30, F + 1.22, -91.52, -91.38);
  addSpanBox(B.linenSand, -373.08, -371.12, F + 0.30, F + 0.58, -91.36, -89.28);
  addSpanBox(B.mossFabric, -373.10, -371.10, F + 0.52, F + 0.61, -90.15, -89.26); // moss throw blanket
  addSpanBox(B.marbleWhite, -372.92, -372.18, F + 0.58, F + 0.72, -91.26, -90.78);
  addSpanBox(B.marbleWhite, -372.02, -371.28, F + 0.58, F + 0.72, -91.26, -90.78);
  addSpanBox(collSolid, -373.20, -371.00, F, F + 0.85, -91.54, -89.16);

  // Floating Nightstands + Shoji Lantern Lamps
  for (const nx of [-373.72, -370.48]) {
    addBox(B.cedarWood, nx, F + 0.28, -91.16, 0.54, 0.50, 0.46);
    addBox(B.bronze, nx, F + 0.62, -91.16, 0.14, 0.18, 0.14);
    addBox(B.glowWarm, nx, F + 0.80, -91.16, 0.26, 0.22, 0.26);
    addSpanBox(collSolid, nx - 0.30, nx + 0.30, F, F + 0.90, -91.42, -90.90);
  }

  // Botanical Study Desk between West Windows (Z[-88.14..-86.80])
  addSpanBox(B.cedarWood, -374.40, -373.68, F + 0.72, F + 0.78, -88.14, -86.80);
  addSpanBox(B.charcoalMetal, -374.36, -373.74, F + 0.02, F + 0.72, -88.08, -88.00);
  addSpanBox(B.charcoalMetal, -374.36, -373.74, F + 0.02, F + 0.72, -86.94, -86.86);
  addBox(B.charcoalMetal, -374.20, F + 1.06, -87.47, 0.06, 0.46, 0.78);
  addAtlasPlane(signsB, -374.15, F + 1.06, -87.47, 0.72, 0.40, Math.PI * 0.5, 1, 1);
  addBox(B.mossFabric, -373.32, F + 0.46, -87.47, 0.48, 0.08, 0.48);
  addBox(B.mossFabric, -373.09, F + 0.74, -87.47, 0.08, 0.50, 0.46);
  addSpanBox(collSolid, -374.44, -373.02, F, F + 1.15, -88.18, -86.76);

  // Slatted Cedar Wardrobe (West wall Z[-84.60..-82.85], clear of window & opening)
  addSpanBox(B.cedarWood, -374.40, -373.70, F + 0.02, F + 2.25, -84.60, -82.85);
  addSpanBox(B.bronze, -373.70, -373.67, F + 0.90, F + 1.45, -83.75, -83.69);
  addSpanBox(collSolid, -374.44, -373.67, F, F + 2.25, -84.64, -82.82);

  // =========================================================================
  // 6. NE CEDAR & STONE SPA BATHROOM (X[-369.56..-366.45], Z[-91.66..-82.91])
  // =========================================================================
  // Japanese Ofuro Cedar Tub & Glass Rain Shower (NE Corner X[-368.18..-366.46], Z[-91.64..-89.55])
  addSpanBox(B.marbleWhite, -368.22, -366.46, F + 0.018, F + 0.08, -91.64, -89.55);
  addSpanBox(B.cedarWood, -368.02, -366.52, F + 0.08, F + 0.56, -91.52, -90.22); // soaking tub shell
  addSpanBox(B.glass, -368.20, -368.16, F + 0.08, F + 2.20, -91.64, -90.10);
  addSpanBox(B.charcoalMetal, -368.23, -368.13, F + 0.08, F + 2.22, -90.14, -90.08);
  addSpanBox(B.bronze, -367.40, -367.30, F + 2.02, F + 2.18, -91.64, -91.15);
  addSpanBox(collSolid, -368.24, -366.46, F, F + 2.20, -91.64, -89.52);

  // Cedar & Travertine Vanity + Backlit Mirror (East wall Z[-88.55..-86.68])
  addSpanBox(B.cedarWood, -367.14, -366.46, F + 0.44, F + 0.86, -88.55, -86.68);
  addSpanBox(B.marbleWhite, -367.18, -366.46, F + 0.86, F + 0.92, -88.58, -86.65);
  addSpanBox(B.glowWarm, -366.54, -366.46, F + 1.15, F + 2.08, -88.35, -86.88);
  addSpanBox(B.glass, -366.57, -366.53, F + 1.21, F + 2.02, -88.29, -86.94);
  addSpanBox(collSolid, -367.22, -366.46, F, F + 1.10, -88.62, -86.62);

  // Modern Toilet (East wall Z[-85.85..-84.95]) & SE Corner Bamboo Planter
  addSpanBox(B.marbleWhite, -367.22, -366.49, F + 0.02, F + 0.44, -85.80, -85.10);
  addSpanBox(B.marbleWhite, -366.80, -366.47, F + 0.44, F + 0.88, -85.88, -85.02);
  addSpanBox(collSolid, -367.24, -366.46, F, F + 0.95, -85.90, -84.98);
  addPlant(-366.92, F, -83.42, 0.42, 0.44, 0.52, 0.72, true);

  if (collSolid.vCount > 0 && collider) {
    collider.addBatchGeometry(new Float32Array(collSolid.pos), new Uint32Array(collSolid.idx));
  }
  for (const fb of [B.hinokiFloor, B.travertine]) {
    if (fb.vCount > 0 && surfaceIndex) {
      surfaceIndex.addBatchGeometry(new Float32Array(fb.pos), new Uint32Array(fb.idx));
    }
  }

  let glassMesh = null;
  for (const [key, builder] of Object.entries(B)) {
    const geo = finalizeBuilder(builder);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, materials[key]);
    mesh.name = `Casa4_${key}`;
    mesh.castShadow = key !== 'hinokiFloor' && key !== 'travertine' && key !== 'tatami' && key !== 'glass';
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
    signsMesh.name = 'Casa4_Atlas';
    group.add(signsMesh);
  }

  if (cullableBuildings) {
    cullableBuildings.push({ mesh: group, cx: -370.45, cz: -82.57, radius: 18 });
  }

  // =========================================================================
  // 7. INTERACTIVE DOORS ([E] Abrir / Cerrar, start open)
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
        isGlass ? materials.charcoalMetal : materials.cedarWood
      );
      frame.position.set(sign * leafW * 0.5, doorH * 0.5, 0);
      const pane = isGlass
        ? new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.16, doorH - 0.24, 0.024), materials.glass)
        : new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.14, doorH - 0.14, 0.042), materials.hinokiFloor);
      pane.position.set(sign * leafW * 0.5, doorH * 0.5 + 0.02, 0);
      if (isGlass) pane.renderOrder = 4;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.09), materials.bronze);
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

  addDoor('front', 'Puerta Principal (Casa #4)', 'x', -374.575, -81.66, -79.41, true, true);
  addDoor('living', 'Puerta Sala (Casa #4)', 'z', -78.785, -373.95, -371.70, true, true);
  addDoor('kitchen', 'Puerta Cocina (Casa #4)', 'x', -371.075, -82.16, -79.91, true, true);
  addDoor('bath', 'Puerta Baño Spa (Casa #4)', 'x', -369.65, -85.40, -84.20, false, false);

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

    const dxC = playerPos.x + 370.45;
    const dzC = playerPos.z + 82.57;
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
      ax: -370.4,
      ay: C - 0.55,
      az: -76.2,
      colorA: 0xffe5b8,
      intensityA: boost * fade,
      distA: 14,
      decayA: 1.45,
      hasB: true,
      bx: -371.2,
      by: C - 0.55,
      bz: -87.3,
      colorB: 0xffe9c4,
      intensityB: boost * 0.9 * fade,
      distB: 14,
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
    cx: -370.45,
    cz: -82.57,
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
