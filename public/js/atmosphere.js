import * as THREE from 'three';

export const LIGHTING_PRESETS = {
  day: {
    label: 'Día',
    sunElevation: 34,
    sunAzimuth: 132,
    skyTop: 0x1552a8,
    skyHorizon: 0xa3d1eb,
    fogColor: 0xa3cde6,
    fogDensity: 0.00050,
    sunColor: 0xfff4e0,
    sunIntensity: 3.45,
    hemiSky: 0x76b4ed,
    hemiGround: 0x4b593c,
    hemiIntensity: 0.56,
    rimColor: 0x7db2eb,
    rimIntensity: 0.22,
    envIntensity: 0.40,
    exposure: 1.07,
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
  const envTex = createOutdoorEnvTexture(renderer);
  scene.environment = envTex;

  const sunDir = new THREE.Vector3(0.4, 0.7, 0.5).normalize();
  const skyUniforms = {
    uSunDir: { value: sunDir.clone() },
    uSkyTop: { value: new THREE.Color(LIGHTING_PRESETS.day.skyTop) },
    uSkyHorizon: { value: new THREE.Color(LIGHTING_PRESETS.day.skyHorizon) },
    uSunColor: { value: new THREE.Color(LIGHTING_PRESETS.day.sunColor) },
    uCloudTint: { value: new THREE.Color(LIGHTING_PRESETS.day.cloudTint) },
    uTime: { value: 0 },
    uNightFactor: { value: 0 },
    uSkyClouds: { value: 1.0 },
    uSkyQuality: { value: 1.0 },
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
      uniform float uSkyClouds;
      uniform float uSkyQuality;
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

      float fbmUltra(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 6; i++) {
          v += a * noise(p);
          p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.04;
          a *= 0.49;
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
        vec3 sDir = normalize(uSunDir);
        float elev = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uSkyHorizon, uSkyTop, pow(elev, 0.52));

        float sunDot = max(dot(dir, sDir), 0.0);
        // Ultra Mie horizon warmth around the sun
        if (uSkyQuality > 1.5) {
          float horizonBand = pow(1.0 - elev, 3.0);
          col += uSunColor * pow(sunDot, 3.0) * horizonBand * (0.28 * (1.0 - uNightFactor));
        }

        // Twinkling procedural starfield & Milky Way band at dusk/night
        if (uNightFactor > 0.05 && dir.y > 0.01) {
          vec2 starUv = vec2(atan(dir.z, dir.x) / 6.28318 + 0.5, asin(clamp(dir.y, 0.0, 1.0)) / 1.57079);
          float stars = starLayer(starUv, 140.0) * 0.9 + starLayer(starUv + 0.37, 240.0) * 0.55;
          float horizonFade = smoothstep(0.02, 0.24, dir.y);
          if (uSkyQuality > 1.5) {
            float mwPlane = abs(dir.y * 0.65 + dir.x * 0.55 - dir.z * 0.52);
            float mwBand = exp(-mwPlane * mwPlane * 16.0);
            float mwDust = fbm(starUv * vec2(12.0, 6.0) + 1.3);
            col += vec3(0.10, 0.16, 0.30) * mwBand * mwDust * horizonFade * smoothstep(0.3, 0.95, uNightFactor);
            stars += starLayer(starUv + 0.19, 360.0) * 0.55;
          }
          col += vec3(0.88, 0.93, 1.0) * stars * horizonFade * smoothstep(0.15, 0.9, uNightFactor);
        }

        // Sun or Moon glow & disc
        float haloPow = mix(12.0, 26.0, uNightFactor);
        col += uSunColor * pow(sunDot, haloPow) * mix(0.24, 0.18, uNightFactor);
        col += uSunColor * pow(sunDot, 180.0) * mix(0.65, 0.42, uNightFactor);
        float discEdge = mix(0.99935, 0.99915, uNightFactor);
        col += mix(uSunColor, vec3(0.92, 0.96, 1.0), uNightFactor) * smoothstep(discEdge, discEdge + 0.00038, sunDot) * mix(1.4, 1.8, uNightFactor);

        // High procedural cloud layer above horizon (skipped in ice-cold mode)
        if (uSkyClouds > 0.5 && dir.y > 0.03) {
          vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.35 + vec2(uTime * 0.012, uTime * 0.007);
          if (uSkyQuality > 1.5) {
            float c = fbmUltra(cloudUv);
            float cLit = fbmUltra(cloudUv + sDir.xz * 0.16);
            float cloudMask = smoothstep(0.46, 0.78, c) * smoothstep(0.03, 0.24, dir.y);
            float selfShadow = clamp(0.55 + (c - cLit) * 2.4, 0.25, 1.15);
            float silverLining = pow(sunDot, 6.0) * (1.0 - smoothstep(0.50, 0.85, c)) * 0.55;
            vec3 shadeCol = mix(uSkyTop * 0.55, uCloudTint * 0.72, 0.65);
            vec3 litCol = uCloudTint * selfShadow + uSunColor * silverLining;
            vec3 cloudCol = mix(shadeCol, litCol, smoothstep(0.44, 0.82, c));
            col = mix(col, cloudCol, cloudMask * mix(0.76, 0.52, uNightFactor));
          } else {
            float c = fbm(cloudUv);
            float cloudMask = smoothstep(0.49, 0.77, c) * smoothstep(0.03, 0.22, dir.y);
            vec3 cloudCol = mix(uCloudTint * 0.88, uCloudTint, smoothstep(0.45, 0.85, c));
            col = mix(col, cloudCol, cloudMask * mix(0.65, 0.45, uNightFactor));
          }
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
  hemiLight.matrixAutoUpdate = false;
  hemiLight.updateMatrix();
  hemiLight.matrixWorldAutoUpdate = false;
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(
    LIGHTING_PRESETS.day.sunColor,
    LIGHTING_PRESETS.day.sunIntensity
  );
  sunLight.castShadow = true;
  const shadowRes = 1024;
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
  rimLight.matrixAutoUpdate = false;
  rimLight.matrixWorldAutoUpdate = false;
  scene.add(rimLight);

  let currentNightFactor = 0;
  let currentPresetKey = 'day';
  let currentWeather = 'clear';
  let fogScale = 1.0;
  let envIntensityScale = 1.0;
  let shadowSnapStep = 2;
  let shadowSmartDirty = true;
  let lastSx = NaN;
  let lastSy = NaN;
  let lastSz = NaN;

  const tmpColA = new THREE.Color();
  const tmpColB = new THREE.Color();

  function refreshAppearance() {
    const p = LIGHTING_PRESETS[currentPresetKey] || LIGHTING_PRESETS.day;
    const isNight = (p.nightFactor || 0) > 0.5;
    const isTwilight = (p.nightFactor || 0) > 0.1 && !isNight;

    skyUniforms.uSkyTop.value.setHex(p.skyTop);
    skyUniforms.uSkyHorizon.value.setHex(p.skyHorizon);
    skyUniforms.uSunColor.value.setHex(p.sunColor);
    skyUniforms.uCloudTint.value.setHex(p.cloudTint);
    fog.color.setHex(p.fogColor);
    scene.background.setHex(p.skyHorizon);

    let sunIntensity = p.sunIntensity;
    let hemiIntensity = p.hemiIntensity;
    let rimIntensity = p.rimIntensity;
    let fogDensity = p.fogDensity * fogScale;
    let envIntensity = p.envIntensity * envIntensityScale;
    let exposure = p.exposure;
    let hemiSkyHex = p.hemiSky;

    if (currentWeather === 'rain') {
      const topTarget = isNight ? 0x050912 : isTwilight ? 0x202c3b : 0x2e3d4c;
      const horTarget = isNight ? 0x0a1220 : isTwilight ? 0x455363 : 0x5d6f80;
      const fogTarget = isNight ? 0x08101c : isTwilight ? 0x414e5e : 0x58697a;
      const cloudTarget = isNight ? 0x0b1424 : 0x526273;

      skyUniforms.uSkyTop.value.lerp(tmpColA.setHex(topTarget), 0.72);
      skyUniforms.uSkyHorizon.value.lerp(tmpColA.setHex(horTarget), 0.76);
      skyUniforms.uCloudTint.value.lerp(tmpColA.setHex(cloudTarget), 0.8);
      fog.color.lerp(tmpColA.setHex(fogTarget), 0.78);
      scene.background.copy(skyUniforms.uSkyHorizon.value);

      sunIntensity *= 0.34;
      hemiIntensity *= isNight ? 1.08 : 1.32;
      rimIntensity *= 0.7;
      fogDensity *= 1.55;
      envIntensity *= 0.65;
      exposure *= 0.92;
      hemiSkyHex = tmpColB.setHex(p.hemiSky).lerp(tmpColA.setHex(isNight ? 0x101c2e : 0x738699), 0.65).getHex();
    } else if (currentWeather === 'snow') {
      const topTarget = isNight ? 0x0a1322 : isTwilight ? 0x495a73 : 0x71889e;
      const horTarget = isNight ? 0x152236 : isTwilight ? 0x8799ad : 0xc0cfdc;
      const fogTarget = isNight ? 0x121e30 : isTwilight ? 0x8395a8 : 0xbbcad6;
      const cloudTarget = isNight ? 0x1a283d : 0xdde7f0;

      skyUniforms.uSkyTop.value.lerp(tmpColA.setHex(topTarget), 0.68);
      skyUniforms.uSkyHorizon.value.lerp(tmpColA.setHex(horTarget), 0.74);
      skyUniforms.uCloudTint.value.lerp(tmpColA.setHex(cloudTarget), 0.82);
      fog.color.lerp(tmpColA.setHex(fogTarget), 0.78);
      scene.background.copy(skyUniforms.uSkyHorizon.value);

      sunIntensity *= 0.52;
      hemiIntensity *= isNight ? 1.18 : 1.42;
      rimIntensity *= 0.85;
      fogDensity *= 1.75;
      envIntensity *= 0.85;
      exposure *= 0.97;
      hemiSkyHex = tmpColB.setHex(p.hemiSky).lerp(tmpColA.setHex(isNight ? 0x1b2b42 : 0xb8cade), 0.65).getHex();
    }

    fog.density = fogDensity;
    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = sunIntensity;

    hemiLight.color.setHex(hemiSkyHex);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = hemiIntensity;

    rimLight.color.setHex(p.rimColor);
    rimLight.intensity = rimIntensity;

    scene.environmentIntensity = envIntensity;
    renderer.toneMappingExposure = exposure;
  }

  function applyPreset(key) {
    currentPresetKey = key || 'day';
    const p = LIGHTING_PRESETS[currentPresetKey] || LIGHTING_PRESETS.day;
    const phi = THREE.MathUtils.degToRad(90 - p.sunElevation);
    const theta = THREE.MathUtils.degToRad(p.sunAzimuth);
    sunDir.setFromSphericalCoords(1, phi, theta).normalize();

    currentNightFactor = p.nightFactor || 0;
    skyUniforms.uSunDir.value.copy(sunDir);
    skyUniforms.uNightFactor.value = currentNightFactor;
    rimLight.position.set(-sunDir.x * 300, Math.max(40, sunDir.y * 120), -sunDir.z * 300);
    rimLight.updateMatrix();
    rimLight.updateMatrixWorld(true);

    refreshAppearance();
    shadowSmartDirty = true;
  }

  function setWeather(mode) {
    currentWeather = mode === 'rain' || mode === 'snow' ? mode : 'clear';
    refreshAppearance();
    shadowSmartDirty = true;
  }

  function setQuality({
    shadows = true,
    shadowRes = 1024,
    shadowDist = 95,
    shadowSnapStep: nextSnapStep = 2,
    farClip = 1800,
    fogScale: nextFogScale = 1.0,
    envIntensityScale: nextEnvScale = 1.0,
    skyClouds = true,
    skyQuality = 1,
  }) {
    fogScale = nextFogScale;
    envIntensityScale = nextEnvScale;
    shadowSnapStep = Math.max(2, nextSnapStep);
    skyUniforms.uSkyClouds.value = skyClouds ? 1.0 : 0.0;
    skyUniforms.uSkyQuality.value = skyQuality;

    scene.environment = envIntensityScale > 0.01 ? envTex : null;
    refreshAppearance();

    const skyScale = Math.max(0.05, (farClip * 0.82) / 2900);
    skyDome.scale.setScalar(skyScale);

    sunLight.castShadow = Boolean(shadows);
    if (shadows) {
      const maxTex = renderer.capabilities.maxTextureSize || 2048;
      const targetRes = isSoftwareGl ? Math.min(shadowRes, 1024) : Math.min(shadowRes, maxTex);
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

  let lastSkyX = NaN;
  let lastSkyY = NaN;
  let lastSkyZ = NaN;

  function updateAtmosphere(elapsed, playerPos) {
    skyUniforms.uTime.value = elapsed;
    const dxSky = playerPos.x - lastSkyX;
    const dySky = playerPos.y - lastSkyY;
    const dzSky = playerPos.z - lastSkyZ;
    if (!(dxSky * dxSky + dySky * dySky + dzSky * dzSky <= 0.01)) {
      lastSkyX = playerPos.x;
      lastSkyY = playerPos.y;
      lastSkyZ = playerPos.z;
      skyDome.position.copy(playerPos);
    }

    // Snap shadow frustum center to grid to avoid shadow shimmer and redundant shadow re-renders
    const invStep = 1 / shadowSnapStep;
    const sx = Math.round(playerPos.x * invStep) * shadowSnapStep;
    const sz = Math.round(playerPos.z * invStep) * shadowSnapStep;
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
    setWeather,
    setQuality,
    markShadowsDirty: () => {
      shadowSmartDirty = true;
    },
    updateAtmosphere,
    getNightFactor: () => currentNightFactor,
    getSunDir: () => sunDir,
  };
}
