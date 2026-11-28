-- Crear tabla de usuarios para autenticación y administración del sistema.
CREATE TABLE usuarios (
    id VARCHAR(36) PRIMARY KEY,
    nombre_usuario VARCHAR(100) NOT NULL,
    correo_usuario VARCHAR(100) NOT NULL,
    contrasena_usuario VARCHAR(100) NOT NULL,
    estado_cuenta BOOLEAN NOT NULL DEFAULT TRUE,
    tipo_cuenta VARCHAR(20) NOT NULL,
    CONSTRAINT uk_usuarios_correo UNIQUE (correo_usuario),
    CONSTRAINT chk_usuarios_tipo_cuenta
        CHECK (tipo_cuenta IN ('ADMINISTRADOR', 'VISUALIZADOR'))
);
