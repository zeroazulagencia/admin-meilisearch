import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';
import { requireAdmin } from '@/utils/api-auth';

// INCIDENTE 2026-12-05: este proxy no exigía sesión y aceptaba cualquier PUT hacia la API de
// n8n con la llave de dueño; así se editó un flujo con Execute Command y se obtuvo root.
// Ahora: solo admins del panel y solo las operaciones que usa el panel (utils/n8n.ts).

const N8N_CONFIG = {
  url: process.env.N8N_URL || 'https://automation.zeroazul.com/',
  apiKey: process.env.N8N_API_KEY || '',
};

const ID = '[A-Za-z0-9]{1,40}';
const GET_PERMITIDOS: RegExp[] = [
  /^workflows$/,
  new RegExp(`^workflows/${ID}$`),
  /^executions$/,
  /^executions\/[0-9]{1,15}$/,
  /^(data-tables|dataTables|data_tables|tables)$/,
];
const ACTIVAR = new RegExp(`^workflows/(${ID})/activate$`);

function rutaDe(params: { path: string[] }): string | null {
  const segs = params.path || [];
  if (segs.some((s) => !s || s === '.' || s === '..' || s.includes('\\') || s.includes('%'))) return null;
  return segs.join('/');
}

function errorN8n(error: any, path: string) {
  console.error('[N8N API] Error:', error.message, 'ruta:', path);
  return NextResponse.json(
    { error: error.message, details: error.response?.data || 'No hay detalles adicionales' },
    { status: error.response?.status || 500 }
  );
}

export async function GET(request: NextRequest, { params }: { params: { path: string[] } }) {
  const denegado = await requireAdmin(request);
  if (denegado) return denegado;
  const path = rutaDe(params);
  if (!path || !GET_PERMITIDOS.some((r) => r.test(path))) {
    return NextResponse.json({ error: 'Operación no permitida' }, { status: 403 });
  }
  try {
    const paramsObj = Object.fromEntries(request.nextUrl.searchParams);
    if (path === 'workflows' && !paramsObj.limit) paramsObj.limit = '100';
    const response = await axios.get(`${N8N_CONFIG.url}api/v1/${path}`, {
      headers: { 'X-N8N-API-KEY': N8N_CONFIG.apiKey, 'Content-Type': 'application/json' },
      params: paramsObj,
      timeout: 60000,
    });
    return NextResponse.json(response.data);
  } catch (error: any) {
    return errorN8n(error, path);
  }
}

// Solo activar/desactivar flujos: { active: boolean } -> POST /workflows/{id}/activate|deactivate
export async function PUT(request: NextRequest, { params }: { params: { path: string[] } }) {
  const denegado = await requireAdmin(request);
  if (denegado) return denegado;
  const path = rutaDe(params);
  const m = path ? path.match(ACTIVAR) : null;
  if (!m) return NextResponse.json({ error: 'Operación no permitida' }, { status: 403 });
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 });
  }
  if (typeof body?.active !== 'boolean') {
    return NextResponse.json({ error: 'Se espera { active: boolean }' }, { status: 400 });
  }
  const accion = body.active ? 'activate' : 'deactivate';
  try {
    const response = await axios.post(`${N8N_CONFIG.url}api/v1/workflows/${m[1]}/${accion}`, {}, {
      headers: { 'X-N8N-API-KEY': N8N_CONFIG.apiKey, 'Content-Type': 'application/json' },
      timeout: 60000,
    });
    return NextResponse.json(response.data);
  } catch (error: any) {
    return errorN8n(error, path!);
  }
}
