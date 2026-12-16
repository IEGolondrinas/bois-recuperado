import * as THREE from 'three';
import {
  freezeStaticSubtree,
  getSharedGlassMaterials,
  getSharedStandardMaterial,
} from './renderOpt.js';

// Remodeled Casa #3 — "Loft Industrial #03" (House_1 in chunk [0,1] · Trailers / South of Casa #1):
// Exterior shell: X in [-416.14, -407.64], Z in [-58.12, -39.62], Floor Y = 4.62, Ceiling Y = 8.12.
// Interior clear: X in [-415.89, -407.89], Z in [-57.87, -39.87].
const FLOOR_Y = 4.62;
const CEIL_Y = 8.12;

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

function createSmokedOakTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c402c';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#684932', '#553a27', '#61432d', '#4c3322'];
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const off = (r % 2) * 64;
    for (let col = -1; col < 3; col++) {
      ctx.fillStyle = tones[(r * 7 + col + 4) % tones.length];
      ctx.fillRect(col * 128 + off, y, 128, 32);
      ctx.strokeStyle = 'rgba(22, 12, 6, 0.50)';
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

function createConcreteTileTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6c7075';
  ctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = ((x + y) / step) % 2 === 0 ? '#787d82' : '#686c71';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }
  ctx.strokeStyle = '#4c5055';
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

function createBrickTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b4aba0'; // mortar
  ctx.fillRect(0, 0, 256, 256);
  const bricks = ['#8f4332', '#7d3829', '#9c4c39', '#703124'];
  const rowH = 32;
  const colW = 64;
  for (let r = 0; r < 8; r++) {
    const off = (r % 2) * (colW * 0.5);
    for (let col = -1; col < 5; col++) {
      ctx.fillStyle = bricks[(r * 5 + col + 8) % bricks.length];
      ctx.fillRect(col * colW + off + 3, r * rowH + 3, colW - 6, rowH - 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCasa3Atlas(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181412';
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

  // (0,0) Loft Lounge Cinema Screen
  cell(0, 0, () => {
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#2a1610');
    g.addColorStop(0.55, '#7c3923');
    g.addColorStop(1, '#e6a657');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#ffd984';
    ctx.beginPath();
    ctx.arc(128, 128, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e1614';
    ctx.beginPath();
    ctx.arc(128, 128, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5e6';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText('LOFT VINYL PLAYER', 22, 32);
  });

  // (1,0) Vintage Industrial Poster
  cell(1, 0, () => {
    ctx.fillStyle = '#ede3d4';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#1d1e22';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);
    ctx.fillStyle = '#a84730';
    ctx.fillRect(36, 36, 184, 118);
    ctx.fillStyle = '#1d1e22';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOIS LOFT', 128, 194);
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('TRAILERS DISTRICT', 128, 222);
  });

  // (0,1) Address Plaque "LOFT #03"
  cell(0, 1, () => {
    ctx.fillStyle = '#1b1817';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#d99a4e';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 24, 228, 208);
    ctx.fillStyle = '#d99a4e';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LOFT STUDIO', 128, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.fillText('#03', 128, 178);
  });

  // (1,1) Drafting Studio Screen
  cell(1, 1, () => {
    ctx.fillStyle = '#101822';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#2d4a6b';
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
    ctx.strokeStyle = '#6fe3ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(42, 62, 172, 128);
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText('ARCH CAD · 03', 44, 42);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCasa3Remodel(renderer, collider, surfaceIndex, cullableBuildings, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group();
  group.name = 'Casa #3 Remodelada (Loft Industrial)';

  const oakTex = createSmokedOakTexture(maxAniso);
  const concreteTex = createConcreteTileTexture(maxAniso);
  const brickTex = createBrickTexture(maxAniso);
  const atlasTex = createCasa3Atlas(maxAniso);
  const { glass: sharedGlass, ecoGlass: sharedEcoGlass } = getSharedGlassMaterials();

  const materials = {
    smokedOak: getSharedStandardMaterial('casa3_smokedOak', { map: oakTex, roughness: 0.54, metalness: 0.04 }),
    concreteTile: getSharedStandardMaterial('casa3_concreteTile', { map: concreteTex, roughness: 0.44, metalness: 0.08 }),
    brickWall: getSharedStandardMaterial('casa3_brickWall', { map: brickTex, roughness: 0.86, metalness: 0.02 }),
    rusticWood: getSharedStandardMaterial('casa3_rusticWood', { color: 0x7c5030, roughness: 0.58, metalness: 0.04 }),
    plasterWarm: getSharedStandardMaterial('casa3_plasterWarm', { color: 0xe6e0d5, roughness: 0.86, metalness: 0.02 }),
    blackSteel: getSharedStandardMaterial('casa3_blackSteel', { color: 0x1b1e24, roughness: 0.36, metalness: 0.82 }),
    brass: getSharedStandardMaterial('casa3_brass', { color: 0xd9a14e, roughness: 0.24, metalness: 0.88 }),
    steel: getSharedStandardMaterial('casa3_steel', { color: 0xc5ced6, roughness: 0.22, metalness: 0.88 }),
    stoneWhite: getSharedStandardMaterial('casa3_stoneWhite', { color: 0xf2f0eb, roughness: 0.24, metalness: 0.05 }),
    cognacLeather: getSharedStandardMaterial('casa3_cognacLeather', { color: 0x9c5530, roughness: 0.62, metalness: 0.05 }),
    charcoalFabric: getSharedStandardMaterial('casa3_charcoalFabric', { color: 0x2f353d, roughness: 0.90, metalness: 0.02 }),
    linenBed: getSharedStandardMaterial('casa3_linenBed', { color: 0xe8e2d8, roughness: 0.92, metalness: 0.01 }),
    foliage: getSharedStandardMaterial('casa3_foliage', { color: 0x367d49, roughness: 0.72, metalness: 0.03 }),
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
    smokedOak: createBuilder(),
    concreteTile: createBuilder(),
    brickWall: createBuilder(),
    rusticWood: createBuilder(),
    plasterWarm: createBuilder(),
    blackSteel: createBuilder(),
    brass: createBuilder(),
    steel: createBuilder(),
    stoneWhite: createBuilder(),
    cognacLeather: createBuilder(),
    charcoalFabric: createBuilder(),
    linenBed: createBuilder(),
    foliage: createBuilder(),
    glowWarm: createBuilder(),
    glass: createBuilder(),
  };
  const collSolid = createBuilder();
  const signsB = createBuilder();

  const F = FLOOR_Y;
  const C = CEIL_Y;

  // =========================================================================
  // 1. ALL 6 EXTERIOR WINDOWS & WEST INDUSTRIAL PORCH DECK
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
    placeBox(B.blackSteel, s0 + 0.035, midY, 0.07, h, 0.25);
    placeBox(B.blackSteel, s1 - 0.035, midY, 0.07, h, 0.25);
    placeBox(B.blackSteel, midS, y1 - 0.035, span, 0.07, 0.25);
    placeBox(B.rusticWood, midS, y0 + 0.03, span + 0.06, 0.06, 0.30);
    // Industrial loft grid mullions (1 vertical + 1 horizontal)
    placeBox(B.blackSteel, midS, midY, 0.05, h - 0.08, 0.14);
    placeBox(B.blackSteel, midS, midY + 0.18, span - 0.10, 0.04, 0.12);
    placeBox(B.glass, midS - span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(B.glass, midS + span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(collSolid, midS, midY, span, h, 0.18);
  };

  // All 6 exterior window openings of Casa #3
  addWindow('x', -416.015, -56.37, -54.37, 5.62, 7.62); // West N bedroom window
  addWindow('x', -416.015, -53.00, -51.00, 5.62, 7.62); // West mid bedroom window
  addWindow('x', -407.765, -47.99, -45.99, 5.62, 7.62); // East kitchen window
  addWindow('x', -407.765, -43.37, -41.37, 5.62, 7.62); // East lounge window
  addWindow('z', -39.745, -414.89, -412.89, 5.62, 7.62); // South lounge W window
  addWindow('z', -39.745, -410.89, -408.89, 5.62, 7.62); // South lounge E window

  // West Front Door Frame (X = -416.015, Z[-47.87..-45.62])
  addSpanBox(B.blackSteel, -416.14, -415.89, F, 7.12, -47.87, -47.79);
  addSpanBox(B.blackSteel, -416.14, -415.89, F, 7.12, -45.70, -45.62);
  addSpanBox(B.blackSteel, -416.14, -415.89, 7.04, 7.12, -47.87, -45.62);

  // Exterior West Steel & Concrete Front Porch (X[-418.20..-416.14], Z[-49.30..-44.20])
  addSpanBox(B.concreteTile, -418.15, -416.14, 4.46, F + 0.015, -49.25, -44.25);
  addSpanBox(B.stoneWhite, -418.70, -418.15, 4.46, 4.56, -47.85, -45.65); // step
  for (const pz of [-49.10, -44.40]) {
    addSpanBox(B.blackSteel, -418.06, -417.92, 4.50, 7.18, pz - 0.07, pz + 0.07);
    addSpanBox(collSolid, -418.10, -417.88, 4.50, 7.18, pz - 0.10, pz + 0.10);
  }
  addSpanBox(B.blackSteel, -418.24, -416.14, 7.18, 7.30, -49.35, -44.15);
  for (let bz = -49.15; bz <= -44.35; bz += 0.68) {
    addSpanBox(B.rusticWood, -418.20, -416.14, 7.30, 7.40, bz - 0.04, bz + 0.04);
  }
  // Edison Wall Sconces & Address Plaque
  addBox(B.glowWarm, -416.18, 6.72, -48.20, 0.08, 0.34, 0.18);
  addBox(B.glowWarm, -416.18, 6.72, -45.28, 0.08, 0.34, 0.18);
  addAtlasPlane(signsB, -416.18, 6.24, -48.25, 0.44, 0.44, -Math.PI * 0.5, 0, 1);

  // Porch Bistro Bench & Planters
  addSpanBox(B.rusticWood, -417.75, -417.25, F + 0.38, F + 0.44, -48.95, -48.00);
  addSpanBox(B.blackSteel, -417.72, -417.28, F, F + 0.38, -48.90, -48.82);
  addSpanBox(B.blackSteel, -417.72, -417.28, F, F + 0.38, -48.10, -48.02);
  addSpanBox(collSolid, -417.78, -417.22, F, F + 0.50, -48.98, -47.98);
  for (const [px, pz] of [[-417.60, -44.80], [-416.50, -49.65], [-416.50, -43.85]]) {
    addBox(B.blackSteel, px, F + 0.24, pz, 0.46, 0.48, 0.46);
    addBox(B.foliage, px, F + 0.72, pz, 0.56, 0.62, 0.56);
    addSpanBox(collSolid, px - 0.26, px + 0.26, F, F + 1.0, pz - 0.26, pz + 0.26);
  }

  // =========================================================================
  // 2. FLOORING, STEEL RAFTERS & BATHROOM PARTITION
  // =========================================================================
  addSpanBox(B.smokedOak, -415.87, -407.91, F - 0.01, F + 0.016, -44.85, -39.89); // South Lounge
  addSpanBox(B.smokedOak, -415.87, -412.66, F - 0.01, F + 0.016, -49.10, -45.14); // Entry Hall
  addSpanBox(B.smokedOak, -415.87, -411.00, F - 0.01, F + 0.016, -57.85, -49.10); // North Loft Bedroom
  addSpanBox(B.concreteTile, -412.37, -407.91, F - 0.01, F + 0.018, -48.85, -45.14); // Bistro Kitchen
  addSpanBox(B.concreteTile, -410.96, -407.91, F - 0.01, F + 0.018, -57.85, -49.10); // Loft Bathroom

  // Industrial Steel Ceiling Beams + Linear Warm Pendant Strips
  for (let cz = -56.4; cz <= -40.8; cz += 2.6) {
    addSpanBox(B.blackSteel, -415.87, -407.91, C - 0.16, C - 0.02, cz - 0.07, cz + 0.07);
  }
  for (const [lx, lz] of [
    [-411.9, -42.4],
    [-410.1, -47.0],
    [-414.2, -47.0],
    [-413.5, -53.5],
    [-409.4, -53.5],
  ]) {
    addBox(B.blackSteel, lx, C - 0.05, lz, 0.92, 0.05, 0.92);
    addBox(B.glowWarm, lx, C - 0.08, lz, 0.78, 0.03, 0.78);
  }

  // Bathroom Partition Wall (X = -410.98, Z[-57.87..-49.12], doorway Z[-51.60..-50.40])
  addSpanBox(B.plasterWarm, -411.06, -410.90, F, C, -57.87, -51.60);
  addSpanBox(B.plasterWarm, -411.06, -410.90, F, C, -50.40, -49.12);
  addSpanBox(B.plasterWarm, -411.06, -410.90, F + 2.25, C, -51.60, -50.40);
  addSpanBox(collSolid, -411.08, -410.88, F, C, -57.87, -51.60);
  addSpanBox(collSolid, -411.08, -410.88, F, C, -50.40, -49.12);

  // =========================================================================
  // 3. SOUTH LOFT LIVING & VINYL LOUNGE (X[-415.89..-407.89], Z[-44.87..-39.87])
  // =========================================================================
  // Exposed Brick Feature Wall along North Living Wall (X[-412.60..-408.30], Z=-44.84)
  addSpanBox(B.brickWall, -412.60, -408.30, F + 0.02, C - 0.16, -44.86, -44.76);
  // Media Credenza + 65" Screen + Turntable Facing South
  addSpanBox(B.rusticWood, -411.95, -409.05, F + 0.02, F + 0.56, -44.74, -44.18);
  addSpanBox(B.blackSteel, -411.45, -409.55, F + 0.72, F + 1.80, -44.74, -44.66);
  addAtlasPlane(signsB, -410.50, F + 1.26, -44.64, 1.80, 0.98, 0, 0, 0);
  addBox(B.blackSteel, -409.42, F + 0.62, -44.45, 0.44, 0.10, 0.36); // turntable deck
  addSpanBox(collSolid, -412.00, -409.00, F, F + 0.66, -44.78, -44.14);

  // Cognac Leather L-Sectional Sofa + Rug + Iron Coffee Table
  addSpanBox(B.charcoalFabric, -412.60, -409.10, F + 0.016, F + 0.032, -43.80, -40.75);
  addSpanBox(B.cognacLeather, -412.15, -409.35, F + 0.10, F + 0.44, -41.55, -40.55);
  addSpanBox(B.cognacLeather, -412.15, -409.35, F + 0.44, F + 0.86, -40.80, -40.55);
  addSpanBox(B.cognacLeather, -412.15, -411.25, F + 0.10, F + 0.44, -42.75, -41.55);
  addSpanBox(B.linenBed, -411.85, -411.40, F + 0.44, F + 0.62, -41.02, -40.75);
  addSpanBox(B.linenBed, -410.10, -409.65, F + 0.44, F + 0.62, -41.02, -40.75);
  addSpanBox(collSolid, -412.20, -409.30, F, F + 0.90, -42.80, -40.50);

  // Industrial Iron & Wood Coffee Table
  addSpanBox(B.rusticWood, -410.95, -409.70, F + 0.34, F + 0.40, -42.95, -42.15);
  addSpanBox(B.blackSteel, -410.90, -409.75, F + 0.03, F + 0.34, -42.90, -42.20);
  addSpanBox(collSolid, -411.00, -409.65, F, F + 0.45, -43.00, -42.10);

  // Matte-Black Steel Bookshelf (West wall Z[-43.80..-41.40], clear of doorway Z=-45.0)
  addSpanBox(B.blackSteel, -415.84, -415.32, F + 0.02, F + 2.18, -43.80, -41.40);
  for (let sy = 0.55; sy <= 1.75; sy += 0.40) {
    addSpanBox(B.rusticWood, -415.80, -415.34, F + sy - 0.04, F + sy, -43.76, -41.44);
    addSpanBox(B.cognacLeather, -415.72, -415.36, F + sy, F + sy + 0.24, -43.50, -42.75);
    addSpanBox(B.linenBed, -415.72, -415.36, F + sy, F + sy + 0.26, -42.40, -41.65);
  }
  addSpanBox(collSolid, -415.88, -415.28, F, F + 2.20, -43.85, -41.35);
  addAtlasPlane(signsB, -415.84, F + 1.65, -40.80, 0.95, 0.72, Math.PI * 0.5, 1, 0);

  // Brass Floor Lamp & Fiddle-Leaf Fig
  addBox(B.blackSteel, -415.35, F + 0.90, -40.40, 0.14, 1.76, 0.14);
  addBox(B.glowWarm, -415.35, F + 1.78, -40.40, 0.38, 0.32, 0.38);
  addBox(B.blackSteel, -408.40, F + 0.26, -40.45, 0.44, 0.50, 0.44);
  addBox(B.foliage, -408.40, F + 0.84, -40.45, 0.56, 0.74, 0.56);
  addSpanBox(collSolid, -408.65, -408.15, F, F + 1.2, -40.70, -40.20);

  // =========================================================================
  // 4. EAST INDUSTRIAL BISTRO KITCHEN (X[-412.4..-407.9], Z[-48.87..-45.12])
  // =========================================================================
  // Brick Backsplash + North Counter + Matte Black Fridge
  addSpanBox(B.brickWall, -411.40, -407.92, F + 0.92, F + 1.78, -48.86, -48.80);
  addSpanBox(B.blackSteel, -411.40, -407.92, F + 0.02, F + 0.86, -48.86, -48.16);
  addSpanBox(B.stoneWhite, -411.44, -407.90, F + 0.86, F + 0.92, -48.86, -48.12);
  addSpanBox(B.blackSteel, -410.45, -409.45, F + 0.92, F + 0.95, -48.74, -48.24); // stove
  addSpanBox(B.blackSteel, -410.55, -409.35, F + 1.85, F + 2.15, -48.84, -48.20); // hood
  addSpanBox(B.blackSteel, -410.15, -409.75, F + 2.15, C - 0.05, -48.84, -48.46);
  addSpanBox(B.rusticWood, -409.25, -407.92, F + 1.78, F + 2.48, -48.86, -48.44);
  // Matte-Black Double Fridge
  addSpanBox(B.blackSteel, -412.28, -411.46, F + 0.02, F + 2.12, -48.86, -48.12);
  addSpanBox(B.brass, -411.89, -411.85, F + 0.14, F + 2.02, -48.12, -48.09);
  // East Under-Window Sink & Espresso Bar
  addSpanBox(B.blackSteel, -408.62, -407.90, F + 0.02, F + 0.86, -48.16, -45.38);
  addSpanBox(B.stoneWhite, -408.66, -407.90, F + 0.86, F + 0.92, -48.16, -45.34);
  addSpanBox(B.steel, -408.42, -408.04, F + 0.88, F + 0.94, -47.32, -46.62); // sink
  addSpanBox(B.brass, -408.10, -408.02, F + 0.92, F + 1.24, -47.00, -46.92); // tap
  addBox(B.steel, -408.32, F + 1.08, -45.75, 0.34, 0.34, 0.34); // espresso machine
  addSpanBox(collSolid, -412.30, -407.90, F, F + 2.15, -48.86, -48.10);
  addSpanBox(collSolid, -408.68, -407.90, F, F + 1.00, -48.16, -45.34);

  // =========================================================================
  // 5. NORTH MASTER LOFT BEDROOM (X[-415.89..-411.08], Z[-57.87..-49.12])
  // =========================================================================
  // Exposed Brick North Accent Wall
  addSpanBox(B.brickWall, -415.86, -411.10, F + 0.02, C - 0.16, -57.86, -57.78);
  // Platform King Bed
  addSpanBox(B.rusticWood, -414.55, -412.45, F + 0.04, F + 0.34, -57.72, -55.42);
  addSpanBox(B.cognacLeather, -414.70, -412.30, F + 0.34, F + 1.25, -57.76, -57.62);
  addSpanBox(B.linenBed, -414.48, -412.52, F + 0.34, F + 0.62, -57.60, -55.50);
  addSpanBox(B.cognacLeather, -414.50, -412.50, F + 0.56, F + 0.65, -56.38, -55.48);
  addSpanBox(B.stoneWhite, -414.32, -413.58, F + 0.62, F + 0.76, -57.50, -57.02);
  addSpanBox(B.stoneWhite, -413.42, -412.68, F + 0.62, F + 0.76, -57.50, -57.02);
  addSpanBox(collSolid, -414.60, -412.40, F, F + 0.85, -57.78, -55.38);

  // Nightstands + Brass Lamps
  for (const nx of [-415.12, -411.88]) {
    addBox(B.rusticWood, nx, F + 0.28, -57.40, 0.56, 0.52, 0.48);
    addBox(B.brass, nx, F + 0.64, -57.40, 0.14, 0.20, 0.14);
    addBox(B.glowWarm, nx, F + 0.82, -57.40, 0.26, 0.22, 0.26);
    addSpanBox(collSolid, nx - 0.30, nx + 0.30, F, F + 0.90, -57.68, -57.12);
  }

  // Architect's CAD Desk between West Windows (Z[-54.35..-53.05])
  addSpanBox(B.rusticWood, -415.85, -415.12, F + 0.72, F + 0.78, -54.35, -53.05);
  addSpanBox(B.blackSteel, -415.80, -415.18, F + 0.02, F + 0.72, -54.30, -54.22);
  addSpanBox(B.blackSteel, -415.80, -415.18, F + 0.02, F + 0.72, -53.18, -53.10);
  addBox(B.blackSteel, -415.65, F + 1.06, -53.70, 0.06, 0.46, 0.78);
  addAtlasPlane(signsB, -415.60, F + 1.06, -53.70, 0.72, 0.40, Math.PI * 0.5, 1, 1);
  addBox(B.cognacLeather, -414.75, F + 0.46, -53.70, 0.48, 0.08, 0.48);
  addBox(B.cognacLeather, -414.52, F + 0.74, -53.70, 0.08, 0.50, 0.46);
  addSpanBox(collSolid, -415.88, -414.46, F, F + 1.15, -54.40, -53.00);

  // Industrial Steel & Wood Wardrobe (West wall Z[-50.85..-49.05])
  addSpanBox(B.rusticWood, -415.85, -415.15, F + 0.02, F + 2.25, -50.85, -49.05);
  addSpanBox(B.brass, -415.15, -415.12, F + 0.90, F + 1.45, -50.00, -49.94);
  addSpanBox(collSolid, -415.88, -415.12, F, F + 2.25, -50.88, -49.02);

  // =========================================================================
  // 6. NE LOFT BATHROOM (X[-410.90..-407.89], Z[-57.87..-49.12])
  // =========================================================================
  // Black-Framed Industrial Glass Shower (NE Corner X[-409.60..-407.90], Z[-57.85..-55.98])
  addSpanBox(B.stoneWhite, -409.65, -407.90, F + 0.018, F + 0.08, -57.85, -55.98);
  addSpanBox(B.glass, -409.62, -409.58, F + 0.08, F + 2.20, -57.85, -56.58);
  addSpanBox(B.blackSteel, -409.65, -409.55, F + 0.08, F + 2.22, -56.62, -56.56);
  addSpanBox(B.brass, -408.85, -408.75, F + 2.02, F + 2.18, -57.85, -57.38);
  addSpanBox(collSolid, -409.66, -409.54, F, F + 2.20, -57.85, -56.54);

  // Vanity & Lit Mirror (East wall Z[-54.78..-52.92])
  addSpanBox(B.rusticWood, -408.58, -407.90, F + 0.44, F + 0.86, -54.82, -52.92);
  addSpanBox(B.stoneWhite, -408.62, -407.90, F + 0.86, F + 0.92, -54.85, -52.88);
  addSpanBox(B.glowWarm, -407.98, -407.90, F + 1.15, F + 2.08, -54.62, -53.12);
  addSpanBox(B.glass, -408.01, -407.97, F + 1.21, F + 2.02, -54.56, -53.18);
  addSpanBox(collSolid, -408.65, -407.90, F, F + 1.10, -54.88, -52.86);

  // Modern Toilet (East wall Z[-52.10..-51.20])
  addSpanBox(B.stoneWhite, -408.65, -407.93, F + 0.02, F + 0.44, -52.05, -51.35);
  addSpanBox(B.stoneWhite, -408.24, -407.91, F + 0.44, F + 0.88, -52.12, -51.28);
  addSpanBox(collSolid, -408.68, -407.90, F, F + 0.95, -52.15, -51.25);

  if (collSolid.vCount > 0 && collider) {
    collider.addBatchGeometry(new Float32Array(collSolid.pos), new Uint32Array(collSolid.idx));
  }
  for (const fb of [B.smokedOak, B.concreteTile]) {
    if (fb.vCount > 0 && surfaceIndex) {
      surfaceIndex.addBatchGeometry(new Float32Array(fb.pos), new Uint32Array(fb.idx));
    }
  }

  let glassMesh = null;
  for (const [key, builder] of Object.entries(B)) {
    const geo = finalizeBuilder(builder);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, materials[key]);
    mesh.name = `Casa3_${key}`;
    mesh.castShadow = key !== 'smokedOak' && key !== 'concreteTile' && key !== 'glass';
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
    signsMesh.name = 'Casa3_Atlas';
    group.add(signsMesh);
  }

  if (cullableBuildings) {
    cullableBuildings.push({ mesh: group, cx: -411.9, cz: -48.8, radius: 18 });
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
        isGlass ? materials.blackSteel : materials.rusticWood
      );
      frame.position.set(sign * leafW * 0.5, doorH * 0.5, 0);
      const pane = isGlass
        ? new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.16, doorH - 0.24, 0.024), materials.glass)
        : new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.14, doorH - 0.14, 0.042), materials.smokedOak);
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

  addDoor('front', 'Puerta Principal (Casa #3)', 'x', -416.015, -47.87, -45.62, true, true);
  addDoor('living', 'Puerta Sala (Casa #3)', 'z', -44.995, -415.39, -413.14, true, true);
  addDoor('kitchen', 'Puerta Cocina (Casa #3)', 'x', -412.515, -48.37, -46.12, true, true);
  addDoor('bath', 'Puerta Baño (Casa #3)', 'x', -410.98, -51.60, -50.40, false, false);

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

    const dxC = playerPos.x + 411.9;
    const dzC = playerPos.z + 48.8;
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
      ax: -411.8,
      ay: C - 0.55,
      az: -42.5,
      colorA: 0xffdfb0,
      intensityA: boost * fade,
      distA: 14,
      decayA: 1.45,
      hasB: true,
      bx: -412.6,
      by: C - 0.55,
      bz: -53.5,
      colorB: 0xffe4bc,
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
    cx: -411.9,
    cz: -48.8,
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
