import * as THREE from 'three';
import {
  freezeStaticSubtree,
  getCachedCanvasTexture,
  getSharedGlassMaterials,
  getSharedStandardMaterial,
} from './renderOpt.js';

// Remodeled Pilot House inside House_2 (chunk [1,2]) in SW Big City:
// Interior footprint: X in [-100.90, -82.90], Z in [85.80, 93.80], Floor Y = 4.52, Ceiling Y = 7.52.
const HOUSE_FLOOR_Y = 4.52;
const HOUSE_CEIL_Y = 7.52;
const WALL_H = HOUSE_CEIL_Y - HOUSE_FLOOR_Y; // 3.00m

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
      const wx = cx + lx * cos + lz * sin;
      const wy = cy + ly;
      const wz = cz - lx * sin + lz * cos;
      b.pos.push(wx, wy, wz);
      b.nrm.push(rnx, fny, rnz);
      b.uv.push(u * uScale, v * vScale);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    b.vCount += 4;
  };

  // +Z
  pushFace([[-hw, -hh, hd, 0, 0], [hw, -hh, hd, 1, 0], [hw, hh, hd, 1, 1], [-hw, hh, hd, 0, 1]], 0, 0, 1, w, h);
  // -Z
  pushFace([[hw, -hh, -hd, 0, 0], [-hw, -hh, -hd, 1, 0], [-hw, hh, -hd, 1, 1], [hw, hh, -hd, 0, 1]], 0, 0, -1, w, h);
  // +X
  pushFace([[hw, -hh, hd, 0, 0], [hw, -hh, -hd, 1, 0], [hw, hh, -hd, 1, 1], [hw, hh, hd, 0, 1]], 1, 0, 0, d, h);
  // -X
  pushFace([[-hw, -hh, -hd, 0, 0], [-hw, -hh, hd, 1, 0], [-hw, hh, hd, 1, 1], [-hw, hh, -hd, 0, 1]], -1, 0, 0, d, h);
  // +Y
  pushFace([[-hw, hh, hd, 0, 0], [hw, hh, hd, 1, 0], [hw, hh, -hd, 1, 1], [-hw, hh, -hd, 0, 1]], 0, 1, 0, w, d);
  // -Y
  pushFace([[-hw, -hh, -hd, 0, 0], [hw, -hh, -hd, 1, 0], [hw, -hh, hd, 1, 1], [-hw, -hh, hd, 0, 1]], 0, -1, 0, w, d);
}

// Box spanning [x0..x1], [y0..y1], [z0..z1]
function addSpanBox(b, x0, x1, y0, y1, z0, z1) {
  addBox(b, (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5, x1 - x0, y1 - y0, z1 - z0);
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

function createHardwoodTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a87c52';
  ctx.fillRect(0, 0, 256, 256);

  const plankH = 32;
  const tones = ['#b5875b', '#9e7249', '#ac7e53', '#966b43'];
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const offset = (row % 2) * 64;
    for (let col = -1; col < 3; col++) {
      const x = col * 128 + offset;
      ctx.fillStyle = tones[(row * 3 + col + 4) % tones.length];
      ctx.fillRect(x, y, 128, plankH);
      // subtle wood grain lines
      ctx.fillStyle = 'rgba(58, 35, 16, 0.14)';
      for (let g = 4; g < plankH; g += 7) {
        ctx.fillRect(x + 2, y + g, 124, 1);
      }
      ctx.strokeStyle = 'rgba(42, 24, 10, 0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 128, plankH);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createTileTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d8dee4';
  ctx.fillRect(0, 0, 256, 256);

  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const shade = ((x + y) / step) % 2 === 0 ? '#dde3e9' : '#cfd6dd';
      ctx.fillStyle = shade;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }
  ctx.strokeStyle = '#9aa5b0';
  ctx.lineWidth = 3;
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

function createSignTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#182430';
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = '#e5b96f';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 132);
  ctx.fillStyle = '#f8e6c2';
  ctx.font = '800 40px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CASA PILOTO', 256, 54);
  ctx.fillStyle = '#8ad4b2';
  ctx.font = '600 24px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('REMODELADA · 5 AMBIENTES', 256, 102);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createHouseRemodel(renderer, collider, surfaceIndex, cullableBuildings, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group();
  group.name = 'Casa Piloto Remodelada';

  const woodTex = getCachedCanvasTexture('house0_hardwood', 256, maxAniso, (ctx) => {
    ctx.fillStyle = '#a87c52';
    ctx.fillRect(0, 0, 256, 256);
    const plankH = 32;
    const tones = ['#b5875b', '#9e7249', '#ac7e53', '#966b43'];
    for (let row = 0; row < 8; row++) {
      const y = row * plankH;
      const offset = (row % 2) * 64;
      for (let col = -1; col < 3; col++) {
        ctx.fillStyle = tones[(row * 3 + col + 4) % tones.length];
        ctx.fillRect(xPos(col, offset), y, 128, plankH);
        ctx.fillStyle = 'rgba(58, 35, 16, 0.14)';
        for (let g = 4; g < plankH; g += 7) ctx.fillRect(xPos(col, offset) + 2, y + g, 124, 1);
        ctx.strokeStyle = 'rgba(42, 24, 10, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(xPos(col, offset), y, 128, plankH);
      }
    }
    function xPos(col, offset) { return col * 128 + offset; }
  });
  const tileTex = getCachedCanvasTexture('house0_ceramic', 256, maxAniso, (ctx) => {
    ctx.fillStyle = '#d8dee4';
    ctx.fillRect(0, 0, 256, 256);
    const step = 64;
    for (let y = 0; y < 256; y += step) {
      for (let x = 0; x < 256; x += step) {
        ctx.fillStyle = ((x + y) / step) % 2 === 0 ? '#dde3e9' : '#cfd6dd';
        ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      }
    }
    ctx.strokeStyle = '#9aa5b0';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
  });
  const signTex = createSignTexture(maxAniso);
  const { glass: sharedGlass, ecoGlass: sharedEcoGlass } = getSharedGlassMaterials();

  const materials = {
    wall: getSharedStandardMaterial('house0_wall', { color: 0xf1ece3, roughness: 0.86, metalness: 0.02 }),
    trim: getSharedStandardMaterial('house0_trim', { color: 0x3b2a1e, roughness: 0.62, metalness: 0.06 }),
    woodFloor: getSharedStandardMaterial('house0_woodFloor', { map: woodTex, roughness: 0.58, metalness: 0.04 }),
    tileFloor: getSharedStandardMaterial('house0_tileFloor', { map: tileTex, roughness: 0.42, metalness: 0.08 }),
    furnitureWood: getSharedStandardMaterial('house0_furnWood', { color: 0x7b5233, roughness: 0.56, metalness: 0.05 }),
    fabricDark: getSharedStandardMaterial('house0_fabricDark', { color: 0x354656, roughness: 0.9, metalness: 0.02 }),
    fabricWarm: getSharedStandardMaterial('house0_fabricWarm', { color: 0xc26d4a, roughness: 0.88, metalness: 0.02 }),
    linen: getSharedStandardMaterial('house0_linen', { color: 0xf6f4ef, roughness: 0.88, metalness: 0.0 }),
    stoneWhite: getSharedStandardMaterial('house_stoneWhite_25', { color: 0xe9edf0, roughness: 0.25, metalness: 0.08 }),
    steel: getSharedStandardMaterial('house_steel_26', { color: 0xb9c4cf, roughness: 0.26, metalness: 0.84 }),
    glass: sharedGlass,
    ecoGlass: sharedEcoGlass,
    glowWarm: getSharedStandardMaterial('shared_glowWarm', {
      color: 0xfff3d8,
      emissive: 0xffcc80,
      emissiveIntensity: 1.45,
      roughness: 0.24,
    }),
    glowScreen: getSharedStandardMaterial('house0_glowScreen', {
      color: 0x162436,
      emissive: 0x4ca6e8,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    }),
    plant: getSharedStandardMaterial('house0_plant', { color: 0x3b7a48, roughness: 0.78, metalness: 0.02 }),
  };

  const B = {
    wall: createBuilder(),
    trim: createBuilder(),
    woodFloor: createBuilder(),
    tileFloor: createBuilder(),
    furnitureWood: createBuilder(),
    fabricDark: createBuilder(),
    fabricWarm: createBuilder(),
    linen: createBuilder(),
    stoneWhite: createBuilder(),
    steel: createBuilder(),
    glass: createBuilder(),
    glowWarm: createBuilder(),
    glowScreen: createBuilder(),
    plant: createBuilder(),
  };

  const F = HOUSE_FLOOR_Y;
  const C = HOUSE_CEIL_Y;

  // =========================================================================
  // 1. FLOOR FINISHES (Walkable hardwood & ceramic tile overlays at Y = 4.53)
  // =========================================================================
  // West Wing (Estudio + Recamara): X[-100.85..-95.85], Z[85.85..93.75]
  addSpanBox(B.woodFloor, -100.85, -95.85, F - 0.02, F + 0.015, 85.85, 93.75);
  // Center Hallway (Entrada): X[-95.85..-91.45], Z[85.85..89.10]
  addSpanBox(B.woodFloor, -95.85, -91.45, F - 0.02, F + 0.015, 85.85, 89.10);
  // Sala / Estar (NE): X[-91.45..-82.95], Z[85.85..89.80]
  addSpanBox(B.woodFloor, -91.45, -82.95, F - 0.02, F + 0.015, 85.85, 89.80);

  // Baño Completo (Center-South): X[-95.65..-91.65], Z[89.10..93.75]
  addSpanBox(B.tileFloor, -95.65, -91.65, F - 0.02, F + 0.018, 89.10, 93.75);
  // Cocina & Comedor (SE): X[-91.45..-82.95], Z[89.80..93.75]
  addSpanBox(B.tileFloor, -91.45, -82.95, F - 0.02, F + 0.018, 89.80, 93.75);

  // Exterior Welcome Mat at Front Door
  addSpanBox(B.fabricDark, -94.3, -93.1, F - 0.01, F + 0.025, 84.85, 85.48);

  // =========================================================================
  // 2. NEW PARTITION WALLS & DOOR FRAMES (Subdividing rooms cleanly)
  // =========================================================================
  const addPartitionSegment = (x0, x1, z0, z1, y0 = F, y1 = C) => {
    addSpanBox(B.wall, x0, x1, y0, y1, z0, z1);
    // Baseboard trim on both sides if full height
    if (y0 <= F + 0.05) {
      const pad = 0.012;
      addSpanBox(B.trim, x0 - pad, x1 + pad, F, F + 0.14, z0 - pad, z1 + pad);
    }
  };

  // A) Partition dividing East Wing into Sala (N) and Cocina/Comedor (S) at Z = 89.71..89.89
  // Archway doorway at X in [-90.30, -88.50] (1.80m wide, 2.35m tall)
  addPartitionSegment(-91.42, -90.30, 89.71, 89.89);
  addPartitionSegment(-88.50, -82.92, 89.71, 89.89);
  addPartitionSegment(-90.30, -88.50, 89.71, 89.89, F + 2.35, C);
  // Archway wood frame
  addSpanBox(B.trim, -90.34, -90.26, F, F + 2.35, 89.69, 89.91);
  addSpanBox(B.trim, -88.54, -88.46, F, F + 2.35, 89.69, 89.91);
  addSpanBox(B.trim, -90.34, -88.46, F + 2.31, F + 2.39, 89.69, 89.91);

  // B) Partition dividing West Wing into Estudio (N) and Recámara Principal (S) at Z = 89.91..90.09
  // Hinged Bedroom Door at X in [-97.60, -96.40] (1.20m wide, 2.22m tall)
  addPartitionSegment(-100.88, -97.60, 89.91, 90.09);
  addPartitionSegment(-96.40, -95.90, 89.91, 90.09);
  addPartitionSegment(-97.60, -96.40, 89.91, 90.09, F + 2.22, C);
  addSpanBox(B.trim, -97.64, -97.56, F, F + 2.22, 89.89, 90.11);
  addSpanBox(B.trim, -96.44, -96.36, F, F + 2.22, 89.89, 90.11);
  addSpanBox(B.trim, -97.64, -96.36, F + 2.18, F + 2.26, 89.89, 90.11);

  // C) Fit Bathroom Doorway (existing gap X[-94.65..-92.90], Z[89.05..89.30])
  // Fill left 0.55m with wall + leave 1.20m hinged door X[-94.10..-92.90]
  addPartitionSegment(-94.68, -94.10, 89.05, 89.30);
  addSpanBox(B.trim, -94.14, -94.06, F, F + 2.22, 89.03, 89.32);
  addSpanBox(B.trim, -92.94, -92.86, F, F + 2.22, 89.03, 89.32);
  addSpanBox(B.trim, -94.14, -92.86, F + 2.18, F + 2.26, 89.03, 89.32);

  // D) Fit Front Entrance Portal (existing gap X[-95.15..-92.90], Z[85.55..85.80])
  // Sidelight frosted window panel on left X[-95.15..-94.15], hinged Front Door X[-94.15..-92.90]
  addSpanBox(B.trim, -95.16, -95.08, F, F + 2.28, 85.53, 85.82);
  addSpanBox(B.trim, -94.19, -94.11, F, F + 2.28, 85.53, 85.82);
  addSpanBox(B.trim, -92.94, -92.86, F, F + 2.28, 85.53, 85.82);
  addSpanBox(B.trim, -95.16, -92.86, F + 2.24, F + 2.32, 85.53, 85.82);
  addSpanBox(B.wall, -95.15, -94.15, F, F + 0.72, 85.57, 85.78);
  addSpanBox(B.glass, -95.08, -94.19, F + 0.72, F + 2.24, 85.65, 85.70);

  // =========================================================================
  // 3. FURNITURE & FIXTURES BY ROOM
  // =========================================================================
  // --- SALA / ESTAR (NE: X[-91.4..-82.95], Z[85.85..89.70]) ---
  // Area rug
  addSpanBox(B.linen, -88.2, -84.2, F + 0.015, F + 0.032, 86.5, 88.9);
  // L-shaped Sofa (back along Z=88.9 & East X=-83.7)
  addSpanBox(B.fabricDark, -87.8, -83.4, F, F + 0.44, 88.25, 89.15); // main seat
  addSpanBox(B.fabricDark, -87.8, -83.4, F + 0.44, F + 0.86, 88.92, 89.18); // backrest
  addSpanBox(B.fabricDark, -84.3, -83.4, F, F + 0.44, 86.75, 88.25); // chaise wing
  addSpanBox(B.fabricDark, -83.62, -83.38, F + 0.44, F + 0.86, 86.75, 89.18); // right arm/back
  // Throw pillows
  addBox(B.fabricWarm, -87.2, F + 0.56, 88.72, 0.42, 0.34, 0.18, 0.15);
  addBox(B.fabricWarm, -84.0, F + 0.56, 88.72, 0.42, 0.34, 0.18, -0.2);
  // Coffee table (center)
  addSpanBox(B.furnitureWood, -87.0, -85.4, F + 0.38, F + 0.44, 87.0, 87.8);
  addSpanBox(B.steel, -86.92, -86.86, F, F + 0.38, 87.08, 87.14);
  addSpanBox(B.steel, -85.54, -85.48, F, F + 0.38, 87.08, 87.14);
  addSpanBox(B.steel, -86.92, -86.86, F, F + 0.38, 87.66, 87.72);
  addSpanBox(B.steel, -85.54, -85.48, F, F + 0.38, 87.66, 87.72);
  // Book & ceramic mug on coffee table
  addSpanBox(B.fabricWarm, -86.5, -86.1, F + 0.44, F + 0.48, 87.25, 87.55);
  addSpanBox(B.stoneWhite, -85.85, -85.73, F + 0.44, F + 0.55, 87.34, 87.46);
  // TV Console + Smart TV on South Partition (wait: sofa faces North/West, or let's put TV on the North wall between the windows X[-87.7..-86.4] or West partition! Actually North wall between windows is X[-87.7..-86.4], OR let's flip sofa to face South partition Z=89.6! Wait: currently sofa back is at Z=89.0 facing North toward Z=85.8; let's put TV console at Z=86.05 X[-87.7..-86.3] between the two windows, OR put TV on the solid East wall? Wait: East wall has sofa chaise. Putting TV console at North wall pier X[-87.8..-86.3], Z[85.85..86.30] fits right between the two North windows [-89.77..-87.77] and [-86.40..-84.40]!)
  addSpanBox(B.furnitureWood, -87.85, -86.25, F, F + 0.48, 85.85, 86.28);
  addSpanBox(B.trim, -87.68, -86.42, F + 0.68, F + 1.48, 85.88, 85.94);
  addSpanBox(B.glowScreen, -87.63, -86.47, F + 0.73, F + 1.43, 85.94, 85.96);
  // Floor lamp in NE corner
  addSpanBox(B.steel, -83.35, -83.15, F, F + 0.04, 86.05, 86.25);
  addSpanBox(B.steel, -83.27, -83.23, F + 0.04, F + 1.68, 86.13, 86.17);
  addSpanBox(B.glowWarm, -83.42, -83.08, F + 1.62, F + 1.92, 85.98, 86.32);
  // Potted plant near archway
  addSpanBox(B.stoneWhite, -91.15, -90.65, F, F + 0.42, 86.05, 86.55);
  addBox(B.plant, -90.9, F + 0.72, 86.3, 0.56, 0.65, 0.56, 0.4);
  addBox(B.plant, -90.9, F + 1.05, 86.3, 0.36, 0.45, 0.36, -0.3);

  // --- COCINA & COMEDOR (SE: X[-91.4..-82.95], Z[89.90..93.75]) ---
  // Kitchen counter along solid East wall (X = -83.65..-82.95, Z = 90.90..93.68)
  addSpanBox(B.furnitureWood, -83.68, -82.95, F, F + 0.88, 90.90, 93.68);
  addSpanBox(B.stoneWhite, -83.72, -82.95, F + 0.88, F + 0.94, 90.88, 93.70); // Quartz countertop
  // Stainless sink + faucet
  addSpanBox(B.steel, -83.58, -83.08, F + 0.94, F + 0.97, 92.55, 93.25);
  addSpanBox(B.steel, -83.08, -83.00, F + 0.97, F + 1.24, 92.87, 92.93);
  addSpanBox(B.steel, -83.22, -83.04, F + 1.20, F + 1.25, 92.87, 92.93);
  // Cooktop + range hood + upper cabinets
  addSpanBox(B.trim, -83.58, -83.08, F + 0.94, F + 0.97, 91.25, 92.05);
  addSpanBox(B.steel, -83.62, -82.95, F + 1.88, F + 2.04, 91.20, 92.10);
  addSpanBox(B.steel, -83.42, -83.02, F + 2.04, C, 91.50, 91.80);
  addSpanBox(B.furnitureWood, -83.42, -82.95, F + 1.85, F + 2.68, 92.25, 93.65);
  // Tall stainless fridge (X[-83.75..-82.98], Z[90.02..90.82])
  addSpanBox(B.steel, -83.75, -82.98, F, F + 2.06, 90.02, 90.82);
  addSpanBox(B.trim, -83.77, -83.75, F + 1.15, F + 1.18, 90.04, 90.80); // freezer seam
  addSpanBox(B.furnitureWood, -83.82, -83.76, F + 0.72, F + 1.10, 90.66, 90.70);
  addSpanBox(B.furnitureWood, -83.82, -83.76, F + 1.24, F + 1.72, 90.66, 90.70);

  // Dining Table + 4 Chairs (X = -87.4, Z = 92.0)
  addSpanBox(B.furnitureWood, -88.35, -86.45, F + 0.74, F + 0.80, 91.45, 92.55);
  for (const lx of [-88.25, -86.55]) {
    for (const lz of [91.55, 92.45]) {
      addBox(B.trim, lx, F + 0.37, lz, 0.08, 0.74, 0.08);
    }
  }
  const addChair = (cx, cz, faceZ) => {
    addBox(B.fabricWarm, cx, F + 0.44, cz, 0.46, 0.08, 0.46);
    addBox(B.trim, cx, F + 0.22, cz, 0.38, 0.44, 0.38);
    addBox(B.fabricWarm, cx, F + 0.70, cz + faceZ * 0.20, 0.46, 0.48, 0.07);
  };
  addChair(-87.85, 91.15, -1);
  addChair(-86.95, 91.15, -1);
  addChair(-87.85, 92.85, 1);
  addChair(-86.95, 92.85, 1);

  // --- BAÑO COMPLETO (Center-South: X[-95.65..-91.65], Z[89.30..93.75]) ---
  // Walk-in Glass Shower in SW corner (X[-95.58..-94.20], Z[92.30..93.72])
  addSpanBox(B.fabricDark, -95.60, -94.20, F, F + 0.08, 92.30, 93.75); // slate shower base
  addSpanBox(B.glass, -94.22, -94.18, F + 0.08, F + 2.15, 92.85, 93.75); // glass partition
  addSpanBox(B.steel, -95.58, -95.48, F + 1.0, F + 2.10, 93.00, 93.08); // shower riser
  addSpanBox(B.steel, -95.50, -95.22, F + 2.05, F + 2.12, 92.95, 93.13); // showerhead
  // Vanity + Sink + Lit Mirror on East wall (X[-92.28..-91.68], Z[90.25..91.75])
  addSpanBox(B.furnitureWood, -92.28, -91.68, F, F + 0.82, 90.25, 91.75);
  addSpanBox(B.stoneWhite, -92.32, -91.68, F + 0.82, F + 0.88, 90.23, 91.77);
  addSpanBox(B.steel, -91.85, -91.72, F + 0.88, F + 1.10, 90.96, 91.04); // faucet
  addSpanBox(B.glowWarm, -91.73, -91.67, F + 1.15, F + 2.05, 90.40, 91.60); // backlit mirror frame
  addSpanBox(B.glass, -91.76, -91.73, F + 1.21, F + 1.99, 90.46, 91.54);
  // Toilet (X[-92.42..-91.72], Z[92.65..93.25])
  addSpanBox(B.stoneWhite, -92.35, -91.75, F, F + 0.42, 92.75, 93.18);
  addSpanBox(B.stoneWhite, -91.95, -91.70, F + 0.42, F + 0.88, 92.72, 93.21);

  // --- ESTUDIO / HOME OFFICE (NW: X[-100.85..-95.92], Z[85.85..89.90]) ---
  // Wooden Desk against West/North-West corner (X[-100.55..-99.65], Z[86.50..88.40])
  addSpanBox(B.furnitureWood, -100.55, -99.65, F + 0.72, F + 0.78, 86.50, 88.40);
  addSpanBox(B.trim, -100.50, -99.70, F, F + 0.72, 86.55, 86.65);
  addSpanBox(B.trim, -100.50, -99.70, F, F + 0.72, 88.25, 88.35);
  // Monitor & Keyboard on desk
  addSpanBox(B.trim, -100.38, -100.30, F + 0.78, F + 1.32, 87.05, 87.85);
  addSpanBox(B.glowScreen, -100.30, -100.28, F + 0.88, F + 1.28, 87.10, 87.80);
  addSpanBox(B.trim, -100.05, -99.85, F + 0.78, F + 0.81, 87.22, 87.68);
  // Office Chair
  addSpanBox(B.fabricDark, -99.45, -98.95, F + 0.42, F + 0.50, 87.20, 87.70);
  addSpanBox(B.fabricDark, -99.02, -98.92, F + 0.50, F + 1.05, 87.22, 87.68);
  addSpanBox(B.steel, -99.24, -99.16, F, F + 0.42, 87.41, 87.49);
  // Bookshelf along North wall (X[-98.90..-97.00], Z[85.88..86.32])
  addSpanBox(B.furnitureWood, -98.90, -97.00, F, F + 2.05, 85.88, 86.32);
  addSpanBox(B.fabricWarm, -98.70, -97.85, F + 0.90, F + 1.18, 85.94, 86.24);
  addSpanBox(B.fabricDark, -97.70, -97.15, F + 1.35, F + 1.62, 85.94, 86.24);

  // --- RECÁMARA PRINCIPAL (SW: X[-100.85..-95.92], Z[90.10..93.75]) ---
  // Soft bedroom rug
  addSpanBox(B.linen, -100.3, -96.7, F + 0.015, F + 0.032, 90.85, 93.25);
  // Queen Bed against West wall (X[-100.82..-98.65], Z[91.15..92.85])
  addSpanBox(B.furnitureWood, -100.84, -100.70, F, F + 1.18, 91.10, 92.90); // headboard
  addSpanBox(B.furnitureWood, -100.70, -98.62, F, F + 0.34, 91.15, 92.85); // bed frame
  addSpanBox(B.linen, -100.66, -98.66, F + 0.34, F + 0.56, 91.20, 92.80); // mattress
  addSpanBox(B.fabricWarm, -100.05, -98.64, F + 0.36, F + 0.60, 91.18, 92.82); // duvet
  addSpanBox(B.linen, -100.62, -100.20, F + 0.56, F + 0.72, 91.32, 91.92); // pillow 1
  addSpanBox(B.linen, -100.62, -100.20, F + 0.56, F + 0.72, 92.08, 92.68); // pillow 2
  // Two Nightstands + Warm Bedside Lamps
  for (const nz of [90.52, 93.12]) {
    addSpanBox(B.furnitureWood, -100.78, -100.22, F, F + 0.54, nz, nz + 0.48);
    addSpanBox(B.steel, -100.54, -100.46, F + 0.54, F + 0.72, nz + 0.20, nz + 0.28);
    addSpanBox(B.glowWarm, -100.62, -100.38, F + 0.72, F + 0.94, nz + 0.12, nz + 0.36);
  }
  // Wardrobe Closet in SE corner of Bedroom (X[-96.75..-95.94], Z[92.00..93.70])
  addSpanBox(B.furnitureWood, -96.75, -95.94, F, F + 2.24, 92.00, 93.70);
  addSpanBox(B.steel, -96.78, -96.74, F + 0.95, F + 1.35, 92.75, 92.80);
  addSpanBox(B.steel, -96.78, -96.74, F + 0.95, F + 1.35, 92.92, 92.97);

  // =========================================================================
  // 4. CEILING LIGHT FIXTURES & EXTERIOR PORCH LANTERN + WELCOME SIGN
  // =========================================================================
  const lightNodes = [
    { x: -86.8, y: C - 0.12, z: 87.8 }, // Sala
    { x: -86.8, y: C - 0.12, z: 91.8 }, // Cocina/Comedor
    { x: -93.7, y: C - 0.12, z: 91.5 }, // Baño
    { x: -98.4, y: C - 0.12, z: 87.9 }, // Estudio
    { x: -98.4, y: C - 0.12, z: 92.0 }, // Recámara
    { x: -94.0, y: F + 2.65, z: 85.15 }, // Porche Entrada
  ];
  for (let i = 0; i < lightNodes.length; i++) {
    const ln = lightNodes[i];
    addBox(B.trim, ln.x, ln.y + 0.06, ln.z, 0.52, 0.04, 0.52);
    addBox(B.glowWarm, ln.x, ln.y + 0.02, ln.z, 0.44, 0.04, 0.44);
  }

  // Exterior Welcome Plaque above Front Door
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.48),
    new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
  );
  signMesh.position.set(-94.0, F + 2.65, 85.46);
  signMesh.rotation.y = Math.PI;
  group.add(signMesh);

  // Build static merged meshes & register collisions
  const colliderBuilders = [
    B.wall,
    B.trim,
    B.furnitureWood,
    B.fabricDark,
    B.stoneWhite,
    B.steel,
    B.glass,
  ];
  for (const b of colliderBuilders) {
    if (b.vCount > 0 && collider) {
      collider.addBatchGeometry(new Float32Array(b.pos), new Uint32Array(b.idx));
    }
  }
  // Register walkable floor overlays
  for (const fb of [B.woodFloor, B.tileFloor]) {
    if (fb.vCount > 0 && surfaceIndex) {
      surfaceIndex.addBatchGeometry(new Float32Array(fb.pos), new Uint32Array(fb.idx));
    }
  }

  let glassMesh = null;
  for (const [key, builder] of Object.entries(B)) {
    const geo = finalizeBuilder(builder);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, materials[key]);
    mesh.name = `CasaPiloto_${key}`;
    mesh.castShadow = key !== 'woodFloor' && key !== 'tileFloor' && key !== 'glass';
    mesh.receiveShadow = true;
    if (key === 'glass') {
      mesh.renderOrder = 3;
      glassMesh = mesh;
    }
    group.add(mesh);
  }
  if (cullableBuildings) {
    cullableBuildings.push({ mesh: group, cx: -91.9, cz: 89.8, radius: 15 });
  }

  // =========================================================================
  // 5. INTERACTIVE HINGED DOORS ([E] para abrir / cerrar)
  // =========================================================================
  const doorSpecs = [
    {
      id: 'front',
      label: 'Puerta Principal',
      hingeX: -94.12,
      hingeZ: 85.67,
      width: 1.18,
      height: 2.22,
      thick: 0.06,
      closedAngle: 0,
      openAngle: Math.PI * 0.46, // swings inward (+Z) toward West side
      isOpen: true, // Starts open so user can walk right in smoothly
      mat: materials.furnitureWood,
    },
    {
      id: 'bath',
      label: 'Puerta del Baño',
      hingeX: -94.06,
      hingeZ: 89.18,
      width: 1.14,
      height: 2.18,
      thick: 0.055,
      closedAngle: 0,
      openAngle: Math.PI * 0.46,
      isOpen: true,
      mat: materials.stoneWhite,
    },
    {
      id: 'bedroom',
      label: 'Puerta de Recámara',
      hingeX: -97.56,
      hingeZ: 90.00,
      width: 1.14,
      height: 2.18,
      thick: 0.055,
      closedAngle: 0,
      openAngle: Math.PI * 0.46,
      isOpen: true,
      mat: materials.furnitureWood,
    },
  ];

  const doors = doorSpecs.map((spec) => {
    const pivot = new THREE.Group();
    pivot.position.set(spec.hingeX, F, spec.hingeZ);

    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width, spec.height, spec.thick),
      spec.mat
    );
    leaf.position.set(spec.width * 0.5, spec.height * 0.5, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.04, spec.thick + 0.06),
      materials.steel
    );
    handle.position.set(spec.width - 0.14, 1.02, 0);

    pivot.add(leaf, handle);
    group.add(pivot);

    const curAngle = spec.isOpen ? spec.openAngle : spec.closedAngle;
    pivot.rotation.y = curAngle;

    return { ...spec, pivot, angle: curAngle };
  });

  freezeStaticSubtree(group, doors.map((d) => d.pivot));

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
      let stillAnimating = 0;
      for (let i = 0; i < doors.length; i++) {
        const d = doors[i];
        const target = d.isOpen ? d.openAngle : d.closedAngle;
        if (Math.abs(d.angle - target) > 0.002) {
          d.angle = THREE.MathUtils.damp(d.angle, target, 10, dt);
          d.pivot.rotation.y = d.angle;
          stillAnimating++;
        } else if (d.angle !== target) {
          d.angle = target;
          d.pivot.rotation.y = target;
        }
      }
      animatingDoors = stillAnimating;
      recountClosed();
    }

    const dxHouse = playerPos.x - -91.9;
    const dzHouse = playerPos.z - 89.8;
    const distHouseSq = dxHouse * dxHouse + dzHouse * dzHouse;

    if (!flyMode && distHouseSq <= 18 * 18 && Math.abs(footY - F) < 1.8) {
      let bestDoor = null;
      let bestD2 = 2.6 * 2.6;
      for (let i = 0; i < doors.length; i++) {
        const d = doors[i];
        const midX = d.hingeX + Math.cos(d.angle) * (d.width * 0.5);
        const midZ = d.hingeZ - Math.sin(d.angle) * (d.width * 0.5);
        const dx = playerPos.x - midX;
        const dz = playerPos.z - midZ;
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

    if (!interiorLightRig || distHouseSq > 28 * 28) return;
    const distHouse = Math.sqrt(distHouseSq);
    let idx0 = 0;
    let idx1 = 1;
    let d0 = Infinity;
    let d1 = Infinity;
    for (let i = 0; i < lightNodes.length; i++) {
      const ln = lightNodes[i];
      const dx = playerPos.x - ln.x;
      const dz = playerPos.z - ln.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < d0) {
        d1 = d0;
        idx1 = idx0;
        d0 = d2;
        idx0 = i;
      } else if (d2 < d1) {
        d1 = d2;
        idx1 = i;
      }
    }
    const baseIntensity = THREE.MathUtils.lerp(1.4, 2.35, nightFactor);
    const fade = THREE.MathUtils.clamp(1 - (distHouse - 18) / 10, 0, 1);
    interiorLightRig.submit(distHouseSq, {
      ax: lightNodes[idx0].x,
      ay: lightNodes[idx0].y - 0.25,
      az: lightNodes[idx0].z,
      colorA: 0xffe1b0,
      intensityA: baseIntensity * fade,
      distA: 12.5,
      decayA: 1.45,
      hasB: true,
      bx: lightNodes[idx1].x,
      by: lightNodes[idx1].y - 0.25,
      bz: lightNodes[idx1].z,
      colorB: 0xffe1b0,
      intensityB: baseIntensity * 0.78 * fade,
      distB: 12.5,
      decayB: 1.45,
    });
  }

  function resolveCollisions(pos, footY, radius) {
    if (closedDoorCount === 0 || !group.visible) return;
    if (footY < F - 0.8 || footY > C + 0.5) return;
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (d.angle > 0.65) continue;
      const cos = Math.cos(d.angle);
      const sin = Math.sin(d.angle);
      const ax = d.hingeX;
      const az = d.hingeZ;
      const bx = ax + cos * d.width;
      const bz = az - sin * d.width;

      const abx = bx - ax;
      const abz = bz - az;
      const abLenSq = abx * abx + abz * abz;
      if (abLenSq < 1e-6) continue;
      const t = THREE.MathUtils.clamp(((pos.x - ax) * abx + (pos.z - az) * abz) / abLenSq, 0, 1);
      const cx = ax + abx * t;
      const cz = az + abz * t;
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const minDist = radius + d.thick * 0.5;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDist * minDist && dSq > 1e-8) {
        const dist = Math.sqrt(dSq);
        const push = (minDist - dist) / dist;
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
    cx: -91.9,
    cz: 89.8,
    radius: 15,
    update,
    resolveCollisions,
    toggleNearestDoor,
    getPrompt,
    setQuality: ({ fastGlass = false, isPotato = false } = {}) => {
      const useFast = Boolean(fastGlass || isPotato);
      if (useFast !== currentFastGlass) {
        currentFastGlass = useFast;
        if (glassMesh) glassMesh.material = useFast ? sharedEcoGlass : sharedGlass;
      }
    },
    setAllowLights: () => {},
  };
}
