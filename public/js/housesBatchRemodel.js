import * as THREE from 'three';
import {
  freezeStaticSubtree,
  getCachedCanvasTexture,
  getSharedGlassMaterials,
  getSharedStandardMaterial,
} from './renderOpt.js';

const F = 0.0;
const C = 3.5;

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
    name: 'Terracota Palm',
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
    name: 'Loft Carbón',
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
    name: 'Botánica Salvia',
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
    name: 'Costa Egeo',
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
    name: 'Estudio Espresso',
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

// All 27 remaining House_1 (#7–#22) & House_2 (#23–#33) buildings across BoisCounty
// Extracted directly from geometry.bin with <= 0.0012m alignment error.
const RAW_HOUSES = [
  { id: 7, tpl: 'B', cx: -366.53, cz: -56.06, floorY: 4.54, ry: 3.14159, zone: 'Trailers' },
  { id: 8, tpl: 'A', cx: -366.7, cz: -42.4, floorY: 4.6, ry: 0, zone: 'Trailers' },
  { id: 9, tpl: 'B', cx: -336.4, cz: -47.3, floorY: 4.61, ry: 1.5708, zone: 'Trailers' },
  { id: 10, tpl: 'B', cx: 74.96, cz: -390.91, floorY: 28.17, ry: 0, zone: 'Mountains & Tower' },
  { id: 11, tpl: 'B', cx: -12.5, cz: -252.9, floorY: 4.6, ry: 5.49779, zone: 'Stadium' },
  { id: 12, tpl: 'B', cx: 9.2, cz: -225.3, floorY: 4.595, ry: 5.23599, zone: 'Stadium' },
  { id: 13, tpl: 'B', cx: 94.34, cz: -271.85, floorY: 16.45, ry: 3.66519, zone: 'Mountains & Tower' },
  { id: 14, tpl: 'B', cx: -259.87, cz: 84.61, floorY: 4.57, ry: 4.33278, zone: 'Big Bridge' },
  { id: 15, tpl: 'B', cx: -409.49, cz: 318.265, floorY: 2.69, ry: 1.5708, zone: 'Small Town' },
  { id: 16, tpl: 'B', cx: -389.247, cz: 318.731, floorY: 2.69, ry: 4.71239, zone: 'Small Town' },
  { id: 17, tpl: 'B', cx: -57.46, cz: 55.97, floorY: 4.53, ry: 0, zone: 'Big City' },
  { id: 18, tpl: 'B', cx: -61.0, cz: 94.0, floorY: 4.6, ry: 3.14159, zone: 'Big City' },
  { id: 19, tpl: 'A', cx: 357.614, cz: -98.416, floorY: 4.725, ry: 1.5708, zone: 'Gas Station' },
  { id: 20, tpl: 'B', cx: 431.5, cz: -96.2, floorY: 4.72, ry: 0, zone: 'Gas Station' },
  { id: 21, tpl: 'B', cx: 432.0, cz: -70.4, floorY: 4.72, ry: 3.14159, zone: 'Gas Station' },
  { id: 22, tpl: 'A', cx: 63.59, cz: 360.25, floorY: 4.79, ry: 3.40339, zone: 'Small Farm' },
  { id: 23, tpl: 'A', cx: -384.4, cz: -371.3, floorY: 9.99, ry: 1.21039, zone: 'Airport Hangars' },
  { id: 24, tpl: 'A', cx: -398.05, cz: -271.81, floorY: 8.67, ry: 0, zone: 'Military Base' },
  { id: 25, tpl: 'A', cx: -365.55, cz: -271.81, floorY: 8.67, ry: 0, zone: 'Military Base' },
  { id: 26, tpl: 'A', cx: -260.83, cz: -374.84, floorY: 7.447, ry: 1.5708, zone: 'Airport Hangars' },
  { id: 27, tpl: 'B', cx: -337.89, cz: -288.48, floorY: 8.7, ry: 1.5708, zone: 'Military Base' },
  { id: 28, tpl: 'A', cx: -239.73, cz: -378.11, floorY: 7.45, ry: 1.5708, zone: 'Airport Hangars' },
  { id: 29, tpl: 'A', cx: -343.55, cz: -271.81, floorY: 8.67, ry: 0, zone: 'Military Base' },
  { id: 30, tpl: 'B', cx: -210.43, cz: -401.49, floorY: 7.4, ry: 0, zone: 'Airport Hangars' },
  { id: 31, tpl: 'B', cx: -250.93, cz: -345.5, floorY: 7.38, ry: 3.14159, zone: 'Airport Hangars' },
  { id: 32, tpl: 'B', cx: -230.6, cz: -345.5, floorY: 7.38, ry: 3.14159, zone: 'Airport Hangars' },
  { id: 33, tpl: 'A', cx: -392.6, cz: -56.2, floorY: 4.57, ry: 3.14159, zone: 'Trailers' },
];

export const BATCH_HOUSES = RAW_HOUSES.map((h, i) => {
  const themeIdx = i % THEMES.length;
  const c = Math.cos(h.ry);
  const s = Math.sin(h.ry);
  const lx = 2.125;
  const lz = 8.4;
  return {
    ...h,
    themeIdx,
    styleName: THEMES[themeIdx].name,
    spawnX: Number((h.cx + lx * c + lz * s).toFixed(1)),
    spawnZ: Number((h.cz - lx * s + lz * c).toFixed(1)),
    spawnY: Number((h.floorY - 0.05).toFixed(2)),
    yaw: Number(h.ry.toFixed(4)),
  };
});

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
  ctx.fillStyle = '#4a5159';
  ctx.fillRect(0, 0, 256, 256);
  const tiles = ['#525a63', '#444b53', '#5c646d', '#495058'];
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = tiles[(r * 3 + col) % tiles.length];
      ctx.fillRect(col * 64 + 2, r * 64 + 2, 60, 60);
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
  ctx.fillStyle = '#e5ded0';
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      const x = col * 64;
      const y = r * 64;
      ctx.fillStyle = (r + col) % 2 === 0 ? '#3f6a73' : '#cf9658';
      ctx.beginPath();
      ctx.arc(x + 32, y + 32, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4efe5';
      ctx.beginPath();
      ctx.arc(x + 32, y + 32, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c5baa7';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 64, 64);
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
  ctx.fillStyle = '#152028';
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

  // (0,0) Horizon Sunset Screen
  cell(0, 0, () => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#f3ce88');
    g.addColorStop(0.55, '#db724c');
    g.addColorStop(0.58, '#295770');
    g.addColorStop(1, '#142f40');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#fff0be';
    ctx.beginPath(); ctx.arc(164, 108, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText('BOIS RESIDENCE', 22, 34);
  });

  // (1,0) Modernist Arch Poster
  cell(1, 0, () => {
    ctx.fillStyle = '#f5efe3';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#9e7445';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);
    ctx.fillStyle = '#3f6753';
    ctx.beginPath(); ctx.arc(128, 128, 52, Math.PI, 0); ctx.lineTo(180, 188); ctx.lineTo(76, 188); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d48f3e';
    ctx.beginPath(); ctx.arc(128, 92, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1f2826';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOISCOUNTY', 128, 222);
  });

  // (0,1) Studio Workstation Screen
  cell(0, 1, () => {
    ctx.fillStyle = '#101d28';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#25435c';
    ctx.lineWidth = 2;
    for (let i = 32; i < 256; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    ctx.fillStyle = '#8ad6ff';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText('ESTUDIO DE HOGAR', 28, 44);
    ctx.strokeStyle = '#e5b865';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 70, 184, 132);
    ctx.fillStyle = '#b9e7ff';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('CLIMA · CONFORT', 46, 128);
    ctx.fillText('SISTEMA ACTIVO', 46, 158);
  });

  // (1,1) Botanical Framed Print
  cell(1, 1, () => {
    ctx.fillStyle = '#ece6da';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#4f6d59';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);
    ctx.fillStyle = '#4f6d59';
    ctx.beginPath(); ctx.ellipse(128, 120, 44, 68, 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ece6da';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(116, 184); ctx.lineTo(140, 62); ctx.stroke();
    ctx.fillStyle = '#25332b';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GALERÍA BOTÁNICA', 128, 222);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

// 6x5 plaque atlas for Casa #07..#33 (cells 0..26)
function createPlaquesAtlasTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1d2b36';
  ctx.fillRect(0, 0, 512, 512);
  const cols = 6;
  const rows = 5;
  const cw = 512 / cols;
  const ch = 512 / rows;
  for (let i = 0; i < 27; i++) {
    const num = i + 7;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * cw;
    const y = row * ch;
    ctx.fillStyle = '#1c2c38';
    ctx.fillRect(x, y, cw, ch);
    ctx.strokeStyle = '#dfc07c';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 6, y + 8, cw - 12, ch - 16);
    ctx.fillStyle = '#dfc07c';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CASA', x + cw * 0.5, y + 29);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(`#${String(num).padStart(2, '0')}`, x + cw * 0.5, y + 68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeBuilders() {
  return {
    floorMain: createBuilder(),
    floorBath: createBuilder(),
    terrazzo: createBuilder(),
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

function buildTemplateA() {
  const B = makeBuilders();

  const addPlant = (px, py, pz, potW = 0.44, potH = 0.42, leafW = 0.56, leafH = 0.70, coll = true) => {
    addBox(B.furnitureAccent, px, py + potH * 0.5 + 0.12, pz, potW, potH, potW);
    addBox(B.brass, px - potW * 0.34, py + 0.16, pz - potW * 0.34, 0.04, 0.32, 0.04);
    addBox(B.brass, px + potW * 0.34, py + 0.16, pz - potW * 0.34, 0.04, 0.32, 0.04);
    addBox(B.brass, px, py + 0.16, pz + potW * 0.38, 0.04, 0.32, 0.04);
    addBox(B.woodTrim, px, py + potH + 0.22, pz, 0.07, 0.20, 0.07);
    addBox(B.foliage, px, py + potH + leafH * 0.5 + 0.14, pz, leafW, leafH, leafW);
    addBox(B.foliage, px + leafW * 0.16, py + potH + leafH * 0.74, pz - leafW * 0.14, leafW * 0.62, leafH * 0.5, leafW * 0.62, 0.46);
    if (coll) addSpanBox(B.collSolid, px - potW * 0.55, px + potW * 0.55, py, py + potH + leafH + 0.14, pz - potW * 0.55, pz + potW * 0.55);
  };

  const addWindow = (axis, fixedPos, s0, s1, y0, y1) => {
    const span = s1 - s0;
    const h = y1 - y0;
    const midY = (y0 + y1) * 0.5;
    const midS = (s0 + s1) * 0.5;
    const placeBox = (builder, sc, yc, sw, yh, dp) => {
      if (axis === 'z') addBox(builder, sc, yc, fixedPos, sw, yh, dp);
      else addBox(builder, fixedPos, yc, sc, dp, yh, sw);
    };
    placeBox(B.metalDark, s0 + 0.035, midY, 0.07, h, 0.25);
    placeBox(B.metalDark, s1 - 0.035, midY, 0.07, h, 0.25);
    placeBox(B.metalDark, midS, y1 - 0.035, span, 0.07, 0.25);
    placeBox(B.woodTrim, midS, y0 + 0.03, span + 0.06, 0.06, 0.30);
    placeBox(B.metalDark, midS, midY, 0.045, h - 0.08, 0.12);
    placeBox(B.brass, midS, midY + 0.26, span - 0.10, 0.035, 0.10);
    placeBox(B.glass, midS - span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(B.glass, midS + span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(B.collSolid, midS, midY, span, h, 0.18);
  };

  // Exact 6 windows of Template A (local space, center (0, 0, 0))
  addWindow('z', -4.125, 0.875, 2.875, 1.0, 3.0); // North Kitchen
  addWindow('z', -4.125, 5.5, 7.5, 1.0, 3.0);     // North Lounge
  addWindow('x', 9.125, -3.0, -1.0, 1.0, 3.0);    // East N Lounge
  addWindow('x', 9.125, 1.0, 3.0, 1.0, 3.0);      // East S Dining
  addWindow('z', 4.125, -7.5, -5.5, 1.0, 3.0);    // South Bath
  addWindow('z', 4.125, -4.125, -2.125, 1.0, 3.0);// South Studio

  // Front Door Frame (Z = +4.125, X[1.00..3.25])
  addSpanBox(B.metalDark, 1.0, 1.08, F, 2.5, 4.0, 4.25);
  addSpanBox(B.metalDark, 3.17, 3.25, F, 2.5, 4.0, 4.25);
  addSpanBox(B.metalDark, 1.0, 3.25, 2.42, 2.5, 4.0, 4.25);

  // Exterior South Porch (X[-0.63..4.87], Z[4.25..6.35]) + Deep Foundation & Step
  addSpanBox(B.terrazzo, -0.63, 4.87, -0.34, F + 0.015, 4.25, 6.35);
  addSpanBox(B.marbleWhite, 0.87, 3.37, -0.34, -0.07, 6.35, 6.95);
  for (const px of [-0.45, 4.69]) {
    addSpanBox(B.metalDark, px - 0.08, px + 0.08, -0.34, 2.54, 6.10, 6.26);
    addSpanBox(B.collSolid, px - 0.10, px + 0.10, -0.34, 2.54, 6.08, 6.28);
  }
  addSpanBox(B.floorBath, -0.53, 0.42, F + 0.02, 2.54, 6.10, 6.26);
  addSpanBox(B.collSolid, -0.57, 0.45, F, 2.54, 6.08, 6.28);
  addSpanBox(B.metalDark, -0.71, 4.95, 2.54, 2.70, 4.25, 6.40);
  addSpanBox(B.woodTrim, -0.59, 4.83, 2.52, 2.56, 4.25, 6.32);

  for (const lx of [0.67, 3.59]) {
    addBox(B.metalDark, lx, 2.04, 4.29, 0.20, 0.42, 0.08);
    addBox(B.glowWarm, lx, 2.04, 4.31, 0.14, 0.30, 0.06);
  }
  addSpanBox(B.woodTrim, 3.57, 4.55, F + 0.38, F + 0.44, 4.80, 5.35);
  addSpanBox(B.metalDark, 3.63, 3.71, F, F + 0.38, 4.85, 5.30);
  addSpanBox(B.metalDark, 4.41, 4.49, F, F + 0.38, 4.85, 5.30);
  addSpanBox(B.collSolid, 3.53, 4.59, F, F + 0.50, 4.76, 5.39);
  addPlant(-0.03, F, 5.40, 0.44, 0.40, 0.58, 0.72, true);
  addPlant(5.29, F, 5.30, 0.44, 0.40, 0.56, 0.68, true);

  // Flooring & Ceiling Beams
  addSpanBox(B.floorMain, 4.02, 8.98, F - 0.01, F + 0.016, -3.98, 3.98);  // East Lounge
  addSpanBox(B.terrazzo, -0.23, 3.73, F - 0.01, F + 0.018, 0.76, 3.98);  // Foyer
  addSpanBox(B.terrazzo, 0.02, 3.73, F - 0.01, F + 0.018, -3.98, 0.48);  // Kitchen
  addSpanBox(B.floorMain, -4.68, -0.23, F - 0.01, F + 0.016, -3.98, 3.98); // Studio
  addSpanBox(B.floorMain, -8.98, -4.88, F - 0.01, F + 0.016, -3.98, -0.18); // Master Suite
  addSpanBox(B.floorBath, -8.98, -4.88, F - 0.01, F + 0.018, -0.02, 3.98); // Spa Bath

  for (let cx = -7.4; cx <= 7.8; cx += 2.6) {
    addSpanBox(B.woodTrim, cx - 0.06, cx + 0.06, C - 0.14, C - 0.02, -3.98, 3.98);
  }
  for (const [lx, lz] of [[6.45, -1.7], [6.45, 2.4], [1.8, -1.7], [-2.4, 0.0], [-6.9, -2.1], [-6.9, 2.0]]) {
    addBox(B.brass, lx, C - 0.04, lz, 0.90, 0.05, 0.90);
    addBox(B.glowWarm, lx, C - 0.07, lz, 0.76, 0.03, 0.76);
  }

  // Suite & Bath Interior Partitions
  addSpanBox(B.plaster, -4.88, -4.68, F, C, -4.0, -1.9);
  addSpanBox(B.plaster, -4.88, -4.68, F, C, -0.45, 4.0);
  addSpanBox(B.plaster, -4.88, -4.68, 2.30, C, -1.9, -0.45);
  addSpanBox(B.collSolid, -4.90, -4.66, F, C, -4.0, -1.9);
  addSpanBox(B.collSolid, -4.90, -4.66, F, C, -0.45, 4.0);

  addSpanBox(B.plaster, -9.0, -7.53, F, C, -0.18, -0.02);
  addSpanBox(B.plaster, -6.33, -4.88, F, C, -0.18, -0.02);
  addSpanBox(B.plaster, -7.53, -6.33, 2.30, C, -0.18, -0.02);
  addSpanBox(B.collSolid, -9.0, -7.53, F, C, -0.20, 0.0);
  addSpanBox(B.collSolid, -6.33, -4.88, F, C, -0.20, 0.0);

  // East Lounge & Dining
  addSpanBox(B.wallAccent, 4.01, 4.09, F + 0.02, C - 0.14, -3.98, 0.70);
  addSpanBox(B.woodTrim, 4.11, 4.67, F + 0.02, F + 0.56, -3.0, -0.15);
  addSpanBox(B.metalDark, 4.11, 4.19, F + 0.78, F + 1.86, -2.55, -0.60);
  addAtlasPlane(B.signs, 4.21, F + 1.32, -1.58, 1.82, 0.98, Math.PI * 0.5, 0, 0);
  addSpanBox(B.collSolid, 4.01, 4.71, F, F + 0.66, -3.04, -0.11);

  addSpanBox(B.furnitureMain, 4.87, 7.82, F + 0.016, F + 0.032, -3.25, 0.05);
  addSpanBox(B.furnitureAccent, 6.57, 7.53, F + 0.14, F + 0.44, -2.95, -0.25);
  addSpanBox(B.furnitureAccent, 7.25, 7.53, F + 0.44, F + 0.86, -2.95, -0.25);
  addSpanBox(B.furnitureMain, 6.99, 7.27, F + 0.44, F + 0.66, -2.60, -2.12);
  addSpanBox(B.collSolid, 6.53, 7.57, F, F + 0.90, -3.00, -0.20);
  addSpanBox(B.woodTrim, 5.39, 6.19, F + 0.34, F + 0.40, -2.25, -0.95);
  addSpanBox(B.brass, 5.49, 6.09, F + 0.02, F + 0.34, -2.15, -1.05);
  addSpanBox(B.collSolid, 5.35, 6.23, F, F + 0.44, -2.30, -0.90);

  // South Dining Nook
  addSpanBox(B.woodTrim, 6.12, 7.82, F + 0.72, F + 0.78, 1.60, 3.20);
  addBox(B.brass, 6.97, F + 0.37, 2.40, 0.24, 0.70, 0.24);
  addBox(B.brass, 6.97, F + 0.03, 2.40, 0.72, 0.04, 0.72);
  for (const cz of [2.05, 2.75]) {
    addBox(B.furnitureMain, 5.72, F + 0.46, cz, 0.44, 0.08, 0.44);
    addBox(B.woodTrim, 5.52, F + 0.72, cz, 0.08, 0.46, 0.42);
    addBox(B.furnitureMain, 8.22, F + 0.46, cz, 0.44, 0.08, 0.44);
    addBox(B.woodTrim, 8.42, F + 0.72, cz, 0.08, 0.46, 0.42);
  }
  addSpanBox(B.collSolid, 5.45, 8.49, F, F + 0.96, 1.54, 3.26);
  addBox(B.metalDark, 8.45, F + 0.90, -3.45, 0.14, 1.76, 0.14);
  addBox(B.glowWarm, 8.45, F + 1.78, -3.45, 0.38, 0.30, 0.38);
  addPlant(8.42, F, 3.48, 0.42, 0.40, 0.56, 0.70, true);

  // North-Mid Gourmet Kitchen
  addSpanBox(B.wallAccent, 0.02, 2.82, F + 0.02, F + 0.86, -3.98, -3.28);
  addSpanBox(B.marbleWhite, 0.02, 2.85, F + 0.86, F + 0.92, -3.98, -3.24);
  addSpanBox(B.metalDark, 1.49, 2.25, F + 0.88, F + 0.94, -3.78, -3.42);
  addSpanBox(B.brass, 1.83, 1.91, F + 0.92, F + 1.24, -3.86, -3.78);
  addSpanBox(B.wallAccent, 0.02, 0.75, F + 0.02, F + 0.86, -3.26, -0.40);
  addSpanBox(B.marbleWhite, 0.02, 0.79, F + 0.86, F + 0.92, -3.28, -0.38);
  addSpanBox(B.metalDark, 0.15, 0.67, F + 0.92, F + 0.95, -2.35, -1.35);
  addSpanBox(B.brass, 0.04, 0.71, F + 1.84, F + 2.12, -2.45, -1.25);
  addSpanBox(B.woodTrim, 0.02, 0.45, F + 1.78, F + 2.46, -1.15, 0.25);
  addSpanBox(B.furnitureMain, 2.89, 3.73, F + 0.02, F + 2.12, -3.98, -3.12);
  addSpanBox(B.woodTrim, 3.19, 3.73, F + 0.02, F + 0.88, -2.05, -0.35);
  addSpanBox(B.marbleWhite, 3.15, 3.73, F + 0.88, F + 0.93, -2.08, -0.32);
  addSpanBox(B.collSolid, 0.01, 2.87, F, F + 1.00, -3.98, -3.22);
  addSpanBox(B.collSolid, 0.01, 0.81, F, F + 1.00, -3.28, -0.36);
  addSpanBox(B.collSolid, 2.87, 3.73, F, F + 2.14, -3.98, -3.08);
  addSpanBox(B.collSolid, 3.13, 3.73, F, F + 0.98, -2.10, -0.30);

  // Mid-West Studio & Reading Corner
  addSpanBox(B.woodTrim, -0.95, -0.27, F + 0.02, F + 0.76, -2.90, 0.10);
  addSpanBox(B.metalDark, -0.78, -0.35, F + 0.76, F + 0.84, -1.85, -1.35);
  addAtlasPlane(B.signs, -0.29, F + 1.44, -1.40, 1.05, 0.84, -Math.PI * 0.5, 1, 0);
  addSpanBox(B.collSolid, -0.98, -0.25, F, F + 0.90, -2.94, 0.14);

  addSpanBox(B.woodTrim, -4.18, -1.73, F + 0.72, F + 0.78, -3.98, -3.22);
  addSpanBox(B.metalDark, -4.13, -4.05, F + 0.02, F + 0.72, -3.92, -3.28);
  addSpanBox(B.metalDark, -1.86, -1.78, F + 0.02, F + 0.72, -3.92, -3.28);
  addBox(B.metalDark, -2.95, F + 1.06, -3.78, 0.78, 0.46, 0.06);
  addAtlasPlane(B.signs, -2.95, F + 1.06, -3.74, 0.72, 0.40, 0, 0, 1);
  addBox(B.wallAccent, -2.95, F + 0.46, -2.65, 0.48, 0.08, 0.48);
  addBox(B.wallAccent, -2.95, F + 0.74, -2.42, 0.46, 0.50, 0.08);
  addSpanBox(B.collSolid, -4.21, -1.69, F, F + 1.15, -4.00, -2.36);

  addSpanBox(B.furnitureMain, -4.18, -1.88, F + 0.016, F + 0.032, 1.20, 3.35);
  addBox(B.furnitureAccent, -3.63, F + 0.36, 2.30, 0.78, 0.30, 0.78, 0.35);
  addBox(B.furnitureAccent, -3.91, F + 0.64, 2.14, 0.16, 0.48, 0.74, 0.35);
  addBox(B.woodTrim, -2.43, F + 0.46, 3.15, 0.52, 0.06, 0.52);
  addBox(B.brass, -2.43, F + 0.23, 3.15, 0.10, 0.44, 0.10);
  addSpanBox(B.collSolid, -4.13, -3.13, F, F + 0.90, 1.75, 2.80);
  addSpanBox(B.collSolid, -2.71, -2.15, F, F + 0.52, 2.87, 3.43);

  // NW Master Suite
  addSpanBox(B.wallAccent, -8.97, -4.91, F + 0.02, C - 0.14, -3.98, -3.90);
  addSpanBox(B.woodTrim, -8.28, -6.23, F + 0.04, F + 0.34, -3.86, -1.72);
  addSpanBox(B.furnitureMain, -8.41, -6.10, F + 0.34, F + 1.24, -3.92, -3.78);
  addSpanBox(B.marbleWhite, -8.20, -6.31, F + 0.34, F + 0.62, -3.76, -1.80);
  addSpanBox(B.furnitureAccent, -8.22, -6.29, F + 0.56, F + 0.65, -2.58, -1.78);
  addSpanBox(B.collSolid, -8.33, -6.18, F, F + 0.86, -3.92, -1.68);
  for (const nx of [-8.67, -5.78]) {
    addBox(B.woodTrim, nx, F + 0.34, -3.60, 0.48, 0.44, 0.46);
    addBox(B.brass, nx, F + 0.64, -3.60, 0.12, 0.18, 0.12);
    addBox(B.glowWarm, nx, F + 0.80, -3.60, 0.24, 0.22, 0.24);
    addSpanBox(B.collSolid, nx - 0.26, nx + 0.26, F, F + 0.88, -3.86, -3.34);
  }
  addSpanBox(B.woodTrim, -8.98, -8.45, F + 0.12, F + 0.86, -1.45, -0.30);
  addSpanBox(B.collSolid, -8.99, -8.41, F, F + 0.90, -1.48, -0.26);

  // SW Spa Bathroom
  addSpanBox(B.floorBath, -8.98, -7.68, F + 0.018, F + 0.07, 0.0, 1.75);
  addSpanBox(B.glass, -7.72, -7.68, F + 0.07, F + 2.20, 0.0, 1.20);
  addSpanBox(B.metalDark, -7.75, -7.65, F + 0.07, F + 2.22, 1.16, 1.22);
  addSpanBox(B.brass, -8.98, -8.51, F + 2.02, F + 2.18, 0.82, 0.92);
  addSpanBox(B.collSolid, -7.77, -7.63, F, F + 2.20, 0.0, 1.24);
  addSpanBox(B.woodTrim, -8.98, -8.27, F + 0.44, F + 0.86, 2.00, 3.75);
  addSpanBox(B.marbleWhite, -8.98, -8.25, F + 0.86, F + 0.92, 1.96, 3.78);
  addSpanBox(B.glowWarm, -8.98, -8.90, F + 1.15, F + 2.08, 2.14, 3.62);
  addSpanBox(B.glass, -8.90, -8.86, F + 1.21, F + 2.02, 2.20, 3.56);
  addSpanBox(B.collSolid, -8.99, -8.23, F, F + 1.10, 1.94, 3.80);
  addSpanBox(B.marbleWhite, -5.65, -4.93, F + 0.02, F + 0.44, 0.30, 1.02);
  addSpanBox(B.marbleWhite, -5.25, -4.90, F + 0.44, F + 0.88, 0.22, 1.10);
  addSpanBox(B.collSolid, -5.69, -4.89, F, F + 0.95, 0.20, 1.12);

  const geos = {};
  for (const [k, b] of Object.entries(B)) {
    if (k === 'collSolid') continue;
    geos[k] = finalizeBuilder(b);
  }
  const doorSpecs = [
    { id: 'front', label: 'Puerta Principal', axis: 'z', fixedPos: 4.125, s0: 1.0, s1: 3.25, isGlass: true, isDouble: true },
    { id: 'lounge', label: 'Puerta Salón', axis: 'x', fixedPos: 3.875, s0: 1.25, s1: 3.5, isGlass: true, isDouble: true },
    { id: 'kitchen', label: 'Puerta Cocina', axis: 'z', fixedPos: 0.625, s0: 0.5, s1: 2.75, isGlass: true, isDouble: true },
    { id: 'suite', label: 'Puerta Suite', axis: 'x', fixedPos: -4.78, s0: -1.9, s1: -0.45, isGlass: false, isDouble: false },
    { id: 'bath', label: 'Puerta Baño', axis: 'z', fixedPos: -0.1, s0: -7.53, s1: -6.33, isGlass: false, isDouble: false },
  ];

  return {
    geos,
    collPos: B.collSolid.pos,
    collIdx: B.collSolid.idx,
    floorTris: [B.floorMain, B.floorBath, B.terrazzo].filter((x) => x.vCount > 0),
    doorSpecs,
    plaqueLocal: [0.57, 1.54, 4.30],
    lightA: [4.97, C - 0.55, 0.0],
    lightB: [-5.03, C - 0.55, 0.0],
  };
}

function buildTemplateB() {
  const B = makeBuilders();

  const addPlant = (px, py, pz, potW = 0.44, potH = 0.44, leafW = 0.56, leafH = 0.70, coll = true) => {
    addBox(B.furnitureAccent, px, py + potH * 0.5, pz, potW, potH, potW);
    addBox(B.woodTrim, px, py + potH + 0.14, pz, 0.08, 0.28, 0.08);
    addBox(B.foliage, px, py + potH + leafH * 0.5 + 0.06, pz, leafW, leafH, leafW);
    addBox(B.foliage, px + leafW * 0.16, py + potH + leafH * 0.72, pz - leafW * 0.14, leafW * 0.62, leafH * 0.5, leafW * 0.62, 0.45);
    if (coll) addSpanBox(B.collSolid, px - potW * 0.55, px + potW * 0.55, py, py + potH + leafH, pz - potW * 0.55, pz + potW * 0.55);
  };

  const addWindow = (axis, fixedPos, s0, s1, y0, y1) => {
    const span = s1 - s0;
    const h = y1 - y0;
    const midY = (y0 + y1) * 0.5;
    const midS = (s0 + s1) * 0.5;
    const placeBox = (builder, sc, yc, sw, yh, dp) => {
      if (axis === 'z') addBox(builder, sc, yc, fixedPos, sw, yh, dp);
      else addBox(builder, fixedPos, yc, sc, dp, yh, sw);
    };
    placeBox(B.metalDark, s0 + 0.035, midY, 0.07, h, 0.25);
    placeBox(B.metalDark, s1 - 0.035, midY, 0.07, h, 0.25);
    placeBox(B.metalDark, midS, y1 - 0.035, span, 0.07, 0.25);
    placeBox(B.furnitureAccent, midS, y0 + 0.03, span + 0.06, 0.06, 0.30);
    placeBox(B.metalDark, midS, midY, 0.045, h - 0.08, 0.12);
    placeBox(B.metalDark, midS, midY + 0.20, span - 0.10, 0.035, 0.10);
    placeBox(B.glass, midS - span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(B.glass, midS + span * 0.24, midY, span * 0.45, h - 0.12, 0.022);
    placeBox(B.collSolid, midS, midY, span, h, 0.18);
  };

  // Exact 5 windows of Template B (local space, center (0, 0, 0))
  addWindow('z', 4.125, -7.5, -5.5, 1.0, 3.0);    // South SW Spa
  addWindow('z', 4.125, -4.125, -2.125, 1.0, 3.0);// South Kitchen
  addWindow('z', -4.125, -1.25, 0.75, 1.0, 3.0);  // North Dining
  addWindow('x', 9.125, -3.0, -1.0, 1.0, 3.0);    // East N Lounge
  addWindow('x', 9.125, 1.0, 3.0, 1.0, 3.0);      // East S Lounge

  // Front Door Frame (Z = +4.125, X[1.00..3.25])
  addSpanBox(B.metalDark, 1.0, 1.08, F, 2.5, 4.0, 4.25);
  addSpanBox(B.metalDark, 3.17, 3.25, F, 2.5, 4.0, 4.25);
  addSpanBox(B.metalDark, 1.0, 3.25, 2.42, 2.5, 4.0, 4.25);

  // Exterior South Pergola Porch (X[-0.58..4.82], Z[4.25..6.40]) + Deep Foundation & Step
  addSpanBox(B.floorBath, -0.58, 4.82, -0.34, F + 0.015, 4.25, 6.40);
  addSpanBox(B.marbleWhite, 0.92, 3.32, -0.34, -0.07, 6.40, 6.98);
  for (const px of [-0.43, 4.67]) {
    addSpanBox(B.woodTrim, px - 0.09, px + 0.09, -0.34, 2.56, 6.14, 6.32);
    addSpanBox(B.collSolid, px - 0.11, px + 0.11, -0.34, 2.56, 6.12, 6.34);
  }
  addSpanBox(B.metalDark, -0.65, 4.89, 2.56, 2.68, 4.25, 6.44);
  for (let bx = -0.45; bx <= 4.69; bx += 0.56) {
    addSpanBox(B.woodTrim, bx - 0.035, bx + 0.035, 2.68, 2.80, 4.25, 6.40);
  }
  for (const lx of [0.67, 3.59]) {
    addBox(B.metalDark, lx, 2.06, 4.29, 0.22, 0.40, 0.06);
    addBox(B.glowWarm, lx, 2.06, 4.31, 0.16, 0.30, 0.05);
  }
  addSpanBox(B.woodTrim, -0.25, 0.72, F + 0.38, F + 0.44, 5.35, 5.90);
  addSpanBox(B.metalDark, -0.19, -0.11, F, F + 0.38, 5.40, 5.85);
  addSpanBox(B.metalDark, 0.58, 0.66, F, F + 0.38, 5.40, 5.85);
  addSpanBox(B.collSolid, -0.28, 0.75, F, F + 0.50, 5.32, 5.94);
  addPlant(4.15, F, 5.85, 0.48, 0.46, 0.62, 0.74, true);
  addPlant(-0.95, F, 4.85, 0.44, 0.42, 0.56, 0.64, true);

  // Flooring & Ceiling Beams
  addSpanBox(B.floorMain, 4.02, 8.98, F - 0.01, F + 0.016, -3.98, 3.98);  // East Lounge
  addSpanBox(B.terrazzo, -1.23, 3.73, F - 0.01, F + 0.018, -3.98, 3.98);  // Foyer & Dining
  addSpanBox(B.terrazzo, -4.73, -1.23, F - 0.01, F + 0.018, -3.98, -0.25);// North Hall
  addSpanBox(B.floorBath, -4.73, -1.52, F - 0.01, F + 0.018, 0.02, 3.98); // South Kitchen
  addSpanBox(B.floorMain, -8.98, -5.02, F - 0.01, F + 0.016, -3.98, 0.12);// Master Bedroom
  addSpanBox(B.terrazzo, -8.98, -5.02, F - 0.01, F + 0.018, 0.28, 3.98);  // SW Spa Bath

  for (let cx = -7.4; cx <= 7.8; cx += 2.6) {
    addSpanBox(B.woodTrim, cx - 0.06, cx + 0.06, C - 0.14, C - 0.02, -3.98, 3.98);
  }
  for (const [lx, lz] of [[6.47, 0.0], [1.27, 0.0], [-3.13, 2.0], [-7.03, -1.9], [-7.03, 2.1]]) {
    addBox(B.woodTrim, lx, C - 0.04, lz, 0.92, 0.05, 0.92);
    addBox(B.glowWarm, lx, C - 0.07, lz, 0.78, 0.03, 0.78);
  }

  // Ensuite Bathroom Partition (Z = +0.20, X[-9.00..-5.00], door X[-6.73..-5.53])
  addSpanBox(B.plaster, -9.0, -6.73, F, C, 0.12, 0.28);
  addSpanBox(B.plaster, -5.53, -5.0, F, C, 0.12, 0.28);
  addSpanBox(B.plaster, -6.73, -5.53, 2.25, C, 0.12, 0.28);
  addSpanBox(B.collSolid, -9.0, -6.73, F, C, 0.10, 0.30);
  addSpanBox(B.collSolid, -5.53, -5.0, F, C, 0.10, 0.30);

  // East Lounge
  addSpanBox(B.wallAccent, 4.03, 8.97, F + 0.02, C - 0.14, -3.98, -3.90);
  addSpanBox(B.woodTrim, 5.02, 7.92, F + 0.02, F + 0.56, -3.88, -3.32);
  addSpanBox(B.metalDark, 5.52, 7.42, F + 0.72, F + 1.80, -3.88, -3.80);
  addAtlasPlane(B.signs, 6.47, F + 1.26, -3.78, 1.80, 0.98, 0, 0, 0);
  addSpanBox(B.collSolid, 4.97, 7.97, F, F + 0.66, -3.92, -3.28);

  addSpanBox(B.furnitureMain, 4.72, 8.22, F + 0.016, F + 0.032, -2.75, 0.55);
  addSpanBox(B.furnitureMain, 5.12, 8.02, F + 0.10, F + 0.44, -0.55, 0.45);
  addSpanBox(B.furnitureMain, 5.12, 8.02, F + 0.44, F + 0.86, 0.20, 0.45);
  addSpanBox(B.furnitureMain, 5.12, 6.02, F + 0.10, F + 0.44, -1.75, -0.55);
  addSpanBox(B.wallAccent, 5.42, 5.89, F + 0.44, F + 0.64, -0.02, 0.25);
  addSpanBox(B.furnitureAccent, 7.22, 7.69, F + 0.44, F + 0.64, -0.02, 0.25);
  addSpanBox(B.collSolid, 5.07, 8.07, F, F + 0.90, -1.80, 0.50);

  addSpanBox(B.marbleWhite, 6.32, 7.62, F + 0.34, F + 0.40, -1.95, -1.15);
  addSpanBox(B.brass, 6.39, 7.55, F + 0.03, F + 0.34, -1.88, -1.22);
  addSpanBox(B.collSolid, 6.27, 7.67, F, F + 0.45, -2.00, -1.10);

  addSpanBox(B.metalDark, 4.03, 4.55, F + 0.02, F + 2.16, -3.30, -0.80);
  for (let sy = 0.55; sy <= 1.75; sy += 0.40) {
    addSpanBox(B.woodTrim, 4.07, 4.53, F + sy - 0.04, F + sy, -3.26, -0.84);
    addSpanBox(B.wallAccent, 4.15, 4.51, F + sy, F + sy + 0.24, -3.00, -2.25);
    addSpanBox(B.furnitureAccent, 4.15, 4.51, F + sy, F + sy + 0.22, -1.85, -1.10);
  }
  addSpanBox(B.collSolid, 4.01, 4.59, F, F + 2.18, -3.35, -0.75);
  addBox(B.metalDark, 8.45, F + 0.90, 3.48, 0.14, 1.76, 0.14);
  addBox(B.glowWarm, 8.45, F + 1.78, 3.48, 0.38, 0.32, 0.38);
  addPlant(8.42, F, -3.50, 0.46, 0.48, 0.62, 0.78, true);

  // Central Foyer & Dining Gallery
  addSpanBox(B.woodTrim, 0.32, 2.22, F + 0.72, F + 0.78, -2.85, -1.15);
  for (const [lx, lz] of [[0.42, -2.75], [2.12, -2.75], [0.42, -1.25], [2.12, -1.25]]) {
    addBox(B.metalDark, lx, F + 0.36, lz, 0.08, 0.72, 0.08);
  }
  for (const cz of [-2.40, -1.60]) {
    addBox(B.furnitureMain, -0.08, F + 0.46, cz, 0.46, 0.08, 0.46);
    addBox(B.furnitureMain, -0.29, F + 0.72, cz, 0.08, 0.46, 0.44);
    addBox(B.furnitureMain, 2.62, F + 0.46, cz, 0.46, 0.08, 0.46);
    addBox(B.furnitureMain, 2.83, F + 0.72, cz, 0.08, 0.46, 0.44);
  }
  addSpanBox(B.collSolid, -0.35, 2.89, F, F + 0.96, -2.90, -1.10);
  addSpanBox(B.woodTrim, 3.21, 3.73, F + 0.02, F + 0.84, -2.90, -0.90);
  addAtlasPlane(B.signs, 3.70, F + 1.68, -1.90, 0.95, 0.75, -Math.PI * 0.5, 1, 0);
  addSpanBox(B.collSolid, 3.17, 3.75, F, F + 0.90, -2.95, -0.85);

  // South-Mid Bistro Kitchen
  addSpanBox(B.wallAccent, -4.73, -2.48, F + 0.02, F + 0.86, 3.28, 3.98);
  addSpanBox(B.marbleWhite, -4.73, -2.45, F + 0.86, F + 0.92, 3.24, 3.98);
  addSpanBox(B.metalDark, -3.55, -2.78, F + 0.88, F + 0.94, 3.46, 3.82);
  addSpanBox(B.brass, -3.21, -3.13, F + 0.92, F + 1.24, 3.82, 3.90);
  addSpanBox(B.wallAccent, -4.73, -4.01, F + 0.02, F + 0.86, 0.65, 3.28);
  addSpanBox(B.marbleWhite, -4.73, -3.97, F + 0.86, F + 0.92, 0.62, 3.28);
  addSpanBox(B.metalDark, -4.61, -4.09, F + 0.92, F + 0.95, 1.30, 2.30);
  addSpanBox(B.metalDark, -4.71, -4.05, F + 1.85, F + 2.15, 1.20, 2.40);
  addSpanBox(B.woodTrim, -4.73, -4.31, F + 1.78, F + 2.46, 2.52, 3.85);
  addSpanBox(B.metalDark, -2.38, -1.51, F + 0.02, F + 2.12, 3.12, 3.98);
  addSpanBox(B.brass, -1.97, -1.93, F + 0.14, F + 2.02, 3.09, 3.12);
  addSpanBox(B.collSolid, -4.75, -2.45, F, F + 1.00, 3.22, 4.00);
  addSpanBox(B.collSolid, -4.75, -3.95, F, F + 1.00, 0.60, 3.28);
  addSpanBox(B.collSolid, -2.41, -1.49, F, F + 2.14, 3.08, 4.00);

  // West Master Bedroom
  addSpanBox(B.wallAccent, -8.97, -5.03, F + 0.02, C - 0.14, -3.98, -3.90);
  addSpanBox(B.woodTrim, -8.13, -5.88, F + 0.04, F + 0.34, -3.86, -1.60);
  addSpanBox(B.furnitureMain, -8.28, -5.73, F + 0.34, F + 1.24, -3.92, -3.78);
  addSpanBox(B.marbleWhite, -8.05, -5.96, F + 0.34, F + 0.62, -3.76, -1.68);
  addSpanBox(B.wallAccent, -8.07, -5.94, F + 0.56, F + 0.65, -2.55, -1.66);
  addSpanBox(B.collSolid, -8.18, -5.83, F, F + 0.85, -3.92, -1.56);
  for (const nx of [-8.63, -5.41]) {
    addBox(B.woodTrim, nx, F + 0.28, -3.58, 0.52, 0.52, 0.48);
    addBox(B.brass, nx, F + 0.64, -3.58, 0.14, 0.20, 0.14);
    addBox(B.glowWarm, nx, F + 0.82, -3.58, 0.26, 0.22, 0.26);
    addSpanBox(B.collSolid, nx - 0.28, nx + 0.28, F, F + 0.90, -3.86, -3.30);
  }
  addSpanBox(B.woodTrim, -8.97, -8.25, F + 0.72, F + 0.78, -1.65, -0.30);
  addSpanBox(B.metalDark, -8.93, -8.31, F + 0.02, F + 0.72, -1.60, -1.52);
  addSpanBox(B.metalDark, -8.93, -8.31, F + 0.02, F + 0.72, -0.44, -0.36);
  addBox(B.metalDark, -8.78, F + 1.06, -0.98, 0.06, 0.46, 0.78);
  addAtlasPlane(B.signs, -8.73, F + 1.06, -0.98, 0.72, 0.40, Math.PI * 0.5, 0, 1);
  addBox(B.wallAccent, -7.87, F + 0.46, -0.98, 0.48, 0.08, 0.48);
  addBox(B.wallAccent, -7.64, F + 0.74, -0.98, 0.08, 0.50, 0.46);
  addSpanBox(B.collSolid, -8.99, -7.57, F, F + 1.15, -1.70, -0.26);

  // SW Ensuite Spa Bath
  addSpanBox(B.marbleWhite, -8.98, -7.58, F + 0.018, F + 0.08, 2.20, 3.98);
  addSpanBox(B.glass, -7.62, -7.58, F + 0.08, F + 2.20, 2.75, 3.98);
  addSpanBox(B.metalDark, -7.65, -7.55, F + 0.08, F + 2.22, 2.71, 2.77);
  addSpanBox(B.brass, -8.98, -8.51, F + 2.02, F + 2.18, 3.05, 3.15);
  addSpanBox(B.collSolid, -7.67, -7.53, F, F + 2.20, 2.70, 3.98);
  addSpanBox(B.woodTrim, -8.98, -8.29, F + 0.44, F + 0.86, 0.45, 1.95);
  addSpanBox(B.marbleWhite, -8.98, -8.25, F + 0.86, F + 0.92, 0.42, 1.98);
  addSpanBox(B.glowWarm, -8.98, -8.90, F + 1.15, F + 2.08, 0.58, 1.82);
  addSpanBox(B.glass, -8.90, -8.86, F + 1.21, F + 2.02, 0.64, 1.76);
  addSpanBox(B.collSolid, -8.99, -8.23, F, F + 1.10, 0.40, 2.00);
  addSpanBox(B.marbleWhite, -5.75, -5.05, F + 0.02, F + 0.44, 3.10, 3.80);
  addSpanBox(B.marbleWhite, -5.35, -5.02, F + 0.44, F + 0.88, 3.02, 3.88);
  addSpanBox(B.collSolid, -5.79, -5.01, F, F + 0.95, 3.00, 3.90);

  const geos = {};
  for (const [k, b] of Object.entries(B)) {
    if (k === 'collSolid') continue;
    geos[k] = finalizeBuilder(b);
  }
  const doorSpecs = [
    { id: 'front', label: 'Puerta Principal', axis: 'z', fixedPos: 4.125, s0: 1.0, s1: 3.25, isGlass: true, isDouble: true },
    { id: 'lounge', label: 'Puerta Salón', axis: 'x', fixedPos: 3.875, s0: 1.25, s1: 3.5, isGlass: true, isDouble: true },
    { id: 'kitchen', label: 'Puerta Cocina', axis: 'z', fixedPos: -0.125, s0: -4.25, s1: -2.0, isGlass: true, isDouble: true },
    { id: 'suite', label: 'Puerta Suite', axis: 'x', fixedPos: -4.875, s0: -3.0, s1: -0.75, isGlass: true, isDouble: true },
    { id: 'bath', label: 'Puerta Baño', axis: 'z', fixedPos: 0.2, s0: -6.73, s1: -5.53, isGlass: false, isDouble: false },
  ];

  return {
    geos,
    collPos: B.collSolid.pos,
    collIdx: B.collSolid.idx,
    floorTris: [B.floorMain, B.floorBath, B.terrazzo].filter((x) => x.vCount > 0),
    doorSpecs,
    plaqueLocal: [0.57, 1.56, 4.30],
    lightA: [4.27, C - 0.55, 0.0],
    lightB: [-5.73, C - 0.55, 0.0],
  };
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
  const cols = 6;
  const rows = 5;
  const col = index % cols;
  const row = Math.floor(index / cols);
  const pad = 0.008;
  const u0 = col / cols + pad;
  const u1 = (col + 1) / cols - pad;
  const v1 = 1 - row / rows - pad;
  const v0 = 1 - (row + 1) / rows + pad;
  const hw = 0.22;
  const hh = 0.22;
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

export function createBatchHousesRemodel(renderer, collider, surfaceIndex, cullableBuildings, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const rootGroup = new THREE.Group();
  rootGroup.name = 'Casas Remodeladas #07-#33';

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
  const slateTileTex = getCachedCanvasTexture('floor_slatetile', 256, maxAniso, (ctx) => {
    ctx.fillStyle = '#4a5159';
    ctx.fillRect(0, 0, 256, 256);
    const tiles = ['#525a63', '#444b53', '#5c646d', '#495058'];
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = tiles[(r * 3 + col) % tiles.length];
        ctx.fillRect(col * 64 + 2, r * 64 + 2, 60, 60);
      }
    }
  });
  const geoTileTex = getCachedCanvasTexture('floor_geotile', 256, maxAniso, (ctx) => {
    ctx.fillStyle = '#e5ded0';
    ctx.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 64;
        const y = r * 64;
        ctx.fillStyle = (r + col) % 2 === 0 ? '#3f6a73' : '#cf9658';
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f4efe5';
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c5baa7';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, 64, 64);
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
    floorBath: getSharedStandardMaterial(`batch_bath_${t.bathKey}`, { map: floorMaps[t.bathKey], roughness: 0.40, metalness: 0.04 }),
    terrazzo: sharedTerrazzo,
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

  const tplA = buildTemplateA();
  const tplB = buildTemplateB();

  // Shared unit door geometries per leaf width category
  const doorHandleGeo = new THREE.BoxGeometry(0.14, 0.04, 0.09);

  const glassMeshes = [];
  const glassDoorPanes = [];
  const dynamicPivots = [];
  const instances = [];

  for (let i = 0; i < BATCH_HOUSES.length; i++) {
    const spec = BATCH_HOUSES[i];
    const tpl = spec.tpl === 'A' ? tplA : tplB;
    const mats = themeMatSets[spec.themeIdx];

    const hGroup = new THREE.Group();
    hGroup.name = `Casa #${spec.id} (${spec.styleName})`;
    hGroup.position.set(spec.cx, spec.floorY, spec.cz);
    hGroup.rotation.y = spec.ry;

    for (const [key, geo] of Object.entries(tpl.geos)) {
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, mats[key]);
      mesh.name = `Casa${spec.id}_${key}`;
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
      hGroup.add(mesh);
    }

    // Unique numbered address plaque (#07..#33)
    const plaqueGeo = createPlaqueGeo(i);
    const plaqueMesh = new THREE.Mesh(plaqueGeo, sharedPlaqueMat);
    plaqueMesh.position.set(tpl.plaqueLocal[0], tpl.plaqueLocal[1], tpl.plaqueLocal[2]);
    hGroup.add(plaqueMesh);

    // Register exact transformed colliders & walkable floor surfaces
    if (collider) {
      registerTransformedGeometry(tpl.collPos, tpl.collIdx, spec.cx, spec.floorY, spec.cz, spec.ry, collider);
    }
    if (surfaceIndex) {
      for (const fb of tpl.floorTris) {
        registerTransformedGeometry(fb.pos, fb.idx, spec.cx, spec.floorY, spec.cz, spec.ry, surfaceIndex);
      }
    }

    // Interactive Doors
    const doors = [];
    for (let dIdx = 0; dIdx < tpl.doorSpecs.length; dIdx++) {
      const ds = tpl.doorSpecs[dIdx];
      const totalW = ds.s1 - ds.s0 - 0.14;
      const leafW = ds.isDouble ? totalW * 0.5 : totalW;
      const doorH = 2.26;
      const panes = [];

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
        hGroup.add(pivot);
        panes.push(pane);
      };

      const pivotA = new THREE.Group();
      makeLeaf(pivotA, 1);
      if (ds.axis === 'z') pivotA.position.set(ds.s0 + 0.07, F, ds.fixedPos);
      else pivotA.position.set(ds.fixedPos, F, ds.s0 + 0.07);
      dynamicPivots.push(pivotA);

      let pivotB = null;
      if (ds.isDouble) {
        pivotB = new THREE.Group();
        makeLeaf(pivotB, -1);
        if (ds.axis === 'z') pivotB.position.set(ds.s1 - 0.07, F, ds.fixedPos);
        else pivotB.position.set(ds.fixedPos, F, ds.s1 - 0.07);
        dynamicPivots.push(pivotB);
      }

      const baseRot = ds.axis === 'z' ? 0 : -Math.PI * 0.5;
      const openAngle = Math.PI * 0.45;
      pivotA.rotation.y = baseRot + openAngle;
      if (pivotB) pivotB.rotation.y = baseRot - openAngle;

      doors.push({
        id: ds.id,
        label: `${ds.label} (Casa #${spec.id})`,
        axis: ds.axis,
        fixedPos: ds.fixedPos,
        s0: ds.s0 + 0.07,
        s1: ds.s1 - 0.07,
        midX: ds.axis === 'z' ? (ds.s0 + ds.s1) * 0.5 : ds.fixedPos,
        midZ: ds.axis === 'z' ? ds.fixedPos : (ds.s0 + ds.s1) * 0.5,
        baseRot,
        openAngle,
        angle: openAngle,
        isOpen: true,
        pivotA,
        pivotB,
        inst: null,
      });
    }

    rootGroup.add(hGroup);
    if (cullableBuildings) {
      cullableBuildings.push({ mesh: hGroup, cx: spec.cx, cz: spec.cz, radius: 22 });
    }

    const inst = {
      spec,
      tpl,
      group: hGroup,
      cos: Math.cos(spec.ry),
      sin: Math.sin(spec.ry),
      doors,
      hasClosedDoor: false,
    };
    for (let dIdx = 0; dIdx < doors.length; dIdx++) {
      doors[dIdx].inst = inst;
    }
    instances.push(inst);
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
    let bestD2 = 2.6 * 2.6;
    let closestInst = null;
    let closestDistSq = 28 * 28;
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

      if (canCheckPrompt && distSq <= 18 * 18 && Math.abs(footY - sp.floorY) < 1.8) {
        const lx = dxW * inst.cos - dzW * inst.sin;
        const lz = dxW * inst.sin + dzW * inst.cos;
        for (let i = 0; i < inst.doors.length; i++) {
          const d = inst.doors[i];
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
    const fade = THREE.MathUtils.clamp(1 - (dist - 16) / 12, 0, 1);
    const boost = THREE.MathUtils.lerp(1.25, 2.35, nightFactor);
    const sp = closestInst.spec;
    const [ax, ay, az] = closestInst.tpl.lightA;
    const [bx, by, bz] = closestInst.tpl.lightB;
    interiorLightRig.submit(closestDistSq, {
      ax: sp.cx + ax * closestInst.cos + az * closestInst.sin,
      ay: sp.floorY + ay,
      az: sp.cz - ax * closestInst.sin + az * closestInst.cos,
      colorA: 0xffe5b8,
      intensityA: boost * fade,
      distA: 15,
      decayA: 1.45,
      hasB: true,
      bx: sp.cx + bx * closestInst.cos + bz * closestInst.sin,
      by: sp.floorY + by,
      bz: sp.cz - bx * closestInst.sin + bz * closestInst.cos,
      colorB: 0xffe8c0,
      intensityB: boost * 0.92 * fade,
      distB: 15,
      decayB: 1.45,
    });
  }

  function resolveCollisions(pos, footY, radius) {
    if (closedDoorCount === 0) return;
    for (let h = 0; h < instances.length; h++) {
      const inst = instances[h];
      if (!inst.hasClosedDoor || !inst.group.visible) continue;
      const sp = inst.spec;
      if (footY < sp.floorY - 0.6 || footY > sp.floorY + C + 0.5) continue;
      const dxW = pos.x - sp.cx;
      const dzW = pos.z - sp.cz;
      if (dxW * dxW + dzW * dzW > 14 * 14) continue;

      let lx = dxW * inst.cos - dzW * inst.sin;
      let lz = dxW * inst.sin + dzW * inst.cos;
      let pushed = false;

      for (let i = 0; i < inst.doors.length; i++) {
        const d = inst.doors[i];
        if (d.angle > 0.65) continue;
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
