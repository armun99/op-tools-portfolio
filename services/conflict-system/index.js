import './src/bootstrap/loadEnv.js';

import path from 'node:path';
import { Readable } from 'node:stream';
import express from 'express';
import multer from 'multer';
import { getVerifiedFilePath, processConflictUpload } from './src/processUpload.js';
import { createProgressStream } from './src/progress.js';

const PORT = Number(process.env.CONFLICT_SYSTEM_PORT || 3101);
const API_KEY = process.env.CONFLICT_SYSTEM_API_KEY?.trim();

if (!API_KEY) {
  console.error('[@op-tools/conflict-system] CONFLICT_SYSTEM_API_KEY is required');
  process.exit(1);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const app = express();
app.use(express.json({ limit: '1mb' }));

function requireApiKey(req, res, next) {
  const key = req.get('X-API-Key');
  if (!key || key !== API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'conflict-system' });
});

app.post('/api/upload', requireApiKey, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded', success: false });
    }

    const sessionId =
      req.body.sessionId ||
      `session_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

    const result = await processConflictUpload(req.file.buffer, req.file.originalname, sessionId);
    return res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error processing file';
    console.error('[conflict-system/upload]', error);
    const status =
      message.includes('allowed') || message.includes('parsing') || message.includes('JSON')
        ? 400
        : 500;
    return res.status(status).json({ error: message, success: false });
  }
});

app.get('/api/progress/:sessionId', requireApiKey, (req, res) => {
  const webStream = createProgressStream(req.params.sessionId);
  const nodeStream = Readable.fromWeb(webStream);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  nodeStream.pipe(res);
  req.on('close', () => nodeStream.destroy());
});

app.get('/api/download/:filename', requireApiKey, (req, res) => {
  const filePath = getVerifiedFilePath(decodeURIComponent(req.params.filename));
  if (!filePath) {
    return res.status(404).json({ error: 'Verified file not found' });
  }

  return res.download(filePath, path.basename(filePath));
});

app.listen(PORT, () => {
  console.log(`[@op-tools/conflict-system] listening on http://127.0.0.1:${PORT}`);
});
