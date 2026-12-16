import * as THREE from 'three';
import {
  freezeStaticSubtree,
  getSharedGlassMaterials,
  getSharedStandardMaterial,
} from './renderOpt.js';

// Freddy Fazbear's Pizzeria Remodel inside Pizzeria (batch chunk [2, 1]):
// Bounds: X in [26.40, 71.16], Z in [-111.60, -77.85], Floor Y = 4.60, Ceiling Y = 8.10 (Dining = 9.60)
const PIZ_FLOOR_Y = 4.60;
const STAGE_Y = 5.14;
const COVE_STAGE_Y = 5.10;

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

function createCheckerFloorTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const sq = 64;
  for (let y = 0; y < 256; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      const dark = ((x + y) / sq) % 2 === 0;
      ctx.fillStyle = dark ? '#1a1d24' : '#dcdfe6';
      ctx.fillRect(x, y, sq, sq);
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(x + 4, y + 4, sq - 8, sq - 8);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createStageWoodTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5a3621';
  ctx.fillRect(0, 0, 256, 256);
  const plankH = 32;
  const shades = ['#633b24', '#53311d', '#6b4128', '#4d2d1a'];
  for (let r = 0; r < 8; r++) {
    const y = r * plankH;
    const off = (r % 2) * 64;
    for (let col = -1; col < 3; col++) {
      ctx.fillStyle = shades[(r + col + 4) % shades.length];
      ctx.fillRect(col * 128 + off, y, 128, plankH);
      ctx.strokeStyle = 'rgba(22, 10, 4, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(col * 128 + off, y, 128, plankH);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCurtainStarTexture(baseHex, maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  // Vertical fabric pleats
  for (let x = 0; x < 256; x += 32) {
    const g = ctx.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.34)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 32, 256);
  }
  // Golden stars
  ctx.fillStyle = '#f8d25a';
  const stars = [[42, 48], [134, 92], [212, 44], [78, 174], [186, 188], [122, 232]];
  for (const [sx, sy] of stars) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? 11 : 5;
      const px = sx + Math.cos(ang) * r;
      const py = sy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createHazardStripeTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3c444f';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#d9a426';
  ctx.fillRect(0, 204, 256, 52);
  ctx.fillStyle = '#15181d';
  for (let x = -256; x < 512; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 256);
    ctx.lineTo(x + 24, 256);
    ctx.lineTo(x + 56, 204);
    ctx.lineTo(x + 32, 204);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 68, 256, 3);
  ctx.fillRect(0, 136, 256, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createWallStripTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#991b22';
  ctx.fillRect(0, 0, 256, 12);
  ctx.fillRect(0, 52, 256, 12);
  const sq = 20;
  for (let y = 12; y < 52; y += sq) {
    for (let x = 0; x < 256; x += 32) {
      const dark = (Math.floor(x / 32) + Math.floor((y - 12) / sq)) % 2 === 0;
      ctx.fillStyle = dark ? '#11141a' : '#eceff4';
      ctx.fillRect(x, y, 32, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function paintPoster(ctx, title, subtitle, bg, accent, characterColor) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 304);

  ctx.fillStyle = characterColor;
  ctx.beginPath();
  ctx.arc(88, 126, 20, 0, Math.PI * 2);
  ctx.arc(168, 126, 20, 0, Math.PI * 2);
  ctx.arc(128, 160, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#141418';
  ctx.fillRect(102, 86, 52, 28);
  ctx.fillRect(92, 110, 72, 9);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(112, 150, 8, 0, Math.PI * 2);
  ctx.arc(144, 150, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1995ff';
  ctx.beginPath();
  ctx.arc(112, 150, 4, 0, Math.PI * 2);
  ctx.arc(144, 150, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = accent;
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 52);
  ctx.fillStyle = '#f8f2e2';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(subtitle, 128, 272);
}

function paintChildDrawing(ctx, label, colorHex) {
  ctx.fillStyle = '#f6f1e4';
  ctx.fillRect(0, 0, 192, 240);
  ctx.strokeStyle = '#c4b89d';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 184, 232);
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.arc(96, 98, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2b2b2b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(96, 128);
  ctx.lineTo(96, 178);
  ctx.moveTo(64, 146);
  ctx.lineTo(128, 146);
  ctx.moveTo(96, 178);
  ctx.lineTo(74, 206);
  ctx.moveTo(96, 178);
  ctx.lineTo(118, 206);
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 96, 36);
}

function paintMarqueeSign(ctx, line1, line2, bg, border, fg1, fg2) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 132);
  ctx.fillStyle = fg1;
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(line1, 256, 50);
  ctx.fillStyle = fg2;
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(line2, 256, 102);
}

function createColorBuilder() {
  return { pos: [], nrm: [], col: [], idx: [], vCount: 0 };
}

const _tmpMat4 = new THREE.Matrix4();
const _tmpEuler = new THREE.Euler();
const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3(1, 1, 1);
const _tmpNrmMat = new THREE.Matrix3();
const _tmpV = new THREE.Vector3();
const _tmpN = new THREE.Vector3();
const _tmpC = new THREE.Color();

function appendGeoColored(b, geo, hexCol, px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0) {
  _tmpPos.set(px, py, pz);
  _tmpEuler.set(rx, ry, rz);
  _tmpQuat.setFromEuler(_tmpEuler);
  _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
  _tmpNrmMat.getNormalMatrix(_tmpMat4);
  _tmpC.setHex(hexCol);

  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const base = b.vCount;

  for (let i = 0; i < p.count; i++) {
    _tmpV.fromBufferAttribute(p, i).applyMatrix4(_tmpMat4);
    b.pos.push(_tmpV.x, _tmpV.y, _tmpV.z);
    if (n) {
      _tmpN.fromBufferAttribute(n, i).applyMatrix3(_tmpNrmMat).normalize();
      b.nrm.push(_tmpN.x, _tmpN.y, _tmpN.z);
    } else {
      b.nrm.push(0, 1, 0);
    }
    b.col.push(_tmpC.r, _tmpC.g, _tmpC.b);
  }
  if (geo.index) {
    const ix = geo.index;
    for (let i = 0; i < ix.count; i++) {
      b.idx.push(base + ix.getX(i));
    }
  } else {
    for (let i = 0; i < p.count; i++) {
      b.idx.push(base + i);
    }
  }
  b.vCount += p.count;
  geo.dispose();
}

function finalizeColorBuilder(b) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  geo.setIndex(b.idx);
  geo.computeBoundingSphere();
  return geo;
}

function buildAnimatronicModel(spec, sharedBodyMat, sharedEyeMat) {
  const g = new THREE.Group();
  g.position.set(spec.x, spec.y, spec.z);
  g.rotation.y = spec.yaw;
  g.scale.setScalar(spec.scale ?? 1.12);

  const bodyB = createColorBuilder();
  const headB = createColorBuilder();
  const eyeB = createColorBuilder();

  const mainCol = spec.bodyColor;
  const bellyCol = spec.bellyColor;
  const darkCol = 0x1a1c22;
  const accentCol = spec.accentColor;

  for (const sx of [-0.20, 0.20]) {
    appendGeoColored(bodyB, new THREE.BoxGeometry(0.24, 0.85, 0.24), mainCol, sx, 0.45, 0);
    appendGeoColored(bodyB, new THREE.BoxGeometry(0.28, 0.14, 0.40), mainCol, sx, 0.07, 0.06);
  }
  appendGeoColored(bodyB, new THREE.BoxGeometry(0.68, 0.82, 0.40), mainCol, 0, 1.30, 0);
  appendGeoColored(bodyB, new THREE.BoxGeometry(0.48, 0.62, 0.06), bellyCol, 0, 1.28, 0.20);
  appendGeoColored(bodyB, new THREE.BoxGeometry(0.24, 0.11, 0.08), spec.kind === 'freddy' ? darkCol : accentCol, 0, 1.62, 0.22);

  appendGeoColored(bodyB, new THREE.BoxGeometry(0.20, 0.74, 0.20), mainCol, -0.48, 1.32, 0.05, -0.35, 0, 0);
  appendGeoColored(bodyB, new THREE.BoxGeometry(0.20, 0.74, 0.20), mainCol, 0.48, 1.38, 0.18, -0.95, 0, 0);

  appendGeoColored(headB, new THREE.BoxGeometry(0.50, 0.46, 0.46), mainCol, 0, 0, 0);
  appendGeoColored(headB, new THREE.BoxGeometry(0.32, 0.18, 0.16), spec.kind === 'chica' ? accentCol : bellyCol, 0, -0.07, 0.26);
  appendGeoColored(headB, new THREE.BoxGeometry(0.11, 0.07, 0.06), darkCol, 0, -0.01, 0.34);

  for (const sx of [-0.12, 0.12]) {
    appendGeoColored(eyeB, new THREE.BoxGeometry(0.09, 0.09, 0.04), spec.eyeColor, sx, 0.06, 0.23);
  }

  if (spec.kind === 'freddy') {
    for (const sx of [-0.24, 0.24]) {
      appendGeoColored(headB, new THREE.BoxGeometry(0.13, 0.13, 0.08), mainCol, sx, 0.24, 0);
    }
    appendGeoColored(headB, new THREE.BoxGeometry(0.36, 0.05, 0.36), darkCol, 0, 0.26, 0);
    appendGeoColored(headB, new THREE.BoxGeometry(0.24, 0.22, 0.24), darkCol, 0, 0.38, 0);
    appendGeoColored(bodyB, new THREE.CylinderGeometry(0.025, 0.025, 0.26, 8), darkCol, 0.48, 1.56, 0.48, 0.55, 0, 0);
    appendGeoColored(bodyB, new THREE.SphereGeometry(0.06, 8, 8), 0xb8c0cc, 0.48, 1.66, 0.54);
  } else if (spec.kind === 'bonnie') {
    for (const sx of [-0.14, 0.14]) {
      appendGeoColored(headB, new THREE.BoxGeometry(0.11, 0.28, 0.08), mainCol, sx, 0.36, 0);
      appendGeoColored(headB, new THREE.BoxGeometry(0.10, 0.20, 0.07), mainCol, sx, 0.54, 0.06, 0.32, 0, 0);
    }
    appendGeoColored(bodyB, new THREE.BoxGeometry(0.42, 0.54, 0.08), accentCol, 0.08, 1.24, 0.34, 0, 0, -0.45);
    appendGeoColored(bodyB, new THREE.BoxGeometry(0.08, 0.68, 0.05), darkCol, -0.22, 1.60, 0.34, 0, 0, -0.45);
  } else if (spec.kind === 'chica') {
    appendGeoColored(bodyB, new THREE.BoxGeometry(0.44, 0.32, 0.05), 0xffffff, 0, 1.44, 0.22);
    appendGeoColored(bodyB, new THREE.CylinderGeometry(0.09, 0.07, 0.12, 8), 0x8d5f3c, 0.48, 1.60, 0.48);
    appendGeoColored(bodyB, new THREE.SphereGeometry(0.10, 8, 8), 0xff66aa, 0.48, 1.69, 0.48);
  } else if (spec.kind === 'foxy') {
    for (const sx of [-0.18, 0.18]) {
      appendGeoColored(headB, new THREE.BoxGeometry(0.12, 0.18, 0.06), mainCol, sx, 0.27, 0);
    }
    appendGeoColored(headB, new THREE.BoxGeometry(0.13, 0.11, 0.05), darkCol, 0.12, 0.06, 0.235);
    appendGeoColored(bodyB, new THREE.TorusGeometry(0.09, 0.025, 6, 10, Math.PI * 1.4), 0xcfd6de, 0.48, 1.54, 0.50);
  }

  const bodyMesh = new THREE.Mesh(finalizeColorBuilder(bodyB), sharedBodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  g.add(bodyMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.94, 0);
  const headMesh = new THREE.Mesh(finalizeColorBuilder(headB), sharedBodyMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  const eyeMesh = new THREE.Mesh(finalizeColorBuilder(eyeB), sharedEyeMat);
  headGroup.add(headMesh, eyeMesh);
  g.add(headGroup);

  return { group: g, head: headGroup, body: g, baseY: spec.y, phase: spec.phase };
}

export function createFnafPizzeria(renderer, collider, surfaceIndex, cullableBuildings, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group();
  group.name = "Freddy Fazbear's Pizzeria";

  const checkerTex = createCheckerFloorTexture(maxAniso);
  const stageWoodTex = createStageWoodTexture(maxAniso);
  const curtainPurpleTex = createCurtainStarTexture('#551e68', maxAniso);
  const curtainRedTex = createCurtainStarTexture('#841a25', maxAniso);
  const hazardTex = createHazardStripeTexture(maxAniso);
  const stripTex = createWallStripTexture(maxAniso);

  const { glass: sharedGlass, ecoGlass: sharedEcoGlass } = getSharedGlassMaterials();

  const materials = {
    checkerFloor: getSharedStandardMaterial('fnaf_checkerFloor', { map: checkerTex, roughness: 0.48, metalness: 0.06 }),
    stageWood: getSharedStandardMaterial('fnaf_stageWood', { map: stageWoodTex, roughness: 0.62, metalness: 0.05 }),
    wallStrip: getSharedStandardMaterial('fnaf_wallStrip', { map: stripTex, roughness: 0.72, metalness: 0.05 }),
    curtainPurple: getSharedStandardMaterial('fnaf_curtainPurple', { map: curtainPurpleTex, roughness: 0.86, metalness: 0.04 }),
    curtainRed: getSharedStandardMaterial('fnaf_curtainRed', { map: curtainRedTex, roughness: 0.85, metalness: 0.04 }),
    wood: getSharedStandardMaterial('fnaf_wood', { color: 0x6b462b, roughness: 0.65, metalness: 0.05 }),
    metalDark: getSharedStandardMaterial('fnaf_metalDark', { color: 0x222730, roughness: 0.38, metalness: 0.78 }),
    steel: getSharedStandardMaterial('fnaf_steel', { color: 0xb2bdc9, roughness: 0.28, metalness: 0.85 }),
    clothWhite: getSharedStandardMaterial('fnaf_clothWhite', { color: 0xf2f0eb, roughness: 0.86, metalness: 0.0 }),
    partyRed: getSharedStandardMaterial('fnaf_partyRed', { color: 0xc92c34, roughness: 0.72, metalness: 0.05 }),
    partyBlue: getSharedStandardMaterial('fnaf_partyBlue', { color: 0x2968b8, roughness: 0.72, metalness: 0.05 }),
    partyGold: getSharedStandardMaterial('fnaf_partyGold', { color: 0xf2b938, roughness: 0.45, metalness: 0.35 }),
    pizzaBox: getSharedStandardMaterial('fnaf_pizzaBox', { color: 0xd9b382, roughness: 0.85, metalness: 0.02 }),
    glass: sharedGlass,
    ecoGlass: sharedEcoGlass,
    spotBeam: new THREE.MeshBasicMaterial({
      color: 0xffd999,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    glowWarm: getSharedStandardMaterial('shared_glowWarm', {
      color: 0xfff3d8,
      emissive: 0xffcc80,
      emissiveIntensity: 1.45,
      roughness: 0.24,
    }),
    glowNeon: getSharedStandardMaterial('fnaf_glowNeon', {
      color: 0x80d8ff,
      emissive: 0x389cff,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    }),
    glowMagenta: getSharedStandardMaterial('fnaf_glowMagenta', {
      color: 0xff8af0,
      emissive: 0xd938ff,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    }),
    glowOven: getSharedStandardMaterial('fnaf_glowOven', {
      color: 0xff9a3c,
      emissive: 0xff5a18,
      emissiveIntensity: 1.25,
      roughness: 0.4,
    }),
  };

  const B = {};
  for (const k of Object.keys(materials)) B[k] = createBuilder();

  const F = PIZ_FLOOR_Y;

  // =========================================================================
  // 1. CHECKERBOARD FLOORS (Y = 4.61) & WALL CHECKER BANDS (NO DOOR BLOCKING!)
  // =========================================================================
  addSpanBox(B.checkerFloor, 49.30, 64.70, F - 0.02, F + 0.015, -111.30, -84.20);
  addSpanBox(B.checkerFloor, 26.68, 49.30, F - 0.02, F + 0.015, -107.10, -81.90);
  addSpanBox(B.checkerFloor, 64.70, 70.85, F - 0.02, F + 0.015, -111.30, -103.10);
  addSpanBox(B.checkerFloor, 49.30, 70.85, F - 0.02, F + 0.015, -84.20, -78.15);

  // Decorative checker trim bands ONLY on solid wall segments (never across doors/windows!)
  addSpanBox(B.wallStrip, 49.42, 64.60, F + 1.15, F + 1.55, -111.33, -111.29); // North dining wall
  addSpanBox(B.wallStrip, 32.92, 35.10, F + 1.15, F + 1.55, -102.58, -102.54); // Office N left of door
  addSpanBox(B.wallStrip, 40.00, 40.88, F + 1.15, F + 1.55, -102.58, -102.54); // Office N right of window
  addSpanBox(B.wallStrip, 32.92, 35.10, F + 1.15, F + 1.55, -95.64, -95.60); // Office S left of door
  addSpanBox(B.wallStrip, 40.00, 40.88, F + 1.15, F + 1.55, -95.64, -95.60); // Office S right of window
  addSpanBox(B.wallStrip, 40.84, 40.88, F + 1.15, F + 1.55, -102.58, -95.62); // Office east wall
  addSpanBox(B.wallStrip, 49.42, 60.65, F + 1.15, F + 1.55, -87.45, -87.41); // Dining south wall (stops before doorway X=60.7..63.6)

  // =========================================================================
  // 2. GRAND EXTENDED SHOW STAGE (X[61.55..65.65], Z[-102.90..-88.35], STAGE_Y = 5.14)
  // Built forward into the high-ceiling Dining Hall so Freddy, Bonnie & Chica
  // stand proudly in full view with walkable stairs, curtains, lights, and speakers!
  // =========================================================================
  // Main raised wooden stage deck + front trim fascia (kept clear of stair mouths!)
  addSpanBox(B.stageWood, 61.55, 65.65, F, STAGE_Y, -102.90, -88.35);
  addSpanBox(B.metalDark, 61.48, 61.58, F, STAGE_Y + 0.04, -100.80, -90.40);
  addSpanBox(B.metalDark, 61.55, 65.65, F, STAGE_Y + 0.04, -102.95, -102.86);
  addSpanBox(B.metalDark, 61.55, 65.65, F, STAGE_Y + 0.04, -88.39, -88.30);

  // Two wide walkable stage staircases (North & South ends of the stage, 0.27m per step)
  addSpanBox(B.stageWood, 60.85, 61.55, F, F + 0.27, -102.75, -100.80);
  addSpanBox(B.stageWood, 60.85, 61.55, F, F + 0.27, -90.40, -88.45);

  // Glowing stage footlights along front center edge
  for (let lz = -100.3; lz <= -90.8; lz += 1.55) {
    addBox(B.glowWarm, 61.50, F + 0.42, lz, 0.10, 0.14, 0.36);
  }

  // Grand Stage Curtains (Back backdrop + Flanking wings + Top scalloped valence)
  addSpanBox(B.curtainPurple, 65.30, 65.62, STAGE_Y, F + 4.88, -102.85, -88.40);
  addSpanBox(B.curtainRed, 61.58, 62.35, STAGE_Y, F + 4.88, -102.88, -101.65);
  addSpanBox(B.curtainRed, 61.58, 62.35, STAGE_Y, F + 4.88, -89.60, -88.37);
  addSpanBox(B.curtainRed, 61.45, 61.95, F + 4.08, F + 4.88, -102.88, -88.37);
  addSpanBox(B.partyGold, 61.42, 61.96, F + 4.02, F + 4.10, -102.88, -88.37); // gold curtain trim

  // Giant Stage Speakers & Monitor Wedges
  for (const sz of [-101.9, -89.3]) {
    addSpanBox(B.metalDark, 62.0, 62.85, STAGE_Y, STAGE_Y + 1.55, sz - 0.55, sz + 0.55);
    addSpanBox(B.steel, 61.96, 62.02, STAGE_Y + 0.25, STAGE_Y + 0.72, sz - 0.35, sz + 0.35);
    addSpanBox(B.steel, 61.96, 62.02, STAGE_Y + 0.88, STAGE_Y + 1.32, sz - 0.32, sz + 0.32);
  }

  // Overhead Stage Spotlights & Translucent Light Cones
  for (const sz of [-99.0, -95.6, -92.2]) {
    addBox(B.metalDark, 61.9, F + 4.55, sz, 0.38, 0.28, 0.38);
    addBox(B.glowWarm, 62.0, F + 4.40, sz, 0.26, 0.08, 0.26);
    addBox(B.spotBeam, 62.8, STAGE_Y + 2.0, sz, 1.3, 3.8, 1.3);
  }

  // =========================================================================
  // 3. EXTENDED PIRATE COVE (X[50.80..55.40], Z[-107.20..-105.65], COVE_STAGE_Y = 5.10)
  // Positioned east of the North Hallway opening (X=49.3) so walking in is unobstructed!
  // =========================================================================
  addSpanBox(B.stageWood, 50.80, 55.40, F, COVE_STAGE_Y, -107.20, -105.65);
  addSpanBox(B.stageWood, 51.20, 55.00, F, F + 0.25, -105.65, -105.10); // step
  addSpanBox(B.curtainPurple, 50.85, 52.10, COVE_STAGE_Y, F + 3.45, -107.12, -106.82);
  addSpanBox(B.curtainPurple, 54.05, 55.35, COVE_STAGE_Y, F + 3.45, -107.12, -106.82);
  addSpanBox(B.curtainPurple, 50.85, 55.35, F + 2.85, F + 3.45, -107.12, -106.82);
  // Pirate Treasure Chest & "SORRY! OUT OF ORDER" Sign
  addSpanBox(B.wood, 54.2, 55.1, COVE_STAGE_Y, COVE_STAGE_Y + 0.56, -106.8, -106.0);
  addSpanBox(B.partyGold, 54.18, 55.12, COVE_STAGE_Y + 0.32, COVE_STAGE_Y + 0.38, -106.82, -105.98);
  addBox(B.wood, 51.35, F + 0.60, -104.65, 0.08, 1.20, 0.08);
  addBox(B.wood, 51.35, F + 1.05, -104.65, 1.25, 0.58, 0.06, 0.25);

  // =========================================================================
  // 4. DINING HALL: BANQUET TABLES, PIZZA, PARTY HATS, PRIZE CORNER & STARS
  // =========================================================================
  const tableZs = [-102.2, -97.8, -93.4, -89.2];
  for (let ti = 0; ti < tableZs.length; ti++) {
    const tz = tableZs[ti];
    const tx = 54.8; // Centered cleanly leaving 3.8m open viewing aisle in front of Show Stage!
    addSpanBox(B.clothWhite, tx - 2.9, tx + 2.9, F + 0.74, F + 0.82, tz - 0.68, tz + 0.68);
    addSpanBox(B.wallStrip, tx - 2.91, tx + 2.91, F + 0.82, F + 0.835, tz - 0.22, tz + 0.22);
    for (const lx of [tx - 2.5, tx, tx + 2.5]) {
      addBox(B.metalDark, lx, F + 0.37, tz - 0.45, 0.09, 0.74, 0.09);
      addBox(B.metalDark, lx, F + 0.37, tz + 0.45, 0.09, 0.74, 0.09);
    }
    for (let px = tx - 2.2; px <= tx + 2.2; px += 1.45) {
      addBox(B.partyRed, px, F + 0.94, tz - 0.28, 0.14, 0.24, 0.14);
      addBox(B.partyBlue, px + 0.52, F + 0.94, tz + 0.30, 0.14, 0.24, 0.14);
      addBox(B.pizzaBox, px + 0.2, F + 0.85, tz, 0.50, 0.05, 0.50, 0.12);
      // Pepperoni pizza inside open tray + white paper plates & red soda cups
      addBox(B.partyGold, px + 0.2, F + 0.885, tz, 0.38, 0.02, 0.38, 0.12);
      addBox(B.partyRed, px + 0.22, F + 0.90, tz + 0.05, 0.07, 0.01, 0.07);
      addBox(B.partyRed, px + 0.12, F + 0.90, tz - 0.06, 0.07, 0.01, 0.07);
      addBox(B.clothWhite, px - 0.25, F + 0.84, tz + 0.38, 0.24, 0.02, 0.24);
      addBox(B.partyRed, px - 0.42, F + 0.91, tz + 0.38, 0.09, 0.16, 0.09);
    }
    for (let cx = tx - 2.4; cx <= tx + 2.4; cx += 1.2) {
      for (const side of [-1, 1]) {
        const cz = tz + side * 0.95;
        addBox(B.partyRed, cx, F + 0.44, cz, 0.44, 0.07, 0.44);
        addBox(B.metalDark, cx, F + 0.22, cz, 0.36, 0.44, 0.36);
        addBox(B.partyRed, cx, F + 0.70, cz + side * 0.19, 0.44, 0.46, 0.06);
      }
    }
  }

  // Hanging Stars & Bunting from the high Dining Hall ceiling (Y = 9.5)
  for (let sx = 52; sx <= 61; sx += 3) {
    for (let sz = -104; sz <= -90; sz += 4.5) {
      addBox(B.metalDark, sx, F + 4.35, sz, 0.02, 1.1, 0.02);
      addBox(B.partyGold, sx, F + 3.78, sz, 0.32, 0.32, 0.04, (sx + sz) * 0.2);
    }
  }

  // Prize Corner Shelf along North Dining Wall (X[56.0..60.3], clear of NE doorway!)
  addSpanBox(B.wood, 56.0, 60.3, F, F + 1.05, -107.0, -106.1);
  addSpanBox(B.partyRed, 55.95, 60.35, F + 1.05, F + 1.12, -107.05, -106.05);
  // Plushie prizes lined up on Prize Counter
  const prizeMats = [B.wood, B.partyBlue, B.partyGold, B.curtainPurple];
  for (let i = 0; i < 5; i++) {
    const px = 56.55 + i * 0.80;
    const pm = prizeMats[i % prizeMats.length];
    addBox(pm, px, F + 1.28, -106.55, 0.28, 0.32, 0.24);
    addBox(pm, px, F + 1.52, -106.55, 0.22, 0.20, 0.20);
  }
  // Party Balloon Clusters around Dining Hall & Entrance
  const balloonSpecs = [
    [59.8, -103.5], [59.8, -88.5], [50.2, -91.2], [28.0, -95.2], [28.0, -102.8], [39.2, -88.2],
  ];
  const balloonMats = [B.partyRed, B.partyBlue, B.partyGold, B.curtainPurple];
  for (let bi = 0; bi < balloonSpecs.length; bi++) {
    const [bx, bz] = balloonSpecs[bi];
    addBox(B.metalDark, bx, F + 0.14, bz, 0.22, 0.28, 0.22); // balloon weight
    for (let k = 0; k < 3; k++) {
      const ox = (k - 1) * 0.20;
      const oz = ((k % 2) - 0.5) * 0.18;
      const bh = 1.65 + k * 0.22;
      addBox(B.clothWhite, bx + ox * 0.5, F + bh * 0.5, bz + oz * 0.5, 0.015, bh, 0.015);
      addBox(balloonMats[(bi + k) % balloonMats.length], bx + ox, F + bh + 0.15, bz + oz, 0.24, 0.30, 0.24);
    }
  }

  // =========================================================================
  // 5. SECURITY OFFICE (X[32.90..40.90], Z[-102.60..-95.60])
  // Fully walkable through both North (Z=-102.7) & South (Z=-95.5) doors!
  // =========================================================================
  // Security Desk against East Wall (X = 39.60..40.82, Z = -101.35..-96.85)
  addSpanBox(B.metalDark, 39.65, 40.82, F, F + 0.78, -101.30, -96.90);
  addSpanBox(B.steel, 39.60, 40.84, F + 0.78, F + 0.84, -101.35, -96.85);
  // 3 CRT Monitors + Camera Tablet + Keyboard + Desk Phone
  for (const [mz, ry] of [[-100.35, -0.35], [-99.1, 0], [-97.85, 0.35]]) {
    addBox(B.metalDark, 40.25, F + 1.08, mz, 0.38, 0.44, 0.48, ry);
    addBox(B.glowNeon, 40.04, F + 1.09, mz, 0.04, 0.32, 0.38, ry);
  }
  addBox(B.metalDark, 39.80, F + 0.86, -99.10, 0.24, 0.04, 0.42); // keyboard
  addBox(B.partyRed, 39.82, F + 0.94, -99.85, 0.11, 0.20, 0.11); // soda cup
  addBox(B.clothWhite, 39.82, F + 1.10, -99.85, 0.02, 0.14, 0.02); // straw
  // Desk Phone (Phone Guy) + Mini Freddy Plushie
  addBox(B.metalDark, 40.10, F + 0.90, -97.25, 0.20, 0.12, 0.22);
  addBox(B.wood, 39.86, F + 0.96, -100.85, 0.20, 0.24, 0.20); // Freddy plush body
  addBox(B.wood, 39.86, F + 1.14, -100.85, 0.18, 0.16, 0.18); // head
  addBox(B.metalDark, 39.86, F + 1.25, -100.85, 0.12, 0.08, 0.12); // mini top hat
  // Desk Fan housing (rotating blades added separately)
  addBox(B.metalDark, 39.88, F + 0.88, -98.45, 0.18, 0.08, 0.18);
  addBox(B.metalDark, 39.90, F + 1.02, -98.45, 0.06, 0.24, 0.06);
  // Swivel Chair
  addBox(B.metalDark, 38.70, F + 0.46, -99.10, 0.56, 0.10, 0.56);
  addBox(B.metalDark, 38.42, F + 0.82, -99.10, 0.10, 0.64, 0.54);
  addBox(B.steel, 38.70, F + 0.23, -99.10, 0.10, 0.46, 0.10);
  // Hanging ceiling wires in Office
  addBox(B.metalDark, 40.2, F + 2.8, -100.6, 0.03, 1.3, 0.03);
  addBox(B.metalDark, 40.1, F + 2.6, -97.6, 0.03, 1.7, 0.03);
  // Side cabinet & speakers behind chair
  addSpanBox(B.metalDark, 33.00, 33.75, F, F + 1.10, -100.8, -97.4);
  addSpanBox(B.steel, 33.05, 33.70, F + 1.12, F + 1.24, -100.4, -99.2); // CCTV tape deck

  // Armored glass in Office side windows (X[37.90..39.90], Z=-102.72 & Z=-95.48)
  addSpanBox(B.glass, 37.90, 39.90, F + 1.0, F + 2.50, -102.75, -102.70);
  addSpanBox(B.glass, 37.90, 39.90, F + 1.0, F + 2.50, -95.51, -95.46);

  // Dual Door/Light button housings beside North & South doors (outside doorway span!)
  addBox(B.metalDark, 37.62, F + 1.30, -102.48, 0.18, 0.44, 0.12);
  addBox(B.glowWarm, 37.62, F + 1.18, -102.41, 0.10, 0.12, 0.04); // Light button
  addBox(B.metalDark, 37.62, F + 1.30, -95.72, 0.18, 0.44, 0.12);
  addBox(B.glowWarm, 37.62, F + 1.18, -95.79, 0.10, 0.12, 0.04); // Light button

  // =========================================================================
  // 6. LOBBY / ARCADE ROOM (X[26.65..40.90], Z[-90.85..-81.85])
  // =========================================================================
  // Red Welcome Carpet inside West Double Doors (X[26.7..30.5], Z[-101.0..-97.0])
  addSpanBox(B.partyRed, 26.75, 30.80, F + 0.015, F + 0.032, -100.6, -97.4);

  // Reception / Ticket Counter
  addSpanBox(B.wood, 35.8, 39.6, F, F + 1.02, -89.8, -88.9);
  addSpanBox(B.clothWhite, 35.75, 39.65, F + 1.02, F + 1.08, -89.85, -88.85);
  addBox(B.metalDark, 38.6, F + 1.24, -89.35, 0.42, 0.32, 0.36); // Cash register
  addBox(B.pizzaBox, 37.0, F + 1.12, -89.35, 0.54, 0.08, 0.54);
  addBox(B.pizzaBox, 37.0, F + 1.20, -89.35, 0.54, 0.08, 0.54, 0.18);

  // 6 Retro Arcade Cabinets along South Wall (Z = -82.4)
  const arcColors = [B.partyRed, B.partyBlue, B.curtainPurple, B.metalDark, B.partyRed, B.partyBlue];
  const arcScreens = [B.glowNeon, B.glowMagenta, B.glowWarm, B.glowNeon, B.glowMagenta, B.glowWarm];
  for (let ai = 0; ai < 6; ai++) {
    const ax = 27.9 + ai * 1.38;
    addSpanBox(arcColors[ai], ax - 0.42, ax + 0.42, F, F + 1.90, -82.75, -82.05);
    addSpanBox(arcScreens[ai], ax - 0.34, ax + 0.34, F + 1.15, F + 1.70, -82.80, -82.75);
    addSpanBox(B.metalDark, ax - 0.42, ax + 0.42, F + 0.88, F + 1.02, -82.95, -82.70);
  }

  // Two Air Hockey / Arcade Tables in the center of the Lobby
  for (const ax of [30.2, 33.4]) {
    addSpanBox(B.metalDark, ax - 0.65, ax + 0.65, F, F + 0.82, -87.4, -85.2);
    addSpanBox(B.clothWhite, ax - 0.56, ax + 0.56, F + 0.82, F + 0.86, -87.3, -85.3);
    addSpanBox(B.partyRed, ax - 0.68, ax + 0.68, F + 0.80, F + 0.88, -87.42, -87.30);
    addSpanBox(B.partyBlue, ax - 0.68, ax + 0.68, F + 0.80, F + 0.88, -85.30, -85.18);
  }

  // Claw Machine & Gumball Dispenser in NE corner of Arcade (X=39.4..40.7, Z=-84.2..-82.3)
  addSpanBox(B.partyRed, 39.5, 40.6, F, F + 0.92, -83.8, -82.6);
  addSpanBox(B.glass, 39.52, 40.58, F + 0.92, F + 1.95, -83.78, -82.62);
  addSpanBox(B.partyRed, 39.5, 40.6, F + 1.95, F + 2.25, -83.8, -82.6);
  addBox(B.partyGold, 40.0, F + 1.15, -83.2, 0.34, 0.34, 0.34); // plush inside claw machine
  addBox(B.partyRed, 39.8, F + 0.45, -84.6, 0.42, 0.90, 0.42); // gumball pedestal
  addBox(B.glowWarm, 39.8, F + 1.05, -84.6, 0.36, 0.36, 0.36);

  // Exterior Window Glass along West Road Front (X = 26.52) & South Wall (Z = -81.72)
  addSpanBox(B.glass, 26.50, 26.55, F + 1.0, F + 3.0, -89.60, -83.10);
  addSpanBox(B.glass, 26.50, 26.55, F + 1.0, F + 3.0, -94.22, -92.22);
  addSpanBox(B.glass, 26.50, 26.55, F + 1.0, F + 3.0, -105.97, -103.97);
  addSpanBox(B.glass, 29.28, 31.28, F + 1.0, F + 3.0, -81.75, -81.70);
  addSpanBox(B.glass, 32.90, 34.90, F + 1.0, F + 3.0, -81.75, -81.70);
  addSpanBox(B.glass, 36.53, 38.53, F + 1.0, F + 3.0, -81.75, -81.70);

  // =========================================================================
  // 7. KITCHEN, RESTROOMS, PARTS & SERVICE, SUPPLY CLOSET & BACKROOMS
  // =========================================================================
  // Kitchen (X[49.40..57.53], Z[-83.85..-78.10])
  addSpanBox(B.steel, 51.2, 55.2, F, F + 0.90, -81.6, -80.4);
  addSpanBox(B.pizzaBox, 52.0, 52.6, F + 0.90, F + 1.25, -81.3, -80.7); // Stack of pizza boxes
  addSpanBox(B.metalDark, 55.8, 57.3, F, F + 1.90, -80.2, -78.3);
  addSpanBox(B.glowOven, 55.75, 55.82, F + 0.95, F + 1.40, -79.7, -78.8);
  addSpanBox(B.steel, 49.6, 50.4, F, F + 2.15, -82.5, -78.4); // Storage shelves

  // Restrooms (X[57.78..65.65], Z[-83.85..-78.10])
  addSpanBox(B.clothWhite, 58.1, 58.65, F + 0.80, F + 0.90, -82.2, -79.2); // sinks
  addSpanBox(B.glass, 57.95, 58.02, F + 1.15, F + 2.05, -82.1, -79.3); // mirror
  addSpanBox(B.metalDark, 63.4, 65.5, F + 0.15, F + 2.15, -81.2, -81.1); // stall divider
  addSpanBox(B.clothWhite, 64.5, 65.2, F, F + 0.45, -80.2, -79.6); // toilet

  // Parts & Service (X[41.15..49.15], Z[-102.60..-95.60])
  addSpanBox(B.steel, 42.2, 46.2, F, F + 0.88, -101.8, -100.4);
  // Spare Endoskeleton resting on Parts & Service table!
  addBox(B.steel, 44.2, F + 1.18, -101.1, 0.58, 0.56, 0.30); // endo torso
  addBox(B.steel, 44.2, F + 1.66, -101.1, 0.36, 0.36, 0.34); // endo head
  addBox(B.glowNeon, 44.10, F + 1.68, -100.92, 0.08, 0.08, 0.04); // endo eye L
  addBox(B.glowNeon, 44.30, F + 1.68, -100.92, 0.08, 0.08, 0.04); // endo eye R
  addBox(B.wood, 42.8, F + 1.08, -101.1, 0.42, 0.38, 0.42); // Spare Freddy head
  addSpanBox(B.metalDark, 41.35, 42.10, F, F + 2.20, -97.6, -95.8); // Parts rack

  // Supply Closet / Cam 3 (X[41.15..49.15], Z[-90.80..-88.00]) — Door at X=49.3, Z=-90..-89
  addSpanBox(B.steel, 41.4, 43.8, F, F + 2.0, -90.6, -89.8); // Shelving unit
  addBox(B.partyGold, 42.4, F + 0.24, -88.6, 0.42, 0.48, 0.42); // Mop bucket
  addBox(B.wood, 42.4, F + 0.85, -88.6, 0.05, 1.35, 0.05, 0.15); // Mop handle
  addBox(B.pizzaBox, 41.9, F + 1.15, -90.2, 0.52, 0.24, 0.52); // Stacked supply cartons

  // North Backrooms (Z[-111.30..-107.60])
  addSpanBox(B.steel, 41.4, 43.6, F, F + 2.0, -110.9, -108.4); // NW Backroom rack
  addSpanBox(B.wood, 51.0, 56.5, F, F + 0.82, -110.5, -109.1); // VIP / Backroom prep table
  addSpanBox(B.pizzaBox, 52.0, 53.2, F + 0.82, F + 1.35, -110.2, -109.4); // Pizza box stack

  // =========================================================================
  // 8. CCTV SECURITY CAMERAS IN HALLWAYS & DINING AREA
  // =========================================================================
  const cctvSpots = [
    { x: 33.1, y: F + 2.95, z: -106.8, ry: 0.7 },
    { x: 33.1, y: F + 2.95, z: -91.4, ry: 2.4 },
    { x: 50.0, y: F + 4.10, z: -102.6, ry: -0.7 },
    { x: 64.2, y: F + 4.10, z: -88.2, ry: -2.4 },
  ];
  for (const cam of cctvSpots) {
    addBox(B.metalDark, cam.x, cam.y, cam.z, 0.24, 0.18, 0.38, cam.ry);
    addBox(B.partyRed, cam.x, cam.y + 0.04, cam.z, 0.08, 0.08, 0.40, cam.ry);
  }

  // =========================================================================
  // 9. MERGED SIGNS, POSTERS & DRAWINGS ATLAS (15 signs -> 1 texture + 1 mesh!)
  // =========================================================================
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = 1024;
  atlasCanvas.height = 1024;
  const atlasCtx = atlasCanvas.getContext('2d');
  const signBuilder = createBuilder();
  let signSlot = 0;

  const addAtlasSign = (srcW, srcH, paintFn, x, y, z, w, h, ry) => {
    const col = signSlot % 4;
    const row = Math.floor(signSlot / 4);
    signSlot++;
    const cellX = col * 256;
    const cellY = row * 256;

    atlasCtx.save();
    atlasCtx.beginPath();
    atlasCtx.rect(cellX, cellY, 256, 256);
    atlasCtx.clip();
    atlasCtx.translate(cellX, cellY);
    atlasCtx.scale(256 / srcW, 256 / srcH);
    paintFn(atlasCtx);
    atlasCtx.restore();

    const u0 = (cellX + 2) / 1024;
    const u1 = (cellX + 254) / 1024;
    // Flip V correctly for canvas top-down coordinates in Three.js flipY=true CanvasTexture
    const vTop = 1 - (cellY + 2) / 1024;
    const vBot = 1 - (cellY + 254) / 1024;

    const hw = w * 0.5;
    const hh = h * 0.5;
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    const base = signBuilder.vCount;
    const pts = [
      [-hw, -hh, u0, vBot],
      [hw, -hh, u1, vBot],
      [hw, hh, u1, vTop],
      [-hw, hh, u0, vTop],
    ];
    for (let i = 0; i < 4; i++) {
      const [lx, ly, u, v] = pts[i];
      signBuilder.pos.push(x + lx * cos, y + ly, z - lx * sin);
      signBuilder.nrm.push(sin, 0, cos);
      signBuilder.uv.push(u, v);
    }
    signBuilder.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    signBuilder.vCount += 4;
  };

  addAtlasSign(512, 144, (c) => paintMarqueeSign(c, "FREDDY FAZBEAR'S", 'PIZZERIA · SHOW & ARCADE', '#140c1c', '#f5b942', '#ffd56b', '#ff6b6b'), 26.32, F + 3.35, -99.0, 4.6, 1.2, -Math.PI * 0.5);
  addAtlasSign(512, 144, (c) => paintMarqueeSign(c, 'SHOW STAGE', 'CELEBRATE WITH FREDDY & FRIENDS!', '#1b1026', '#d948ef', '#ffe066', '#98e2ff'), 61.42, F + 4.50, -95.6, 6.4, 1.35, -Math.PI * 0.5);
  addAtlasSign(512, 144, (c) => paintMarqueeSign(c, 'PRIZE CORNER', 'TICKETS & PLUSHIES', '#16243a', '#48d0ff', '#ffe066', '#ffffff'), 58.15, F + 2.8, -107.02, 3.6, 0.9, 0);
  addAtlasSign(512, 144, (c) => paintMarqueeSign(c, 'SORRY!', 'OUT OF ORDER', '#3b2414', '#e5b96f', '#ff6b6b', '#f8e6c2'), 51.35, F + 1.05, -104.61, 1.18, 0.54, 0.25);
  addAtlasSign(512, 144, (c) => paintMarqueeSign(c, 'RULES FOR SAFETY', 'DONT RUN · DONT TOUCH FREDDY · LEAVE BEFORE DARK', '#f4ecd6', '#8d2b2b', '#1b1d24', '#6d1f1f'), 49.42, F + 2.35, -96.0, 2.2, 0.95, Math.PI * 0.5);
  addAtlasSign(512, 144, (c) => paintMarqueeSign(c, "CHICA'S KITCHEN", 'AUTHORIZED STAFF ONLY', '#261c12', '#f2b938', '#ffe066', '#ff8c42'), 53.45, F + 2.75, -84.22, 2.1, 0.65, Math.PI);
  addAtlasSign(512, 144, (c) => paintMarqueeSign(c, 'RESTROOMS', 'BOYS & GIRLS', '#16243a', '#80d8ff', '#ffffff', '#ffe066'), 61.7, F + 2.75, -84.22, 2.0, 0.65, Math.PI);
  addAtlasSign(512, 144, (c) => paintMarqueeSign(c, "WELCOME TO FREDDY'S!", 'PIZZA · GAMES · LIVE ANIMATRONIC SHOW', '#1e0e28', '#ffd56b', '#ffe066', '#80d8ff'), 32.68, F + 2.65, -99.0, 3.8, 0.95, -Math.PI * 0.5);
  addAtlasSign(256, 320, (c) => paintPoster(c, 'CELEBRATE!', 'FREDDY FAZBEAR', '#182438', '#f5c249', '#6f4528'), 40.82, F + 1.98, -99.1, 1.30, 1.60, -Math.PI * 0.5);
  addAtlasSign(256, 320, (c) => paintPoster(c, 'ROCK ON!', 'BONNIE THE BUNNY', '#1e1638', '#9c6bff', '#5c50a8'), 40.82, F + 1.98, -101.2, 0.95, 1.20, -Math.PI * 0.5);
  addAtlasSign(256, 320, (c) => paintPoster(c, "LET'S EAT!", 'CHICA & CUPCAKE', '#2e2412', '#ffd24a', '#e6b82e'), 40.82, F + 1.98, -97.0, 0.95, 1.20, -Math.PI * 0.5);
  addAtlasSign(192, 240, (c) => paintChildDrawing(c, 'MY DAY!', '#734525'), 33.0, F + 2.0, -104.6, 0.65, 0.82, Math.PI * 0.5);
  addAtlasSign(192, 240, (c) => paintChildDrawing(c, 'FREDDY!', '#5c50a8'), 33.0, F + 2.0, -105.6, 0.65, 0.82, Math.PI * 0.5);
  addAtlasSign(192, 240, (c) => paintChildDrawing(c, 'PIZZA!!', '#e6b82e'), 33.0, F + 2.0, -93.6, 0.65, 0.82, Math.PI * 0.5);
  addAtlasSign(192, 240, (c) => paintChildDrawing(c, "IT'S ME", '#f5c249'), 33.0, F + 1.95, -96.5, 0.58, 0.74, Math.PI * 0.5);

  const atlasTex = new THREE.CanvasTexture(atlasCanvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = maxAniso;
  const signsGeo = finalizeBuilder(signBuilder);
  if (signsGeo) {
    const signsMesh = new THREE.Mesh(signsGeo, new THREE.MeshBasicMaterial({ map: atlasTex, side: THREE.DoubleSide }));
    signsMesh.name = 'FnafPizzeria_SignsAtlas';
    group.add(signsMesh);
  }

  // =========================================================================
  // 10. CEILING LIGHTS, ANIMATRONICS, DESK FAN & ARMORED SECURITY DOORS
  // =========================================================================
  const lightNodes = [
    { x: 36.8, y: F + 3.35, z: -99.1 },
    { x: 55.2, y: F + 4.65, z: -96.5 },
    { x: 63.4, y: F + 4.65, z: -95.3 },
    { x: 51.4, y: F + 3.35, z: -106.5 },
    { x: 33.5, y: F + 3.35, z: -86.3 },
    { x: 53.5, y: F + 3.35, z: -81.0 },
    { x: 45.2, y: F + 3.35, z: -99.1 },
  ];
  for (const ln of lightNodes) {
    addBox(B.metalDark, ln.x, ln.y + 0.06, ln.z, 0.72, 0.05, 0.72);
    addBox(B.glowWarm, ln.x, ln.y + 0.02, ln.z, 0.62, 0.04, 0.62);
  }

  // IMPORTANT: wallStrip & spotBeam are decorative — NOT in colliderKeys so doorways stay 100% open!
  const colliderKeys = ['stageWood', 'curtainPurple', 'curtainRed', 'wood', 'metalDark', 'steel', 'clothWhite', 'glass'];
  for (const k of colliderKeys) {
    if (B[k].vCount > 0 && collider) {
      collider.addBatchGeometry(new Float32Array(B[k].pos), new Uint32Array(B[k].idx));
    }
  }
  if (B.checkerFloor.vCount > 0 && surfaceIndex) {
    surfaceIndex.addBatchGeometry(new Float32Array(B.checkerFloor.pos), new Uint32Array(B.checkerFloor.idx));
  }
  if (B.stageWood.vCount > 0 && surfaceIndex) {
    surfaceIndex.addBatchGeometry(new Float32Array(B.stageWood.pos), new Uint32Array(B.stageWood.idx));
  }

  let glassMesh = null;
  for (const [key, builder] of Object.entries(B)) {
    const geo = finalizeBuilder(builder);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, materials[key]);
    mesh.name = `FnafPizzeria_${key}`;
    mesh.castShadow = key !== 'checkerFloor' && key !== 'glass' && key !== 'wallStrip' && key !== 'spotBeam';
    mesh.receiveShadow = true;
    if (key === 'glass' || key === 'spotBeam') mesh.renderOrder = 3;
    if (key === 'glass') glassMesh = mesh;
    group.add(mesh);
  }

  // Register entire Pizzeria group once so signs, animatronics, fan & doors all cull together
  if (cullableBuildings) {
    cullableBuildings.push({ mesh: group, cx: 48.8, cz: -94.7, radius: 34 });
  }

  // Shared materials across all 4 animatronics
  const animBodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.12 });
  const animEyeMat = new THREE.MeshBasicMaterial({ vertexColors: true });

  const animatronics = [
    buildAnimatronicModel({ kind: 'bonnie', x: 63.4, y: STAGE_Y, z: -92.2, yaw: -Math.PI * 0.5, bodyColor: 0x5c50a8, bellyColor: 0x9b92d6, accentColor: 0xd92638, eyeColor: 0xff5268, phase: 0.0, scale: 1.15 }, animBodyMat, animEyeMat),
    buildAnimatronicModel({ kind: 'freddy', x: 63.4, y: STAGE_Y, z: -95.6, yaw: -Math.PI * 0.5, bodyColor: 0x734525, bellyColor: 0xb8895c, accentColor: 0x1a1c22, eyeColor: 0x62d4ff, phase: 1.4, scale: 1.20 }, animBodyMat, animEyeMat),
    buildAnimatronicModel({ kind: 'chica', x: 63.4, y: STAGE_Y, z: -99.0, yaw: -Math.PI * 0.5, bodyColor: 0xe6b82e, bellyColor: 0xf7dc6f, accentColor: 0xf07124, eyeColor: 0xff70d9, phase: 2.8, scale: 1.15 }, animBodyMat, animEyeMat),
    buildAnimatronicModel({ kind: 'foxy', x: 53.05, y: COVE_STAGE_Y, z: -106.55, yaw: 0, bodyColor: 0xa62c2b, bellyColor: 0xd9806c, accentColor: 0x3b2a22, eyeColor: 0xffd04d, phase: 4.1, scale: 1.12 }, animBodyMat, animEyeMat),
  ];
  for (const a of animatronics) group.add(a.group);

  // Rotating Security Desk Fan Blades (merged into 1 mesh)
  const fanB = createBuilder();
  addBox(fanB, 0, 0, 0, 0.02, 0.20, 0.06);
  addBox(fanB, 0, 0, 0, 0.02, 0.06, 0.20);
  const fanRotor = new THREE.Mesh(
    finalizeBuilder(fanB),
    new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.35, metalness: 0.7 })
  );
  fanRotor.position.set(39.84, F + 1.12, -98.45);
  group.add(fanRotor);

  // =========================================================================
  // 11. ANIMATED ARMORED SECURITY DOORS (Retract cleanly into top lintel y=7.10!)
  // =========================================================================
  const doorTexMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.42, metalness: 0.65 });
  const btnRedMat = new THREE.MeshStandardMaterial({ color: 0xff3b4e, emissive: 0xff2238, emissiveIntensity: 1.4 });
  const btnGreenMat = new THREE.MeshStandardMaterial({ color: 0x38e882, emissive: 0x22cc68, emissiveIntensity: 1.4 });

  const FULL_DOOR_H = 2.48;
  const LINTEL_Y = F + FULL_DOOR_H;

  const secDoorSpecs = [
    { id: 'sec-north', label: 'Puerta Norte (Seguridad)', x: 36.27, z: -102.72, w: 2.24, thick: 0.14, closed: false },
    { id: 'sec-south', label: 'Puerta Sur (Seguridad)', x: 36.27, z: -95.48, w: 2.24, thick: 0.14, closed: false },
  ];

  const doorBoxGeo = new THREE.BoxGeometry(2.24, FULL_DOOR_H, 0.14);
  const btnBoxGeo = new THREE.BoxGeometry(0.12, 0.15, 0.16);
  const secDoors = secDoorSpecs.map((spec) => {
    const mesh = new THREE.Mesh(doorBoxGeo, doorTexMat);
    mesh.position.set(spec.x, LINTEL_Y - 0.12, spec.z);
    mesh.scale.y = 0.10;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const btnMesh = new THREE.Mesh(btnBoxGeo, btnGreenMat);
    const btnZ = spec.z < -99 ? -102.42 : -95.78;
    btnMesh.position.set(37.62, F + 1.40, btnZ);
    group.add(btnMesh);

    return { ...spec, mesh, btnMesh, curScale: 0.10 };
  });

  const dynamicNodes = [
    fanRotor,
    ...animatronics.map((a) => a.head),
    ...secDoors.map((d) => d.mesh),
    ...secDoors.map((d) => d.btnMesh),
  ];
  freezeStaticSubtree(group, dynamicNodes);

  let nearestDoor = null;
  let elapsedLocal = 0;
  let animatingDoors = 0;
  let activeDoorCount = 0;
  let currentFastGlass = false;

  const recountActiveDoors = () => {
    let c = 0;
    for (let i = 0; i < secDoors.length; i++) {
      if (secDoors[i].closed || secDoors[i].curScale > 0.15) c++;
    }
    activeDoorCount = c;
  };

  function update(dt, playerPos, footY, flyMode, nightFactor = 0) {
    if (!group.visible) {
      nearestDoor = null;
      return;
    }

    const dxPiz = playerPos.x - 48.8;
    const dzPiz = playerPos.z - -94.7;
    const distPizSq = dxPiz * dxPiz + dzPiz * dzPiz;

    if (distPizSq <= 45 * 45) {
      elapsedLocal += dt;
      fanRotor.rotation.x += dt * 18;
      for (let i = 0; i < animatronics.length; i++) {
        const a = animatronics[i];
        a.head.rotation.y = Math.sin(elapsedLocal * 1.45 + a.phase) * 0.26;
        a.head.rotation.z = Math.sin(elapsedLocal * 0.95 + a.phase) * 0.07;
      }
    }

    if (animatingDoors > 0) {
      let still = 0;
      for (let i = 0; i < secDoors.length; i++) {
        const d = secDoors[i];
        const targetScale = d.closed ? 1.0 : 0.10;
        if (Math.abs(d.curScale - targetScale) > 0.002) {
          d.curScale = THREE.MathUtils.damp(d.curScale, targetScale, 14, dt);
          const curH = FULL_DOOR_H * d.curScale;
          d.mesh.scale.y = d.curScale;
          d.mesh.position.y = LINTEL_Y - curH * 0.5;
          still++;
        } else if (d.curScale !== targetScale) {
          d.curScale = targetScale;
          const curH = FULL_DOOR_H * targetScale;
          d.mesh.scale.y = targetScale;
          d.mesh.position.y = LINTEL_Y - curH * 0.5;
        }
        d.btnMesh.material = d.closed ? btnRedMat : btnGreenMat;
      }
      animatingDoors = still;
      recountActiveDoors();
    }

    if (!flyMode && distPizSq <= 25 * 25 && Math.abs(footY - F) < 2.0) {
      let bestDoor = null;
      let bestD2 = 3.2 * 3.2;
      for (let i = 0; i < secDoors.length; i++) {
        const d = secDoors[i];
        const dx = playerPos.x - d.x;
        const dz = playerPos.z - d.z;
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

    if (!interiorLightRig || distPizSq > 38 * 38) return;
    const distPiz = Math.sqrt(distPizSq);
    let idx0 = 0;
    let d0 = Infinity;
    for (let i = 0; i < lightNodes.length; i++) {
      const ln = lightNodes[i];
      const dx = playerPos.x - ln.x;
      const dz = playerPos.z - ln.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < d0) {
        d0 = d2;
        idx0 = i;
      }
    }
    const fade = THREE.MathUtils.clamp(1 - (distPiz - 28) / 10, 0, 1);
    const boost = THREE.MathUtils.lerp(1.75, 2.75, nightFactor);
    interiorLightRig.submit(distPizSq, {
      ax: lightNodes[idx0].x,
      ay: lightNodes[idx0].y - 0.35,
      az: lightNodes[idx0].z,
      colorA: 0xffcf88,
      intensityA: boost * fade,
      distA: 22,
      decayA: 1.3,
      hasB: true,
      bx: playerPos.x > 48 ? 62.8 : 39.2,
      by: playerPos.x > 48 ? STAGE_Y + 2.8 : F + 2.4,
      bz: playerPos.x > 48 ? -95.3 : -99.1,
      colorB: 0x9bc4ff,
      intensityB: 1.65 * fade,
      distB: 18,
      decayB: 1.35,
    });
  }

  function resolveCollisions(pos, footY, radius) {
    if (activeDoorCount === 0 || !group.visible) return;
    if (footY < F - 0.8 || footY > F + 4.5) return;
    for (let i = 0; i < secDoors.length; i++) {
      const d = secDoors[i];
      const doorBottom = LINTEL_Y - FULL_DOOR_H * d.curScale;
      if (doorBottom > footY + 1.55) continue;

      const minX = d.x - d.w * 0.5 - radius;
      const maxX = d.x + d.w * 0.5 + radius;
      const minZ = d.z - d.thick * 0.5 - radius;
      const maxZ = d.z + d.thick * 0.5 + radius;
      if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
        const dN = pos.z - minZ;
        const dS = maxZ - pos.z;
        const dW = pos.x - minX;
        const dE = maxX - pos.x;
        const m = Math.min(dN, dS, dW, dE);
        if (m === dN) pos.z = minZ;
        else if (m === dS) pos.z = maxZ;
        else if (m === dW) pos.x = minX;
        else pos.x = maxX;
      }
    }
  }

  function toggleNearestDoor() {
    if (!nearestDoor) return false;
    nearestDoor.closed = !nearestDoor.closed;
    nearestDoor.btnMesh.material = nearestDoor.closed ? btnRedMat : btnGreenMat;
    animatingDoors = secDoors.length;
    recountActiveDoors();
    return true;
  }

  function getPrompt() {
    if (!nearestDoor) return null;
    return `${nearestDoor.label} · [E] ${nearestDoor.closed ? 'Abrir' : 'Cerrar'}`;
  }

  return {
    group,
    cx: 48.8,
    cz: -94.7,
    radius: 34,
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
