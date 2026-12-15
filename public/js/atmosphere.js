import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const LIGHTING_PRESETS = {
  day: {
    label: 'Día',
    sunElevation: 48,
    sunAzimuth: 138,
    skyTop: 0x2f6cb0,
    skyHorizon: 0xa9d1e8,
    fogColor: 0x9fc8df,
    fogDensity: 0.00105,
    sunColor: 0xfff5e4,
    sunIntensity: 2.35,
    hemiSky: 0x8fc3ee,
    hemiGround: 0x616c56,
    hemiIntensity: 0.85,
    rimColor: 0x9ec5e6,
    rimIntensity: 0.45,
    envIntensity: 0.65,
    exposure: 1.05,
    cloudTint: 0xffffff,
  },
  sunset: {
    label: 'Atardecer',
    sunElevation: 11,
    sunAzimuth: 242,
    skyTop: 0x2a3b64,
    skyHorizon: 0xf29f6d,
    fogColor: 0xd78f6c,
    fogDensity: 0.00125,
    sunColor: 0xffb36c,
    sunIntensity: 2.25,
    hemiSky: 0x9a89b4,
    hemiGround: 0x5c473c,
    hemiIntensity: 0.72,
    rimColor: 0x7b92c8,
    rimIntensity: 0.5,
    envIntensity: 0.52,
    exposure: 1.02,
    cloudTint: 0xffcfb0,
  },
  dawn: {
    label: 'Amanecer',
    sunElevation: 16,
    sunAzimuth: 74,
    skyTop: 0x3b6396,
    skyHorizon: 0xf0c29e,
    fogColor: 0xd8bda6,
    fogDensity: 0.00135,
    sunColor: 0xffdfb8,
    sunIntensity: 2.05,
    hemiSky: 0x9bbce0,
    hemiGround: 0x5e584e,
    hemiIntensity: 0.78,
    rimColor: 0x89a8cf,
    rimIntensity: 0.42,
    envIntensity: 0.58,
    exposure: 1.0,
    cloudTint: 0xffe8d6,
  },
  overcast: {
    label: 'Nublado',
    sunElevation: 38,
    sunAzimuth: 165,
    skyTop: 0x62778b,
    skyHorizon: 0xb9c7d3,
    fogColor: 0xb0bec9,
    fogDensity: 0.00155,
    sunColor: 0xeaf0f6,
    sunIntensity: 1.35,
    hemiSky: 0xc0ced9,
    hemiGround: 0x5d645d,
    hemiIntensity: 1.05,
    rimColor: 0xb6c6d4,
    rimIntensity: 0.55,
    envIntensity: 0.72,
    exposure: 0.98,
    cloudTint: 0xdbe2e8,
  },
};

export function createSkyAndLighting(scene, renderer, isSoftwareGl) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const sunDir = new THREE.Vector3(0.4, 0.7, 0.5).normalize();
  const skyUniforms = {
    uSunDir: { value: sunDir.clone() },
    uSkyTop: { value: new THREE.Color(LIGHTING_PRESETS.day.skyTop) },
    uSkyHorizon: { value: new THREE.Color(LIGHTING_PRESETS.day.skyHorizon) },
    uSunColor: { value: new THREE.Color(LIGHTING_PRESETS.day.sunColor) },
    uCloudTint: { value: new THREE.Color(LIGHTING_PRESETS.day.cloudTint) },
    uTime: { value: 0 },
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

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uSkyHorizon, uSkyTop, pow(elev, 0.52));

        // Sun glow & crisp disc
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 12.0) * 0.24;
        col += uSunColor * pow(sunDot, 180.0) * 0.65;
        col += uSunColor * smoothstep(0.99935, 0.99975, sunDot) * 1.4;

        // High procedural cloud layer above horizon
        if (dir.y > 0.03) {
          vec2 cloudUv = dir.xz / (dir.y + 0.16) * 1.35 + vec2(uTime * 0.012, uTime * 0.007);
          float c = fbm(cloudUv);
          float cloudMask = smoothstep(0.49, 0.77, c) * smoothstep(0.03, 0.22, dir.y);
          vec3 cloudCol = mix(uCloudTint * 0.88, uCloudTint, smoothstep(0.45, 0.85, c));
          col = mix(col, cloudCol, cloudMask * 0.65);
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
  const shadowRes = isSoftwareGl ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 650;
  const d = 175;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight(
    LIGHTING_PRESETS.day.rimColor,
    LIGHTING_PRESETS.day.rimIntensity
  );
  scene.add(rimLight);

  function applyPreset(key) {
    const p = LIGHTING_PRESETS[key] || LIGHTING_PRESETS.day;
    const phi = THREE.MathUtils.degToRad(90 - p.sunElevation);
    const theta = THREE.MathUtils.degToRad(p.sunAzimuth);
    sunDir.setFromSphericalCoords(1, phi, theta).normalize();

    skyUniforms.uSunDir.value.copy(sunDir);
    skyUniforms.uSkyTop.value.setHex(p.skyTop);
    skyUniforms.uSkyHorizon.value.setHex(p.skyHorizon);
    skyUniforms.uSunColor.value.setHex(p.sunColor);
    skyUniforms.uCloudTint.value.setHex(p.cloudTint);

    fog.color.setHex(p.fogColor);
    fog.density = p.fogDensity;
    scene.background.setHex(p.skyHorizon);

    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = p.sunIntensity;

    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    rimLight.color.setHex(p.rimColor);
    rimLight.intensity = p.rimIntensity;
    rimLight.position.set(-sunDir.x * 300, Math.max(40, sunDir.y * 120), -sunDir.z * 300);

    scene.environmentIntensity = p.envIntensity;
    renderer.toneMappingExposure = p.exposure;
  }

  applyPreset('day');

  function updateAtmosphere(elapsed, playerPos) {
    skyUniforms.uTime.value = elapsed;
    skyDome.position.set(playerPos.x, 0, playerPos.z);

    // Snap shadow frustum center to 2m grid to avoid shadow shimmer during movement
    const sx = Math.round(playerPos.x * 0.5) * 2;
    const sz = Math.round(playerPos.z * 0.5) * 2;
    const sy = THREE.MathUtils.clamp(playerPos.y, 0, 120);
    sunLight.target.position.set(sx, sy, sz);
    sunLight.position.set(
      sx + sunDir.x * 280,
      sy + sunDir.y * 280,
      sz + sunDir.z * 280
    );
  }

  return {
    applyPreset,
    updateAtmosphere,
  };
}
