import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/utils/api-auth';
import { getAllModuleConfig, setModuleConfig } from '@/modules-custom/superlink/utils/config';

export const dynamic = 'force-dynamic';

const EDITABLE_KEYS = ['n8n_api_key', 'bird_api_key', 'bird_workspace_id', 'labsmobile_usuario', 'labsmobile_token', 'precio_mensaje_usd', 'costo_reapertura_eur', 'multiplicador_mensajes', 'multiplicador_marketing'];
const PUBLIC_KEYS = ['bird_workspace_id', 'labsmobile_usuario', 'precio_mensaje_usd', 'costo_reapertura_eur', 'multiplicador_mensajes', 'multiplicador_marketing'];
const MASK_CHAR = '•';

function enmascarar(value: string | null): string {
  if (!value) return '';
  return MASK_CHAR.repeat(8) + value.slice(-4);
}

export async function GET(req: NextRequest) {
  try {
    const denied = await requireAdmin(req);
    if (denied) return denied;

    const config = await getAllModuleConfig();
    const masked: Record<string, string> = {};
    for (const key of EDITABLE_KEYS) {
      const value = config[key] ?? null;
      masked[key] = PUBLIC_KEYS.includes(key) ? (value ?? '') : enmascarar(value);
    }
    return NextResponse.json({ success: true, config: masked });
  } catch (error: any) {
    console.error('[SUPERLINK-CONFIG-GET]', error?.message || error);
    return NextResponse.json({ success: false, error: 'No se pudo cargar la configuración' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const denied = await requireAdmin(req);
    if (denied) return denied;

    const body = await req.json().catch(() => ({}));
    for (const key of EDITABLE_KEYS) {
      if (body[key] === undefined) continue;
      const value = String(body[key] ?? '').trim();
      // Un secreto llega enmascarado (o vacío) si no se cambió: no se sobrescribe
      if (!PUBLIC_KEYS.includes(key) && (value === '' || value.includes(MASK_CHAR))) continue;
      await setModuleConfig(key, value || null);
    }
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[SUPERLINK-CONFIG-PUT]', error?.message || error);
    return NextResponse.json({ success: false, error: 'No se pudo guardar la configuración' }, { status: 500 });
  }
}
