import * as THREE from 'three';

function readImagePixels(img) {
  if (!img || !img.width || !img.height) return null;
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  return {
    w: img.width,
    h: img.height,
    data: ctx.getImageData(0, 0, img.width, img.height).data,
  };
}

function createTerrainRadarCanvas({
  sizeXZ = 1000,
  waterLevel = 2.0,
  groundAt,
  splatRgbImage,
  splatRoadImage,
  splatRgbPixels,
  splatRoadPixels,
}) {
  const res = 512;
  const canvas = document.createElement('canvas');
  canvas.width = res;
  canvas.height = res;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(res, res);
  const d = img.data;

  const rgbData = splatRgbPixels || readImagePixels(splatRgbImage);
  const roadData = splatRoadPixels || readImagePixels(splatRoadImage);
  const half = sizeXZ * 0.5;
  const step = sizeXZ / (res - 1);

  for (let py = 0; py < res; py++) {
    const wz = -half + (py / (res - 1)) * sizeXZ;
    const v = (wz + half) / sizeXZ;

    for (let px = 0; px < res; px++) {
      const wx = -half + (px / (res - 1)) * sizeXZ;
      const u = (wx + half) / sizeXZ;
      const idx = (py * res + px) * 4;

      const h = groundAt(wx, wz);
      if (h <= waterLevel) {
        const depth = Math.min(1, (waterLevel - h) / 14);
        d[idx] = Math.round(28 - depth * 17);
        d[idx + 1] = Math.round(88 - depth * 49);
        d[idx + 2] = Math.round(122 - depth * 56);
        d[idx + 3] = 255;
        continue;
      }

      // NW directional elevation hillshade
      const hNW = groundAt(wx - step * 1.4, wz - step * 1.4);
      const hSE = groundAt(wx + step * 1.4, wz + step * 1.4);
      const shade = THREE.MathUtils.clamp(1.0 + (hNW - hSE) * 0.11, 0.68, 1.28);
      const elevBoost = THREE.MathUtils.clamp((h - waterLevel) / 110, 0, 0.28);

      let roadW = 0;
      if (roadData) {
        const rx = Math.min(roadData.w - 1, Math.max(0, Math.floor(u * (roadData.w - 1))));
        const ry = Math.min(roadData.h - 1, Math.max(0, Math.floor(v * (roadData.h - 1))));
        roadW = roadData.data[(ry * roadData.w + rx) * 4] / 255;
      }

      let r = 68;
      let g = 112;
      let b = 62;

      if (rgbData) {
        const sx = Math.min(rgbData.w - 1, Math.max(0, Math.floor(u * (rgbData.w - 1))));
        const sy = Math.min(rgbData.h - 1, Math.max(0, Math.floor(v * (rgbData.h - 1))));
        const o = (sy * rgbData.w + sx) * 4;
        const wDirt = rgbData.data[o] / 255;
        const wGround = rgbData.data[o + 1] / 255;
        const wGrass = rgbData.data[o + 2] / 255;
        const wSum = wDirt + wGround + wGrass + 0.001;
        r = (wDirt * 136 + wGround * 102 + wGrass * 66) / wSum;
        g = (wDirt * 116 + wGround * 94 + wGrass * 124) / wSum;
        b = (wDirt * 82 + wGround * 68 + wGrass * 56) / wSum;
      }

      // Sandy coastline
      if (h < waterLevel + 1.8) {
        const sandT = 1 - THREE.MathUtils.clamp((h - waterLevel) / 1.8, 0, 1);
        r = r + (176 - r) * sandT;
        g = g + (160 - g) * sandT;
        b = b + (116 - b) * sandT;
      }

      // Steep rocky ridges & elevated mountains
      const slope = Math.abs(hNW - hSE) / (step * 2.8);
      if (slope > 0.35 || h > 42) {
        const rockT = THREE.MathUtils.clamp(Math.max((slope - 0.35) * 1.4, (h - 42) / 95), 0, 0.72);
        r = r + (118 - r) * rockT;
        g = g + (116 - g) * rockT;
        b = b + (114 - b) * rockT;
      }

      // Roads overlay
      if (roadW > 0.16) {
        const rt = THREE.MathUtils.clamp((roadW - 0.16) * 1.6, 0, 0.92);
        r = r + (132 - r) * rt;
        g = g + (142 - g) * rt;
        b = b + (154 - b) * rt;
      }

      const mul = shade + elevBoost;
      d[idx] = Math.min(255, Math.max(0, Math.round(r * mul)));
      d[idx + 1] = Math.min(255, Math.max(0, Math.round(g * mul)));
      d[idx + 2] = Math.min(255, Math.max(0, Math.round(b * mul)));
      d[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function createMinimap({
  canvas,
  tooltipEl,
  zoomInBtn,
  zoomOutBtn,
  modeBtn,
  terrainMeta,
  groundAt,
  splatRgbImage,
  splatRoadImage,
  splatRgbPixels,
  splatRoadPixels,
  pois = [],
  elevators = [],
  onSelectPoi,
  onSelectElevator,
  onSelectPoint,
  onInteract,
}) {
  const sizeXZ = terrainMeta?.sizeXZ || 1000;
  const waterLevel = terrainMeta?.waterLevel ?? 2.0;

  const baseMap = createTerrainRadarCanvas({
    sizeXZ,
    waterLevel,
    groundAt,
    splatRgbImage,
    splatRoadImage,
    splatRgbPixels,
    splatRoadPixels,
  });

  const ctx = canvas.getContext('2d');
  const cssSize = 156;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssSize * dpr);
  canvas.height = Math.round(cssSize * dpr);

  const fovConeGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
  fovConeGrad.addColorStop(0, 'rgba(110, 214, 255, 0.34)');
  fovConeGrad.addColorStop(1, 'rgba(110, 214, 255, 0.0)');

  const halfSize = sizeXZ * 0.5;
  const center = cssSize * 0.5;
  const radius = cssSize * 0.5 - 3;

  // View radii (in meters shown from center to rim)
  const ZOOM_LEVELS = [540, 360, 240, 150];
  let zoomIdx = 1; // 360m default view radius
  let rotateWithPlayer = false; // false = Norte arriba, true = Radar rotatorio
  let hoveredPoiIdx = -1;
  let hoveredElevIdx = -1;
  let activePoiIdx = 0;
  let hoverCoord = null; // { x, z }

  let lastPlayerX = 0;
  let lastPlayerZ = 0;
  let lastYaw = 0;
  let lastDrawAt = 0;
  let needsRedraw = true;

  const poiScreenCoords = pois.map(() => ({ sx: 0, sy: 0, clamped: false, dist: 0 }));
  const elevScreenCoords = elevators.map(() => ({ sx: 0, sy: 0, visible: false, dist: 0 }));

  function getScale() {
    return radius / ZOOM_LEVELS[zoomIdx];
  }

  function worldToMapOffset(wx, wz, px, pz, yaw, scale) {
    const dx = (wx - px) * scale;
    const dz = (wz - pz) * scale;
    if (!rotateWithPlayer) {
      return { mx: dx, my: dz };
    }
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return {
      mx: dx * c - dz * s,
      my: dx * s + dz * c,
    };
  }

  function canvasToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const rx = ((clientX - rect.left) / rect.width) * cssSize - center;
    const ry = ((clientY - rect.top) / rect.height) * cssSize - center;
    if (rx * rx + ry * ry > radius * radius) return null;

    const scale = getScale();
    let ux = rx;
    let uy = ry;
    if (rotateWithPlayer) {
      const c = Math.cos(-lastYaw);
      const s = Math.sin(-lastYaw);
      ux = rx * c - ry * s;
      uy = rx * s + ry * c;
    }
    return {
      rx,
      ry,
      wx: THREE.MathUtils.clamp(lastPlayerX + ux / scale, -halfSize + 8, halfSize - 8),
      wz: THREE.MathUtils.clamp(lastPlayerZ + uy / scale, -halfSize + 8, halfSize - 8),
    };
  }

  function updateModeLabel() {
    if (!modeBtn) return;
    modeBtn.textContent = rotateWithPlayer ? '↻' : 'N';
    modeBtn.title = rotateWithPlayer
      ? 'Modo radar (clic para Norte fijo)'
      : 'Norte arriba (clic para rotar con cámara)';
    modeBtn.classList.toggle('active', rotateWithPlayer);
  }

  function updateTooltip() {
    if (!tooltipEl) return;
    if (hoveredElevIdx >= 0 && elevators[hoveredElevIdx]) {
      const bank = elevators[hoveredElevIdx];
      const dist = Math.round(elevScreenCoords[hoveredElevIdx].dist);
      tooltipEl.textContent = `${bank.label} · ${dist} m`;
      tooltipEl.classList.add('visible');
    } else if (hoveredPoiIdx >= 0 && pois[hoveredPoiIdx]) {
      const poi = pois[hoveredPoiIdx];
      const dist = Math.round(poiScreenCoords[hoveredPoiIdx].dist);
      tooltipEl.textContent = `${poi.label} · ${dist} m`;
      tooltipEl.classList.add('visible');
    } else if (hoverCoord) {
      tooltipEl.textContent = `Ir a X ${Math.round(hoverCoord.wx)} · Z ${Math.round(hoverCoord.wz)}`;
      tooltipEl.classList.add('visible');
    } else {
      tooltipEl.textContent = '';
      tooltipEl.classList.remove('visible');
    }
  }

  function draw(playerPos, yaw) {
    const px = playerPos.x;
    const pz = playerPos.z;
    lastPlayerX = px;
    lastPlayerZ = pz;
    lastYaw = yaw;

    const scale = getScale();
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssSize, cssSize);

    // Clip to radar circle
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.clip();

    // Deep ocean backdrop outside island bounds
    ctx.fillStyle = '#091f31';
    ctx.fillRect(0, 0, cssSize, cssSize);

    // Draw pre-baked island terrain + roads
    ctx.save();
    ctx.translate(center, center);
    if (rotateWithPlayer) {
      ctx.rotate(yaw);
    }
    const mapPixelSize = sizeXZ * scale;
    const drawX = (-halfSize - px) * scale;
    const drawY = (-halfSize - pz) * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(baseMap, drawX, drawY, mapPixelSize, mapPixelSize);

    // Subtle distance range ring (half-radius)
    ctx.strokeStyle = 'rgba(156, 206, 240, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Draw Points of Interest
    const edgeR = radius - 9;
    const inMapLabelThreshold = radius - 18;
    ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < pois.length; i++) {
      const poi = pois[i];
      const pdx = poi.x - px;
      const pdz = poi.z - pz;
      const dist = Math.sqrt(pdx * pdx + pdz * pdz);
      const off = worldToMapOffset(poi.x, poi.z, px, pz, yaw, scale);
      let mx = off.mx;
      let my = off.my;
      const rLen = Math.sqrt(mx * mx + my * my);
      let clamped = false;
      if (rLen > edgeR) {
        const k = edgeR / rLen;
        mx *= k;
        my *= k;
        clamped = true;
      }

      const sx = center + mx;
      const sy = center + my;
      poiScreenCoords[i].sx = sx;
      poiScreenCoords[i].sy = sy;
      poiScreenCoords[i].clamped = clamped;
      poiScreenCoords[i].dist = dist;

      const isHover = i === hoveredPoiIdx;
      const isSelected = i === activePoiIdx;
      const isCity = i === 0;

      // Outer halo on hovered or active POI
      if (isHover || isSelected) {
        ctx.fillStyle = isHover ? 'rgba(110, 214, 255, 0.34)' : 'rgba(255, 209, 102, 0.24)';
        ctx.beginPath();
        ctx.arc(sx, sy, isHover ? 7.5 : 6.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = isHover
        ? '#8ff0ff'
        : clamped
          ? 'rgba(246, 198, 92, 0.85)'
          : isCity
            ? '#ffd166'
            : '#6cd4ff';
      ctx.strokeStyle = '#08111b';
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      ctx.arc(sx, sy, isHover ? 4.2 : clamped ? 2.7 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Compact label for visible POIs inside circle (or hovered)
      if (!clamped && (rLen < inMapLabelThreshold || isHover) && (zoomIdx >= 1 || isCity || isHover)) {
        const shortName = poi.label.length > 12 && !isHover
          ? poi.label.slice(0, 11) + '…'
          : poi.label;
        ctx.textAlign = mx > 24 ? 'right' : 'left';
        const lx = mx > 24 ? sx - 6 : sx + 6;
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = 'rgba(6, 12, 20, 0.88)';
        ctx.strokeText(shortName, lx, sy);
        ctx.fillStyle = isHover ? '#ffffff' : 'rgba(232, 244, 255, 0.92)';
        ctx.fillText(shortName, lx, sy);
      }
    }

    // Draw Skyscraper Elevator bank icons inside radar circle
    for (let i = 0; i < elevators.length; i++) {
      const bank = elevators[i];
      const edx = bank.x - px;
      const edz = bank.z - pz;
      const dist = Math.sqrt(edx * edx + edz * edz);
      const off = worldToMapOffset(bank.x, bank.z, px, pz, yaw, scale);
      const visible = off.mx * off.mx + off.my * off.my <= edgeR * edgeR;
      const sx = center + off.mx;
      const sy = center + off.my;
      elevScreenCoords[i].sx = sx;
      elevScreenCoords[i].sy = sy;
      elevScreenCoords[i].visible = visible;
      elevScreenCoords[i].dist = dist;
      if (!visible) continue;

      const isHover = i === hoveredElevIdx;
      const boxR = isHover ? 4.8 : 3.8;
      ctx.fillStyle = isHover ? '#8cf7cf' : '#38d9a9';
      ctx.strokeStyle = '#071422';
      ctx.lineWidth = 1.4;
      ctx.fillRect(sx - boxR, sy - boxR, boxR * 2, boxR * 2);
      ctx.strokeRect(sx - boxR, sy - boxR, boxR * 2, boxR * 2);

      // Tiny inner up/down arrow mark
      ctx.fillStyle = '#062018';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 2.3);
      ctx.lineTo(sx + 2.1, sy + 1.6);
      ctx.lineTo(sx - 2.1, sy + 1.6);
      ctx.closePath();
      ctx.fill();
    }

    // North compass marker on rim
    const northAngle = rotateWithPlayer ? yaw - Math.PI * 0.5 : -Math.PI * 0.5;
    const nx = center + Math.cos(northAngle) * (radius - 8);
    const ny = center + Math.sin(northAngle) * (radius - 8);
    ctx.fillStyle = 'rgba(11, 19, 30, 0.88)';
    ctx.beginPath();
    ctx.arc(nx, ny, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7b89';
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);

    // Player directional view cone + arrow
    const arrowAngle = rotateWithPlayer ? 0 : -yaw;
    ctx.save();
    ctx.translate(center, center);
    ctx.rotate(arrowAngle);

    // View FOV cone (cached radial gradient)
    ctx.fillStyle = fovConeGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 26, -Math.PI * 0.5 - 0.45, -Math.PI * 0.5 + 0.45);
    ctx.closePath();
    ctx.fill();

    // Crisp player chevron
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#071422';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(5.2, 5.2);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5.2, 5.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Inner bezel sheen
    ctx.strokeStyle = 'rgba(148, 196, 232, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(center, center, radius - 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function findElevAtCanvasPos(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return -1;
    const mx = ((clientX - rect.left) / rect.width) * cssSize;
    const my = ((clientY - rect.top) / rect.height) * cssSize;
    let bestIdx = -1;
    let bestD2 = 10 * 10;
    for (let i = 0; i < elevScreenCoords.length; i++) {
      const p = elevScreenCoords[i];
      if (!p.visible) continue;
      const dx = mx - p.sx;
      const dy = my - p.sy;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function findPoiAtCanvasPos(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return -1;
    const mx = ((clientX - rect.left) / rect.width) * cssSize;
    const my = ((clientY - rect.top) / rect.height) * cssSize;
    let bestIdx = -1;
    let bestD2 = 12 * 12;
    for (let i = 0; i < poiScreenCoords.length; i++) {
      const p = poiScreenCoords[i];
      const dx = mx - p.sx;
      const dy = my - p.sy;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  canvas.addEventListener('mousemove', (e) => {
    onInteract?.();
    const hitElev = findElevAtCanvasPos(e.clientX, e.clientY);
    const hitPoi = hitElev >= 0 ? -1 : findPoiAtCanvasPos(e.clientX, e.clientY);
    if (hitElev >= 0) {
      hoveredElevIdx = hitElev;
      hoveredPoiIdx = -1;
      hoverCoord = null;
      canvas.style.cursor = 'pointer';
    } else if (hitPoi >= 0) {
      hoveredElevIdx = -1;
      hoveredPoiIdx = hitPoi;
      hoverCoord = null;
      canvas.style.cursor = 'pointer';
    } else {
      hoveredElevIdx = -1;
      hoveredPoiIdx = -1;
      hoverCoord = canvasToWorld(e.clientX, e.clientY);
      canvas.style.cursor = hoverCoord ? 'crosshair' : 'default';
    }
    updateTooltip();
    needsRedraw = true;
  });

  canvas.addEventListener('mouseleave', () => {
    hoveredElevIdx = -1;
    hoveredPoiIdx = -1;
    hoverCoord = null;
    updateTooltip();
    needsRedraw = true;
  });

  canvas.addEventListener('click', (e) => {
    e.stopPropagation();
    onInteract?.();
    const hitElev = findElevAtCanvasPos(e.clientX, e.clientY);
    if (hitElev >= 0 && elevators[hitElev]) {
      onSelectElevator?.(elevators[hitElev], hitElev);
      needsRedraw = true;
      return;
    }
    const hitPoi = findPoiAtCanvasPos(e.clientX, e.clientY);
    if (hitPoi >= 0 && pois[hitPoi]) {
      onSelectPoi?.(pois[hitPoi], hitPoi);
      needsRedraw = true;
      return;
    }
    const pt = canvasToWorld(e.clientX, e.clientY);
    if (pt) {
      onSelectPoint?.(pt.wx, pt.wz);
      needsRedraw = true;
    }
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      onInteract?.();
      if (e.deltaY < 0) zoomIdx = Math.min(ZOOM_LEVELS.length - 1, zoomIdx + 1);
      else if (e.deltaY > 0) zoomIdx = Math.max(0, zoomIdx - 1);
      needsRedraw = true;
    },
    { passive: false }
  );

  zoomInBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    onInteract?.();
    zoomIdx = Math.min(ZOOM_LEVELS.length - 1, zoomIdx + 1);
    needsRedraw = true;
  });

  zoomOutBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    onInteract?.();
    zoomIdx = Math.max(0, zoomIdx - 1);
    needsRedraw = true;
  });

  modeBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    onInteract?.();
    rotateWithPlayer = !rotateWithPlayer;
    updateModeLabel();
    needsRedraw = true;
  });

  updateModeLabel();

  return {
    update(now, playerPos, yaw) {
      const moved =
        Math.abs(playerPos.x - lastPlayerX) > 0.25 ||
        Math.abs(playerPos.z - lastPlayerZ) > 0.25 ||
        Math.abs(yaw - lastYaw) > 0.012;
      if (!needsRedraw && (!moved || now - lastDrawAt < 34)) {
        return;
      }
      needsRedraw = false;
      lastDrawAt = now;
      draw(playerPos, yaw);
      if (hoveredPoiIdx >= 0 || hoveredElevIdx >= 0) updateTooltip();
    },
    setActivePoi: (idx) => {
      activePoiIdx = idx;
      needsRedraw = true;
    },
    forceRedraw: () => {
      needsRedraw = true;
    },
  };
}
