import type { IncomingMessage, ServerResponse } from 'node:http';
import { app } from '../server/app.js';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '/', 'http://localhost');
  const apiPath = url.searchParams.get('__api_path');
  if (apiPath !== null) {
    url.searchParams.delete('__api_path');
    const qs = url.searchParams.toString();
    req.url = `/api/${apiPath.replace(/^\/+/, '')}${qs ? `?${qs}` : ''}`;
  }
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
