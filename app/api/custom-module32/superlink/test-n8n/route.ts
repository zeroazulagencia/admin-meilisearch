import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/utils/api-auth';
import { getModuleConfig, N8N_BASE_URL } from '@/modules-custom/superlink/utils/config';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const denied = await requireAdmin(req);
    if (denied) return denied;

    const key = await getModuleConfig('n8n_api_key');
    if (!key) return NextResponse.json({ success: false, error: 'No hay API key de n8n guardada' });

    const res = await fetch(`${N8N_BASE_URL}/workflows?limit=1`, {
      headers: { 'X-N8N-API-KEY': key },
      cache: 'no-store',
    });
    if (!res.ok) {
      console.error('[SUPERLINK-TEST-N8N] HTTP', res.status);
      return NextResponse.json({ success: false, error: 'automation.zeroazul.com rechazó la API key' });
    }
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[SUPERLINK-TEST-N8N]', error?.message || error);
    return NextResponse.json({ success: false, error: 'No se pudo conectar con automation.zeroazul.com' });
  }
}
