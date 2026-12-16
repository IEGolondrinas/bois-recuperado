import * as THREE from 'three';
import {
  freezeStaticSubtree,
  getSharedGlassMaterials,
  getSharedStandardMaterial,
} from './renderOpt.js';

// BoisMarket & Bistro Remodel inside Downtown Fastfood (chunk [2,2]):
// Bounds: X in [60.40, 92.70], Z in [9.89, 27.73], Floor Y = 4.57, Ceiling Y = 7.98.
const STORE_FLOOR_Y = 4.57;
const STORE_CEIL_Y = 7.98;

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

function addAtlasPlane(b, x, y, z, w, h, ry, cellCol, cellRow, cols = 4, rows = 4) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const pad = 0.008;
  const u0 = cellCol / cols + pad;
  const u1 = (cellCol + 1) / cols - pad;
  const v1 = 1 - cellRow / rows - pad;
  const v0 = 1 - (cellRow + 1) / rows + pad;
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

function createTerrazzoFloorTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e2e5ea';
  ctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const alt = ((x + y) / step) % 2 === 0;
      ctx.fillStyle = alt ? '#e7eaef' : '#dadfe6';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }
  let seed = 3191;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const specks = ['#8a95a3', '#c49d76', '#616e7c', '#ffffff'];
  for (let i = 0; i < 360; i++) {
    ctx.fillStyle = specks[i % specks.length];
    ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  ctx.strokeStyle = '#aeb6c2';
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

function createCafeWoodTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9c6e44';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#a8794d', '#8f633b', '#9f7247', '#865b35'];
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const off = (r % 2) * 64;
    for (let col = -1; col < 3; col++) {
      ctx.fillStyle = tones[(r * 3 + col + 4) % tones.length];
      ctx.fillRect(col * 128 + off, y, 128, 32);
      ctx.strokeStyle = 'rgba(42, 24, 10, 0.42)';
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

function createStoreSignAtlas(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#11161f';
  ctx.fillRect(0, 0, 1024, 1024);

  const cell = (col, row, drawFn) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(col * 256, row * 256, 256, 256);
    ctx.clip();
    ctx.translate(col * 256, row * 256);
    drawFn();
    ctx.restore();
  };

  // (0,0) Main Marquee Left Half ("BOIS")
  cell(0, 0, () => {
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#0f2744');
    g.addColorStop(1, '#183d6b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#ffd24a';
    ctx.fillRect(0, 14, 256, 14);
    ctx.fillStyle = '#e53935';
    ctx.fillRect(0, 228, 256, 14);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 76px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('BOIS', 246, 128);
    ctx.fillStyle = '#8ad4ff';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText('SUPERMERCADO', 244, 184);
  });

  // (1,0) Main Marquee Right Half ("MARKET")
  cell(1, 0, () => {
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#183d6b');
    g.addColorStop(1, '#0f2744');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#ffd24a';
    ctx.fillRect(0, 14, 256, 14);
    ctx.fillStyle = '#e53935';
    ctx.fillRect(0, 228, 256, 14);
    ctx.fillStyle = '#ffd24a';
    ctx.font = '900 60px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('MART', 10, 128);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText('& BISTRÓ · 24H', 12, 184);
  });

  // (2,0) Neon ABIERTO 24H Window Sign
  cell(2, 0, () => {
    ctx.fillStyle = '#0c111a';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#3ef0a8';
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 28, 224, 200);
    ctx.strokeStyle = '#ff4b6b';
    ctx.lineWidth = 5;
    ctx.strokeRect(28, 40, 200, 176);
    ctx.fillStyle = '#ff6384';
    ctx.font = '900 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ABIERTO', 128, 122);
    ctx.fillStyle = '#5cffbf';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText('24 HRS', 128, 182);
  });

  // (3,0) Hanging Menu Board 1: Burgers & Combos
  cell(3, 0, () => {
    ctx.fillStyle = '#191c22';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#e53935';
    ctx.fillRect(0, 0, 256, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COMBOS & GRILL', 128, 34);
    ctx.textAlign = 'left';
    const items = [
      ['Double Bois', '$7.50'],
      ['Crispy Chicken', '$6.90'],
      ['Papas XL', '$3.20'],
      ['Box Familiar', '$15.90'],
    ];
    items.forEach(([name, price], i) => {
      const y = 92 + i * 40;
      ctx.fillStyle = '#eceff4';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.fillText(name, 16, y);
      ctx.fillStyle = '#ffd24a';
      ctx.textAlign = 'right';
      ctx.fillText(price, 240, y);
      ctx.textAlign = 'left';
    });
  });

  // (0,1) Hanging Menu Board 2: Café & Repostería
  cell(0, 1, () => {
    ctx.fillStyle = '#1b1817';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#c8823c';
    ctx.fillRect(0, 0, 256, 50);
    ctx.fillStyle = '#fff5e4';
    ctx.font = '900 25px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CAFÉ & POSTRES', 128, 34);
    ctx.textAlign = 'left';
    const items = [
      ['Cappuccino', '$3.40'],
      ['Frappé Mocha', '$4.50'],
      ['Donut Glaseado', '$2.10'],
      ['Croissant', '$2.60'],
    ];
    items.forEach(([name, price], i) => {
      const y = 92 + i * 40;
      ctx.fillStyle = '#f5ece0';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.fillText(name, 16, y);
      ctx.fillStyle = '#ffbe6b';
      ctx.textAlign = 'right';
      ctx.fillText(price, 240, y);
      ctx.textAlign = 'left';
    });
  });

  // (1,1) Promo Window Poster: 2x1 BEBIDAS
  cell(1, 1, () => {
    ctx.fillStyle = '#0f3d75';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath();
    ctx.arc(128, 118, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d32f2f';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('2x1', 128, 134);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText('OFERTA HOY', 128, 34);
    ctx.fillText('BEBIDAS FRÍAS', 128, 228);
  });

  // (2,1) Promo Window Poster: CAFÉ RECIÉN MOLIDO
  cell(2, 1, () => {
    ctx.fillStyle = '#2d1c12';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#e6b267';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.fillStyle = '#f7e6cf';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CAFÉ', 128, 76);
    ctx.fillStyle = '#e6b267';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText('ESPRESSO', 128, 120);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(78, 146, 100, 62);
    ctx.fillStyle = '#6f4222';
    ctx.fillRect(86, 154, 84, 46);
  });

  // (3,1) Drive-Thru Totem Header
  cell(3, 1, () => {
    ctx.fillStyle = '#101824';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#1e63b8';
    ctx.fillRect(0, 0, 256, 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AUTO-SERVICIO', 128, 42);
    ctx.fillStyle = '#ffd24a';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('ORDENE AQUÍ', 128, 114);
    ctx.fillStyle = '#7cd4ff';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('VENTANILLA SUR', 128, 160);
    ctx.fillStyle = '#3ef0a8';
    ctx.fillRect(54, 192, 148, 36);
    ctx.fillStyle = '#0c1b15';
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.fillText('LISTO 24H', 128, 218);
  });

  // (0,2) Order Pickup Screen ("TU PEDIDO LISTO")
  cell(0, 2, () => {
    ctx.fillStyle = '#0c1522';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#2962ff';
    ctx.fillRect(0, 0, 256, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TURNOS · LISTO', 128, 32);
    ctx.fillStyle = '#4cd98c';
    ctx.font = '900 44px monospace';
    ctx.fillText('#104  #107', 128, 118);
    ctx.fillStyle = '#ffd24a';
    ctx.font = '800 32px monospace';
    ctx.fillText('PREP: #109', 128, 194);
  });

  // (1,2) Restroom / Baño & Staff Sign
  cell(1, 2, () => {
    ctx.fillStyle = '#1d2735';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#90c2f0';
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, 232, 232);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BAÑOS', 128, 114);
    ctx.fillStyle = '#8ad4ff';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText('CLIENTES', 128, 168);
  });

  // (2,2) Section Header: BEBIDAS FRÍAS / SNACKS
  cell(2, 2, () => {
    ctx.fillStyle = '#0e478a';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#7cd8ff';
    ctx.fillRect(0, 0, 256, 22);
    ctx.fillRect(0, 234, 256, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BEBIDAS', 128, 118);
    ctx.fillStyle = '#ffd24a';
    ctx.font = '800 32px system-ui, sans-serif';
    ctx.fillText('FRÍAS', 128, 174);
  });

  // (3,2) Arcade Screen Visual
  cell(3, 2, () => {
    ctx.fillStyle = '#120b24';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#ff4de1';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.fillStyle = '#3ef5ff';
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOIS', 128, 88);
    ctx.fillStyle = '#ffd24a';
    ctx.fillText('ARCADE', 128, 138);
    ctx.fillStyle = '#ff5c8a';
    ctx.font = '700 24px monospace';
    ctx.fillText('INSERT COIN', 128, 200);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createFastfoodStore(renderer, collider, surfaceIndex, cullableBuildings, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group();
  group.name = 'Tienda Urbana BoisMarket';

  const terrazzoTex = createTerrazzoFloorTexture(maxAniso);
  const woodTex = createCafeWoodTexture(maxAniso);
  const atlasTex = createStoreSignAtlas(maxAniso);
  const { glass: sharedGlass, ecoGlass: sharedEcoGlass } = getSharedGlassMaterials();

  const materials = {
    tileFloor: getSharedStandardMaterial('fastfood_tileFloor', { map: terrazzoTex, roughness: 0.42, metalness: 0.06 }),
    woodFloor: getSharedStandardMaterial('fastfood_woodFloor', { map: woodTex, roughness: 0.56, metalness: 0.04 }),
    darkMetal: getSharedStandardMaterial('fastfood_darkMetal', { color: 0x1e252e, roughness: 0.34, metalness: 0.78 }),
    steel: getSharedStandardMaterial('fastfood_steel', { color: 0xc4cdd6, roughness: 0.24, metalness: 0.86 }),
    counterWood: getSharedStandardMaterial('fastfood_counterWood', { color: 0x875a36, roughness: 0.54, metalness: 0.05 }),
    stoneWhite: getSharedStandardMaterial('fastfood_stoneWhite', { color: 0xf1f3f6, roughness: 0.24, metalness: 0.06 }),
    fabricDark: getSharedStandardMaterial('fastfood_fabricDark', { color: 0x293545, roughness: 0.88, metalness: 0.02 }),
    fabricWarm: getSharedStandardMaterial('fastfood_fabricWarm', { color: 0xc83f39, roughness: 0.82, metalness: 0.04 }),
    merchRed: getSharedStandardMaterial('fastfood_merchRed', { color: 0xd63939, roughness: 0.5, metalness: 0.08 }),
    merchBlue: getSharedStandardMaterial('fastfood_merchBlue', { color: 0x2b6ec7, roughness: 0.48, metalness: 0.08 }),
    merchGold: getSharedStandardMaterial('fastfood_merchGold', { color: 0xe8b532, roughness: 0.48, metalness: 0.08 }),
    merchGreen: getSharedStandardMaterial('fastfood_merchGreen', { color: 0x359656, roughness: 0.52, metalness: 0.06 }),
    glowWarm: getSharedStandardMaterial('shared_glowWarm', {
      color: 0xfff3d8,
      emissive: 0xffcc80,
      emissiveIntensity: 1.45,
      roughness: 0.24,
    }),
    glowCool: getSharedStandardMaterial('fastfood_glowCool', {
      color: 0xdbf4ff,
      emissive: 0x62d0ff,
      emissiveIntensity: 1.25,
      roughness: 0.25,
    }),
    glass: sharedGlass,
    ecoGlass: sharedEcoGlass,
  };

  const B = {
    tileFloor: createBuilder(),
    woodFloor: createBuilder(),
    darkMetal: createBuilder(),
    steel: createBuilder(),
    counterWood: createBuilder(),
    stoneWhite: createBuilder(),
    fabricDark: createBuilder(),
    fabricWarm: createBuilder(),
    merchRed: createBuilder(),
    merchBlue: createBuilder(),
    merchGold: createBuilder(),
    merchGreen: createBuilder(),
    glowWarm: createBuilder(),
    glowCool: createBuilder(),
    glass: createBuilder(),
  };
  const collSolid = createBuilder(); // Glass windows + furniture + counters + shelves
  const signsB = createBuilder();

  const F = STORE_FLOOR_Y;
  const C = STORE_CEIL_Y;

  // =========================================================================
  // 1. PANORAMIC CURTAIN-WALL GLAZING, MULLIONS & STOREFRONT WINDOWS
  // =========================================================================
  // axis = 'z' => wall lies along X (span [s0, s1]), fixed Z = fixedPos
  // axis = 'x' => wall lies along Z (span [s0, s1]), fixed X = fixedPos
  const addWindowBay = (axis, fixedPos, s0, s1, y0, y1, subCols = 2, hasTransom = true, slideOpenRight = false) => {
    const span = s1 - s0;
    const h = y1 - y0;
    const midY = (y0 + y1) * 0.5;
    const midS = (s0 + s1) * 0.5;
    const frameT = 0.07;
    const frameD = 0.24;

    const placeBox = (builder, sCenter, yCenter, sWidth, yHeight, depth) => {
      if (axis === 'z') addBox(builder, sCenter, yCenter, fixedPos, sWidth, yHeight, depth);
      else addBox(builder, fixedPos, yCenter, sCenter, depth, yHeight, sWidth);
    };

    // Outer perimeter dark aluminum frame + satin steel sill
    placeBox(B.darkMetal, s0 + frameT * 0.5, midY, frameT, h, frameD);
    placeBox(B.darkMetal, s1 - frameT * 0.5, midY, frameT, h, frameD);
    placeBox(B.darkMetal, midS, y1 - frameT * 0.5, span, frameT, frameD);
    placeBox(B.steel, midS, y0 + 0.025, span + 0.04, 0.055, frameD + 0.06);

    const transomY = hasTransom && h >= 2.25 ? y0 + Math.min(2.12, h * 0.72) : null;
    if (transomY !== null) {
      placeBox(B.darkMetal, midS, transomY, span - frameT * 2, 0.055, 0.14);
    }

    const innerS0 = s0 + frameT;
    const innerSpan = span - frameT * 2;
    const colW = innerSpan / subCols;
    for (let c = 1; c < subCols; c++) {
      placeBox(B.darkMetal, innerS0 + colW * c, midY, 0.045, h - frameT, 0.12);
    }

    // Glazing panes (leave right half open if slideOpenRight for drive-thru service window)
    const rowRanges = transomY !== null
      ? [[y0 + 0.05, transomY - 0.025], [transomY + 0.025, y1 - frameT]]
      : [[y0 + 0.05, y1 - frameT]];

    for (let r = 0; r < rowRanges.length; r++) {
      const [ry0, ry1] = rowRanges[r];
      const rh = ry1 - ry0;
      const rcy = (ry0 + ry1) * 0.5;
      for (let c = 0; c < subCols; c++) {
        if (slideOpenRight && r === 0 && c === subCols - 1) continue;
        const cs = innerS0 + colW * (c + 0.5);
        placeBox(B.glass, cs, rcy, colW - 0.02, rh, 0.022);
      }
    }

    // Register solid collision across window opening so player never clips through glass
    placeBox(collSolid, midS, midY, span, h, 0.18);
  };

  // Helper for door transoms (glazed header above doorways)
  const addDoorPortalFrame = (axis, fixedPos, s0, s1, yDoorTop, yTop) => {
    const span = s1 - s0;
    const midS = (s0 + s1) * 0.5;
    const frameT = 0.075;
    const placeBox = (builder, sCenter, yCenter, sWidth, yHeight, depth) => {
      if (axis === 'z') addBox(builder, sCenter, yCenter, fixedPos, sWidth, yHeight, depth);
      else addBox(builder, fixedPos, yCenter, sCenter, depth, yHeight, sWidth);
    };
    placeBox(B.darkMetal, s0 + frameT * 0.5, (F + yTop) * 0.5, frameT, yTop - F, 0.25);
    placeBox(B.darkMetal, s1 - frameT * 0.5, (F + yTop) * 0.5, frameT, yTop - F, 0.25);
    placeBox(B.darkMetal, midS, yDoorTop + 0.035, span, 0.07, 0.24);
    if (yTop - yDoorTop > 0.28) {
      const th = yTop - yDoorTop - 0.10;
      placeBox(B.darkMetal, midS, yTop - 0.03, span, 0.06, 0.24);
      placeBox(B.glass, midS, yDoorTop + 0.07 + th * 0.5, span - frameT * 2, th, 0.022);
    }
  };

  // A) North Vestibule Tower (Z = 10.02): 3 tall display windows
  addWindowBay('z', 10.02, 77.36, 78.59, 5.08, 7.98, 1, true);
  addWindowBay('z', 10.02, 79.09, 80.35, 5.08, 7.98, 1, true);
  addWindowBay('z', 10.02, 80.86, 82.09, 5.08, 7.98, 1, true);

  // B) North Vestibule Side Entrances (X = 76.47 & X = 82.98, Z in [10.40..12.64])
  addDoorPortalFrame('x', 76.47, 10.40, 12.64, 7.07, 7.98);
  addDoorPortalFrame('x', 82.98, 10.40, 12.64, 7.07, 7.98);

  // C) Inner Vestibule Portal (Z = 12.76): Center double arch + 2 floor-to-ceiling sidelights
  addDoorPortalFrame('z', 12.76, 78.59, 80.86, 7.07, 7.98);
  addWindowBay('z', 12.76, 76.85, 78.37, 4.57, 7.98, 1, true);
  addWindowBay('z', 12.76, 81.11, 82.60, 4.57, 7.98, 1, true);

  // D) North Storefront Panoramic Showcase Windows (Z = 12.76)
  addWindowBay('z', 12.76, 72.33, 75.33, 5.08, 7.98, 3, true); // wide left-of-lobby showcase
  addWindowBay('z', 12.76, 84.11, 86.48, 5.08, 7.98, 2, true); // East-North pair
  addWindowBay('z', 12.76, 86.73, 89.10, 5.08, 7.98, 2, true);

  // E) East Wall Panoramic Gallery (X = 89.98, 4 giant display windows)
  addWindowBay('x', 89.98, 13.65, 16.14, 5.08, 7.98, 2, true);
  addWindowBay('x', 89.98, 16.40, 18.76, 5.08, 7.98, 2, true);
  addWindowBay('x', 89.98, 19.02, 21.38, 5.08, 7.98, 2, true);
  addWindowBay('x', 89.98, 21.64, 24.13, 5.08, 7.98, 2, true);

  // F) South Wall Panoramic Windows + Terrace Double Doorway (Z = 25.02)
  addDoorPortalFrame('z', 25.02, 75.59, 77.86, 7.07, 7.98);
  addWindowBay('z', 25.02, 78.11, 80.48, 5.08, 7.98, 2, true);
  addWindowBay('z', 25.02, 80.73, 83.10, 5.08, 7.98, 2, true);
  addWindowBay('z', 25.02, 84.11, 86.48, 5.08, 7.98, 2, true);
  addWindowBay('z', 25.02, 86.73, 89.10, 5.08, 7.98, 2, true);

  // G) SW Wing: Side Door (Z = 18.76) + 2 Drive-Thru Takeout Windows (Z = 27.26)
  addDoorPortalFrame('z', 18.76, 62.39, 64.66, 7.07, 7.07);
  addWindowBay('z', 27.26, 61.66, 63.65, 5.59, 7.57, 2, false, true);
  addWindowBay('z', 27.26, 69.15, 71.14, 5.59, 7.57, 2, false, true);
  // Drive-thru stainless exterior serving ledges
  addSpanBox(B.steel, 61.62, 63.69, 5.52, 5.60, 27.32, 27.68);
  addSpanBox(B.steel, 69.11, 71.18, 5.52, 5.60, 27.32, 27.68);

  // =========================================================================
  // 2. FLOORING FINISHES & ARCHITECTURAL CEILING BAFFLES
  // =========================================================================
  // Vestibule welcome carpet & tile
  addSpanBox(B.tileFloor, 76.62, 82.84, F - 0.01, F + 0.018, 10.18, 12.64);
  addSpanBox(B.fabricDark, 77.20, 82.25, F + 0.018, F + 0.032, 10.65, 12.40);

  // Main Retail Hall Terrazzo Tile (X[69.70..84.30], Z[12.90..24.85])
  addSpanBox(B.tileFloor, 69.70, 84.30, F - 0.01, F + 0.018, 12.90, 24.85);
  // East Panoramic Café Hardwood Deck (X[84.30..89.84], Z[12.90..24.85])
  addSpanBox(B.woodFloor, 84.30, 89.84, F - 0.01, F + 0.020, 12.90, 24.85);
  // Kitchen & SW Wing Anti-Slip Slate Tile
  addSpanBox(B.fabricDark, 60.68, 72.12, F - 0.01, F + 0.016, 18.92, 27.10);
  addSpanBox(B.tileFloor, 65.92, 69.38, F - 0.01, F + 0.018, 12.92, 18.85); // Restroom

  // Ceiling timber louver baffles + linear LED troffers across the main store & café
  for (let x = 73.5; x <= 88.8; x += 2.15) {
    addSpanBox(B.counterWood, x - 0.05, x + 0.05, C - 0.24, C - 0.04, 13.3, 24.5);
  }
  const ceilingLights = [
    [75.5, 15.0], [75.5, 22.8],
    [82.2, 15.0], [82.2, 22.8],
    [87.2, 15.4], [87.2, 20.6],
    [79.7, 11.4], [67.6, 15.5], [66.5, 22.8],
  ];
  for (const [lx, lz] of ceilingLights) {
    addBox(B.darkMetal, lx, C - 0.06, lz, 1.35, 0.06, 0.42);
    addBox(B.glowWarm, lx, C - 0.09, lz, 1.25, 0.03, 0.34);
  }

  // Vestibule Anti-Theft EAS Security Gates (flanking center inner doorway Z=12.76)
  for (const gx of [78.65, 80.80]) {
    addSpanBox(B.steel, gx - 0.04, gx + 0.04, F + 0.02, F + 1.56, 13.05, 13.18);
    addSpanBox(B.glowCool, gx - 0.025, gx + 0.025, F + 1.40, F + 1.54, 13.03, 13.20);
  }

  // =========================================================================
  // 3. CHECKOUT ISLAND, COFFEE & PASTRY BAR, MENU BOARDS
  // =========================================================================
  // Upgrade existing Center Island Counter (X[79.34..79.85], Z[15.99..21.79], Y=5.59, raised caps at ends Y=5.77)
  addSpanBox(B.stoneWhite, 79.16, 80.10, 5.59, 5.68, 16.49, 21.29); // main quartz counter top
  addSpanBox(B.stoneWhite, 79.16, 80.10, 5.77, 5.84, 15.95, 16.51); // north raised end cap
  addSpanBox(B.stoneWhite, 79.16, 80.10, 5.77, 5.84, 21.27, 21.84); // south raised end cap
  addSpanBox(B.counterWood, 79.85, 80.02, F, 5.59, 16.05, 21.74); // front wood paneling
  // 2 POS Touch-Screen Registers + Card Terminals
  for (const rz of [17.15, 20.45]) {
    addSpanBox(B.darkMetal, 79.42, 79.72, 5.68, 5.77, rz - 0.22, rz + 0.22); // cash drawer
    addBox(B.darkMetal, 79.58, 5.99, rz, 0.06, 0.32, 0.42, 0.15); // cashier screen
    addBox(B.glowCool, 79.55, 5.99, rz, 0.02, 0.26, 0.36, 0.15);
    addBox(B.darkMetal, 79.90, 5.87, rz + 0.28, 0.08, 0.20, 0.18, -0.2); // customer display
  }
  // Illuminated Glass Bakery & Pastry Display Case (Z = 18.18..19.52 on center counter)
  addSpanBox(B.steel, 79.26, 79.98, 5.68, 5.74, 18.18, 19.52);
  addSpanBox(B.glass, 79.26, 79.98, 5.74, 6.29, 18.18, 19.52);
  addSpanBox(B.steel, 79.24, 80.00, 6.27, 6.33, 18.16, 19.54);
  addSpanBox(B.glowWarm, 79.32, 79.92, 6.23, 6.27, 18.24, 19.46); // warm display light
  addSpanBox(B.merchGold, 79.45, 79.82, 5.75, 5.89, 18.35, 18.75); // croissants tray
  addSpanBox(B.merchRed, 79.45, 79.82, 5.75, 5.91, 18.92, 19.32); // cakes/donuts tray
  // Espresso Machine on south raised end cap + red coffee cups beside it
  addSpanBox(B.steel, 79.30, 79.82, 5.84, 6.30, 21.30, 21.78);
  addSpanBox(B.darkMetal, 79.34, 79.78, 6.14, 6.26, 21.33, 21.74);
  addSpanBox(B.merchRed, 79.74, 79.96, 5.68, 5.95, 20.92, 21.10); // stack of red coffee cups

  // Hanging Digital Menu Boards suspended above Checkout Island (X = 79.58, Y = 6.95..7.55)
  addSpanBox(B.steel, 79.54, 79.62, 7.55, C, 16.95, 17.03);
  addSpanBox(B.steel, 79.54, 79.62, 7.55, C, 20.65, 20.73);
  addSpanBox(B.darkMetal, 79.50, 79.66, 6.92, 7.62, 16.55, 21.10);
  addAtlasPlane(signsB, 79.67, 7.27, 17.70, 1.85, 0.62, Math.PI * 0.5, 3, 0); // Combos
  addAtlasPlane(signsB, 79.67, 7.27, 19.95, 1.85, 0.62, Math.PI * 0.5, 0, 1); // Cafe & Postres
  addAtlasPlane(signsB, 79.49, 7.27, 18.82, 1.85, 0.62, -Math.PI * 0.5, 0, 2); // Order Pickup #104

  // Upgrade Back Service Counter (X[72.15..72.65], Z[16.14..22.39], Y=5.59, raised north cap 5.77)
  addSpanBox(B.stoneWhite, 72.02, 72.82, 5.59, 5.68, 16.40, 22.38);
  addSpanBox(B.stoneWhite, 72.02, 72.82, 5.77, 5.84, 16.12, 16.42);
  addSpanBox(B.steel, 72.25, 72.70, 5.68, 5.83, 17.20, 18.80); // soda fountain base
  addSpanBox(B.darkMetal, 72.30, 72.68, 5.83, 6.27, 17.24, 18.76);
  addSpanBox(B.glowCool, 72.66, 72.70, 5.93, 6.21, 17.34, 18.66);
  addSpanBox(B.steel, 72.25, 72.70, 5.68, 5.77, 19.40, 21.50); // order pickup tray rack

  // =========================================================================
  // 4. SUPERMARKET GONDOLA AISLES & ILLUMINATED DRINK COOLERS
  // =========================================================================
  const addGondolaAisle = (cx, z0, z1) => {
    const len = z1 - z0;
    const cz = (z0 + z1) * 0.5;
    addSpanBox(B.darkMetal, cx - 0.04, cx + 0.04, F + 0.02, F + 1.66, z0, z1); // spine
    addSpanBox(B.stoneWhite, cx - 0.42, cx + 0.42, F + 0.02, F + 0.16, z0, z1); // base
    addSpanBox(collSolid, cx - 0.44, cx + 0.44, F, F + 1.70, z0 - 0.04, z1 + 0.04);
    const productMats = [B.merchRed, B.merchBlue, B.merchGold, B.merchGreen];
    const tiers = [0.46, 0.88, 1.30];
    for (let t = 0; t < tiers.length; t++) {
      const sy = F + tiers[t];
      const dHalf = 0.38 - t * 0.04;
      addSpanBox(B.stoneWhite, cx - dHalf, cx + dHalf, sy - 0.03, sy, z0 + 0.04, z1 - 0.04);
      // Populate shelves on both West and East sides with varied boxed goods
      for (const side of [-1, 1]) {
        const px = cx + side * (dHalf * 0.55);
        for (let i = 0; i < 6; i++) {
          const pz = z0 + 0.24 + (i / 6) * (len - 0.36);
          const matB = productMats[(i + t + (side > 0 ? 1 : 0)) % productMats.length];
          addBox(matB, px, sy + 0.14, pz, 0.16, 0.26, 0.28);
        }
      }
    }
  };
  addGondolaAisle(82.05, 15.35, 18.05);
  addGondolaAisle(82.05, 19.65, 22.35);

  // Beverage Refrigerated Cooler Bank against North-West Wall (shifted East for wide restroom door clearance)
  addSpanBox(B.darkMetal, 70.35, 72.35, F + 0.02, F + 2.24, 13.02, 13.78);
  addSpanBox(B.glowCool, 70.45, 72.25, F + 0.22, F + 1.98, 13.10, 13.68); // interior cold glow
  addSpanBox(B.glass, 70.41, 72.30, F + 0.18, F + 2.04, 13.75, 13.78); // glass doors
  addSpanBox(B.darkMetal, 71.32, 71.38, F + 0.18, F + 2.04, 13.74, 13.80); // center door mullion
  addSpanBox(B.steel, 71.14, 71.20, F + 0.92, F + 1.38, 13.78, 13.84); // handle L
  addSpanBox(B.steel, 71.50, 71.56, F + 0.92, F + 1.38, 13.78, 13.84); // handle R
  addSpanBox(collSolid, 70.33, 72.38, F, F + 2.25, 13.00, 13.84);
  addAtlasPlane(signsB, 71.35, F + 2.12, 13.80, 1.85, 0.24, 0, 2, 2); // BEBIDAS FRÍAS header
  // Rows of colorful cans inside fridge
  for (let sy = 0.45; sy <= 1.65; sy += 0.40) {
    addSpanBox(B.merchBlue, 70.50, 71.26, F + sy, F + sy + 0.18, 13.30, 13.62);
    addSpanBox(B.merchRed, 71.42, 72.20, F + sy, F + sy + 0.18, 13.30, 13.62);
  }

  // Ice Cream Chest & Arcade Machine at SW Lobby Corner (X[73.1..75.1], Z[23.3..24.6])
  addSpanBox(B.stoneWhite, 73.15, 74.65, F + 0.02, F + 0.88, 23.60, 24.55);
  addSpanBox(B.glass, 73.22, 74.58, F + 0.86, F + 0.90, 23.68, 24.48);
  addSpanBox(collSolid, 73.12, 74.68, F, F + 0.92, 23.56, 24.58);

  // Arcade Cabinet next to Ice Cream Chest (X[72.95..73.75], Z[22.55..23.35])
  addSpanBox(B.darkMetal, 72.85, 73.60, F + 0.02, F + 1.88, 22.65, 23.40);
  addSpanBox(B.glowCool, 73.58, 73.62, F + 1.15, F + 1.65, 22.72, 23.32);
  addAtlasPlane(signsB, 73.63, F + 1.40, 23.02, 0.54, 0.46, Math.PI * 0.5, 3, 2);
  addSpanBox(collSolid, 72.82, 73.65, F, F + 1.90, 22.62, 23.42);

  // =========================================================================
  // 5. EAST PANORAMIC CAFÉ & BISTRO SEATING GALLERY (X[84.5..89.5])
  // =========================================================================
  const addBistroSet = (tx, tz, withUmbrella = false) => {
    addBox(B.steel, tx, F + 0.04, tz, 0.46, 0.05, 0.46);
    addBox(B.steel, tx, F + 0.40, tz, 0.07, 0.72, 0.07);
    addBox(B.counterWood, tx, F + 0.77, tz, 0.88, 0.05, 0.88);
    addBox(B.stoneWhite, tx + 0.14, F + 0.84, tz - 0.10, 0.12, 0.11, 0.12); // mug
    addSpanBox(collSolid, tx - 0.46, tx + 0.46, F, F + 0.82, tz - 0.46, tz + 0.46);

    for (const side of [-1, 1]) {
      const cz = tz + side * 0.68;
      addBox(B.darkMetal, tx, F + 0.23, cz, 0.36, 0.44, 0.36);
      addBox(B.fabricWarm, tx, F + 0.46, cz, 0.42, 0.06, 0.42);
      addBox(B.fabricWarm, tx, F + 0.70, cz + side * 0.18, 0.42, 0.44, 0.06);
    }

    if (withUmbrella) {
      addBox(B.steel, tx, F + 1.48, tz, 0.05, 1.42, 0.05);
      addBox(B.fabricWarm, tx, F + 2.22, tz, 1.85, 0.14, 1.85, Math.PI * 0.25);
    }
  };
  for (const bz of [15.0, 17.6, 20.2, 22.8]) {
    addBistroSet(87.95, bz, false);
  }
  // Indoor planter boxes framing the East Café lounge entrance
  for (const pz of [13.55, 24.15]) {
    addSpanBox(B.darkMetal, 85.20, 86.40, F + 0.02, F + 0.64, pz - 0.26, pz + 0.26);
    addSpanBox(B.merchGreen, 85.28, 86.32, F + 0.64, F + 1.15, pz - 0.18, pz + 0.18);
    addSpanBox(collSolid, 85.18, 86.42, F, F + 1.15, pz - 0.28, pz + 0.28);
  }

  // =========================================================================
  // 6. COMMERCIAL KITCHEN, GRILL HOOD & DRIVE-THRU + RESTROOM
  // =========================================================================
  // Kitchen Exhaust Hood & Double Grill against North kitchen wall (Z=18.92..19.75, X[65.8..69.0])
  addSpanBox(B.steel, 65.80, 69.00, F + 0.02, F + 0.90, 18.95, 19.75);
  addSpanBox(B.darkMetal, 65.95, 68.85, F + 0.90, F + 0.98, 19.00, 19.70); // griddle top
  addSpanBox(B.steel, 65.72, 69.08, F + 2.02, F + 2.42, 18.95, 19.85); // extractor hood
  addSpanBox(B.steel, 66.85, 67.95, F + 2.42, C - 0.05, 19.02, 19.55); // chimney duct
  addSpanBox(B.glowWarm, 65.85, 68.95, F + 1.98, F + 2.02, 19.15, 19.65);
  addSpanBox(collSolid, 65.78, 69.02, F, F + 2.00, 18.92, 19.78);

  // Kitchen Stainless Center Prep Island (X[66.4..70.2], Z[21.4..22.4])
  addSpanBox(B.steel, 66.40, 70.20, F + 0.86, F + 0.94, 21.38, 22.36);
  addSpanBox(B.steel, 66.48, 70.12, F + 0.22, F + 0.28, 21.44, 22.30);
  for (const lx of [66.48, 70.10]) {
    for (const lz of [21.44, 22.28]) {
      addBox(B.steel, lx, F + 0.43, lz, 0.07, 0.86, 0.07);
    }
  }
  addSpanBox(B.merchGold, 67.0, 67.8, F + 0.94, F + 1.12, 21.65, 22.10); // fry basket / tray
  addSpanBox(B.merchRed, 68.4, 69.4, F + 0.94, F + 1.08, 21.65, 22.10);
  addSpanBox(collSolid, 66.38, 70.22, F, F + 1.10, 21.36, 22.38);

  // Walk-In Stainless Cold Room Unit along far West Kitchen Wall (X[60.7..61.8], Z[21.4..24.4])
  addSpanBox(B.steel, 60.72, 61.78, F + 0.02, F + 2.48, 21.45, 24.40);
  addSpanBox(B.darkMetal, 61.76, 61.82, F + 0.08, F + 2.18, 22.20, 23.60); // door trim
  addSpanBox(collSolid, 60.70, 61.84, F, F + 2.50, 21.42, 24.44);

  // Drive-Thru Inside Counters at South Sliding Windows (Z = 26.2..27.05)
  for (const [wx0, wx1] of [[61.50, 63.80], [69.00, 71.30]]) {
    addSpanBox(B.stoneWhite, wx0, wx1, 5.50, 5.59, 26.25, 27.10);
    addSpanBox(B.darkMetal, wx0 + 0.08, wx1 - 0.08, F, 5.50, 26.32, 27.08);
    addBox(B.darkMetal, (wx0 + wx1) * 0.5, 5.82, 26.55, 0.36, 0.28, 0.08); // headset register
    addBox(B.glowCool, (wx0 + wx1) * 0.5, 5.82, 26.50, 0.30, 0.22, 0.02);
    addSpanBox(collSolid, wx0, wx1, F, 5.65, 26.22, 27.12);
  }

  // NW Restroom Vanity + Toilet (X[66.0..69.3], Z[15.8..18.5], behind X=69.52 door)
  addSpanBox(B.stoneWhite, 66.02, 66.68, F + 0.02, F + 0.85, 16.05, 17.55); // vanity
  addSpanBox(B.steel, 66.12, 66.24, F + 0.85, F + 1.08, 16.75, 16.85); // faucet
  addSpanBox(B.glowWarm, 66.00, 66.06, F + 1.15, F + 1.98, 16.18, 17.42); // lit mirror frame
  addSpanBox(B.glass, 66.06, 66.09, F + 1.21, F + 1.92, 16.24, 17.36);
  addSpanBox(B.stoneWhite, 66.05, 66.65, F + 0.02, F + 0.44, 17.85, 18.42); // toilet bowl
  addSpanBox(B.stoneWhite, 66.02, 66.28, F + 0.44, F + 0.88, 17.82, 18.45);
  addSpanBox(collSolid, 66.00, 66.72, F, F + 1.10, 16.02, 18.48);
  addAtlasPlane(signsB, 69.68, F + 1.85, 13.80, 0.48, 0.48, Math.PI * 0.5, 1, 2); // BAÑOS sign

  // =========================================================================
  // 7. ILLUMINATED STOREFRONT SIGNAGE, WINDOW PROMOS & EXTERIOR PLAZA
  // =========================================================================
  // Giant Illuminated Roof-Tower Facade Sign (North Tower Z = 9.84, X[76.55..82.85], Y = 8.55..10.65)
  addSpanBox(B.darkMetal, 76.48, 82.92, 8.48, 10.68, 9.72, 9.90);
  addSpanBox(B.glowWarm, 76.62, 82.78, 8.58, 10.58, 9.69, 9.73);
  // Left & Right halves of giant 6.0m x 1.92m marquee atlas
  addAtlasPlane(signsB, 78.20, 9.58, 9.66, 3.00, 1.90, Math.PI, 1, 0); // Note: viewed from North (-Z), local +X flips!
  addAtlasPlane(signsB, 81.20, 9.58, 9.66, 3.00, 1.90, Math.PI, 0, 0);
  // Wait: with ry=Math.PI, -hw is on +X! So left-to-right viewing from North puts "BOIS" at X=81.20 and "MART" at X=78.20!
  // Let's also place crisp window promos & neon "ABIERTO 24H" facing North (-Z):
  addAtlasPlane(signsB, 85.30, 6.20, 12.60, 1.15, 0.88, Math.PI, 2, 0); // NEON ABIERTO 24H inside left-side window
  addAtlasPlane(signsB, 87.90, 6.20, 12.60, 1.05, 1.15, Math.PI, 1, 1); // 2x1 BEBIDAS poster
  addAtlasPlane(signsB, 73.83, 6.20, 12.60, 1.10, 1.15, Math.PI, 2, 1); // CAFÉ ESPRESSO poster

  // Under-Awning Recessed LED Light Bars along North storefront (visible in screenshot under canopies!)
  addSpanBox(B.glowWarm, 72.4, 75.8, 7.62, 7.68, 11.4, 11.7);
  addSpanBox(B.glowWarm, 83.6, 89.6, 7.62, 7.68, 11.4, 11.7);

  // Exterior Terrazzo Sidewalk Patio Deck & Curb (anchors bollards & outdoor bistro tables cleanly to terrain)
  addSpanBox(B.tileFloor, 75.20, 90.30, F - 0.16, F + 0.015, 8.85, 12.74);
  addSpanBox(B.darkMetal, 75.16, 90.34, F - 0.16, F + 0.02, 8.81, 8.87);

  // Exterior Concrete Sidewalk Curb & Protective Stainless Bollards (North Plaza)
  for (const bx of [75.8, 77.6, 81.8, 83.6, 86.5, 89.5]) {
    addBox(B.darkMetal, bx, F + 0.04, 9.15, 0.22, 0.08, 0.22);
    addBox(B.steel, bx, F + 0.46, 9.15, 0.14, 0.84, 0.14);
    addBox(B.glowWarm, bx, F + 0.86, 9.15, 0.15, 0.06, 0.15);
    addSpanBox(collSolid, bx - 0.12, bx + 0.12, F, F + 0.90, 9.03, 9.27);
  }

  // Outdoor Café Patio Bistro Tables along the North-East Storefront (Z = 10.8, X = 85.3 & 88.2)
  addBistroSet(85.3, 10.8, true);
  addBistroSet(88.2, 10.8, true);

  // Shopping Basket Stand near inner lobby entrance (X = 77.15, Z = 13.55)
  addSpanBox(B.steel, 76.95, 77.40, F + 0.02, F + 0.14, 13.35, 13.75);
  addSpanBox(B.merchRed, 77.00, 77.35, F + 0.14, F + 0.62, 13.40, 13.70);
  addSpanBox(collSolid, 76.92, 77.42, F, F + 0.65, 13.32, 13.78);

  // Illuminated Exterior Drive-Thru Menu Totem near SW Drive-Thru lane (X = 65.5, Z = 28.4)
  addSpanBox(B.darkMetal, 64.80, 66.20, F - 0.16, F + 0.02, 28.05, 28.55); // anchored concrete plinth
  addSpanBox(B.darkMetal, 64.90, 66.10, F + 0.02, F + 2.35, 28.15, 28.45);
  addSpanBox(B.glowCool, 64.98, 66.02, F + 0.35, F + 2.25, 28.44, 28.48);
  addAtlasPlane(signsB, 65.50, F + 1.32, 28.50, 1.02, 1.82, 0, 3, 1);
  addSpanBox(collSolid, 64.86, 66.14, F, F + 2.40, 28.12, 28.52);

  // Register static colliders & walkable floor surfaces
  if (collSolid.vCount > 0 && collider) {
    collider.addBatchGeometry(new Float32Array(collSolid.pos), new Uint32Array(collSolid.idx));
  }
  for (const fb of [B.tileFloor, B.woodFloor, B.fabricDark]) {
    if (fb.vCount > 0 && surfaceIndex) {
      surfaceIndex.addBatchGeometry(new Float32Array(fb.pos), new Uint32Array(fb.idx));
    }
  }

  let glassMesh = null;
  for (const [key, builder] of Object.entries(B)) {
    const geo = finalizeBuilder(builder);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, materials[key]);
    mesh.name = `BoisMarket_${key}`;
    mesh.castShadow = key !== 'tileFloor' && key !== 'woodFloor' && key !== 'glass';
    mesh.receiveShadow = key !== 'glowWarm' && key !== 'glowCool';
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
    signsMesh.name = 'BoisMarket_SignsAtlas';
    group.add(signsMesh);
  }

  if (cullableBuildings) {
    cullableBuildings.push({ mesh: group, cx: 76.55, cz: 18.81, radius: 22 });
  }

  // =========================================================================
  // 8. INTERACTIVE DOUBLE STOREFRONT GLASS DOORS ([E] Abrir / Cerrar)
  // =========================================================================
  const doors = [];
  const addDoubleGlassDoor = (id, label, axis, fixedPos, s0, s1) => {
    const totalW = s1 - s0 - 0.16;
    const leafW = totalW * 0.5;
    const leafH = 2.44;
    const leafGroupA = new THREE.Group();
    const leafGroupB = new THREE.Group();

    const makeLeaf = (lg, sign) => {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(leafW, leafH, 0.055),
        materials.darkMetal
      );
      frame.position.set(sign * leafW * 0.5, leafH * 0.5, 0);
      const pane = new THREE.Mesh(
        new THREE.BoxGeometry(leafW - 0.14, leafH - 0.24, 0.025),
        materials.glass
      );
      pane.position.set(sign * leafW * 0.5, leafH * 0.5 + 0.04, 0);
      pane.renderOrder = 4;
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(leafW - 0.10, 0.05, 0.09),
        materials.steel
      );
      bar.position.set(sign * leafW * 0.5, 1.04, 0);
      lg.add(frame, pane, bar);
      group.add(lg);
      return pane;
    };

    const paneA = makeLeaf(leafGroupA, 1);
    const paneB = makeLeaf(leafGroupB, -1);

    if (axis === 'z') {
      leafGroupA.position.set(s0 + 0.08, F, fixedPos);
      leafGroupB.position.set(s1 - 0.08, F, fixedPos);
    } else {
      leafGroupA.position.set(fixedPos, F, s0 + 0.08);
      leafGroupB.position.set(fixedPos, F, s1 - 0.08);
      leafGroupA.rotation.y = -Math.PI * 0.5;
      leafGroupB.rotation.y = -Math.PI * 0.5;
    }

    const baseRot = axis === 'z' ? 0 : -Math.PI * 0.5;
    const openAngle = Math.PI * 0.45;
    const isOpen = true; // Starts open so user can walk right into the store!
    leafGroupA.rotation.y = baseRot + openAngle;
    leafGroupB.rotation.y = baseRot - openAngle;

    doors.push({
      id,
      label,
      axis,
      fixedPos,
      s0: s0 + 0.08,
      s1: s1 - 0.08,
      midX: axis === 'z' ? (s0 + s1) * 0.5 : fixedPos,
      midZ: axis === 'z' ? fixedPos : (s0 + s1) * 0.5,
      leafW,
      baseRot,
      openAngle,
      angle: openAngle,
      isOpen,
      leafGroupA,
      leafGroupB,
      paneA,
      paneB,
    });
  };

  addDoubleGlassDoor('vestW', 'Puerta Vestíbulo Oeste', 'x', 76.47, 10.40, 12.64);
  addDoubleGlassDoor('vestE', 'Puerta Vestíbulo Este', 'x', 82.98, 10.40, 12.64);
  addDoubleGlassDoor('south', 'Puerta Terraza Sur', 'z', 25.02, 75.59, 77.86);
  addDoubleGlassDoor('west', 'Puerta Cocina / Patio', 'z', 18.76, 62.39, 64.66);

  const dynDoorPivots = [];
  for (let i = 0; i < doors.length; i++) {
    dynDoorPivots.push(doors[i].leafGroupA, doors[i].leafGroupB);
  }
  freezeStaticSubtree(group, dynDoorPivots);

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
          d.leafGroupA.rotation.y = d.baseRot + d.angle;
          d.leafGroupB.rotation.y = d.baseRot - d.angle;
          still++;
        } else if (d.angle !== target) {
          d.angle = target;
          d.leafGroupA.rotation.y = d.baseRot + target;
          d.leafGroupB.rotation.y = d.baseRot - target;
        }
      }
      animatingDoors = still;
      recountClosed();
    }

    const dxS = playerPos.x - 76.55;
    const dzS = playerPos.z - 18.81;
    const distStoreSq = dxS * dxS + dzS * dzS;

    if (!flyMode && distStoreSq <= 24 * 24 && Math.abs(footY - F) < 1.9) {
      let bestDoor = null;
      let bestD2 = 2.8 * 2.8;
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

    if (!interiorLightRig || distStoreSq > 38 * 38) return;
    const distStore = Math.sqrt(distStoreSq);
    const fade = THREE.MathUtils.clamp(1 - (distStore - 24) / 14, 0, 1);
    const boost = THREE.MathUtils.lerp(1.35, 2.55, nightFactor);
    interiorLightRig.submit(distStoreSq, {
      ax: 85.2,
      ay: C - 0.55,
      az: 18.8,
      colorA: 0xffe6bd,
      intensityA: boost * fade,
      distA: 19,
      decayA: 1.35,
      hasB: true,
      bx: 76.2,
      by: C - 0.55,
      bz: 16.5,
      colorB: 0xe2f4ff,
      intensityB: boost * 0.9 * fade,
      distB: 19,
      decayB: 1.35,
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
    cx: 76.55,
    cz: 18.81,
    radius: 22,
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
          doors[i].paneA.material = gm;
          doors[i].paneB.material = gm;
        }
      }
    },
    setAllowLights: () => {},
  };
}
