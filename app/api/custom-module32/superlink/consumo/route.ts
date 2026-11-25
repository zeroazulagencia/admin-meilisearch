import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/utils/api-auth';
import { getModuleConfig, N8N_BASE_URL } from '@/modules-custom/superlink/utils/config';

export const dynamic = 'force-dynamic';

// Tabla de n8n que llena a diario "Fibracorp - Registro aperturas de conversacion (cobro)"
// con cada plantilla de WhatsApp enviada por Bird.
const TABLA_APERTURAS = 'Ks9S5jj0ZNnxiGel';
const PAGINA = 250;
const CACHE_MS = 10 * 60 * 1000;

interface Fila {
  fecha: string;
  mes: string;
  numero_contacto: string;
  plantilla: string;
  origen: string;
}

export interface Consumo {
  mes: string;
  mensajes: number;
  contactos: number;
  porOrigen: Record<string, number>;
  porDia: { dia: string; mensajes: number }[];
  topPlantillas: { plantilla: string; mensajes: number }[];
  ultimoEnvio: string | null;
  actualizado: string;
}

const cache = new Map<string, { at: number; data: Consumo }>();

function mesBogota(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit' })
    .format(d)
    .slice(0, 7);
}

async function leerFilas(key: string, mes: string): Promise<Fila[]> {
  const filter = encodeURIComponent(
    JSON.stringify({ type: 'and', filters: [{ columnName: 'mes', condition: 'eq', value: mes }] })
  );
  const filas: Fila[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 400; i++) {
    const url: string = `${N8N_BASE_URL}/data-tables/${TABLA_APERTURAS}/rows?limit=${PAGINA}&filter=${filter}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const res: Response = await fetch(url, { headers: { 'X-N8N-API-KEY': key }, cache: 'no-store' });
    if (!res.ok) throw new Error(`n8n HTTP ${res.status}`);
    const json: { data?: Fila[]; nextCursor?: string | null } = await res.json();
    filas.push(...(json.data || []));
    cursor = json.nextCursor || null;
    if (!cursor) break;
  }
  return filas;
}

function resumir(mes: string, filas: Fila[]): Consumo {
  const porOrigen: Record<string, number> = {};
  const porDia: Record<string, number> = {};
  const porPlantilla: Record<string, number> = {};
  const contactos = new Set<string>();
  let ultimo: string | null = null;

  for (const f of filas) {
    porOrigen[f.origen || 'Sin origen'] = (porOrigen[f.origen || 'Sin origen'] || 0) + 1;
    const dia = (f.fecha || '').slice(0, 10);
    if (dia) porDia[dia] = (porDia[dia] || 0) + 1;
    const p = (f.plantilla || 'Sin nombre').trim();
    porPlantilla[p] = (porPlantilla[p] || 0) + 1;
    if (f.numero_contacto) contactos.add(f.numero_contacto);
    if (f.fecha && (!ultimo || f.fecha > ultimo)) ultimo = f.fecha;
  }

  return {
    mes,
    mensajes: filas.length,
    contactos: contactos.size,
    porOrigen,
    porDia: Object.entries(porDia)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dia, mensajes]) => ({ dia, mensajes })),
    topPlantillas: Object.entries(porPlantilla)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([plantilla, mensajes]) => ({ plantilla, mensajes })),
    ultimoEnvio: ultimo,
    actualizado: new Date().toISOString(),
  };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth instanceof NextResponse) return auth;

    const pedido = req.nextUrl.searchParams.get('mes') || '';
    const mes = /^\d{4}-\d{2}$/.test(pedido) ? pedido : mesBogota();
    const forzar = req.nextUrl.searchParams.get('refrescar') === '1';

    const hit = cache.get(mes);
    if (hit && !forzar && Date.now() - hit.at < CACHE_MS) {
      return NextResponse.json({ success: true, consumo: hit.data });
    }

    const key = await getModuleConfig('n8n_api_key');
    if (!key) return NextResponse.json({ success: false, error: 'Falta la API key de n8n en Configuración' });

    const data = resumir(mes, await leerFilas(key, mes));
    cache.set(mes, { at: Date.now(), data });
    return NextResponse.json({ success: true, consumo: data });
  } catch (error: any) {
    console.error('[SUPERLINK-CONSUMO]', error?.message || error);
    return NextResponse.json({ success: false, error: 'No se pudo leer el consumo desde n8n' });
  }
}
