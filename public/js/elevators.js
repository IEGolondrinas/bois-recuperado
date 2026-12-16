import * as THREE from 'three';
import { freezeStaticSubtree } from './renderOpt.js';

// Architectural elevator shafts verified against Skyscraper_0 (batches 82..85) in geometry.bin.
// Every doorway opens cleanly into the skyscraper floor hallways with zero wall clipping.
const ELEVATOR_SPECS = [
  // Torre Noroeste (17 pisos · Big City NW · acceso directo a terraza y escalera de antena)
  {
    id: 'nw-1',
    building: 'Torre Noroeste',
    label: 'Ascensor A',
    x: -51.85,
    z: -51.15,
    w: 4.4,
    d: 5.3,
    doorSide: '+x',
    doorSpan: 2.5,
    floors: [4.71, 8.71, 12.71, 16.71, 20.71, 24.71, 28.71, 32.71, 36.71, 40.71, 44.71, 48.71, 52.71, 56.71, 60.71, 64.71, 68.71],
  },
  {
    id: 'nw-2',
    building: 'Torre Noroeste',
    label: 'Ascensor B',
    x: -51.85,
    z: -44.90,
    w: 4.4,
    d: 5.3,
    doorSide: '+x',
    doorSpan: 2.5,
    floors: [4.71, 8.71, 12.71, 16.71, 20.71, 24.71, 28.71, 32.71, 36.71, 40.71, 44.71, 48.71, 52.71, 56.71, 60.71, 64.71],
  },
  // Torre Suroeste (10 pisos · Big City SW)
  {
    id: 'sw-1',
    building: 'Torre Suroeste',
    label: 'Ascensor Oeste',
    x: -35.30,
    z: 37.25,
    w: 3.9,
    d: 5.7,
    doorSide: '-z',
    doorSpan: 2.4,
    floors: [4.64, 8.64, 12.64, 16.64, 20.64, 24.64, 28.64, 32.64, 36.64, 40.64],
  },
  {
    id: 'sw-2',
    building: 'Torre Suroeste',
    label: 'Ascensor Este',
    x: -29.75,
    z: 37.25,
    w: 3.9,
    d: 5.7,
    doorSide: '-z',
    doorSpan: 2.4,
    floors: [4.64, 8.64, 12.64, 16.64, 20.64, 24.64, 28.64, 32.64, 36.64, 40.64],
  },
  // Torre Noreste (12-13 pisos · Big City NE)
  {
    id: 'ne-1',
    building: 'Torre Noreste',
    label: 'Ascensor Norte',
    x: 63.68,
    z: -49.17,
    w: 5.5,
    d: 5.3,
    doorSide: '-x',
    doorSpan: 2.5,
    floors: [4.71, 8.71, 12.71, 16.71, 20.71, 24.71, 28.71, 32.71, 36.71, 40.71, 44.71, 48.71],
  },
  {
    id: 'ne-2',
    building: 'Torre Noreste',
    label: 'Ascensor Central',
    x: 65.43,
    z: -40.92,
    w: 2.6,
    d: 3.4,
    doorSide: '-x',
    doorSpan: 2.0,
    floors: [4.71, 8.71, 12.71, 16.71, 20.71, 24.71, 28.71, 32.71, 36.71, 40.71, 44.71, 48.71, 52.71],
  },
  {
    id: 'ne-3',
    building: 'Torre Noreste',
    label: 'Ascensor Sur',
    x: 63.68,
    z: -32.67,
    w: 5.5,
    d: 5.3,
    doorSide: '-x',
    doorSpan: 2.5,
    floors: [4.71, 8.71, 12.71, 16.71, 20.71, 24.71, 28.71, 32.71, 36.71, 40.71, 44.71, 48.71],
  },
  // Torre Sureste (6 pisos · Big City SE)
  {
    id: 'se-1',
    building: 'Torre Sureste',
    label: 'Ascensor Norte',
    x: 29.25,
    z: 37.65,
    w: 3.6,
    d: 4.1,
    doorSide: '+x',
    doorSpan: 2.2,
    floors: [4.73, 8.73, 12.73, 16.73, 20.73, 24.73],
  },
  {
    id: 'se-2',
    building: 'Torre Sureste',
    label: 'Ascensor Sur',
    x: 29.25,
    z: 42.78,
    w: 3.6,
    d: 4.3,
    doorSide: '+x',
    doorSpan: 2.2,
    floors: [4.73, 8.73, 12.73, 16.73, 20.73, 24.73],
  },
];

const TOWER_BOUNDS = {
  'Torre Noroeste': { cx: -51.85, cz: -48.02, radius: 28 },
  'Torre Suroeste': { cx: -32.52, cz: 37.25, radius: 24 },
  'Torre Noreste': { cx: 64.26, cz: -40.92, radius: 28 },
  'Torre Sureste': { cx: 29.25, cz: 40.22, radius: 24 },
};

export const ELEVATOR_BANKS = [
  {
    id: 'bank-nw',
    label: 'Ascensores · Torre Noroeste (17 pisos)',
    shortLabel: 'Ascensor NW',
    x: -46.8,
    z: -48.0,
    y: 4.71,
    faceYaw: Math.PI * 0.5,
  },
  {
    id: 'bank-sw',
    label: 'Ascensores · Torre Suroeste (10 pisos)',
    shortLabel: 'Ascensor SW',
    x: -32.5,
    z: 31.2,
    y: 4.64,
    faceYaw: Math.PI,
  },
  {
    id: 'bank-ne',
    label: 'Ascensores · Torre Noreste (13 pisos)',
    shortLabel: 'Ascensor NE',
    x: 58.2,
    z: -41.0,
    y: 4.71,
    faceYaw: -Math.PI * 0.5,
  },
  {
    id: 'bank-se',
    label: 'Ascensores · Torre Sureste (6 pisos)',
    shortLabel: 'Ascensor SE',
    x: 34.2,
    z: 40.2,
    y: 4.73,
    faceYaw: Math.PI * 0.5,
  },
];

function createBuilder() {
  return { pos: [], nrm: [], uv: [], idx: [], vCount: 0 };
}

function addBox(b, cx, cy, cz, w, h, d, ry = 0) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  const cos = ry === 0 ? 1 : Math.cos(ry);
  const sin = ry === 0 ? 0 : Math.sin(ry);

  const pushFace = (verts, fnx, fny, fnz) => {
    const base = b.vCount;
    const rnx = fnx * cos + fnz * sin;
    const rnz = -fnx * sin + fnz * cos;
    for (let i = 0; i < 4; i++) {
      const [lx, ly, lz, u, v] = verts[i];
      b.pos.push(cx + lx * cos + lz * sin, cy + ly, cz - lx * sin + lz * cos);
      b.nrm.push(rnx, fny, rnz);
      b.uv.push(u, v);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    b.vCount += 4;
  };

  pushFace([[-hw, -hh, hd, 0, 0], [hw, -hh, hd, 1, 0], [hw, hh, hd, 1, 1], [-hw, hh, hd, 0, 1]], 0, 0, 1);
  pushFace([[hw, -hh, -hd, 0, 0], [-hw, -hh, -hd, 1, 0], [-hw, hh, -hd, 1, 1], [hw, hh, -hd, 0, 1]], 0, 0, -1);
  pushFace([[hw, -hh, hd, 0, 0], [hw, -hh, -hd, 1, 0], [hw, hh, -hd, 1, 1], [hw, hh, hd, 0, 1]], 1, 0, 0);
  pushFace([[-hw, -hh, -hd, 0, 0], [-hw, -hh, hd, 1, 0], [-hw, hh, hd, 1, 1], [-hw, hh, -hd, 0, 1]], -1, 0, 0);
  pushFace([[-hw, hh, hd, 0, 0], [hw, hh, hd, 1, 0], [hw, hh, -hd, 1, 1], [-hw, hh, -hd, 0, 1]], 0, 1, 0);
  pushFace([[-hw, -hh, -hd, 0, 0], [hw, -hh, -hd, 1, 0], [hw, -hh, hd, 1, 1], [-hw, -hh, hd, 0, 1]], 0, -1, 0);
}

function addPlane(b, cx, cy, cz, w, h, ry = 0) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cos = ry === 0 ? 1 : Math.cos(ry);
  const sin = ry === 0 ? 0 : Math.sin(ry);
  const base = b.vCount;
  const corners = [
    [-hw, -hh, 0, 0],
    [hw, -hh, 1, 0],
    [hw, hh, 1, 1],
    [-hw, hh, 0, 1],
  ];
  for (let i = 0; i < 4; i++) {
    const [lx, ly, u, v] = corners[i];
    b.pos.push(cx + lx * cos, cy + ly, cz - lx * sin);
    b.nrm.push(sin, 0, cos);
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

let audioCtx = null;
function playElevatorChime(arrived = true) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;
    const freqs = arrived ? [784, 1046.5] : [659.25];
    for (let i = 0; i < freqs.length; i++) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i], now + i * 0.11);
      gain.gain.setValueAtTime(0.0001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.34);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.36);
    }
  } catch {
    // Ignore blocked audio contexts cleanly
  }
}

function createFloorTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#252b34';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    const sz = (i % 3) + 1;
    ctx.fillStyle = i % 5 === 0 ? '#5c6a7d' : i % 2 === 0 ? '#353e4a' : '#1b2028';
    ctx.fillRect(x, y, sz, sz);
  }
  ctx.strokeStyle = '#6d5e3e';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 248);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSteelWallTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#9aa5b2');
  grad.addColorStop(0.5, '#b6c1ce');
  grad.addColorStop(1, '#929da9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 240; i++) {
    const x = (i * 29) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(20,30,40,0.06)';
    ctx.fillRect(x, 0, 1, 256);
  }
  ctx.fillStyle = 'rgba(25, 32, 42, 0.45)';
  ctx.fillRect(0, 84, 256, 3);
  ctx.fillRect(0, 170, 256, 3);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createDisplayCanvasTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const draw = (text, moving = false) => {
    ctx.fillStyle = '#07111a';
    ctx.fillRect(0, 0, 256, 80);
    ctx.strokeStyle = moving ? '#54c7ff' : '#3a7da8';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 250, 74);
    ctx.fillStyle = moving ? '#7ce2ff' : '#96f2c2';
    ctx.font = '700 32px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 42);
    tex.needsUpdate = true;
  };
  draw('PB');
  return { tex, draw };
}

function createMarqueeTexture(maxAniso) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#071521';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = '#38d9a9';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 502, 102);
  ctx.fillStyle = '#6cf0c2';
  ctx.font = '800 44px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('▲ ASCENSOR ▼', 256, 58);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createElevators(renderer, cullableBuildings = null, interiorLightRig = null) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const group = new THREE.Group();
  group.name = 'Skyscraper Elevators';

  const floorTex = createFloorTexture(maxAniso);
  const steelTex = createSteelWallTexture(maxAniso);
  const marqueeTex = createMarqueeTexture(maxAniso);
  const marqueeMat = new THREE.MeshBasicMaterial({ map: marqueeTex, side: THREE.DoubleSide });

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.55,
    metalness: 0.2,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: steelTex,
    roughness: 0.24,
    metalness: 0.84,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1d2530,
    roughness: 0.65,
    metalness: 0.45,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x3b4858,
    roughness: 0.35,
    metalness: 0.85,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x89c4e8,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.36,
  });
  const ceilingLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff5dc,
    emissive: 0xffe6b0,
    emissiveIntensity: 1.25,
    roughness: 0.3,
    metalness: 0.1,
  });
  const thresholdBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x4ad09a,
    emissive: 0x249d6e,
    emissiveIntensity: 0.9,
    roughness: 0.35,
    metalness: 0.3,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x1e242c,
    roughness: 0.45,
    metalness: 0.85,
  });

  // Only allocate dedicated cab light if shared interiorLightRig is not provided
  const cabPointLight = interiorLightRig ? null : new THREE.PointLight(0xffe7bd, 0, 10.5, 1.5);
  if (cabPointLight) group.add(cabPointLight);
  const dynamicNodes = [];
  let minElevX = Infinity;
  let maxElevX = -Infinity;
  let minElevZ = Infinity;
  let maxElevZ = -Infinity;

  const wallT = 0.12;
  const cabH = 2.95;
  const doorH = 2.18;
  const doorT = 0.07;

  // Shared geometries across cabins
  const cableGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 6);
  const displayPlaneGeo = new THREE.PlaneGeometry(0.92, 0.3);

  // Per-tower Groups + merged static shaft builders (4 draw calls per tower instead of ~95)
  const towerDataMap = new Map();
  for (const [bName, tb] of Object.entries(TOWER_BOUNDS)) {
    const tGroup = new THREE.Group();
    tGroup.name = `Elevators_${bName}`;
    group.add(tGroup);
    if (cullableBuildings) {
      cullableBuildings.push({
        mesh: tGroup,
        cx: tb.cx,
        cz: tb.cz,
        radius: tb.radius,
      });
    }
    towerDataMap.set(bName, {
      group: tGroup,
      railB: createBuilder(),
      frameB: createBuilder(),
      beaconB: createBuilder(),
      marqueeB: createBuilder(),
    });
  }

  const elevators = ELEVATOR_SPECS.map((spec) => {
    const hw = spec.w * 0.5;
    const hd = spec.d * 0.5;
    const minY = spec.floors[0];
    const maxY = spec.floors[spec.floors.length - 1];
    const shaftTopY = maxY + 3.45;

    const dirX = spec.doorSide === '+x' ? 1 : spec.doorSide === '-x' ? -1 : 0;
    const dirZ = spec.doorSide === '+z' ? 1 : spec.doorSide === '-z' ? -1 : 0;
    const doorHalf = spec.doorSpan * 0.5;
    const tData = towerDataMap.get(spec.building);

    // 1. Merge static shaft rails, crown, call boxes, doorway strips, jambs, & signs into tower builders
    const railH = shaftTopY - minY;
    const railY = minY + railH * 0.5;
    const railOffsetX = dirX !== 0 ? -dirX * (hw - 0.08) : hw - 0.08;
    const railOffsetZ = dirZ !== 0 ? -dirZ * (hd - 0.08) : hd - 0.08;

    if (dirX !== 0) {
      addBox(tData.railB, spec.x, railY, spec.z - hd + 0.08, 0.11, railH, 0.11);
      addBox(tData.railB, spec.x, railY, spec.z + hd - 0.08, 0.11, railH, 0.11);
    } else {
      addBox(tData.railB, spec.x - hw + 0.08, railY, spec.z, 0.11, railH, 0.11);
      addBox(tData.railB, spec.x + hw - 0.08, railY, spec.z, 0.11, railH, 0.11);
    }

    // Crown beam at top of shaft
    addBox(
      tData.frameB,
      spec.x,
      shaftTopY,
      spec.z,
      dirX !== 0 ? 0.35 : spec.w,
      0.24,
      dirZ !== 0 ? 0.35 : spec.d
    );

    const stripW = dirX !== 0 ? 0.14 : spec.doorSpan;
    const stripD = dirZ !== 0 ? 0.14 : spec.doorSpan;
    const frontEdgeX = spec.x + dirX * (hw + 0.14);
    const frontEdgeZ = spec.z + dirZ * (hd + 0.14);
    const lastIdx = spec.floors.length - 1;

    for (let fIdx = 0; fIdx < spec.floors.length; fIdx++) {
      const fy = spec.floors[fIdx];
      addBox(tData.beaconB, frontEdgeX, fy + 0.02, frontEdgeZ, stripW, 0.04, stripD);

      if (dirX !== 0) {
        addBox(tData.frameB, frontEdgeX + dirX * 0.06, fy + 1.25, spec.z + doorHalf + 0.24, 0.14, 0.28, 0.14);
        addBox(tData.beaconB, frontEdgeX + dirX * 0.11, fy + 1.25, spec.z + doorHalf + 0.24, 0.08, 0.12, 0.08);
      } else {
        addBox(tData.frameB, spec.x + doorHalf + 0.24, fy + 1.25, frontEdgeZ + dirZ * 0.06, 0.14, 0.28, 0.14);
        addBox(tData.beaconB, spec.x + doorHalf + 0.24, fy + 1.25, frontEdgeZ + dirZ * 0.11, 0.08, 0.12, 0.08);
      }

      if (fIdx === 0 || fIdx === lastIdx) {
        if (dirX !== 0) {
          addBox(tData.beaconB, frontEdgeX + dirX * 0.04, fy + 1.11, spec.z - doorHalf - 0.06, 0.11, 2.22, 0.11);
          addBox(tData.beaconB, frontEdgeX + dirX * 0.04, fy + 1.11, spec.z + doorHalf + 0.06, 0.11, 2.22, 0.11);
          addPlane(
            tData.marqueeB,
            frontEdgeX + dirX * 0.1,
            fy + 2.34,
            spec.z,
            1.75,
            0.32,
            dirX > 0 ? Math.PI * 0.5 : -Math.PI * 0.5
          );
        } else {
          addBox(tData.beaconB, spec.x - doorHalf - 0.06, fy + 1.11, frontEdgeZ + dirZ * 0.04, 0.11, 2.22, 0.11);
          addBox(tData.beaconB, spec.x + doorHalf + 0.06, fy + 1.11, frontEdgeZ + dirZ * 0.04, 0.11, 2.22, 0.11);
          addPlane(
            tData.marqueeB,
            spec.x,
            fy + 2.34,
            frontEdgeZ + dirZ * 0.1,
            1.75,
            0.32,
            dirZ > 0 ? 0 : Math.PI
          );
        }
      }
    }

    // Dynamic hoist cable anchored at crown and stretched down to cab roof
    const cableMesh = new THREE.Mesh(cableGeo, cableMat);
    tData.group.add(cableMesh);

    // 2. Moving Cabin Group with merged static sub-meshes (cuts 15 meshes/cab down to 9)
    const cabGroup = new THREE.Group();
    cabGroup.position.set(spec.x, minY, spec.z);

    // Granite floor slab (top flush at y = 0 in local space)
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.18, spec.d), floorMat);
    floorMesh.position.y = -0.09;
    floorMesh.receiveShadow = true;
    cabGroup.add(floorMesh);

    // Ceiling light panel
    const lightPanel = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w * 0.52, 0.04, spec.d * 0.52),
      ceilingLightMat
    );
    lightPanel.position.y = cabH - 0.02;
    cabGroup.add(lightPanel);

    // Merged static steel cab walls (back + N/S or W/E sides)
    const cabWallB = createBuilder();
    addBox(
      cabWallB,
      -dirX * (hw - wallT * 0.5),
      cabH * 0.5,
      -dirZ * (hd - wallT * 0.5),
      dirX !== 0 ? wallT : spec.w,
      cabH,
      dirZ !== 0 ? wallT : spec.d
    );

    // Merged static cab frame (ceiling + front jambs + header)
    const cabFrameB = createBuilder();
    addBox(cabFrameB, 0, cabH + 0.08, 0, spec.w, 0.16, spec.d);

    const headerH = cabH - doorH;
    addBox(
      cabFrameB,
      dirX * (hw - wallT * 0.5),
      doorH + headerH * 0.5,
      dirZ * (hd - wallT * 0.5),
      dirX !== 0 ? wallT : spec.doorSpan,
      headerH,
      dirZ !== 0 ? wallT : spec.doorSpan
    );

    if (dirX !== 0) {
      addBox(cabWallB, 0, cabH * 0.5, -(hd - wallT * 0.5), spec.w, cabH, wallT);
      addBox(cabWallB, 0, cabH * 0.5, hd - wallT * 0.5, spec.w, cabH, wallT);
      const jambSpan = Math.max(0.15, (spec.d - spec.doorSpan) * 0.5);
      addBox(cabFrameB, dirX * (hw - wallT * 0.5), cabH * 0.5, -(hd - jambSpan * 0.5), wallT, cabH, jambSpan);
      addBox(cabFrameB, dirX * (hw - wallT * 0.5), cabH * 0.5, hd - jambSpan * 0.5, wallT, cabH, jambSpan);
    } else {
      addBox(cabWallB, -(hw - wallT * 0.5), cabH * 0.5, 0, wallT, cabH, spec.d);
      addBox(cabWallB, hw - wallT * 0.5, cabH * 0.5, 0, wallT, cabH, spec.d);
      const jambSpan = Math.max(0.15, (spec.w - spec.doorSpan) * 0.5);
      addBox(cabFrameB, -(hw - jambSpan * 0.5), cabH * 0.5, dirZ * (hd - wallT * 0.5), jambSpan, cabH, wallT);
      addBox(cabFrameB, hw - jambSpan * 0.5, cabH * 0.5, dirZ * (hd - wallT * 0.5), jambSpan, cabH, wallT);
    }

    const cabWallGeo = finalizeBuilder(cabWallB);
    if (cabWallGeo) cabGroup.add(new THREE.Mesh(cabWallGeo, wallMat));
    const cabFrameGeo = finalizeBuilder(cabFrameB);
    if (cabFrameGeo) cabGroup.add(new THREE.Mesh(cabFrameGeo, frameMat));

    // Interior stainless handrail on back wall
    const railLen = (dirX !== 0 ? spec.d : spec.w) * 0.72;
    const handrail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, railLen, 8),
      railMat
    );
    if (dirX !== 0) handrail.rotation.x = Math.PI * 0.5;
    else handrail.rotation.z = Math.PI * 0.5;
    handrail.position.set(-dirX * (hw - wallT - 0.09), 1.02, -dirZ * (hd - wallT - 0.09));
    cabGroup.add(handrail);

    // Live floor indicator display inside cab
    const display = createDisplayCanvasTexture(maxAniso);
    const displayMat = new THREE.MeshBasicMaterial({ map: display.tex });
    const displayPlane = new THREE.Mesh(displayPlaneGeo, displayMat);
    displayPlane.position.set(
      dirX * (hw - wallT - 0.02),
      doorH + headerH * 0.48,
      dirZ * (hd - wallT - 0.02)
    );
    if (dirX > 0) displayPlane.rotation.y = -Math.PI * 0.5;
    else if (dirX < 0) displayPlane.rotation.y = Math.PI * 0.5;
    else if (dirZ < 0) displayPlane.rotation.y = 0;
    else displayPlane.rotation.y = Math.PI;
    cabGroup.add(displayPlane);

    // Twin animated sliding doors with glass vision slits
    const leafW = doorHalf;
    const doorGeo = new THREE.BoxGeometry(
      dirX !== 0 ? doorT : leafW,
      doorH,
      dirZ !== 0 ? doorT : leafW
    );
    const slitGeo = new THREE.BoxGeometry(
      dirX !== 0 ? doorT + 0.01 : 0.16,
      1.25,
      dirZ !== 0 ? doorT + 0.01 : 0.16
    );

    const doorA = new THREE.Group();
    const doorAMesh = new THREE.Mesh(doorGeo, wallMat);
    const slitA = new THREE.Mesh(slitGeo, glassMat);
    slitA.position.y = 0.25;
    doorA.add(doorAMesh, slitA);

    const doorB = new THREE.Group();
    const doorBMesh = new THREE.Mesh(doorGeo, wallMat);
    const slitB = new THREE.Mesh(slitGeo, glassMat);
    slitB.position.y = 0.25;
    doorB.add(doorBMesh, slitB);

    const doorFrontOffset = hw - wallT - doorT * 0.6;
    const doorFrontOffsetZ = hd - wallT - doorT * 0.6;
    if (dirX !== 0) {
      doorA.position.set(dirX * doorFrontOffset, doorH * 0.5, -leafW * 0.5);
      doorB.position.set(dirX * doorFrontOffset, doorH * 0.5, leafW * 0.5);
    } else {
      doorA.position.set(-leafW * 0.5, doorH * 0.5, dirZ * doorFrontOffsetZ);
      doorB.position.set(leafW * 0.5, doorH * 0.5, dirZ * doorFrontOffsetZ);
    }
    cabGroup.add(doorA, doorB);
    tData.group.add(cabGroup);

    minElevX = Math.min(minElevX, spec.x - hw - 1.5);
    maxElevX = Math.max(maxElevX, spec.x + hw + 1.5);
    minElevZ = Math.min(minElevZ, spec.z - hd - 1.5);
    maxElevZ = Math.max(maxElevZ, spec.z + hd + 1.5);
    dynamicNodes.push(cableMesh, cabGroup, doorA, doorB);

    const updateCable = (curY) => {
      const roofTop = curY + cabH + 0.15;
      const len = Math.max(0.1, shaftTopY - roofTop);
      cableMesh.scale.set(1, len, 1);
      cableMesh.position.set(spec.x + railOffsetX * 0.25, roofTop + len * 0.5, spec.z + railOffsetZ * 0.25);
    };
    updateCable(minY);

    return {
      ...spec,
      towerGroup: tData.group,
      hw,
      hd,
      minY,
      maxY,
      dirX,
      dirZ,
      doorHalf,
      leafW,
      cabGroup,
      doorA,
      doorB,
      updateCable,
      drawDisplay: display.draw,
      lastDisplayText: 'PB',
      y: minY,
      prevY: minY,
      velY: 0,
      currentFloorIdx: 0,
      targetFloorIdx: 0,
      doorOpen: 0,
      doorHoldTimer: 0,
      moving: false,
      lastNearestFloorIdx: 0,
      doorBaseX: dirX !== 0 ? dirX * doorFrontOffset : 0,
      doorBaseZ: dirZ !== 0 ? dirZ * doorFrontOffsetZ : 0,
    };
  });

  // Finalize static merged shaft meshes per tower (16 draw calls total for all 110+ floor shafts)
  for (const [bName, tData] of towerDataMap.entries()) {
    const addStatic = (geo, mat, suffix) => {
      if (!geo) return;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `${bName}_${suffix}`;
      tData.group.add(mesh);
    };
    addStatic(finalizeBuilder(tData.railB), railMat, 'Rails');
    addStatic(finalizeBuilder(tData.frameB), frameMat, 'Frames');
    addStatic(finalizeBuilder(tData.beaconB), thresholdBeaconMat, 'Beacons');
    addStatic(finalizeBuilder(tData.marqueeB), marqueeMat, 'Marquees');
  }

  freezeStaticSubtree(group, dynamicNodes);

  let activeElev = null; // Elevator player is currently inside
  let callElev = null;   // Elevator player is standing near in hallway
  let callFloorIdx = 0;
  let allowLights = true;

  function nearestFloorIdx(elev, footY) {
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < elev.floors.length; i++) {
      const diff = Math.abs(elev.floors[i] - footY);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function isInsideCabXZ(elev, x, z, margin = 0) {
    return (
      Math.abs(x - elev.x) <= elev.hw - margin &&
      Math.abs(z - elev.z) <= elev.hd - margin
    );
  }

  function updateDisplayIfNeeded(elev) {
    const idx = nearestFloorIdx(elev, elev.y);
    const floorText = idx === 0 ? 'PB' : `P${idx + 1}`;
    let txt = floorText;
    if (elev.moving) {
      const targetY = elev.floors[elev.targetFloorIdx];
      txt = (targetY > elev.y ? '▲ ' : '▼ ') + floorText;
    }
    if (txt !== elev.lastDisplayText) {
      elev.lastDisplayText = txt;
      elev.drawDisplay(txt, elev.moving);
    }
  }

  function update(dt, playerPos, footY, flyMode) {
    if (!group.visible) {
      activeElev = null;
      callElev = null;
      if (cabPointLight) cabPointLight.intensity = 0;
      return;
    }

    let nextActive = null;
    let nextCall = null;
    let nextCallDistSq = Infinity;
    let lightTarget = null;
    let lightDistSq = 26 * 26;

    for (let i = 0; i < elevators.length; i++) {
      const e = elevators[i];
      e.prevY = e.y;

      const targetY = e.floors[e.targetFloorIdx];
      const dy = targetY - e.y;
      const needMove = Math.abs(dy) > 0.015;

      // Skip idle updates for towers that are distance-culled
      if (!e.towerGroup.visible && !needMove && e.doorOpen <= 0.001) {
        continue;
      }

      if (needMove) {
        e.moving = true;
        if (e.doorOpen > 0.02) {
          e.doorOpen = Math.max(0, e.doorOpen - dt * 2.4);
          e.velY = 0;
        } else {
          e.doorOpen = 0;
          const dist = Math.abs(dy);
          const dir = dy > 0 ? 1 : -1;
          const maxSpd = dist < 3.0 ? Math.max(1.4, dist * 3.1) : 9.6;
          const desiredVel = dir * maxSpd;
          e.velY = THREE.MathUtils.damp(e.velY, desiredVel, 6.5, dt);
          const step = e.velY * dt;
          if (Math.abs(step) >= dist) {
            e.y = targetY;
            e.velY = 0;
            e.moving = false;
            e.currentFloorIdx = e.targetFloorIdx;
            e.doorHoldTimer = 4.5;
            playElevatorChime(true);
          } else {
            e.y += step;
          }
        }
      } else {
        e.y = targetY;
        e.velY = 0;
        e.moving = false;
        e.currentFloorIdx = e.targetFloorIdx;
      }

      if (e.y !== e.prevY) {
        e.cabGroup.position.y = e.y;
        e.updateCable(e.y);
      }
      if (e.moving || e.y !== e.prevY || e.lastDisplayText.startsWith('▲') || e.lastDisplayText.startsWith('▼')) {
        updateDisplayIfNeeded(e);
      }

      // Coarse distance check before proximity math
      const dxCab = playerPos.x - e.x;
      const dzCab = playerPos.z - e.z;
      const cabDistSqXZ = dxCab * dxCab + dzCab * dzCab;

      if (cabDistSqXZ <= 14 * 14) {
        const inside = !flyMode && isInsideCabXZ(e, playerPos.x, playerPos.z, 0.04) && Math.abs(footY - e.y) <= 0.72;
        if (inside) {
          nextActive = e;
        }

        const doorWorldX = e.x + e.dirX * (e.hw + 1.35);
        const doorWorldZ = e.z + e.dirZ * (e.hd + 1.35);
        const hDx = playerPos.x - doorWorldX;
        const hDz = playerPos.z - doorWorldZ;
        const hDistSq = hDx * hDx + hDz * hDz;
        const flIdx = nearestFloorIdx(e, footY);
        const flDiff = Math.abs(e.floors[flIdx] - footY);

        if (!flyMode && !inside && hDistSq <= 3.6 * 3.6 && flDiff <= 1.15) {
          if (hDistSq < nextCallDistSq) {
            nextCallDistSq = hDistSq;
            nextCall = e;
            callFloorIdx = flIdx;
          }
        }

        if (!e.moving) {
          const playerNearAtThisFloor =
            inside || (!flyMode && hDistSq <= 7.5 * 7.5 && Math.abs(e.y - footY) <= 1.0);
          if (playerNearAtThisFloor) {
            e.doorHoldTimer = Math.max(e.doorHoldTimer, 1.5);
          }
        }
      }

      if (!e.moving) {
        const prevOpen = e.doorOpen;
        if (e.doorHoldTimer > 0) {
          e.doorHoldTimer = Math.max(0, e.doorHoldTimer - dt);
          e.doorOpen = Math.min(1, e.doorOpen + dt * 2.2);
        } else if (e.doorOpen > 0) {
          e.doorOpen = Math.max(0, e.doorOpen - dt * 1.4);
        }
        if (e.doorOpen !== prevOpen) {
          const slide = e.doorOpen * (e.leafW * 0.92);
          if (e.dirX !== 0) {
            e.doorA.position.z = -e.leafW * 0.5 - slide;
            e.doorB.position.z = e.leafW * 0.5 + slide;
          } else {
            e.doorA.position.x = -e.leafW * 0.5 - slide;
            e.doorB.position.x = e.leafW * 0.5 + slide;
          }
        }
      } else if (e.doorOpen !== 0 || e.prevY === e.y) {
        const slide = e.doorOpen * (e.leafW * 0.92);
        if (e.dirX !== 0) {
          e.doorA.position.z = -e.leafW * 0.5 - slide;
          e.doorB.position.z = e.leafW * 0.5 + slide;
        } else {
          e.doorA.position.x = -e.leafW * 0.5 - slide;
          e.doorB.position.x = e.leafW * 0.5 + slide;
        }
      }

      if (allowLights) {
        const d2 = dxCab * dxCab + (playerPos.y - (e.y + 1.5)) ** 2 + dzCab * dzCab;
        if (d2 < lightDistSq) {
          lightDistSq = d2;
          lightTarget = e;
        }
      }
    }

    // Carry player smoothly with cabin vertical motion
    if (activeElev && nextActive === activeElev) {
      const deltaY = activeElev.y - activeElev.prevY;
      if (Math.abs(deltaY) > 1e-6) {
        playerPos.y += deltaY;
      }
    }

    activeElev = nextActive;
    callElev = nextCall;

    if (lightTarget) {
      if (interiorLightRig) {
        interiorLightRig.submit(lightDistSq, {
          ax: lightTarget.x,
          ay: lightTarget.y + 2.55,
          az: lightTarget.z,
          colorA: 0xffe7bd,
          intensityA: 1.65,
          distA: 10.5,
          decayA: 1.5,
          hasB: false,
        });
      } else if (cabPointLight && allowLights) {
        cabPointLight.position.set(lightTarget.x, lightTarget.y + 2.55, lightTarget.z);
        cabPointLight.intensity = 1.65;
      }
    } else if (cabPointLight) {
      cabPointLight.intensity = 0;
    }
  }

  function sampleSurfaceAt(x, z, footY, bestY) {
    if (!group.visible || x < minElevX || x > maxElevX || z < minElevZ || z > maxElevZ) return bestY;
    for (let i = 0; i < elevators.length; i++) {
      const e = elevators[i];
      if (!e.towerGroup.visible) continue;
      if (isInsideCabXZ(e, x, z, -0.05)) {
        if (e.y <= footY + 0.72 && e.y > bestY) {
          bestY = e.y;
        }
      }
    }
    return bestY;
  }

  function sampleCeilingAt(x, z, footY, minCeil) {
    if (!group.visible || x < minElevX || x > maxElevX || z < minElevZ || z > maxElevZ) return minCeil;
    for (let i = 0; i < elevators.length; i++) {
      const e = elevators[i];
      if (!e.towerGroup.visible) continue;
      if (isInsideCabXZ(e, x, z, -0.05)) {
        const ceilY = e.y + cabH;
        if (ceilY >= footY + 1.0 && ceilY < minCeil) {
          minCeil = ceilY;
        }
      }
    }
    return minCeil;
  }

  function resolveCollisions(pos, footY, radius) {
    if (!group.visible || pos.x < minElevX || pos.x > maxElevX || pos.z < minElevZ || pos.z > maxElevZ) return;
    for (let i = 0; i < elevators.length; i++) {
      const e = elevators[i];
      if (!e.towerGroup.visible) continue;
      if (Math.abs(pos.x - e.x) > e.hw + radius + 0.35 || Math.abs(pos.z - e.z) > e.hd + radius + 0.35) {
        continue;
      }
      if (footY < e.minY - 0.8 || footY > e.maxY + 3.2) continue;

      const insideCabVertically = Math.abs(footY - e.y) <= 0.78;
      const doorsPassable = e.doorOpen > 0.65 && insideCabVertically;

      if (isInsideCabXZ(e, pos.x, pos.z, 0.02)) {
        const minInX = e.x - e.hw + wallT + radius;
        const maxInX = e.x + e.hw - wallT - radius;
        const minInZ = e.z - e.hd + wallT + radius;
        const maxInZ = e.z + e.hd - wallT - radius;

        const inDoorSpan = e.dirX !== 0
          ? Math.abs(pos.z - e.z) <= e.doorHalf - radius * 0.45
          : Math.abs(pos.x - e.x) <= e.doorHalf - radius * 0.45;

        if (!(doorsPassable && inDoorSpan && e.dirX < 0)) {
          if (pos.x < minInX) pos.x = minInX;
        }
        if (!(doorsPassable && inDoorSpan && e.dirX > 0)) {
          if (pos.x > maxInX) pos.x = maxInX;
        }
        if (!(doorsPassable && inDoorSpan && e.dirZ < 0)) {
          if (pos.z < minInZ) pos.z = minInZ;
        }
        if (!(doorsPassable && inDoorSpan && e.dirZ > 0)) {
          if (pos.z > maxInZ) pos.z = maxInZ;
        }
      } else {
        const inDoorSpan = e.dirX !== 0
          ? Math.abs(pos.z - e.z) <= e.doorHalf - radius * 0.45
          : Math.abs(pos.x - e.x) <= e.doorHalf - radius * 0.45;
        if (doorsPassable && inDoorSpan) {
          continue;
        }

        const outMinX = e.x - e.hw - radius;
        const outMaxX = e.x + e.hw + radius;
        const outMinZ = e.z - e.hd - radius;
        const outMaxZ = e.z + e.hd + radius;
        if (pos.x > outMinX && pos.x < outMaxX && pos.z > outMinZ && pos.z < outMaxZ) {
          const dLeft = pos.x - outMinX;
          const dRight = outMaxX - pos.x;
          const dNorth = pos.z - outMinZ;
          const dSouth = outMaxZ - pos.z;
          const m = Math.min(dLeft, dRight, dNorth, dSouth);
          if (m === dLeft) pos.x = outMinX;
          else if (m === dRight) pos.x = outMaxX;
          else if (m === dNorth) pos.z = outMinZ;
          else pos.z = outMaxZ;
        }
      }
    }
  }

  function dispatchToFloor(elev, floorIdx) {
    if (!elev) return;
    const clamped = Math.max(0, Math.min(elev.floors.length - 1, floorIdx));
    if (clamped !== elev.targetFloorIdx) {
      elev.targetFloorIdx = clamped;
      playElevatorChime(false);
    } else if (!elev.moving) {
      elev.doorHoldTimer = 4.5;
    }
  }

  function callNearest() {
    if (callElev) {
      dispatchToFloor(callElev, callFloorIdx);
      return true;
    }
    return false;
  }

  function stepFloor(delta) {
    if (!activeElev) return false;
    dispatchToFloor(activeElev, activeElev.targetFloorIdx + delta);
    return true;
  }

  function goFloor(idx) {
    const target = activeElev || callElev;
    if (!target) return false;
    dispatchToFloor(target, idx);
    return true;
  }

  function expressRide() {
    if (activeElev) {
      const topIdx = activeElev.floors.length - 1;
      const dest = activeElev.targetFloorIdx >= topIdx ? 0 : topIdx;
      dispatchToFloor(activeElev, dest);
      return true;
    }
    if (callElev) {
      dispatchToFloor(callElev, callFloorIdx);
      return true;
    }
    return false;
  }

  function getUiState() {
    if (activeElev) {
      const curIdx = nearestFloorIdx(activeElev, activeElev.y);
      return {
        mode: 'inside',
        id: activeElev.id,
        building: activeElev.building,
        label: activeElev.label,
        currentFloor: curIdx,
        targetFloor: activeElev.targetFloorIdx,
        totalFloors: activeElev.floors.length,
        moving: activeElev.moving,
        doorOpen: activeElev.doorOpen,
      };
    }
    if (callElev) {
      const curIdx = nearestFloorIdx(callElev, callElev.y);
      return {
        mode: 'outside',
        id: callElev.id,
        building: callElev.building,
        label: callElev.label,
        currentFloor: curIdx,
        targetFloor: callElev.targetFloorIdx,
        hallFloor: callFloorIdx,
        totalFloors: callElev.floors.length,
        moving: callElev.moving,
        doorOpen: callElev.doorOpen,
      };
    }
    return null;
  }

  return {
    group,
    elevators,
    update,
    sampleSurfaceAt,
    sampleCeilingAt,
    resolveCollisions,
    callNearest,
    stepFloor,
    goFloor,
    expressRide,
    getUiState,
    setAllowLights: (enabled) => {
      allowLights = Boolean(enabled);
      if (cabPointLight) {
        cabPointLight.visible = allowLights;
        if (!allowLights) cabPointLight.intensity = 0;
      }
    },
  };
}
