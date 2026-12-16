import * as THREE from 'three';
import { freezeStaticSubtree } from './renderOpt.js';

// Matches elevator shafts in elevators.js so shaft openings are never glazed
const ELEVATOR_SHAFTS = [
  { x: -51.85, z: -51.15, w: 4.4, d: 5.3 },
  { x: -51.85, z: -44.90, w: 4.4, d: 5.3 },
  { x: -35.30, z: 37.25, w: 3.9, d: 5.7 },
  { x: -29.75, z: 37.25, w: 3.9, d: 5.7 },
  { x: 63.68, z: -49.17, w: 5.5, d: 5.3 },
  { x: 65.43, z: -40.92, w: 2.6, d: 3.4 },
  { x: 63.68, z: -32.67, w: 5.5, d: 5.3 },
  { x: 29.25, z: 37.65, w: 3.6, d: 4.1 },
  { x: 29.25, z: 42.78, w: 3.6, d: 4.3 },
];

function isInsideElevatorShaft(x, z) {
  for (let i = 0; i < ELEVATOR_SHAFTS.length; i++) {
    const s = ELEVATOR_SHAFTS[i];
    if (
      Math.abs(x - s.x) <= s.w * 0.5 + 0.55 &&
      Math.abs(z - s.z) <= s.d * 0.5 + 0.55
    ) {
      return true;
    }
  }
  return false;
}

function ptInTriXZ(px, pz, ax, az, bx, bz, cx, cz) {
  const v0x = cx - ax;
  const v0z = cz - az;
  const v1x = bx - ax;
  const v1z = bz - az;
  const v2x = px - ax;
  const v2z = pz - az;

  const dot00 = v0x * v0x + v0z * v0z;
  const dot01 = v0x * v1x + v0z * v1z;
  const dot02 = v0x * v2x + v0z * v2z;
  const dot11 = v1x * v1x + v1z * v1z;
  const dot12 = v1x * v2x + v1z * v2z;

  const denom = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(denom) < 1e-8) return false;
  const inv = 1 / denom;
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  return u >= -0.025 && v >= -0.025 && u + v <= 1.025;
}

function createMeshBuilder(withSeeds = false) {
  return {
    pos: [],
    nrm: [],
    uv: [],
    seed: withSeeds ? [] : null,
    idx: [],
    vCount: 0,
  };
}

function appendOrientedBox(
  b,
  cx,
  cy,
  cz,
  tx,
  tz,
  nx,
  nz,
  halfSpan,
  halfH,
  halfDepth,
  seedA = 0,
  seedB = 0
) {
  // Local corners: u in [-halfSpan, +halfSpan], y in [-halfH, +halfH], d in [-halfDepth, +halfDepth]
  // Face order: +D (front), -D (back), +U (right), -U (left), +Y (top), -Y (bottom)
  const addQuad = (
    u0, y0, d0,
    u1, y1, d1,
    u2, y2, d2,
    u3, y3, d3,
    fnx, fny, fnz
  ) => {
    const base = b.vCount;
    const pts = [
      [u0, y0, d0, 0, 0],
      [u1, y1, d1, 1, 0],
      [u2, y2, d2, 1, 1],
      [u3, y3, d3, 0, 1],
    ];
    for (let i = 0; i < 4; i++) {
      const [pu, py, pd, u, v] = pts[i];
      b.pos.push(
        cx + tx * pu + nx * pd,
        cy + py,
        cz + tz * pu + nz * pd
      );
      b.nrm.push(fnx, fny, fnz);
      b.uv.push(u, v);
      if (b.seed) b.seed.push(seedA, seedB);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    b.vCount += 4;
  };

  // +D (+normal)
  addQuad(
    -halfSpan, -halfH, halfDepth,
    halfSpan, -halfH, halfDepth,
    halfSpan, halfH, halfDepth,
    -halfSpan, halfH, halfDepth,
    nx, 0, nz
  );
  // -D (-normal)
  addQuad(
    halfSpan, -halfH, -halfDepth,
    -halfSpan, -halfH, -halfDepth,
    -halfSpan, halfH, -halfDepth,
    halfSpan, halfH, -halfDepth,
    -nx, 0, -nz
  );
  // +U (+tangent)
  addQuad(
    halfSpan, -halfH, halfDepth,
    halfSpan, -halfH, -halfDepth,
    halfSpan, halfH, -halfDepth,
    halfSpan, halfH, halfDepth,
    tx, 0, tz
  );
  // -U (-tangent)
  addQuad(
    -halfSpan, -halfH, -halfDepth,
    -halfSpan, -halfH, halfDepth,
    -halfSpan, halfH, halfDepth,
    -halfSpan, halfH, -halfDepth,
    -tx, 0, -tz
  );
  // +Y (top)
  addQuad(
    -halfSpan, halfH, halfDepth,
    halfSpan, halfH, halfDepth,
    halfSpan, halfH, -halfDepth,
    -halfSpan, halfH, -halfDepth,
    0, 1, 0
  );
  // -Y (bottom)
  addQuad(
    -halfSpan, -halfH, -halfDepth,
    halfSpan, -halfH, -halfDepth,
    halfSpan, -halfH, halfDepth,
    -halfSpan, -halfH, halfDepth,
    0, -1, 0
  );
}

// Single double-sided pane quad (used for crystalline glass & collision proxies)
function appendDoubleSidedPane(
  b,
  cx,
  cy,
  cz,
  tx,
  tz,
  nx,
  nz,
  halfSpan,
  halfH,
  seedA = 0,
  seedB = 0
) {
  const base = b.vCount;
  const corners = [
    [-halfSpan, -halfH, 0, 0],
    [halfSpan, -halfH, 1, 0],
    [halfSpan, halfH, 1, 1],
    [-halfSpan, halfH, 0, 1],
  ];
  for (let i = 0; i < 4; i++) {
    const [pu, py, u, v] = corners[i];
    b.pos.push(cx + tx * pu, cy + py, cz + tz * pu);
    b.nrm.push(nx, 0, nz);
    b.uv.push(u, v);
    if (b.seed) b.seed.push(seedA, seedB);
  }
  b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  b.vCount += 4;
}

function finalizeGeometry(b) {
  if (b.vCount === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  if (b.seed) {
    geo.setAttribute('aGlassSeed', new THREE.Float32BufferAttribute(b.seed, 2));
  }
  geo.setIndex(b.idx);
  geo.computeBoundingSphere();
  return geo;
}

function hash2(a, b) {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function extractSkyscraperOpenings(batch) {
  const { pos, nrm, idx } = batch;
  const upTris = [];
  const lintelByY = new Map();

  for (let i = 0; i < idx.length; i += 3) {
    const i0 = idx[i] * 3;
    const i1 = idx[i + 1] * 3;
    const i2 = idx[i + 2] * 3;
    const ny = (nrm[i0 + 1] + nrm[i1 + 1] + nrm[i2 + 1]) / 3;

    const x0 = pos[i0], y0 = pos[i0 + 1], z0 = pos[i0 + 2];
    const x1 = pos[i1], y1 = pos[i1 + 1], z1 = pos[i1 + 2];
    const x2 = pos[i2], y2 = pos[i2 + 1], z2 = pos[i2 + 2];
    const dy = Math.max(y0, y1, y2) - Math.min(y0, y1, y2);
    if (dy >= 0.05) continue;

    const ym = (y0 + y1 + y2) / 3;
    if (ny > 0.9) {
      upTris.push({
        y: ym,
        minX: Math.min(x0, x1, x2),
        maxX: Math.max(x0, x1, x2),
        minZ: Math.min(z0, z1, z2),
        maxZ: Math.max(z0, z1, z2),
        x0, z0, x1, z1, x2, z2,
      });
    } else if (ny < -0.9) {
      const yKey = ym.toFixed(2);
      let list = lintelByY.get(yKey);
      if (!list) {
        list = [];
        lintelByY.set(yKey, list);
      }
      list.push({
        pts: [
          [x0, y0, z0],
          [x1, y1, z1],
          [x2, y2, z2],
        ],
        used: false,
      });
    }
  }

  const hasTriNear = (tris, x, z, yMin, yMax) => {
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      if (t.y < yMin || t.y > yMax) continue;
      if (x < t.minX - 0.05 || x > t.maxX + 0.05 || z < t.minZ - 0.05 || z > t.maxZ + 0.05) continue;
      if (ptInTriXZ(x, z, t.x0, t.z0, t.x1, t.z1, t.x2, t.z2)) return t.y;
    }
    return null;
  };

  const vKey = (p) => `${Math.round(p[0] * 50)},${Math.round(p[2] * 50)}`;
  const openings = [];

  for (const [ymStr, tris] of lintelByY) {
    const yTop = parseFloat(ymStr);
    if (yTop < 5.2) continue;

    // Pair triangles sharing an edge in XZ so both rectangles and 45-deg mitered corner trapezoids are detected
    const edgeMap = new Map();
    for (let ti = 0; ti < tris.length; ti++) {
      const p = tris[ti].pts;
      for (const [a, c] of [[0, 1], [1, 2], [2, 0]]) {
        const ka = vKey(p[a]);
        const kc = vKey(p[c]);
        const ek = ka < kc ? `${ka}|${kc}` : `${kc}|${ka}`;
        let arr = edgeMap.get(ek);
        if (!arr) {
          arr = [];
          edgeMap.set(ek, arr);
        }
        arr.push(ti);
      }
    }

    for (const arr of edgeMap.values()) {
      if (arr.length !== 2) continue;
      const tA = tris[arr[0]];
      const tB = tris[arr[1]];
      if (tA.used || tB.used) continue;

      const uniq = [];
      for (const p of [...tA.pts, ...tB.pts]) {
        if (!uniq.some((u) => Math.hypot(u[0] - p[0], u[2] - p[2]) < 0.03)) {
          uniq.push(p);
        }
      }
      if (uniq.length !== 4) continue;

      const cx = (uniq[0][0] + uniq[1][0] + uniq[2][0] + uniq[3][0]) * 0.25;
      const cz = (uniq[0][2] + uniq[1][2] + uniq[2][2] + uniq[3][2]) * 0.25;
      uniq.sort((a, b) => Math.atan2(a[2] - cz, a[0] - cx) - Math.atan2(b[2] - cz, b[0] - cx));

      const pEdges = [];
      for (let k = 0; k < 4; k++) {
        const p1 = uniq[k];
        const p2 = uniq[(k + 1) % 4];
        pEdges.push({ p1, p2, len: Math.hypot(p2[0] - p1[0], p2[2] - p1[2]) });
      }
      const avg02 = (pEdges[0].len + pEdges[2].len) * 0.5;
      const avg13 = (pEdges[1].len + pEdges[3].len) * 0.5;
      const thick = Math.min(avg02, avg13);
      const span = Math.max(avg02, avg13);
      if (thick < 0.16 || thick > 0.42 || span < 0.7) continue;

      tA.used = true;
      tB.used = true;

      const longEdge = avg02 >= avg13 ? pEdges[0] : pEdges[1];
      let tx = longEdge.p2[0] - longEdge.p1[0];
      let tz = longEdge.p2[2] - longEdge.p1[2];
      const tLen = Math.hypot(tx, tz) || 1;
      tx /= tLen;
      tz /= tLen;
      let nx = -tz;
      let nz = tx;

      // Locate floor or sill directly beneath lintel
      let sillY = -1e9;
      for (let i = 0; i < upTris.length; i++) {
        const t = upTris[i];
        if (t.y >= yTop - 0.5 || t.y < yTop - 4.5 || t.y <= sillY) continue;
        if (cx < t.minX - 0.05 || cx > t.maxX + 0.05 || cz < t.minZ - 0.05 || cz > t.maxZ + 0.05) continue;
        if (ptInTriXZ(cx, cz, t.x0, t.z0, t.x1, t.z1, t.x2, t.z2)) {
          sillY = t.y;
        }
      }
      if (sillY < -1e8) continue;

      // Exterior openings have an interior floor slab at [yTop - 4.4, sillY + 0.25] on ONE side only
      const floorPos = hasTriNear(upTris, cx + nx * 1.0, cz + nz * 1.0, yTop - 4.4, sillY + 0.25);
      const floorNeg = hasTriNear(upTris, cx - nx * 1.0, cz - nz * 1.0, yTop - 4.4, sillY + 0.25);
      if ((floorPos !== null) === (floorNeg !== null)) continue;

      if (floorPos !== null) {
        // Flip normal & tangent so (nx, nz) always points OUTWARD and (tx, tz) stays right-handed
        nx = -nx;
        nz = -nz;
        tx = -tx;
        tz = -tz;
      }

      const ox = cx + nx * 1.1;
      const oz = cz + nz * 1.1;
      if (isInsideElevatorShaft(ox, oz)) continue;

      // Skip interior stairwell openings where the floor resumes ~3.6m across the void
      const floorFar = hasTriNear(upTris, cx + nx * 3.6, cz + nz * 3.6, yTop - 4.4, sillY + 0.25);
      if (floorFar !== null) continue;

      openings.push({
        cx,
        cz,
        sillY,
        yTop,
        span,
        tx,
        tz,
        nx,
        nz,
        isGround: yTop < 8.6,
        isPortal: false,
      });
    }
  }

  // First mark true architectural lobby entrance doors (yTop < 7.8, floor-level sill, span <= 3.2m) as open glass portals
  const portalCardinalCovered = new Set();
  for (let i = 0; i < openings.length; i++) {
    const o = openings[i];
    if (o.isGround && o.yTop < 7.8 && o.sillY < 5.2 && o.span <= 3.2) {
      o.isPortal = true;
      if (o.nx > 0.65) portalCardinalCovered.add('+x');
      else if (o.nx < -0.65) portalCardinalCovered.add('-x');
      else if (o.nz > 0.65) portalCardinalCovered.add('+z');
      else if (o.nz < -0.65) portalCardinalCovered.add('-z');
    }
  }

  // Also ensure every cardinal ground face without dedicated lobby doors gets 1 central open glass portal
  const cardinalBuckets = { '+x': [], '-x': [], '+z': [], '-z': [] };
  for (let i = 0; i < openings.length; i++) {
    const o = openings[i];
    if (!o.isGround || o.isPortal) continue;
    if (o.nx > 0.7 && !portalCardinalCovered.has('+x')) cardinalBuckets['+x'].push(o);
    else if (o.nx < -0.7 && !portalCardinalCovered.has('-x')) cardinalBuckets['-x'].push(o);
    else if (o.nz > 0.7 && !portalCardinalCovered.has('+z')) cardinalBuckets['+z'].push(o);
    else if (o.nz < -0.7 && !portalCardinalCovered.has('-z')) cardinalBuckets['-z'].push(o);
  }

  for (const [dir, list] of Object.entries(cardinalBuckets)) {
    if (list.length === 0) continue;
    const useZ = dir === '+x' || dir === '-x';
    let sum = 0;
    for (let i = 0; i < list.length; i++) {
      sum += useZ ? list[i].cz : list[i].cx;
    }
    const avg = sum / list.length;
    let best = list[0];
    let bestScore = Infinity;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      const dist = Math.abs((useZ ? o.cz : o.cx) - avg);
      const spanBonus = o.span >= 1.85 ? 0 : 10;
      const score = dist + spanBonus;
      if (score < bestScore) {
        bestScore = score;
        best = o;
      }
    }
    best.isPortal = true;
  }

  return openings;
}

export function createSkyscraperWindows(skyscraperBatches, collider, cullableBuildings) {
  const group = new THREE.Group();
  group.name = 'Skyscraper Crystalline Windows';

  const uNightFactor = { value: 0.0 };

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1b2531,
    roughness: 0.28,
    metalness: 0.86,
    envMapIntensity: 1.15,
  });

  const trimSteelMat = new THREE.MeshStandardMaterial({
    color: 0xd5e2ee,
    roughness: 0.18,
    metalness: 0.92,
    envMapIntensity: 1.35,
  });

  const entryLightMat = new THREE.MeshStandardMaterial({
    color: 0xd9f5ff,
    emissive: 0x6cd8ff,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.1,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x99dcff,
    roughness: 0.04,
    metalness: 0.12,
    ior: 1.54,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    specularIntensity: 1.0,
    specularColor: new THREE.Color(0xe6f8ff),
    envMapIntensity: 2.35,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  glassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uNightFactor = uNightFactor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aGlassSeed;
        varying vec2 vPaneUv;
        varying vec2 vGlassSeed;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPaneUv = uv;
        vGlassSeed = aGlassSeed;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uNightFactor;
        varying vec2 vPaneUv;
        varying vec2 vGlassSeed;`
      )
      .replace(
        '#include <opaque_fragment>',
        `float dotNVGlass = clamp(dot(normalize(geometryNormal), normalize(geometryViewDir)), 0.0, 1.0);
        float fresnelGlass = pow(1.0 - dotNVGlass, 2.8);

        float edgeDist = min(min(vPaneUv.x, 1.0 - vPaneUv.x), min(vPaneUv.y, 1.0 - vPaneUv.y));
        float crystalRim = (1.0 - smoothstep(0.0, 0.032, edgeDist)) * 0.55;

        float panelVar = vGlassSeed.x;
        vec3 skyGlint = mix(vec3(0.56, 0.84, 1.0), vec3(0.76, 0.94, 1.0), panelVar);
        outgoingLight += skyGlint * (fresnelGlass * 0.62 + crystalRim * 0.45) * (1.0 - uNightFactor * 0.65);

        float officeOn = step(0.62, vGlassSeed.y);
        float verticalRoomGrad = smoothstep(0.05, 0.92, vPaneUv.y);
        vec3 warmOrCool = mix(vec3(1.0, 0.78, 0.46), vec3(0.66, 0.88, 1.0), step(0.84, vGlassSeed.x));
        float nightGlow = uNightFactor * officeOn * (0.28 + 0.58 * verticalRoomGrad);
        outgoingLight += warmOrCool * nightGlow * 0.72;

        float finalAlpha = clamp(mix(0.18, 0.66, fresnelGlass) + crystalRim * 0.24 + nightGlow * 0.28, 0.16, 0.86);
        diffuseColor.a = finalAlpha;
        #include <opaque_fragment>`
      );
  };
  glassMat.customProgramCacheKey = () => 'skyscraper_crystalline_glass_v1';

  // Fast Lambert glass material for Eco & Cold presets (skips MeshPhysical clearcoat/IOR/envMap BRDF)
  const ecoGlassMat = new THREE.MeshLambertMaterial({
    color: 0x6ea8d4,
    transparent: true,
    opacity: 0.30,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  ecoGlassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uNightFactor = uNightFactor;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aGlassSeed;
        varying vec2 vGlassSeed;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGlassSeed = aGlassSeed;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uNightFactor;
        varying vec2 vGlassSeed;`
      )
      .replace(
        '#include <opaque_fragment>',
        `float officeOn = step(0.62, vGlassSeed.y);
        vec3 warmOrCool = mix(vec3(1.0, 0.78, 0.46), vec3(0.66, 0.88, 1.0), step(0.84, vGlassSeed.x));
        float nightGlow = uNightFactor * officeOn * 0.52;
        outgoingLight += warmOrCool * nightGlow;
        diffuseColor.a = 0.28 + nightGlow * 0.32;
        #include <opaque_fragment>`
      );
  };
  ecoGlassMat.customProgramCacheKey = () => 'skyscraper_eco_glass_v1';

  const towerMeshes = [];
  const mullionMeshes = [];
  const steelMeshes = [];
  const lightMeshes = [];
  const glassMeshes = [];

  for (let bi = 0; bi < skyscraperBatches.length; bi++) {
    const batch = skyscraperBatches[bi];
    const openings = extractSkyscraperOpenings(batch);
    if (openings.length === 0) continue;

    const frameB = createMeshBuilder(false);
    const steelB = createMeshBuilder(false);
    const lightB = createMeshBuilder(false);
    const glassB = createMeshBuilder(true);
    const collB = createMeshBuilder(false);

    for (let oi = 0; oi < openings.length; oi++) {
      const o = openings[oi];
      const h = o.yTop - o.sillY;
      const midY = (o.sillY + o.yTop) * 0.5;
      const halfSpan = o.span * 0.5;
      const seedA = hash2(o.cx * 0.37 + o.cz * 0.73, o.sillY * 0.51);
      const seedB = hash2(o.cz * 0.61 - o.cx * 0.29, o.yTop * 0.83);

      const jambW = 0.055;
      const frameDepth = 0.085;

      appendOrientedBox(frameB, o.cx - o.tx * (halfSpan - jambW * 0.5), midY, o.cz - o.tz * (halfSpan - jambW * 0.5), o.tx, o.tz, o.nx, o.nz, jambW * 0.5, h * 0.5, frameDepth);
      appendOrientedBox(frameB, o.cx + o.tx * (halfSpan - jambW * 0.5), midY, o.cz + o.tz * (halfSpan - jambW * 0.5), o.tx, o.tz, o.nx, o.nz, jambW * 0.5, h * 0.5, frameDepth);
      appendOrientedBox(frameB, o.cx, o.yTop - 0.035, o.cz, o.tx, o.tz, o.nx, o.nz, halfSpan, 0.035, frameDepth);

      if (o.isPortal) {
        const transomY = o.sillY + Math.min(2.58, h * 0.68);
        const transomH = o.yTop - transomY;

        appendOrientedBox(frameB, o.cx, transomY, o.cz, o.tx, o.tz, o.nx, o.nz, halfSpan - jambW, 0.04, frameDepth);
        if (transomH > 0.25) {
          appendDoubleSidedPane(
            glassB,
            o.cx,
            transomY + transomH * 0.5,
            o.cz,
            o.tx,
            o.tz,
            o.nx,
            o.nz,
            halfSpan - jambW,
            transomH * 0.5 - 0.03,
            seedA,
            0.9
          );
        }

        const doorW = Math.min(0.72, o.span * 0.28);
        const doorH = transomY - o.sillY - 0.04;
        const doorCenterY = o.sillY + doorH * 0.5;
        const openAngle = 1.12;
        const cosA = Math.cos(openAngle);
        const sinA = Math.sin(openAngle);

        for (const side of [-1, 1]) {
          const hx = o.cx + o.tx * side * (halfSpan - jambW * 1.4);
          const hz = o.cz + o.tz * side * (halfSpan - jambW * 1.4);
          const ltx = -o.tx * side * cosA - o.nx * sinA;
          const ltz = -o.tz * side * cosA - o.nz * sinA;
          const lnx = -ltz;
          const lnz = ltx;
          const dcx = hx + ltx * (doorW * 0.5);
          const dcz = hz + ltz * (doorW * 0.5);

          appendOrientedBox(frameB, dcx, o.sillY + 0.035, dcz, ltx, ltz, lnx, lnz, doorW * 0.5, 0.035, 0.025);
          appendOrientedBox(frameB, dcx, o.sillY + doorH - 0.035, dcz, ltx, ltz, lnx, lnz, doorW * 0.5, 0.035, 0.025);
          appendOrientedBox(frameB, dcx + ltx * (doorW * 0.5 - 0.025), doorCenterY, dcz + ltz * (doorW * 0.5 - 0.025), ltx, ltz, lnx, lnz, 0.025, doorH * 0.5, 0.025);
          appendDoubleSidedPane(glassB, dcx, doorCenterY, dcz, ltx, ltz, lnx, lnz, doorW * 0.5 - 0.03, doorH * 0.5 - 0.04, seedA, 0.92);
          appendOrientedBox(steelB, dcx + ltx * (doorW * 0.28), o.sillY + 1.05, dcz + ltz * (doorW * 0.28), ltx, ltz, lnx, lnz, 0.018, 0.34, 0.055);
        }

        const canopyDepth = 0.95;
        const canX = o.cx + o.nx * (0.12 + canopyDepth * 0.5);
        const canZ = o.cz + o.nz * (0.12 + canopyDepth * 0.5);
        const canY = transomY + 0.08;
        appendOrientedBox(frameB, canX, canY, canZ, o.tx, o.tz, o.nx, o.nz, halfSpan + 0.14, 0.045, canopyDepth * 0.5);
        appendOrientedBox(steelB, canX + o.nx * (canopyDepth * 0.5 + 0.01), canY, canZ + o.nz * (canopyDepth * 0.5 + 0.01), o.tx, o.tz, o.nx, o.nz, halfSpan + 0.16, 0.055, 0.02);
        appendOrientedBox(lightB, canX, canY - 0.048, canZ, o.tx, o.tz, o.nx, o.nz, halfSpan * 0.82, 0.012, 0.07);
        continue;
      }

      appendOrientedBox(
        frameB,
        o.cx + o.nx * 0.03,
        o.sillY + 0.03,
        o.cz + o.nz * 0.03,
        o.tx,
        o.tz,
        o.nx,
        o.nz,
        halfSpan + 0.02,
        0.032,
        0.155
      );

      const hasTransom = h >= 2.55;
      const transomY = o.sillY + Math.min(2.45, h * 0.68);
      if (hasTransom) {
        appendOrientedBox(frameB, o.cx, transomY, o.cz, o.tx, o.tz, o.nx, o.nz, halfSpan - jambW, 0.026, 0.06);
      }

      const subCols = o.span >= 4.8 ? 4 : o.span >= 3.2 ? 3 : o.span >= 2.15 ? 2 : 1;
      const innerW = o.span - jambW * 2;
      const colW = innerW / subCols;
      for (let c = 1; c < subCols; c++) {
        const u = -innerW * 0.5 + colW * c;
        appendOrientedBox(frameB, o.cx + o.tx * u, midY, o.cz + o.tz * u, o.tx, o.tz, o.nx, o.nz, 0.024, h * 0.5 - 0.03, 0.06);
      }

      const rowSpans = hasTransom
        ? [
            [o.sillY + 0.055, transomY - 0.022],
            [transomY + 0.022, o.yTop - 0.06],
          ]
        : [[o.sillY + 0.055, o.yTop - 0.06]];

      for (let r = 0; r < rowSpans.length; r++) {
        const [ry0, ry1] = rowSpans[r];
        const rh = ry1 - ry0;
        if (rh < 0.15) continue;
        const rcy = (ry0 + ry1) * 0.5;
        for (let c = 0; c < subCols; c++) {
          const u = -innerW * 0.5 + colW * (c + 0.5);
          const paneHalfW = colW * 0.5 - (subCols > 1 ? 0.018 : 0.0);
          appendDoubleSidedPane(
            glassB,
            o.cx + o.tx * u,
            rcy,
            o.cz + o.tz * u,
            o.tx,
            o.tz,
            o.nx,
            o.nz,
            Math.max(0.1, paneHalfW),
            rh * 0.5,
            seedA,
            seedB
          );
        }
      }

      appendOrientedBox(collB, o.cx, midY, o.cz, o.tx, o.tz, o.nx, o.nz, halfSpan, h * 0.5, 0.065);
    }

    const bounds = batch.bounds;
    const towerWinGroup = new THREE.Group();
    towerWinGroup.name = `SkyscraperWinGroup_${bi}`;
    group.add(towerWinGroup);
    if (bounds && cullableBuildings) {
      cullableBuildings.push({
        mesh: towerWinGroup,
        cx: bounds[0],
        cz: bounds[2],
        radius: bounds[3],
      });
    }

    const registerMesh = (geo, mat, name, bucket, castShadow = false, receiveShadow = false, renderOrder = 0) => {
      if (!geo) return;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.renderOrder = renderOrder;
      towerWinGroup.add(mesh);
      towerMeshes.push(mesh);
      if (bucket) bucket.push(mesh);
    };

    registerMesh(finalizeGeometry(frameB), frameMat, `SkyscraperMullions_${bi}`, mullionMeshes, true, true, 0);
    registerMesh(finalizeGeometry(steelB), trimSteelMat, `SkyscraperSteelTrim_${bi}`, steelMeshes, false, true, 0);
    registerMesh(finalizeGeometry(lightB), entryLightMat, `SkyscraperEntryLight_${bi}`, lightMeshes, false, false, 0);
    registerMesh(finalizeGeometry(glassB), glassMat, `SkyscraperGlass_${bi}`, glassMeshes, false, false, 4);

    if (collB.vCount > 0 && collider) {
      collider.addBatchGeometry(new Float32Array(collB.pos), new Uint32Array(collB.idx));
    }
  }

  freezeStaticSubtree(group);

  let currentFastGlass = false;
  let lastIsPotato = null;

  return {
    group,
    update: (nightFactor) => {
      uNightFactor.value = nightFactor;
    },
    setQuality: (opts = false) => {
      const isPotato = typeof opts === 'boolean' ? opts : Boolean(opts?.isPotato);
      const fastGlass = typeof opts === 'boolean' ? opts : Boolean(opts?.fastGlass || isPotato);

      if (fastGlass !== currentFastGlass) {
        currentFastGlass = fastGlass;
        const targetGlassMat = fastGlass ? ecoGlassMat : glassMat;
        for (let i = 0; i < glassMeshes.length; i++) {
          glassMeshes[i].material = targetGlassMat;
        }
      }

      if (isPotato === lastIsPotato) return;
      lastIsPotato = isPotato;

      glassMat.envMapIntensity = isPotato ? 0.9 : 2.35;
      frameMat.envMapIntensity = isPotato ? 0.0 : 1.15;

      for (let i = 0; i < mullionMeshes.length; i++) {
        mullionMeshes[i].castShadow = !isPotato;
        mullionMeshes[i].receiveShadow = !isPotato;
      }
      for (let i = 0; i < steelMeshes.length; i++) {
        steelMeshes[i].visible = !isPotato;
      }
      for (let i = 0; i < lightMeshes.length; i++) {
        lightMeshes[i].visible = !isPotato;
      }
    },
    dispose: () => {
      for (let i = 0; i < towerMeshes.length; i++) {
        towerMeshes[i].geometry.dispose();
      }
      frameMat.dispose();
      trimSteelMat.dispose();
      entryLightMat.dispose();
      glassMat.dispose();
      ecoGlassMat.dispose();
    },
  };
}
