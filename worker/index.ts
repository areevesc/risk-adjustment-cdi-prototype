import { handleApi } from './api'
import type { Database } from './database'
declare const ASTER_ASSETS: Record<string, [mime: string, body: string]>
const headers = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}
const decoded = new Map<string, Uint8Array<ArrayBuffer>>()
function contents(path: string, encoded: string) {
  const stored = decoded.get(path)
  if (stored) return stored
  const text = atob(encoded),
    bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  decoded.set(path, bytes)
  return bytes
}
export default {
  async fetch(request: Request, env: { DB: Database }): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (pathname.startsWith('/api/')) return handleApi(request, env.DB)
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 })
    const name = pathname === '/' ? '/index.html' : pathname
    const data = ASTER_ASSETS[name]
    if (!data) return new Response('Page not found.', { status: 404, headers })
    const [mime, encoded] = data
    const content = request.method === 'HEAD' ? null : contents(name, encoded)
    return new Response(content, {
      headers: {
        ...headers,
        'Content-Type': mime,
        'Cache-Control': name.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      },
    })
  },
}
