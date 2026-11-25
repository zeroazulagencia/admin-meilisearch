import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { requireAuth } from '@/utils/api-auth';
import { getModuleConfig } from '@/modules-custom/superlink/utils/config';
import { diaBogota, sincronizacionEnCurso, sincronizarBird } from '@/modules-custom/superlink/utils/bird';

export const dynamic = 'force-dynamic';

function secretoOk(dado: string | null, esperado: string | null) {
  if (!dado || !esperado) return false;
  const a = Buffer.from(dado);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Lanza la sincronización del consumo desde Bird.
 * - Cron (cada hora): cabecera X-Cron-Secret. Recalcula ayer y hoy.
 * - Manual: sesión del admin o token de API; acepta ?desde=YYYY-MM-DD para recargar días anteriores.
 */
async function handler(req: NextRequest) {
  try {
    const esCron = secretoOk(req.headers.get('x-cron-secret'), await getModuleConfig('cron_secret'));
    if (!esCron) {
      const auth = await requireAuth(req);
      if (auth instanceof NextResponse) return auth;
    }

    if (sincronizacionEnCurso()) {
      return NextResponse.json({ ok: true, status: 'en_curso' });
    }

    const hoy = diaBogota(new Date());
    const ayer = diaBogota(new Date(Date.now() - 24 * 60 * 60 * 1000));
    const pedido = req.nextUrl.searchParams.get('desde') || '';
    const desde = !esCron && /^\d{4}-\d{2}-\d{2}$/.test(pedido) && pedido <= hoy ? pedido : ayer;

    // Corre en segundo plano: un mes completo tarda varios minutos
    sincronizarBird(desde, hoy).catch(() => {});
    return NextResponse.json({ ok: true, status: 'iniciada', desde, hasta: hoy }, { status: 202 });
  } catch (error: any) {
    console.error('[SUPERLINK-SYNC-BIRD]', error?.message || error);
    return NextResponse.json({ ok: false, error: 'No se pudo iniciar la sincronización' }, { status: 500 });
  }
}

export const GET = handler;
export const POST = handler;
