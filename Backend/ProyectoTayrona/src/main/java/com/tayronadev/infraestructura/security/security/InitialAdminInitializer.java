package com.tayronadev.infraestructura.security.security;

import com.tayronadev.dominio.usuario.casosuso.ConsultarUsuariosUseCase;
import com.tayronadev.dominio.usuario.casosuso.CrearUsuarioUseCase;
import com.tayronadev.dominio.usuario.modelo.TipoUsuario;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Creates the first administrator only when explicitly configured and the user table is empty. */
@Component
@RequiredArgsConstructor
@Slf4j
public class InitialAdminInitializer implements ApplicationRunner {

    private final ConsultarUsuariosUseCase consultarUsuariosUseCase;
    private final CrearUsuarioUseCase crearUsuarioUseCase;

    @Value("${app.security.initial-admin-name:}")
    private String name;

    @Value("${app.security.initial-admin-email:}")
    private String email;

    @Value("${app.security.initial-admin-password:}")
    private String password;

    @Override
    public void run(ApplicationArguments args) {
        boolean configured = !name.isBlank() || !email.isBlank() || !password.isBlank();
        if (!configured) {
            return;
        }
        if (name.isBlank() || email.isBlank() || password.isBlank()) {
            throw new IllegalStateException("Configure INITIAL_ADMIN_NAME, INITIAL_ADMIN_EMAIL e INITIAL_ADMIN_PASSWORD juntos.");
        }
        if (consultarUsuariosUseCase.contarUsuarios() > 0) {
            log.info("No se creó el administrador inicial porque ya existen usuarios.");
            return;
        }

        crearUsuarioUseCase.ejecutar(name.trim(), email.trim(), password, TipoUsuario.ADMINISTRADOR);
        log.info("Se creó el administrador inicial configurado. Retire INITIAL_ADMIN_* del entorno y reinicie el servicio.");
    }
}
