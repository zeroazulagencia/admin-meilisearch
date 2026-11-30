// Bolsas mensuales según el Acuerdo comercial – Super link.
// "consumido" queda en null hasta que se conecte la fuente de consumo.

export interface Bolsa {
  id: string;
  nombre: string;
  unidad: string;
  incluido: number;
  consumido: number | null;
  plan: string;
  nota?: string;
}

export const PAQUETE_EXTRA = {
  mensajes: 20_000,
  precioUsd: 90,
  adquiridosEsteMes: 0,
};

export const BOLSAS: Bolsa[] = [
  {
    id: 'mensajes',
    nombre: 'Mensajes',
    unidad: 'mensajes',
    incluido: 300_000,
    consumido: null,
    plan: 'Plataforma de Marketing',
    nota: 'Solo incluye mensajes salientes: plantillas, campañas, bot y asesores. También cuentan los envíos fallidos. Y las ejecuciones de flujos consumen saldo.',
  },
  {
    id: 'contactos',
    nombre: 'Contactos',
    unidad: 'contactos',
    incluido: 100_000,
    consumido: null,
    plan: 'Plataforma de Marketing',
    nota: 'Total de contactos guardados en Bird. Se actualiza cada 6 horas.',
  },
  {
    id: 'agentes',
    nombre: 'Agentes (usuarios)',
    unidad: 'agentes',
    incluido: 10,
    consumido: null,
    plan: 'Alcance base',
    nota: 'Usuarios agentes creados en Bird. El agente de IA no ocupa cupo.',
  },
  {
    id: 'flujos',
    nombre: 'Flujos conversacionales',
    unidad: 'flujos',
    incluido: 3,
    consumido: null,
    plan: 'Plataforma de Soporte',
    nota: 'Flujos activos que apoyan la operación, en Bird y n8n. El agente IA de cada canal es parte del servicio base y no cuenta.',
  },
];
