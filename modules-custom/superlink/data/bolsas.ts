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
    nota: 'Cada mensaje de la conversación cuenta: plantillas, campañas, bot, asesores y mensajes de los usuarios. También cuentan los envíos fallidos, y cada ejecución de un flujo suma 3 mensajes.',
  },
  {
    id: 'contactos',
    nombre: 'Contactos',
    unidad: 'contactos',
    incluido: 100_000,
    consumido: null,
    plan: 'Plataforma de Marketing',
    nota: 'Contactos únicos que recibieron al menos un mensaje este mes en Bird.',
  },
  {
    id: 'agentes',
    nombre: 'Agentes (usuarios)',
    unidad: 'agentes',
    incluido: 10,
    consumido: null,
    plan: 'Alcance base',
  },
  {
    id: 'flujos',
    nombre: 'Flujos conversacionales',
    unidad: 'flujos',
    incluido: 3,
    consumido: null,
    plan: 'Plataforma de Soporte',
  },
];
