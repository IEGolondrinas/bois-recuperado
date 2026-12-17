import * as THREE from 'three';
import {
  freezeStaticSubtree,
  getCachedCanvasTexture,
  getSharedGlassMaterials,
  getSharedStandardMaterial,
} from './renderOpt.js';

const F1 = 0.0;
const F2 = 4.0;
const F3 = 8.0;
const CEIL_H = 3.55;

const THEMES = [
  {
    name: 'Nórdica Ártica',
    floorKey: 'woodLight',
    bathKey: 'slateTile',
    wallAccent: 0x3b5b78,
    furnitureMain: 0xd9e1e8,
    furnitureAccent: 0xb88652,
    woodTone: 0xc29b6c,
    metalTone: 0x262c34,
    foliageTone: 0x456e4d,
  },
  {
    name: 'Terracota Mediterránea',
    floorKey: 'woodWarm',
    bathKey: 'geoTile',
    wallAccent: 0x456b58,
    furnitureMain: 0xe7dfd1,
    furnitureAccent: 0xc46b48,
    woodTone: 0x86532f,
    metalTone: 0x26292d,
    foliageTone: 0x3f7045,
  },
  {
    name: 'Loft Grafito',
    floorKey: 'woodWarm',
    bathKey: 'slateTile',
    wallAccent: 0x353940,
    furnitureMain: 0xcfc9bf,
    furnitureAccent: 0xb5653b,
    woodTone: 0x6f472a,
    metalTone: 0x1c1f24,
    foliageTone: 0x4c6e45,
  },
  {
    name: 'Jardín Botánico',
    floorKey: 'woodLight',
    bathKey: 'terrazzo',
    wallAccent: 0x56735a,
    furnitureMain: 0xede6d9,
    furnitureAccent: 0x9b724c,
    woodTone: 0xb08456,
    metalTone: 0x2c302b,
    foliageTone: 0x4b7a44,
  },
  {
    name: 'Mirador Atlántico',
    floorKey: 'terrazzo',
    bathKey: 'geoTile',
    wallAccent: 0x2b5f87,
    furnitureMain: 0xeae4d8,
    furnitureAccent: 0xd1983d,
    woodTone: 0xa67346,
    metalTone: 0x2a2d33,
    foliageTone: 0x4f7848,
  },
  {
    name: 'Bulevar Nogal',
    floorKey: 'woodWarm',
    bathKey: 'terrazzo',
    wallAccent: 0x2b4a42,
    furnitureMain: 0xe0d6c6,
    furnitureAccent: 0xc78d3a,
    woodTone: 0x734424,
    metalTone: 0x222326,
    foliageTone: 0x3d6941,
  },
];

// All 44 House_0 residential buildings across BoisCounty (<= 0.0049m fit to geometry.bin)
const RAW_BUILDINGS = [
  { id: 1, tpl: 'M2', cx: -94.889, cz: -279.164, floorY: 4.595, ry: 0.52360, mx: 1, zone: 'Stadium' },
  { id: 2, tpl: 'M4', cx: -81.466, cz: -235.639, floorY: 4.630, ry: 5.23599, mx: 1, zone: 'Stadium' },
  { id: 3, tpl: 'M1', cx: -37.407, cz: -277.511, floorY: 4.600, ry: 3.92699, mx: 1, zone: 'Stadium' },
  { id: 4, tpl: 'M2', cx: -53.871, cz: -194.700, floorY: 4.570, ry: 0.00000, mx: 1, zone: 'Stadium' },
  { id: 5, tpl: 'M1', cx: -51.080, cz: -154.600, floorY: 4.640, ry: 0.00000, mx: 1, zone: 'Stadium' },
  { id: 6, tpl: 'M5B', cx: -345.608, cz: 164.101, floorY: 3.170, ry: 2.87979, mx: 1, zone: 'Big Bridge' },
  { id: 7, tpl: 'M3', cx: -196.900, cz: 14.825, floorY: 4.550, ry: 0.00000, mx: 1, zone: 'Stadium' },
  { id: 8, tpl: 'M2', cx: -19.838, cz: -153.430, floorY: 4.540, ry: 3.14159, mx: 1, zone: 'Stadium' },
  { id: 9, tpl: 'M3', cx: -168.042, cz: 14.791, floorY: 4.550, ry: 0.00000, mx: 1, zone: 'Stadium' },
  { id: 10, tpl: 'M6', cx: -37.120, cz: -108.839, floorY: 4.610, ry: 0.00000, mx: 1, zone: 'Stadium' },
  { id: 11, tpl: 'M6', cx: 34.918, cz: -180.289, floorY: 4.550, ry: 1.57080, mx: 1, zone: 'Big City' },
  { id: 12, tpl: 'M6', cx: -122.888, cz: 27.089, floorY: 4.570, ry: 4.71239, mx: 1, zone: 'Stadium' },
  { id: 13, tpl: 'M3', cx: 32.525, cz: -134.400, floorY: 4.650, ry: 1.57080, mx: 1, zone: 'Big City' },
  { id: 14, tpl: 'M2', cx: -83.329, cz: 17.700, floorY: 4.600, ry: 3.14159, mx: 1, zone: 'Big City' },
  { id: 15, tpl: 'M4', cx: -125.559, cz: 71.735, floorY: 4.600, ry: 4.71239, mx: 1, zone: 'Big City' },
  { id: 16, tpl: 'M5A', cx: -350.785, cz: 314.750, floorY: 2.680, ry: 0.00000, mx: 1, zone: 'Small Town' },
  { id: 17, tpl: 'M3', cx: -82.420, cz: 55.002, floorY: 4.590, ry: 3.14159, mx: 1, zone: 'Big City' },
  { id: 18, tpl: 'M4', cx: -386.743, cz: 364.889, floorY: 2.760, ry: 0.00000, mx: 1, zone: 'Small Town' },
  { id: 19, tpl: 'M1', cx: -317.600, cz: 300.468, floorY: 2.640, ry: 3.14159, mx: 1, zone: 'Small Town' },
  { id: 20, tpl: 'M2', cx: -353.871, cz: 367.500, floorY: 2.550, ry: 0.00000, mx: 1, zone: 'Small Town' },
  { id: 21, tpl: 'M5B', cx: -317.025, cz: 338.950, floorY: 2.680, ry: 0.00000, mx: 1, zone: 'Small Town' },
  { id: 22, tpl: 'M1', cx: -24.990, cz: 56.370, floorY: 4.900, ry: 4.71239, mx: 1, zone: 'Big City' },
  { id: 23, tpl: 'M1', cx: 236.846, cz: -193.885, floorY: 28.960, ry: 1.83260, mx: 1, zone: 'Mountains & Tower' },
  { id: 24, tpl: 'M4', cx: 114.625, cz: -67.279, floorY: 4.170, ry: 3.14159, mx: 1, zone: 'Big City' },
  { id: 25, tpl: 'M1', cx: -350.100, cz: 402.168, floorY: 2.640, ry: 0.00000, mx: 1, zone: 'Small Town' },
  { id: 26, tpl: 'M1', cx: 93.281, cz: -32.268, floorY: 4.330, ry: 0.00000, mx: 1, zone: 'Big City' },
  { id: 27, tpl: 'M2', cx: -25.900, cz: 89.971, floorY: 4.600, ry: 1.57080, mx: 1, zone: 'Big City' },
  { id: 28, tpl: 'M4', cx: -275.095, cz: 341.741, floorY: 2.810, ry: 3.14159, mx: 1, zone: 'Small Town' },
  { id: 29, tpl: 'M6', cx: -302.526, cz: 390.379, floorY: 2.640, ry: 0.00000, mx: 1, zone: 'Small Town' },
  { id: 30, tpl: 'M2', cx: 31.636, cz: 63.069, floorY: 4.540, ry: 4.71239, mx: 1, zone: 'Big City' },
  { id: 31, tpl: 'M2', cx: 138.271, cz: -32.500, floorY: 4.000, ry: 3.14159, mx: 1, zone: 'Gas Station' },
  { id: 32, tpl: 'M1', cx: 31.773, cz: 96.540, floorY: 4.520, ry: 1.57080, mx: 1, zone: 'Big City' },
  { id: 33, tpl: 'M1', cx: 240.184, cz: -30.390, floorY: 5.200, ry: 5.75959, mx: 1, zone: 'Gas Station' },
  { id: 34, tpl: 'M3', cx: 445.335, cz: -182.791, floorY: 4.610, ry: 1.57080, mx: 1, zone: 'Mountains & Tower' },
  { id: 35, tpl: 'M3', cx: 242.022, cz: 53.263, floorY: 4.650, ry: 5.23599, mx: 1, zone: 'Gas Station' },
  { id: 36, tpl: 'M5B', cx: 352.627, cz: -34.167, floorY: 4.700, ry: 3.40339, mx: 1, zone: 'Gas Station' },
  { id: 37, tpl: 'M3', cx: -36.925, cz: 406.800, floorY: 5.480, ry: 4.71239, mx: 1, zone: 'Small Farm' },
  { id: 38, tpl: 'M2', cx: 409.389, cz: 144.536, floorY: 7.090, ry: 2.61799, mx: 1, zone: 'Gas Station' },
  { id: 39, tpl: 'M6', cx: 351.503, cz: 299.335, floorY: 4.700, ry: 1.30900, mx: -1, zone: 'Shopping Center' },
  { id: 40, tpl: 'M3', cx: 311.047, cz: 338.553, floorY: 4.600, ry: 5.49779, mx: 1, zone: 'Shopping Center' },
  { id: 41, tpl: 'M1', cx: 339.579, cz: 364.841, floorY: 4.860, ry: 0.63966, mx: 1, zone: 'Shopping Center' },
  { id: 42, tpl: 'M2', cx: 375.109, cz: 338.691, floorY: 4.650, ry: 3.92699, mx: 1, zone: 'Shopping Center' },
  { id: 43, tpl: 'M2', cx: 363.364, cz: 389.389, floorY: 4.620, ry: 1.04720, mx: 1, zone: 'Shopping Center' },
  { id: 44, tpl: 'M1', cx: 393.280, cz: 369.700, floorY: 4.900, ry: 3.14159, mx: 1, zone: 'Shopping Center' },
];

const TPL_META = {
  M1:  { kind: 'Pabellón Residencial', floors: 1, sizeLabel: '17×25m · 1 planta', radius: 18, spawnLocal: [11.2, -1.5, 5.8, -1.5] },
  M2:  { kind: 'Residencia Galería', floors: 2, sizeLabel: '17×25m · 2 pisos', radius: 19, spawnLocal: [11.4, 0.0, 8.0, 0.0] },
  M3:  { kind: 'Bloque Residencial', floors: 2, sizeLabel: '17×35m · 2 pisos', radius: 22, spawnLocal: [0.0, -12.6, 0.0, -9.5] },
  M4:  { kind: 'Dúplex Patio', floors: 2, sizeLabel: '23×24m · 2 pisos', radius: 20, spawnLocal: [14.2, 2.35, 11.0, 2.35] },
  M5A: { kind: 'Adosado Gemelo', floors: 2, sizeLabel: '19×37m · 2 pisos', radius: 24, spawnLocal: [-12.2, -11.05, -9.25, -11.05] },
  M5B: { kind: 'Adosado Gemelo', floors: 2, sizeLabel: '19×37m · 2 pisos', radius: 24, spawnLocal: [12.2, 11.05, 9.25, 11.05] },
  M6:  { kind: 'Complejo Patio L', floors: 1, sizeLabel: '39×28m · 1 planta', radius: 26, spawnLocal: [22.2, 0.16, 19.0, 0.16] },
};

export const RESIDENTIAL_BUILDINGS = RAW_BUILDINGS.map((b, i) => {
  const themeIdx = i % THEMES.length;
  const meta = TPL_META[b.tpl];
  const [slx, slz, tlx, tlz] = meta.spawnLocal;
  const c = Math.cos(b.ry);
  const s = Math.sin(b.ry);
  const sx = b.cx + (slx * b.mx) * c + slz * s;
  const sz = b.cz - (slx * b.mx) * s + slz * c;
  const tx = b.cx + (tlx * b.mx) * c + tlz * s;
  const tz = b.cz - (tlx * b.mx) * s + tlz * c;
  const yaw = Math.atan2(-(tx - sx), -(tz - sz));
  return {
    ...b,
    themeIdx,
    styleName: THEMES[themeIdx].name,
    kind: meta.kind,
    floors: meta.floors,
    sizeLabel: meta.sizeLabel,
    radius: meta.radius,
    spawnX: Number(sx.toFixed(1)),
    spawnZ: Number(sz.toFixed(1)),
    spawnY: Number((b.floorY - 0.1).toFixed(2)),
    yaw: Number(yaw.toFixed(4)),
  };
});

function createBuilder() {
  return { pos: [], nrm: [], uv: [], idx: [], vCount: 0 };
}

function addBox(b, cx, cy, cz, w, h, d, ry = 0) {
  const hw = Math.abs(w) * 0.5;
  const hh = Math.abs(h) * 0.5;
  const hd = Math.abs(d) * 0.5;
  if (hw < 1e-5 || hh < 1e-5 || hd < 1e-5) return;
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

  pushFace([[-hw, -hh, hd, 0, 0], [hw, -hh, hd, 1, 0], [hw, hh, hd, 1, 1], [-hw, hh, hd, 0, 1]], 0, 0, 1, Math.abs(w), Math.abs(h));
  pushFace([[hw, -hh, -hd, 0, 0], [-hw, -hh, -hd, 1, 0], [-hw, hh, -hd, 1, 1], [hw, hh, -hd, 0, 1]], 0, 0, -1, Math.abs(w), Math.abs(h));
  pushFace([[hw, -hh, hd, 0, 0], [hw, -hh, -hd, 1, 0], [hw, hh, -hd, 1, 1], [hw, hh, hd, 0, 1]], 1, 0, 0, Math.abs(d), Math.abs(h));
  pushFace([[-hw, -hh, -hd, 0, 0], [-hw, -hh, hd, 1, 0], [-hw, hh, hd, 1, 1], [-hw, hh, -hd, 0, 1]], -1, 0, 0, Math.abs(d), Math.abs(h));
  pushFace([[-hw, hh, hd, 0, 0], [hw, hh, hd, 1, 0], [hw, hh, -hd, 1, 1], [-hw, hh, -hd, 0, 1]], 0, 1, 0, Math.abs(w), Math.abs(d));
  pushFace([[-hw, -hh, -hd, 0, 0], [hw, -hh, -hd, 1, 0], [hw, -hh, hd, 1, 1], [-hw, -hh, hd, 0, 1]], 0, -1, 0, Math.abs(w), Math.abs(d));
}

function addSpanBox(b, x0, x1, y0, y1, z0, z1, mx = 1) {
  const ax0 = mx === -1 ? Math.min(-x0, -x1) : Math.min(x0, x1);
  const ax1 = mx === -1 ? Math.max(-x0, -x1) : Math.max(x0, x1);
  const ay0 = Math.min(y0, y1);
  const ay1 = Math.max(y0, y1);
  const az0 = Math.min(z0, z1);
  const az1 = Math.max(z0, z1);
  addBox(b, (ax0 + ax1) * 0.5, (ay0 + ay1) * 0.5, (az0 + az1) * 0.5, ax1 - ax0, ay1 - ay0, az1 - az0);
}

function addAtlasPlane(b, x, y, z, w, h, ry, col, row, cols = 2, rows = 2, mx = 1) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const px = x * mx;
  const r = mx === -1 ? -ry : ry;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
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
    b.pos.push(px + lx * cos, y + ly, z - lx * sin);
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

function createPlankTexture(baseHex, tones, lineRgba, maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    const y = r * 32;
    const off = (r % 2) * 64;
    for (let col = -1; col < 3; col++) {
      ctx.fillStyle = tones[(r * 3 + col + 4) % tones.length];
      ctx.fillRect(col * 128 + off, y, 128, 32);
      ctx.strokeStyle = lineRgba;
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
  const chips = ['#4f705c', '#c7724c', '#d5b982', '#52575e', '#b9ae9b'];
  let seed = 8191;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 340; i++) {
    ctx.fillStyle = chips[i % chips.length];
    ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 5, 2 + rand() * 5);
  }
  ctx.strokeStyle = 'rgba(136, 126, 110, 0.36)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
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
  ctx.fillStyle = '#474e57';
  ctx.fillRect(0, 0, 256, 256);
  const shades = ['#4e5660', '#434a52', '#555e69', '#3f454d'];
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = shades[(r * 3 + col) % shades.length];
      ctx.fillRect(col * 64 + 2, r * 64 + 2, 60, 60);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createStonePlinthTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8c2b7';
  ctx.fillRect(0, 0, 256, 256);
  const tones = ['#cec8bd', '#bfb9ad', '#d6d0c6', '#c4beb2'];
  for (let r = 0; r < 4; r++) {
    const off = (r % 2) * 42;
    for (let col = -1; col < 4; col++) {
      ctx.fillStyle = tones[(r * 5 + col + 4) % tones.length];
      ctx.fillRect(col * 85 + off + 2, r * 64 + 2, 81, 60);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGeoTileTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dfd5c3';
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      const x = col * 64;
      const y = r * 64;
      ctx.fillStyle = (r + col) % 2 === 0 ? '#3f6a5f' : '#c7724c';
      ctx.beginPath();
      ctx.moveTo(x + 32, y + 6);
      ctx.lineTo(x + 58, y + 32);
      ctx.lineTo(x + 32, y + 58);
      ctx.lineTo(x + 6, y + 32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f2ece0';
      ctx.fillRect(x + 25, y + 25, 14, 14);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createArtAtlasTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // [0,0] Living Cinema TV
  const tvG = ctx.createLinearGradient(0, 0, 256, 256);
  tvG.addColorStop(0, '#0f1f33');
  tvG.addColorStop(0.6, '#265c7a');
  tvG.addColorStop(1, '#e8985e');
  ctx.fillStyle = tvG;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#182436';
  ctx.fillRect(0, 175, 256, 81);
  ctx.fillStyle = '#ffd089';
  ctx.beginPath(); ctx.arc(178, 108, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4f8fc';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BOIS RESIDENCIAL 4K', 128, 224);

  // [1,0] Lobby Directory / Botanical Canvas
  ctx.fillStyle = '#f4eee2';
  ctx.fillRect(256, 0, 256, 256);
  ctx.strokeStyle = '#b98d52';
  ctx.lineWidth = 10;
  ctx.strokeRect(272, 16, 224, 224);
  ctx.fillStyle = '#294c42';
  ctx.beginPath(); ctx.arc(384, 102, 54, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d18a52';
  ctx.fillRect(326, 174, 116, 24);
  ctx.fillStyle = '#f7f3eb';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('BOIS RESIDENCES', 384, 191);

  // [0,1] Studio Monitor / Skyline
  const mG = ctx.createLinearGradient(0, 256, 256, 512);
  mG.addColorStop(0, '#132436');
  mG.addColorStop(1, '#2d5776');
  ctx.fillStyle = mG;
  ctx.fillRect(0, 256, 256, 256);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(18, 280, 96, 196);
  ctx.fillRect(126, 280, 112, 92);
  ctx.fillStyle = '#8ef0c0';
  ctx.fillRect(138, 392, 86, 62);

  // [1,1] Suite Abstract Art
  ctx.fillStyle = '#efe7d6';
  ctx.fillRect(256, 256, 256, 256);
  ctx.fillStyle = '#c46b48';
  ctx.beginPath(); ctx.arc(352, 378, 60, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2d4e66';
  ctx.beginPath(); ctx.arc(416, 398, 48, 0, Math.PI * 2); ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createPlaquesAtlasTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b2028';
  ctx.fillRect(0, 0, 1024, 1024);

  const cols = 7;
  const rows = 7;
  const cw = 1024 / cols;
  const ch = 1024 / rows;

  for (let i = 0; i < RAW_BUILDINGS.length; i++) {
    const b = RAW_BUILDINGS[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * cw;
    const y = row * ch;

    ctx.fillStyle = '#1c222b';
    ctx.fillRect(x + 4, y + 4, cw - 8, ch - 8);
    ctx.strokeStyle = '#d7b067';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 10, y + 10, cw - 20, ch - 20);

    ctx.fillStyle = '#d7b067';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EDIFICIO', x + cw * 0.5, y + ch * 0.30);

    ctx.fillStyle = '#f8f2e4';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText(`#${String(b.id).padStart(2, '0')}`, x + cw * 0.5, y + ch * 0.66);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeRoomHelpers(B, mx = 1) {
  const sbox = (b, x0, x1, y0, y1, z0, z1) => addSpanBox(b, x0, x1, y0, y1, z0, z1, mx);
  const box = (b, cx, cy, cz, w, h, d, ry = 0) => addBox(b, cx * mx, cy, cz, w, h, d, ry * mx);
  const atlas = (b, x, y, z, w, h, ry, col, row) => addAtlasPlane(b, x, y, z, w, h, ry, col, row, 2, 2, mx);

  const addWindowAssembly = (axis, fixedPos, s0, s1, y0, y1, outDir = 1) => {
    const t = 0.04;
    const len = s1 - s0;
    const h = y1 - y0;
    const sm = (s0 + s1) * 0.5;
    const ym = (y0 + y1) * 0.5;
    if (axis === 'z') {
      sbox(B.metalDark, s0, s1, y0, y0 + 0.05, fixedPos - 0.14, fixedPos + 0.14);
      sbox(B.metalDark, s0, s1, y1 - 0.05, y1, fixedPos - 0.14, fixedPos + 0.14);
      sbox(B.metalDark, s0, s0 + 0.05, y0, y1, fixedPos - 0.14, fixedPos + 0.14);
      sbox(B.metalDark, s1 - 0.05, s1, y0, y1, fixedPos - 0.14, fixedPos + 0.14);
      sbox(B.metalDark, sm - 0.025, sm + 0.025, y0 + 0.05, y1 - 0.05, fixedPos - 0.05, fixedPos + 0.05);
      sbox(B.brass, s0 + 0.05, s1 - 0.05, y1 - 0.44, y1 - 0.40, fixedPos - 0.04, fixedPos + 0.04);
      // Outer architectural sill
      sbox(B.marbleWhite, s0 - 0.08, s1 + 0.08, y0 - 0.06, y0 + 0.01, fixedPos + outDir * 0.05, fixedPos + outDir * 0.23);
      sbox(B.glass, s0 + 0.04, s1 - 0.04, y0 + 0.04, y1 - 0.04, fixedPos - 0.015, fixedPos + 0.015);
      sbox(B.collSolid, s0, s1, y0, y1, fixedPos - t, fixedPos + t);
    } else {
      sbox(B.metalDark, fixedPos - 0.14, fixedPos + 0.14, y0, y0 + 0.05, s0, s1);
      sbox(B.metalDark, fixedPos - 0.14, fixedPos + 0.14, y1 - 0.05, y1, s0, s1);
      sbox(B.metalDark, fixedPos - 0.14, fixedPos + 0.14, y0, y1, s0, s0 + 0.05);
      sbox(B.metalDark, fixedPos - 0.14, fixedPos + 0.14, y0, y1, s1 - 0.05, s1);
      sbox(B.metalDark, fixedPos - 0.05, fixedPos + 0.05, y0 + 0.05, y1 - 0.05, sm - 0.025, sm + 0.025);
      sbox(B.brass, fixedPos - 0.04, fixedPos + 0.04, y1 - 0.44, y1 - 0.40, s0 + 0.05, s1 - 0.05);
      sbox(B.marbleWhite, fixedPos + outDir * 0.05, fixedPos + outDir * 0.23, y0 - 0.06, y0 + 0.01, s0 - 0.08, s1 + 0.08);
      sbox(B.glass, fixedPos - 0.015, fixedPos + 0.015, y0 + 0.04, y1 - 0.04, s0 + 0.04, s1 - 0.04);
      sbox(B.collSolid, fixedPos - t, fixedPos + t, y0, y1, s0, s1);
    }
    if (y0 < 2.2 && len >= 1.5 && h >= 1.5) {
      // Exterior flower box on F1 windows
      if (axis === 'z') {
        sbox(B.woodTrim, sm - 0.65, sm + 0.65, y0 - 0.34, y0 - 0.07, fixedPos + outDir * 0.14, fixedPos + outDir * 0.40);
        sbox(B.foliage, sm - 0.56, sm + 0.56, y0 - 0.07, y0 + 0.12, fixedPos + outDir * 0.17, fixedPos + outDir * 0.37);
      } else {
        sbox(B.woodTrim, fixedPos + outDir * 0.14, fixedPos + outDir * 0.40, y0 - 0.34, y0 - 0.07, sm - 0.65, sm + 0.65);
        sbox(B.foliage, fixedPos + outDir * 0.17, fixedPos + outDir * 0.37, y0 - 0.07, y0 + 0.12, sm - 0.56, sm + 0.56);
      }
    }
  };

  const addDoorFrame = (axis, fixedPos, s0, s1, baseY, topY = baseY + 2.38, isGlass = true) => {
    if (axis === 'z') {
      sbox(B.metalDark, s0, s0 + 0.07, baseY, topY, fixedPos - 0.14, fixedPos + 0.14);
      sbox(B.metalDark, s1 - 0.07, s1, baseY, topY, fixedPos - 0.14, fixedPos + 0.14);
      sbox(B.metalDark, s0, s1, topY - 0.08, topY, fixedPos - 0.14, fixedPos + 0.14);
      if (isGlass) sbox(B.brass, s0, s1, baseY, baseY + 0.025, fixedPos - 0.12, fixedPos + 0.12);
    } else {
      sbox(B.metalDark, fixedPos - 0.14, fixedPos + 0.14, baseY, topY, s0, s0 + 0.07);
      sbox(B.metalDark, fixedPos - 0.14, fixedPos + 0.14, baseY, topY, s1 - 0.07, s1);
      sbox(B.metalDark, fixedPos - 0.14, fixedPos + 0.14, topY - 0.08, topY, s0, s1);
      if (isGlass) sbox(B.brass, fixedPos - 0.12, fixedPos + 0.12, baseY, baseY + 0.025, s0, s1);
    }
  };

  const addPlant = (x, y, z, s = 0.55) => {
    box(B.marbleWhite, x, y + s * 0.45, z, s * 0.72, s * 0.90, s * 0.72);
    box(B.brass, x, y + s * 0.88, z, s * 0.76, 0.04, s * 0.76);
    box(B.foliage, x, y + s * 1.38, z, s * 1.05, s * 0.92, s * 1.05, 0.35);
    box(B.foliage, x, y + s * 1.75, z, s * 0.74, s * 0.65, s * 0.74, 0.95);
    box(B.collSolid, x, y + s * 0.9, z, s * 0.82, 1.6, s * 0.82);
  };

  const addCeilingGrid = (x0, x1, z0, z1, ceilY, stepX = 3.2, lightPts = []) => {
    const xStart = Math.min(x0, x1);
    const xEnd = Math.max(x0, x1);
    const zStart = Math.min(z0, z1);
    const zEnd = Math.max(z0, z1);
    for (let x = xStart + 1.4; x <= xEnd - 0.8; x += stepX) {
      sbox(B.woodTrim, x - 0.06, x + 0.06, ceilY - 0.11, ceilY, zStart + 0.05, zEnd - 0.05);
    }
    for (const [lx, lz] of lightPts) {
      box(B.metalDark, lx, ceilY - 0.03, lz, 0.88, 0.05, 0.88);
      box(B.glowWarm, lx, ceilY - 0.06, lz, 0.74, 0.03, 0.74);
    }
  };

  // Furnish modular interior clusters safely centered inside clear room regions
  const addLivingSet = (cx, baseY, cz, faceAxis = 'z', faceSign = 1, hasTv = true) => {
    // Rug + sofa + marble coffee table (+ optional TV credenza opposite sofa)
    if (faceAxis === 'z') {
      sbox(B.furnitureMain, cx - 1.55, cx + 1.55, baseY + 0.014, baseY + 0.032, cz - 1.25, cz + 1.25);
      // Sofa backed on -faceSign*0.95
      const sz = cz - faceSign * 0.85;
      sbox(B.furnitureMain, cx - 1.25, cx + 1.25, baseY + 0.10, baseY + 0.44, sz - 0.42, sz + 0.42);
      sbox(B.furnitureMain, cx - 1.25, cx + 1.25, baseY + 0.44, baseY + 0.86, sz - faceSign * 0.42, sz - faceSign * 0.18);
      sbox(B.furnitureAccent, cx - 1.05, cx - 0.65, baseY + 0.44, baseY + 0.66, sz - faceSign * 0.18, sz + faceSign * 0.06);
      sbox(B.wallAccent, cx + 0.65, cx + 1.05, baseY + 0.44, baseY + 0.66, sz - faceSign * 0.18, sz + faceSign * 0.06);
      sbox(B.collSolid, cx - 1.30, cx + 1.30, baseY, baseY + 0.92, sz - 0.46, sz + 0.46);
      // Coffee table
      sbox(B.marbleWhite, cx - 0.62, cx + 0.62, baseY + 0.34, baseY + 0.40, cz + faceSign * 0.12 - 0.34, cz + faceSign * 0.12 + 0.34);
      sbox(B.brass, cx - 0.56, cx + 0.56, baseY + 0.03, baseY + 0.34, cz + faceSign * 0.12 - 0.28, cz + faceSign * 0.12 + 0.28);
      sbox(B.collSolid, cx - 0.66, cx + 0.66, baseY, baseY + 0.45, cz + faceSign * 0.12 - 0.38, cz + faceSign * 0.12 + 0.38);
      if (hasTv) {
        const tz = cz + faceSign * 1.45;
        sbox(B.woodTrim, cx - 1.15, cx + 1.15, baseY + 0.02, baseY + 0.54, tz - 0.24, tz + 0.24);
        sbox(B.metalDark, cx - 0.85, cx + 0.85, baseY + 0.68, baseY + 1.56, tz - 0.04, tz + 0.04);
        atlas(B.signs, cx, baseY + 1.12, tz - faceSign * 0.05, 1.58, 0.82, faceSign > 0 ? Math.PI : 0, 0, 0);
        sbox(B.collSolid, cx - 1.18, cx + 1.18, baseY, baseY + 0.64, tz - 0.28, tz + 0.28);
      }
    } else {
      sbox(B.furnitureMain, cx - 1.25, cx + 1.25, baseY + 0.014, baseY + 0.032, cz - 1.55, cz + 1.55);
      const sx = cx - faceSign * 0.85;
      sbox(B.furnitureMain, sx - 0.42, sx + 0.42, baseY + 0.10, baseY + 0.44, cz - 1.25, cz + 1.25);
      sbox(B.furnitureMain, sx - faceSign * 0.42, sx - faceSign * 0.18, baseY + 0.44, baseY + 0.86, cz - 1.25, cz + 1.25);
      sbox(B.furnitureAccent, sx - faceSign * 0.18, sx + faceSign * 0.06, baseY + 0.44, baseY + 0.66, cz - 1.05, cz - 0.65);
      sbox(B.wallAccent, sx - faceSign * 0.18, sx + faceSign * 0.06, baseY + 0.44, baseY + 0.66, cz + 0.65, cz + 1.05);
      sbox(B.collSolid, sx - 0.46, sx + 0.46, baseY, baseY + 0.92, cz - 1.30, cz + 1.30);
      sbox(B.marbleWhite, cx + faceSign * 0.12 - 0.34, cx + faceSign * 0.12 + 0.34, baseY + 0.34, baseY + 0.40, cz - 0.62, cz + 0.62);
      sbox(B.brass, cx + faceSign * 0.12 - 0.28, cx + faceSign * 0.12 + 0.28, baseY + 0.03, baseY + 0.34, cz - 0.56, cz + 0.56);
      sbox(B.collSolid, cx + faceSign * 0.12 - 0.38, cx + faceSign * 0.12 + 0.38, baseY, baseY + 0.45, cz - 0.66, cz + 0.66);
      if (hasTv) {
        const tx = cx + faceSign * 1.45;
        sbox(B.woodTrim, tx - 0.24, tx + 0.24, baseY + 0.02, baseY + 0.54, cz - 1.15, cz + 1.15);
        sbox(B.metalDark, tx - 0.04, tx + 0.04, baseY + 0.68, baseY + 1.56, cz - 0.85, cz + 0.85);
        atlas(B.signs, tx - faceSign * 0.05, baseY + 1.12, cz, 1.58, 0.82, faceSign > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, 0, 0);
        sbox(B.collSolid, tx - 0.28, tx + 0.28, baseY, baseY + 0.64, cz - 1.18, cz + 1.18);
      }
    }
  };

  const addDiningSet = (cx, baseY, cz, axis = 'z') => {
    const w = axis === 'z' ? 1.24 : 2.10;
    const d = axis === 'z' ? 2.10 : 1.24;
    box(B.woodTrim, cx, baseY + 0.74, cz, w, 0.06, d);
    box(B.metalDark, cx - w * 0.42, baseY + 0.37, cz - d * 0.42, 0.07, 0.74, 0.07);
    box(B.metalDark, cx + w * 0.42, baseY + 0.37, cz - d * 0.42, 0.07, 0.74, 0.07);
    box(B.metalDark, cx - w * 0.42, baseY + 0.37, cz + d * 0.42, 0.07, 0.74, 0.07);
    box(B.metalDark, cx + w * 0.42, baseY + 0.37, cz + d * 0.42, 0.07, 0.74, 0.07);
    if (axis === 'z') {
      for (const dz of [-0.52, 0.52]) {
        box(B.furnitureMain, cx - 0.78, baseY + 0.46, cz + dz, 0.44, 0.08, 0.44);
        box(B.furnitureMain, cx - 0.96, baseY + 0.70, cz + dz, 0.08, 0.44, 0.42);
        box(B.furnitureMain, cx + 0.78, baseY + 0.46, cz + dz, 0.44, 0.08, 0.44);
        box(B.furnitureMain, cx + 0.96, baseY + 0.70, cz + dz, 0.08, 0.44, 0.42);
      }
      sbox(B.collSolid, cx - 1.05, cx + 1.05, baseY, baseY + 0.95, cz - 1.10, cz + 1.10);
    } else {
      for (const dx of [-0.52, 0.52]) {
        box(B.furnitureMain, cx + dx, baseY + 0.46, cz - 0.78, 0.44, 0.08, 0.44);
        box(B.furnitureMain, cx + dx, baseY + 0.70, cz - 0.96, 0.42, 0.44, 0.08);
        box(B.furnitureMain, cx + dx, baseY + 0.46, cz + 0.78, 0.44, 0.08, 0.44);
        box(B.furnitureMain, cx + dx, baseY + 0.70, cz + 0.96, 0.42, 0.44, 0.08);
      }
      sbox(B.collSolid, cx - 1.10, cx + 1.10, baseY, baseY + 0.95, cz - 1.05, cz + 1.05);
    }
  };

  const addKitchenRun = (cx, baseY, cz, axis = 'z', wallSign = -1, len = 3.2) => {
    const hl = len * 0.5;
    if (axis === 'z') {
      const zW = cz + wallSign * 0.34;
      sbox(B.wallAccent, cx - hl + 0.45, cx + hl, baseY + 0.02, baseY + 0.86, zW - 0.34, zW + 0.34);
      sbox(B.marbleWhite, cx - hl + 0.45, cx + hl, baseY + 0.86, baseY + 0.92, zW - 0.36, zW + 0.36);
      sbox(B.metalDark, cx - 0.25, cx + 0.55, baseY + 0.92, baseY + 0.95, zW - 0.22, zW + 0.22);
      sbox(B.metalDark, cx - 0.30, cx + 0.60, baseY + 1.95, baseY + 2.25, zW - 0.24, zW + 0.24);
      // Fridge on -hl end
      sbox(B.metalDark, cx - hl, cx - hl + 0.82, baseY + 0.02, baseY + 2.10, zW - 0.36, zW + 0.36);
      sbox(B.brass, cx - hl + 0.36, cx - hl + 0.42, baseY + 0.14, baseY + 1.95, zW - wallSign * 0.38, zW - wallSign * 0.36);
      sbox(B.collSolid, cx - hl - 0.04, cx + hl + 0.04, baseY, baseY + 2.15, zW - 0.40, zW + 0.40);
    } else {
      const xW = cx + wallSign * 0.34;
      sbox(B.wallAccent, xW - 0.34, xW + 0.34, baseY + 0.02, baseY + 0.86, cz - hl + 0.45, cz + hl);
      sbox(B.marbleWhite, xW - 0.36, xW + 0.36, baseY + 0.86, baseY + 0.92, cz - hl + 0.45, cz + hl);
      sbox(B.metalDark, xW - 0.22, xW + 0.22, baseY + 0.92, baseY + 0.95, cz - 0.25, cz + 0.55);
      sbox(B.metalDark, xW - 0.24, xW + 0.24, baseY + 1.95, baseY + 2.25, cz - 0.30, cz + 0.60);
      sbox(B.metalDark, xW - 0.36, xW + 0.36, baseY + 0.02, baseY + 2.10, cz - hl, cz - hl + 0.82);
      sbox(B.brass, xW - wallSign * 0.38, xW - wallSign * 0.36, baseY + 0.14, baseY + 1.95, cz - hl + 0.36, cz - hl + 0.42);
      sbox(B.collSolid, xW - 0.40, xW + 0.40, baseY, baseY + 2.15, cz - hl - 0.04, cz + hl + 0.04);
    }
  };

  const addBedSet = (cx, baseY, cz, headAxis = 'z', headSign = -1) => {
    if (headAxis === 'z') {
      const hz = cz + headSign * 1.05;
      sbox(B.woodTrim, cx - 1.02, cx + 1.02, baseY + 0.04, baseY + 0.32, cz - 1.08, cz + 1.08);
      sbox(B.furnitureMain, cx - 1.12, cx + 1.12, baseY + 0.32, baseY + 1.18, hz - 0.08, hz + 0.08);
      sbox(B.marbleWhite, cx - 0.96, cx + 0.96, baseY + 0.32, baseY + 0.58, cz - 0.98, cz + 0.98);
      sbox(B.furnitureAccent, cx - 0.98, cx + 0.98, baseY + 0.54, baseY + 0.62, cz - headSign * 0.98, cz + headSign * 0.12);
      for (const nx of [cx - 1.38, cx + 1.38]) {
        box(B.woodTrim, nx, baseY + 0.26, hz - headSign * 0.24, 0.46, 0.50, 0.44);
        box(B.brass, nx, baseY + 0.58, hz - headSign * 0.24, 0.12, 0.16, 0.12);
        box(B.glowWarm, nx, baseY + 0.76, hz - headSign * 0.24, 0.24, 0.20, 0.24);
      }
      sbox(B.collSolid, cx - 1.62, cx + 1.62, baseY, baseY + 1.18, cz - 1.12, cz + 1.12);
    } else {
      const hx = cx + headSign * 1.05;
      sbox(B.woodTrim, cx - 1.08, cx + 1.08, baseY + 0.04, baseY + 0.32, cz - 1.02, cz + 1.02);
      sbox(B.furnitureMain, hx - 0.08, hx + 0.08, baseY + 0.32, baseY + 1.18, cz - 1.12, cz + 1.12);
      sbox(B.marbleWhite, cx - 0.98, cx + 0.98, baseY + 0.32, baseY + 0.58, cz - 0.96, cz + 0.96);
      sbox(B.furnitureAccent, cx - headSign * 0.98, cx + headSign * 0.12, baseY + 0.54, baseY + 0.62, cz - 0.98, cz + 0.98);
      for (const nz of [cz - 1.38, cz + 1.38]) {
        box(B.woodTrim, hx - headSign * 0.24, baseY + 0.26, nz, 0.44, 0.50, 0.46);
        box(B.brass, hx - headSign * 0.24, baseY + 0.58, nz, 0.12, 0.16, 0.12);
        box(B.glowWarm, hx - headSign * 0.24, baseY + 0.76, nz, 0.24, 0.20, 0.24);
      }
      sbox(B.collSolid, cx - 1.12, cx + 1.12, baseY, baseY + 1.18, cz - 1.62, cz + 1.62);
    }
  };

  const addDeskSet = (cx, baseY, cz, axis = 'x', faceSign = 1) => {
    const ry = axis === 'x' ? (faceSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : (faceSign > 0 ? 0 : Math.PI);
    if (axis === 'x') {
      box(B.woodTrim, cx, baseY + 0.73, cz, 0.68, 0.06, 1.36);
      box(B.metalDark, cx, baseY + 0.36, cz - 0.60, 0.60, 0.72, 0.08);
      box(B.metalDark, cx, baseY + 0.36, cz + 0.60, 0.60, 0.72, 0.08);
      box(B.metalDark, cx - faceSign * 0.15, baseY + 1.02, cz, 0.05, 0.44, 0.76);
      atlas(B.signs, cx - faceSign * 0.11, baseY + 1.02, cz, 0.70, 0.38, ry, 0, 1);
      box(B.wallAccent, cx + faceSign * 0.62, baseY + 0.46, cz, 0.46, 0.08, 0.46);
      box(B.wallAccent, cx + faceSign * 0.82, baseY + 0.72, cz, 0.08, 0.46, 0.44);
      sbox(B.collSolid, cx - 0.40, cx + 0.88, baseY, baseY + 1.1, cz - 0.72, cz + 0.72);
    } else {
      box(B.woodTrim, cx, baseY + 0.73, cz, 1.36, 0.06, 0.68);
      box(B.metalDark, cx - 0.60, baseY + 0.36, cz, 0.08, 0.72, 0.60);
      box(B.metalDark, cx + 0.60, baseY + 0.36, cz, 0.08, 0.72, 0.60);
      box(B.metalDark, cx, baseY + 1.02, cz - faceSign * 0.15, 0.76, 0.44, 0.05);
      atlas(B.signs, cx, baseY + 1.02, cz - faceSign * 0.11, 0.70, 0.38, ry, 0, 1);
      box(B.wallAccent, cx, baseY + 0.46, cz + faceSign * 0.62, 0.46, 0.08, 0.46);
      box(B.wallAccent, cx, baseY + 0.72, cz + faceSign * 0.82, 0.44, 0.46, 0.08);
      sbox(B.collSolid, cx - 0.72, cx + 0.72, baseY, baseY + 1.1, cz - 0.40, cz + 0.88);
    }
  };

  const addBathSet = (cx, baseY, cz, axis = 'x', wallSign = -1) => {
    if (axis === 'x') {
      const wx = cx + wallSign * 0.34;
      sbox(B.woodTrim, wx - 0.30, wx + 0.30, baseY + 0.42, baseY + 0.84, cz - 0.72, cz + 0.72);
      sbox(B.marbleWhite, wx - 0.32, wx + 0.32, baseY + 0.84, baseY + 0.90, cz - 0.75, cz + 0.75);
      sbox(B.glowWarm, wx + wallSign * 0.28, wx + wallSign * 0.34, baseY + 1.15, baseY + 2.02, cz - 0.62, cz + 0.62);
      sbox(B.glass, wx + wallSign * 0.22, wx + wallSign * 0.26, baseY + 1.21, baseY + 1.96, cz - 0.56, cz + 0.56);
      // Ceramic WC beside vanity
      const tx = cx + wallSign * 0.32;
      const tz = cz + 1.12;
      box(B.marbleWhite, tx, baseY + 0.22, tz, 0.46, 0.40, 0.42);
      box(B.marbleWhite, tx + wallSign * 0.14, baseY + 0.58, tz, 0.18, 0.46, 0.40);
      sbox(B.collSolid, wx - 0.36, wx + 0.36, baseY, baseY + 1.0, cz - 0.78, cz + 1.38);
    } else {
      const wz = cz + wallSign * 0.34;
      sbox(B.woodTrim, cx - 0.72, cx + 0.72, baseY + 0.42, baseY + 0.84, wz - 0.30, wz + 0.30);
      sbox(B.marbleWhite, cx - 0.75, cx + 0.75, baseY + 0.84, baseY + 0.90, wz - 0.32, wz + 0.32);
      sbox(B.glowWarm, cx - 0.62, cx + 0.62, baseY + 1.15, baseY + 2.02, wz + wallSign * 0.28, wz + wallSign * 0.34);
      sbox(B.glass, cx - 0.56, cx + 0.56, baseY + 1.21, baseY + 1.96, wz + wallSign * 0.22, wz + wallSign * 0.26);
      const tz = cz + wallSign * 0.32;
      const tx = cx + 1.12;
      box(B.marbleWhite, tx, baseY + 0.22, tz, 0.42, 0.40, 0.46);
      box(B.marbleWhite, tx, baseY + 0.58, tz + wallSign * 0.14, 0.40, 0.46, 0.18);
      sbox(B.collSolid, cx - 0.78, cx + 1.38, baseY, baseY + 1.0, wz - 0.36, wz + 0.36);
    }
  };

  const addCompactLounge = (cx, baseY, cz, faceAxis = 'z', faceSign = 1) => {
    if (faceAxis === 'z') {
      sbox(B.furnitureMain, cx - 1.20, cx + 1.20, baseY + 0.014, baseY + 0.032, cz - 0.95, cz + 0.95);
      const sz = cz - faceSign * 0.55;
      sbox(B.furnitureAccent, cx - 0.88, cx + 0.88, baseY + 0.10, baseY + 0.44, sz - 0.36, sz + 0.36);
      sbox(B.furnitureAccent, cx - 0.88, cx + 0.88, baseY + 0.44, baseY + 0.82, sz - faceSign * 0.36, sz - faceSign * 0.14);
      sbox(B.collSolid, cx - 0.92, cx + 0.92, baseY, baseY + 0.86, sz - 0.40, sz + 0.40);
      sbox(B.marbleWhite, cx - 0.48, cx + 0.48, baseY + 0.34, baseY + 0.40, cz + faceSign * 0.36 - 0.28, cz + faceSign * 0.36 + 0.28);
      sbox(B.brass, cx - 0.42, cx + 0.42, baseY + 0.03, baseY + 0.34, cz + faceSign * 0.36 - 0.24, cz + faceSign * 0.36 + 0.24);
      sbox(B.collSolid, cx - 0.52, cx + 0.52, baseY, baseY + 0.42, cz + faceSign * 0.36 - 0.32, cz + faceSign * 0.36 + 0.32);
    } else {
      sbox(B.furnitureMain, cx - 0.95, cx + 0.95, baseY + 0.014, baseY + 0.032, cz - 1.20, cz + 1.20);
      const sx = cx - faceSign * 0.55;
      sbox(B.furnitureAccent, sx - 0.36, sx + 0.36, baseY + 0.10, baseY + 0.44, cz - 0.88, cz + 0.88);
      sbox(B.furnitureAccent, sx - faceSign * 0.36, sx - faceSign * 0.14, baseY + 0.44, baseY + 0.82, cz - 0.88, cz + 0.88);
      sbox(B.collSolid, sx - 0.40, sx + 0.40, baseY, baseY + 0.86, cz - 0.92, cz + 0.92);
      sbox(B.marbleWhite, cx + faceSign * 0.36 - 0.28, cx + faceSign * 0.36 + 0.28, baseY + 0.34, baseY + 0.40, cz - 0.48, cz + 0.48);
      sbox(B.brass, cx + faceSign * 0.36 - 0.24, cx + faceSign * 0.36 + 0.24, baseY + 0.03, baseY + 0.34, cz - 0.42, cz + 0.42);
      sbox(B.collSolid, cx + faceSign * 0.36 - 0.32, cx + faceSign * 0.36 + 0.32, baseY, baseY + 0.42, cz - 0.52, cz + 0.52);
    }
  };

  const addWardrobe = (cx, baseY, cz, axis = 'z', wallSign = -1, len = 2.0) => {
    const hl = len * 0.5;
    if (axis === 'z') {
      const wz = cz + wallSign * 0.28;
      sbox(B.woodTrim, cx - hl, cx + hl, baseY + 0.02, baseY + 2.15, wz - 0.28, wz + 0.28);
      sbox(B.brass, cx - 0.08, cx - 0.03, baseY + 0.85, baseY + 1.35, wz - wallSign * 0.30, wz - wallSign * 0.28);
      sbox(B.brass, cx + 0.03, cx + 0.08, baseY + 0.85, baseY + 1.35, wz - wallSign * 0.30, wz - wallSign * 0.28);
      sbox(B.collSolid, cx - hl - 0.03, cx + hl + 0.03, baseY, baseY + 2.18, wz - 0.31, wz + 0.31);
    } else {
      const wx = cx + wallSign * 0.28;
      sbox(B.woodTrim, wx - 0.28, wx + 0.28, baseY + 0.02, baseY + 2.15, cz - hl, cz + hl);
      sbox(B.brass, wx - wallSign * 0.30, wx - wallSign * 0.28, baseY + 0.85, baseY + 1.35, cz - 0.08, cz - 0.03);
      sbox(B.brass, wx - wallSign * 0.30, wx - wallSign * 0.28, baseY + 0.85, baseY + 1.35, cz + 0.03, cz + 0.08);
      sbox(B.collSolid, wx - 0.31, wx + 0.31, baseY, baseY + 2.18, cz - hl - 0.03, cz + hl + 0.03);
    }
  };

  const addBookshelf = (cx, baseY, cz, axis = 'z', wallSign = -1, len = 2.0) => {
    const hl = len * 0.5;
    if (axis === 'z') {
      const wz = cz + wallSign * 0.20;
      sbox(B.metalDark, cx - hl, cx - hl + 0.05, baseY + 0.02, baseY + 2.05, wz - 0.20, wz + 0.20);
      sbox(B.metalDark, cx + hl - 0.05, cx + hl, baseY + 0.02, baseY + 2.05, wz - 0.20, wz + 0.20);
      for (const sy of [0.15, 0.65, 1.15, 1.65, 2.02]) {
        sbox(B.woodTrim, cx - hl, cx + hl, baseY + sy, baseY + sy + 0.04, wz - 0.19, wz + 0.19);
      }
      sbox(B.furnitureAccent, cx - hl * 0.55, cx - hl * 0.15, baseY + 0.69, baseY + 0.98, wz - 0.12, wz + 0.12);
      sbox(B.wallAccent, cx + hl * 0.20, cx + hl * 0.60, baseY + 1.19, baseY + 1.48, wz - 0.12, wz + 0.12);
      sbox(B.collSolid, cx - hl - 0.03, cx + hl + 0.03, baseY, baseY + 2.08, wz - 0.23, wz + 0.23);
    } else {
      const wx = cx + wallSign * 0.20;
      sbox(B.metalDark, wx - 0.20, wx + 0.20, baseY + 0.02, baseY + 2.05, cz - hl, cz - hl + 0.05);
      sbox(B.metalDark, wx - 0.20, wx + 0.20, baseY + 0.02, baseY + 2.05, cz + hl - 0.05, cz + hl);
      for (const sy of [0.15, 0.65, 1.15, 1.65, 2.02]) {
        sbox(B.woodTrim, wx - 0.19, wx + 0.19, baseY + sy, baseY + sy + 0.04, cz - hl, cz + hl);
      }
      sbox(B.furnitureAccent, wx - 0.12, wx + 0.12, baseY + 0.69, baseY + 0.98, cz - hl * 0.55, cz - hl * 0.15);
      sbox(B.wallAccent, wx - 0.12, wx + 0.12, baseY + 1.19, baseY + 1.48, cz + hl * 0.20, cz + hl * 0.60);
      sbox(B.collSolid, wx - 0.23, wx + 0.23, baseY, baseY + 2.08, cz - hl - 0.03, cz + hl + 0.03);
    }
  };

  const addConsoleTable = (cx, baseY, cz, axis = 'z', wallSign = -1) => {
    if (axis === 'z') {
      const wz = cz + wallSign * 0.22;
      sbox(B.metalDark, cx - 0.72, cx - 0.66, baseY + 0.02, baseY + 0.80, wz - 0.18, wz + 0.18);
      sbox(B.metalDark, cx + 0.66, cx + 0.72, baseY + 0.02, baseY + 0.80, wz - 0.18, wz + 0.18);
      sbox(B.marbleWhite, cx - 0.78, cx + 0.78, baseY + 0.80, baseY + 0.86, wz - 0.22, wz + 0.22);
      box(B.brass, cx - 0.42, baseY + 0.96, wz, 0.12, 0.20, 0.12);
      box(B.glowWarm, cx - 0.42, baseY + 1.16, wz, 0.24, 0.20, 0.24);
      atlas(B.signs, cx, baseY + 1.55, wz - wallSign * 0.19, 1.10, 0.82, wallSign > 0 ? Math.PI : 0, 1, 1);
      sbox(B.collSolid, cx - 0.82, cx + 0.82, baseY, baseY + 1.0, wz - 0.25, wz + 0.25);
    } else {
      const wx = cx + wallSign * 0.22;
      sbox(B.metalDark, wx - 0.18, wx + 0.18, baseY + 0.02, baseY + 0.80, cz - 0.72, cz - 0.66);
      sbox(B.metalDark, wx - 0.18, wx + 0.18, baseY + 0.02, baseY + 0.80, cz + 0.66, cz + 0.72);
      sbox(B.marbleWhite, wx - 0.22, wx + 0.22, baseY + 0.80, baseY + 0.86, cz - 0.78, cz + 0.78);
      box(B.brass, wx, baseY + 0.96, cz - 0.42, 0.12, 0.20, 0.12);
      box(B.glowWarm, wx, baseY + 1.16, cz - 0.42, 0.24, 0.20, 0.24);
      atlas(B.signs, wx - wallSign * 0.19, baseY + 1.55, cz, 1.10, 0.82, wallSign > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, 1, 1);
      sbox(B.collSolid, wx - 0.25, wx + 0.25, baseY, baseY + 1.0, cz - 0.82, cz + 0.82);
    }
  };

  const addPatioLounge = (cx, baseY, cz) => {
    // Outdoor teak platform rug + two resort lounge chairs + low coffee table + pergola frame
    sbox(B.woodTrim, cx - 1.65, cx + 1.65, baseY + 0.02, baseY + 0.05, cz - 1.45, cz + 1.45);
    sbox(B.marbleWhite, cx - 0.45, cx + 0.45, baseY + 0.34, baseY + 0.40, cz - 0.45, cz + 0.45);
    sbox(B.metalDark, cx - 0.38, cx + 0.38, baseY + 0.05, baseY + 0.34, cz - 0.38, cz + 0.38);
    sbox(B.collSolid, cx - 0.48, cx + 0.48, baseY, baseY + 0.45, cz - 0.48, cz + 0.48);
    for (const sx of [-1.05, 1.05]) {
      const sign = sx < 0 ? -1 : 1;
      sbox(B.woodTrim, cx + sx - 0.42, cx + sx + 0.42, baseY + 0.08, baseY + 0.36, cz - 0.52, cz + 0.52);
      sbox(B.furnitureMain, cx + sx - 0.38, cx + sx + 0.38, baseY + 0.36, baseY + 0.46, cz - 0.48, cz + 0.48);
      sbox(B.furnitureMain, cx + sx + sign * 0.20, cx + sx + sign * 0.42, baseY + 0.46, baseY + 0.84, cz - 0.46, cz + 0.46);
      sbox(B.collSolid, cx + sx - 0.46, cx + sx + 0.46, baseY, baseY + 0.88, cz - 0.55, cz + 0.55);
    }
  };

  // Architectural portico, grounded entry plinth + deep stone steps + canopy + sconces
  const addEntryPortico = (px, py, pz, outAxis, outSign, spanW = 3.2, depth = 2.6, canopyY = 3.25) => {
    const hw = spanW * 0.5;
    if (outAxis === 'x') {
      const xStart = outSign > 0 ? px : px - depth;
      const xEnd = outSign > 0 ? px + depth : px;
      const xStepEdge = outSign > 0 ? xEnd : xStart;
      // Deep stone plinth so building never floats even on slopes
      sbox(B.plinthStone, xStart, xEnd, py - 1.25, py + 0.02, pz - hw, pz + hw);
      sbox(B.terrazzo, xStart + 0.06, xEnd - 0.06, py + 0.01, py + 0.035, pz - hw + 0.06, pz + hw - 0.06);
      sbox(B.walkStone, xStart, xEnd, py - 0.02, py + 0.035, pz - hw, pz + hw);
      // 4 deep exterior stair steps leading off the portico
      for (let st = 0; st < 4; st++) {
        const stepOut = xStepEdge + outSign * (st * 0.44);
        const sA = outSign > 0 ? stepOut : stepOut - 0.44;
        const sB = outSign > 0 ? stepOut + 0.44 : stepOut;
        const sy = py - (st + 1) * 0.22;
        sbox(B.plinthStone, sA, sB, py - 1.35, sy, pz - hw + 0.25, pz + hw - 0.25);
        sbox(B.walkStone, sA, sB, sy - 0.04, sy, pz - hw + 0.25, pz + hw - 0.25);
      }
      // Cantilevered canopy + steel columns + warm soffit lights + flanking sconces
      const cxA = outSign > 0 ? px - 0.1 : px - depth - 0.25;
      const cxB = outSign > 0 ? px + depth + 0.25 : px + 0.1;
      sbox(B.metalDark, cxA, cxB, py + canopyY, py + canopyY + 0.16, pz - hw - 0.20, pz + hw + 0.20);
      sbox(B.woodTrim, cxA + 0.1, cxB - 0.1, py + canopyY - 0.05, py + canopyY, pz - hw - 0.05, pz + hw + 0.05);
      sbox(B.glowWarm, (cxA + cxB) * 0.5 - 0.35, (cxA + cxB) * 0.5 + 0.35, py + canopyY - 0.07, py + canopyY - 0.03, pz - hw * 0.65, pz + hw * 0.65);
      // Front columns
      const colX = outSign > 0 ? cxB - 0.22 : cxA + 0.22;
      for (const cz of [pz - hw + 0.12, pz + hw - 0.12]) {
        box(B.metalDark, colX, py + canopyY * 0.5, cz, 0.14, canopyY, 0.14);
        box(B.collSolid, colX, py + 1.2, cz, 0.18, 2.4, 0.18);
      }
      // Exterior wall sconces
      for (const sz of [pz - 1.18, pz + 1.18]) {
        box(B.metalDark, px + outSign * 0.12, py + 2.08, sz, 0.10, 0.24, 0.14);
        box(B.glowWarm, px + outSign * 0.15, py + 2.04, sz, 0.08, 0.16, 0.10);
      }
    } else {
      const zStart = outSign > 0 ? pz : pz - depth;
      const zEnd = outSign > 0 ? pz + depth : pz;
      const zStepEdge = outSign > 0 ? zEnd : zStart;
      sbox(B.plinthStone, px - hw, px + hw, py - 1.25, py + 0.02, zStart, zEnd);
      sbox(B.terrazzo, px - hw + 0.06, px + hw - 0.06, py + 0.01, py + 0.035, zStart + 0.06, zEnd - 0.06);
      sbox(B.walkStone, px - hw, px + hw, py - 0.02, py + 0.035, zStart, zEnd);
      for (let st = 0; st < 4; st++) {
        const stepOut = zStepEdge + outSign * (st * 0.44);
        const sA = outSign > 0 ? stepOut : stepOut - 0.44;
        const sB = outSign > 0 ? stepOut + 0.44 : stepOut;
        const sy = py - (st + 1) * 0.22;
        sbox(B.plinthStone, px - hw + 0.25, px + hw - 0.25, py - 1.35, sy, sA, sB);
        sbox(B.walkStone, px - hw + 0.25, px + hw - 0.25, sy - 0.04, sy, sA, sB);
      }
      const czA = outSign > 0 ? pz - 0.1 : pz - depth - 0.25;
      const czB = outSign > 0 ? pz + depth + 0.25 : pz + 0.1;
      sbox(B.metalDark, px - hw - 0.20, px + hw + 0.20, py + canopyY, py + canopyY + 0.16, czA, czB);
      sbox(B.woodTrim, px - hw - 0.05, px + hw + 0.05, py + canopyY - 0.05, py + canopyY, czA + 0.1, czB - 0.1);
      sbox(B.glowWarm, px - hw * 0.65, px + hw * 0.65, py + canopyY - 0.07, py + canopyY - 0.03, (czA + czB) * 0.5 - 0.35, (czA + czB) * 0.5 + 0.35);
      const colZ = outSign > 0 ? czB - 0.22 : czA + 0.22;
      for (const cx of [px - hw + 0.12, px + hw - 0.12]) {
        box(B.metalDark, cx, py + canopyY * 0.5, colZ, 0.14, canopyY, 0.14);
        box(B.collSolid, cx, py + 1.2, colZ, 0.18, 2.4, 0.18);
      }
      for (const sx of [px - 1.18, px + 1.18]) {
        box(B.metalDark, sx, py + 2.08, pz + outSign * 0.12, 0.14, 0.24, 0.10);
        box(B.glowWarm, sx, py + 2.04, pz + outSign * 0.15, 0.10, 0.16, 0.08);
      }
    }
  };

  // Architectural terrace/patio stone deck + glass & brass railing
  const addTerraceDeck = (x0, x1, y, z0, z1, railEdges = ['n', 's', 'w', 'e']) => {
    sbox(B.woodTrim, x0 + 0.12, x1 - 0.12, y - 0.01, y + 0.03, z0 + 0.12, z1 - 0.12);
    sbox(B.walkStone, x0 + 0.12, x1 - 0.12, y - 0.02, y + 0.032, z0 + 0.12, z1 - 0.12);
    const rh = 1.05;
    if (railEdges.includes('n')) {
      sbox(B.glass, x0 + 0.18, x1 - 0.18, y + 0.06, y + rh - 0.06, z0 + 0.14, z0 + 0.18);
      sbox(B.brass, x0 + 0.15, x1 - 0.15, y + rh - 0.05, y + rh, z0 + 0.12, z0 + 0.20);
      sbox(B.collSolid, x0 + 0.15, x1 - 0.15, y, y + rh, z0 + 0.10, z0 + 0.22);
    }
    if (railEdges.includes('s')) {
      sbox(B.glass, x0 + 0.18, x1 - 0.18, y + 0.06, y + rh - 0.06, z1 - 0.18, z1 - 0.14);
      sbox(B.brass, x0 + 0.15, x1 - 0.15, y + rh - 0.05, y + rh, z1 - 0.20, z1 - 0.12);
      sbox(B.collSolid, x0 + 0.15, x1 - 0.15, y, y + rh, z1 - 0.22, z1 - 0.10);
    }
    if (railEdges.includes('w')) {
      sbox(B.glass, x0 + 0.14, x0 + 0.18, y + 0.06, y + rh - 0.06, z0 + 0.18, z1 - 0.18);
      sbox(B.brass, x0 + 0.12, x0 + 0.20, y + rh - 0.05, y + rh, z0 + 0.15, z1 - 0.15);
      sbox(B.collSolid, x0 + 0.10, x0 + 0.22, y, y + rh, z0 + 0.15, z1 - 0.15);
    }
    if (railEdges.includes('e')) {
      sbox(B.glass, x1 - 0.18, x1 - 0.14, y + 0.06, y + rh - 0.06, z0 + 0.18, z1 - 0.18);
      sbox(B.brass, x1 - 0.20, x1 - 0.12, y + rh - 0.05, y + rh, z0 + 0.15, z1 - 0.15);
      sbox(B.collSolid, x1 - 0.22, x1 - 0.10, y, y + rh, z0 + 0.15, z1 - 0.15);
    }
  };

  // Glass & brass safety balustrade along upper-floor stairwell openings
  const addStairGuardRail = (x0, x1, y, z0, z1, edges = []) => {
    const rh = 1.02;
    if (edges.includes('n')) {
      sbox(B.glass, x0, x1, y + 0.04, y + rh - 0.05, z0 - 0.02, z0 + 0.02);
      sbox(B.brass, x0, x1, y + rh - 0.05, y + rh, z0 - 0.04, z0 + 0.04);
      sbox(B.collSolid, x0, x1, y, y + rh, z0 - 0.06, z0 + 0.06);
    }
    if (edges.includes('s')) {
      sbox(B.glass, x0, x1, y + 0.04, y + rh - 0.05, z1 - 0.02, z1 + 0.02);
      sbox(B.brass, x0, x1, y + rh - 0.05, y + rh, z1 - 0.04, z1 + 0.04);
      sbox(B.collSolid, x0, x1, y, y + rh, z1 - 0.06, z1 + 0.06);
    }
    if (edges.includes('w')) {
      sbox(B.glass, x0 - 0.02, x0 + 0.02, y + 0.04, y + rh - 0.05, z0, z1);
      sbox(B.brass, x0 - 0.04, x0 + 0.04, y + rh - 0.05, y + rh, z0, z1);
      sbox(B.collSolid, x0 - 0.06, x0 + 0.06, y, y + rh, z0, z1);
    }
    if (edges.includes('e')) {
      sbox(B.glass, x1 - 0.02, x1 + 0.02, y + 0.04, y + rh - 0.05, z0, z1);
      sbox(B.brass, x1 - 0.04, x1 + 0.04, y + rh - 0.05, y + rh, z0, z1);
      sbox(B.collSolid, x1 - 0.06, x1 + 0.06, y, y + rh, z0, z1);
    }
  };

  // Wooden stair treads & stepped brass handrails aligned to real ramp direction
  const addStairTreads = (x0, x1, y0, y1, z0, z1, alongAxis = 'x', riseDir = 1, steps = 16, railEdges = []) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const dy = y1 - y0;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const sy = y0 + dy * ((s + 0.5) / steps);
      if (alongAxis === 'x') {
        const sx0 = riseDir > 0 ? x0 + dx * t0 : x1 - dx * t1;
        const sx1 = riseDir > 0 ? x0 + dx * t1 : x1 - dx * t0;
        sbox(B.woodTrim, sx0, sx1, sy - 0.04, sy + 0.025, z0 + 0.06, z1 - 0.06);
        for (const edge of railEdges) {
          const rz = edge === 'n' ? z0 + 0.06 : z1 - 0.06;
          if (s % 2 === 0 || s === steps - 1) {
            sbox(B.metalDark, (sx0 + sx1) * 0.5 - 0.02, (sx0 + sx1) * 0.5 + 0.02, sy + 0.02, sy + 0.92, rz - 0.02, rz + 0.02);
          }
          sbox(B.brass, sx0, sx1, sy + 0.90, sy + 0.95, rz - 0.03, rz + 0.03);
        }
      } else {
        const sz0 = riseDir > 0 ? z0 + dz * t0 : z1 - dz * t1;
        const sz1 = riseDir > 0 ? z0 + dz * t1 : z1 - dz * t0;
        sbox(B.woodTrim, x0 + 0.06, x1 - 0.06, sy - 0.04, sy + 0.025, sz0, sz1);
        for (const edge of railEdges) {
          const rx = edge === 'w' ? x0 + 0.06 : x1 - 0.06;
          if (s % 2 === 0 || s === steps - 1) {
            sbox(B.metalDark, rx - 0.02, rx + 0.02, sy + 0.02, sy + 0.92, (sz0 + sz1) * 0.5 - 0.02, (sz0 + sz1) * 0.5 + 0.02);
          }
          sbox(B.brass, rx - 0.03, rx + 0.03, sy + 0.90, sy + 0.95, sz0, sz1);
        }
      }
    }
  };

  return {
    sbox, box, atlas, addWindowAssembly, addDoorFrame, addPlant, addCeilingGrid,
    addLivingSet, addCompactLounge, addDiningSet, addKitchenRun, addBedSet,
    addDeskSet, addBathSet, addWardrobe, addBookshelf, addConsoleTable,
    addPatioLounge, addEntryPortico, addTerraceDeck, addStairGuardRail, addStairTreads,
  };
}

function makeBuilders() {
  return {
    floorMain: createBuilder(),
    floorBath: createBuilder(),
    terrazzo: createBuilder(),
    walkStone: createBuilder(),
    plinthStone: createBuilder(),
    woodTrim: createBuilder(),
    plaster: createBuilder(),
    wallAccent: createBuilder(),
    furnitureMain: createBuilder(),
    furnitureAccent: createBuilder(),
    metalDark: createBuilder(),
    brass: createBuilder(),
    marbleWhite: createBuilder(),
    foliage: createBuilder(),
    glowWarm: createBuilder(),
    glass: createBuilder(),
    signs: createBuilder(),
    collSolid: createBuilder(),
  };
}

function finalizeTemplate(B, doorSpecs, plaqueSpec, lightF1, lightF2 = null) {
  const geos = {};
  for (const [k, b] of Object.entries(B)) {
    if (k === 'collSolid' || k === 'walkStone') continue;
    geos[k] = finalizeBuilder(b);
  }
  return {
    geos,
    collPos: B.collSolid.pos,
    collIdx: B.collSolid.idx,
    floorTris: [B.floorMain, B.floorBath, B.terrazzo, B.walkStone].filter((x) => x.vCount > 0),
    doorSpecs,
    plaqueSpec,
    lightF1,
    lightF2,
  };
}

// =========================================================================
// M1: Pabellón Residencial (17×25m, 1 planta, acceso Este X=+5.85 Z=-1.50)
// =========================================================================
function buildTemplateM1() {
  const B = makeBuilders();
  const H = makeRoomHelpers(B, 1);

  H.addEntryPortico(5.98, F1, -1.50, 'x', 1, 3.0, 2.55, 3.35);
  H.sbox(B.woodTrim, 5.96, 6.04, F1 + 0.1, F1 + 3.4, -3.20, -2.55);
  H.sbox(B.woodTrim, 5.96, 6.04, F1 + 0.1, F1 + 3.4, -0.45, 0.25);

  // 9 Flush Windows
  H.addWindowAssembly('x', 5.855, -10.00, -8.00, 1.00, 3.00, 1);
  H.addWindowAssembly('x', 5.855, -5.35, -3.35, 1.00, 3.00, 1);
  H.addWindowAssembly('x', 5.855, 3.50, 5.50, 1.00, 3.00, 1);
  H.addWindowAssembly('x', 5.855, 6.25, 8.25, 1.00, 3.00, 1);
  H.addWindowAssembly('x', -7.90, -10.00, -8.00, 1.00, 3.00, -1);
  H.addWindowAssembly('x', -7.90, 1.50, 3.50, 1.00, 3.00, -1);
  H.addWindowAssembly('x', -7.90, 8.25, 10.25, 1.00, 3.00, -1);
  H.addWindowAssembly('z', -11.88, -2.27, -0.27, 1.00, 3.00, -1);
  H.addWindowAssembly('z', 11.87, -4.57, -2.57, 1.00, 3.00, 1);

  // Floors & Ceiling Coffers
  H.sbox(B.terrazzo, 0.50, 5.70, F1 - 0.01, F1 + 0.02, -5.70, 5.70);
  H.sbox(B.floorMain, -7.74, 5.70, F1 - 0.01, F1 + 0.018, -11.72, -6.02);
  H.sbox(B.floorMain, 0.50, 5.70, F1 - 0.01, F1 + 0.018, 6.02, 11.72);
  H.sbox(B.floorMain, -7.74, 0.20, F1 - 0.01, F1 + 0.018, -5.70, -3.05);
  H.sbox(B.floorBath, -7.74, 0.20, F1 - 0.01, F1 + 0.02, -2.70, -0.30);
  H.sbox(B.floorMain, -7.74, 0.20, F1 - 0.01, F1 + 0.018, 0.02, 5.70);
  H.sbox(B.floorMain, -7.74, 0.20, F1 - 0.01, F1 + 0.018, 6.02, 11.72);
  H.addCeilingGrid(-7.6, 5.6, -11.6, 11.6, CEIL_H, 3.2, [
    [3.1, -8.8], [3.1, -1.5], [3.1, 3.0], [3.1, 8.8],
    [-3.8, -8.8], [-3.8, -4.3], [-3.8, -1.5], [-3.8, 2.8], [-3.8, 8.8],
  ]);

  // North Grand Kitchen, Dining & Family Lounge (open span X[-7.77..5.73], Z[-11.75..-6.00])
  H.addKitchenRun(3.1, F1, -11.00, 'z', -1, 4.0);
  H.addDiningSet(3.1, F1, -8.4, 'z');
  H.addLivingSet(-4.2, F1, -8.8, 'x', 1, true);
  H.addBookshelf(-6.8, F1, -11.45, 'z', -1, 1.8);

  // East Entry Hall, Living Lounge & SE Master Suite (X[0.48..5.73], Z[-5.75..11.75])
  H.addConsoleTable(0.65, F1, -4.1, 'x', -1);
  H.addLivingSet(3.2, F1, 2.2, 'x', -1, true);
  H.addPlant(4.95, F1, -4.6, 0.52);
  H.addPlant(4.95, F1, 5.2, 0.52);
  H.addBedSet(4.35, F1, 8.8, 'x', 1);
  H.addWardrobe(3.0, F1, 11.40, 'z', 1, 2.2);

  // West Wing Rooms (X[-7.77..0.23])
  H.addDeskSet(-6.3, F1, -4.4, 'x', 1); // W Study
  H.addBookshelf(-4.6, F1, -3.22, 'z', 1, 2.2);
  H.addBathSet(-6.98, F1, -1.65, 'x', -1); // W Spa Bath
  H.addBedSet(-5.2, F1, 2.8, 'x', -1); // Mid-W Guest Room
  H.addWardrobe(-2.2, F1, 0.42, 'z', -1, 2.2);
  H.addLivingSet(-3.8, F1, 8.9, 'x', 1, false); // SW Lounge Den
  H.addDeskSet(-6.3, F1, 6.9, 'z', -1);

  const doorSpecs = [
    { id: 'front', label: 'Puerta Principal', axis: 'x', fixedPos: 5.855, s0: -2.40, s1: -0.60, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'hall', label: 'Puerta Vestíbulo', axis: 'x', fixedPos: 0.355, s0: -2.40, s1: -0.60, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'mid', label: 'Puerta Pasillo', axis: 'x', fixedPos: 0.355, s0: 2.00, s1: 3.80, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'se', label: 'Puerta Suite', axis: 'x', fixedPos: 0.355, s0: 8.95, s1: 10.75, floorYOff: 0, isGlass: false, isDouble: true },
    { id: 'ne', label: 'Puerta Comedor', axis: 'z', fixedPos: -5.88, s0: 2.93, s1: 4.73, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'nw', label: 'Puerta Estudio', axis: 'z', fixedPos: -5.88, s0: -2.57, s1: -0.77, floorYOff: 0, isGlass: false, isDouble: true },
    { id: 'sw', label: 'Puerta Sala SO', axis: 'z', fixedPos: 5.88, s0: -4.37, s1: -2.57, floorYOff: 0, isGlass: false, isDouble: true },
  ];
  for (const d of doorSpecs) H.addDoorFrame(d.axis, d.fixedPos, d.s0, d.s1, F1, F1 + 2.48, d.isGlass);

  return finalizeTemplate(
    B,
    doorSpecs,
    { pos: [6.02, 1.72, -3.15], ry: Math.PI * 0.5 },
    [2.8, 3.0, -1.5],
    [-3.5, 3.0, 2.5]
  );
}

// =========================================================================
// M2: Residencia Galería (17×25m, 2 pisos, acceso Este X=+8.00 Z=0.0)
// =========================================================================
function buildTemplateM2() {
  const B = makeBuilders();
  const H = makeRoomHelpers(B, 1);

  H.addEntryPortico(8.12, F1, 0.0, 'x', 1, 3.2, 2.6, 3.35);
  H.sbox(B.woodTrim, 8.10, 8.18, F1 + 0.1, F1 + 7.6, -2.5, -1.25);
  H.sbox(B.woodTrim, 8.10, 8.18, F1 + 0.1, F1 + 7.6, 1.25, 2.5);

  // 12 Windows (F1 & F2)
  H.addWindowAssembly('x', 8.00, 3.13, 5.13, 1.00, 3.00, 1);
  H.addWindowAssembly('x', 8.00, 7.12, 9.12, 1.00, 3.00, 1);
  H.addWindowAssembly('x', 8.00, -5.12, -3.12, 1.00, 3.00, 1);
  H.addWindowAssembly('x', -8.25, -5.13, -3.13, 1.00, 3.00, -1);
  H.addWindowAssembly('x', -8.25, 3.12, 5.12, 1.00, 3.00, -1);
  H.addWindowAssembly('x', -8.25, 7.12, 9.12, 1.00, 3.00, -1);
  H.addWindowAssembly('z', -12.13, -1.08, 0.92, 1.00, 3.00, -1);
  // F2
  H.addWindowAssembly('x', 8.00, -7.12, -5.12, 5.00, 7.00, 1);
  H.addWindowAssembly('x', 8.00, 5.13, 7.12, 5.00, 7.00, 1);
  H.addWindowAssembly('x', -8.25, -5.13, -3.38, 5.00, 7.00, -1);
  H.addWindowAssembly('x', -8.25, 3.12, 5.12, 5.00, 7.00, -1);

  // F1 Floors & Fixed Staircase (real ramp climbs X=+1.92 y=0 -> X=-5.63 y=4, riseDir=-1)
  H.sbox(B.terrazzo, -2.85, 7.85, F1 - 0.01, F1 + 0.02, -1.45, 5.85);
  H.sbox(B.floorMain, -8.10, -3.15, F1 - 0.01, F1 + 0.018, -11.98, -1.75);
  H.sbox(B.floorMain, -2.85, 7.85, F1 - 0.01, F1 + 0.018, -11.98, -1.75);
  H.sbox(B.floorBath, -8.10, -5.90, F1 - 0.01, F1 + 0.02, 2.20, 5.85);
  H.sbox(B.floorMain, -5.60, 7.85, F1 - 0.01, F1 + 0.018, 6.15, 9.72);
  H.sbox(B.floorMain, -8.10, -5.85, F1 - 0.01, F1 + 0.018, 6.15, 11.95);
  H.addStairTreads(-5.60, 1.90, F1, F2, 10.04, 11.96, 'x', -1, 18, ['n']);
  H.addCeilingGrid(-8.0, 7.8, -11.8, 11.8, F1 + CEIL_H, 3.4, [
    [3.8, 0.0], [3.5, -6.5], [-5.5, -6.8], [3.2, 7.8],
  ]);

  // F2 Floors (carving stairwell opening X[-5.63..1.92], Z[9.75..12.00] and excluding pitched F1-hall roof X[1.68..8.12], Z[-3.13..3.12])
  H.sbox(B.floorMain, -8.10, 7.85, F2 - 0.01, F2 + 0.018, -8.85, -1.75);
  H.sbox(B.floorMain, -8.10, 1.65, F2 - 0.01, F2 + 0.018, -1.45, 3.10);
  H.sbox(B.floorMain, -8.10, -5.85, F2 - 0.01, F2 + 0.018, 3.15, 11.95);
  H.sbox(B.floorMain, -5.60, 7.85, F2 - 0.01, F2 + 0.018, 3.40, 8.85);
  H.addCeilingGrid(-8.0, 7.8, -8.7, -1.8, F2 + CEIL_H, 3.4, [[-5.6, -5.2], [2.5, -5.2]]);
  H.addCeilingGrid(-8.0, 1.6, -1.4, 3.1, F2 + CEIL_H, 3.2, [[-2.8, 0.8]]);
  H.addCeilingGrid(-5.6, 7.8, 3.4, 8.8, F2 + CEIL_H, 3.4, [[-2.0, 6.0], [4.5, 6.0]]);

  // F1 Furniture (all clear of walls and doors)
  H.addLivingSet(3.6, F1, 1.8, 'x', -1, true); // Central-East Living Lounge
  H.addConsoleTable(3.2, F1, 5.55, 'z', 1);
  H.addPlant(7.05, F1, -2.1, 0.52);
  H.addPlant(7.05, F1, 2.2, 0.52);
  H.addKitchenRun(4.0, F1, -11.25, 'z', -1, 4.2); // NE Galley Kitchen
  H.addDiningSet(3.4, F1, -5.8, 'z'); // NE Formal Dining
  H.addBookshelf(-1.8, F1, -5.5, 'x', -1, 2.4);
  H.addDeskSet(-6.3, F1, -6.8, 'x', 1); // NW Studio / Study
  H.addCompactLounge(-5.6, F1, -3.6, 'x', -1);
  H.addBathSet(-7.35, F1, 3.85, 'x', -1); // SW Bathroom Alcove
  H.addCompactLounge(3.8, F1, 7.9, 'z', -1); // SE Family Den
  H.addDeskSet(-2.0, F1, 7.9, 'z', 1);

  // F2 Furniture (no floating terrace or roof-clipping furniture; South Grand Suite furnished!)
  H.addBedSet(-5.6, F2, -5.4, 'x', -1); // F2 NW Bedroom
  H.addWardrobe(-5.6, F2, -8.40, 'z', -1, 2.2);
  H.addLivingSet(4.5, F2, -6.1, 'x', 1, true); // F2 NE Grand Lounge (completely inside Z[-8.88..-3.38])
  H.addDeskSet(-0.6, F2, -6.6, 'z', 1);
  H.addPlant(7.05, F2, -8.0, 0.52);
  H.addConsoleTable(-2.8, F2, 2.75, 'z', 1); // F2 Central Hallway
  H.addBedSet(4.8, F2, 6.2, 'x', 1); // F2 South Grand Master Suite (X[-5.63..7.87], Z[3.38..8.87])
  H.addWardrobe(1.8, F2, 8.40, 'z', 1, 2.4);
  H.addCompactLounge(-3.4, F2, 6.2, 'x', -1);
  H.addPlant(7.05, F2, 8.0, 0.52);

  const doorSpecs = [
    { id: 'front', label: 'Puerta Principal', axis: 'x', fixedPos: 8.00, s0: -0.90, s1: 0.90, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'west', label: 'Puerta Lateral', axis: 'x', fixedPos: -8.25, s0: -9.00, s1: -7.13, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'f1_hall_l', label: 'Puerta Estudio Oeste', axis: 'z', fixedPos: -1.60, s0: -5.63, s1: -3.83, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'f1_hall_c', label: 'Puerta Comedor', axis: 'z', fixedPos: -1.60, s0: -0.88, s1: 0.92, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'f2_n_l', label: 'Puerta P2 Norte', axis: 'z', fixedPos: -1.60, s0: -5.63, s1: -3.83, floorYOff: F2, isGlass: false, isDouble: true },
    { id: 'f2_n_c', label: 'Puerta P2 Salón NE', axis: 'z', fixedPos: -1.60, s0: -0.88, s1: 0.92, floorYOff: F2, isGlass: true, isDouble: true },
    { id: 'f2_s', label: 'Puerta P2 Suite Sur', axis: 'z', fixedPos: 3.25, s0: -0.88, s1: 0.92, floorYOff: F2, isGlass: false, isDouble: true },
  ];
  for (const d of doorSpecs) H.addDoorFrame(d.axis, d.fixedPos, d.s0, d.s1, d.floorYOff, d.floorYOff + 2.48, d.isGlass);

  return finalizeTemplate(
    B,
    doorSpecs,
    { pos: [8.16, 1.72, -1.75], ry: Math.PI * 0.5 },
    [3.6, 3.0, 0.2],
    [1.8, F2 + 3.0, -5.2]
  );
}

// =========================================================================
// M3: Bloque Residencial (17×35m, 2 pisos + cubierta, acceso Norte Z=-9.50 X=0)
// =========================================================================
function buildTemplateM3() {
  const B = makeBuilders();
  const H = makeRoomHelpers(B, 1);

  H.addEntryPortico(0.0, F1, -9.63, 'z', -1, 5.2, 2.7, 3.45);
  H.sbox(B.woodTrim, -3.4, -2.5, F1 + 0.1, F1 + 7.2, -9.65, -9.58);
  H.sbox(B.woodTrim, 2.5, 3.4, F1 + 0.1, F1 + 7.2, -9.65, -9.58);

  // 20 Windows (F1 & F2)
  for (const fy of [F1, F2]) {
    H.addWindowAssembly('z', -7.25, -6.00, -4.00, fy + 1.00, fy + 3.00, -1);
    H.addWindowAssembly('z', -7.25, 4.00, 6.00, fy + 1.00, fy + 3.00, -1);
    H.addWindowAssembly('z', 17.00, -6.00, -4.00, fy + 1.00, fy + 3.00, 1);
    H.addWindowAssembly('z', 17.00, -1.00, 1.00, fy + 1.00, fy + 3.00, 1);
    H.addWindowAssembly('z', 17.00, 4.00, 6.00, fy + 1.00, fy + 3.00, 1);
    H.addWindowAssembly('x', -8.125, -4.88, -2.88, fy + 1.00, fy + 3.00, -1);
    H.addWindowAssembly('x', 8.125, -4.87, -2.87, fy + 1.00, fy + 3.00, 1);
    H.addWindowAssembly('x', 8.125, 9.28, 11.28, fy + 1.00, fy + 3.00, 1);
    H.addWindowAssembly('x', 8.125, 13.38, 15.38, fy + 1.00, fy + 3.00, 1);
  }
  H.addWindowAssembly('x', -8.125, -0.38, 1.62, 1.00, 3.00, -1);
  H.addWindowAssembly('x', 8.125, -0.37, 1.63, 1.00, 3.00, 1);

  // F1 Floors & Stairwell (X[-8.00..-5.75], Z[6.63..14.63], y=0..4, riseDir=+1)
  H.sbox(B.terrazzo, -3.45, 3.45, F1 - 0.01, F1 + 0.02, -9.55, -7.20);
  H.sbox(B.terrazzo, -7.95, 7.95, F1 - 0.01, F1 + 0.02, -7.05, 4.85);
  H.sbox(B.floorBath, -5.45, 1.45, F1 - 0.01, F1 + 0.02, 5.15, 8.10);
  H.sbox(B.floorMain, -5.45, 1.45, F1 - 0.01, F1 + 0.018, 8.40, 16.85);
  H.sbox(B.floorMain, 1.78, 7.95, F1 - 0.01, F1 + 0.018, 5.15, 16.85);
  H.addStairTreads(-7.95, -5.80, F1, F2, 6.65, 14.60, 'z', 1, 18, ['e']);
  H.addCeilingGrid(-7.8, 7.8, -7.0, 16.6, F1 + CEIL_H, 3.6, [
    [-3.8, -1.5], [3.8, -1.5], [-2.0, 11.5], [4.8, 11.5],
  ]);

  // F2 Floors (with stairwell cutout X[-8.00..-5.72], Z[6.62..14.63] and glass safety rail)
  H.sbox(B.floorMain, -7.95, 7.95, F2 - 0.01, F2 + 0.018, -7.05, 6.60);
  H.sbox(B.floorBath, -2.95, 1.45, F2 - 0.01, F2 + 0.02, 4.15, 6.35);
  H.sbox(B.floorMain, -5.70, 7.95, F2 - 0.01, F2 + 0.018, 6.62, 14.65);
  H.sbox(B.floorMain, -7.95, 7.95, F2 - 0.01, F2 + 0.018, 14.65, 16.80);
  H.addStairGuardRail(-7.95, -5.72, F2, 6.62, 14.65, ['n', 'e']);
  H.addCeilingGrid(-7.8, 7.8, -6.9, 16.6, F2 + CEIL_H, 3.6, [
    [-4.2, -2.8], [4.2, -2.8], [-0.8, 2.8], [-0.8, 11.0], [4.8, 11.0],
  ]);
  // Timber Roof Trusses inside upper attic
  for (let lz = -5.0; lz <= 15.0; lz += 4.0) {
    H.sbox(B.woodTrim, -7.9, 7.9, F3 + 2.85, F3 + 3.05, lz - 0.12, lz + 0.12);
  }

  // F1 Furniture
  H.addLivingSet(-4.4, F1, -1.4, 'x', 1, true);
  H.addDiningSet(4.5, F1, -1.4, 'z');
  H.addKitchenRun(4.5, F1, -6.35, 'z', -1, 3.6);
  H.addDeskSet(-5.2, F1, -5.0, 'x', 1);
  H.addBookshelf(-4.5, F1, 4.42, 'z', 1, 2.4);
  H.addBathSet(-4.65, F1, 6.45, 'x', -1); // F1 Mid-SW Bathroom (previously empty!)
  H.addWardrobe(0.65, F1, 7.70, 'z', 1, 1.5);
  H.addBedSet(-2.0, F1, 11.4, 'x', -1); // SW Bedroom Suite
  H.addDeskSet(-3.8, F1, 15.0, 'x', 1);
  H.addBedSet(5.2, F1, 11.4, 'x', 1); // SE Master Suite
  H.addCompactLounge(4.8, F1, 7.2, 'z', 1);
  H.addPlant(-2.5, F1, -8.25, 0.52);
  H.addPlant(2.5, F1, -8.25, 0.52);

  // F2 Furniture (Mid-W Bath moved to real bathroom X[-2.95..1.45] Z[4.15..6.35], SW Suite properly furnished!)
  H.addBedSet(-4.4, F2, -3.5, 'x', -1); // F2 NW Suite
  H.addWardrobe(-4.4, F2, -6.65, 'z', -1, 2.2);
  H.addCompactLounge(-4.2, F2, -0.4, 'z', 1);
  H.addDeskSet(6.2, F2, -4.6, 'x', -1); // F2 NE Executive Study & Lounge
  H.addCompactLounge(3.2, F2, -2.0, 'x', 1);
  H.addBookshelf(3.6, F2, -6.65, 'z', -1, 2.4);
  H.addConsoleTable(0.0, F2, 3.45, 'z', 1); // Central Gallery
  H.addBathSet(0.75, F2, 4.95, 'x', 1); // F2 Mid-W Bathroom
  H.addBedSet(-0.2, F2, 10.2, 'x', 1); // F2 SW Bedroom Suite
  H.addDeskSet(-0.8, F2, 15.2, 'z', 1);
  H.addLivingSet(4.8, F2, 12.6, 'x', -1, true); // F2 SE Grand Apartment
  H.addKitchenRun(2.15, F2, 6.4, 'x', -1, 3.4);
  H.addDiningSet(5.6, F2, 7.6, 'z');

  const doorSpecs = [
    { id: 'front', label: 'Portón Principal', axis: 'z', fixedPos: -9.50, s0: -1.00, s1: 1.00, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'lobby', label: 'Puerta Vestíbulo', axis: 'z', fixedPos: -7.25, s0: -0.90, s1: 0.90, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'f1_c', label: 'Puerta Baño PB', axis: 'z', fixedPos: 5.00, s0: -0.90, s1: 0.90, floorYOff: 0, isGlass: false, isDouble: true },
    { id: 'f1_e', label: 'Puerta Suite SO', axis: 'x', fixedPos: 1.625, s0: 11.57, s1: 13.37, floorYOff: 0, isGlass: false, isDouble: true },
    { id: 'f2_e', label: 'Puerta P2 Este', axis: 'z', fixedPos: 1.50, s0: 4.10, s1: 5.90, floorYOff: F2, isGlass: true, isDouble: true },
    { id: 'f2_s', label: 'Puerta P2 Sur', axis: 'z', fixedPos: 4.00, s0: 4.10, s1: 5.90, floorYOff: F2, isGlass: false, isDouble: true },
    { id: 'f2_bath', label: 'Puerta Baño P2', axis: 'x', fixedPos: -3.125, s0: 4.35, s1: 6.15, floorYOff: F2, isGlass: false, isDouble: true },
    { id: 'f2_sw', label: 'Puerta P2 Suite', axis: 'x', fixedPos: -3.125, s0: 11.57, s1: 13.37, floorYOff: F2, isGlass: false, isDouble: true },
  ];
  for (const d of doorSpecs) H.addDoorFrame(d.axis, d.fixedPos, d.s0, d.s1, d.floorYOff, d.floorYOff + 2.48, d.isGlass);

  return finalizeTemplate(
    B,
    doorSpecs,
    { pos: [-2.15, 1.72, -9.67], ry: Math.PI },
    [0.0, 3.0, -1.5],
    [2.8, F2 + 3.0, 2.5]
  );
}

// =========================================================================
// M4: Dúplex Patio (23×24m, 2 pisos + Patio Sur F1, acceso Este X=+11 Z=2.35)
// =========================================================================
function buildTemplateM4() {
  const B = makeBuilders();
  const H = makeRoomHelpers(B, 1);

  H.addEntryPortico(11.12, F1, 2.35, 'x', 1, 2.8, 2.5, 3.35);
  H.sbox(B.woodTrim, 11.08, 11.16, F1 + 0.1, F1 + 7.2, 0.2, 1.1);

  // 16 Windows
  for (const fy of [F1, F2]) {
    H.addWindowAssembly('x', 11.00, -3.88, -1.88, fy + 1.00, fy + 3.00, 1);
    H.addWindowAssembly('x', 11.00, 1.12, 3.12, fy + 1.00, fy + 3.00, 1);
    H.addWindowAssembly('z', -10.75, 2.87, 4.87, fy + 1.00, fy + 3.00, -1);
    H.addWindowAssembly('z', -10.75, 8.55, 10.55, fy + 1.00, fy + 3.00, -1);
  }
  H.addWindowAssembly('x', 11.00, -9.13, -7.13, 1.00, 3.00, 1);
  H.addWindowAssembly('z', -11.75, -7.69, -5.69, 1.00, 3.00, -1);
  H.addWindowAssembly('z', 5.00, -5.09, -3.09, 1.00, 3.00, 1);
  H.addWindowAssembly('z', 5.00, -2.12, -0.12, 1.00, 3.00, 1);
  H.addWindowAssembly('z', 5.00, 6.98, 8.98, 1.00, 3.00, 1);

  // F1 Floors & Fixed Staircase (real ramp climbs Z=-0.63 y=0 -> Z=-8.38 y=4, riseDir=-1)
  H.sbox(B.floorMain, -10.85, -2.55, F1 - 0.01, F1 + 0.018, -10.60, 4.85);
  H.sbox(B.floorMain, -2.20, 4.95, F1 - 0.01, F1 + 0.018, -10.60, -0.65);
  H.sbox(B.terrazzo, -2.20, 10.85, F1 - 0.01, F1 + 0.02, -0.35, 4.85);
  H.sbox(B.floorBath, 5.28, 7.95, F1 - 0.01, F1 + 0.02, -10.60, -6.15);
  H.sbox(B.floorMain, 8.25, 10.85, F1 - 0.01, F1 + 0.018, -10.60, -6.15);
  H.sbox(B.floorMain, 5.28, 10.85, F1 - 0.01, F1 + 0.018, -5.85, -0.65);
  // Real F1 South Outdoor Patio Deck (X[-10.85..-3.35], Z[5.15..11.80])
  H.addTerraceDeck(-10.85, -3.35, F1, 5.15, 11.80, ['w', 's']);
  H.sbox(B.walkStone, -3.35, -2.40, F1 - 0.01, F1 + 0.02, 5.15, 7.50);
  H.addStairTreads(0.32, 2.44, F1, F2, -8.35, -0.65, 'z', -1, 18, []);
  H.addCeilingGrid(-10.7, 10.7, -10.5, 4.7, F1 + CEIL_H, 3.4, [
    [-6.2, -5.5], [-6.2, 2.2], [7.8, -3.2], [7.8, 2.2],
  ]);

  // F2 Floors (ONLY East Wing X[0.25..10.85], with stairwell void X[0.25..2.50] Z[-8.38..-0.63] cut out!)
  H.sbox(B.floorMain, 0.28, 2.48, F2 - 0.01, F2 + 0.018, -10.60, -8.40); // Top stair landing
  H.sbox(B.floorMain, 0.28, 2.48, F2 - 0.01, F2 + 0.018, -0.35, 4.85);   // West F2 study alcove
  H.sbox(B.floorMain, 2.78, 10.85, F2 - 0.01, F2 + 0.018, -10.60, 4.85);
  H.sbox(B.floorBath, 5.28, 10.85, F2 - 0.01, F2 + 0.02, -5.85, -0.65);
  H.addCeilingGrid(0.4, 10.7, -10.4, 4.7, F2 + CEIL_H, 3.4, [[7.8, -8.2], [7.8, -3.2], [7.8, 2.2]]);

  // F1 Rooms
  H.addLivingSet(-6.4, F1, 2.0, 'z', -1, true);
  H.addKitchenRun(-6.2, F1, -9.90, 'z', -1, 4.0);
  H.addDiningSet(-6.2, F1, -5.0, 'z');
  H.addBathSet(7.25, F1, -8.3, 'x', 1); // F1 NE-West Bath (clear of wall X=8.10!)
  H.addDeskSet(9.7, F1, -8.4, 'x', 1); // F1 NE-East Dressing/Study
  H.addBedSet(8.8, F1, -3.2, 'x', 1); // F1 Mid-East Suite
  H.addConsoleTable(7.6, F1, 0.05, 'z', -1); // F1 Entry Hallway (leaves doorway X=11->5.13 clear)
  H.addCompactLounge(7.6, F1, 3.9, 'z', -1);
  H.addPlant(10.05, F1, 4.1, 0.52);
  // Real F1 South Patio Furnishings
  H.addPatioLounge(-7.1, F1, 8.5);
  H.addPlant(-10.0, F1, 11.0, 0.56);
  H.addPlant(-4.2, F1, 11.0, 0.56);

  // F2 Rooms (all inside real F2 structure, ZERO floating terrace over F1 roof!)
  H.addDeskSet(1.3, F2, 0.8, 'z', 1); // F2 West Alcove Study
  H.addBookshelf(1.4, F2, 4.42, 'z', 1, 1.8);
  H.addConsoleTable(3.9, F2, -4.8, 'x', 1); // F2 Central Hall
  H.addBedSet(8.8, F2, -8.3, 'x', 1); // F2 NE Master Suite
  H.addWardrobe(6.6, F2, -10.22, 'z', -1, 2.0);
  H.addBathSet(9.8, F2, -3.3, 'x', 1); // F2 Mid-East Spa Bath
  H.addLivingSet(8.0, F2, 2.2, 'x', 1, true); // F2 SE Lounge

  const doorSpecs = [
    { id: 'front', label: 'Puerta Principal', axis: 'x', fixedPos: 11.00, s0: 1.57, s1: 3.12, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'patio', label: 'Puerta Patio Sur', axis: 'z', fixedPos: 5.00, s0: -7.69, s1: -5.89, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'f1_e1', label: 'Puerta Vestíbulo', axis: 'x', fixedPos: 5.13, s0: 1.12, s1: 3.12, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'f1_e2', label: 'Puerta Suite PB', axis: 'x', fixedPos: 5.13, s0: -3.68, s1: -1.88, floorYOff: 0, isGlass: false, isDouble: true },
    { id: 'f1_bath', label: 'Puerta Baño PB', axis: 'x', fixedPos: 5.13, s0: -8.93, s1: -7.13, floorYOff: 0, isGlass: false, isDouble: true },
    { id: 'f2_top', label: 'Puerta Escalera P2', axis: 'x', fixedPos: 2.63, s0: -10.63, s1: -8.63, floorYOff: F2, isGlass: true, isDouble: true },
    { id: 'f2_ter', label: 'Puerta Estudio P2', axis: 'x', fixedPos: 2.63, s0: 1.12, s1: 3.12, floorYOff: F2, isGlass: true, isDouble: true },
    { id: 'f2_e1', label: 'Puerta Salón P2', axis: 'x', fixedPos: 5.13, s0: 1.12, s1: 3.12, floorYOff: F2, isGlass: true, isDouble: true },
    { id: 'f2_bath', label: 'Puerta Baño P2', axis: 'x', fixedPos: 5.13, s0: -3.68, s1: -1.88, floorYOff: F2, isGlass: false, isDouble: true },
    { id: 'f2_e2', label: 'Puerta Suite P2', axis: 'x', fixedPos: 5.13, s0: -8.93, s1: -7.13, floorYOff: F2, isGlass: false, isDouble: true },
  ];
  for (const d of doorSpecs) H.addDoorFrame(d.axis, d.fixedPos, d.s0, d.s1, d.floorYOff, d.floorYOff + 2.48, d.isGlass);

  return finalizeTemplate(
    B,
    doorSpecs,
    { pos: [11.16, 1.72, 0.45], ry: Math.PI * 0.5 },
    [6.5, 3.0, 1.2],
    [6.5, F2 + 3.0, -2.5]
  );
}

// =========================================================================
// M5A & M5B: Adosado Gemelo (19×37m, 2 pisos, 2 unidades completas)
// =========================================================================
function buildTemplateM5(variant = 'A') {
  const B = makeBuilders();
  const H = makeRoomHelpers(B, 1);

  if (variant === 'A') {
    H.addEntryPortico(-9.38, F1, -11.05, 'x', -1, 2.8, 2.4, 3.35);
    H.addEntryPortico(-9.38, F1, 7.45, 'x', -1, 2.8, 2.4, 3.35);

    for (const zSign of [1, -1]) {
      H.addWindowAssembly('x', 9.00, zSign > 0 ? 12.50 : -16.25, zSign > 0 ? 16.25 : -12.50, 1.00, 3.00, 1);
      H.addWindowAssembly('x', 9.00, zSign > 0 ? 2.25 : -6.00, zSign > 0 ? 6.00 : -2.25, 1.00, 3.00, 1);
      H.addWindowAssembly('x', 9.00, zSign > 0 ? 13.00 : -14.50, zSign > 0 ? 14.50 : -13.00, 5.00, 7.00, 1);
      H.addWindowAssembly('x', 9.00, zSign > 0 ? 8.50 : -10.00, zSign > 0 ? 10.00 : -8.50, 5.00, 7.00, 1);
      H.addWindowAssembly('x', 9.00, zSign > 0 ? 4.00 : -5.50, zSign > 0 ? 5.50 : -4.00, 5.00, 7.00, 1);
    }
    H.addWindowAssembly('x', -9.25, -10.15, -8.35, 5.00, 7.00, -1);

    // F1 Slabs (excluding under-landing voids Z[-18.25..-16.0] & Z[0.25..2.5] for X[-9.13..-3.13])
    H.sbox(B.floorMain, -2.85, 8.85, F1 - 0.01, F1 + 0.018, -18.20, -0.28);
    H.sbox(B.floorMain, -2.85, 8.85, F1 - 0.01, F1 + 0.018, 0.28, 18.20);
    H.sbox(B.floorBath, 6.15, 8.85, F1 - 0.01, F1 + 0.02, -10.72, -7.78);
    H.sbox(B.floorBath, 6.15, 8.85, F1 - 0.01, F1 + 0.02, 7.78, 10.72);
    H.sbox(B.terrazzo, -9.10, -3.15, F1 - 0.01, F1 + 0.02, -12.45, -6.02);
    H.sbox(B.floorMain, -9.10, -3.15, F1 - 0.01, F1 + 0.018, -5.72, -0.28);
    H.sbox(B.terrazzo, -9.10, -3.15, F1 - 0.01, F1 + 0.02, 6.05, 18.20);
    // Mid-landings (y=2.0) + Fixed Switchback Stairs (outer riseDir=-1, inner riseDir=+1)
    for (const [za, zb, lz0, lz1] of [[-15.98, -12.52, -18.20, -16.02], [2.52, 5.98, 0.28, 2.48]]) {
      H.sbox(B.floorMain, -9.10, -3.15, F1 + 1.99, F1 + 2.02, lz0, lz1);
      H.addStairTreads(-9.08, -7.15, F1, F1 + 2.0, za, zb, 'z', -1, 9, ['e']);
      H.addStairTreads(-5.10, -3.15, F1 + 2.0, F2, za, zb, 'z', 1, 9, ['w']);
    }
    H.addCeilingGrid(-8.9, 8.8, -18.1, -0.3, F1 + CEIL_H, 3.6, [[3.0, -14.0], [3.0, -4.5], [-6.0, -3.0]]);
    H.addCeilingGrid(-8.9, 8.8, 0.3, 18.1, F1 + CEIL_H, 3.6, [[3.0, 4.5], [3.0, 14.0], [-6.0, 14.0]]);

    // F2 Slabs (full stairwell opening X[-9.13..-3.13] Z[-18.20..-12.50] and Z[0.28..6.00] left clear)
    H.sbox(B.floorMain, -2.85, 8.85, F2 - 0.01, F2 + 0.018, -18.20, -0.28);
    H.sbox(B.floorMain, -2.85, 8.85, F2 - 0.01, F2 + 0.018, 0.28, 18.20);
    H.sbox(B.floorBath, -2.85, 0.10, F2 - 0.01, F2 + 0.02, -18.20, -11.02);
    H.sbox(B.floorBath, -2.85, 0.10, F2 - 0.01, F2 + 0.02, 0.28, 7.48);
    H.sbox(B.floorMain, -9.10, -3.15, F2 - 0.01, F2 + 0.018, -12.48, -0.28);
    H.sbox(B.floorMain, -9.10, -3.15, F2 - 0.01, F2 + 0.018, 6.02, 18.20);
    H.addStairGuardRail(-9.08, -5.12, F2, -16.00, -12.50, ['s']);
    H.addStairGuardRail(-9.08, -5.12, F2, 2.50, 6.00, ['s']);
    H.addCeilingGrid(-8.9, 8.8, -18.1, -0.3, F2 + CEIL_H, 3.6, [[4.5, -14.0], [4.5, -4.5], [-6.0, -4.5]]);
    H.addCeilingGrid(-8.9, 8.8, 0.3, 18.1, F2 + CEIL_H, 3.6, [[4.5, 4.5], [4.5, 14.0], [-6.0, 14.0]]);

    // North Unit F1 & F2
    H.addKitchenRun(2.2, F1, -17.50, 'z', -1, 4.2);
    H.addDiningSet(2.2, F1, -14.2, 'z');
    H.addLivingSet(3.6, F1, -4.4, 'x', -1, true);
    H.addBathSet(8.12, F1, -9.55, 'x', 1); // F1 NE Bath
    H.addBedSet(-6.2, F1, -2.0, 'x', -1); // F1 NW Guest Suite (previously empty!)
    H.addDeskSet(-7.6, F1, -4.8, 'z', 1);
    H.addBathSet(-2.12, F2, -14.4, 'x', -1); // F2 Mid Bathroom
    H.addDeskSet(-7.6, F2, -4.2, 'x', 1); // F2 West Study Lounge
    H.addCompactLounge(-6.0, F2, -1.6, 'z', 1);
    H.addBookshelf(-6.0, F2, -7.2, 'x', -1, 2.2);
    H.addBedSet(6.2, F2, -14.4, 'x', 1); // F2 East Suites
    H.addWardrobe(4.4, F2, -17.85, 'z', -1, 2.4);
    H.addCompactLounge(5.6, F2, -9.2, 'x', -1);
    H.addBedSet(6.2, F2, -4.6, 'x', 1);

    // South Unit F1 & F2
    H.addKitchenRun(2.2, F1, 17.50, 'z', 1, 4.2);
    H.addDiningSet(2.2, F1, 14.2, 'z');
    H.addLivingSet(3.6, F1, 4.4, 'x', -1, true);
    H.addBathSet(8.12, F1, 8.95, 'x', 1); // F1 SE Bath
    H.addCompactLounge(-6.0, F1, 14.8, 'x', -1); // F1 SW Den Lounge (previously empty!)
    H.addBookshelf(-6.0, F1, 17.85, 'z', 1, 2.4);
    H.addBathSet(-2.12, F2, 4.5, 'x', -1); // F2 Mid Bathroom
    H.addDeskSet(-7.6, F2, 13.8, 'x', 1); // F2 West Study Lounge
    H.addCompactLounge(-6.0, F2, 16.5, 'z', 1);
    H.addBookshelf(-6.0, F2, 11.0, 'x', -1, 2.2);
    H.addBedSet(6.2, F2, 14.2, 'x', 1); // F2 East Suites
    H.addWardrobe(4.4, F2, 17.85, 'z', 1, 2.4);
    H.addCompactLounge(5.6, F2, 9.2, 'x', -1);
    H.addBedSet(6.2, F2, 4.6, 'x', 1);

    const doorSpecs = [
      { id: 'frontA', label: 'Puerta Unidad N', axis: 'x', fixedPos: -9.25, s0: -11.95, s1: -10.15, floorYOff: 0, isGlass: true, isDouble: true },
      { id: 'frontB', label: 'Puerta Unidad S', axis: 'x', fixedPos: -9.25, s0: 6.55, s1: 8.35, floorYOff: 0, isGlass: true, isDouble: true },
      { id: 'f1_n1', label: 'Puerta Salón N', axis: 'x', fixedPos: -3.00, s0: -10.15, s1: -8.35, floorYOff: 0, isGlass: true, isDouble: true },
      { id: 'f1_n2', label: 'Puerta Cuarto NO', axis: 'x', fixedPos: -3.00, s0: -4.00, s1: -2.20, floorYOff: 0, isGlass: false, isDouble: true },
      { id: 'f1_s', label: 'Puerta Salón S', axis: 'x', fixedPos: -3.00, s0: 8.35, s1: 10.15, floorYOff: 0, isGlass: true, isDouble: true },
      { id: 'f1_bn', label: 'Puerta Baño N', axis: 'x', fixedPos: 6.00, s0: -10.15, s1: -8.35, floorYOff: 0, isGlass: false, isDouble: true },
      { id: 'f1_bs', label: 'Puerta Baño S', axis: 'x', fixedPos: 6.00, s0: 8.35, s1: 10.15, floorYOff: 0, isGlass: false, isDouble: true },
      { id: 'f2_n', label: 'Puerta P2 Norte', axis: 'x', fixedPos: -3.00, s0: -10.15, s1: -8.35, floorYOff: F2, isGlass: true, isDouble: true },
      { id: 'f2_s', label: 'Puerta P2 Sur', axis: 'x', fixedPos: -3.00, s0: 8.35, s1: 10.15, floorYOff: F2, isGlass: true, isDouble: true },
      { id: 'f2_bn', label: 'Puerta Baño P2 N', axis: 'x', fixedPos: 0.25, s0: -14.50, s1: -12.70, floorYOff: F2, isGlass: false, isDouble: true },
      { id: 'f2_bs', label: 'Puerta Baño P2 S', axis: 'x', fixedPos: 0.25, s0: 4.00, s1: 5.80, floorYOff: F2, isGlass: false, isDouble: true },
    ];
    for (const d of doorSpecs) H.addDoorFrame(d.axis, d.fixedPos, d.s0, d.s1, d.floorYOff, d.floorYOff + 2.48, d.isGlass);
    return finalizeTemplate(B, doorSpecs, { pos: [-9.42, 1.72, -12.75], ry: -Math.PI * 0.5 }, [2.5, 3.0, -9.5], [2.5, F2 + 3.0, 9.5]);
  }

  // Variant B (mirrored layout verified directly against M5B geometry.bin)
  H.addEntryPortico(9.38, F1, 11.05, 'x', 1, 2.8, 2.4, 3.35);
  H.addEntryPortico(9.38, F1, -7.45, 'x', 1, 2.8, 2.4, 3.35);

  for (const zSign of [1, -1]) {
    H.addWindowAssembly('x', -9.00, zSign > 0 ? 12.50 : -16.25, zSign > 0 ? 16.25 : -12.50, 1.00, 3.00, -1);
    H.addWindowAssembly('x', -9.00, zSign > 0 ? 2.25 : -6.00, zSign > 0 ? 6.00 : -2.25, 1.00, 3.00, -1);
    H.addWindowAssembly('x', -9.00, zSign > 0 ? 13.00 : -14.50, zSign > 0 ? 14.50 : -13.00, 5.00, 7.00, -1);
    H.addWindowAssembly('x', -9.00, zSign > 0 ? 8.50 : -10.00, zSign > 0 ? 10.00 : -8.50, 5.00, 7.00, -1);
    H.addWindowAssembly('x', -9.00, zSign > 0 ? 4.00 : -5.50, zSign > 0 ? 5.50 : -4.00, 5.00, 7.00, -1);
  }
  H.addWindowAssembly('x', 9.25, 8.35, 10.15, 5.00, 7.00, 1);

  // F1 Slabs (excluding under-landing voids Z[-2.48..-0.28] & Z[16.02..18.20] for X[3.15..9.10])
  H.sbox(B.floorMain, -8.85, 2.85, F1 - 0.01, F1 + 0.018, -18.20, -0.28);
  H.sbox(B.floorMain, -8.85, 2.85, F1 - 0.01, F1 + 0.018, 0.28, 18.20);
  H.sbox(B.floorBath, -8.85, -6.15, F1 - 0.01, F1 + 0.02, -10.72, -7.78);
  H.sbox(B.floorBath, -8.85, -6.15, F1 - 0.01, F1 + 0.02, 7.78, 10.72);
  H.sbox(B.terrazzo, 3.15, 9.10, F1 - 0.01, F1 + 0.02, -18.20, -6.02);
  H.sbox(B.terrazzo, 3.15, 9.10, F1 - 0.01, F1 + 0.02, 0.28, 12.48);
  // Mid-landings (y=2.0) + Switchback Stairs (outer riseDir=+1, inner riseDir=-1)
  for (const [za, zb, lz0, lz1] of [[-5.98, -2.52, -2.48, -0.28], [12.52, 15.98, 16.02, 18.20]]) {
    H.sbox(B.floorMain, 3.15, 9.10, F1 + 1.99, F1 + 2.02, lz0, lz1);
    H.addStairTreads(7.15, 9.08, F1, F1 + 2.0, za, zb, 'z', 1, 9, ['w']);
    H.addStairTreads(3.15, 5.10, F1 + 2.0, F2, za, zb, 'z', -1, 9, ['e']);
  }
  H.addCeilingGrid(-8.8, 8.9, -18.1, -0.3, F1 + CEIL_H, 3.6, [[-3.0, -14.0], [-3.0, -4.5], [6.0, -14.0]]);
  H.addCeilingGrid(-8.8, 8.9, 0.3, 18.1, F1 + CEIL_H, 3.6, [[-3.0, 4.5], [-3.0, 14.0], [6.0, 4.5]]);

  // F2 Slabs (full stairwell opening X[3.13..9.13] Z[-6.00..-0.28] and Z[12.50..18.20] left clear)
  H.sbox(B.floorMain, -8.85, 2.85, F2 - 0.01, F2 + 0.018, -18.20, -0.28);
  H.sbox(B.floorMain, -8.85, 2.85, F2 - 0.01, F2 + 0.018, 0.28, 18.20);
  H.sbox(B.floorBath, -0.10, 2.85, F2 - 0.01, F2 + 0.02, -7.48, -0.28);
  H.sbox(B.floorBath, -0.10, 2.85, F2 - 0.01, F2 + 0.02, 11.02, 18.20);
  H.sbox(B.floorMain, 3.15, 9.10, F2 - 0.01, F2 + 0.018, -18.20, -6.02);
  H.sbox(B.floorMain, 3.15, 9.10, F2 - 0.01, F2 + 0.018, 0.28, 12.48);
  H.addStairGuardRail(5.12, 9.08, F2, -6.00, -2.50, ['n']);
  H.addStairGuardRail(5.12, 9.08, F2, 12.50, 16.00, ['n']);
  H.addCeilingGrid(-8.8, 8.9, -18.1, -0.3, F2 + CEIL_H, 3.6, [[-4.5, -14.0], [-4.5, -4.5], [6.0, -14.0]]);
  H.addCeilingGrid(-8.8, 8.9, 0.3, 18.1, F2 + CEIL_H, 3.6, [[-4.5, 4.5], [-4.5, 14.0], [6.0, 4.5]]);

  // M5B North Unit F1 & F2
  H.addKitchenRun(-2.2, F1, -17.50, 'z', -1, 4.2);
  H.addDiningSet(-2.2, F1, -14.2, 'z');
  H.addLivingSet(-3.6, F1, -4.4, 'x', 1, true);
  H.addBathSet(-8.12, F1, -9.55, 'x', -1); // F1 NW Bath
  H.addDeskSet(6.2, F1, -13.2, 'x', -1); // F1 NE Lobby Study
  H.addCompactLounge(6.0, F1, -16.4, 'z', 1);
  H.addBathSet(2.12, F2, -4.5, 'x', 1); // F2 Mid Bathroom
  H.addCompactLounge(6.0, F2, -14.8, 'x', -1); // F2 East Lounge
  H.addBookshelf(6.2, F2, -17.85, 'z', -1, 2.2);
  H.addBedSet(-6.2, F2, -14.2, 'x', -1); // F2 West Suites
  H.addWardrobe(-4.4, F2, -17.85, 'z', -1, 2.4);
  H.addCompactLounge(-5.6, F2, -9.2, 'x', 1);
  H.addBedSet(-6.2, F2, -4.6, 'x', -1);

  // M5B South Unit F1 & F2
  H.addKitchenRun(-2.2, F1, 17.50, 'z', 1, 4.2);
  H.addDiningSet(-2.2, F1, 14.2, 'z');
  H.addLivingSet(-3.6, F1, 4.4, 'x', 1, true);
  H.addBathSet(-8.12, F1, 8.95, 'x', -1); // F1 SW Bath
  H.addDeskSet(6.2, F1, 4.2, 'x', -1); // F1 SE Lobby Study
  H.addCompactLounge(6.0, F1, 1.8, 'z', 1);
  H.addBathSet(2.12, F2, 14.4, 'x', 1); // F2 Mid Bathroom
  H.addCompactLounge(6.0, F2, 4.8, 'x', -1); // F2 East Lounge
  H.addBookshelf(6.2, F2, 0.65, 'z', -1, 2.2);
  H.addBedSet(-6.2, F2, 14.4, 'x', -1); // F2 West Suites
  H.addWardrobe(-4.4, F2, 17.85, 'z', 1, 2.4);
  H.addCompactLounge(-5.6, F2, 9.2, 'x', 1);
  H.addBedSet(-6.2, F2, 4.6, 'x', -1);

  const doorSpecs = [
    { id: 'frontA', label: 'Puerta Unidad S', axis: 'x', fixedPos: 9.25, s0: 10.15, s1: 11.95, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'frontB', label: 'Puerta Unidad N', axis: 'x', fixedPos: 9.25, s0: -8.35, s1: -6.55, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'f1_n1', label: 'Puerta Salón N', axis: 'x', fixedPos: 3.00, s0: -10.15, s1: -8.35, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'f1_n2', label: 'Puerta Comedor N', axis: 'x', fixedPos: 3.00, s0: -16.30, s1: -14.50, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'f1_s', label: 'Puerta Salón S', axis: 'x', fixedPos: 3.00, s0: 8.35, s1: 10.15, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'f1_bn', label: 'Puerta Baño N', axis: 'x', fixedPos: -6.00, s0: -10.15, s1: -8.35, floorYOff: 0, isGlass: false, isDouble: true },
    { id: 'f1_bs', label: 'Puerta Baño S', axis: 'x', fixedPos: -6.00, s0: 8.35, s1: 10.15, floorYOff: 0, isGlass: false, isDouble: true },
    { id: 'f2_n', label: 'Puerta P2 Norte', axis: 'x', fixedPos: 3.00, s0: -10.15, s1: -8.35, floorYOff: F2, isGlass: true, isDouble: true },
    { id: 'f2_s', label: 'Puerta P2 Sur', axis: 'x', fixedPos: 3.00, s0: 8.35, s1: 10.15, floorYOff: F2, isGlass: true, isDouble: true },
    { id: 'f2_bn', label: 'Puerta Baño P2 N', axis: 'x', fixedPos: -0.25, s0: -5.80, s1: -4.00, floorYOff: F2, isGlass: false, isDouble: true },
    { id: 'f2_bs', label: 'Puerta Baño P2 S', axis: 'x', fixedPos: -0.25, s0: 12.70, s1: 14.50, floorYOff: F2, isGlass: false, isDouble: true },
  ];
  for (const d of doorSpecs) H.addDoorFrame(d.axis, d.fixedPos, d.s0, d.s1, d.floorYOff, d.floorYOff + 2.48, d.isGlass);

  return finalizeTemplate(
    B,
    doorSpecs,
    { pos: [9.42, 1.72, 12.75], ry: Math.PI * 0.5 },
    [-2.5, 3.0, 9.5],
    [-2.5, F2 + 3.0, -9.5]
  );
}

// =========================================================================
// M6: Complejo Patio L (39×28m, 1 planta, acceso Este X=+19 Z=0.16, soporta mx=±1)
// =========================================================================
function buildTemplateM6(mx = 1) {
  const B = makeBuilders();
  const H = makeRoomHelpers(B, mx);

  H.addEntryPortico(19.12, F1, 0.16, 'x', 1, 3.2, 2.6, 3.40);
  H.sbox(B.woodTrim, 19.08, 19.16, F1 + 0.1, F1 + 3.5, -2.5, -1.0);
  H.sbox(B.woodTrim, 19.08, 19.16, F1 + 0.1, F1 + 3.5, 1.3, 2.8);

  // 12 Windows
  H.addWindowAssembly('x', -18.765, -9.94, -7.94, 1.00, 3.00, -1);
  H.addWindowAssembly('x', -18.765, -3.09, -1.09, 1.00, 3.00, -1);
  H.addWindowAssembly('x', -18.765, 8.41, 10.41, 1.00, 3.00, -1);
  H.addWindowAssembly('z', -13.37, -12.89, -10.89, 1.00, 3.00, -1);
  H.addWindowAssembly('z', -13.37, -7.89, -5.89, 1.00, 3.00, -1);
  H.addWindowAssembly('z', -6.37, 4.36, 6.36, 1.00, 3.00, -1);
  H.addWindowAssembly('z', -6.37, 6.61, 8.61, 1.00, 3.00, -1);
  H.addWindowAssembly('z', -6.37, 14.11, 16.11, 1.00, 3.00, -1);
  H.addWindowAssembly('z', 13.385, -15.89, -13.89, 1.00, 3.00, 1);
  H.addWindowAssembly('z', 13.385, -13.39, -11.39, 1.00, 3.00, 1);
  H.addWindowAssembly('z', 13.385, -1.64, 0.36, 1.00, 3.00, 1);

  // Flooring across all real wings (tight to interior walls)
  H.sbox(B.terrazzo, 10.40, 18.80, F1 - 0.01, F1 + 0.02, -6.18, 1.35);
  H.sbox(B.floorMain, 3.65, 18.80, F1 - 0.01, F1 + 0.018, 1.70, 13.20);
  H.sbox(B.floorMain, -8.85, 10.05, F1 - 0.01, F1 + 0.018, -6.18, 1.35);
  H.sbox(B.floorMain, -8.85, 3.30, F1 - 0.01, F1 + 0.018, 1.70, 13.20);
  H.sbox(B.floorMain, -18.58, -9.18, F1 - 0.01, F1 + 0.018, -13.18, 13.20);
  H.sbox(B.floorBath, -8.85, -4.95, F1 - 0.01, F1 + 0.02, -13.18, -6.55);
  H.addCeilingGrid(-18.5, 18.8, -6.1, 13.1, F1 + CEIL_H, 3.8, [
    [14.5, -2.5], [5.2, -2.5], [11.2, 7.5], [-2.5, 8.2], [-14.0, -9.5], [-14.0, -1.5], [-14.0, 8.8],
  ]);

  // East Reception (X[10.36..18.86], Z[-6.24..1.41])
  H.addLivingSet(14.5, F1, -2.8, 'z', -1, true);
  H.addConsoleTable(12.6, F1, 0.95, 'z', 1);
  H.addPlant(17.95, F1, -2.2, 0.52);
  H.addPlant(17.95, F1, 2.6, 0.52);

  // North-Central Grand Dining Gallery (X[0.36..10.11], Z[-6.24..1.41] - previously empty!)
  H.addDiningSet(5.6, F1, -2.4, 'z');
  H.addBookshelf(7.2, F1, -5.85, 'z', -1, 2.6);
  H.addCompactLounge(2.2, F1, -4.0, 'x', 1);

  // NW Bistro Kitchen (X[-8.89..-1.64], Z[-6.24..-1.34])
  H.addKitchenRun(-5.2, F1, -5.45, 'z', -1, 4.4);
  H.addDiningSet(-5.2, F1, -3.1, 'x');

  // North Spa Bath (X[-8.89..-4.89], Z[-13.24..-6.49])
  H.addBathSet(-8.12, F1, -9.2, 'x', -1);
  H.addWardrobe(-5.35, F1, -9.8, 'x', 1, 2.0);

  // Far West Wing: NW Master Suite, Mid Dressing Alcove, SW Guest Suite
  H.addBedSet(-14.2, F1, -9.6, 'x', -1);
  H.addCompactLounge(-13.8, F1, -4.2, 'x', 1);
  H.addDeskSet(-16.6, F1, -0.5, 'x', 1);
  H.addWardrobe(-14.2, F1, 0.95, 'z', 1, 2.4);
  H.addWardrobe(-11.15, F1, 2.9, 'x', -1, 1.8); // Mid-W Closet Alcove (previously empty!)
  H.addBedSet(-14.2, F1, 8.8, 'x', -1);
  H.addDeskSet(-16.6, F1, 5.8, 'x', 1);
  H.addWardrobe(-11.4, F1, 12.78, 'z', 1, 2.2);

  // South Atrium & South Courtyard Hall (X[-8.89..18.86], Z[1.66..13.26])
  H.addLivingSet(-2.2, F1, 8.8, 'z', 1, true);
  H.addBookshelf(-6.0, F1, 12.78, 'z', 1, 2.4);
  H.addLivingSet(11.4, F1, 7.2, 'x', 1, false);
  H.addKitchenRun(12.2, F1, 2.38, 'z', -1, 3.6); // South Courtyard Bar/Kitchenette
  H.addDiningSet(16.2, F1, 8.4, 'z');
  H.addPlant(6.6, F1, 12.35, 0.55);
  H.addPlant(15.6, F1, 12.35, 0.55);

  const rawDoorSpecs = [
    { id: 'front', label: 'Puerta Principal', axis: 'x', fixedPos: 18.99, s0: -0.74, s1: 1.06, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'east_in', label: 'Puerta Galería E', axis: 'x', fixedPos: 10.24, s0: -0.74, s1: 1.06, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'patio', label: 'Puerta Patio SE', axis: 'z', fixedPos: 1.535, s0: 15.26, s1: 17.06, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'north', label: 'Puerta Norte', axis: 'z', fixedPos: -6.37, s0: 0.71, s1: 2.51, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'kitchen', label: 'Puerta Cocina', axis: 'z', fixedPos: -1.215, s0: -4.04, s1: -2.24, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'west_h', label: 'Puerta Ala Oeste', axis: 'x', fixedPos: -9.015, s0: -0.74, s1: 1.06, floorYOff: 0, isGlass: true, isDouble: true },
    { id: 'sw', label: 'Puerta Vestidor SO', axis: 'x', fixedPos: -9.015, s0: 2.01, s1: 3.81, floorYOff: 0, isGlass: false, isDouble: true },
    { id: 'nw', label: 'Puerta Baño NO', axis: 'x', fixedPos: -9.015, s0: -12.74, s1: -10.94, floorYOff: 0, isGlass: false, isDouble: true },
  ];

  for (const d of rawDoorSpecs) {
    H.addDoorFrame(d.axis, d.fixedPos, d.s0, d.s1, 0, 2.48, d.isGlass);
  }

  const doorSpecs = rawDoorSpecs.map((d) => {
    const fixedPos = d.axis === 'x' ? d.fixedPos * mx : d.fixedPos;
    const sA = d.axis === 'z' ? d.s0 * mx : d.s0;
    const sB = d.axis === 'z' ? d.s1 * mx : d.s1;
    return {
      ...d,
      fixedPos,
      s0: Math.min(sA, sB),
      s1: Math.max(sA, sB),
    };
  });

  return finalizeTemplate(
    B,
    doorSpecs,
    { pos: [19.15 * mx, 1.72, -1.75], ry: mx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5 },
    [14.2 * mx, 3.0, -2.5],
    [-4.5 * mx, 3.0, 2.5]
  );
}

function registerTransformedGeometry(srcPos, srcIdx, cx, floorY, cz, ry, target) {
  if (!srcPos || srcPos.length === 0) return;
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const outPos = new Float32Array(srcPos.length);
  for (let i = 0; i < srcPos.length; i += 3) {
    const lx = srcPos[i];
    const ly = srcPos[i + 1];
    const lz = srcPos[i + 2];
    outPos[i] = cx + lx * c + lz * s;
    outPos[i + 1] = floorY + ly;
    outPos[i + 2] = cz - lx * s + lz * c;
  }
  target.addBatchGeometry(outPos, new Uint32Array(srcIdx));
}

function createPlaqueGeo(index) {
  const cols = 7;
  const rows = 7;
  const col = index % cols;
  const row = Math.floor(index / cols);
  const pad = 0.008;
  const u0 = col / cols + pad;
  const u1 = (col + 1) / cols - pad;
  const v1 = 1 - row / rows - pad;
  const v0 = 1 - (row + 1) / rows + pad;
  const hw = 0.34;
  const hh = 0.34;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-hw, -hh, 0, hw, -hh, 0, hw, hh, 0, -hw, hh, 0], 3)
  );
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeBoundingSphere();
  return geo;
}

export function createResidentialBuildingsRemodel(renderer, collider, surfaceIndex, cullableBuildings, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const rootGroup = new THREE.Group();
  rootGroup.name = 'Edificios Residenciales Remodelados #01-#44';

  const woodWarmTex = getCachedCanvasTexture('plank_teak_warm', 256, maxAniso, (ctx) => {
    const tones = ['#966039', '#7f4d2a', '#a16b43', '#875430'];
    ctx.fillStyle = '#8b5732';
    ctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++) {
      const y = r * 32;
      const off = (r % 2) * 64;
      for (let col = -1; col < 3; col++) {
        ctx.fillStyle = tones[(r * 3 + col + 4) % tones.length];
        ctx.fillRect(col * 128 + off, y, 128, 32);
        ctx.strokeStyle = 'rgba(38,20,8,0.34)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(col * 128 + off, y, 128, 32);
      }
    }
  });
  const woodLightTex = getCachedCanvasTexture('plank_oak_light', 256, maxAniso, (ctx) => {
    const tones = ['#cea982', '#be9b74', '#d4b38e', '#b9966f'];
    ctx.fillStyle = '#c6a47e';
    ctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++) {
      const y = r * 32;
      const off = (r % 2) * 64;
      for (let col = -1; col < 3; col++) {
        ctx.fillStyle = tones[(r * 3 + col + 4) % tones.length];
        ctx.fillRect(col * 128 + off, y, 128, 32);
        ctx.strokeStyle = 'rgba(72,48,24,0.28)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(col * 128 + off, y, 128, 32);
      }
    }
  });
  const terrazzoTex = getCachedCanvasTexture('floor_terrazzo', 256, maxAniso, (ctx) => {
    ctx.fillStyle = '#ebe4d6';
    ctx.fillRect(0, 0, 256, 256);
    const chips = ['#4f705c', '#c7724c', '#d5b982', '#52575e', '#b9ae9b'];
    let seed = 8191;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 340; i++) {
      ctx.fillStyle = chips[i % chips.length];
      ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 5, 2 + rand() * 5);
    }
    ctx.strokeStyle = 'rgba(136, 126, 110, 0.36)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
  });
  const slateTileTex = getCachedCanvasTexture('bldg_slatetile', 256, maxAniso, (ctx) => {
    ctx.fillStyle = '#474e57';
    ctx.fillRect(0, 0, 256, 256);
    const shades = ['#4e5660', '#434a52', '#555e69', '#3f454d'];
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = shades[(r * 3 + col) % shades.length];
        ctx.fillRect(col * 64 + 2, r * 64 + 2, 60, 60);
      }
    }
  });
  const geoTileTex = getCachedCanvasTexture('bldg_geotile', 256, maxAniso, (ctx) => {
    ctx.fillStyle = '#dfd5c3';
    ctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 64;
        const y = r * 64;
        ctx.fillStyle = (r + col) % 2 === 0 ? '#3f6a5f' : '#c7724c';
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 6);
        ctx.lineTo(x + 58, y + 32);
        ctx.lineTo(x + 32, y + 58);
        ctx.lineTo(x + 6, y + 32);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f2ece0';
        ctx.fillRect(x + 25, y + 25, 14, 14);
      }
    }
  });
  const stonePlinthTex = getCachedCanvasTexture('bldg_stoneplinth', 256, maxAniso, (ctx) => {
    ctx.fillStyle = '#c8c2b7';
    ctx.fillRect(0, 0, 256, 256);
    const tones = ['#cec8bd', '#bfb9ad', '#d6d0c6', '#c4beb2'];
    for (let r = 0; r < 4; r++) {
      const off = (r % 2) * 42;
      for (let col = -1; col < 4; col++) {
        ctx.fillStyle = tones[(r * 5 + col + 4) % tones.length];
        ctx.fillRect(col * 85 + off + 2, r * 64 + 2, 81, 60);
      }
    }
  });
  const artAtlasTex = createArtAtlasTexture(maxAniso);
  const plaquesAtlasTex = createPlaquesAtlasTexture(maxAniso);

  const floorMaps = {
    woodWarm: woodWarmTex,
    woodLight: woodLightTex,
    terrazzo: terrazzoTex,
    slateTile: slateTileTex,
    geoTile: geoTileTex,
  };

  const sharedPlaster = getSharedStandardMaterial('shared_plaster', { color: 0xf1eadc, roughness: 0.88, metalness: 0.01 });
  const sharedMarble = getSharedStandardMaterial('shared_marble', { color: 0xf6f3ec, roughness: 0.20, metalness: 0.04 });
  const sharedBrass = getSharedStandardMaterial('shared_brass', { color: 0xd9af62, roughness: 0.24, metalness: 0.88 });
  const sharedTerrazzo = getSharedStandardMaterial('shared_terrazzo', { map: terrazzoTex, roughness: 0.32, metalness: 0.04 });
  const sharedStonePlinth = getSharedStandardMaterial('bldg_stonePlinth', { map: stonePlinthTex, roughness: 0.78, metalness: 0.02 });
  const sharedGlow = getSharedStandardMaterial('shared_glowWarm', {
    color: 0xfff3d8,
    emissive: 0xffc46b,
    emissiveIntensity: 1.45,
    roughness: 0.24,
  });
  const { glass: sharedGlass, ecoGlass: sharedEcoGlass } = getSharedGlassMaterials();
  const sharedSignsMat = new THREE.MeshBasicMaterial({ map: artAtlasTex, side: THREE.DoubleSide });
  const sharedPlaqueMat = new THREE.MeshBasicMaterial({ map: plaquesAtlasTex, side: THREE.DoubleSide });

  const themeMatSets = THEMES.map((t, idx) => ({
    floorMain: getSharedStandardMaterial(`batch_floor_${t.floorKey}`, { map: floorMaps[t.floorKey], roughness: 0.46, metalness: 0.04 }),
    floorBath: getSharedStandardMaterial(`bldg_bath_${t.bathKey}`, { map: floorMaps[t.bathKey], roughness: 0.40, metalness: 0.04 }),
    terrazzo: sharedTerrazzo,
    plinthStone: sharedStonePlinth,
    woodTrim: getSharedStandardMaterial(`batch_theme_${idx}_woodTrim`, { color: t.woodTone, roughness: 0.54, metalness: 0.03 }),
    plaster: sharedPlaster,
    wallAccent: getSharedStandardMaterial(`batch_theme_${idx}_wallAccent`, { color: t.wallAccent, roughness: 0.68, metalness: 0.04 }),
    furnitureMain: getSharedStandardMaterial(`batch_theme_${idx}_furnMain`, { color: t.furnitureMain, roughness: 0.90, metalness: 0.01 }),
    furnitureAccent: getSharedStandardMaterial(`batch_theme_${idx}_furnAcc`, { color: t.furnitureAccent, roughness: 0.78, metalness: 0.02 }),
    metalDark: getSharedStandardMaterial(`batch_theme_${idx}_metalDark`, { color: t.metalTone, roughness: 0.34, metalness: 0.80 }),
    brass: sharedBrass,
    marbleWhite: sharedMarble,
    foliage: getSharedStandardMaterial(`batch_theme_${idx}_foliage`, { color: t.foliageTone, roughness: 0.72, metalness: 0.02 }),
    glowWarm: sharedGlow,
    glass: sharedGlass,
    signs: sharedSignsMat,
  }));

  const templates = {
    M1: buildTemplateM1(),
    M2: buildTemplateM2(),
    M3: buildTemplateM3(),
    M4: buildTemplateM4(),
    M5A: buildTemplateM5('A'),
    M5B: buildTemplateM5('B'),
    'M6_1': buildTemplateM6(1),
    'M6_-1': buildTemplateM6(-1),
  };

  const doorHandleGeo = new THREE.BoxGeometry(0.14, 0.04, 0.09);
  const glassMeshes = [];
  const glassDoorPanes = [];
  const dynamicPivots = [];
  const instances = [];

  for (let i = 0; i < RESIDENTIAL_BUILDINGS.length; i++) {
    const spec = RESIDENTIAL_BUILDINGS[i];
    const tplKey = spec.tpl === 'M6' ? `M6_${spec.mx}` : spec.tpl;
    const tpl = templates[tplKey];
    const mats = themeMatSets[spec.themeIdx];

    const bGroup = new THREE.Group();
    bGroup.name = `Edificio #${spec.id} (${spec.styleName})`;
    bGroup.position.set(spec.cx, spec.floorY, spec.cz);
    bGroup.rotation.y = spec.ry;

    for (const [key, geo] of Object.entries(tpl.geos)) {
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, mats[key]);
      mesh.name = `Edificio${spec.id}_${key}`;
      mesh.castShadow =
        key !== 'floorMain' &&
        key !== 'floorBath' &&
        key !== 'terrazzo' &&
        key !== 'glass' &&
        key !== 'signs' &&
        key !== 'foliage';
      mesh.receiveShadow = key !== 'glowWarm' && key !== 'signs';
      if (key === 'glass') {
        mesh.renderOrder = 4;
        glassMeshes.push(mesh);
      }
      bGroup.add(mesh);
    }

    // Facade Plaque (#01..#44)
    const plaqueGeo = createPlaqueGeo(i);
    const plaqueMesh = new THREE.Mesh(plaqueGeo, sharedPlaqueMat);
    plaqueMesh.position.set(tpl.plaqueSpec.pos[0], tpl.plaqueSpec.pos[1], tpl.plaqueSpec.pos[2]);
    plaqueMesh.rotation.y = tpl.plaqueSpec.ry;
    bGroup.add(plaqueMesh);

    if (collider) {
      registerTransformedGeometry(tpl.collPos, tpl.collIdx, spec.cx, spec.floorY, spec.cz, spec.ry, collider);
    }
    if (surfaceIndex) {
      for (const fb of tpl.floorTris) {
        registerTransformedGeometry(fb.pos, fb.idx, spec.cx, spec.floorY, spec.cz, spec.ry, surfaceIndex);
      }
    }

    // Interactive Doors across all floors
    const doors = [];
    for (let dIdx = 0; dIdx < tpl.doorSpecs.length; dIdx++) {
      const ds = tpl.doorSpecs[dIdx];
      const totalW = ds.s1 - ds.s0 - 0.14;
      const leafW = ds.isDouble ? totalW * 0.5 : totalW;
      const doorH = 2.34;
      const frameGeo = new THREE.BoxGeometry(leafW, doorH, 0.055);
      const paneGeo = ds.isGlass
        ? new THREE.BoxGeometry(leafW - 0.16, doorH - 0.24, 0.024)
        : new THREE.BoxGeometry(leafW - 0.14, doorH - 0.14, 0.042);

      const makeLeaf = (pivot, sign) => {
        const frame = new THREE.Mesh(frameGeo, ds.isGlass ? mats.metalDark : mats.woodTrim);
        frame.position.set(sign * leafW * 0.5, doorH * 0.5, 0);
        const pane = new THREE.Mesh(paneGeo, ds.isGlass ? sharedGlass : mats.floorMain);
        pane.position.set(sign * leafW * 0.5, doorH * 0.5 + 0.02, 0);
        if (ds.isGlass) {
          pane.renderOrder = 4;
          glassDoorPanes.push(pane);
        }
        const handle = new THREE.Mesh(doorHandleGeo, sharedBrass);
        handle.position.set(sign * (leafW - 0.12), 1.02, 0);
        pivot.add(frame, pane, handle);
        bGroup.add(pivot);
      };

      const pivotA = new THREE.Group();
      makeLeaf(pivotA, 1);
      if (ds.axis === 'z') pivotA.position.set(ds.s0 + 0.07, ds.floorYOff, ds.fixedPos);
      else pivotA.position.set(ds.fixedPos, ds.floorYOff, ds.s0 + 0.07);
      dynamicPivots.push(pivotA);

      let pivotB = null;
      if (ds.isDouble) {
        pivotB = new THREE.Group();
        makeLeaf(pivotB, -1);
        if (ds.axis === 'z') pivotB.position.set(ds.s1 - 0.07, ds.floorYOff, ds.fixedPos);
        else pivotB.position.set(ds.fixedPos, ds.floorYOff, ds.s1 - 0.07);
        dynamicPivots.push(pivotB);
      }

      const baseRot = ds.axis === 'z' ? 0 : -Math.PI * 0.5;
      const openAngle = Math.PI * 0.45;
      pivotA.rotation.y = baseRot + openAngle;
      if (pivotB) pivotB.rotation.y = baseRot - openAngle;

      doors.push({
        id: ds.id,
        label: `${ds.label} (Edificio #${spec.id})`,
        axis: ds.axis,
        fixedPos: ds.fixedPos,
        s0: ds.s0 + 0.07,
        s1: ds.s1 - 0.07,
        floorYOff: ds.floorYOff,
        midX: ds.axis === 'z' ? (ds.s0 + ds.s1) * 0.5 : ds.fixedPos,
        midZ: ds.axis === 'z' ? ds.fixedPos : (ds.s0 + ds.s1) * 0.5,
        baseRot,
        openAngle,
        angle: openAngle,
        isOpen: true,
        pivotA,
        pivotB,
      });
    }

    rootGroup.add(bGroup);
    if (cullableBuildings) {
      cullableBuildings.push({ mesh: bGroup, cx: spec.cx, cz: spec.cz, radius: spec.radius + 8 });
    }

    instances.push({
      spec,
      tpl,
      group: bGroup,
      cos: Math.cos(spec.ry),
      sin: Math.sin(spec.ry),
      doors,
      hasClosedDoor: false,
    });
  }

  // Remodel Gazebo B#38 near Small Farm (cx=4.21, cz=431.29, y=3.63..7.33) with warm cedar bench & lantern
  {
    const gGroup = new THREE.Group();
    gGroup.name = 'Glorieta Small Farm';
    gGroup.position.set(4.21, 3.63, 431.29);
    const gzB = makeBuilders();
    const gH = makeRoomHelpers(gzB, 1);
    gH.sbox(gzB.terrazzo, -2.55, 2.55, 0.35, 0.42, -2.55, 2.55);
    gH.box(gzB.woodTrim, -1.2, 0.88, 0.0, 0.55, 0.08, 1.80);
    gH.box(gzB.metalDark, -1.2, 0.62, -0.75, 0.48, 0.48, 0.08);
    gH.box(gzB.metalDark, -1.2, 0.62, 0.75, 0.48, 0.48, 0.08);
    gH.box(gzB.brass, 0.0, 3.15, 0.0, 0.14, 0.35, 0.14);
    gH.box(gzB.glowWarm, 0.0, 2.95, 0.0, 0.34, 0.28, 0.34);
    const gzMat = themeMatSets[3];
    for (const [key, bldr] of Object.entries(gzB)) {
      const geo = finalizeBuilder(bldr);
      if (!geo) continue;
      const m = new THREE.Mesh(geo, gzMat[key]);
      m.receiveShadow = true;
      gGroup.add(m);
    }
    rootGroup.add(gGroup);
    if (cullableBuildings) cullableBuildings.push({ mesh: gGroup, cx: 4.21, cz: 431.29, radius: 10 });
  }

  freezeStaticSubtree(rootGroup, dynamicPivots);

  const animatingDoors = new Set();
  let closedDoorCount = 0;
  let nearestDoor = null;

  const refreshClosedState = () => {
    let totalClosed = 0;
    for (let h = 0; h < instances.length; h++) {
      const inst = instances[h];
      let hasClosed = false;
      for (let i = 0; i < inst.doors.length; i++) {
        if (!inst.doors[i].isOpen || inst.doors[i].angle <= 0.65) {
          hasClosed = true;
          totalClosed++;
        }
      }
      inst.hasClosedDoor = hasClosed;
    }
    closedDoorCount = totalClosed;
  };

  function update(dt, playerPos, footY, flyMode, nightFactor = 0) {
    if (animatingDoors.size > 0) {
      let settled = false;
      for (const d of animatingDoors) {
        const target = d.isOpen ? d.openAngle : 0;
        if (Math.abs(d.angle - target) > 0.002) {
          d.angle = THREE.MathUtils.damp(d.angle, target, 10, dt);
          d.pivotA.rotation.y = d.baseRot + d.angle;
          if (d.pivotB) d.pivotB.rotation.y = d.baseRot - d.angle;
        } else {
          d.angle = target;
          d.pivotA.rotation.y = d.baseRot + target;
          if (d.pivotB) d.pivotB.rotation.y = d.baseRot - target;
          animatingDoors.delete(d);
          settled = true;
        }
      }
      if (settled) refreshClosedState();
    }

    let bestDoor = null;
    let bestD2 = 2.7 * 2.7;
    let closestInst = null;
    let closestDistSq = 38 * 38;
    const canCheckPrompt = !flyMode;

    for (let h = 0; h < instances.length; h++) {
      const inst = instances[h];
      if (!inst.group.visible) continue;
      const sp = inst.spec;
      const dxW = playerPos.x - sp.cx;
      const dzW = playerPos.z - sp.cz;
      const distSq = dxW * dxW + dzW * dzW;

      if (distSq < closestDistSq) {
        closestDistSq = distSq;
        closestInst = inst;
      }

      if (canCheckPrompt && distSq <= 28 * 28 && footY >= sp.floorY - 1.5 && footY <= sp.floorY + 13.0) {
        const lx = dxW * inst.cos - dzW * inst.sin;
        const lz = dxW * inst.sin + dzW * inst.cos;
        for (let i = 0; i < inst.doors.length; i++) {
          const d = inst.doors[i];
          if (Math.abs(footY - (sp.floorY + d.floorYOff)) >= 2.0) continue;
          const ddx = lx - d.midX;
          const ddz = lz - d.midZ;
          const d2 = ddx * ddx + ddz * ddz;
          if (d2 <= bestD2) {
            bestD2 = d2;
            bestDoor = d;
          }
        }
      }
    }
    nearestDoor = bestDoor;

    if (!interiorLightRig || !closestInst) return;

    const dist = Math.sqrt(closestDistSq);
    const fade = THREE.MathUtils.clamp(1 - (dist - 22) / 16, 0, 1);
    const boost = THREE.MathUtils.lerp(1.35, 2.55, nightFactor);
    const sp = closestInst.spec;
    const onF2 = closestInst.tpl.lightF2 && footY > sp.floorY + 2.6;
    const la = onF2 ? closestInst.tpl.lightF2 : closestInst.tpl.lightF1;
    const lb = closestInst.tpl.lightF2 && !onF2 ? closestInst.tpl.lightF2 : closestInst.tpl.lightF1;
    interiorLightRig.submit(closestDistSq, {
      ax: sp.cx + la[0] * closestInst.cos + la[2] * closestInst.sin,
      ay: sp.floorY + la[1],
      az: sp.cz - la[0] * closestInst.sin + la[2] * closestInst.cos,
      colorA: 0xffe5b8,
      intensityA: boost * fade,
      distA: 22,
      decayA: 1.4,
      hasB: true,
      bx: sp.cx + lb[0] * closestInst.cos + lb[2] * closestInst.sin,
      by: sp.floorY + lb[1],
      bz: sp.cz - lb[0] * closestInst.sin + lb[2] * closestInst.cos,
      colorB: 0xffe8c0,
      intensityB: boost * 0.85 * fade,
      distB: 22,
      decayB: 1.4,
    });
  }

  function resolveCollisions(pos, footY, radius) {
    if (closedDoorCount === 0) return;
    for (let h = 0; h < instances.length; h++) {
      const inst = instances[h];
      if (!inst.hasClosedDoor || !inst.group.visible) continue;
      const sp = inst.spec;
      if (footY < sp.floorY - 1.6 || footY > sp.floorY + 13.0) continue;
      const dxW = pos.x - sp.cx;
      const dzW = pos.z - sp.cz;
      if (dxW * dxW + dzW * dzW > (sp.radius + 4) * (sp.radius + 4)) continue;

      let lx = dxW * inst.cos - dzW * inst.sin;
      let lz = dxW * inst.sin + dzW * inst.cos;
      let pushed = false;

      for (let i = 0; i < inst.doors.length; i++) {
        const d = inst.doors[i];
        if (d.angle > 0.65 || Math.abs(footY - (sp.floorY + d.floorYOff)) > 2.2) continue;
        const ax = d.axis === 'z' ? d.s0 : d.fixedPos;
        const az = d.axis === 'z' ? d.fixedPos : d.s0;
        const bx = d.axis === 'z' ? d.s1 : d.fixedPos;
        const bz = d.axis === 'z' ? d.fixedPos : d.s1;
        const abx = bx - ax;
        const abz = bz - az;
        const abLenSq = abx * abx + abz * abz;
        if (abLenSq < 1e-6) continue;
        const t = THREE.MathUtils.clamp(((lx - ax) * abx + (lz - az) * abz) / abLenSq, 0, 1);
        const cx = ax + abx * t;
        const cz = az + abz * t;
        const dx = lx - cx;
        const dz = lz - cz;
        const minD = radius + 0.05;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 1e-8) {
          const dist = Math.sqrt(dSq);
          const push = (minD - dist) / dist;
          lx += dx * push;
          lz += dz * push;
          pushed = true;
        }
      }

      if (pushed) {
        pos.x = sp.cx + lx * inst.cos + lz * inst.sin;
        pos.z = sp.cz - lx * inst.sin + lz * inst.cos;
      }
    }
  }

  function toggleNearestDoor() {
    if (!nearestDoor) return false;
    nearestDoor.isOpen = !nearestDoor.isOpen;
    animatingDoors.add(nearestDoor);
    refreshClosedState();
    return true;
  }

  function getPrompt() {
    if (!nearestDoor) return null;
    return `${nearestDoor.label} · [E] ${nearestDoor.isOpen ? 'Cerrar' : 'Abrir'}`;
  }

  let currentFastGlass = false;

  return {
    group: rootGroup,
    update,
    resolveCollisions,
    toggleNearestDoor,
    getPrompt,
    setQuality: ({ fastGlass = false, isPotato = false } = {}) => {
      const useFast = Boolean(fastGlass || isPotato);
      if (useFast !== currentFastGlass) {
        currentFastGlass = useFast;
        const gm = useFast ? sharedEcoGlass : sharedGlass;
        for (let i = 0; i < glassMeshes.length; i++) glassMeshes[i].material = gm;
        for (let i = 0; i < glassDoorPanes.length; i++) glassDoorPanes[i].material = gm;
      }
    },
    setAllowLights: () => {},
  };
}
