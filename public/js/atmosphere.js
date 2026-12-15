import * as THREE from 'three';

export const LIGHTING_PRESETS = {
  day: {
    label: 'Día',
    sunElevation: 32,
    sunAzimuth: 132,
    skyTop: 0x1b57a6,
    skyHorizon: 0x99cbe8,
    fogColor: 0x9ecae4,
    fogDensity: 0.00055,
    sunColor: 0xfff5e3,
    sunIntensity: 3.55,
    hemiSky: 0x70afea,
    hemiGround: 0x3b4432,
    hemiIntensity: 0.48,
    rimColor: 0x7cb0e8,
    rimIntensity: 0.18,
    envIntensity: 0.34,
    exposure: 1.08,
    cloudTint: 0xffffff,
    nightFactor: 0.0,
  },
  sunset: {
    label: 'Atardecer',
    sunElevation: 10,
    sunAzimuth: 242,
    skyTop: 0x263760,
    skyHorizon: 0xf29a63,
    fogColor: 0xd48b66,
    fogDensity: 0.00085,
    sunColor: 0xffa657,
    sunIntensity: 3.15,
    hemiSky: 0x6f689c,
    hemiGround: 0x3a2a24,
    hemiIntensity: 0.42,
    rimColor: 0x5d76b5,
    rimIntensity: 0.22,
    envIntensity: 0.26,
    exposure: 1.05,
    cloudTint: 0xffcfb0,
    nightFactor: 0.38,
  },
  dawn: {
    label: 'Amanecer',
    sunElevation: 15,
    sunAzimuth: 74,
    skyTop: 0x355e94,
    skyHorizon: 0xf0be96,
    fogColor: 0xd6b89e,
    fogDensity: 0.00095,
    sunColor: 0xffd5a6,
    sunIntensity: 2.85,
    hemiSky: 0x7ea8d9,
    hemiGround: 0x3e3b34,
    hemiIntensity: 0.46,
    rimColor: 0x7296c4,
    rimIntensity: 0.20,
    envIntensity: 0.28,
    exposure: 1.04,
    cloudTint: 0xffe8d6,
    nightFactor: 0.0,
  },
  overcast: {
    label: 'Nublado',
    sunElevation: 38,
    sunAzimuth: 165,
    skyTop: 0x5e7388,
    skyHorizon: 0xb7c6d3,
    fogColor: 0xaebdc8,
    fogDensity: 0.00105,
    sunColor: 0xebf1f7,
    sunIntensity: 1.45,
    hemiSky: 0xb8c7d4,
    hemiGround: 0x4b524a,
    hemiIntensity: 0.82,
    rimColor: 0xa9bac9,
    rimIntensity: 0.35,
    envIntensity: 0.36,
    exposure: 1.02,
    cloudTint: 0xdbe2e8,
    nightFactor: 0.0,
  },
  night: {
    label: 'Noche',
    sunElevation: 32,
    sunAzimuth: 215,
    skyTop: 0x01030a,
    skyHorizon: 0x040a16,
    fogColor: 0x030812,
    fogDensity: 0.00145,
    sunColor: 0x90b0e6,
    sunIntensity: 0.24,
    hemiSky: 0x0b162a,
    hemiGround: 0x03050a,
    hemiIntensity: 0.13,
    rimColor: 0x101c33,
    rimIntensity: 0.08,
    envIntensity: 0.06,
    exposure: 0.96,
    cloudTint: 0x0f1a2d,
    nightFactor: 1.0,
  },
};

function createOutdoorEnvTexture(renderer) {
  const envScene = new THREE.Scene();
  const envGeo = new THREE.SphereGeometry(20, 24, 16);
  const envMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 zenith = vec3(0.16, 0.42, 0.82);
        vec3 horizon = vec3(0.68, 0.84, 0.96);
        vec3 ground = vec3(0.16, 0.20, 0.12);
        vec3 col = d.y >= 0.0
          ? mix(horizon, zenith, pow(d.y, 0.55))
          : mix(horizon * 0.55, ground, smoothstep(0.0, -0.45, d.y));
        vec3 sunDir = normalize(vec3(0.62, 0.53, -0.57));
        float sd = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.92, 0.78) * (pow(sd, 16.0) * 0.45 + pow(sd, 128.0) * 2.2);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const envDome = new THREE.Mesh(envGeo, envMat);
  envScene.add(envDome);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(envScene, 0.035).texture;
  pmrem.dispose();
  envGeo.dispose();
  envMat.dispose();
  return envTex;
}

export function createSkyAndLighting(scene, renderer, isSoftwareGl) {
  scene.environment = createOutdoorEnvTexture(renderer);

  const sunDir = new THREE.Vector3(0.4, 0.7, 0.5).normalize();
  const skyUniforms = {
    uSunDir: { value: sunDir.clone() },
    uSkyTop: { value: new THREE.Color(LIGHTING_PRESETS.day.skyTop) },
    uSkyHorizon: { value: new THREE.Color(LIGHTING_PRESETS.day.skyHorizon) },
    uSunColor: { value: new THREE.Color(LIGHTING_PRESETS.day.sunColor) },
    uCloudTint: { value: new THREE.Color(LIGHTING_PRESETS.day.cloudTint) },
    uTime: { value: 0 },
    uNightFactor: { value: 0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = position;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uCloudTint;
      uniform float uTime;
      uniform float uNightFactor;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.02;
          a *= 0.5;
        }
        return v;
      }

      float starLayer(vec2 uv, float scale) {
        vec2 gv = fract(uv * scale) - 0.5;
        vec2 id = floor(uv * scale);
        float rnd = hash(id);
        if (rnd < 0.84) return 0.0;
        vec2 offset = vec2(hash(id + 13.7) - 0.5, hash(id + 41.3) - 0.5) * 0.58;
        float d = length(gv - offset);
        float twinkle = 0.65 + 0.35 * sin(uTime * (1.8 + rnd * 3.0) + rnd * 40.0);
        return smoothstep(0.11, 0.0, d) * twinkle * ((rnd - 0.84) / 0.16);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uSkyHorizon, uSkyTop, pow(elev, 0.52));

        // Twinkling procedural starfield at dusk/night
        if (uNightFactor > 0.05 && dir.y > 0.01) {
          vec2 starUv = vec2(atan(dir.z, dir.x) / 6.28318 + 0.5, asin(clamp(dir.y, 0.0, 1.0)) / 1.57079);
          float stars = starLayer(starUv, 140.0) * 0.9 + starLayer(starUv + 0.37, 240.0) * 0.55;
          float horizonFade = smoothstep(0.02, 0.24, dir.y);
          col += vec3(0.88, 0.93, 1.0) * stars * horizonFade * smoothstep(0.15, 0.9, uNightFactor);
        }

        // Sun or Moon glow & disc
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float haloPow = mix(12.0, 26.0, uNightFactor);
        col += uSunColor * pow(sunDot, haloPow) * mix(0.24, 0.18, uNightFactor);
        col += uSunColor * pow(sunDot, 180.0) * mix(0.65, 0.42, uNightFactor);
        float discEdge = mix(0.99935, 0.99915, uNightFactor);
        col += mix(uSunColor, vec3(0.92, 0.96, 1.0), uNightFactor) * smoothstep(discEdge, discEdge + 0.00038, sunDot) * mix(1.4, 1.8, uNightFactor);

        // High procedural cloud layer above horizon
        if (dir.y > 0.03) {
          vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.35 + vec2(uTime * 0.012, uTime * 0.007);
          float c = fbm(cloudUv);
          float cloudMask = smoothstep(0.49, 0.77, c) * smoothstep(0.03, 0.22, dir.y);
          vec3 cloudCol = mix(uCloudTint * 0.88, uCloudTint, smoothstep(0.45, 0.85, c));
          col = mix(col, cloudCol, cloudMask * mix(0.65, 0.45, uNightFactor));
        }

        // Below-horizon fade to match sea fog seamlessly
        if (dir.y < 0.0) {
          col = mix(uSkyHorizon, uSkyHorizon * 0.72, clamp(-dir.y * 4.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(2900, 32, 20), skyMat);
  skyDome.name = 'Atmospheric Sky';
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  const fog = new THREE.FogExp2(LIGHTING_PRESETS.day.fogColor, LIGHTING_PRESETS.day.fogDensity);
  scene.fog = fog;
  scene.background = new THREE.Color(LIGHTING_PRESETS.day.skyHorizon);

  const hemiLight = new THREE.HemisphereLight(
    LIGHTING_PRESETS.day.hemiSky,
    LIGHTING_PRESETS.day.hemiGround,
    LIGHTING_PRESETS.day.hemiIntensity
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(
    LIGHTING_PRESETS.day.sunColor,
    LIGHTING_PRESETS.day.sunIntensity
  );
  sunLight.castShadow = true;
  const shadowRes = isSoftwareGl ? 1536 : 2048;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 520;
  const d = 115;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0003;
  sunLight.shadow.normalBias = 0.018;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight(
    LIGHTING_PRESETS.day.rimColor,
    LIGHTING_PRESETS.day.rimIntensity
  );
  scene.add(rimLight);

  let currentNightFactor = 0;
  let currentPresetKey = 'day';
  let fogScale = 1.0;
  let envIntensityScale = 1.0;
  let shadowSmartDirty = true;
  let lastSx = NaN;
  let lastSy = NaN;
  let lastSz = NaN;

  function applyPreset(key) {
    currentPresetKey = key || 'day';
    const p = LIGHTING_PRESETS[currentPresetKey] || LIGHTING_PRESETS.day;
    const phi = THREE.MathUtils.degToRad(90 - p.sunElevation);
    const theta = THREE.MathUtils.degToRad(p.sunAzimuth);
    sunDir.setFromSphericalCoords(1, phi, theta).normalize();

    currentNightFactor = p.nightFactor || 0;
    skyUniforms.uSunDir.value.copy(sunDir);
    skyUniforms.uSkyTop.value.setHex(p.skyTop);
    skyUniforms.uSkyHorizon.value.setHex(p.skyHorizon);
    skyUniforms.uSunColor.value.setHex(p.sunColor);
    skyUniforms.uCloudTint.value.setHex(p.cloudTint);
    skyUniforms.uNightFactor.value = currentNightFactor;

    fog.color.setHex(p.fogColor);
    fog.density = p.fogDensity * fogScale;
    scene.background.setHex(p.skyHorizon);

    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = p.sunIntensity;

    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    rimLight.color.setHex(p.rimColor);
    rimLight.intensity = p.rimIntensity;
    rimLight.position.set(-sunDir.x * 300, Math.max(40, sunDir.y * 120), -sunDir.z * 300);

    scene.environmentIntensity = p.envIntensity * envIntensityScale;
    renderer.toneMappingExposure = p.exposure;
    shadowSmartDirty = true;
  }

  function setQuality({
    shadows = true,
    shadowRes = 1024,
    shadowDist = 95,
    farClip = 1800,
    fogScale: nextFogScale = 1.0,
    envIntensityScale: nextEnvScale = 1.0,
  }) {
    fogScale = nextFogScale;
    envIntensityScale = nextEnvScale;

    const p = LIGHTING_PRESETS[currentPresetKey] || LIGHTING_PRESETS.day;
    fog.density = p.fogDensity * fogScale;
    scene.environmentIntensity = p.envIntensity * envIntensityScale;

    const skyScale = Math.max(0.22, (farClip * 0.85) / 2900);
    skyDome.scale.setScalar(skyScale);

    sunLight.castShadow = Boolean(shadows);
    if (shadows) {
      const targetRes = isSoftwareGl ? Math.min(shadowRes, 1024) : shadowRes;
      if (sunLight.shadow.mapSize.x !== targetRes) {
        sunLight.shadow.mapSize.set(targetRes, targetRes);
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
      if (sunLight.shadow.camera.right !== shadowDist) {
        sunLight.shadow.camera.left = -shadowDist;
        sunLight.shadow.camera.right = shadowDist;
        sunLight.shadow.camera.top = shadowDist;
        sunLight.shadow.camera.bottom = -shadowDist;
        sunLight.shadow.camera.updateProjectionMatrix();
      }
    }
    shadowSmartDirty = true;
  }

  applyPreset('day');

  function updateAtmosphere(elapsed, playerPos) {
    skyUniforms.uTime.value = elapsed;
    skyDome.position.set(playerPos.x, 0, playerPos.z);

    // Snap shadow frustum center to 2m grid to avoid shadow shimmer during movement
    const sx = Math.round(playerPos.x * 0.5) * 2;
    const sz = Math.round(playerPos.z * 0.5) * 2;
    const sy = Math.round(THREE.MathUtils.clamp(playerPos.y, 0, 120) * 0.5) * 2;

    const moved = sx !== lastSx || sy !== lastSy || sz !== lastSz;
    if (moved) {
      lastSx = sx;
      lastSy = sy;
      lastSz = sz;
      sunLight.target.position.set(sx, sy, sz);
      sunLight.target.updateMatrixWorld();
      sunLight.position.set(
        sx + sunDir.x * 240,
        sy + sunDir.y * 240,
        sz + sunDir.z * 240
      );
      shadowSmartDirty = true;
    }

    const needsShadowRefresh = shadowSmartDirty;
    shadowSmartDirty = false;
    return needsShadowRefresh;
  }

  return {
    applyPreset,
    setQuality,
    markShadowsDirty: () => {
      shadowSmartDirty = true;
    },
    updateAtmosphere,
    getNightFactor: () => currentNightFactor,
  };
}
