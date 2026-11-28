package com.tayronadev.dominio.citas.casosuso;

import com.tayronadev.dominio.citas.modelo.Cita;
import com.tayronadev.dominio.citas.modelo.Horario;
import com.tayronadev.dominio.citas.modelo.InformacionProveedor;
import com.tayronadev.dominio.citas.modelo.OpcionTransporte;
import com.tayronadev.dominio.citas.modelo.TipoCita;
import com.tayronadev.dominio.citas.repositorios.CitaRepositorio;
import com.tayronadev.dominio.citas.servicios.ValidadorHorarios;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
@RequiredArgsConstructor
public class EditarCitaUseCase {

    private final CitaRepositorio citaRepositorio;
    private final ConsultarCitasUseCase consultarCitasUseCase;
    private final ValidadorHorarios validadorHorarios;

    public Cita ejecutar(String citaId, TipoCita tipoCita, InformacionProveedor proveedor,
                         OpcionTransporte transporte, Horario horario) {
        Cita cita = consultarCitasUseCase.buscarPorId(citaId);
        var citasExistentes = citaRepositorio.buscarActivasPorTipo(tipoCita).stream()
                .filter(otra -> !otra.getId().equals(citaId))
                .toList();
        validadorHorarios.validarDisponibilidad(horario, tipoCita, citasExistentes);
        cita.actualizarDatos(tipoCita, proveedor, transporte, horario);
        return citaRepositorio.guardar(cita);
    }
}
