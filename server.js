import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

import fs from 'fs';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const HOST = '0.0.0.0';

const GEOM_PATH = path.join(__dirname, 'public', 'map', 'geometry.bin');
const GEOM_UPSTREAM = 'https://raw.githubusercontent.com/IEGolondrinas/bois-recuperado/main/public/map/geometry.bin';
let geomDownloadPromise = null;

async function ensureGeometryBin() {
  if (fs.existsSync(GEOM_PATH)) return;
  if (!geomDownloadPromise) {
    geomDownloadPromise = (async () => {
      const res = await fetch(GEOM_UPSTREAM);
      if (!res.ok || !res.body) throw new Error(`Failed to fetch geometry.bin: ${res.status}`);
      const tmpPath = `${GEOM_PATH}.tmp`;
      await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmpPath));
      fs.renameSync(tmpPath, GEOM_PATH);
    })().finally(() => {
      geomDownloadPromise = null;
    });
  }
  await geomDownloadPromise;
}

app.get('/map/geometry.bin', async (_req, res, next) => {
  try {
    await ensureGeometryBin();
    next();
  } catch (err) {
    console.error('Error fetching geometry.bin:', err);
    res.status(502).send('Could not load map geometry');
  }
});

app.use('/map', express.static(path.join(__dirname, 'public', 'map'), { maxAge: '1d', etag: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
