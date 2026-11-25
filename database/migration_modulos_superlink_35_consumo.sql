-- Modulo 32 SuperLink: consumo diario por canal traido desde la API de Bird
CREATE TABLE IF NOT EXISTS `modulos_superlink_35_consumo_dia` (
  `dia` date NOT NULL,
  `canal_id` varchar(64) NOT NULL,
  `canal_nombre` varchar(255) DEFAULT NULL,
  `plataforma` varchar(64) DEFAULT NULL,
  `salientes` int NOT NULL DEFAULT 0,
  `exitosos` int NOT NULL DEFAULT 0,
  `fallidos` int NOT NULL DEFAULT 0,
  `plantillas` int NOT NULL DEFAULT 0,
  `marketing` int NOT NULL DEFAULT 0,
  `servicio` int NOT NULL DEFAULT 0,
  `utilidad` int NOT NULL DEFAULT 0,
  `entrantes` int NOT NULL DEFAULT 0,
  `actualizado` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`dia`,`canal_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `modulos_superlink_35_contactos_mes` (
  `mes` char(7) NOT NULL,
  `contacto_id` varchar(64) NOT NULL,
  PRIMARY KEY (`mes`,`contacto_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
