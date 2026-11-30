import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/utils/api-auth';
import { query } from '@/utils/db';
import { getModuleConfig, N8N_BASE_URL } from '@/modules-custom/superlink/utils/config';
import { diaBogota, sincronizacionEnCurso } from '@/modules-custom/superlink/utils/bird';

export const dynamic = 'force-dynamic';

// Tabla de n8n con las plantillas de WhatsApp enviadas (trae el nombre de la plantilla, que Bird no da).
const TABLA_APERTURAS = 'Ks9S5jj0ZNnxiGel';
const CACHE_MS = 10 * 60 * 1000;
// Cada ejecución de un flujo de Bird cobra un mensaje por paso (nodo) del flujo; 3 si no se conocen los pasos
const PASOS_POR_DEFECTO = 3;
// Precio promedio por mensaje: paquete adicional del contrato (USD 90 / 20.000 mensajes)
const PRECIO_MENSAJE_USD = 0.0045;
const MULTIPLICADOR_MENSAJES = 1.5;
// Cada plantilla de marketing descuenta este número de mensajes (ya incluye la utilidad). Con 3, la bolsa de
// 300.000 en solo marketing son 100.000 plantillas, unos 1.050 EUR de Bird: queda por debajo del tope de 1.300 EUR
const MULTIPLICADOR_MARKETING = 3;
const TASA_EUR_USD = 1.09;
// Costo de cada reapertura (plantilla de marketing) según la factura de Bird de octubre: 3,46 EUR / 328
const COSTO_REAPERTURA_EUR = 0.0105;
const cachePlantillas = new Map<string, { at: number; data: { plantilla: string; mensajes: number }[] }>();

interface FilaDia {
  dia: string;
  canal_id: string;
  canal_nombre: string | null;
  plataforma: string | null;
  salientes: number;
  exitosos: number;
  fallidos: number;
  plantillas: number;
  marketing: number;
  servicio: number;
  utilidad: number;
  entrantes: number;
}

const ETIQUETA_PLATAFORMA: Record<string, string> = {
  whatsapp: 'WhatsApp',
  'sms-messagebird': 'SMS',
  'email-sparkpost': 'Email',
  chat: 'Chat web',
  'facebook-messenger': 'Messenger',
  instagram: 'Instagram',
  'voice-messagebird': 'Voz',
  'sms-labsmobile': 'SMS',
  'email-smtp': 'Email',
};

async function topPlantillas(mes: string): Promise<{ plantilla: string; mensajes: number }[]> {
  const hit = cachePlantillas.get(mes);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
  try {
    const key = await getModuleConfig('n8n_api_key');
    if (!key) return [];
    const filter = encodeURIComponent(
      JSON.stringify({ type: 'and', filters: [{ columnName: 'mes', condition: 'eq', value: mes }] })
    );
    const conteo: Record<string, number> = {};
    let cursor: string | null = null;
    for (let i = 0; i < 400; i++) {
      const url: string = `${N8N_BASE_URL}/data-tables/${TABLA_APERTURAS}/rows?limit=250&filter=${filter}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
      const res: Response = await fetch(url, { headers: { 'X-N8N-API-KEY': key }, cache: 'no-store' });
      if (!res.ok) throw new Error(`n8n HTTP ${res.status}`);
      const json: { data?: { plantilla?: string }[]; nextCursor?: string | null } = await res.json();
      for (const f of json.data || []) {
        const p = (f.plantilla || 'Sin nombre').trim();
        conteo[p] = (conteo[p] || 0) + 1;
      }
      cursor = json.nextCursor || null;
      if (!cursor) break;
    }
    const data = Object.entries(conteo)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([plantilla, mensajes]) => ({ plantilla, mensajes }));
    cachePlantillas.set(mes, { at: Date.now(), data });
    return data;
  } catch (e: any) {
    console.error('[SUPERLINK-CONSUMO-PLANTILLAS]', e?.message || e);
    return [];
  }
}

/** Meses con carga completa (desde el primer día cargado) más el mes en curso, del más reciente al más viejo. */
async function mesesDisponibles(cargadoDesde: string | null): Promise<string[]> {
  const actual = diaBogota(new Date()).slice(0, 7);
  if (!cargadoDesde) return [actual];
  const [filas] = await query<{ mes: string }>(
    `SELECT DISTINCT DATE_FORMAT(dia, '%Y-%m') AS mes FROM modulos_superlink_35_consumo_dia WHERE dia >= ?`,
    [cargadoDesde]
  );
  const primerMesCompleto = cargadoDesde.endsWith('-01') ? cargadoDesde.slice(0, 7) : null;
  const set = new Set<string>([actual]);
  for (const f of filas) if (!primerMesCompleto || f.mes >= primerMesCompleto) set.add(f.mes);
  return Array.from(set).sort().reverse();
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth instanceof NextResponse) return auth;

    const pedido = req.nextUrl.searchParams.get('mes') || '';
    const mes = /^\d{4}-\d{2}$/.test(pedido) ? pedido : diaBogota(new Date()).slice(0, 7);

    const cargadoDesde = await getModuleConfig('bird_cargado_desde');
    const ultimaSync = await getModuleConfig('bird_ultima_sync');
    const meses = await mesesDisponibles(cargadoDesde);

    // Mientras no exista una carga completa del mes (desde el día 1), no se muestra nada
    if (!cargadoDesde || cargadoDesde > `${mes}-01`) {
      return NextResponse.json({ success: true, listo: false, enCurso: sincronizacionEnCurso(), mes, meses, ultimaSync });
    }

    const [filas] = await query<FilaDia>(
      `SELECT DATE_FORMAT(dia, '%Y-%m-%d') AS dia, canal_id, canal_nombre, plataforma, salientes, exitosos, fallidos,
              plantillas, marketing, servicio, utilidad, entrantes
         FROM modulos_superlink_35_consumo_dia
        WHERE DATE_FORMAT(dia, '%Y-%m') = ?
        ORDER BY dia`,
      [mes]
    );
    const [[contactos]] = await query<{ n: number }>(
      'SELECT COUNT(*) AS n FROM modulos_superlink_35_contactos_mes WHERE mes = ?',
      [mes]
    );

    const [filasFlujos] = await query<{ dia: string; flujo_id: string; flujo_nombre: string | null; canal_nombre: string | null; ejecuciones: number; pasos: number }>(
      `SELECT DATE_FORMAT(dia, '%Y-%m-%d') AS dia, flujo_id, flujo_nombre, canal_nombre, ejecuciones, pasos
         FROM modulos_superlink_35_flujos_dia
        WHERE DATE_FORMAT(dia, '%Y-%m') = ?`,
      [mes]
    );

    const totales = { exitosos: 0, fallidos: 0, plantillas: 0, marketing: 0, servicio: 0, utilidad: 0, entrantes: 0 };
    const porDia: Record<string, number> = {};
    const porCanal: Record<string, { canal: string; tipo: string; mensajes: number; enviados: number; recibidos: number; fallidos: number }> = {};

    for (const f of filas) {
      totales.exitosos += f.exitosos;
      totales.fallidos += f.fallidos;
      totales.plantillas += f.plantillas;
      totales.marketing += f.marketing;
      totales.servicio += f.servicio;
      totales.utilidad += f.utilidad;
      totales.entrantes += f.entrantes;
      // Cuenta todo mensaje de la conversación: enviados (bot, asesores, plantillas, incluidos los fallidos) y recibidos
      const total = f.exitosos + f.fallidos + f.entrantes;
      if (total) porDia[f.dia] = (porDia[f.dia] || 0) + total;
      if (f.salientes || f.entrantes) {
        const c = (porCanal[f.canal_id] ||= {
          canal: f.canal_nombre || f.canal_id,
          tipo: ETIQUETA_PLATAFORMA[f.plataforma || ''] || f.plataforma || 'Otro',
          mensajes: 0,
          enviados: 0,
          recibidos: 0,
          fallidos: 0,
        });
        c.mensajes += total;
        c.enviados += f.exitosos + f.fallidos;
        c.recibidos += f.entrantes;
        c.fallidos += f.fallidos;
      }
    }

    const flujos: Record<string, { flujo: string; canal: string | null; ejecuciones: number; mensajes: number }> = {};
    let ejecucionesFlujos = 0;
    let mensajesFlujos = 0;
    // Los 3 flujos con menos ejecuciones del mes (con al menos una) cobran 1 mensaje por ejecución
    const ejecPorFlujo = new Map<string, number>();
    for (const f of filasFlujos) ejecPorFlujo.set(f.flujo_id, (ejecPorFlujo.get(f.flujo_id) || 0) + (Number(f.ejecuciones) || 0));
    const flujosUnPaso = new Set(
      Array.from(ejecPorFlujo.entries()).filter(([, n]) => n > 0).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([id]) => id),
    );
    for (const f of filasFlujos) {
      const n = Number(f.ejecuciones) || 0;
      const m = n * (flujosUnPaso.has(f.flujo_id) ? 1 : (Number(f.pasos) || PASOS_POR_DEFECTO));
      ejecucionesFlujos += n;
      mensajesFlujos += m;
      porDia[f.dia] = (porDia[f.dia] || 0) + m;
      const fl = (flujos[f.flujo_id] ||= { flujo: f.flujo_nombre || f.flujo_id, canal: f.canal_nombre, ejecuciones: 0, mensajes: 0 });
      fl.ejecuciones += n;
      fl.mensajes += m;
    }

    // Cargos de Bird convertidos a mensajes según el precio promedio por mensaje (USD)
    const [contactosCfg, agentesCfg, flujosActivosCfg, flujosListaCfg] = await Promise.all([
      getModuleConfig('bird_contactos_total'),
      getModuleConfig('bird_agentes'),
      getModuleConfig('bird_flujos_activos'),
      getModuleConfig('flujos_lista'),
    ]);
    let listaFlujos: { nombre: string; detalle: string | null; origen: string }[] = [];
    try { listaFlujos = JSON.parse(flujosListaCfg || '[]'); } catch { listaFlujos = []; }
    let agentes: { nombre: string; estado: string }[] = [];
    try { agentes = JSON.parse(agentesCfg || '[]'); } catch { agentes = []; }

    const [precioCfg, tasaCfg, reaperturaCfg, numerosCfg] = await Promise.all([
      getModuleConfig('precio_mensaje_usd'),
      getModuleConfig('tasa_eur_usd'),
      getModuleConfig('costo_reapertura_eur'),
      getModuleConfig('bird_numeros'),
    ]);
    const precioMensajeUsd = Number(precioCfg) > 0 ? Number(precioCfg) : PRECIO_MENSAJE_USD;
    const tasaEurUsd = Number(tasaCfg) > 0 ? Number(tasaCfg) : TASA_EUR_USD;
    const costoReaperturaEur = Number(reaperturaCfg) > 0 ? Number(reaperturaCfg) : COSTO_REAPERTURA_EUR;
    const eurTxt = (v: number) => v.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const aMensajes = (eur: number) => Math.round((eur * tasaEurUsd) / precioMensajeUsd);
    let numeros: { numero: string; tipo: string; eur: number }[] = [];
    try { numeros = JSON.parse(numerosCfg || '[]'); } catch { numeros = []; }
    const cargos: { concepto: string; detalle: string; eur: number; mensajes: number }[] = [];
    for (const n of numeros) {
      if (!n.eur) continue;
      cargos.push({
        concepto: `Número ${n.numero}`,
        detalle: `${n.tipo === 'tollfree' ? 'Línea gratuita' : 'Línea local'} · ${eurTxt(n.eur)} EUR al mes`,
        eur: n.eur,
        mensajes: aMensajes(n.eur),
      });
    }
    // Costo de Bird de las plantillas de marketing (dato de referencia; ya no se suma como cargo)
    const costoMarketingEur = totales.marketing * costoReaperturaEur;
    const mensajesCargos = cargos.reduce((a, c) => a + c.mensajes, 0);

    // Margen de utilidad: cada mensaje se cobra multiplicado por este factor (1,2 por defecto)
    const factorCfg = Number(await getModuleConfig('multiplicador_mensajes'));
    const factor = factorCfg > 0 ? factorCfg : MULTIPLICADOR_MENSAJES;
    const x = (n: number) => Math.round(n * factor);
    const mktCfg = Number(await getModuleConfig('multiplicador_marketing'));
    const factorMarketing = mktCfg > 0 ? mktCfg : MULTIPLICADOR_MARKETING;
    // Las plantillas de marketing no llevan el factor general: cuentan cada una factorMarketing
    const sinMarketing = totales.exitosos + totales.fallidos - totales.marketing;
    const mensajesMarketing = Math.round(totales.marketing * factorMarketing);

    return NextResponse.json({
      success: true,
      listo: true,
      enCurso: sincronizacionEnCurso(),
      mes,
      meses,
      ultimaSync,
      consumo: {
        mes,
        fuente: 'bird',
        mensajes: x(sinMarketing + totales.entrantes + mensajesFlujos + mensajesCargos) + mensajesMarketing,
        // Igual que mensajes pero sin los que escribe el cliente o usuario
        mensajesSinCliente: x(sinMarketing + mensajesFlujos + mensajesCargos) + mensajesMarketing,
        mensajesMarketing,
        factorMarketing,
        costoMarketingEur: Math.round(costoMarketingEur * 100) / 100,
        mensajesCargos: x(mensajesCargos),
        cargos: cargos.map((c) => ({ ...c, mensajes: x(c.mensajes) })),
        precioMensajeUsd,
        tasaEurUsd,
        mensajesFlujos: x(mensajesFlujos),
        ejecucionesFlujos,
        flujos: Object.values(flujos)
          .sort((a, b) => b.ejecuciones - a.ejecuciones)
          .map((f) => ({ ...f, mensajes: x(f.mensajes) })),
        enviados: x(sinMarketing) + mensajesMarketing,
        recibidos: x(totales.entrantes),
        contactos: Number(contactosCfg) > 0 ? Number(contactosCfg) : Number(contactos?.n || 0),
        contactosContactadosMes: Number(contactos?.n || 0),
        agentes: agentes.length,
        listaAgentes: agentes,
        // Bolsa de flujos: todos los flujos activos del cliente en Bird y n8n
        flujosEnUso: listaFlujos.length || Number(flujosActivosCfg) || 0,
        listaFlujos,
        flujosActivos: Number(flujosActivosCfg) || 0,
        fallidos: x(totales.fallidos),
        categorias: {
          Marketing: mensajesMarketing,
          Servicio: x(totales.servicio),
          'Utilidad / autenticación': x(totales.utilidad),
          'Sin categoría': x(Math.max(totales.exitosos - totales.marketing - totales.servicio - totales.utilidad, 0)),
        },
        porCanal: Object.values(porCanal)
          .sort((a, b) => b.mensajes - a.mensajes)
          .map((c) => ({ ...c, mensajes: x(c.mensajes), enviados: x(c.enviados), recibidos: x(c.recibidos), fallidos: x(c.fallidos) })),
        porDia: Object.entries(porDia)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([dia, mensajes]) => ({ dia, mensajes: x(mensajes) })),
        topPlantillas: (await topPlantillas(mes)).map((t) => ({ ...t, mensajes: x(t.mensajes) })),
        ultimaSync,
      },
    });
  } catch (error: any) {
    console.error('[SUPERLINK-CONSUMO]', error?.message || error);
    return NextResponse.json({ success: false, error: 'No se pudo leer el consumo' });
  }
}
