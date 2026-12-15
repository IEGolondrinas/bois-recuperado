import * as THREE from 'three';

const PALETTE_TEXTURE_SET = new Set([
  'textures/House_0.png',
  'textures/house_1.png',
  'textures/house_2.png',
  'textures/Spyscraper.png',
  'textures/SStore_0.png',
  'textures/pizzeria_0.png',
  'textures/Greenhouse.png',
  'textures/hazard_0.png',
  'textures/hazard_1.png',
  'textures/plane.png',
  'textures/Tent_0.png',
  'textures/Tent_1.png',
  'textures/Fastfood.png',
]);

function makeSeededRand(seedInit) {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function createMicroGrainBump(maxAniso) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rand = makeSeededRand(4419);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(108 + rand() * 40);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAniso;
  return tex;
}

function createChainLinkTextures(maxAniso) {
  const size = 128;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = size;
  alphaCanvas.height = size;
  const aCtx = alphaCanvas.getContext('2d');

  cCtx.fillStyle = '#8d98a3';
  cCtx.fillRect(0, 0, size, size);

  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);

  const step = 16;
  const drawDiamondGrid = (ctx, stroke, width) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = -size; i <= size * 2; i += step) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.moveTo(i, size);
      ctx.lineTo(i + size, 0);
    }
    ctx.stroke();
  };

  drawDiamondGrid(cCtx, '#adb8c2', 3.2);
  drawDiamondGrid(cCtx, '#dce4ec', 1.2);
  drawDiamondGrid(aCtx, '#ffffff', 3.2);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 3);
  map.anisotropy = maxAniso;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.wrapS = alphaMap.wrapT = THREE.RepeatWrapping;
  alphaMap.repeat.set(6, 3);
  alphaMap.anisotropy = maxAniso;

  return { map, alphaMap };
}

function createCorrugatedContainerTexture(baseHex, ribHex, maxAniso, seedOffset) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeSeededRand(7100 + seedOffset);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Corrugated steel vertical ribs
  for (let x = 0; x < size; x += 16) {
    ctx.fillStyle = ribHex;
    ctx.fillRect(x, 0, 7, size);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x + 7, 0, 2, size);
  }
  // Subtle weathering specks
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGalvanizedSteelTexture(maxAniso) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeSeededRand(3311);
  ctx.fillStyle = '#9aa4ad';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 700; i++) {
    const shade = Math.floor(130 + rand() * 55);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
    ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 8, 1.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createWoodGrainTexture(baseHex, grainHex, maxAniso, seedOffset = 1) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeSeededRand(990 + seedOffset);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = grainHex;
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const w = 1 + rand() * 2.5;
    ctx.globalAlpha = 0.14 + rand() * 0.22;
    ctx.fillRect(x, 0, w, size);
  }
  ctx.globalAlpha = 1.0;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCanopyGeometry(trunkMinY, trunkMaxY) {
  const height = Math.max(2.5, trunkMaxY - trunkMinY);
  // Build 3 lush tapered pine tiers that merge cleanly
  const tiers = [
    { yBase: trunkMinY + height * 0.34, h: height * 0.36, r: height * 0.30, segs: 9 },
    { yBase: trunkMinY + height * 0.56, h: height * 0.33, r: height * 0.24, segs: 9 },
    { yBase: trunkMinY + height * 0.76, h: height * 0.30, r: height * 0.17, segs: 8 },
  ];

  const posArr = [];
  const nrmArr = [];
  const idxArr = [];
  let vOffset = 0;

  for (let t = 0; t < tiers.length; t++) {
    const { yBase, h, r, segs } = tiers[t];
    const cone = new THREE.ConeGeometry(r, h, segs, 1, false);
    cone.translate(0, yBase + h * 0.5, 0);
    // Subtle organic vertex jitter on base ring
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const py = p.getY(i);
      if (py < yBase + h * 0.2) {
        const angle = Math.atan2(p.getZ(i), p.getX(i));
        const wobble = 1 + 0.12 * Math.sin(angle * 3 + t * 1.7);
        p.setX(i, p.getX(i) * wobble);
        p.setZ(i, p.getZ(i) * wobble);
      }
    }
    cone.computeVertexNormals();

    const pAttr = cone.attributes.position;
    const nAttr = cone.attributes.normal;
    const idx = cone.index;
    for (let i = 0; i < pAttr.count; i++) {
      posArr.push(pAttr.getX(i), pAttr.getY(i), pAttr.getZ(i));
      nrmArr.push(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
    }
    for (let i = 0; i < idx.count; i++) {
      idxArr.push(idx.getX(i) + vOffset);
    }
    vOffset += pAttr.count;
    cone.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrmArr, 3));
  geo.setIndex(idxArr);
  geo.computeBoundingSphere();
  return geo;
}

class SpatialSurfaceIndex {
  constructor(cellSize = 8) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.tris = [];
  }

  _key(cx, cz) {
    return (cx + 128) * 256 + (cz + 128);
  }

  addBatchGeometry(posArray, idxArray) {
    const cs = this.cellSize;
    for (let i = 0; i < idxArray.length; i += 3) {
      const i0 = idxArray[i] * 3;
      const i1 = idxArray[i + 1] * 3;
      const i2 = idxArray[i + 2] * 3;

      const x0 = posArray[i0];
      const y0 = posArray[i0 + 1];
      const z0 = posArray[i0 + 2];
      const x1 = posArray[i1];
      const y1 = posArray[i1 + 1];
      const z1 = posArray[i1 + 2];
      const x2 = posArray[i2];
      const y2 = posArray[i2 + 1];
      const z2 = posArray[i2 + 2];

      // Compute face normal Y to filter walkable horizontal/sloped surfaces (bridges, stairs, decks, roofs)
      const ux = x1 - x0;
      const uy = y1 - y0;
      const uz = z1 - z0;
      const vx = x2 - x0;
      const vy = y2 - y0;
      const vz = z2 - z0;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (lenSq < 1e-6) continue;
      if (ny <= 0 || ny * ny < 0.18 * lenSq) continue; // ~65 deg max slope

      const triIdx = this.tris.length;
      this.tris.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);

      const minX = Math.floor(Math.min(x0, x1, x2) / cs);
      const maxX = Math.floor(Math.max(x0, x1, x2) / cs);
      const minZ = Math.floor(Math.min(z0, z1, z2) / cs);
      const maxZ = Math.floor(Math.max(z0, z1, z2) / cs);

      for (let cx = minX; cx <= maxX; cx++) {
        for (let cz = minZ; cz <= maxZ; cz++) {
          const key = this._key(cx, cz);
          let list = this.cells.get(key);
          if (!list) {
            list = [];
            this.cells.set(key, list);
          }
          list.push(triIdx);
        }
      }
    }
  }

  sampleSurfaceAt(x, z, footY, terrainGroundY) {
    let bestY = terrainGroundY;
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const list = this.cells.get(this._key(cx, cz));
    if (!list) return bestY;

    const tris = this.tris;
    const maxStepY = footY + 1.35;

    for (let k = 0; k < list.length; k++) {
      const o = list[k];
      const x0 = tris[o];
      const y0 = tris[o + 1];
      const z0 = tris[o + 2];
      const x1 = tris[o + 3];
      const y1 = tris[o + 4];
      const z1 = tris[o + 5];
      const x2 = tris[o + 6];
      const y2 = tris[o + 7];
      const z2 = tris[o + 8];

      // 2D barycentric test in XZ
      const v0x = x2 - x0;
      const v0z = z2 - z0;
      const v1x = x1 - x0;
      const v1z = z1 - z0;
      const v2x = x - x0;
      const v2z = z - z0;

      const dot00 = v0x * v0x + v0z * v0z;
      const dot01 = v0x * v1x + v0z * v1z;
      const dot02 = v0x * v2x + v0z * v2z;
      const dot11 = v1x * v1x + v1z * v1z;
      const dot12 = v1x * v2x + v1z * v2z;

      const denom = dot00 * dot11 - dot01 * dot01;
      if (Math.abs(denom) < 1e-8) continue;
      const inv = 1 / denom;
      const u = (dot11 * dot02 - dot01 * dot12) * inv;
      const v = (dot00 * dot12 - dot01 * dot02) * inv;
      if (u >= -0.01 && v >= -0.01 && u + v <= 1.02) {
        const y = y0 + u * (y2 - y0) + v * (y1 - y0);
        if (y <= maxStepY && y > bestY) {
          bestY = y;
        }
      }
    }

    return bestY;
  }
}

export async function createWorld(renderer, manifest, groundAt) {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const texLoader = new THREE.TextureLoader();
  const texCache = new Map();
  const microGrainBump = createMicroGrainBump(maxAniso);

  const loadTex = (relPath, { srgb = true, palette = false } = {}) => {
    if (!relPath) return null;
    const key = `${relPath}|${srgb}|${palette}`;
    if (texCache.has(key)) return texCache.get(key);
    const p = texLoader.loadAsync(`/map/${relPath}`).then((tex) => {
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      if (palette) {
        tex.minFilter = THREE.NearestFilter;
        tex.magFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
      } else {
        tex.anisotropy = maxAniso;
      }
      tex.needsUpdate = true;
      return tex;
    });
    texCache.set(key, p);
    return p;
  };

  // Pre-create procedural PBR assets for Crunched/untextured materials
  const chainLink = createChainLinkTextures(maxAniso);
  const galvanizedTex = createGalvanizedSteelTexture(maxAniso);
  const containerTex1 = createCorrugatedContainerTexture('#9f4134', '#7e2f25', maxAniso, 1);
  const containerTex2 = createCorrugatedContainerTexture('#395b78', '#29445c', maxAniso, 2);
  const containerTex3 = createCorrugatedContainerTexture('#4a6650', '#374e3d', maxAniso, 3);
  const treeBarkTex = createWoodGrainTexture('#6e4e35', '#4c3220', maxAniso, 5);
  const fenceWoodTex = createWoodGrainTexture('#b68a5c', '#8b623b', maxAniso, 9);

  // Build materials for all 33 batches
  async function buildMaterial(matDef) {
    const name = matDef.name;
    const rawCol = matDef.color || [1, 1, 1, 1];
    const r = THREE.MathUtils.clamp(rawCol[0], 0, 1);
    const g = THREE.MathUtils.clamp(rawCol[1], 0, 1);
    const b = THREE.MathUtils.clamp(rawCol[2], 0, 1);
    const color = new THREE.Color(r, g, b);

    if (name === 'Tile_1') {
      return new THREE.MeshStandardMaterial({
        name,
        map: chainLink.map,
        alphaMap: chainLink.alphaMap,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        metalness: 0.55,
        roughness: 0.36,
      });
    }

    if (name === 'Props_Props_01') {
      return new THREE.MeshStandardMaterial({
        name,
        map: galvanizedTex,
        bumpMap: microGrainBump,
        bumpScale: 0.03,
        metalness: 0.42,
        roughness: 0.46,
      });
    }

    if (name === 'SPW_Urban_Props_Container_Color01') {
      return new THREE.MeshStandardMaterial({
        name,
        map: containerTex1,
        bumpMap: microGrainBump,
        bumpScale: 0.04,
        metalness: 0.35,
        roughness: 0.54,
      });
    }
    if (name === 'SPW_Urban_Props_Container_Color02') {
      return new THREE.MeshStandardMaterial({
        name,
        map: containerTex2,
        bumpMap: microGrainBump,
        bumpScale: 0.04,
        metalness: 0.35,
        roughness: 0.54,
      });
    }
    if (name === 'SPW_Urban_Props_Container_Color03') {
      return new THREE.MeshStandardMaterial({
        name,
        map: containerTex3,
        bumpMap: microGrainBump,
        bumpScale: 0.04,
        metalness: 0.35,
        roughness: 0.54,
      });
    }

    if (name === 'Tree') {
      return new THREE.MeshStandardMaterial({
        name,
        map: treeBarkTex,
        bumpMap: treeBarkTex,
        bumpScale: 0.05,
        roughness: 0.88,
        metalness: 0.02,
      });
    }

    if (name === 'FenceWood') {
      return new THREE.MeshStandardMaterial({
        name,
        map: fenceWoodTex,
        color,
        bumpMap: fenceWoodTex,
        bumpScale: 0.04,
        roughness: 0.82,
        metalness: 0.02,
      });
    }

    const isPalette = matDef.mainTex ? PALETTE_TEXTURE_SET.has(matDef.mainTex) : false;
    const [mainMap, normalMap, metalMap] = await Promise.all([
      loadTex(matDef.mainTex, { srgb: true, palette: isPalette }),
      loadTex(matDef.bumpMap, { srgb: false, palette: false }),
      loadTex(matDef.metalMap, { srgb: false, palette: false }),
    ]);

    const isArchitecturalGlass = name === 'Skyscraper_0' || name === 'SStore_0' || name === 'Greenhouse';
    const isMetal = name === 'Gold' || name === 'lightmetal' || name === 'Heli_1' || name === 'Plane';
    const isRoad = name === 'SPW_Urban_Road';

    const matOpts = {
      name,
      color,
      map: mainMap || null,
      normalMap: normalMap || null,
      metalnessMap: metalMap || null,
      metalness: metalMap
        ? 0.65
        : isMetal
          ? 0.45
          : isArchitecturalGlass
            ? 0.22
            : Math.max(0.03, matDef.metallic || 0.04),
      roughness: isArchitecturalGlass
        ? 0.44
        : isMetal
          ? 0.38
          : isRoad
            ? 0.86
            : THREE.MathUtils.clamp(1.0 - (matDef.smoothness || 0.25) * 0.65, 0.35, 0.88),
      envMapIntensity: isArchitecturalGlass || isMetal ? 1.15 : 0.72,
    };

    if (!normalMap && !isPalette) {
      matOpts.bumpMap = microGrainBump;
      matOpts.bumpScale = isRoad ? 0.045 : 0.022;
    }

    return new THREE.MeshStandardMaterial(matOpts);
  }

  // Fetch binary geometry + tree data in parallel
  const [geomBuf, treesBuf, trunkBuf] = await Promise.all([
    fetch('/map/geometry.bin').then((r) => r.arrayBuffer()),
    fetch('/map/trees.bin').then((r) => r.arrayBuffer()),
    fetch('/map/tree_trunk.bin').then((r) => r.arrayBuffer()),
  ]);

  const materialEntries = Object.entries(manifest.materials);
  const builtMaterials = new Map();
  await Promise.all(
    materialEntries.map(async ([matId, matDef]) => {
      builtMaterials.set(matId, await buildMaterial(matDef));
    })
  );

  // Build 33 optimized static batches + spatial collision index
  const structuresGroup = new THREE.Group();
  structuresGroup.name = 'BoisCounty Structures';
  const surfaceIndex = new SpatialSurfaceIndex(8);

  for (const b of manifest.batches) {
    const pos = new Float32Array(geomBuf, b.posOffset, b.vertices * 3);
    const nrm = new Float32Array(geomBuf, b.nrmOffset, b.vertices * 3);
    const uv = new Float32Array(geomBuf, b.uvOffset, b.vertices * 2);
    const idx = new Uint32Array(geomBuf, b.idxOffset, b.indices);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();

    const mat = builtMaterials.get(b.matId);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = b.matName;
    mesh.castShadow = b.matName !== 'SPW_Urban_Road';
    mesh.receiveShadow = true;
    structuresGroup.add(mesh);

    // Index solid architectural & road/bridge/stair geometry for player walking/climbing
    if (b.matName !== 'Tile_1') {
      surfaceIndex.addBatchGeometry(pos, idx);
    }
  }

  // Build 6,982 instanced trees (trunks + 3-tier conifer canopy)
  const treeCount = manifest.treesTotal;
  const treeRecords = new Float32Array(treesBuf);

  const trunkHeader = new Uint32Array(trunkBuf, 0, 2);
  const trunkVc = trunkHeader[0];
  const trunkIc = trunkHeader[1];
  let offset = 8;
  const trunkPos = new Float32Array(trunkBuf, offset, trunkVc * 3);
  offset += trunkVc * 3 * 4;
  const trunkNrm = new Float32Array(trunkBuf, offset, trunkVc * 3);
  offset += trunkVc * 3 * 4;
  const trunkUv = new Float32Array(trunkBuf, offset, trunkVc * 2);
  offset += trunkVc * 2 * 4;
  const trunkIdx = new Uint16Array(trunkBuf, offset, trunkIc);

  const trunkGeo = new THREE.BufferGeometry();
  trunkGeo.setAttribute('position', new THREE.BufferAttribute(trunkPos, 3));
  trunkGeo.setAttribute('normal', new THREE.BufferAttribute(trunkNrm, 3));
  trunkGeo.setAttribute('uv', new THREE.BufferAttribute(trunkUv, 2));
  trunkGeo.setIndex(new THREE.BufferAttribute(trunkIdx, 1));
  trunkGeo.computeBoundingBox();
  trunkGeo.computeBoundingSphere();

  const trunkMat = new THREE.MeshStandardMaterial({
    map: treeBarkTex,
    bumpMap: treeBarkTex,
    bumpScale: 0.05,
    roughness: 0.9,
    metalness: 0.02,
  });

  const canopyGeo = createCanopyGeometry(
    trunkGeo.boundingBox.min.y,
    trunkGeo.boundingBox.max.y
  );

  const treeWindTime = { value: 0 };
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.02,
    bumpMap: microGrainBump,
    bumpScale: 0.04,
  });

  canopyMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTreeTime = treeWindTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTreeTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float swayAmt = max(0.0, transformed.y - 2.0) * 0.025;
          float phase = instPos.x * 0.13 + instPos.z * 0.17;
          transformed.x += sin(uTreeTime * 1.6 + phase) * swayAmt;
          transformed.z += cos(uTreeTime * 1.3 + phase * 1.1) * swayAmt * 0.8;
        #endif`
      );
  };

  const trunkInstances = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  trunkInstances.name = 'BoisCounty Tree Trunks';
  trunkInstances.castShadow = true;
  trunkInstances.receiveShadow = true;

  const canopyInstances = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  canopyInstances.name = 'BoisCounty Tree Canopies';
  canopyInstances.castShadow = true;
  canopyInstances.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const basePineGreen = new THREE.Color(0x2d5824);

  for (let i = 0; i < treeCount; i++) {
    const o = i * 8;
    const wx = treeRecords[o];
    const wz = treeRecords[o + 1];
    const ws = treeRecords[o + 2] || 1;
    const hs = treeRecords[o + 3] || 1;
    const rot = treeRecords[o + 4];
    const r = treeRecords[o + 5];
    const g = treeRecords[o + 6];
    const b = treeRecords[o + 7];

    const wy = groundAt(wx, wz);
    dummy.position.set(wx, wy, wz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(ws, hs, ws);
    dummy.updateMatrix();

    trunkInstances.setMatrixAt(i, dummy.matrix);
    canopyInstances.setMatrixAt(i, dummy.matrix);

    // Blend Unity TreeInstance tint with rich conifer green
    tmpColor.setRGB(
      THREE.MathUtils.clamp(r, 0.2, 1.0),
      THREE.MathUtils.clamp(g, 0.25, 1.0),
      THREE.MathUtils.clamp(b, 0.2, 1.0)
    );
    tmpColor.lerp(basePineGreen, 0.45);
    // Subtle deterministic brightness variation
    const jitter = 0.88 + ((i * 37) % 25) * 0.01;
    tmpColor.multiplyScalar(jitter);
    canopyInstances.setColorAt(i, tmpColor);
  }

  trunkInstances.instanceMatrix.needsUpdate = true;
  canopyInstances.instanceMatrix.needsUpdate = true;
  if (canopyInstances.instanceColor) canopyInstances.instanceColor.needsUpdate = true;

  // Wide bounding sphere so all island trees remain cleanly visible across long sightlines
  const islandSphere = new THREE.Sphere(new THREE.Vector3(0, 60, 0), 950);
  trunkInstances.boundingSphere = islandSphere;
  canopyInstances.boundingSphere = islandSphere;

  const treesGroup = new THREE.Group();
  treesGroup.name = 'BoisCounty Forest';
  treesGroup.add(trunkInstances);
  treesGroup.add(canopyInstances);

  function updateTrees(elapsed) {
    treeWindTime.value = elapsed;
  }

  return {
    structuresGroup,
    treesGroup,
    sampleSurfaceAt: (x, z, footY) => surfaceIndex.sampleSurfaceAt(x, z, footY, groundAt(x, z)),
    updateTrees,
  };
}
