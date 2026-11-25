-- Modulo 32 SuperLink: copia local de los SMS (LabsMobile) y correos (SMTP) que los flujos registran en n8n.
-- Se guarda aqui para no perder el consumo si se borran filas de la tabla de n8n.
CREATE TABLE IF NOT EXISTS `modulos_superlink_35_envios_externos` (
  `n8n_id` bigint NOT NULL,
  `canal` varchar(20) NOT NULL,
  `fecha` datetime NOT NULL,
  `dia` date NOT NULL,
  `mes` char(7) NOT NULL,
  `estado` varchar(40) DEFAULT NULL,
  `numero_contacto` varchar(255) DEFAULT NULL,
  `plantilla` varchar(255) DEFAULT NULL,
  `origen` varchar(100) DEFAULT NULL,
  `linea` varchar(255) DEFAULT NULL,
  `mensaje_id` varchar(255) DEFAULT NULL,
  `creado` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`n8n_id`),
  KEY `idx_canal_dia` (`canal`,`dia`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
