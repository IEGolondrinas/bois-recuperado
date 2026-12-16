import * as THREE from 'three';

export const WEATHER_MODES = {
  clear: 'Despejado',
  rain: 'Lluvia',
  snow: 'Nieve',
};

function makeSeededRand(seed = 51509) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Crossed dual-plane geometry so rain streaks stay crisp from every horizontal camera angle
function createRainStreakGeometry() {
  const halfW = 0.015;
  const h = 1.0;
  const positions = new Float32Array([
    // Plane A (XY)
    -halfW, 0, 0,
     halfW, 0, 0,
     halfW, h, 0,
    -halfW, h, 0,
    // Plane B (ZY)
    0, 0, -halfW,
    0, 0,  halfW,
    0, h,  halfW,
    0, h, -halfW,
  ]);
  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
  ]);
  const indices = new Uint16Array([
    0, 1, 2, 0, 2, 3,
    4, 5, 6, 4, 6, 7,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

export function createWeatherSystem(scene, renderer, groundAt = null, waterLevel = 2.0, sampleSurfaceAt = null) {
  const weatherGroup = new THREE.Group();
  weatherGroup.name = 'BoisCounty Weather';
  scene.add(weatherGroup);

  const rand = makeSeededRand(88213);

  // =========================================================================
  // 1. GPU-WRAPPED RAIN STREAKS (zero per-particle CPU work)
  // =========================================================================
  const MAX_RAIN = 3600;
  const RAIN_BOX = new THREE.Vector3(64, 34, 64);

  const baseRainGeo = createRainStreakGeometry();
  const rainGeo = new THREE.InstancedBufferGeometry();
  rainGeo.index = baseRainGeo.index;
  rainGeo.attributes.position = baseRainGeo.attributes.position;
  rainGeo.attributes.uv = baseRainGeo.attributes.uv;

  const rainOffsets = new Float32Array(MAX_RAIN * 3);
  const rainSeeds = new Float32Array(MAX_RAIN * 3); // x: speedScale, y: phase, z: lengthScale
  for (let i = 0; i < MAX_RAIN; i++) {
    rainOffsets[i * 3] = rand() * RAIN_BOX.x;
    rainOffsets[i * 3 + 1] = rand() * RAIN_BOX.y;
    rainOffsets[i * 3 + 2] = rand() * RAIN_BOX.z;
    rainSeeds[i * 3] = 0.8 + rand() * 0.45;
    rainSeeds[i * 3 + 1] = rand() * 50.0;
    rainSeeds[i * 3 + 2] = 0.72 + rand() * 0.55;
  }
  rainGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(rainOffsets, 3));
  rainGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(rainSeeds, 3));
  rainGeo.instanceCount = MAX_RAIN;

  const rainUniforms = {
    uTime: { value: 0 },
    uPlayerPos: { value: new THREE.Vector3() },
    uNightFactor: { value: 0 },
    uWaterLevel: { value: waterLevel },
    uBox: { value: RAIN_BOX },
  };

  const rainMat = new THREE.ShaderMaterial({
    uniforms: rainUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 aOffset;
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec3 uPlayerPos;
      uniform float uWaterLevel;
      uniform vec3 uBox;
      varying vec2 vUv;
      varying float vAlpha;

      void main() {
        vUv = uv;
        float speed = 28.0 * aSeed.x;
        vec3 windDir = vec3(3.4, -speed, 1.5);
        vec3 moving = aOffset + windDir * (uTime + aSeed.y);

        vec3 rel = mod(moving - uPlayerPos + uBox * 0.5, uBox) - uBox * 0.5;
        vec3 centerWorld = uPlayerPos + rel;

        // Slant streak along fall velocity
        float streakLen = 1.05 * aSeed.z;
        vec3 slant = normalize(-windDir) * streakLen;
        vec3 localOffset = vec3(position.x, 0.0, position.z) + slant * position.y;
        vec3 worldPos = centerWorld + localOffset;

        float distXZ = length(rel.xz);
        float edgeFade = (1.0 - smoothstep(20.0, 31.5, distXZ))
                       * (1.0 - smoothstep(10.0, 16.8, abs(rel.y)));
        float camDist = length(worldPos - cameraPosition);
        float nearFade = smoothstep(0.65, 2.3, camDist);
        float waterClip = smoothstep(uWaterLevel - 0.15, uWaterLevel + 0.55, worldPos.y);

        vAlpha = edgeFade * nearFade * waterClip * 0.52;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uNightFactor;
      varying vec2 vUv;
      varying float vAlpha;

      void main() {
        if (vAlpha <= 0.005) discard;
        float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float along = sin(vUv.y * 3.14159265);
        float alpha = across * along * vAlpha;
        if (alpha <= 0.005) discard;

        vec3 dayCol = vec3(0.76, 0.86, 0.96);
        vec3 nightCol = vec3(0.45, 0.58, 0.76);
        vec3 col = mix(dayCol, nightCol, uNightFactor);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const rainMesh = new THREE.Mesh(rainGeo, rainMat);
  rainMesh.name = 'Rain Streaks';
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  weatherGroup.add(rainMesh);

  // =========================================================================
  // 2. GROUND & WATER RAINDROP SPLASH RIPPLES (ultra / balanced only)
  // =========================================================================
  const MAX_SPLASHES = 220;
  const SPLASH_RADIUS = 28;
  const baseSplashGeo = new THREE.PlaneGeometry(0.65, 0.65);
  baseSplashGeo.rotateX(-Math.PI / 2);

  const splashGeo = new THREE.InstancedBufferGeometry();
  splashGeo.index = baseSplashGeo.index;
  splashGeo.attributes.position = baseSplashGeo.attributes.position;
  splashGeo.attributes.uv = baseSplashGeo.attributes.uv;

  const splashPos = new Float32Array(MAX_SPLASHES * 3);
  const splashLife = new Float32Array(MAX_SPLASHES * 2); // x: phase, y: speed
  const splashCycle = new Int32Array(MAX_SPLASHES);
  splashCycle.fill(-1);

  for (let i = 0; i < MAX_SPLASHES; i++) {
    splashPos[i * 3] = (rand() - 0.5) * SPLASH_RADIUS * 2;
    splashPos[i * 3 + 1] = waterLevel + 0.04;
    splashPos[i * 3 + 2] = (rand() - 0.5) * SPLASH_RADIUS * 2;
    splashLife[i * 2] = rand();
    splashLife[i * 2 + 1] = 1.9 + rand() * 1.4;
  }
  const splashPosAttr = new THREE.InstancedBufferAttribute(splashPos, 3);
  splashPosAttr.setUsage(THREE.DynamicDrawUsage);
  splashGeo.setAttribute('aWorldPos', splashPosAttr);
  splashGeo.setAttribute('aLife', new THREE.InstancedBufferAttribute(splashLife, 2));
  splashGeo.instanceCount = MAX_SPLASHES;

  const splashUniforms = {
    uTime: { value: 0 },
    uNightFactor: { value: 0 },
  };

  const splashMat = new THREE.ShaderMaterial({
    uniforms: splashUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 aWorldPos;
      attribute vec2 aLife;
      uniform float uTime;
      varying vec2 vUv;
      varying float vProgress;
      varying float vDistFade;

      void main() {
        vUv = uv;
        float t = fract(uTime * aLife.y + aLife.x);
        vProgress = t;
        float scale = mix(0.25, 1.35, t);
        vec3 wp = aWorldPos + position * scale;
        float dist = length(aWorldPos.xz - cameraPosition.xz);
        vDistFade = 1.0 - smoothstep(16.0, 27.5, dist);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uNightFactor;
      varying vec2 vUv;
      varying float vProgress;
      varying float vDistFade;

      void main() {
        float d = length(vUv - vec2(0.5)) * 2.0;
        float radius = mix(0.22, 0.92, vProgress);
        float ring = smoothstep(0.14, 0.0, abs(d - radius));
        float fade = (1.0 - vProgress) * vDistFade * 0.42;
        float alpha = ring * fade;
        if (alpha <= 0.005) discard;

        vec3 dayCol = vec3(0.84, 0.92, 1.0);
        vec3 nightCol = vec3(0.52, 0.66, 0.84);
        gl_FragColor = vec4(mix(dayCol, nightCol, uNightFactor), alpha);
      }
    `,
  });

  const splashMesh = new THREE.Mesh(splashGeo, splashMat);
  splashMesh.name = 'Rain Splashes';
  splashMesh.frustumCulled = false;
  splashMesh.visible = false;
  weatherGroup.add(splashMesh);

  // =========================================================================
  // 3. GPU-WRAPPED SNOWFLAKES (zero per-particle CPU work)
  // =========================================================================
  const MAX_SNOW = 3000;
  const SNOW_BOX = new THREE.Vector3(68, 30, 68);

  const snowPos = new Float32Array(MAX_SNOW * 3);
  const snowSeeds = new Float32Array(MAX_SNOW * 3); // x: fallSpeed, y: phase, z: size
  for (let i = 0; i < MAX_SNOW; i++) {
    snowPos[i * 3] = rand() * SNOW_BOX.x;
    snowPos[i * 3 + 1] = rand() * SNOW_BOX.y;
    snowPos[i * 3 + 2] = rand() * SNOW_BOX.z;
    snowSeeds[i * 3] = 2.1 + rand() * 1.65;
    snowSeeds[i * 3 + 1] = rand() * 62.8318;
    snowSeeds[i * 3 + 2] = 0.65 + rand() * 0.85;
  }

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeeds, 3));
  snowGeo.setDrawRange(0, MAX_SNOW);

  const snowUniforms = {
    uTime: { value: 0 },
    uPlayerPos: { value: new THREE.Vector3() },
    uNightFactor: { value: 0 },
    uPixelRatio: { value: 1 },
    uWaterLevel: { value: waterLevel },
    uBox: { value: SNOW_BOX },
  };

  const snowMat = new THREE.ShaderMaterial({
    uniforms: snowUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec3 uPlayerPos;
      uniform float uPixelRatio;
      uniform float uWaterLevel;
      uniform vec3 uBox;
      varying float vAlpha;

      void main() {
        float phase = aSeed.y;
        vec3 drift = vec3(
          uTime * 1.15 + sin(uTime * 0.85 + phase) * 1.65,
          -uTime * aSeed.x,
          uTime * 0.45 + cos(uTime * 0.72 + phase * 1.3) * 1.65
        );
        vec3 moving = position + drift;
        vec3 rel = mod(moving - uPlayerPos + uBox * 0.5, uBox) - uBox * 0.5;
        vec3 worldPos = uPlayerPos + rel;

        float distXZ = length(rel.xz);
        float edgeFade = (1.0 - smoothstep(22.0, 33.5, distXZ))
                       * (1.0 - smoothstep(9.0, 14.8, abs(rel.y)));
        vec4 mv = modelViewMatrix * vec4(worldPos, 1.0);
        float camDist = max(0.4, -mv.z);
        float nearFade = smoothstep(0.55, 1.9, camDist);
        float waterClip = smoothstep(uWaterLevel - 0.1, uWaterLevel + 0.35, worldPos.y);

        vAlpha = edgeFade * nearFade * waterClip * 0.86;
        gl_PointSize = clamp((38.0 * aSeed.z * uPixelRatio) / camDist, 1.5, 12.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uNightFactor;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.08, d);
        float alpha = soft * vAlpha;
        if (alpha <= 0.005) discard;

        vec3 dayCol = vec3(0.96, 0.98, 1.0);
        vec3 nightCol = vec3(0.68, 0.78, 0.92);
        gl_FragColor = vec4(mix(dayCol, nightCol, uNightFactor), alpha);
      }
    `,
  });

  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.name = 'Snowflakes';
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  weatherGroup.add(snowPoints);

  let activeMode = 'clear';
  let densityScale = 0.72;
  let splashesEnabled = true;
  let activeSplashCount = Math.floor(MAX_SPLASHES * densityScale);

  function syncCounts() {
    rainGeo.instanceCount = Math.max(120, Math.floor(MAX_RAIN * densityScale));
    activeSplashCount = splashesEnabled
      ? Math.max(24, Math.floor(MAX_SPLASHES * densityScale))
      : 0;
    splashGeo.instanceCount = Math.max(1, activeSplashCount);
    snowGeo.setDrawRange(0, Math.max(120, Math.floor(MAX_SNOW * densityScale)));

    rainMesh.visible = activeMode === 'rain';
    splashMesh.visible = activeMode === 'rain' && splashesEnabled && activeSplashCount > 0;
    snowPoints.visible = activeMode === 'snow';
  }

  function setWeather(mode) {
    activeMode = mode === 'rain' || mode === 'snow' ? mode : 'clear';
    if (activeMode === 'rain' && splashesEnabled) {
      splashCycle.fill(-1);
    }
    syncCounts();
  }

  function setDensity(scale = 0.72, enableSplashes = true) {
    densityScale = THREE.MathUtils.clamp(scale, 0.15, 1.0);
    splashesEnabled = Boolean(enableSplashes);
    syncCounts();
  }

  function update(elapsed, playerPos, nightFactor = 0) {
    if (activeMode === 'clear') return;

    if (activeMode === 'rain') {
      rainUniforms.uTime.value = elapsed;
      rainUniforms.uPlayerPos.value.copy(playerPos);
      rainUniforms.uNightFactor.value = nightFactor;

      if (splashMesh.visible) {
        splashUniforms.uTime.value = elapsed;
        splashUniforms.uNightFactor.value = nightFactor;

        let dirty = false;
        for (let i = 0; i < activeSplashCount; i++) {
          const cyc = Math.floor(elapsed * splashLife[i * 2 + 1] + splashLife[i * 2]);
          if (cyc !== splashCycle[i]) {
            splashCycle[i] = cyc;
            const angle = rand() * Math.PI * 2;
            const r = Math.sqrt(rand()) * SPLASH_RADIUS;
            const wx = playerPos.x + Math.cos(angle) * r;
            const wz = playerPos.z + Math.sin(angle) * r;
            const gy = groundAt ? groundAt(wx, wz) : waterLevel;
            const sy = sampleSurfaceAt && playerPos.y > gy + 2.2
              ? sampleSurfaceAt(wx, wz, playerPos.y - 1.0)
              : gy;
            splashPos[i * 3] = wx;
            splashPos[i * 3 + 1] = Math.max(waterLevel + 0.03, sy + 0.04);
            splashPos[i * 3 + 2] = wz;
            dirty = true;
          }
        }
        if (dirty) splashPosAttr.needsUpdate = true;
      }
    } else if (activeMode === 'snow') {
      snowUniforms.uTime.value = elapsed;
      snowUniforms.uPlayerPos.value.copy(playerPos);
      snowUniforms.uNightFactor.value = nightFactor;
      snowUniforms.uPixelRatio.value = renderer.getPixelRatio();
    }
  }

  return {
    weatherGroup,
    setWeather,
    setDensity,
    update,
    getWeather: () => activeMode,
  };
}
