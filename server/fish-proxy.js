// Relay only the two Fish Audio operations used by this app. The caller supplies
// their own key; it is forwarded to Fish Audio and never stored or logged.
const MAX_BODY = 4 * 1024 * 1024;

export async function relayFish(req, res, operation) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const authorization = req.headers.authorization || '';
  if (!/^Bearer [\x21-\x7e]+$/.test(authorization)) {
    return res.status(401).json({ error: 'A Fish Audio API key is required.' });
  }
  const contentType = req.headers['content-type'] || '';
  if (!(operation === 'tts' ? /^application\/json(?:;|$)/i : /^multipart\/form-data;\s*boundary=/i).test(contentType)) {
    return res.status(415).json({ error: 'Unsupported request format.' });
  }
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) return res.status(413).json({ error: 'Recording is too large. Try a shorter message.' });
      chunks.push(chunk);
    }
    const upstream = await fetch(`https://api.fish.audio/v1/${operation}`, {
      method: 'POST',
      headers: { authorization, 'content-type': contentType, model: operation === 'tts' ? 's2.1-pro-free' : 'transcribe-1' },
      body: Buffer.concat(chunks),
      signal: AbortSignal.timeout(55000),
      redirect: 'error',
    });
    res.statusCode = upstream.status;
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/octet-stream');
    res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    if (!res.headersSent) res.status(502).json({ error: 'The server could not connect to Fish Audio. Please try again.' });
  }
}
