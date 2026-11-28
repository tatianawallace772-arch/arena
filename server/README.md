# Fish Audio proxy

The Vercel deployment uses `api/fish/tts.js` and `api/fish/asr.js`. For a standalone local proxy, run Node 22.6 or later:

```sh
npm install
npm run fish-server
```

In another terminal, connect Vite to it (the browser still uses relative `/api/fish/...` URLs):

```sh
FISH_PROXY_TARGET=http://127.0.0.1:8787 npm run dev
```

Without `FISH_PROXY_TARGET`, Vite proxies directly to Fish Audio. The standalone server accepts only POST requests to `/api/fish/tts` and `/api/fish/asr`, forwarding the caller's Fish Audio bearer token without storing it. Recording uploads are limited to 4 MB. Speech synthesis uses `s2.1-pro-free`; transcription uses `transcribe-1` and may incur separate charges.
