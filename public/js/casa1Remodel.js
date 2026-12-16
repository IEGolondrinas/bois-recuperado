import * as THREE from 'three';
import {
  freezeStaticSubtree,
  getSharedGlassMaterials,
  getSharedStandardMaterial,
} from './renderOpt.js';

// Remodeled Casa #1 (House_1 in chunk [0,1] · Trailers / West Suburbs):
// Exterior shell: X in [-411.15, -402.65], Z in [-91.95, -73.45], Floor Y = 4.55, Ceiling Y = 8.05.
// Interior clear: X in [-410.90, -402.90], Z in [-91.70, -73.70].
const FLOOR_Y = 4.55;
const CEIL_Y = 8.05;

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

function createOakFloorTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9f7146';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#ac7c50', '#96683f', '#a3754a', '#8d6038'];
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const off = (r % 2) * 64;
    for (let col = -1; col < 3; col++) {
      ctx.fillStyle = tones[(r * 5 + col + 4) % tones.length];
      ctx.fillRect(col * 128 + off, y, 128, 32);
      ctx.strokeStyle = 'rgba(44, 24, 10, 0.45)';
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

function createCeramicTileTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d7dde3';
  ctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = ((x + y) / step) % 2 === 0 ? '#e3e8ee' : '#cfd7df';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }
  ctx.strokeStyle = '#9aa6b2';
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

function createCasa1Atlas(maxAniso) {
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

  // (0,0) Smart TV Ambient Screen
  cell(0, 0, () => {
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#0c2340');
    g.addColorStop(0.55, '#1d5682');
    g.addColorStop(1, '#e88b58');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#ffcf70';
    ctx.beginPath();
    ctx.arc(178, 92, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0e1d2e';
    ctx.beginPath();
    ctx.moveTo(0, 200);
    ctx.lineTo(75, 132);
    ctx.lineTo(148, 178);
    ctx.lineTo(212, 140);
    ctx.lineTo(256, 184);
    ctx.lineTo(256, 256);
    ctx.lineTo(0, 256);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('BOIS STREAM 4K', 16, 30);
  });

  // (1,0) Modern Framed Wall Art
  cell(1, 0, () => {
    ctx.fillStyle = '#f5efe6';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#25211e';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);
    ctx.fillStyle = '#d96f43';
    ctx.beginPath();
    ctx.arc(110, 118, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f4e5f';
    ctx.fillRect(102, 128, 108, 78);
    ctx.fillStyle = '#191b1f';
    ctx.fillRect(42, 178, 90, 12);
  });

  // (0,1) House Address Plaque "CASA 01"
  cell(0, 1, () => {
    ctx.fillStyle = '#1b222c';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#e5b869';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 24, 228, 208);
    ctx.fillStyle = '#e5b869';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RESIDENCIA', 128, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText('#01', 128, 178);
  });

  // (1,1) Kitchen Herb & Coffee Art Print
  cell(1, 1, () => {
    ctx.fillStyle = '#233029';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#d8c39e';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 232, 232);
    ctx.fillStyle = '#e8d9bd';
    ctx.font = '800 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COCINA', 128, 102);
    ctx.fillStyle = '#7cd19a';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText('BOIS COUNTY', 128, 152);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCasa1Remodel(renderer, collider, surfaceIndex, cullableBuildings, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group();
  group.name = 'Casa #1 Remodelada';

  const oakTex = createOakFloorTexture(maxAniso);
  const tileTex = createCeramicTileTexture(maxAniso);
  const atlasTex = createCasa1Atlas(maxAniso);
  const { glass: sharedGlass, ecoGlass: sharedEcoGlass } = getSharedGlassMaterials();

  const materials = {
    oakFloor: getSharedStandardMaterial('casa1_oakFloor', { map: oakTex, roughness: 0.54, metalness: 0.04 }),
    tileFloor: getSharedStandardMaterial('casa1_tileFloor', { map: tileTex, roughness: 0.36, metalness: 0.06 }),
    darkWood: getSharedStandardMaterial('casa1_darkWood', { color: 0x5c3c24, roughness: 0.56, metalness: 0.04 }),
    lightWood: getSharedStandardMaterial('casa1_lightWood', { color: 0xc19364, roughness: 0.58, metalness: 0.04 }),
    wallPaint: getSharedStandardMaterial('casa1_wallPaint', { color: 0xebebe6, roughness: 0.85, metalness: 0.02 }),
    accentWall: getSharedStandardMaterial('casa1_accentWall', { color: 0x2f4354, roughness: 0.78, metalness: 0.05 }),
    darkMetal: getSharedStandardMaterial('casa1_darkMetal', { color: 0x1e242c, roughness: 0.36, metalness: 0.78 }),
    steel: getSharedStandardMaterial('casa1_steel', { color: 0xc8d1da, roughness: 0.24, metalness: 0.86 }),
    stoneWhite: getSharedStandardMaterial('casa1_stoneWhite', { color: 0xf4f5f7, roughness: 0.24, metalness: 0.05 }),
    fabricSofa: getSharedStandardMaterial('casa1_fabricSofa', { color: 0x3b4d5e, roughness: 0.90, metalness: 0.02 }),
    fabricWarm: getSharedStandardMaterial('casa1_fabricWarm', { color: 0xc76c45, roughness: 0.86, metalness: 0.02 }),
    bedLinen: getSharedStandardMaterial('casa1_bedLinen', { color: 0xf1ece3, roughness: 0.92, metalness: 0.01 }),
    foliage: getSharedStandardMaterial('casa1_foliage', { color: 0x3b8a4e, roughness: 0.72, metalness: 0.03 }),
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
    oakFloor: createBuilder(),
    tileFloor: createBuilder(),
    darkWood: createBuilder(),
    lightWood: createBuilder(),
    wallPaint: createBuilder(),
    accentWall: createBuilder(),
    darkMetal: createBuilder(),
    steel: createBuilder(),
    stoneWhite: createBuilder(),
    fabricSofa: createBuilder(),
    fabricWarm: createBuilder(),
    bedLinen: createBuilder(),
    foliage: createBuilder(),
    glowWarm: createBuilder(),
    glass: createBuilder(),
  };
  const collSolid = createBuilder();
  const signsB = createBuilder();

  const F = FLOOR_Y;
  const C = CEIL_Y;

  // =========================================================================
  // 1. PANORAMIC WINDOWS, MULLIONS & FRONT PORCH DECK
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
    placeBox(B.darkMetal, s0 + 0.035, midY, 0.07, h, 0.25);
    placeBox(B.darkMetal, s1 - 0.035, midY, 0.07, h, 0.25);
    placeBox(B.darkMetal, midS, y1 - 0.035, span, 0.07, 0.25);
    placeBox(B.lightWood, midS, y0 + 0.03, span + 0.06, 0.06, 0.30);
    placeBox(B.darkMetal, midS, midY, 0.05, h - 0.08, 0.14); // center mullion
    placeBox(B.glass, midS - span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(B.glass, midS + span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(collSolid, midS, midY, span, h, 0.18);
  };

  // All 6 exterior window openings of Casa #1
  addWindow('x', -411.02, -90.20, -88.20, 5.55, 7.55); // West N bedroom window
  addWindow('x', -411.02, -86.82, -84.82, 5.55, 7.55); // West mid bedroom window
  addWindow('x', -402.77, -81.83, -79.83, 5.55, 7.55); // East kitchen window
  addWindow('x', -402.77, -77.20, -75.20, 5.55, 7.55); // East living room window
  addWindow('z', -73.57, -409.90, -407.90, 5.55, 7.55); // South living W window
  addWindow('z', -73.57, -405.90, -403.90, 5.55, 7.55); // South living E window

  // Front Door Frame (X = -411.02, Z[-81.70..-79.45])
  addSpanBox(B.darkMetal, -411.15, -410.90, F, 7.05, -81.70, -81.62);
  addSpanBox(B.darkMetal, -411.15, -410.90, F, 7.05, -79.53, -79.45);
  addSpanBox(B.darkMetal, -411.15, -410.90, 6.97, 7.05, -81.70, -79.45);

  // Exterior Front Porch Deck, Pergola Awning, Planters & Steps (West side X[-413.25..-411.15])
  addSpanBox(B.lightWood, -413.10, -411.15, 4.42, F + 0.015, -83.10, -78.10);
  addSpanBox(B.stoneWhite, -413.65, -413.10, 4.42, 4.52, -81.65, -79.50); // porch entry step
  // Timber pergola canopy + 2 dark metal porch columns
  for (const pz of [-82.95, -78.25]) {
    addSpanBox(B.darkMetal, -413.02, -412.88, 4.45, 7.12, pz - 0.07, pz + 0.07);
    addSpanBox(collSolid, -413.05, -412.85, 4.45, 7.12, pz - 0.10, pz + 0.10);
  }
  addSpanBox(B.darkWood, -413.20, -411.15, 7.12, 7.26, -83.20, -78.00);
  for (let bz = -83.0; bz <= -78.2; bz += 0.68) {
    addSpanBox(B.darkWood, -413.18, -411.15, 7.26, 7.36, bz - 0.04, bz + 0.04);
  }
  addBox(B.glowWarm, -411.20, 6.65, -82.05, 0.08, 0.34, 0.18); // porch lantern N
  addBox(B.glowWarm, -411.20, 6.65, -79.10, 0.08, 0.34, 0.18); // porch lantern S
  addAtlasPlane(signsB, -411.18, 6.18, -82.10, 0.42, 0.42, -Math.PI * 0.5, 0, 1); // CASA #01 plaque

  // Porch Bench + Potted Planters
  addSpanBox(B.darkWood, -412.75, -412.25, F + 0.38, F + 0.44, -82.75, -81.80);
  addSpanBox(B.darkMetal, -412.72, -412.28, F, F + 0.38, -82.72, -82.64);
  addSpanBox(B.darkMetal, -412.72, -412.28, F, F + 0.38, -81.88, -81.80);
  addSpanBox(collSolid, -412.78, -412.22, F, F + 0.50, -82.78, -81.76);
  for (const [px, pz] of [[-412.6, -78.65], [-411.5, -83.55], [-411.5, -77.65]]) {
    addBox(B.darkMetal, px, F + 0.24, pz, 0.46, 0.48, 0.46);
    addBox(B.foliage, px, F + 0.72, pz, 0.56, 0.62, 0.56);
    addSpanBox(collSolid, px - 0.26, px + 0.26, F, F + 1.0, pz - 0.26, pz + 0.26);
  }

  // =========================================================================
  // 2. FLOORING, CEILING BEAMS & BATHROOM PARTITION
  // =========================================================================
  // Warm Oak Plank Floor across Living Room, Corridor & Bedroom
  addSpanBox(B.oakFloor, -410.88, -402.92, F - 0.01, F + 0.016, -78.68, -73.72); // South Lounge
  addSpanBox(B.oakFloor, -410.88, -407.66, F - 0.01, F + 0.016, -82.92, -78.96); // West Entry Hall
  addSpanBox(B.oakFloor, -410.88, -406.05, F - 0.01, F + 0.016, -91.68, -82.92); // North Suite Bedroom
  // Ceramic Tile Floor in East Kitchen & NE En-Suite Bathroom
  addSpanBox(B.tileFloor, -407.38, -402.92, F - 0.01, F + 0.018, -82.68, -78.96); // Kitchen
  addSpanBox(B.tileFloor, -406.05, -402.92, F - 0.01, F + 0.018, -91.68, -82.92); // Bathroom

  // Decorative Timber Ceiling Beams + Recessed LED Strips
  for (let cz = -90.2; cz <= -74.6; cz += 2.6) {
    addSpanBox(B.darkWood, -410.88, -402.92, C - 0.16, C - 0.02, cz - 0.08, cz + 0.08);
  }
  for (const [lx, lz] of [
    [-406.9, -76.2],
    [-405.1, -80.8],
    [-409.2, -80.8],
    [-408.5, -87.4],
    [-404.4, -87.4],
  ]) {
    addBox(B.darkMetal, lx, C - 0.05, lz, 0.90, 0.05, 0.90);
    addBox(B.glowWarm, lx, C - 0.08, lz, 0.78, 0.03, 0.78);
  }

  // Bathroom Partition Wall (X = -406.00, Z[-91.70..-82.95], doorway at Z[-85.40..-84.20])
  addSpanBox(B.wallPaint, -406.08, -405.92, F, C, -91.70, -85.40);
  addSpanBox(B.wallPaint, -406.08, -405.92, F, C, -84.20, -82.95);
  addSpanBox(B.wallPaint, -406.08, -405.92, F + 2.25, C, -85.40, -84.20);
  addSpanBox(collSolid, -406.10, -405.90, F, C, -91.70, -85.40);
  addSpanBox(collSolid, -406.10, -405.90, F, C, -84.20, -82.95);

  // =========================================================================
  // 3. SOUTH LIVING ROOM & DINING LOUNGE (X[-410.9..-402.9], Z[-78.7..-73.7])
  // =========================================================================
  // Accent Slate Slat Feature Wall along N Living partition (X[-407.6..-403.4], Z=-78.66)
  addSpanBox(B.accentWall, -407.50, -403.30, F + 0.02, C - 0.16, -78.68, -78.58);
  // Media Console + 65" Smart TV + Soundbar facing South sofa
  addSpanBox(B.darkWood, -406.95, -404.05, F + 0.02, F + 0.56, -78.56, -78.02);
  addSpanBox(B.darkMetal, -406.45, -404.55, F + 0.72, F + 1.80, -78.56, -78.48); // TV chassis
  addAtlasPlane(signsB, -405.50, F + 1.26, -78.46, 1.80, 0.98, 0, 0, 0);
  addSpanBox(B.darkMetal, -406.00, -405.00, F + 0.58, F + 0.65, -78.44, -78.30); // soundbar
  addSpanBox(collSolid, -407.00, -404.00, F, F + 0.65, -78.60, -77.98);

  // Large Sectional L-Sofa + Area Rug + Coffee Table (West-Center of Lounge)
  addSpanBox(B.fabricWarm, -407.60, -404.10, F + 0.016, F + 0.032, -77.60, -74.55); // woven rug
  addSpanBox(B.fabricSofa, -407.15, -404.35, F + 0.10, F + 0.44, -75.35, -74.35); // main sofa seat
  addSpanBox(B.fabricSofa, -407.15, -404.35, F + 0.44, F + 0.86, -74.60, -74.35); // backrest
  addSpanBox(B.fabricSofa, -407.15, -406.25, F + 0.10, F + 0.44, -76.55, -75.35); // chaise lounge wing
  addSpanBox(B.fabricWarm, -406.85, -406.40, F + 0.44, F + 0.62, -74.82, -74.55); // throw pillow
  addSpanBox(B.fabricWarm, -405.10, -404.65, F + 0.44, F + 0.62, -74.82, -74.55);
  addSpanBox(collSolid, -407.20, -404.30, F, F + 0.90, -76.60, -74.30);

  // Coffee Table
  addSpanBox(B.lightWood, -405.95, -404.70, F + 0.34, F + 0.40, -76.75, -75.95);
  addSpanBox(B.darkMetal, -405.90, -404.75, F + 0.03, F + 0.34, -76.70, -76.00);
  addSpanBox(collSolid, -406.00, -404.65, F, F + 0.45, -76.80, -75.90);

  // Bookshelf & Reading Corner (West side of Lounge X[-410.8..-407.8], away from doorway)
  addSpanBox(B.darkWood, -410.84, -410.32, F + 0.02, F + 2.18, -77.60, -75.20);
  for (let sy = 0.55; sy <= 1.75; sy += 0.40) {
    addSpanBox(B.fabricWarm, -410.72, -410.36, F + sy, F + sy + 0.24, -77.30, -76.55);
    addSpanBox(B.accentWall, -410.72, -410.36, F + sy, F + sy + 0.26, -76.20, -75.45);
  }
  addSpanBox(collSolid, -410.88, -410.28, F, F + 2.20, -77.65, -75.15);
  addAtlasPlane(signsB, -410.84, F + 1.65, -74.60, 0.95, 0.72, Math.PI * 0.5, 1, 0); // wall art
  // Corner floor lamp & potted ficus
  addBox(B.darkMetal, -410.35, F + 0.90, -74.20, 0.14, 1.76, 0.14);
  addBox(B.glowWarm, -410.35, F + 1.78, -74.20, 0.38, 0.32, 0.38);
  addBox(B.darkMetal, -403.40, F + 0.26, -74.25, 0.44, 0.50, 0.44);
  addBox(B.foliage, -403.40, F + 0.84, -74.25, 0.56, 0.74, 0.56);
  addSpanBox(collSolid, -403.65, -403.15, F, F + 1.2, -74.50, -74.00);

  // =========================================================================
  // 4. EAST INTEGRATED KITCHEN (X[-407.4..-402.9], Z[-82.7..-78.95])
  // =========================================================================
  // North Kitchen Countertop + Tall Fridge (Z = -82.65..-81.95)
  addSpanBox(B.darkWood, -406.40, -402.95, F + 0.02, F + 0.86, -82.68, -81.98);
  addSpanBox(B.stoneWhite, -406.44, -402.92, F + 0.86, F + 0.92, -82.68, -81.94); // quartz top
  addSpanBox(B.darkMetal, -405.45, -404.45, F + 0.92, F + 0.95, -82.56, -82.06); // induction hob
  addSpanBox(B.steel, -405.55, -404.35, F + 1.85, F + 2.15, -82.65, -82.02); // range hood
  addSpanBox(B.steel, -405.15, -404.75, F + 2.15, C - 0.05, -82.65, -82.28);
  addSpanBox(B.darkWood, -404.25, -402.95, F + 1.78, F + 2.48, -82.68, -82.26); // upper cabinets
  // Stainless Double-Door Fridge at NW corner of kitchen
  addSpanBox(B.steel, -407.28, -406.46, F + 0.02, F + 2.12, -82.68, -81.94);
  addSpanBox(B.darkMetal, -406.89, -406.85, F + 0.12, F + 2.02, -81.94, -81.91);
  // East Under-Window Sink Counter (below Y=5.55 window!)
  addSpanBox(B.darkWood, -403.62, -402.92, F + 0.02, F + 0.86, -81.98, -79.20);
  addSpanBox(B.stoneWhite, -403.66, -402.92, F + 0.86, F + 0.92, -81.98, -79.16);
  addSpanBox(B.steel, -403.42, -403.04, F + 0.88, F + 0.94, -81.15, -80.45); // sink basin
  addSpanBox(B.steel, -403.10, -403.02, F + 0.92, F + 1.24, -80.84, -80.76); // gooseneck tap
  addSpanBox(collSolid, -407.30, -402.92, F, F + 2.15, -82.68, -81.92);
  addSpanBox(collSolid, -403.68, -402.92, F, F + 1.00, -81.98, -79.16);
  addAtlasPlane(signsB, -405.80, F + 1.65, -79.00, 0.72, 0.72, Math.PI, 1, 1);

  // =========================================================================
  // 5. NORTH MASTER SUITE BEDROOM (X[-410.8..-406.1], Z[-91.7..-83.0])
  // =========================================================================
  // Accent Headboard Wall along North Wall (Z = -91.68)
  addSpanBox(B.accentWall, -410.84, -406.12, F + 0.02, C - 0.16, -91.68, -91.60);
  // King Bed Frame + Mattress + Pillows + Throw Blanket
  addSpanBox(B.darkWood, -409.55, -407.45, F + 0.04, F + 0.34, -91.55, -89.25);
  addSpanBox(B.darkWood, -409.70, -407.30, F + 0.34, F + 1.25, -91.58, -91.44); // headboard
  addSpanBox(B.bedLinen, -409.48, -407.52, F + 0.34, F + 0.62, -91.42, -89.32); // mattress
  addSpanBox(B.fabricWarm, -409.50, -407.50, F + 0.56, F + 0.65, -90.20, -89.30); // throw
  addSpanBox(B.stoneWhite, -409.32, -408.58, F + 0.62, F + 0.76, -91.32, -90.85); // pillow L
  addSpanBox(B.stoneWhite, -408.42, -407.68, F + 0.62, F + 0.76, -91.32, -90.85); // pillow R
  addSpanBox(collSolid, -409.60, -407.40, F, F + 0.85, -91.60, -89.20);

  // Nightstands + Warm Bedside Lamps
  for (const nx of [-410.12, -406.88]) {
    addBox(B.darkWood, nx, F + 0.28, -91.22, 0.56, 0.52, 0.48);
    addBox(B.darkMetal, nx, F + 0.64, -91.22, 0.14, 0.20, 0.14);
    addBox(B.glowWarm, nx, F + 0.82, -91.22, 0.26, 0.22, 0.26);
    addSpanBox(collSolid, nx - 0.30, nx + 0.30, F, F + 0.90, -91.50, -90.95);
  }

  // Bedroom Desk & Workstation between West Windows (X[-410.85..-410.15], Z[-88.0..-86.9] & [-84.6..-83.3])
  addSpanBox(B.lightWood, -410.85, -410.12, F + 0.72, F + 0.78, -88.20, -86.80);
  addSpanBox(B.darkMetal, -410.80, -410.18, F + 0.02, F + 0.72, -88.16, -88.08);
  addSpanBox(B.darkMetal, -410.80, -410.18, F + 0.02, F + 0.72, -86.92, -86.84);
  addBox(B.darkMetal, -410.65, F + 1.04, -87.50, 0.06, 0.42, 0.68); // monitor
  addBox(B.glowWarm, -410.61, F + 1.04, -87.50, 0.02, 0.36, 0.62);
  addBox(B.fabricSofa, -409.75, F + 0.46, -87.50, 0.48, 0.08, 0.48); // chair
  addBox(B.fabricSofa, -409.52, F + 0.74, -87.50, 0.08, 0.50, 0.46);
  addSpanBox(collSolid, -410.88, -409.46, F, F + 1.15, -88.24, -86.78);

  // Tall Wardrobe along West-South side of Bedroom (X[-410.85..-410.15], Z[-84.60..-82.85])
  addSpanBox(B.darkWood, -410.85, -410.15, F + 0.02, F + 2.25, -84.65, -82.85);
  addSpanBox(B.steel, -410.15, -410.12, F + 0.90, F + 1.45, -83.82, -83.78);
  addSpanBox(collSolid, -410.88, -410.12, F, F + 2.25, -84.68, -82.82);

  // =========================================================================
  // 6. EN-SUITE LUXURY BATHROOM (X[-405.9..-402.9], Z[-91.7..-83.0])
  // =========================================================================
  // Glass Walk-In Rain Shower (NE corner X[-404.6..-402.92], Z[-91.68..-89.80])
  addSpanBox(B.stoneWhite, -404.65, -402.92, F + 0.018, F + 0.08, -91.68, -89.80);
  addSpanBox(B.glass, -404.62, -404.58, F + 0.08, F + 2.20, -91.68, -90.40);
  addSpanBox(B.darkMetal, -404.65, -404.55, F + 0.08, F + 2.22, -90.44, -90.38);
  addSpanBox(B.steel, -403.85, -403.75, F + 2.02, F + 2.18, -91.68, -91.22); // rain showerhead
  addSpanBox(collSolid, -404.66, -404.54, F, F + 2.20, -91.68, -90.36);

  // Floating Vanity & Illuminated Mirror (East wall X[-403.58..-402.92], Z[-88.6..-86.8])
  addSpanBox(B.darkWood, -403.58, -402.92, F + 0.44, F + 0.86, -88.65, -86.75);
  addSpanBox(B.stoneWhite, -403.62, -402.92, F + 0.86, F + 0.92, -88.68, -86.72);
  addSpanBox(B.glowWarm, -403.00, -402.92, F + 1.15, F + 2.08, -88.45, -86.95);
  addSpanBox(B.glass, -403.03, -402.99, F + 1.21, F + 2.02, -88.39, -87.01);
  addSpanBox(collSolid, -403.65, -402.92, F, F + 1.10, -88.70, -86.70);

  // Modern Toilet (East wall Z[-85.9..-85.0])
  addSpanBox(B.stoneWhite, -403.65, -402.95, F + 0.02, F + 0.44, -85.85, -85.15);
  addSpanBox(B.stoneWhite, -403.24, -402.93, F + 0.44, F + 0.88, -85.92, -85.08);
  addSpanBox(collSolid, -403.68, -402.92, F, F + 0.95, -85.95, -85.05);

  if (collSolid.vCount > 0 && collider) {
    collider.addBatchGeometry(new Float32Array(collSolid.pos), new Uint32Array(collSolid.idx));
  }
  for (const fb of [B.oakFloor, B.tileFloor]) {
    if (fb.vCount > 0 && surfaceIndex) {
      surfaceIndex.addBatchGeometry(new Float32Array(fb.pos), new Uint32Array(fb.idx));
    }
  }

  let glassMesh = null;
  for (const [key, builder] of Object.entries(B)) {
    const geo = finalizeBuilder(builder);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, materials[key]);
    mesh.name = `Casa1_${key}`;
    mesh.castShadow = key !== 'oakFloor' && key !== 'tileFloor' && key !== 'glass';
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
    signsMesh.name = 'Casa1_Atlas';
    group.add(signsMesh);
  }

  if (cullableBuildings) {
    cullableBuildings.push({ mesh: group, cx: -406.9, cz: -82.6, radius: 18 });
  }

  // =========================================================================
  // 7. INTERACTIVE DOORS ([E] Abrir / Cerrar, start open for smooth entry)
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
        isGlass ? materials.darkMetal : materials.darkWood
      );
      frame.position.set(sign * leafW * 0.5, doorH * 0.5, 0);
      const pane = isGlass
        ? new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.16, doorH - 0.24, 0.024), materials.glass)
        : new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.14, doorH - 0.14, 0.042), materials.lightWood);
      pane.position.set(sign * leafW * 0.5, doorH * 0.5 + 0.02, 0);
      if (isGlass) pane.renderOrder = 4;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.09), materials.steel);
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

  addDoor('front', 'Puerta Principal (Casa #1)', 'x', -411.02, -81.70, -79.45, true, true);
  addDoor('living', 'Puerta Sala (Casa #1)', 'z', -78.82, -410.40, -408.15, true, true);
  addDoor('kitchen', 'Puerta Cocina (Casa #1)', 'x', -407.52, -82.20, -79.95, true, true);
  addDoor('bath', 'Puerta Baño (Casa #1)', 'x', -406.00, -85.40, -84.20, false, false);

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

    const dxC = playerPos.x + 406.9;
    const dzC = playerPos.z + 82.6;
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
      ax: -406.8,
      ay: C - 0.55,
      az: -76.5,
      colorA: 0xffe1b5,
      intensityA: boost * fade,
      distA: 14,
      decayA: 1.45,
      hasB: true,
      bx: -407.6,
      by: C - 0.55,
      bz: -87.4,
      colorB: 0xffe6c4,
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
    cx: -406.9,
    cz: -82.6,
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
