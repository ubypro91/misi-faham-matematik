/** Fail klien yang dibundel ke dalam Worker: laluan → { jenis kandungan, base64 }. */
export type EmbeddedFiles = Record<string, { type: string; b64: string }>;

const cache = new Map<string, Uint8Array>();

function bytes(path: string, f: { b64: string }): Uint8Array {
  let b = cache.get(path);
  if (!b) {
    b = Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0));
    cache.set(path, b);
  }
  return b;
}

/** Hidang fail statik; laluan SPA yang tidak wujud → index.html (seperti not_found_handling single-page-application). */
export function serveEmbedded(req: Request, url: URL, files: EmbeddedFiles): Response {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  let path = url.pathname;
  let f = files[path];
  if (!f && !/\.[a-z0-9]+$/i.test(path)) {
    path = '/index.html';
    f = files[path];
  }
  if (!f) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const immutable = path.startsWith('/assets/');
  const body = req.method === 'HEAD' ? null : (bytes(path, f) as unknown as BodyInit);
  return new Response(body, {
    headers: {
      'content-type': f.type,
      'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate',
    },
  });
}
