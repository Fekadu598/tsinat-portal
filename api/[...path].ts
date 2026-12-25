import { app } from '../server.ts';

// Let Express own JSON body parsing (avoids double-parsing / consumed stream
// on Vercel Node.js serverless functions).
export const config = { api: { bodyParser: false } };

export default function handler(req: any, res: any) {
  return app(req, res);
}
