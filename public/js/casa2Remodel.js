import * as THREE from 'three';
import {
  freezeStaticSubtree,
  getSharedGlassMaterials,
  getSharedStandardMaterial,
} from './renderOpt.js';

// Remodeled Casa #2 — "Villa Nórdica" (House_1 in chunk [0,1] · Trailers / East of Casa #1):
// Exterior shell: X in [-395.78, -387.28], Z in [-92.02, -73.52], Floor Y = 4.54, Ceiling Y = 8.04.
// Interior clear: X in [-395.53, -387.53], Z in [-91.77, -73.77].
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

function createBirchFloorTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c5a882';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#cfb490', '#bfa079', '#c9ac87', '#b7976e'];
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const off = (r % 2) * 64;
    for (let col = -1; col < 3; col++) {
      ctx.fillStyle = tones[(r * 3 + col + 4) % tones.length];
      ctx.fillRect(col * 128 + off, y, 128, 32);
      ctx.strokeStyle = 'rgba(78, 56, 34, 0.32)';
      ctx.lineWidth = 2;
      ctx.strokeRect(col * 128 + off, y, 128, 32);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSlateTileTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#333b45';
  ctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = ((x + y) / step) % 2 === 0 ? '#3f4854' : '#353e49';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }
  ctx.strokeStyle = '#222830';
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

function createCasa2Atlas(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141a24';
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

  // (0,0) 70" Cinema OLED Display
  cell(0, 0, () => {
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#0f2b2a');
    g.addColorStop(0.5, '#1e5b53');
    g.addColorStop(1, '#d89558');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(255, 224, 150, 0.9)';
    ctx.beginPath();
    ctx.arc(185, 86, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#132623';
    ctx.beginPath();
    ctx.moveTo(0, 210);
    ctx.lineTo(68, 140);
    ctx.lineTo(132, 182);
    ctx.lineTo(205, 134);
    ctx.lineTo(256, 178);
    ctx.lineTo(256, 256);
    ctx.lineTo(0, 256);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f6f2e9';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('NORDIC CINEMA 4K', 16, 30);
  });

  // (1,0) Botanical Framed Art
  cell(1, 0, () => {
    ctx.fillStyle = '#f2ece1';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#5a3c24';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);
    ctx.fillStyle = '#3b6652';
    ctx.beginPath();
    ctx.arc(128, 118, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d6975c';
    ctx.fillRect(62, 158, 132, 46);
    ctx.fillStyle = '#f2ece1';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VILLA NÓRDICA', 128, 189);
  });

  // (0,1) Exterior Plaque "VILLA #02"
  cell(0, 1, () => {
    ctx.fillStyle = '#202b27';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#d8b16a';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 24, 228, 208);
    ctx.fillStyle = '#d8b16a';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VILLA NÓRDICA', 128, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText('#02', 128, 178);
  });

  // (1,1) Studio DAW / Audio Waveform Screen
  cell(1, 1, () => {
    ctx.fillStyle = '#111622';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#1f2b42';
    ctx.fillRect(12, 16, 232, 42);
    ctx.fillStyle = '#6fe3ff';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText('BOIS STUDIO DAW', 22, 44);
    const cols = ['#56d8ff', '#7bf1a8', '#ffd166', '#ff7b9c'];
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = cols[i % cols.length];
      const h = 36 + ((i * 37) % 120);
      ctx.fillRect(16 + i * 14, 220 - h, 10, h);
    }
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCasa2Remodel(renderer, collider, surfaceIndex, cullableBuildings, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group();
  group.name = 'Casa #2 Remodelada (Villa Nórdica)';

  const birchTex = createBirchFloorTexture(maxAniso);
  const slateTex = createSlateTileTexture(maxAniso);
  const atlasTex = createCasa2Atlas(maxAniso);
  const { glass: sharedGlass, ecoGlass: sharedEcoGlass } = getSharedGlassMaterials();

  const materials = {
    birchFloor: getSharedStandardMaterial('casa2_birchFloor', { map: birchTex, roughness: 0.50, metalness: 0.04 }),
    slateTile: getSharedStandardMaterial('casa2_slateTile', { map: slateTex, roughness: 0.40, metalness: 0.08 }),
    walnut: getSharedStandardMaterial('casa2_walnut', { color: 0x624026, roughness: 0.52, metalness: 0.04 }),
    cedar: getSharedStandardMaterial('casa2_cedar', { color: 0xb78252, roughness: 0.62, metalness: 0.03 }),
    sageWall: getSharedStandardMaterial('casa2_sageWall', { color: 0x3b5449, roughness: 0.80, metalness: 0.04 }),
    plasterWall: getSharedStandardMaterial('casa2_plasterWall', { color: 0xeeece6, roughness: 0.86, metalness: 0.02 }),
    charcoalMetal: getSharedStandardMaterial('casa2_charcoalMetal', { color: 0x1b2028, roughness: 0.34, metalness: 0.80 }),
    brass: getSharedStandardMaterial('casa2_brass', { color: 0xd5af63, roughness: 0.24, metalness: 0.88 }),
    steel: getSharedStandardMaterial('casa2_steel', { color: 0xcdd6df, roughness: 0.22, metalness: 0.88 }),
    marbleWhite: getSharedStandardMaterial('casa2_marbleWhite', { color: 0xf4f4f1, roughness: 0.22, metalness: 0.05 }),
    fabricCream: getSharedStandardMaterial('casa2_fabricCream', { color: 0xe7dfd1, roughness: 0.90, metalness: 0.02 }),
    fabricTerra: getSharedStandardMaterial('casa2_fabricTerra', { color: 0xc26c48, roughness: 0.86, metalness: 0.02 }),
    foliage: getSharedStandardMaterial('casa2_foliage', { color: 0x38824d, roughness: 0.72, metalness: 0.03 }),
    glowWarm: getSharedStandardMaterial('shared_glowWarm', {
      color: 0xfff3d8,
      emissive: 0xffcc80,
      emissiveIntensity: 1.45,
      roughness: 0.24,
    }),
    glowStudio: getSharedStandardMaterial('casa2_glowStudio', {
      color: 0xd8f5ff,
      emissive: 0x52c8ff,
      emissiveIntensity: 1.55,
      roughness: 0.22,
    }),
    glass: sharedGlass,
    ecoGlass: sharedEcoGlass,
  };

  const B = {
    birchFloor: createBuilder(),
    slateTile: createBuilder(),
    walnut: createBuilder(),
    cedar: createBuilder(),
    sageWall: createBuilder(),
    plasterWall: createBuilder(),
    charcoalMetal: createBuilder(),
    brass: createBuilder(),
    steel: createBuilder(),
    marbleWhite: createBuilder(),
    fabricCream: createBuilder(),
    fabricTerra: createBuilder(),
    foliage: createBuilder(),
    glowWarm: createBuilder(),
    glowStudio: createBuilder(),
    glass: createBuilder(),
  };
  const collSolid = createBuilder();
  const signsB = createBuilder();

  const F = FLOOR_Y;
  const C = CEIL_Y;

  // =========================================================================
  // 1. ALL 5 EXTERIOR WINDOWS & EAST FRONT PORCH DECK
  // =========================================================================
  const addWindow = (axis, fixedPos, s0, s1, y0, y1, privacySlats = false) => {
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
    placeBox(B.cedar, midS, y0 + 0.03, span + 0.06, 0.06, 0.30);
    placeBox(B.charcoalMetal, midS, midY, 0.05, h - 0.08, 0.14); // center mullion
    placeBox(B.glass, midS - span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(B.glass, midS + span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    if (privacySlats) {
      for (let sy = y0 + 0.18; sy <= y1 - 0.18; sy += 0.22) {
        placeBox(B.cedar, midS, sy, span - 0.16, 0.06, 0.035);
      }
    }
    placeBox(collSolid, midS, midY, span, h, 0.18);
  };

  // All 5 exterior window openings of Casa #2
  addWindow('x', -387.405, -80.65, -78.65, 5.54, 7.54, false); // East Studio window
  addWindow('x', -387.405, -77.27, -75.27, 5.54, 7.54, true);  // East Spa Bath frosted slatted window
  addWindow('z', -91.895, -394.53, -392.53, 5.54, 7.54, false); // North Living W window
  addWindow('z', -91.895, -390.53, -388.53, 5.54, 7.54, false); // North Dining E window
  addWindow('x', -395.655, -83.52, -81.52, 5.54, 7.54, false); // West Kitchen sink window

  // East Front Door Frame (X = -387.405, Z[-86.02..-83.77])
  addSpanBox(B.charcoalMetal, -387.53, -387.28, F, 7.04, -86.02, -85.94);
  addSpanBox(B.charcoalMetal, -387.53, -387.28, F, 7.04, -83.85, -83.77);
  addSpanBox(B.charcoalMetal, -387.53, -387.28, 6.96, 7.04, -86.02, -83.77);

  // Exterior East Front Porch Deck, Cedar Pergola Canopy, Planters & Steps (X[-387.28..-385.15])
  addSpanBox(B.cedar, -387.28, -385.15, 4.40, F + 0.015, -87.45, -82.35);
  addSpanBox(B.marbleWhite, -385.15, -384.55, 4.40, 4.50, -86.02, -83.75); // concrete entry step
  for (const pz of [-87.30, -82.50]) {
    addSpanBox(B.charcoalMetal, -385.36, -385.22, 4.44, 7.12, pz - 0.07, pz + 0.07);
    addSpanBox(collSolid, -385.40, -385.18, 4.44, 7.12, pz - 0.10, pz + 0.10);
  }
  addSpanBox(B.walnut, -387.28, -385.05, 7.12, 7.26, -87.55, -82.25);
  for (let bz = -87.35; bz <= -82.45; bz += 0.68) {
    addSpanBox(B.walnut, -387.28, -385.07, 7.26, 7.36, bz - 0.04, bz + 0.04);
  }
  addBox(B.glowWarm, -387.24, 6.65, -86.40, 0.08, 0.34, 0.18); // porch lantern N
  addBox(B.glowWarm, -387.24, 6.65, -83.40, 0.08, 0.34, 0.18); // porch lantern S
  addAtlasPlane(signsB, -387.24, 6.18, -83.25, 0.44, 0.44, Math.PI * 0.5, 0, 1); // VILLA #02 plaque

  // Porch Bench + Olive Planters
  addSpanBox(B.walnut, -385.85, -385.35, F + 0.38, F + 0.44, -83.40, -82.50);
  addSpanBox(B.charcoalMetal, -385.82, -385.38, F, F + 0.38, -83.36, -83.28);
  addSpanBox(B.charcoalMetal, -385.82, -385.38, F, F + 0.38, -82.58, -82.50);
  addSpanBox(collSolid, -385.88, -385.32, F, F + 0.50, -83.44, -82.46);
  for (const [px, pz] of [[-385.65, -87.05], [-386.80, -87.85], [-386.80, -81.95]]) {
    addBox(B.charcoalMetal, px, F + 0.24, pz, 0.46, 0.48, 0.46);
    addBox(B.foliage, px, F + 0.72, pz, 0.56, 0.62, 0.56);
    addSpanBox(collSolid, px - 0.26, px + 0.26, F, F + 1.0, pz - 0.26, pz + 0.26);
  }

  // =========================================================================
  // 2. FLOORING, CEILING BEAMS & EN-SUITE BATHROOM PARTITION
  // =========================================================================
  // Light Birch Floor across Lounge, Foyer, Studio, Hall & Master Bedroom
  addSpanBox(B.birchFloor, -395.51, -387.55, F - 0.01, F + 0.016, -91.75, -86.79); // North Lounge & Dining
  addSpanBox(B.birchFloor, -391.90, -387.55, F - 0.01, F + 0.016, -86.50, -81.54); // East Entry Foyer
  addSpanBox(B.birchFloor, -391.51, -387.55, F - 0.01, F + 0.016, -81.25, -78.04); // SE Home Studio
  addSpanBox(B.birchFloor, -395.51, -391.80, F - 0.01, F + 0.016, -81.50, -78.04); // SW Laundry Hall
  addSpanBox(B.birchFloor, -395.51, -390.68, F - 0.01, F + 0.016, -77.75, -73.79); // South Master Bedroom

  // Charcoal Slate Tile in West Chef's Kitchen & SE En-Suite Bathroom
  addSpanBox(B.slateTile, -395.51, -391.90, F - 0.01, F + 0.018, -86.50, -81.50); // Kitchen
  addSpanBox(B.slateTile, -390.52, -387.55, F - 0.01, F + 0.018, -77.75, -73.79); // Spa Bathroom

  // Decorative Walnut Ceiling Beams + Recessed LED Ceiling Panels
  for (let cz = -90.4; cz <= -74.8; cz += 2.6) {
    addSpanBox(B.walnut, -395.51, -387.55, C - 0.16, C - 0.02, cz - 0.08, cz + 0.08);
  }
  for (const [lx, lz] of [
    [-393.3, -89.2],
    [-389.2, -89.8],
    [-393.4, -84.0],
    [-389.5, -84.0],
    [-389.4, -79.6],
    [-393.0, -75.8],
    [-389.0, -75.8],
  ]) {
    addBox(B.charcoalMetal, lx, C - 0.05, lz, 0.88, 0.05, 0.88);
    addBox(B.glowWarm, lx, C - 0.08, lz, 0.76, 0.03, 0.76);
  }

  // Bathroom Partition Wall (X = -390.60, Z[-77.77..-73.77], doorway at Z[-75.30..-74.10])
  addSpanBox(B.plasterWall, -390.68, -390.52, F, C, -77.77, -75.30);
  addSpanBox(B.plasterWall, -390.68, -390.52, F, C, -74.10, -73.77);
  addSpanBox(B.plasterWall, -390.68, -390.52, F + 2.25, C, -75.30, -74.10);
  addSpanBox(collSolid, -390.70, -390.50, F, C, -77.77, -75.30);
  addSpanBox(collSolid, -390.70, -390.50, F, C, -74.10, -73.77);

  // =========================================================================
  // 3. NORTH GRAND LIVING & DINING LOUNGE (X[-395.53..-387.53], Z[-91.77..-86.77])
  // =========================================================================
  // Sage Feature Wall along West Wall (X = -395.50, Z[-91.25..-87.25])
  addSpanBox(B.sageWall, -395.52, -395.44, F + 0.02, C - 0.16, -91.25, -87.25);
  for (let sz = -91.10; sz <= -87.40; sz += 0.24) {
    addSpanBox(B.walnut, -395.44, -395.40, F + 0.02, C - 0.16, sz - 0.03, sz + 0.03);
  }
  // Walnut Media Console + 70" OLED TV + Soundbar facing East
  addSpanBox(B.walnut, -395.48, -394.92, F + 0.02, F + 0.54, -90.60, -87.90);
  addSpanBox(B.charcoalMetal, -395.46, -395.38, F + 0.72, F + 1.88, -90.28, -88.22);
  addAtlasPlane(signsB, -395.36, F + 1.30, -89.25, 1.98, 1.06, Math.PI * 0.5, 0, 0);
  addSpanBox(B.charcoalMetal, -395.34, -395.18, F + 0.56, F + 0.64, -89.80, -88.70);
  addSpanBox(collSolid, -395.50, -394.88, F, F + 0.64, -90.65, -87.85);

  // Cream L-Sectional Sofa + Rug + Marble Coffee Table
  addSpanBox(B.fabricTerra, -394.65, -392.05, F + 0.016, F + 0.032, -90.90, -87.55); // rug
  addSpanBox(B.fabricCream, -393.15, -392.25, F + 0.10, F + 0.44, -90.65, -87.85); // main seat
  addSpanBox(B.fabricCream, -392.50, -392.25, F + 0.44, F + 0.86, -90.65, -87.85); // backrest
  addSpanBox(B.fabricCream, -394.05, -393.15, F + 0.10, F + 0.44, -88.75, -87.85); // chaise
  addSpanBox(B.fabricTerra, -392.75, -392.50, F + 0.44, F + 0.62, -90.35, -89.90); // throw pillows
  addSpanBox(B.fabricTerra, -392.75, -392.50, F + 0.44, F + 0.62, -88.60, -88.15);
  addSpanBox(collSolid, -394.10, -392.20, F, F + 0.90, -90.70, -87.80);

  // Marble Coffee Table
  addSpanBox(B.marbleWhite, -394.30, -393.55, F + 0.34, F + 0.40, -90.25, -89.05);
  addSpanBox(B.brass, -394.25, -393.60, F + 0.03, F + 0.34, -90.20, -89.10);
  addSpanBox(collSolid, -394.35, -393.50, F, F + 0.45, -90.30, -89.00);

  // NW Corner Floor Lamp + SW Corner Monstera
  addBox(B.charcoalMetal, -395.02, F + 0.90, -91.30, 0.14, 1.76, 0.14);
  addBox(B.glowWarm, -395.02, F + 1.78, -91.30, 0.38, 0.32, 0.38);
  addBox(B.charcoalMetal, -395.02, F + 0.26, -87.22, 0.44, 0.50, 0.44);
  addBox(B.foliage, -395.02, F + 0.84, -87.22, 0.56, 0.74, 0.56);
  addSpanBox(collSolid, -395.28, -394.76, F, F + 1.20, -87.48, -86.96);

  // East Dining Lounge (centered at X = -389.20, Z = -90.10, clear of doorway Z[-86.64])
  addSpanBox(B.walnut, -390.18, -388.22, F + 0.74, F + 0.80, -90.62, -89.58); // tabletop
  for (const lx of [-390.06, -388.34]) {
    for (const lz of [-90.52, -89.68]) {
      addSpanBox(B.charcoalMetal, lx - 0.04, lx + 0.04, F + 0.02, F + 0.74, lz - 0.04, lz + 0.04);
    }
  }
  for (const cx of [-389.72, -388.68]) {
    // North chairs
    addSpanBox(B.fabricCream, cx - 0.22, cx + 0.22, F + 0.42, F + 0.48, -90.96, -90.56);
    addSpanBox(B.walnut, cx - 0.22, cx + 0.22, F + 0.48, F + 0.86, -90.96, -90.90);
    // South chairs
    addSpanBox(B.fabricCream, cx - 0.22, cx + 0.22, F + 0.42, F + 0.48, -89.64, -89.24);
    addSpanBox(B.walnut, cx - 0.22, cx + 0.22, F + 0.48, F + 0.86, -89.30, -89.24);
  }
  // Linear brass chandelier above dining table
  addSpanBox(B.brass, -389.95, -388.45, C - 0.72, C - 0.64, -90.16, -90.04);
  addSpanBox(B.glowWarm, -389.90, -388.50, C - 0.75, C - 0.72, -90.15, -90.05);
  addSpanBox(B.brass, -389.65, -389.61, C - 0.64, C - 0.04, -90.12, -90.08);
  addSpanBox(B.brass, -388.79, -388.75, C - 0.64, C - 0.04, -90.12, -90.08);
  addSpanBox(collSolid, -390.24, -388.16, F, F + 0.90, -91.00, -89.20);
  addAtlasPlane(signsB, -387.56, F + 1.68, -89.40, 0.95, 0.75, -Math.PI * 0.5, 1, 0);

  // =========================================================================
  // 4. EAST FOYER, WEST CHEF'S KITCHEN & SW LAUNDRY HALL (Z[-86.52..-78.02])
  // =========================================================================
  // East Entry Foyer Runner Rug + Bench Console against Z=-81.40 South Foyer Wall
  addSpanBox(B.fabricTerra, -390.70, -387.60, F + 0.016, F + 0.032, -85.65, -84.10);
  addSpanBox(B.walnut, -390.10, -388.20, F + 0.02, F + 0.52, -81.95, -81.42);
  addSpanBox(B.glowWarm, -389.85, -389.55, F + 0.52, F + 0.82, -81.82, -81.55); // foyer table lamp
  addSpanBox(B.charcoalMetal, -389.45, -388.55, F + 1.05, F + 2.00, -81.44, -81.39); // foyer mirror
  addSpanBox(B.glass, -389.40, -388.60, F + 1.10, F + 1.95, -81.46, -81.43);
  addBox(B.charcoalMetal, -387.85, F + 0.24, -81.80, 0.42, 0.46, 0.42);
  addBox(B.foliage, -387.85, F + 0.74, -81.80, 0.50, 0.64, 0.50);
  addSpanBox(collSolid, -390.14, -387.60, F, F + 1.10, -82.02, -81.40);

  // West Open Chef's Kitchen (X[-395.53..-392.4], Z[-86.52..-81.50])
  // North Kitchen Wall (Cooktop + Hood + Double Fridge)
  addSpanBox(B.sageWall, -394.55, -391.45, F + 0.02, F + 0.86, -86.50, -85.82);
  addSpanBox(B.marbleWhite, -394.58, -391.42, F + 0.86, F + 0.92, -86.50, -85.78);
  addSpanBox(B.charcoalMetal, -393.55, -392.55, F + 0.92, F + 0.95, -86.38, -85.90); // induction hob
  addSpanBox(B.steel, -393.65, -392.45, F + 1.85, F + 2.15, -86.48, -85.86); // range hood
  addSpanBox(B.steel, -393.25, -392.85, F + 2.15, C - 0.05, -86.48, -86.12);
  addSpanBox(B.walnut, -392.35, -391.45, F + 1.78, F + 2.48, -86.50, -86.08); // upper cabinets
  // Stainless Double-Door Fridge in NW Kitchen Corner
  addSpanBox(B.steel, -395.48, -394.62, F + 0.02, F + 2.14, -86.50, -85.76);
  addSpanBox(B.charcoalMetal, -395.07, -395.03, F + 0.14, F + 2.02, -85.76, -85.73);
  // West Under-Window Sink Counter (below Y = 5.54!)
  addSpanBox(B.sageWall, -395.51, -394.80, F + 0.02, F + 0.86, -85.76, -81.65);
  addSpanBox(B.marbleWhite, -395.51, -394.76, F + 0.86, F + 0.92, -85.76, -81.62);
  addSpanBox(B.steel, -395.36, -394.96, F + 0.88, F + 0.94, -82.88, -82.16); // sink basin
  addSpanBox(B.brass, -395.42, -395.32, F + 0.92, F + 1.24, -82.56, -82.48); // brass tap
  addSpanBox(collSolid, -395.51, -391.42, F, F + 2.15, -86.52, -85.74);
  addSpanBox(collSolid, -395.51, -394.74, F, F + 1.00, -85.76, -81.60);

  // Center Kitchen Island + 2 Breakfast Barstools (X[-393.35..-392.50], Z[-84.55..-82.40])
  addSpanBox(B.walnut, -393.32, -392.54, F + 0.02, F + 0.86, -84.50, -82.45);
  addSpanBox(B.marbleWhite, -393.38, -392.42, F + 0.86, F + 0.93, -84.58, -82.37);
  for (const bz of [-84.02, -82.92]) {
    addBox(B.charcoalMetal, -392.18, F + 0.34, bz, 0.10, 0.64, 0.10);
    addBox(B.fabricCream, -392.18, F + 0.68, bz, 0.36, 0.08, 0.36);
  }
  addSpanBox(collSolid, -393.40, -391.96, F, F + 0.95, -84.60, -82.35);

  // SW Laundry & Pantry Alcove (West wall Z[-81.15..-78.35], clear 2.95m hallway east of it)
  addSpanBox(B.steel, -395.50, -394.78, F + 0.02, F + 1.85, -81.10, -80.32); // stacked washer/dryer
  addSpanBox(B.charcoalMetal, -394.80, -394.75, F + 0.32, F + 0.72, -80.92, -80.50);
  addSpanBox(B.charcoalMetal, -394.80, -394.75, F + 1.18, F + 1.58, -80.92, -80.50);
  addSpanBox(B.walnut, -395.50, -394.82, F + 0.02, F + 2.15, -80.20, -78.40); // pantry cabinet
  addSpanBox(collSolid, -395.52, -394.74, F, F + 2.15, -81.14, -78.36);

  // =========================================================================
  // 5. SE HOME STUDIO / GAMER & MUSIC ROOM (X[-391.53..-387.53], Z[-81.27..-78.02])
  // =========================================================================
  // South Wall Dual-Monitor Studio Desk (X[-390.45..-387.75], Z[-78.78..-78.04])
  addSpanBox(B.walnut, -390.45, -387.75, F + 0.72, F + 0.78, -78.78, -78.04);
  addSpanBox(B.charcoalMetal, -390.40, -390.30, F + 0.02, F + 0.72, -78.72, -78.10);
  addSpanBox(B.charcoalMetal, -387.90, -387.80, F + 0.02, F + 0.72, -78.72, -78.10);
  // Main Monitor + DAW Screen + Studio Speakers
  addSpanBox(B.charcoalMetal, -389.62, -388.58, F + 0.84, F + 1.44, -78.20, -78.12);
  addAtlasPlane(signsB, -389.10, F + 1.14, -78.22, 0.96, 0.54, Math.PI, 1, 1);
  addBox(B.glowStudio, -389.10, F + 1.62, -78.07, 2.20, 0.06, 0.04); // RGB wall bar
  addBox(B.charcoalMetal, -390.05, F + 0.98, -78.22, 0.24, 0.36, 0.22); // studio speaker L
  addBox(B.charcoalMetal, -388.15, F + 0.98, -78.22, 0.24, 0.36, 0.22); // studio speaker R
  // Ergonomic Chair
  addBox(B.charcoalMetal, -389.10, F + 0.46, -79.22, 0.54, 0.08, 0.52);
  addBox(B.fabricTerra, -389.10, F + 0.82, -79.46, 0.50, 0.68, 0.08);
  addSpanBox(collSolid, -390.50, -387.70, F, F + 1.45, -79.55, -78.04);

  // North Wall Digital Synth Keyboard + Studio Amp (X[-390.40..-387.85], Z[-81.24..-80.70])
  addSpanBox(B.charcoalMetal, -390.15, -388.75, F + 0.74, F + 0.84, -81.18, -80.78);
  addSpanBox(B.marbleWhite, -390.08, -388.82, F + 0.84, F + 0.87, -81.04, -80.80); // white keys
  addSpanBox(B.charcoalMetal, -389.95, -389.87, F + 0.02, F + 0.74, -81.08, -80.92);
  addSpanBox(B.charcoalMetal, -389.03, -388.95, F + 0.02, F + 0.74, -81.08, -80.92);
  addBox(B.charcoalMetal, -388.22, F + 0.28, -80.98, 0.50, 0.54, 0.36); // guitar amp
  addSpanBox(collSolid, -390.22, -387.92, F, F + 0.95, -81.25, -80.74);

  // =========================================================================
  // 6. SOUTH MASTER BEDROOM (X[-395.53..-390.70], Z[-77.77..-73.77])
  // =========================================================================
  // Sage Upholstered Accent Wall on South Wall (Z = -73.80)
  addSpanBox(B.sageWall, -394.60, -390.74, F + 0.02, C - 0.16, -73.84, -73.77);
  // King Bed Centered Facing North
  addSpanBox(B.walnut, -393.80, -391.70, F + 0.04, F + 0.34, -76.00, -73.86);
  addSpanBox(B.walnut, -393.96, -391.54, F + 0.34, F + 1.24, -73.94, -73.80); // headboard
  addSpanBox(B.fabricCream, -393.74, -391.76, F + 0.34, F + 0.62, -75.94, -73.94); // mattress
  addSpanBox(B.fabricTerra, -393.76, -391.74, F + 0.56, F + 0.65, -75.96, -75.05); // throw blanket
  addSpanBox(B.marbleWhite, -393.56, -392.82, F + 0.62, F + 0.76, -74.45, -73.98); // pillow L
  addSpanBox(B.marbleWhite, -392.68, -391.94, F + 0.62, F + 0.76, -74.45, -73.98); // pillow R
  addSpanBox(collSolid, -393.85, -391.65, F, F + 0.85, -76.04, -73.80);

  // Nightstands + Warm Lamps
  for (const nx of [-394.34, -391.16]) {
    addBox(B.walnut, nx, F + 0.28, -74.16, 0.56, 0.52, 0.48);
    addBox(B.brass, nx, F + 0.64, -74.16, 0.14, 0.20, 0.14);
    addBox(B.glowWarm, nx, F + 0.82, -74.16, 0.26, 0.22, 0.26);
    addSpanBox(collSolid, nx - 0.30, nx + 0.30, F, F + 0.90, -74.42, -73.82);
  }

  // Tall Walnut Wardrobe on West Wall (X[-395.50..-394.82], Z[-77.20..-74.65])
  addSpanBox(B.walnut, -395.50, -394.82, F + 0.02, F + 2.26, -77.20, -74.65);
  addSpanBox(B.brass, -394.82, -394.79, F + 0.90, F + 1.45, -75.96, -75.88);
  addSpanBox(collSolid, -395.52, -394.78, F, F + 2.26, -77.24, -74.62);

  // Bedroom Dresser + Framed Art on East Partition (X = -390.70, Z[-77.45..-75.60])
  addSpanBox(B.walnut, -391.15, -390.68, F + 0.02, F + 0.84, -77.40, -75.65);
  addSpanBox(collSolid, -391.18, -390.68, F, F + 0.88, -77.44, -75.60);
  addAtlasPlane(signsB, -390.71, F + 1.65, -76.52, 0.96, 0.72, -Math.PI * 0.5, 1, 0);

  // =========================================================================
  // 7. EN-SUITE SPA BATHROOM (X[-390.52..-387.53], Z[-77.77..-73.77])
  // =========================================================================
  // Walk-In Glass Rain Shower (SE Corner X[-389.15..-387.55], Z[-75.20..-73.79])
  addSpanBox(B.marbleWhite, -389.15, -387.55, F + 0.018, F + 0.08, -75.20, -73.79);
  addSpanBox(B.glass, -389.15, -389.11, F + 0.08, F + 2.20, -74.65, -73.79);
  addSpanBox(B.charcoalMetal, -389.18, -389.08, F + 0.08, F + 2.22, -74.68, -74.62);
  addSpanBox(B.brass, -388.40, -388.30, F + 2.02, F + 2.18, -74.20, -73.79); // rain showerhead
  addSpanBox(collSolid, -389.19, -389.07, F, F + 2.20, -74.68, -73.79);

  // Floating Walnut Vanity & Backlit Mirror (North Wall Z[-77.75..-77.12], X[-390.40..-388.65])
  addSpanBox(B.walnut, -390.40, -388.65, F + 0.44, F + 0.86, -77.75, -77.14);
  addSpanBox(B.marbleWhite, -390.44, -388.62, F + 0.86, F + 0.92, -77.75, -77.10);
  addSpanBox(B.glowWarm, -390.22, -388.82, F + 1.15, F + 2.08, -77.75, -77.67);
  addSpanBox(B.glass, -390.16, -388.88, F + 1.21, F + 2.02, -77.67, -77.63);
  addSpanBox(collSolid, -390.46, -388.60, F, F + 1.10, -77.75, -77.08);

  // Modern Toilet (NE corner X[-388.25..-387.55], Z[-77.65..-76.85])
  addSpanBox(B.marbleWhite, -388.22, -387.55, F + 0.02, F + 0.44, -77.60, -76.90);
  addSpanBox(B.marbleWhite, -387.84, -387.55, F + 0.44, F + 0.88, -77.65, -76.85);
  addSpanBox(collSolid, -388.26, -387.55, F, F + 0.95, -77.68, -76.82);

  if (collSolid.vCount > 0 && collider) {
    collider.addBatchGeometry(new Float32Array(collSolid.pos), new Uint32Array(collSolid.idx));
  }
  for (const fb of [B.birchFloor, B.slateTile, B.cedar]) {
    if (fb.vCount > 0 && surfaceIndex) {
      surfaceIndex.addBatchGeometry(new Float32Array(fb.pos), new Uint32Array(fb.idx));
    }
  }

  let glassMesh = null;
  for (const [key, builder] of Object.entries(B)) {
    const geo = finalizeBuilder(builder);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, materials[key]);
    mesh.name = `Casa2_${key}`;
    mesh.castShadow = key !== 'birchFloor' && key !== 'slateTile' && key !== 'glass';
    mesh.receiveShadow = key !== 'glowWarm' && key !== 'glowStudio';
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
    signsMesh.name = 'Casa2_Atlas';
    group.add(signsMesh);
  }

  if (cullableBuildings) {
    cullableBuildings.push({ mesh: group, cx: -391.5, cz: -82.8, radius: 18 });
  }

  // =========================================================================
  // 8. INTERACTIVE DOORS ([E] Abrir / Cerrar, start open for smooth entry)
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
        : new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.14, doorH - 0.14, 0.042), materials.cedar);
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

  addDoor('front', 'Puerta Principal (Casa #2)', 'x', -387.40, -86.02, -83.77, true, true);
  addDoor('lounge', 'Puerta Sala (Casa #2)', 'z', -86.64, -390.28, -388.03, true, true);
  addDoor('studio', 'Puerta Estudio (Casa #2)', 'x', -391.65, -80.77, -78.52, true, true);
  addDoor('bedroom', 'Puerta Recámara (Casa #2)', 'z', -77.90, -394.53, -392.28, false, true);
  addDoor('bath', 'Puerta Baño (Casa #2)', 'x', -390.60, -75.30, -74.10, false, false);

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

    const dxC = playerPos.x + 391.5;
    const dzC = playerPos.z + 82.8;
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
      ax: -391.5,
      ay: C - 0.55,
      az: -87.5,
      colorA: 0xffe1b5,
      intensityA: boost * fade,
      distA: 14,
      decayA: 1.45,
      hasB: true,
      bx: -391.5,
      by: C - 0.55,
      bz: -77.5,
      colorB: 0xffe6c4,
      intensityB: boost * 0.92 * fade,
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
    cx: -391.5,
    cz: -82.8,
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
