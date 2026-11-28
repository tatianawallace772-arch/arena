/** Standalone Fish Audio proxy for local development. No API keys are stored. */
import { createServer, type ServerResponse } from 'node:http';
import { relayFish } from './server/fish-proxy.js';

const port = Number(process.env.PORT || 8787);
const server = createServer(async (req, res) => {
  const path = new URL(req.url || '/', 'http://localhost').pathname;
  if (path !== '/api/fish/tts' && path !== '/api/fish/asr') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  // Adapt Node's response to the same interface used by the Vercel handlers.
  const response = {
    get headersSent() { return res.headersSent; },
    get statusCode() { return res.statusCode; },
    set statusCode(code: number) { res.statusCode = code; },
    setHeader(name: string, value: string) { res.setHeader(name, value); },
    status(code: number) { res.statusCode = code; return this; },
    json(value: object) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value)); },
    send(value: Buffer) { res.end(value); },
  };
  try {
    await relayFish(req, response, path.endsWith('/tts') ? 'tts' : 'asr');
  } catch {
    fail(res);
  }
});

function fail(res: ServerResponse) {
  if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
  if (!res.writableEnded) res.end(JSON.stringify({ error: 'Voice server error.' }));
}

server.listen(port, '0.0.0.0', () => console.log(`Fish Audio proxy listening on port ${port}`));
