import { relayFish } from '../../server/fish-proxy.js';
export const config = { api: { bodyParser: false } };
export default function handler(req, res) { return relayFish(req, res, 'tts'); }
