-- Modulo 32 SuperLink: ejecuciones diarias de los flujos de Bird. Cada ejecucion cuenta como 3 mensajes.
CREATE TABLE IF NOT EXISTS `modulos_superlink_35_flujos_dia` (
  `dia` date NOT NULL,
  `flujo_id` varchar(64) NOT NULL,
  `flujo_nombre` varchar(255) DEFAULT NULL,
  `canal_nombre` varchar(255) DEFAULT NULL,
  `ejecuciones` int NOT NULL DEFAULT 0,
  PRIMARY KEY (`dia`, `flujo_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
