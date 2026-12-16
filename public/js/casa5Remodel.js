import * as THREE from 'three';
import {
  freezeStaticSubtree,
  getSharedGlassMaterials,
  getSharedStandardMaterial,
} from './renderOpt.js';

// Remodeled Casa #5 — "Villa Costera Mediterránea #05" (House_1 in chunk [0,1] · Trailers / North of Casa #3):
// Exterior shell: X in [-402.02, -383.52], Z in [-44.75, -36.25], Floor Y = 4.60, Ceiling Y = 8.10.
// Interior clear: X in [-401.77, -383.77], Z in [-44.50, -36.50].
const FLOOR_Y = 4.60;
const CEIL_Y = 8.10;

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

function createHoneyWalnutTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#996a42';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#a6754b', '#8d5f38', '#9c6c43', '#845732'];
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const off = (r % 2) * 64;
    for (let col = -1; col < 3; col++) {
      ctx.fillStyle = tones[(r * 5 + col + 4) % tones.length];
      ctx.fillRect(col * 128 + off, y, 128, 32);
      ctx.strokeStyle = 'rgba(42, 22, 10, 0.36)';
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

function createLimestoneTileTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e6ded0';
  ctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = ((x + y) / step) % 2 === 0 ? '#ede6d8' : '#dfd6c5';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }
  ctx.strokeStyle = '#bfb3a0';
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

function createTerracottaTileTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c88e6d';
  ctx.fillRect(0, 0, 256, 256);
  const tiles = ['#be6f4e', '#b36344', '#c97a58', '#a85b3d'];
  const step = 64;
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = tiles[(r * 3 + col) % tiles.length];
      ctx.fillRect(col * step + 3, r * step + 3, step - 6, step - 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCasa5Atlas(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#18242e';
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

  // (0,0) Lounge Coastal Sunset Display
  cell(0, 0, () => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#f4d9b8');
    g.addColorStop(0.55, '#e89c6c');
    g.addColorStop(0.58, '#2d6894');
    g.addColorStop(1, '#1a4263');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#fff0c2';
    ctx.beginPath();
    ctx.arc(128, 124, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText('VILLA COSTERA · 05', 22, 32);
  });

  // (1,0) Mediterranean Ceramic Arch Poster
  cell(1, 0, () => {
    ctx.fillStyle = '#f6efe2';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#b98d52';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);
    ctx.fillStyle = '#2a628f';
    ctx.beginPath();
    ctx.arc(128, 108, 48, Math.PI, 0);
    ctx.lineTo(176, 178);
    ctx.lineTo(80, 178);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d47448';
    ctx.beginPath();
    ctx.arc(128, 96, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2b36';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COSTA BOIS', 128, 218);
  });

  // (0,1) Address Plaque "VILLA #05"
  cell(0, 1, () => {
    ctx.fillStyle = '#1c354f';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#e3c387';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 24, 228, 208);
    ctx.fillStyle = '#e3c387';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VILLA COSTERA', 128, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText('#05', 128, 178);
  });

  // (1,1) Studio Desk Monitor
  cell(1, 1, () => {
    ctx.fillStyle = '#101d2b';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#294c6e';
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
    ctx.fillStyle = '#7cd2ff';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText('ESTUDIO MAR · 05', 32, 42);
    ctx.strokeStyle = '#f2c172';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 68, 184, 132);
    ctx.fillStyle = '#a8e2ff';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText('BRISA MARINA 12 KT', 46, 126);
    ctx.fillText('CIELO DESPEJADO', 46, 158);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCasa5Remodel(renderer, collider, surfaceIndex, cullableBuildings, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group();
  group.name = 'Casa #5 Remodelada (Villa Costera Mediterránea)';

  const walnutTex = createHoneyWalnutTexture(maxAniso);
  const limestoneTex = createLimestoneTileTexture(maxAniso);
  const terracottaTex = createTerracottaTileTexture(maxAniso);
  const atlasTex = createCasa5Atlas(maxAniso);
  const { glass: sharedGlass, ecoGlass: sharedEcoGlass } = getSharedGlassMaterials();

  const materials = {
    walnutFloor: getSharedStandardMaterial('casa5_walnutFloor', { map: walnutTex, roughness: 0.48, metalness: 0.04 }),
    limestone: getSharedStandardMaterial('casa5_limestone', { map: limestoneTex, roughness: 0.34, metalness: 0.05 }),
    terracottaTile: getSharedStandardMaterial('casa5_terracottaTile', { map: terracottaTex, roughness: 0.62, metalness: 0.02 }),
    warmTimber: getSharedStandardMaterial('casa5_warmTimber', { color: 0xb07c4f, roughness: 0.56, metalness: 0.03 }),
    limePlaster: getSharedStandardMaterial('casa5_limePlaster', { color: 0xf2ece1, roughness: 0.88, metalness: 0.01 }),
    coastalBlue: getSharedStandardMaterial('casa5_coastalBlue', { color: 0x2b5f87, roughness: 0.68, metalness: 0.04 }),
    terracotta: getSharedStandardMaterial('casa5_terracotta', { color: 0xc26c4b, roughness: 0.72, metalness: 0.02 }),
    bronzeDark: getSharedStandardMaterial('casa5_bronzeDark', { color: 0x2a2d33, roughness: 0.34, metalness: 0.80 }),
    brass: getSharedStandardMaterial('shared_brass', { color: 0xd9af62, roughness: 0.24, metalness: 0.88 }),
    marbleWhite: getSharedStandardMaterial('shared_marble', { color: 0xf6f3ec, roughness: 0.20, metalness: 0.04 }),
    sandBoucle: getSharedStandardMaterial('casa5_sandBoucle', { color: 0xe2dacb, roughness: 0.92, metalness: 0.01 }),
    oliveFoliage: getSharedStandardMaterial('casa5_oliveFoliage', { color: 0x4f7848, roughness: 0.72, metalness: 0.02 }),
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
    walnutFloor: createBuilder(),
    limestone: createBuilder(),
    terracottaTile: createBuilder(),
    warmTimber: createBuilder(),
    limePlaster: createBuilder(),
    coastalBlue: createBuilder(),
    terracotta: createBuilder(),
    bronzeDark: createBuilder(),
    brass: createBuilder(),
    marbleWhite: createBuilder(),
    sandBoucle: createBuilder(),
    oliveFoliage: createBuilder(),
    glowWarm: createBuilder(),
    glass: createBuilder(),
  };
  const collSolid = createBuilder();
  const signsB = createBuilder();

  const F = FLOOR_Y;
  const C = CEIL_Y;

  const addPlant = (px, py, pz, potW = 0.44, potH = 0.44, leafW = 0.56, leafH = 0.70, addColl = true) => {
    addBox(B.terracotta, px, py + potH * 0.5, pz, potW, potH, potW);
    addBox(B.warmTimber, px, py + potH + 0.14, pz, 0.08, 0.28, 0.08);
    addBox(B.oliveFoliage, px, py + potH + leafH * 0.5 + 0.06, pz, leafW, leafH, leafW);
    addBox(B.oliveFoliage, px + leafW * 0.16, py + potH + leafH * 0.72, pz - leafW * 0.14, leafW * 0.62, leafH * 0.5, leafW * 0.62, 0.45);
    if (addColl) {
      addSpanBox(collSolid, px - potW * 0.55, px + potW * 0.55, py, py + potH + leafH, pz - potW * 0.55, pz + potW * 0.55);
    }
  };

  // =========================================================================
  // 1. ALL 5 EXTERIOR WINDOWS & SOUTH COASTAL PERGOLA PORCH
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
    placeBox(B.bronzeDark, s0 + 0.035, midY, 0.07, h, 0.25);
    placeBox(B.bronzeDark, s1 - 0.035, midY, 0.07, h, 0.25);
    placeBox(B.bronzeDark, midS, y1 - 0.035, span, 0.07, 0.25);
    placeBox(B.terracotta, midS, y0 + 0.03, span + 0.06, 0.06, 0.30);
    // Coastal shutter-inspired brass/bronze mullions
    placeBox(B.bronzeDark, midS, midY, 0.045, h - 0.08, 0.12);
    placeBox(B.bronzeDark, midS, midY + 0.20, span - 0.10, 0.035, 0.10);
    placeBox(B.glass, midS - span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(B.glass, midS + span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(collSolid, midS, midY, span, h, 0.18);
  };

  // Exact 5 window openings of Casa #5
  addWindow('z', -36.375, -400.27, -398.27, 5.60, 7.60); // South SW Spa window
  addWindow('z', -36.375, -396.895, -394.895, 5.60, 7.60); // South Bistro Kitchen window
  addWindow('z', -44.625, -394.02, -392.02, 5.60, 7.60); // North Dining Gallery window
  addWindow('x', -383.645, -43.50, -41.50, 5.60, 7.60); // East N Lounge window
  addWindow('x', -383.645, -39.50, -37.50, 5.60, 7.60); // East S Lounge window

  // South Front Door Frame (Z = -36.375, X[-391.77..-389.52])
  addSpanBox(B.bronzeDark, -391.77, -391.69, F, 7.10, -36.50, -36.25);
  addSpanBox(B.bronzeDark, -389.60, -389.52, F, 7.10, -36.50, -36.25);
  addSpanBox(B.bronzeDark, -391.77, -389.52, 7.02, 7.10, -36.50, -36.25);

  // Exterior South Terracotta & Limestone Coastal Porch (X[-393.35..-387.95], Z[-36.25..-34.10])
  addSpanBox(B.terracottaTile, -393.35, -387.95, 4.46, F + 0.015, -36.25, -34.10);
  addSpanBox(B.marbleWhite, -391.85, -389.45, 4.46, 4.56, -34.10, -33.52); // step
  for (const px of [-393.20, -388.10]) {
    addSpanBox(B.warmTimber, px - 0.09, px + 0.09, 4.50, 7.16, -34.36, -34.18);
    addSpanBox(collSolid, px - 0.11, px + 0.11, 4.50, 7.16, -34.38, -34.16);
  }
  addSpanBox(B.bronzeDark, -393.42, -387.88, 7.16, 7.28, -36.25, -34.06);
  for (let bx = -393.22; bx <= -388.08; bx += 0.56) {
    addSpanBox(B.warmTimber, bx - 0.035, bx + 0.035, 7.28, 7.40, -36.25, -34.10);
  }
  // Brass Lantern Sconces & Address Plaque "#05"
  for (const lx of [-392.10, -389.18]) {
    addBox(B.bronzeDark, lx, 6.66, -36.21, 0.22, 0.40, 0.06);
    addBox(B.glowWarm, lx, 6.66, -36.19, 0.16, 0.30, 0.05);
  }
  addAtlasPlane(signsB, -392.22, 6.18, -36.20, 0.44, 0.44, 0, 0, 1);

  // Porch Bench & Potted Olive Trees
  addSpanBox(B.warmTimber, -393.02, -392.05, F + 0.38, F + 0.44, -35.15, -34.60);
  addSpanBox(B.bronzeDark, -392.96, -392.88, F, F + 0.38, -35.10, -34.65);
  addSpanBox(B.bronzeDark, -392.19, -392.11, F, F + 0.38, -35.10, -34.65);
  addSpanBox(collSolid, -393.05, -392.02, F, F + 0.50, -35.18, -34.56);
  addPlant(-388.62, F, -34.65, 0.48, 0.46, 0.62, 0.74, true);
  addPlant(-393.72, F, -35.65, 0.46, 0.44, 0.58, 0.66, true);
  addPlant(-387.58, F, -35.65, 0.46, 0.44, 0.58, 0.66, true);

  // =========================================================================
  // 2. FLOORING, TIMBER CEILING BEAMS & ENSUITE BATH PARTITION
  // =========================================================================
  addSpanBox(B.walnutFloor, -388.75, -383.79, F - 0.01, F + 0.016, -44.48, -36.52); // East Lounge
  addSpanBox(B.limestone, -394.00, -389.04, F - 0.01, F + 0.018, -44.48, -36.52); // Central Foyer & Dining
  addSpanBox(B.limestone, -397.50, -394.00, F - 0.01, F + 0.018, -44.48, -40.75); // North Hallway
  addSpanBox(B.terracottaTile, -397.50, -394.29, F - 0.01, F + 0.018, -40.48, -36.52); // South Bistro Kitchen
  addSpanBox(B.walnutFloor, -401.75, -397.79, F - 0.01, F + 0.016, -44.48, -40.38); // West Master Bedroom
  addSpanBox(B.limestone, -401.75, -397.79, F - 0.01, F + 0.018, -40.22, -36.52); // SW Ensuite Spa Bath

  // Timber Ceiling Beams & Warm Flush Ceiling Lights
  for (let cx = -400.2; cx <= -385.0; cx += 2.6) {
    addSpanBox(B.warmTimber, cx - 0.06, cx + 0.06, C - 0.14, C - 0.02, -44.48, -36.52);
  }
  for (const [lx, lz] of [
    [-386.3, -40.5],
    [-391.5, -40.5],
    [-395.9, -38.5],
    [-399.8, -42.4],
    [-399.8, -38.4],
  ]) {
    addBox(B.warmTimber, lx, C - 0.04, lz, 0.92, 0.05, 0.92);
    addBox(B.glowWarm, lx, C - 0.07, lz, 0.78, 0.03, 0.78);
  }

  // Ensuite Bathroom Partition Wall (Z = -40.30, X[-401.77..-397.77], doorway X[-399.50..-398.30])
  addSpanBox(B.limePlaster, -401.77, -399.50, F, C, -40.38, -40.22);
  addSpanBox(B.limePlaster, -398.30, -397.77, F, C, -40.38, -40.22);
  addSpanBox(B.limePlaster, -399.50, -398.30, F + 2.25, C, -40.38, -40.22);
  addSpanBox(collSolid, -401.77, -399.50, F, C, -40.40, -40.20);
  addSpanBox(collSolid, -398.30, -397.77, F, C, -40.40, -40.20);

  // =========================================================================
  // 3. EAST MEDITERRANEAN LIVING LOUNGE (X[-388.77..-383.77], Z[-44.50..-36.50])
  // =========================================================================
  // Coastal Blue Feature Wall on North Lounge Wall (X[-388.74..-383.80], Z=-44.46)
  addSpanBox(B.coastalBlue, -388.74, -383.80, F + 0.02, C - 0.14, -44.48, -44.40);
  // Walnut Credenza + Coastal Sunset Screen against North Wall
  addSpanBox(B.warmTimber, -387.75, -384.85, F + 0.02, F + 0.56, -44.38, -43.82);
  addSpanBox(B.bronzeDark, -387.25, -385.35, F + 0.72, F + 1.80, -44.38, -44.30);
  addAtlasPlane(signsB, -386.30, F + 1.26, -44.28, 1.80, 0.98, 0, 0, 0);
  addSpanBox(collSolid, -387.80, -384.80, F, F + 0.66, -44.42, -43.78);

  // Woven Sand Rug + L-Shaped Bouclé Sofa facing North
  addSpanBox(B.sandBoucle, -388.05, -384.55, F + 0.016, F + 0.032, -43.25, -39.95);
  addSpanBox(B.sandBoucle, -387.65, -384.75, F + 0.10, F + 0.44, -41.05, -40.05);
  addSpanBox(B.sandBoucle, -387.65, -384.75, F + 0.44, F + 0.86, -40.30, -40.05);
  addSpanBox(B.sandBoucle, -387.65, -386.75, F + 0.10, F + 0.44, -42.25, -41.05);
  addSpanBox(B.coastalBlue, -387.35, -386.88, F + 0.44, F + 0.64, -40.52, -40.25);
  addSpanBox(B.terracotta, -385.55, -385.08, F + 0.44, F + 0.64, -40.52, -40.25);
  addSpanBox(collSolid, -387.70, -384.70, F, F + 0.90, -42.30, -40.00);

  // Marble & Brass Coffee Table
  addSpanBox(B.marbleWhite, -386.45, -385.15, F + 0.34, F + 0.40, -42.45, -41.65);
  addSpanBox(B.brass, -386.38, -385.22, F + 0.03, F + 0.34, -42.38, -41.72);
  addSpanBox(collSolid, -386.50, -385.10, F, F + 0.45, -42.50, -41.60);

  // Walnut Bookshelf along West Lounge Wall (X[-388.75..-388.20], Z[-43.80..-41.30], clear of doorway Z[-39.25..-37.00])
  addSpanBox(B.bronzeDark, -388.74, -388.22, F + 0.02, F + 2.16, -43.80, -41.30);
  for (let sy = 0.55; sy <= 1.75; sy += 0.40) {
    addSpanBox(B.warmTimber, -388.70, -388.24, F + sy - 0.04, F + sy, -43.76, -41.34);
    addSpanBox(B.coastalBlue, -388.62, -388.26, F + sy, F + sy + 0.24, -43.50, -42.75);
    addSpanBox(B.terracotta, -388.62, -388.26, F + sy, F + sy + 0.22, -42.35, -41.60);
  }
  addSpanBox(collSolid, -388.76, -388.18, F, F + 2.18, -43.85, -41.25);

  // Brass Floor Lamp & Potted Olive Tree in South Lounge Corners (clear of East window & doorway)
  addBox(B.bronzeDark, -384.32, F + 0.90, -37.02, 0.14, 1.76, 0.14);
  addBox(B.glowWarm, -384.32, F + 1.78, -37.02, 0.38, 0.32, 0.38);
  addPlant(-384.35, F, -44.00, 0.46, 0.48, 0.62, 0.78, true);

  // =========================================================================
  // 4. CENTRAL FOYER & DINING GALLERY (X[-394.02..-389.02], Z[-44.50..-36.50])
  // =========================================================================
  // Walnut Dining Table under North Window (Z[-43.35..-41.65], X[-392.45..-390.55])
  addSpanBox(B.warmTimber, -392.45, -390.55, F + 0.72, F + 0.78, -43.35, -41.65);
  for (const [lx, lz] of [
    [-392.35, -43.25],
    [-390.65, -43.25],
    [-392.35, -41.75],
    [-390.65, -41.75],
  ]) {
    addBox(B.bronzeDark, lx, F + 0.36, lz, 0.08, 0.72, 0.08);
  }
  // 4 Dining Chairs
  for (const cz of [-42.90, -42.10]) {
    addBox(B.sandBoucle, -392.85, F + 0.46, cz, 0.46, 0.08, 0.46);
    addBox(B.sandBoucle, -393.06, F + 0.72, cz, 0.08, 0.46, 0.44);
    addBox(B.sandBoucle, -390.15, F + 0.46, cz, 0.46, 0.08, 0.46);
    addBox(B.sandBoucle, -389.94, F + 0.72, cz, 0.08, 0.46, 0.44);
  }
  addSpanBox(collSolid, -393.12, -389.88, F, F + 0.96, -43.40, -41.60);

  // Mediterranean Entry Sideboard & Poster on East Divider Wall (X=-389.04, Z[-43.40..-41.40])
  addSpanBox(B.warmTimber, -389.56, -389.04, F + 0.02, F + 0.84, -43.40, -41.40);
  addAtlasPlane(signsB, -389.07, F + 1.68, -42.40, 0.95, 0.75, -Math.PI * 0.5, 1, 0);
  addSpanBox(collSolid, -389.60, -389.02, F, F + 0.90, -43.45, -41.35);

  // =========================================================================
  // 5. SOUTH-MID BISTRO KITCHEN (X[-397.52..-394.27], Z[-40.50..-36.50])
  // =========================================================================
  // South Under-Window Sink & Marble Counter (Z[-37.24..-36.52], X[-397.50..-395.25])
  addSpanBox(B.coastalBlue, -397.50, -395.25, F + 0.02, F + 0.86, -37.22, -36.52);
  addSpanBox(B.marbleWhite, -397.50, -395.22, F + 0.86, F + 0.92, -37.26, -36.52);
  addSpanBox(B.bronzeDark, -396.32, -395.55, F + 0.88, F + 0.94, -37.04, -36.68); // sink
  addSpanBox(B.brass, -395.98, -395.90, F + 0.92, F + 1.24, -36.68, -36.60); // faucet
  addBox(B.brass, -397.10, F + 1.08, -36.86, 0.34, 0.34, 0.34); // espresso bar

  // West Wall Induction Stove + Range Hood + Upper Cabinets (X[-397.50..-396.76], Z[-39.85..-37.22])
  addSpanBox(B.coastalBlue, -397.50, -396.78, F + 0.02, F + 0.86, -39.85, -37.22);
  addSpanBox(B.marbleWhite, -397.50, -396.74, F + 0.86, F + 0.92, -39.88, -37.22);
  addSpanBox(B.bronzeDark, -397.38, -396.86, F + 0.92, F + 0.95, -39.20, -38.20); // stove
  addSpanBox(B.bronzeDark, -397.48, -396.82, F + 1.85, F + 2.15, -39.30, -38.10); // hood
  addSpanBox(B.bronzeDark, -397.48, -397.10, F + 2.15, C - 0.05, -38.90, -38.50);
  addSpanBox(B.warmTimber, -397.50, -397.08, F + 1.78, F + 2.46, -37.98, -36.65);

  // Matte Bronze-Cream Double Fridge in SE Kitchen Corner (X[-395.15..-394.28], Z[-37.38..-36.52])
  addSpanBox(B.bronzeDark, -395.15, -394.28, F + 0.02, F + 2.12, -37.38, -36.52);
  addSpanBox(B.brass, -394.74, -394.70, F + 0.14, F + 2.02, -37.41, -37.38);
  addSpanBox(collSolid, -397.52, -395.22, F, F + 1.00, -37.28, -36.50);
  addSpanBox(collSolid, -397.52, -396.72, F, F + 1.00, -39.90, -37.22);
  addSpanBox(collSolid, -395.18, -394.26, F, F + 2.14, -37.42, -36.50);

  // =========================================================================
  // 6. WEST MASTER COASTAL SUITE (X[-401.77..-397.77], Z[-44.50..-40.38])
  // =========================================================================
  // Coastal Blue North Accent Wall
  addSpanBox(B.coastalBlue, -401.74, -397.80, F + 0.02, C - 0.14, -44.48, -44.40);
  // Platform King Bed facing South (Z[-44.36..-42.10], X[-400.90..-398.65])
  addSpanBox(B.warmTimber, -400.90, -398.65, F + 0.04, F + 0.34, -44.36, -42.10);
  addSpanBox(B.sandBoucle, -401.05, -398.50, F + 0.34, F + 1.24, -44.42, -44.28);
  addSpanBox(B.marbleWhite, -400.82, -398.73, F + 0.34, F + 0.62, -44.26, -42.18);
  addSpanBox(B.coastalBlue, -400.84, -398.71, F + 0.56, F + 0.65, -43.05, -42.16);
  addSpanBox(B.sandBoucle, -400.68, -399.92, F + 0.62, F + 0.76, -44.14, -43.68);
  addSpanBox(B.sandBoucle, -399.64, -398.88, F + 0.62, F + 0.76, -44.14, -43.68);
  addSpanBox(collSolid, -400.95, -398.60, F, F + 0.85, -44.42, -42.06);

  // Nightstands + Brass Lamps
  for (const nx of [-401.40, -398.18]) {
    addBox(B.warmTimber, nx, F + 0.28, -44.08, 0.52, 0.52, 0.48);
    addBox(B.brass, nx, F + 0.64, -44.08, 0.14, 0.20, 0.14);
    addBox(B.glowWarm, nx, F + 0.82, -44.08, 0.26, 0.22, 0.26);
    addSpanBox(collSolid, nx - 0.28, nx + 0.28, F, F + 0.90, -44.36, -43.80);
  }

  // Coastal Studio Desk along West Wall (X[-401.74..-401.02], Z[-42.15..-40.80])
  addSpanBox(B.warmTimber, -401.74, -401.02, F + 0.72, F + 0.78, -42.15, -40.80);
  addSpanBox(B.bronzeDark, -401.70, -401.08, F + 0.02, F + 0.72, -42.10, -42.02);
  addSpanBox(B.bronzeDark, -401.70, -401.08, F + 0.02, F + 0.72, -40.94, -40.86);
  addBox(B.bronzeDark, -401.55, F + 1.06, -41.48, 0.06, 0.46, 0.78);
  addAtlasPlane(signsB, -401.50, F + 1.06, -41.48, 0.72, 0.40, Math.PI * 0.5, 1, 1);
  addBox(B.coastalBlue, -400.64, F + 0.46, -41.48, 0.48, 0.08, 0.48);
  addBox(B.coastalBlue, -400.41, F + 0.74, -41.48, 0.08, 0.50, 0.46);
  addSpanBox(collSolid, -401.76, -400.34, F, F + 1.15, -42.20, -40.76);

  // =========================================================================
  // 7. SW ENSUITE MEDITERRANEAN SPA BATH (X[-401.77..-397.77], Z[-40.22..-36.50])
  // =========================================================================
  // Walk-In Glass Rain Shower (SW Corner X[-401.75..-400.35], Z[-38.30..-36.52])
  addSpanBox(B.marbleWhite, -401.75, -400.35, F + 0.018, F + 0.08, -38.30, -36.52);
  addSpanBox(B.glass, -400.39, -400.35, F + 0.08, F + 2.20, -37.75, -36.52);
  addSpanBox(B.bronzeDark, -400.42, -400.32, F + 0.08, F + 2.22, -37.79, -37.73);
  addSpanBox(B.brass, -401.75, -401.28, F + 2.02, F + 2.18, -37.45, -37.35);
  addSpanBox(collSolid, -400.44, -400.30, F, F + 2.20, -37.80, -36.52);

  // Vanity & Lit Mirror (West wall X[-401.75..-401.04], Z[-40.05..-38.55])
  addSpanBox(B.warmTimber, -401.75, -401.06, F + 0.44, F + 0.86, -40.05, -38.55);
  addSpanBox(B.marbleWhite, -401.75, -401.02, F + 0.86, F + 0.92, -40.08, -38.52);
  addSpanBox(B.glowWarm, -401.75, -401.67, F + 1.15, F + 2.08, -39.92, -38.68);
  addSpanBox(B.glass, -401.67, -401.63, F + 1.21, F + 2.02, -39.86, -38.74);
  addSpanBox(collSolid, -401.76, -401.00, F, F + 1.10, -40.10, -38.50);

  // Modern Toilet (East wall of bath X[-398.55..-397.80], Z[-37.45..-36.65])
  addSpanBox(B.marbleWhite, -398.52, -397.82, F + 0.02, F + 0.44, -37.40, -36.70);
  addSpanBox(B.marbleWhite, -398.12, -397.79, F + 0.44, F + 0.88, -37.48, -36.62);
  addSpanBox(collSolid, -398.56, -397.78, F, F + 0.95, -37.50, -36.60);

  if (collSolid.vCount > 0 && collider) {
    collider.addBatchGeometry(new Float32Array(collSolid.pos), new Uint32Array(collSolid.idx));
  }
  for (const fb of [B.walnutFloor, B.limestone, B.terracottaTile]) {
    if (fb.vCount > 0 && surfaceIndex) {
      surfaceIndex.addBatchGeometry(new Float32Array(fb.pos), new Uint32Array(fb.idx));
    }
  }

  let glassMesh = null;
  for (const [key, builder] of Object.entries(B)) {
    const geo = finalizeBuilder(builder);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, materials[key]);
    mesh.name = `Casa5_${key}`;
    mesh.castShadow = key !== 'walnutFloor' && key !== 'limestone' && key !== 'terracottaTile' && key !== 'glass';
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
    signsMesh.name = 'Casa5_Atlas';
    group.add(signsMesh);
  }

  if (cullableBuildings) {
    cullableBuildings.push({ mesh: group, cx: -392.77, cz: -40.5, radius: 22 });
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
        isGlass ? materials.bronzeDark : materials.warmTimber
      );
      frame.position.set(sign * leafW * 0.5, doorH * 0.5, 0);
      const pane = isGlass
        ? new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.16, doorH - 0.24, 0.024), materials.glass)
        : new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.14, doorH - 0.14, 0.042), materials.walnutFloor);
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

  addDoor('front', 'Puerta Principal (Casa #5)', 'z', -36.375, -391.77, -389.52, true, true);
  addDoor('lounge', 'Puerta Sala (Casa #5)', 'x', -388.895, -39.25, -37.00, true, true);
  addDoor('kitchen', 'Puerta Cocina (Casa #5)', 'z', -40.625, -397.02, -394.77, true, true);
  addDoor('suite', 'Puerta Suite (Casa #5)', 'x', -397.645, -43.50, -41.25, true, true);
  addDoor('bath', 'Puerta Baño (Casa #5)', 'z', -40.30, -399.50, -398.30, false, false);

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

    const dxC = playerPos.x + 392.77;
    const dzC = playerPos.z + 40.5;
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
      ax: -388.5,
      ay: C - 0.55,
      az: -40.5,
      colorA: 0xffe5b8,
      intensityA: boost * fade,
      distA: 15,
      decayA: 1.45,
      hasB: true,
      bx: -398.5,
      by: C - 0.55,
      bz: -40.5,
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
    cx: -392.77,
    cz: -40.5,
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
