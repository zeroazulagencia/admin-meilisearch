-- Modulo 32 SuperLink: pasos (acciones) de la version publicada del flujo. Cada ejecucion cobra tantos mensajes como pasos.
ALTER TABLE `modulos_superlink_35_flujos_dia` ADD COLUMN `pasos` int NOT NULL DEFAULT 0 AFTER `ejecuciones`;
