import { createApp } from './app.ts';
import { embedOrigins, type Env } from './lib.ts';
import { serveEmbedded, type EmbeddedFiles } from './static.ts';

const app = createApp();

function securityHeaders(env: Env, url: URL, res: Response): Response {
  const h = new Headers(res.headers);
  const isEmbed = url.pathname === '/embed' || url.pathname.startsWith('/embed/');
  const origins = embedOrigins(env);
  // Hanya laluan /embed/* boleh dibingkaikan, oleh domain dalam senarai benar sahaja. Halaman penjaga/admin tidak.
  const frameAncestors = isEmbed && origins.length ? `frame-ancestors 'self' ${origins.join(' ')}` : isEmbed ? "frame-ancestors 'self'" : "frame-ancestors 'none'";
  const turnstile = env.TURNSTILE_SITE_KEY ? ' https://challenges.cloudflare.com' : '';
  h.set(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      `script-src 'self'${turnstile}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "connect-src 'self'",
      "media-src 'self' blob:",
      `frame-src 'self'${turnstile}`,
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      frameAncestors,
    ].join('; '),
  );
  if (!isEmbed) h.set('X-Frame-Options', 'DENY');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'no-referrer');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), fullscreen=(self)');
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (url.protocol === 'https:') h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

/**
 * `embedded` (pilihan): aset klien yang dibundel terus ke dalam Worker (lihat scripts/embed-assets.ts).
 * Tanpa `embedded`, aset dihidangkan oleh binding Static Assets (`env.ASSETS`).
 */
export function createHandler(embedded?: EmbeddedFiles): { fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> } {
  return {
    async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
      const url = new URL(req.url);
      let res: Response;
      if (url.pathname.startsWith('/api/')) {
        res = await app.fetch(req, env, ctx);
      } else if (embedded) {
        res = serveEmbedded(req, url, embedded);
      } else if (env.ASSETS) {
        res = await env.ASSETS.fetch(req);
      } else {
        res = new Response('Not found', { status: 404 });
      }
      return securityHeaders(env, url, res);
    },
  };
}

export default createHandler();
