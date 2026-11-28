import type { IncomingMessage } from 'node:http';

interface FishResponse {
  headersSent: boolean;
  statusCode: number;
  setHeader(name: string, value: string): void;
  status(code: number): FishResponse;
  json(value: object): void;
  send(value: Buffer): void;
}
export function relayFish(req: IncomingMessage, res: FishResponse, operation: 'tts' | 'asr'): Promise<void>;
