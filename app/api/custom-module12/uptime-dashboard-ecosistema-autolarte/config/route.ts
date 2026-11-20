import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/utils/api-auth';
import { getAllModuleConfig, setModuleConfig } from '@/modules-custom/uptime-dashboard-ecosistema-autolarte/utils/config';

export const dynamic = 'force-dynamic';

const EDITABLE_KEYS = [
  'n8n_api_key', 'sigha_email', 'sigha_clave', 'outlook_client_id', 'outlook_client_secret',
  'meilisearch_bearer', 'tarjetav_basic_auth', 'intranet_basic_auth', 'carta_api_key',
];
const PUBLIC_KEYS = ['sigha_email', 'outlook_client_id'];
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
    console.error('[AUTOLARTE-CONFIG-GET]', error?.message || error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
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
      // Un secreto llega enmascarado (o vacio) si el usuario no lo cambio: no se sobrescribe
      // La mascara vieja ("********") la puede reenviar una pestana abierta antes del cambio
      if (!PUBLIC_KEYS.includes(key) && (value === '' || value.includes(MASK_CHAR) || /^\*+$/.test(value))) continue;
      await setModuleConfig(key, value || null);
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[AUTOLARTE-CONFIG-PUT]', error?.message || error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
