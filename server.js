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

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

const GEOM_PATH = path.join(__dirname, 'public', 'map', 'geometry.bin');
const GEOM_UPSTREAM = 'https://raw.githubusercontent.com/IEGolondrinas/bois-recuperado/main/public/map/geometry.bin';
const MIN_GEOM_BYTES = 1_000_000;
let geomDownloadPromise = null;

async function ensureGeometryBin() {
  if (fs.existsSync(GEOM_PATH)) return;
  if (!geomDownloadPromise) {
    geomDownloadPromise = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 45_000);
      const tmpPath = `${GEOM_PATH}.tmp`;
      try {
        const res = await fetch(GEOM_UPSTREAM, { signal: controller.signal });
        if (!res.ok || !res.body) throw new Error(`Failed to fetch geometry.bin: ${res.status}`);
        const contentLen = Number(res.headers.get('content-length') || 0);
        if (contentLen > 0 && contentLen < MIN_GEOM_BYTES) {
          throw new Error(`Unexpected geometry.bin size: ${contentLen}`);
        }
        await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmpPath));
        const stat = fs.statSync(tmpPath);
        if (stat.size < MIN_GEOM_BYTES) {
          throw new Error(`Downloaded geometry.bin too small: ${stat.size}`);
        }
        fs.renameSync(tmpPath, GEOM_PATH);
      } catch (err) {
        try {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch {
          // ignore cleanup failure
        }
        throw err;
      } finally {
        clearTimeout(timeout);
      }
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

app.use(
  '/vendor/three/build',
  express.static(path.join(__dirname, 'node_modules', 'three', 'build'), { maxAge: '7d', etag: true })
);
app.use(
  '/vendor/three/examples/jsm',
  express.static(path.join(__dirname, 'node_modules', 'three', 'examples', 'jsm'), { maxAge: '7d', etag: true })
);
app.use('/map', express.static(path.join(__dirname, 'public', 'map'), { maxAge: '1d', etag: true }));
app.use(
  '/js',
  express.static(path.join(__dirname, 'public', 'js'), {
    maxAge: 0,
    etag: false,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    },
  })
);
app.use(
  express.static(path.join(__dirname, 'public'), {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
    },
  })
);

app.get('/', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
