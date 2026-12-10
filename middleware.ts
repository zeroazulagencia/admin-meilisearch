import { NextRequest, NextResponse } from 'next/server';

// ---- Control de acceso de /api (incidente 2026-12-05) ----
// Denegar por defecto: toda ruta /api exige la cookie de sesión del panel (misma firma que
// utils/session.ts), salvo: PUBLICAS (webhooks, login, tienda, formularios), CONTROL_PROPIO
// (rutas que ya validan sesión o token por sí mismas, p. ej. Bearer api_token de integraciones)
// y las llamadas del propio servidor (cron, respaldos). Ruta nueva pública: agrégala a PUBLICAS.

const CONTROL_PROPIO: RegExp[] = [
  /^\/api\/audit-responses\/?$/,
  /^\/api\/auth\/session\/?$/,
  /^\/api\/custom-module11\/sistema-de-cambio-de-fondos-y-placas\/config\/?$/,
  /^\/api\/custom-module11\/sistema-de-cambio-de-fondos-y-placas\/validate\/?$/,
  /^\/api\/custom-module12\/uptime-dashboard-ecosistema-autolarte\/config\/?$/,
  /^\/api\/custom-module13\/biury\/clientes\/?$/,
  /^\/api\/custom-module13\/config\/?$/,
  /^\/api\/custom-module13\/treli\/cobros\/?$/,
  /^\/api\/custom-module13\/treli\/payment\/?$/,
  /^\/api\/custom-module13\/zoho\/cajas-adicionales\/?$/,
  /^\/api\/custom-module13\/zoho\/cancelaciones\/?$/,
  /^\/api\/custom-module13\/zoho\/contact\/?$/,
  /^\/api\/custom-module13\/zoho\/contacts\/?$/,
  /^\/api\/custom-module13\/zoho\/fields\/?$/,
  /^\/api\/custom-module13\/zoho\/invoices\/?$/,
  /^\/api\/custom-module13\/zoho\/modules\/?$/,
  /^\/api\/custom-module13\/zoho\/obs-segmentacion-desp\/?$/,
  /^\/api\/custom-module13\/zoho\/products\/?$/,
  /^\/api\/custom-module17\/precios-condicionales-n-de-santander\/config\/?$/,
  /^\/api\/custom-module25\/auditoria-agentes\/auditoria\/?$/,
  /^\/api\/custom-module25\/auditoria-agentes\/config\/?$/,
  /^\/api\/custom-module30\/precios-dinamicos-ubicacion-shopify\/config\/?$/,
  /^\/api\/custom-module30\/precios-dinamicos-ubicacion-shopify\/pedidos-log\/?$/,
  /^\/api\/custom-module31\/sincronizador-repuestos-repuestera\/config\/?$/,
  /^\/api\/custom-module31\/sincronizador-repuestos-repuestera\/ejecutar\/?$/,
  /^\/api\/custom-module31\/sincronizador-repuestos-repuestera\/logs\/?$/,
  /^\/api\/custom-module31\/sincronizador-repuestos-repuestera\/status\/?$/,
  /^\/api\/custom-module32\/superlink\/config\/?$/,
  /^\/api\/custom-module32\/superlink\/consumo\/?$/,
  /^\/api\/custom-module32\/superlink\/sync-bird\/?$/,
  /^\/api\/custom-module32\/superlink\/test-n8n\/?$/,
  /^\/api\/custom-module3\/generador-carta-laboral\/generar\/?$/,
  /^\/api\/custom-module5\/llamada-sara\/config\/?$/,
  /^\/api\/custom-module5\/llamada-sara\/llamadas\/[^\/]+\/?$/,
  /^\/api\/custom-module5\/llamada-sara\/notificaciones-config\/?$/,
  /^\/api\/db-manager\/tables\/?$/,
  /^\/api\/db-manager\/tables\/[^\/]+\/?$/,
  /^\/api\/module-api\/[^\/]+\/.+\/?$/,
  /^\/api\/n8n\/.+\/?$/,
  /^\/api\/test-webhook\/?$/,
];

const PUBLICAS: RegExp[] = [
  /^\/api\/auth\/(login|logout)\/?$/,
  /^\/api\/agent-avatars\//,
  /^\/api\/markdown\/?$/,
  /^\/api\/module-webhooks\//,
  /^\/api\/webhooks\//,
  /^\/api\/oauth\/salesforce\/callback\/?$/,
  /^\/api\/custom-module30\/precios-dinamicos-ubicacion-shopify\/(geo|checkout|checkout\/estado)\/?$/,
  /^\/api\/custom-module5\/llamada-sara\/(cliente\/solicitar|token|finalizar|twiml)\/?$/,
  /^\/api\/custom-module29\/sara-v2\/recibir\/?$/,
  /^\/api\/custom-module31\/sincronizador-repuestos-repuestera\/webhook\/?$/,
  /^\/api\/custom-modules\/sara-promta-moduleid1-call\/?$/,
  /^\/api\/contact\/?$/,
  /^\/api\/custom-module5\/llamada-sara\/recording-callback\/?$/,
];

// Rutas que solo puede llamar un servidor concreto.
const PUBLICAS_POR_IP: [RegExp, string[]][] = [
  [/^\/api\/custom-module4\/consulta-de-cumplea-os\/?$/, ['89.167.81.221']],
];
const PUBLICAS_GET: RegExp[] = [/^\/api\/developer-docs(\/[^/]+)?\/?$/];

// Llamadas del propio servidor: nginx fija X-Real-IP con la IP real; sin cabecera = directo a 127.0.0.1:8988.
const IPS_SERVIDOR = new Set(['127.0.0.1', '::1', '89.167.43.73']);

const enc = new TextEncoder();
async function hmac(clave: Uint8Array, dato: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', clave as unknown as ArrayBuffer, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(dato)));
}
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

async function sesionValida(req: NextRequest): Promise<boolean> {
  const valor = req.cookies.get('admin_session')?.value;
  const base = process.env.SESSION_SECRET || process.env.ENCRYPTION_KEY;
  if (!valor || !base) return false;
  const [uidTxt, expTxt, firma] = valor.split('.');
  const uid = Number(uidTxt), exp = Number(expTxt);
  if (!Number.isSafeInteger(uid) || uid <= 0 || !Number.isSafeInteger(exp) || !firma) return false;
  if (exp < Math.floor(Date.now() / 1000)) return false;
  const clave = await hmac(enc.encode(base), 'dworkers:panel-sesion-v1');
  const esperada = hex(await hmac(clave, `${uid}.${exp}`));
  if (esperada.length !== firma.length) return false;
  let d = 0;
  for (let i = 0; i < esperada.length; i++) d |= esperada.charCodeAt(i) ^ firma.charCodeAt(i);
  return d === 0;
}

async function controlApi(req: NextRequest): Promise<NextResponse> {
  const p = req.nextUrl.pathname;
  if (PUBLICAS.some((r) => r.test(p))) return NextResponse.next();
  if (CONTROL_PROPIO.some((r) => r.test(p))) return NextResponse.next();
  if (req.method === 'GET' && PUBLICAS_GET.some((r) => r.test(p))) return NextResponse.next();
  if (req.method === 'OPTIONS') return NextResponse.next();
  const ip = req.headers.get('x-real-ip');
  if (ip === null || IPS_SERVIDOR.has(ip)) return NextResponse.next();
  if (PUBLICAS_POR_IP.some(([r, ips]) => r.test(p) && ips.includes(ip))) return NextResponse.next();
  if (await sesionValida(req)) return NextResponse.next();
  return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
}

export async function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/api/')) return controlApi(request);

  const accept = request.headers.get('Accept') || '';
  if (accept.includes('text/markdown')) {
    const url = new URL('/api/markdown/', 'https://workers.zeroazul.com');
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/api/:path*',
    '/((?!api/|_next/|static/|favicon.ico|robots.txt|sitemap.xml|\\.well-known/).*)',
  ],
};
