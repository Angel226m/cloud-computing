/* ============================================================
   main.js — delegación de eventos y arranque
   ============================================================ */

import {
  createAtencion,
  createCita,
  createPaciente,
  deleteCita,
  deletePaciente,
  filterCitas,
  getState,
  loadData,
  selectPatient,
  setQuery,
  setView,
  subscribe,
} from "./store.js";
import { closeDrawer, openDrawer, render, toast } from "./ui.js";

const search = document.getElementById("global-search");

const DRAWER_BY_VIEW = {
  pacientes: "paciente",
  citas: "cita",
  atenciones: "atencion",
};

subscribe(render);
render(getState());

loadData().catch(() => toast("No se pudo conectar con la API", "error"));

/* ============================================================
   Delegación de clics
   ============================================================ */

document.addEventListener("click", async event => {
  const actionNode = event.target.closest("[data-action]");
  if (!actionNode) return;

  const action = actionNode.dataset.action;
  const holder = actionNode.closest("[data-id]");
  const id = holder ? Number(holder.dataset.id) : null;
  const state = getState();

  try {
    switch (action) {
      case "set-view":
        search.value = "";
        setView(actionNode.dataset.view);
        break;

      case "primary":
        openDrawer(DRAWER_BY_VIEW[state.view], state);
        break;

      case "open-drawer":
        openDrawer(actionNode.dataset.drawer, state);
        break;

      case "close-drawer":
        closeDrawer(actionNode.closest("dialog"));
        break;

      case "select-patient":
        selectPatient(id);
        break;

      case "cita-paciente":
        openDrawer("cita", state, { pacienteId: state.selectedPatientId });
        break;

      case "atencion-paciente":
        openDrawer("atencion", state, { pacienteId: state.selectedPatientId });
        break;

      case "atender-cita":
        openDrawer("atencion", state, { citaId: id });
        break;

      case "filter-citas":
        filterCitas(actionNode.dataset.filter);
        break;

      case "delete-paciente": {
        const paciente = state.pacientes.find(p => p.id === id);
        if (!paciente) return;
        if (!window.confirm(`¿Eliminar a ${paciente.nombre}? Esta acción no se puede deshacer.`)) return;
        await deletePaciente(id);
        toast("Paciente eliminado");
        break;
      }

      case "delete-cita": {
        const cita = state.citas.find(c => c.id === id);
        if (!cita) return;
        if (!window.confirm("¿Eliminar esta cita? Esta acción no se puede deshacer.")) return;
        await deleteCita(id);
        toast("Cita eliminada");
        break;
      }
    }
  } catch (error) {
    toast(error.message, "error");
  }
});

/* ============================================================
   Búsqueda global
   ============================================================ */

search.addEventListener("input", () => {
  setQuery(search.value);
});

document.addEventListener("keydown", event => {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest("input, textarea, select, [contenteditable]")) return;
  if (document.querySelector("dialog[open]")) return;
  event.preventDefault();
  search.focus();
});

/* ============================================================
   Formularios
   ============================================================ */

function readForm(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function submitHandler(formId, save, successMessage) {
  const form = document.getElementById(formId);
  if (!form) return;

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;

    try {
      const data = readForm(form);
      await save(data);
      form.reset();
      closeDrawer(form.closest("dialog"));
      search.value = "";
      setQuery("");
      toast(successMessage);
    } catch (error) {
      toast(error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });
}

submitHandler("form-paciente", data => {
  return createPaciente({
    nombre: data.nombre.trim(),
    dni: data.dni.trim(),
    fechaNacimiento: data.fechaNacimiento,
    telefono: data.telefono.trim(),
    email: data.email.trim(),
  });
}, "Paciente registrado");

submitHandler("form-cita", data => {
  return createCita({
    pacienteId: Number(data.pacienteId),
    fechaCita: data.fechaCita,
    motivo: data.motivo,
    medico: data.medico,
  });
}, "Cita agendada");

submitHandler("form-atencion", data => {
  return createAtencion({
    citaId: Number(data.citaId),
    diagnostico: data.diagnostico.trim(),
    tratamiento: data.tratamiento.trim(),
    observaciones: data.observaciones.trim(),
  });
}, "Atención registrada");

/* ============================================================
   Comportamiento de los drawers
   ============================================================ */

document.querySelectorAll("dialog.drawer").forEach(dialog => {
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    dialog.querySelector("form")?.reset();
  });
});
