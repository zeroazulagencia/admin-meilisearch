import { query } from '@/utils/db';

const MODULE_CONFIG_TABLE = 'modulos_superlink_35_config';

export const N8N_BASE_URL = 'https://automation.zeroazul.com/api/v1';

export async function getModuleConfig(key: string): Promise<string | null> {
  try {
    const [rows] = await query<{ config_value: string | null }>(
      `SELECT config_value FROM ${MODULE_CONFIG_TABLE} WHERE config_key = ? LIMIT 1`,
      [key]
    );
    return rows[0]?.config_value ?? null;
  } catch (e) {
    console.error('[SUPERLINK-CONFIG] Error:', e);
    return null;
  }
}

export async function setModuleConfig(key: string, value: string | null): Promise<void> {
  await query(
    `INSERT INTO ${MODULE_CONFIG_TABLE} (config_key, config_value, is_encrypted) VALUES (?, ?, FALSE)
     ON DUPLICATE KEY UPDATE config_value = VALUES(config_value), is_encrypted = FALSE`,
    [key, value]
  );
}

export async function getAllModuleConfig(): Promise<Record<string, string | null>> {
  try {
    const [rows] = await query<{ config_key: string; config_value: string | null }>(
      `SELECT config_key, config_value FROM ${MODULE_CONFIG_TABLE}`
    );
    const result: Record<string, string | null> = {};
    for (const row of rows) result[row.config_key] = row.config_value;
    return result;
  } catch (e) {
    console.error('[SUPERLINK-CONFIG] Error:', e);
    return {};
  }
}
