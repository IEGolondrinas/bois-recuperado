import * as THREE from 'three';

/**
 * Pool global de 2 PointLights compartidas para interiores.
 * Reduce la cantidad de luces compiladas en TODOS los shaders de la escena
 * de ~23-31 a un maximo de 2 luces interiores activas segun proximidad.
 */
export function createInteriorLightRig(parentGroup) {
  const lightA = new THREE.PointLight(0xffffff, 0, 12, 1.8);
  const lightB = new THREE.PointLight(0xffffff, 0, 12, 1.8);
  lightA.castShadow = false;
  lightB.castShadow = false;
  lightA.name = 'shared_interior_light_a';
  lightB.name = 'shared_interior_light_b';
  if (parentGroup) {
    parentGroup.add(lightA, lightB);
  }

  let allowLights = true;
  let bestDistSq = Infinity;
  let hasCandidate = false;
  const best = {
    ax: 0, ay: 0, az: 0,
    colorA: 0xffffff, intensityA: 0, distA: 10, decayA: 1.8,
    hasB: false,
    bx: 0, by: 0, bz: 0,
    colorB: 0xffffff, intensityB: 0, distB: 10, decayB: 1.8,
  };

  function beginFrame() {
    bestDistSq = Infinity;
    hasCandidate = false;
  }

  function submit(distSq, spec) {
    if (!allowLights || distSq >= bestDistSq) return;
    bestDistSq = distSq;
    hasCandidate = true;
    best.ax = spec.ax;
    best.ay = spec.ay;
    best.az = spec.az;
    best.colorA = spec.colorA;
    best.intensityA = spec.intensityA;
    best.distA = spec.distA;
    best.decayA = spec.decayA ?? 1.8;
    if (spec.hasB) {
      best.hasB = true;
      best.bx = spec.bx;
      best.by = spec.by;
      best.bz = spec.bz;
      best.colorB = spec.colorB;
      best.intensityB = spec.intensityB;
      best.distB = spec.distB;
      best.decayB = spec.decayB ?? 1.8;
    } else {
      best.hasB = false;
      best.intensityB = 0;
    }
  }

  function commitFrame() {
    if (!allowLights || !hasCandidate) {
      lightA.intensity = 0;
      lightB.intensity = 0;
      return;
    }
    lightA.position.set(best.ax, best.ay, best.az);
    if (lightA.color.getHex() !== best.colorA) lightA.color.setHex(best.colorA);
    lightA.intensity = best.intensityA;
    lightA.distance = best.distA;
    lightA.decay = best.decayA;

    if (best.hasB && best.intensityB > 0) {
      lightB.position.set(best.bx, best.by, best.bz);
      if (lightB.color.getHex() !== best.colorB) lightB.color.setHex(best.colorB);
      lightB.intensity = best.intensityB;
      lightB.distance = best.distB;
      lightB.decay = best.decayB;
    } else {
      lightB.intensity = 0;
    }
  }

  function setAllowLights(enabled) {
    const next = Boolean(enabled);
    if (next === allowLights) return;
    allowLights = next;
    lightA.visible = next;
    lightB.visible = next;
    if (!next) {
      lightA.intensity = 0;
      lightB.intensity = 0;
    }
  }

  return {
    lightA,
    lightB,
    beginFrame,
    submit,
    commitFrame,
    setAllowLights,
    getAllowLights: () => allowLights,
  };
}

/**
 * Congela matrices estaticas de un subarbol respetando nodos dinamicos y sus ancestros.
 * Los nodos puros (sin descendientes dinamicos) reciben matrixAutoUpdate = false y
 * matrixWorldAutoUpdate = false para evitar recorridos innecesarios en cada frame.
 * Los ancestros de objetos dinamicos conservan matrixWorldAutoUpdate = true para
 * propagar actualizaciones hacia abajo sin recalcular su propia matriz local.
 */
export function freezeStaticSubtree(root, dynamicObjects = null) {
  if (!root) return 0;
  const dynSet = dynamicObjects instanceof Set
    ? dynamicObjects
    : (Array.isArray(dynamicObjects) && dynamicObjects.length > 0 ? new Set(dynamicObjects) : null);

  root.updateWorldMatrix(true, true);

  const hasDynDescendant = new WeakMap();
  const markDynamic = (obj) => {
    let anyDyn = dynSet ? dynSet.has(obj) : false;
    const children = obj.children;
    for (let i = 0; i < children.length; i++) {
      if (markDynamic(children[i])) {
        anyDyn = true;
      }
    }
    hasDynDescendant.set(obj, anyDyn);
    return anyDyn;
  };
  markDynamic(root);

  let frozenCount = 0;
  const applyFreeze = (obj) => {
    const isSelfDyn = dynSet ? dynSet.has(obj) : false;
    const hasDynChild = hasDynDescendant.get(obj) === true;

    if (isSelfDyn) {
      obj.matrixAutoUpdate = true;
      obj.matrixWorldAutoUpdate = true;
    } else if (hasDynChild) {
      obj.matrixAutoUpdate = false;
      obj.matrixWorldAutoUpdate = true;
      frozenCount++;
    } else {
      obj.matrixAutoUpdate = false;
      obj.matrixWorldAutoUpdate = false;
      frozenCount++;
    }

    const children = obj.children;
    for (let i = 0; i < children.length; i++) {
      applyFreeze(children[i]);
    }
  };
  applyFreeze(root);
  return frozenCount;
}

const textureCache = new Map();
const materialCache = new Map();

/**
 * Crea o reutiliza una CanvasTexture procedural cacheada por clave unica.
 */
export function getCachedCanvasTexture(key, size, maxAniso, drawFn, repeatX = 1, repeatY = 1) {
  const fullKey = `${key}|${size}|${repeatX}|${repeatY}`;
  let tex = textureCache.get(fullKey);
  if (tex) return tex;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, size);

  tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(4, maxAniso || 1);
  tex.needsUpdate = true;
  textureCache.set(fullKey, tex);
  return tex;
}

/**
 * Materiales compartidos para vidrio estandar y modo eco/potato.
 */
export function getSharedGlassMaterials() {
  let glass = materialCache.get('shared_glass_std');
  let ecoGlass = materialCache.get('shared_glass_eco');
  if (!glass) {
    glass = new THREE.MeshPhysicalMaterial({
      color: 0xb2e6ff,
      roughness: 0.05,
      metalness: 0.08,
      ior: 1.52,
      reflectivity: 0.95,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.9,
      transparent: true,
      opacity: 0.33,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    materialCache.set('shared_glass_std', glass);
  }
  if (!ecoGlass) {
    ecoGlass = new THREE.MeshLambertMaterial({
      color: 0x86c4e6,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    materialCache.set('shared_glass_eco', ecoGlass);
  }
  return { glass, ecoGlass };
}

/**
 * Obtiene o crea un MeshStandardMaterial compartido e inmutable por clave.
 * Evita compilar y almacenar duplicados identicos entre edificios.
 */
export function getSharedStandardMaterial(key, props) {
  let mat = materialCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial(props);
    materialCache.set(key, mat);
  }
  return mat;
}
