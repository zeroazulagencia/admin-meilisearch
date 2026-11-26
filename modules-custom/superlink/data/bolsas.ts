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
    nota: 'Cada mensaje de la conversación cuenta: plantillas, campañas, bot, asesores y mensajes de los usuarios. También cuentan los envíos fallidos. Y las ejecuciones de flujos consumen saldo.',
  },
  {
    id: 'mensajes-sin-cliente',
    nombre: 'Mensajes sin los del cliente',
    unidad: 'mensajes',
    incluido: 300_000,
    consumido: null,
    plan: 'Plataforma de Marketing',
    nota: 'Los mismos mensajes, sin contar los que escribe el cliente o usuario. Sí cuentan plantillas, campañas, bot, asesores en conversaciones abiertas, envíos fallidos, flujos y cargos.',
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
    nota: 'Flujos de Bird con ejecuciones en el mes.',
  },
];
