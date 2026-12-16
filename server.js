import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

import fs from 'fs';
import zlib from 'zlib';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const HOST = '0.0.0.0';
const COMPRESSIBLE_RE = /^\/$|\.(bin|json|js|html|css|svg)$/i;

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.use((req, res, next) => {
  if (req.method !== 'GET' || req.headers.range) return next();
  if (!/\bgzip\b/i.test(req.headers['accept-encoding'] || '')) return next();
  if (!COMPRESSIBLE_RE.test(req.path)) return next();

  let gz = null;
  let bypass = false;
  let decided = false;

  const origWriteHead = res.writeHead.bind(res);
  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  function decide() {
    if (decided) return;
    decided = true;
    const status = res.statusCode || 200;
    const alreadyEncoded = res.getHeader('Content-Encoding');
    const cLen = Number(res.getHeader('Content-Length') || 0);
    if (status !== 200 || alreadyEncoded || (cLen > 0 && cLen < 512)) {
      bypass = true;
      return;
    }
    res.removeHeader('Content-Length');
    res.setHeader('Content-Encoding', 'gzip');
    res.vary('Accept-Encoding');

    gz = zlib.createGzip({ level: 5 });
    gz.on('data', (chunk) => {
      if (!origWrite(chunk)) {
        gz.pause();
      }
    });
    gz.on('drain', () => {
      if (!res.destroyed && !res.writableEnded) {
        res.emit('drain');
      }
    });
    gz.on('end', () => {
      if (!res.writableEnded) origEnd();
    });
    gz.on('error', () => {
      if (!res.writableEnded) origEnd();
    });
    res.on('drain', () => {
      if (gz) gz.resume();
    });
    res.once('close', () => {
      if (!res.writableFinished && gz && !gz.destroyed) gz.destroy();
    });
  }

  res.writeHead = (statusCode, ...args) => {
    res.statusCode = statusCode;
    const lastArg = args[args.length - 1];
    if (lastArg && typeof lastArg === 'object') {
      for (const [k, v] of Object.entries(lastArg)) {
        if (v !== undefined) res.setHeader(k, v);
      }
      args.pop();
    }
    decide();
    return origWriteHead(res.statusCode, ...args);
  };

  res.write = (chunk, encoding, cb) => {
    if (typeof encoding === 'function') {
      cb = encoding;
      encoding = undefined;
    }
    decide();
    if (bypass) return origWrite(chunk, encoding, cb);
    return gz.write(chunk, encoding, cb);
  };

  res.end = (chunk, encoding, cb) => {
    if (typeof chunk === 'function') {
      cb = chunk;
      chunk = undefined;
      encoding = undefined;
    } else if (typeof encoding === 'function') {
      cb = encoding;
      encoding = undefined;
    }
    decide();
    if (bypass) return origEnd(chunk, encoding, cb);
    if (cb) res.once('finish', cb);
    if (chunk !== undefined) {
      gz.end(chunk, encoding);
    } else {
      gz.end();
    }
    return res;
  };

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
