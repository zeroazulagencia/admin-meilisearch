import { getDbPool } from '@/utils/db';
import { getModuleConfig, N8N_BASE_URL, setModuleConfig } from './config';

const BIRD_API = 'https://api.bird.com';
const OFFSET_BOGOTA_MS = 5 * 60 * 60 * 1000; // Bogotá es UTC-5 todo el año
const FALLIDOS = new Set(['delivery_failed', 'sending_failed', 'failed', 'rejected']);

interface Canal {
  id: string;
  name?: string;
  platformId?: string;
}

interface Acumulado {
  salientes: number;
  exitosos: number;
  fallidos: number;
  plantillas: number;
  marketing: number;
  servicio: number;
  utilidad: number;
  entrantes: number;
}

const vacio = (): Acumulado => ({
  salientes: 0, exitosos: 0, fallidos: 0, plantillas: 0, marketing: 0, servicio: 0, utilidad: 0, entrantes: 0,
});

/** Día (YYYY-MM-DD) en hora de Bogotá para una fecha ISO. */
export function diaBogota(iso: string | Date): string {
  const t = typeof iso === 'string' ? Date.parse(iso) : iso.getTime();
  return new Date(t - OFFSET_BOGOTA_MS).toISOString().slice(0, 10);
}

/** Inicio (UTC) del día de Bogotá indicado. */
export function inicioDiaBogota(dia: string): Date {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + OFFSET_BOGOTA_MS);
}

async function credenciales() {
  const [key, workspace] = await Promise.all([getModuleConfig('bird_api_key'), getModuleConfig('bird_workspace_id')]);
  if (!key || !workspace) throw new Error('Faltan la API key o el Workspace ID de Bird');
  const auth = key.startsWith('AccessKey ') ? key : `AccessKey ${key}`;
  return { auth, workspace };
}

async function birdGet(auth: string, path: string, params: Record<string, string>) {
  const url = `${BIRD_API}${path}?${new URLSearchParams(params).toString()}`;
  for (let intento = 0; intento < 4; intento++) {
    const res = await fetch(url, { headers: { Authorization: auth }, cache: 'no-store' });
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 1500 * (intento + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`Bird HTTP ${res.status} en ${path}`);
    return res.json();
  }
  throw new Error(`Bird no respondió en ${path}`);
}

async function listarCanales(auth: string, workspace: string): Promise<Canal[]> {
  const canales: Canal[] = [];
  let token: string | undefined;
  for (let i = 0; i < 20; i++) {
    const d = await birdGet(auth, `/workspaces/${workspace}/channels`, { limit: '100', ...(token ? { pageToken: token } : {}) });
    canales.push(...(d.results || []));
    token = d.nextPageToken;
    if (!token || !d.results?.length) break;
  }
  return canales;
}

interface Flujo {
  id: string;
  name?: string;
  trigger?: { data?: { channelId?: string; channelIDs?: string[] } };
  publishedVersionStepCount?: number;
}

// Flujos de n8n que son herramientas internas de Zero Azul (no cuentan en la bolsa del cliente)
const N8N_INTERNOS = new Set(['6owW6lvoEn0iog5t']); // AUDITORÍA — SUPERLINK

/** Flujos activos de n8n del cliente: etiqueta SuperLink, sin los internos. */
async function flujosN8nCliente(): Promise<{ id: string; nombre: string; nodos: number }[]> {
  const key = await getModuleConfig('n8n_api_key');
  if (!key) throw new Error('Falta la API key de n8n');
  const res = await fetch(`${N8N_BASE_URL}/workflows?active=true&tags=SuperLink&limit=250`, {
    headers: { 'X-N8N-API-KEY': key }, cache: 'no-store',
  });
  if (!res.ok) throw new Error(`n8n HTTP ${res.status}`);
  const d = await res.json();
  return (d.data || [])
    .filter((w: any) => w.active && !N8N_INTERNOS.has(w.id))
    .map((w: any) => ({
      id: String(w.id),
      nombre: String(w.name),
      // Pasos = nodos del flujo, sin las notas
      nodos: (w.nodes || []).filter((n: any) => !String(n.type || '').includes('stickyNote')).length,
    }));
}

/** Ejecuciones por día (Bogotá) de un flujo de n8n entre startAt y endAt. */
async function contarEjecucionesN8n(workflowId: string, startAt: string, endAt: string) {
  const key = await getModuleConfig('n8n_api_key');
  const porDia = new Map<string, number>();
  let cursor: string | undefined;
  for (let i = 0; i < 2000; i++) {
    const url = `${N8N_BASE_URL}/executions?workflowId=${workflowId}&limit=250${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const res = await fetch(url, { headers: { 'X-N8N-API-KEY': key || '' }, cache: 'no-store' });
    if (!res.ok) throw new Error(`n8n HTTP ${res.status}`);
    const d = await res.json();
    let terminado = false;
    for (const e of d.data || []) {
      const t = new Date(e.startedAt).toISOString();
      if (t < startAt) { terminado = true; break; }
      if (t >= endAt) continue;
      const dia = diaBogota(t);
      porDia.set(dia, (porDia.get(dia) || 0) + 1);
    }
    cursor = d.nextCursor;
    if (terminado || !cursor || !d.data?.length) break;
  }
  return porDia;
}

async function listarFlujos(auth: string, workspace: string): Promise<Flujo[]> {
  const flujos: Flujo[] = [];
  let token: string | undefined;
  for (let i = 0; i < 20; i++) {
    const d = await birdGet(auth, `/workspaces/${workspace}/flows`, { limit: '100', ...(token ? { pageToken: token } : {}) });
    flujos.push(...(d.results || []));
    token = d.nextPageToken;
    if (!token || !d.results?.length) break;
  }
  return flujos;
}

/**
 * Cuenta por día (Bogotá) las ejecuciones de un flujo entre startAt y endAt.
 * Bird entrega las ejecuciones de la más reciente a la más antigua.
 */
async function contarEjecuciones(auth: string, workspace: string, flujoId: string, startAt: string, endAt: string) {
  const porDia = new Map<string, number>();
  let token: string | undefined;
  for (let i = 0; i < 5000; i++) {
    const d = await birdGet(auth, `/workspaces/${workspace}/flows/${flujoId}/runs`, {
      limit: '100', ...(token ? { pageToken: token } : {}),
    });
    let terminado = false;
    for (const r of d.results || []) {
      if (r.createdAt < startAt) { terminado = true; break; }
      if (r.createdAt >= endAt) continue;
      const dia = diaBogota(r.createdAt);
      porDia.set(dia, (porDia.get(dia) || 0) + 1);
    }
    token = d.nextPageToken;
    if (terminado || !token || !d.results?.length) break;
  }
  return porDia;
}

// Tabla de n8n donde los flujos de SuperLink registran cada envío (WhatsApp, SMS y correo)
const TABLA_REGISTRO_N8N = 'Ks9S5jj0ZNnxiGel';

const CANALES_EXTERNOS = [
  { id: 'labsmobile-sms', canal: 'SMS', name: 'SMS', platformId: 'sms-labsmobile' },
  { id: 'smtp-email', canal: 'Email', name: 'Correo SMTP Fibracorp', platformId: 'email-smtp' },
];

interface FilaRegistro {
  id: number;
  fecha: string;
  estado?: string;
  numero_contacto?: string;
  plantilla?: string;
  origen?: string;
  linea?: string;
  mensaje_id?: string;
}

/** Guarda en la tabla del módulo las filas de n8n (si n8n las borra, aquí quedan). */
async function guardarCopiaLocal(canal: string, filas: FilaRegistro[]) {
  const validas = filas.filter((f) => f.id && f.fecha && !Number.isNaN(Date.parse(f.fecha)));
  for (let i = 0; i < validas.length; i += 200) {
    const lote = validas.slice(i, i + 200);
    await getDbPool().query(
      `INSERT INTO modulos_superlink_35_envios_externos
        (n8n_id, canal, fecha, dia, mes, estado, numero_contacto, plantilla, origen, linea, mensaje_id)
       VALUES ${lote.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(',')}
       ON DUPLICATE KEY UPDATE estado = VALUES(estado)`,
      lote.flatMap((f) => {
        const dia = diaBogota(f.fecha);
        return [
          f.id, canal, new Date(f.fecha).toISOString().slice(0, 19).replace('T', ' '), dia, dia.slice(0, 7),
          f.estado || null, f.numero_contacto || null, (f.plantilla || '').slice(0, 255) || null,
          f.origen || null, f.linea || null, f.mensaje_id || null,
        ];
      })
    );
  }
}

interface FilaLocal {
  dia: string;
  estado: string | null;
  numero_contacto: string | null;
}

async function leerCopiaLocal(canal: string, desde: string, hasta: string): Promise<FilaLocal[]> {
  const [rows] = await getDbPool().query(
    `SELECT DATE_FORMAT(dia, '%Y-%m-%d') AS dia, estado, numero_contacto
       FROM modulos_superlink_35_envios_externos
      WHERE canal = ? AND dia BETWEEN ? AND ?`,
    [canal, desde, hasta]
  );
  return rows as FilaLocal[];
}

function mesesEntre(desde: string, hasta: string): string[] {
  const meses: string[] = [];
  let [y, m] = desde.slice(0, 7).split('-').map(Number);
  const fin = hasta.slice(0, 7);
  for (let i = 0; i < 24; i++) {
    const mes = `${y}-${String(m).padStart(2, '0')}`;
    meses.push(mes);
    if (mes >= fin) break;
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return meses;
}

async function leerRegistroN8n(canal: string, desde: string, hasta: string): Promise<FilaRegistro[]> {
  const key = await getModuleConfig('n8n_api_key');
  if (!key) throw new Error('Falta la API key de n8n');
  const filas: FilaRegistro[] = [];
  for (const mes of mesesEntre(desde, hasta)) {
    const filter = encodeURIComponent(JSON.stringify({
      type: 'and',
      filters: [
        { columnName: 'mes', condition: 'eq', value: mes },
        { columnName: 'canal', condition: 'eq', value: canal },
      ],
    }));
    let cursor: string | null = null;
    for (let i = 0; i < 400; i++) {
      const url: string = `${N8N_BASE_URL}/data-tables/${TABLA_REGISTRO_N8N}/rows?limit=250&filter=${filter}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
      const res: Response = await fetch(url, { headers: { 'X-N8N-API-KEY': key }, cache: 'no-store' });
      if (!res.ok) throw new Error(`n8n HTTP ${res.status}`);
      const json: { data?: FilaRegistro[]; nextCursor?: string | null } = await res.json();
      filas.push(...(json.data || []));
      cursor = json.nextCursor || null;
      if (!cursor) break;
    }
  }
  return filas;
}

let enCurso = false;

export function sincronizacionEnCurso() {
  return enCurso;
}

/**
 * Recalcula el consumo de los días de Bogotá entre `desde` y `hasta` (inclusive)
 * leyendo los mensajes de cada canal en Bird. Reemplaza lo guardado para esos días.
 */
export async function sincronizarBird(desde: string, hasta: string) {
  if (enCurso) return { ok: false as const, error: 'Ya hay una sincronización en curso' };
  enCurso = true;
  const inicio = Date.now();
  try {
    const { auth, workspace } = await credenciales();
    const canales = await listarCanales(auth, workspace);
    const startAt = inicioDiaBogota(desde).toISOString();
    const endAt = new Date(inicioDiaBogota(hasta).getTime() + 24 * 60 * 60 * 1000).toISOString();

    const porDiaCanal = new Map<string, Acumulado>(); // `${dia}|${canalId}`
    const contactos = new Set<string>(); // `${mes}|${contactoId}`
    let mensajes = 0;

    for (const canal of canales) {
      let token: string | undefined;
      for (let i = 0; i < 5000; i++) {
        const d = await birdGet(auth, `/workspaces/${workspace}/channels/${canal.id}/messages`, {
          limit: '100', startAt, endAt, ...(token ? { pageToken: token } : {}),
        });
        for (const m of d.results || []) {
          mensajes++;
          const dia = diaBogota(m.createdAt);
          const clave = `${dia}|${canal.id}`;
          const acc = porDiaCanal.get(clave) || vacio();
          // Los fallidos por falta de saldo en Bird no se cobran; los demás errores (Meta, número inválido) sí
          if (m.direction === 'outgoing' && FALLIDOS.has(m.status) && /no credit/i.test(String(m.reason || ''))) {
            porDiaCanal.set(clave, acc);
            continue;
          }
          if (m.direction === 'outgoing') {
            acc.salientes++;
            if (FALLIDOS.has(m.status)) {
              acc.fallidos++;
            } else {
              acc.exitosos++;
              if (m.template) acc.plantillas++;
              const cat = m.meta?.extraInformation?.conversation_category;
              if (cat === 'marketing') acc.marketing++;
              else if (cat === 'service') acc.servicio++;
              else if (cat === 'utility' || cat === 'authentication') acc.utilidad++;
              for (const c of m.receiver?.contacts || []) {
                if (c.id) contactos.add(`${dia.slice(0, 7)}|${c.id}`);
              }
            }
          } else {
            acc.entrantes++;
          }
          porDiaCanal.set(clave, acc);
        }
        token = d.nextPageToken;
        if (!token || !d.results?.length) break;
      }
    }

    // SMS (LabsMobile) y correos (SMTP) no pasan por Bird: se copian del registro de n8n a la tabla
    // del módulo y se cuentan desde esa copia, para no perderlos si se borran en n8n
    for (const ext of CANALES_EXTERNOS) {
      await guardarCopiaLocal(ext.canal, await leerRegistroN8n(ext.canal, desde, hasta));
      const filas = await leerCopiaLocal(ext.canal, desde, hasta);
      for (const f of filas) {
        mensajes++;
        const dia = f.dia;
        const clave = `${dia}|${ext.id}`;
        const acc = porDiaCanal.get(clave) || vacio();
        acc.salientes++;
        if (f.estado === 'error') {
          acc.fallidos++;
        } else {
          acc.exitosos++;
          if (f.numero_contacto) contactos.add(`${dia.slice(0, 7)}|${ext.canal}:${f.numero_contacto}`);
        }
        porDiaCanal.set(clave, acc);
      }
    }
    // Ejecuciones de los flujos de Bird: cada una cobra tantos mensajes como pasos tenga el flujo publicado
    const nombreCanal = new Map(canales.map((c) => [c.id, c.name || null]));
    const ejecuciones: { dia: string; flujo: Flujo; canal: string | null; n: number }[] = [];
    const todosFlujos = await listarFlujos(auth, workspace);
    const activosBird = todosFlujos.filter((f: any) => f.status === 'active');
    await setModuleConfig('bird_flujos_activos', String(activosBird.length));
    // Lista de flujos activos del cliente (Bird + n8n) para la bolsa de Flujos
    // Solo cuentan los flujos que apoyan la operación. El despliegue del agente IA por canal es la base
    // del servicio (Asistente IA del alcance base), no un flujo de la bolsa.
    const listaFlujos: { nombre: string; detalle: string | null; origen: string }[] = activosBird
      .filter((f: any) => !/AI Agent Deployment/i.test(String(f.name || '')))
      .map((f: any) => {
      const cid = f.trigger?.data?.channelId || f.trigger?.data?.channelIDs?.[0];
      return { nombre: f.name || f.id, detalle: (cid && nombreCanal.get(cid)) || null, origen: 'Bird' };
    });
    // Flujos de n8n del cliente: van a la bolsa de flujos y cada ejecución cobra tantos mensajes como nodos
    try {
      const n8n = await flujosN8nCliente();
      listaFlujos.push(...n8n.map((w) => ({ nombre: w.nombre, detalle: null, origen: 'n8n' })));
      await setModuleConfig('flujos_lista', JSON.stringify(listaFlujos));
      for (const w of n8n) {
        const porDia = await contarEjecucionesN8n(w.id, startAt, endAt);
        const flujo: Flujo = { id: `n8n:${w.id}`, name: w.nombre, publishedVersionStepCount: w.nodos };
        for (const [dia, n] of Array.from(porDia.entries())) ejecuciones.push({ dia, flujo, canal: 'n8n', n });
      }
    } catch (e) {
      console.error('[superlink] flujos n8n', e);
    }
    for (const flujo of todosFlujos) {
      const canalId = flujo.trigger?.data?.channelId || flujo.trigger?.data?.channelIDs?.[0];
      const canal = canalId ? nombreCanal.get(canalId) || null : null;
      const porDia = await contarEjecuciones(auth, workspace, flujo.id, startAt, endAt);
      for (const [dia, n] of Array.from(porDia.entries())) ejecuciones.push({ dia, flujo, canal, n });
    }

    // Agentes humanos del workspace (el agente de IA no ocupa cupo de usuario)
    try {
      const ag = await birdGet(auth, `/workspaces/${workspace}/agents`, { limit: '100' });
      const agentes = (ag.results || [])
        .filter((a: any) => a.type === 'user')
        .map((a: any) => ({ nombre: a.name, estado: a.status }));
      await setModuleConfig('bird_agentes', JSON.stringify(agentes));
    } catch (e: any) {
      console.error('[SUPERLINK-BIRD-AGENTES]', e?.message || e);
    }

    // Total de contactos de la base: Bird no da el total, hay que recorrerlos (unos 3 minutos),
    // por eso se recalcula como máximo cada 6 horas
    try {
      const ultimo = Date.parse((await getModuleConfig('bird_contactos_at')) || '');
      if (!ultimo || Date.now() - ultimo > 6 * 60 * 60 * 1000) {
        let total = 0;
        let token: string | undefined;
        for (let i = 0; i < 5000; i++) {
          const d = await birdGet(auth, `/workspaces/${workspace}/contacts`, { limit: '100', ...(token ? { pageToken: token } : {}) });
          total += (d.results || []).length;
          token = d.nextPageToken;
          if (!token || !d.results?.length) break;
        }
        await setModuleConfig('bird_contactos_total', String(total));
        await setModuleConfig('bird_contactos_at', new Date().toISOString());
      }
    } catch (e: any) {
      console.error('[SUPERLINK-BIRD-CONTACTOS]', e?.message || e);
    }

    // Números de la cuenta con su cargo mensual, y tasa EUR a USD para convertir cargos a mensajes
    try {
      const nums = await birdGet(auth, `/workspaces/${workspace}/numbers`, { limit: '100' });
      const numeros = (nums.results || []).map((n: any) => ({
        numero: n.number,
        tipo: n.type,
        eur: n.monthlyRecurringPrice ? n.monthlyRecurringPrice.amount * Math.pow(10, n.monthlyRecurringPrice.exponent) : 0,
      }));
      await setModuleConfig('bird_numeros', JSON.stringify(numeros));
    } catch (e: any) {
      console.error('[SUPERLINK-BIRD-NUMEROS]', e?.message || e);
    }
    try {
      const res = await fetch('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD', { cache: 'no-store' });
      const tasa = res.ok ? (await res.json())?.rates?.USD : null;
      if (typeof tasa === 'number' && tasa > 0) await setModuleConfig('tasa_eur_usd', String(tasa));
    } catch (e: any) {
      console.error('[SUPERLINK-TASA]', e?.message || e);
    }

    canales.push(...CANALES_EXTERNOS.map((c) => ({ id: c.id, name: c.name, platformId: c.platformId })));

    // Se escribe todo en una transacción: el módulo nunca ve una carga a medias
    const nombres = new Map(canales.map((c) => [c.id, c]));
    const conn = await getDbPool().getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('DELETE FROM modulos_superlink_35_consumo_dia WHERE dia BETWEEN ? AND ?', [desde, hasta]);
      for (const [clave, acc] of Array.from(porDiaCanal.entries())) {
        const [dia, canalId] = clave.split('|');
        const c = nombres.get(canalId);
        await conn.query(
          `INSERT INTO modulos_superlink_35_consumo_dia
            (dia, canal_id, canal_nombre, plataforma, salientes, exitosos, fallidos, plantillas, marketing, servicio, utilidad, entrantes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [dia, canalId, c?.name || null, c?.platformId || null, acc.salientes, acc.exitosos, acc.fallidos,
            acc.plantillas, acc.marketing, acc.servicio, acc.utilidad, acc.entrantes]
        );
      }
      await conn.query('DELETE FROM modulos_superlink_35_flujos_dia WHERE dia BETWEEN ? AND ?', [desde, hasta]);
      for (const e of ejecuciones) {
        await conn.query(
          `INSERT INTO modulos_superlink_35_flujos_dia (dia, flujo_id, flujo_nombre, canal_nombre, ejecuciones, pasos)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [e.dia, e.flujo.id, (e.flujo.name || '').slice(0, 255) || null, e.canal, e.n, Number(e.flujo.publishedVersionStepCount) || 0]
        );
      }
      const lista = Array.from(contactos);
      for (let i = 0; i < lista.length; i += 500) {
        const lote = lista.slice(i, i + 500).map((v) => v.split('|'));
        await conn.query(
          `INSERT IGNORE INTO modulos_superlink_35_contactos_mes (mes, contacto_id) VALUES ${lote.map(() => '(?, ?)').join(',')}`,
          lote.flat()
        );
      }
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    // Desde qué día hay datos completos: el módulo solo muestra meses cubiertos desde el día 1
    const cargadoDesde = await getModuleConfig('bird_cargado_desde');
    if (!cargadoDesde || desde < cargadoDesde) await setModuleConfig('bird_cargado_desde', desde);
    await setModuleConfig('bird_ultima_sync', new Date().toISOString());
    const resumen = { canales: canales.length, mensajes, segundos: Math.round((Date.now() - inicio) / 1000) };
    console.log('[SUPERLINK-BIRD-SYNC]', desde, hasta, resumen);
    return { ok: true as const, ...resumen };
  } catch (e: any) {
    console.error('[SUPERLINK-BIRD-SYNC]', e?.message || e);
    return { ok: false as const, error: 'No se pudo sincronizar con Bird' };
  } finally {
    enCurso = false;
  }
}
