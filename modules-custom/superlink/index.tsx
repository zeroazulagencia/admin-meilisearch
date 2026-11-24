'use client';

import { useState } from 'react';
import { BOLSAS, MENSUALIDAD_COP, PAQUETE_EXTRA, type Bolsa } from './data/bolsas';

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

export default function ModSuperlink({ moduleData }: { moduleData: ModuleData }) {
  const [activeTab, setActiveTab] = useState<TabId>('inicio');
  const extraMensajes = PAQUETE_EXTRA.mensajes * PAQUETE_EXTRA.adquiridosEsteMes;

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
          <div className="bg-gradient-to-r from-purple-500 to-indigo-600 rounded-xl p-5 text-white flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-purple-100 text-sm">{moduleData.title} · {mesActual()}</p>
              <h3 className="text-2xl font-bold">Bolsa mensual adquirida</h3>
              <p className="text-purple-100 text-sm mt-1">Plataforma de Marketing + Plataforma de Soporte</p>
            </div>
            <div className="text-right">
              <p className="text-purple-100 text-xs uppercase tracking-wide">Mensualidad</p>
              <p className="text-2xl font-bold">${fmt(MENSUALIDAD_COP)} <span className="text-sm font-normal">COP + IVA</span></p>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg px-4 py-2">
            El consumo todavía no está conectado. Por ahora se muestran las bolsas incluidas en el contrato.
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {BOLSAS.map((b) => (
              <TarjetaBolsa key={b.id} bolsa={b} extra={b.id === 'mensajes' ? extraMensajes : 0} />
            ))}
          </div>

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
        </div>
      )}

      {activeTab === 'config' && (
        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-4">
          <h3 className="font-semibold text-gray-900">Configuración</h3>
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-sm text-gray-600">
            Aquí se configurará la fuente del consumo mensual cuando esté disponible.
          </div>
        </div>
      )}

      {activeTab === 'documentacion' && (
        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3 text-sm text-gray-700">
          <h3 className="font-semibold text-gray-900">Documentación</h3>
          <p>Las bolsas salen del Acuerdo comercial – Super link:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Plataforma de Marketing: hasta 100.000 contactos y 300.000 mensajes outbound al mes.</li>
            <li>Alcance base: hasta 10 agentes (usuarios).</li>
            <li>Plataforma de Soporte: hasta 3 flujos conversacionales.</li>
            <li>Mensajería adicional: 20.000 mensajes por USD 90.</li>
            <li>Mensualidad: $9.000.000 COP + IVA.</li>
          </ul>
          <p>Los valores se editan en <code>modules-custom/superlink/data/bolsas.ts</code>.</p>
        </div>
      )}
    </div>
  );
}
