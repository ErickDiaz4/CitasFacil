package com.tayronadev.dominio.usuario.servicios;

import com.tayronadev.dominio.usuario.excepcionesUsuario.CorreoExcepcion;
import com.tayronadev.dominio.usuario.excepcionesUsuario.ContraseñaExcepcion;
import com.tayronadev.dominio.usuario.excepcionesUsuario.InicioSesiónExcepcion;
import com.tayronadev.dominio.usuario.modelo.User;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/**
 * Servicio de dominio para autenticación de usuarios
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class AutenticadorUsuario {

    private final PasswordEncoder passwordEncoder;

    /**
     * Verifica las credenciales de un usuario
     */
    public void validarCredenciales(User usuario, String contraseñaIngresada) {
        if (usuario == null) {
            log.warn("Intento de inicio de sesión con usuario inexistente");
            throw new CorreoExcepcion(CorreoExcepcion.MENSAJE_CORREO_INVALIDO);
        }

        if (!usuario.isCuentaActiva()) {
            log.warn("Intento de inicio de sesión con cuenta inactiva: {}", usuario.getCorreo());
            throw new InicioSesiónExcepcion(InicioSesiónExcepcion.CUENTA_INACTIVA);
        }

        if (!passwordEncoder.matches(contraseñaIngresada, usuario.getContraseña())) {
            log.warn("Intento de inicio de sesión con contraseña incorrecta para: {}", usuario.getCorreo());
            throw new ContraseñaExcepcion(ContraseñaExcepcion.MENSAJE_CONTRASEÑA_INCORRECTA);
        }

        log.debug("Credenciales validadas exitosamente para: {}", usuario.getCorreo());
    }

    /**
     * Determina si un usuario puede iniciar sesión (está activo)
     */
    public boolean puedeIniciarSesion(User usuario) {
        return usuario != null && usuario.isCuentaActiva();
    }
}
