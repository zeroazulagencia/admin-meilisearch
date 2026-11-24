'use client';

import { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import ProtectedLayout from '@/components/ProtectedLayout';
import ModuleLoading from '@/components/ModuleLoading';

// Static imports for known modules
import ModSuperlink from '@/modules-custom/superlink';
import ModSincronizadorRepuestosRepuestera from '@/modules-custom/sincronizador-repuestos-repuestera';
import ModPreciosDinamicosUbicacionShopify from '@/modules-custom/precios-dinamicos-ubicacion-shopify';
import ModSaraV2 from '@/modules-custom/sara-v2';
import ModAnalizadorGapSeoGeo from '@/modules-custom/analizador-gap-seo-geo';
import ModClientFinder from '@/modules-custom/client-finder';
import ModVerificadorMobilia from '@/modules-custom/verificador-mobilia';
import ModModulo15 from '@/modules-custom/modulo-15';
import ModPuenteShopifyMiPaquete from '@/modules-custom/puente-shopify-mi-paquete';
import ModPagosAutolarteWompi from '@/modules-custom/pagos-autolarte-wompi';
import ModHolaMundo from '@/modules-custom/hola-mundo';
import ModLogLeadsSuvi from '@/modules-custom/log-leads-suvi';
import ModGeneradorCartaLaboral from '@/modules-custom/generador-carta-laboral';
import ModConsultaCumpleanos from '@/modules-custom/consulta-de-cumplea-os';
import ModLlamadaSara from '@/modules-custom/llamada-sara';
import ModSuviOpportunity from '@/modules-custom/suvi-opportunity';
import ModBackupDropbox from '@/modules-custom/backup-dropbox';
import ModBiuryPagos from '@/modules-custom/biury-pagos';
import ModGeneradorBackupsMeilisearch from '@/modules-custom/generador-de-backups-meilisearch';
import ModSyncDataTablerosGain from '@/modules-custom/sync-data-tableros-gain';
import ModSistemaCambioFondosPlacas from '@/modules-custom/sistema-de-cambio-de-fondos-y-placas';
import ModUptimeDashboard from '@/modules-custom/uptime-dashboard-ecosistema-autolarte';
import ModEndpointsAnaliticaBiury from '@/modules-custom/endpoints-anal-tica-biury';
import ModPreciosCondicionalesNDeSantander from '@/modules-custom/precios-condicionales-n-de-santander';
import ModMonitorWebCFA from '@/modules-custom/monitor-web-cfa';
import ModSincronizadorUsadosAutolarte from '@/modules-custom/sincronizador-usados-autolarte';
import ModGeneradorFacturasAutolarte from '@/modules-custom/generador-de-facturas-autolarte-zero-llc';
import ModAnalisisStatusServidor from '@/modules-custom/analisis-y-status-servidor';
import ModBridgeSiigo from '@/modules-custom/bridge-siigo';
import ModForocpiExportacionRegistros from '@/modules-custom/forocpi-exportacion-registros';
import ModAuditoriaAgentes from '@/modules-custom/auditoria-agentes';

const MODULES_MAP: Record<string, any> = {
  'verificador-mobilia': ModVerificadorMobilia,
  'modulo-15': ModModulo15,
  'pagos-autolarte-wompi': ModPagosAutolarteWompi,
  'puente-shopify-mi-paquete': ModPuenteShopifyMiPaquete,
  'hola-mundo': ModHolaMundo,
  'log-leads-suvi': ModLogLeadsSuvi,
  'generador-carta-laboral': ModGeneradorCartaLaboral,
  'consulta-de-cumplea-os': ModConsultaCumpleanos,
  'llamada-sara': ModLlamadaSara,
  'suvi-opportunity': ModSuviOpportunity,
  'backup-dropbox': ModBackupDropbox,
  'biury-pagos': ModBiuryPagos,
  'generador-de-backups-meilisearch': ModGeneradorBackupsMeilisearch,
  'sync-data-tableros-gain': ModSyncDataTablerosGain,
  'sistema-de-cambio-de-fondos-y-placas': ModSistemaCambioFondosPlacas,
  'uptime-dashboard-ecosistema-autolarte': ModUptimeDashboard,
  'endpoints-anal-tica-biury': ModEndpointsAnaliticaBiury,
  'precios-condicionales-n-de-santander': ModPreciosCondicionalesNDeSantander,
  'monitor-web-cfa': ModMonitorWebCFA,
  'sincronizador-usados-autolarte': ModSincronizadorUsadosAutolarte,
  'generador-de-facturas-autolarte-zero-llc': ModGeneradorFacturasAutolarte,
  'analisis-y-status-servidor': ModAnalisisStatusServidor,
  'bridge-siigo': ModBridgeSiigo,
  'forocpi-exportacion-registros': ModForocpiExportacionRegistros,
  'auditoria-agentes': ModAuditoriaAgentes,
  'client-finder': ModClientFinder,
  'analizador-gap-seo-geo': ModAnalizadorGapSeoGeo,
  'sara-v2': ModSaraV2,
  'precios-dinamicos-ubicacion-shopify': ModPreciosDinamicosUbicacionShopify,
  'sincronizador-repuestos-repuestera': ModSincronizadorRepuestosRepuestera,
  'superlink': ModSuperlink,
};

interface Module {
  id: number;
  title: string;
  folder_name: string;
  description: string | null;
  agent_name: string;
  client_name?: string;
}

export default function ModuleDetailPage() {
  const params = useParams();
  const router = useRouter();
  const moduleId = params?.id;

  const [module, setModule] = useState<Module | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ModuleComponent, setModuleComponent] = useState<any>(null);
  const [loadingComponent, setLoadingComponent] = useState(true);

  useEffect(() => {
    if (!moduleId) return;

    const loadModule = async () => {
      try {
        setLoading(true);
        console.log('[MODULE DETAIL] Loading module ID:', moduleId);
        const res = await fetch(`/api/modules/${moduleId}`, {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache'
          }
        });
        const data = await res.json();
        console.log('[MODULE DETAIL] API response:', data);

        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'No se pudo cargar el módulo');
        }

        if (!data.module?.folder_name) {
          throw new Error('El módulo no tiene folder_name. Módulo: ' + JSON.stringify(data.module));
        }

        setModule(data.module);
        
        const moduleFolderName = data.module.folder_name;
        console.log('[MODULE DETAIL] folder_name:', moduleFolderName);
        
        setLoadingComponent(true);
        const Component = MODULES_MAP[moduleFolderName];
        if (Component) {
          setModuleComponent(() => Component);
          console.log('[MODULE DETAIL] Component loaded from map');
        } else {
          // No registrado aun en el mapa: mostrar fallback, no morir
          setModuleComponent(null);
          console.log('[MODULE DETAIL] Sin componente en mapa; usando fallback');
        }
        setLoadingComponent(false);
      } catch (e: any) {
        console.error('[MODULE DETAIL] Error:', e);
        setError(e?.message || 'Error al cargar el módulo');
      } finally {
        setLoading(false);
      }
    };

    loadModule();
  }, [moduleId]);

  if (loading) {
    return (
      <ProtectedLayout>
        <ModuleLoading />
      </ProtectedLayout>
    );
  }

  if (error || !module) {
    return (
      <ProtectedLayout>
        <div className="max-w-2xl mx-auto mt-10">
          <div className="bg-red-50 border border-red-200 rounded-lg p-6">
            <div className="flex items-start gap-3">
              <span className="text-2xl">⚠️</span>
              <div>
                <h3 className="font-semibold text-red-900 mb-2">Error al cargar el módulo</h3>
                <p className="text-red-800 mb-4">{error || 'Módulo no encontrado'}</p>
                <button
                  onClick={() => router.push('/modulos')}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
                >
                  Volver a Módulos
                </button>
              </div>
            </div>
          </div>
        </div>
      </ProtectedLayout>
    );
  }

  return (
    <ProtectedLayout>
      <div className="mb-6 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <button
                onClick={() => router.push('/modulos')}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                title="Volver"
              >
                <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <h1 className="text-2xl font-bold text-gray-900">{module.title}</h1>
            </div>
            <div className="ml-14 text-sm text-gray-600">
              <span className="font-medium">{module.agent_name}</span>
              {module.client_name && <span> · Cliente: {module.client_name}</span>}
            </div>
            <div className="ml-14 mt-1 text-xs text-gray-500 font-mono bg-gray-100 inline-block px-2 py-1 rounded">
              📁 {module.folder_name}
            </div>
          </div>
        </div>
        {module.description && (
          <div className="mt-4 ml-14 text-sm text-gray-700 bg-gray-50 p-3 rounded-lg">
            {module.description}
          </div>
        )}
      </div>

      <div className={`bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden ${module.folder_name === 'sync-data-tableros-gain' ? 'p-4 md:p-6' : ''}`}>
        {loadingComponent ? (
          <ModuleLoading />
        ) : ModuleComponent ? (
          <Suspense fallback={<ModuleLoading />}>
            {module.folder_name === 'sync-data-tableros-gain' ? (
              <div className="p-4 md:p-6"><ModuleComponent moduleData={module} /></div>
            ) : (
              <ModuleComponent moduleData={module} />
            )}
          </Suspense>
        ) : (
          <div className="p-6">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
              <div className="flex items-start gap-3">
                <span className="text-2xl">🛠️</span>
                <div>
                  <h3 className="font-semibold text-blue-900 mb-2">Modulo en construccion</h3>
                  <p className="text-blue-800 mb-3">
                    El modulo <code className="bg-blue-100 px-1 rounded">{module.folder_name}</code> esta registrado pero aun no tiene componente.
                  </p>
                  <p className="text-sm text-blue-700">
                    Ruta esperada: <code className="bg-blue-100 px-1 rounded text-xs">modules-custom/{module.folder_name}/index.tsx</code>
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedLayout>
  );
}
