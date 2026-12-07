import type { IncomingMessage, ServerResponse } from 'node:http';
import { createOsintApp } from '../server/osintApp';

const app = createOsintApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const rawUrl = req.url || '/';
  const parsed = new URL(rawUrl, 'http://localhost');

  if (parsed.searchParams.has('__path')) {
    const subPath = (parsed.searchParams.get('__path') || '').replace(/^\/+/, '');
    parsed.searchParams.delete('__path');
    const qs = parsed.searchParams.toString();
    const rewrittenUrl = `/api/${subPath}${qs ? `?${qs}` : ''}`;
    req.url = rewrittenUrl;
    (req as IncomingMessage & { originalUrl?: string }).originalUrl = rewrittenUrl;
  }

  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
