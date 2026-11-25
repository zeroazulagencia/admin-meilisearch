'use client';

import { useEffect, useRef, useState } from 'react';
import { BOLSAS, PAQUETE_EXTRA, type Bolsa } from './data/bolsas';

type TabId = 'inicio' | 'config' | 'documentacion';

interface ModuleData {
  id: number;
  title: string;
  folder_name: string;
  description?: string | null;
  agent_name?: string;
  agent_id?: number;
}

const tabs: { id: TabId; label: string }[] = [
  { id: 'inicio', label: 'Bolsas del mes' },
  { id: 'config', label: 'Configuración' },
  { id: 'documentacion', label: 'Documentación' },
];

const fmt = (n: number) => n.toLocaleString('es-CO');

const mesActual = () => {
  const s = new Date().toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function colorPorUso(pct: number) {
  if (pct >= 90) return '#dc2626';
  if (pct >= 70) return '#d97706';
  return '#4f46e5';
}

function Anillo({ pct, sinDatos }: { pct: number; sinDatos: boolean }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const usado = Math.min(pct, 100);
  return (
    <svg viewBox="0 0 120 120" className="w-32 h-32 -rotate-90">
      <circle cx="60" cy="60" r={r} fill="none" stroke="#e5e7eb" strokeWidth="12" />
      {!sinDatos && (
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={colorPorUso(pct)}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${(usado / 100) * c} ${c}`}
        />
      )}
    </svg>
  );
}

function TarjetaBolsa({ bolsa, extra }: { bolsa: Bolsa; extra: number }) {
  const total = bolsa.incluido + extra;
  const sinDatos = bolsa.consumido === null;
  const consumido = bolsa.consumido ?? 0;
  const pct = total > 0 ? (consumido / total) * 100 : 0;
  const disponible = Math.max(total - consumido, 0);

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col gap-4">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{bolsa.plan}</p>
        <h4 className="text-base font-semibold text-gray-900">{bolsa.nombre}</h4>
      </div>

      <div className="flex items-center gap-5">
        <div className="relative shrink-0">
          <Anillo pct={pct} sinDatos={sinDatos} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            {sinDatos ? (
              <span className="text-xs text-gray-400 text-center leading-tight">Sin<br />consumo</span>
            ) : (
              <>
                <span className="text-xl font-bold text-gray-900">{pct.toFixed(0)}%</span>
                <span className="text-[11px] text-gray-500">usado</span>
              </>
            )}
          </div>
        </div>

        <dl className="text-sm space-y-2 min-w-0">
          <div>
            <dt className="text-gray-500">Bolsa mensual</dt>
            <dd className="font-semibold text-gray-900">{fmt(total)} {bolsa.unidad}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Consumido</dt>
            <dd className="font-semibold text-gray-900">{sinDatos ? 'Pendiente' : fmt(consumido)}</dd>
          </div>
          <div>
            <dt className="text-gray-500">Disponible</dt>
            <dd className="font-semibold text-gray-900">{sinDatos ? fmt(total) : fmt(disponible)}</dd>
          </div>
        </dl>
      </div>

      {extra > 0 && (
        <p className="text-xs text-indigo-700 bg-indigo-50 rounded-md px-2 py-1">
          Incluye {fmt(extra)} {bolsa.unidad} de paquetes extra
        </p>
      )}
      {bolsa.nota && <p className="text-xs text-gray-500">{bolsa.nota}</p>}
    </div>
  );
}

const API_BASE = '/api/custom-module32/superlink';

type Aviso = { type: 'success' | 'error'; text: string } | null;

function Campo({
  label,
  ayuda,
  value,
  onChange,
  secreto,
  placeholder,
}: {
  label: string;
  ayuda?: string;
  value: string;
  onChange: (v: string) => void;
  secreto?: boolean;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input
        type={secreto ? 'password' : 'text'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={(e) => secreto && e.target.value.includes('•') && onChange('')}
        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono"
        placeholder={placeholder}
        autoComplete="off"
      />
      {ayuda && <p className="text-xs text-gray-500 mt-1">{ayuda}</p>}
    </div>
  );
}

function ConfigTab() {
  const [config, setConfig] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [avisoN8n, setAvisoN8n] = useState<Aviso>(null);

  const cargar = () =>
    fetch(`${API_BASE}/config/`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success) setConfig(data.config);
        else setAviso({ type: 'error', text: data.error || 'No se pudo cargar la configuración' });
      })
      .catch(() => setAviso({ type: 'error', text: 'No se pudo cargar la configuración' }))
      .finally(() => setLoading(false));

  useEffect(() => {
    cargar();
  }, []);

  const set = (key: string) => (v: string) => setConfig((c) => ({ ...c, [key]: v }));

  const guardar = async () => {
    setSaving(true);
    setAviso(null);
    try {
      const res = await fetch(`${API_BASE}/config/`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const data = await res.json().catch(() => ({ success: false, error: 'No se pudo guardar la configuración' }));
      setAviso({ type: data.success ? 'success' : 'error', text: data.success ? 'Configuración guardada' : data.error });
      if (data.success) cargar();
    } catch {
      setAviso({ type: 'error', text: 'No se pudo guardar la configuración' });
    } finally {
      setSaving(false);
    }
  };

  const probarN8n = async () => {
    setTesting(true);
    setAvisoN8n(null);
    try {
      const res = await fetch(`${API_BASE}/test-n8n/`, { method: 'POST' });
      const data = await res.json().catch(() => ({ success: false, error: 'No se pudo probar la conexión' }));
      setAvisoN8n({ type: data.success ? 'success' : 'error', text: data.success ? 'Conexión correcta' : data.error });
    } catch {
      setAvisoN8n({ type: 'error', text: 'No se pudo probar la conexión' });
    } finally {
      setTesting(false);
    }
  };

  const Mensaje = ({ a }: { a: Aviso }) =>
    a ? (
      <p className={`text-sm ${a.type === 'success' ? 'text-green-700' : 'text-red-600'}`}>{a.text}</p>
    ) : null;

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando...</div>;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="font-semibold text-gray-900">n8n · automation.zeroazul.com</h3>
          <p className="text-sm text-gray-500">La misma API key que ya se usa en Workers.</p>
        </div>
        <Campo
          label="API Key"
          value={config['n8n_api_key'] || ''}
          onChange={set('n8n_api_key')}
          secreto
          placeholder="eyJhbGci..."
          ayuda="Se muestra enmascarada. Para cambiarla, haz clic y pega la nueva."
        />
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={probarN8n}
            disabled={testing}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
          >
            {testing ? 'Probando...' : 'Probar conexión'}
          </button>
          <Mensaje a={avisoN8n} />
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="font-semibold text-gray-900">Bird</h3>
          <p className="text-sm text-gray-500">Credenciales de la API de Bird para traer el consumo.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Campo
            label="API Key (Access Key)"
            value={config['bird_api_key'] || ''}
            onChange={set('bird_api_key')}
            secreto
            placeholder="Pendiente"
          />
          <Campo
            label="Workspace ID"
            value={config['bird_workspace_id'] || ''}
            onChange={set('bird_workspace_id')}
            placeholder="Pendiente"
          />
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="font-semibold text-gray-900">LabsMobile</h3>
          <p className="text-sm text-gray-500">Cuenta de SMS que usan los flujos de recuperación.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Campo
            label="Usuario"
            value={config['labsmobile_usuario'] || ''}
            onChange={set('labsmobile_usuario')}
            placeholder="correo@dominio.com"
          />
          <Campo
            label="API token"
            value={config['labsmobile_token'] || ''}
            onChange={set('labsmobile_token')}
            secreto
            placeholder="Pendiente"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={guardar}
          disabled={saving}
          className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? 'Guardando...' : 'Guardar'}
        </button>
        <Mensaje a={aviso} />
      </div>
    </div>
  );
}

interface Consumo {
  mes: string;
  mensajes: number;
  contactos: number;
  fallidos: number;
  categorias: Record<string, number>;
  enviados: number;
  recibidos: number;
  porCanal: { canal: string; tipo: string; mensajes: number; enviados: number; recibidos: number; fallidos: number }[];
  porDia: { dia: string; mensajes: number }[];
  topPlantillas: { plantilla: string; mensajes: number }[];
  ultimaSync: string | null;
}

function ListaValores({ titulo, items }: { titulo: string; items: { nombre: string; detalle?: string; valor: number }[] }) {
  return (
    <div>
      <h4 className="text-sm font-semibold text-gray-900">{titulo}</h4>
      <ul className="mt-2 space-y-2 text-sm">
        {items.map((i) => (
          <li key={i.nombre + (i.detalle || '')} className="flex justify-between gap-3">
            <span className="min-w-0">
              <span className="text-gray-700 truncate block" title={i.nombre}>{i.nombre}</span>
              {i.detalle && <span className="text-xs text-gray-400">{i.detalle}</span>}
            </span>
            <span className="font-semibold text-gray-900 shrink-0">{fmt(i.valor)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EnviosPorDia({ porDia }: { porDia: Consumo['porDia'] }) {
  if (porDia.length === 0) {
    return <p className="text-sm text-gray-500">Todavía no hay envíos este mes.</p>;
  }
  const max = Math.max(...porDia.map((d) => d.mensajes));
  return (
    <div className="flex items-end gap-1 h-40">
      {porDia.map((d) => (
        <div key={d.dia} className="flex-1 min-w-0 flex flex-col items-center gap-1 group">
          <span className="text-[10px] text-gray-500 opacity-0 group-hover:opacity-100">{fmt(d.mensajes)}</span>
          <div
            className="w-full bg-indigo-500 rounded-t"
            style={{ height: `${Math.max((d.mensajes / max) * 100, 2)}%` }}
            title={`${d.dia}: ${fmt(d.mensajes)} mensajes`}
          />
          <span className="text-[10px] text-gray-400">{d.dia.slice(8, 10)}</span>
        </div>
      ))}
    </div>
  );
}

export default function ModSuperlink({ moduleData }: { moduleData: ModuleData }) {
  const [activeTab, setActiveTab] = useState<TabId>('inicio');
  const [consumo, setConsumo] = useState<Consumo | null>(null);
  const [cargandoConsumo, setCargandoConsumo] = useState(true);
  const [errorConsumo, setErrorConsumo] = useState<string | null>(null);
  const extraMensajes = PAQUETE_EXTRA.mensajes * PAQUETE_EXTRA.adquiridosEsteMes;

  const [sincronizando, setSincronizando] = useState(false);
  const montado = useRef(true);

  /** Lee el consumo guardado. Devuelve si hay una sincronización en curso y cuándo fue la última. */
  const cargarConsumo = async (): Promise<{ enCurso: boolean; ultimaSync: string | null }> => {
    setCargandoConsumo(true);
    setErrorConsumo(null);
    try {
      const data = await fetch(`${API_BASE}/consumo/`).then((r) => r.json());
      if (!data.success) {
        setErrorConsumo(data.error || 'No se pudo cargar el consumo');
        return { enCurso: false, ultimaSync: null };
      }
      if (data.listo) setConsumo(data.consumo);
      return { enCurso: !!data.enCurso, ultimaSync: data.consumo?.ultimaSync ?? null };
    } catch {
      setErrorConsumo('No se pudo cargar el consumo');
      return { enCurso: false, ultimaSync: null };
    } finally {
      setCargandoConsumo(false);
    }
  };

  /** Espera a que termine la sincronización en curso y recarga los datos. */
  const esperarSincronizacion = async () => {
    setSincronizando(true);
    try {
      for (let i = 0; i < 120 && montado.current; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        const estado = await cargarConsumo();
        if (!estado.enCurso) return;
      }
    } finally {
      if (montado.current) setSincronizando(false);
    }
  };

  const sincronizar = async () => {
    if (sincronizando) return;
    setErrorConsumo(null);
    setSincronizando(true);
    try {
      const res = await fetch(`${API_BASE}/sync-bird/`, { method: 'POST' });
      const data = await res.json().catch(() => ({ ok: false }));
      if (!data.ok) {
        setErrorConsumo(data.error || 'No se pudo iniciar la sincronización');
        setSincronizando(false);
        return;
      }
    } catch {
      setErrorConsumo('No se pudo iniciar la sincronización');
      setSincronizando(false);
      return;
    }
    await esperarSincronizacion();
  };

  useEffect(() => {
    montado.current = true;
    (async () => {
      const estado = await cargarConsumo();
      if (estado.enCurso) {
        await esperarSincronizacion();
        return;
      }
      // Si el cron no ha corrido en la última hora y media, se sincroniza solo
      const vieja = !estado.ultimaSync || Date.now() - Date.parse(estado.ultimaSync) > 90 * 60 * 1000;
      if (vieja) await sincronizar();
    })();
    return () => {
      montado.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bolsas: Bolsa[] = BOLSAS.map((b) => {
    if (!consumo) return b;
    if (b.id === 'mensajes') return { ...b, consumido: consumo.mensajes };
    if (b.id === 'contactos') return { ...b, consumido: consumo.contactos };
    return b;
  });

  return (
    <div className="w-full p-4 md:p-6 space-y-4">
      <div className="flex gap-1 border-b border-gray-200 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${
              activeTab === t.id
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'inicio' && (
        <div className="space-y-4">
          <div>
            <h3 className="text-xl font-semibold text-gray-900">Bolsa mensual adquirida</h3>
            <p className="text-sm text-gray-500">
              {mesActual()} · Plataforma de Marketing + Plataforma de Soporte
            </p>
          </div>

          {(!consumo || sincronizando) && (
            <div className="bg-white border border-gray-200 rounded-xl p-8 text-center space-y-3">
              <p className="text-gray-700 font-medium">
                {errorConsumo || (sincronizando ? 'Sincronizando el consumo de todas las plataformas' : 'Cargando el consumo de todas las plataformas')}
              </p>
              <p className="text-sm text-gray-500">
                Los datos se muestran cuando la carga del mes esté completa.
              </p>
              <button
                type="button"
                onClick={sincronizar}
                disabled={sincronizando}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
              >
                {sincronizando ? 'Sincronizando...' : 'Sincronizar'}
              </button>
            </div>
          )}

          {consumo && !sincronizando && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-red-600">{errorConsumo}</p>
            <button
              type="button"
              onClick={sincronizar}
              disabled={sincronizando}
              className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              {sincronizando ? 'Sincronizando...' : 'Sincronizar'}
            </button>
          </div>
          )}

          {consumo && !sincronizando && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {bolsas.map((b) => (
              <TarjetaBolsa key={b.id} bolsa={b} extra={b.id === 'mensajes' ? extraMensajes : 0} />
            ))}
          </div>
          )}

          {consumo && !sincronizando && (
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="bg-white border border-gray-200 rounded-xl p-5 lg:col-span-2 space-y-3">
                <h4 className="text-base font-semibold text-gray-900">Mensajes por día</h4>
                <EnviosPorDia porDia={consumo.porDia} />
              </div>
              <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-5">
                <ListaValores
                  titulo="Mensajes por canal"
                  items={consumo.porCanal.map((c) => ({
                    nombre: c.canal,
                    detalle: `${c.tipo} · ${fmt(c.enviados)} enviados, ${fmt(c.recibidos)} recibidos${c.fallidos ? ` · ${fmt(c.fallidos)} fallidos (no cuentan)` : ''}`,
                    valor: c.mensajes,
                  }))}
                />
                <ListaValores
                  titulo="Categoría de WhatsApp"
                  items={Object.entries(consumo.categorias)
                    .filter(([, n]) => n > 0)
                    .map(([nombre, valor]) => ({ nombre, valor }))}
                />
              </div>
            </div>
          )}

          {consumo && !sincronizando && consumo.topPlantillas.length > 0 && (
            <div className="bg-white border border-gray-200 rounded-xl p-5">
              <ListaValores
                titulo="Plantillas de marketing más enviadas"
                items={consumo.topPlantillas.map((p) => ({ nombre: p.plantilla, valor: p.mensajes }))}
              />
            </div>
          )}

          {consumo && !sincronizando && (
          <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h4 className="text-base font-semibold text-gray-900">Paquete de mensajes adicional</h4>
              <p className="text-sm text-gray-500">
                Se activa cuando el consumo del mes supera los mensajes incluidos.
              </p>
            </div>
            <div className="flex gap-6 text-sm">
              <div>
                <p className="text-gray-500">Paquete</p>
                <p className="font-semibold text-gray-900">{fmt(PAQUETE_EXTRA.mensajes)} mensajes</p>
              </div>
              <div>
                <p className="text-gray-500">Valor</p>
                <p className="font-semibold text-gray-900">USD {PAQUETE_EXTRA.precioUsd}</p>
              </div>
              <div>
                <p className="text-gray-500">Comprados este mes</p>
                <p className="font-semibold text-gray-900">{PAQUETE_EXTRA.adquiridosEsteMes}</p>
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      {activeTab === 'config' && <ConfigTab />}

      {activeTab === 'documentacion' && (
        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3 text-sm text-gray-700">
          <h3 className="font-semibold text-gray-900">Documentación</h3>
          <p>Las bolsas salen del Acuerdo comercial – Super link:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Plataforma de Marketing: hasta 100.000 contactos y 300.000 mensajes outbound al mes.</li>
            <li>Alcance base: hasta 10 agentes (usuarios).</li>
            <li>Plataforma de Soporte: hasta 3 flujos conversacionales.</li>
            <li>Mensajería adicional: 20.000 mensajes por USD 90.</li>
          </ul>
          <p>Los valores se editan en <code>modules-custom/superlink/data/bolsas.ts</code>.</p>
        </div>
      )}
    </div>
  );
}
