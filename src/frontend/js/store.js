/* ============================================================
   store.js — única fuente de verdad y acceso a la API
   ============================================================ */

const API_BASE = "";

export const MEDICOS = [
  "Dra. Ana López",
  "Dr. Carlos Méndez",
  "Dra. Elena Rojas",
  "Dr. Martín Silva",
  "Dra. Sofía Vargas",
];

export const MOTIVOS = [
  "Consulta general",
  "Control de rutina",
  "Urgencia",
  "Control postoperatorio",
  "Vacunación",
  "Examen médico general",
];

const state = {
  pacientes: [],
  citas: [],
  atenciones: [],
  view: "pacientes",
  query: "",
  agendaFilter: "proximas",
  selectedPatientId: null,
  loading: true,
  online: false,
};

const subscribers = new Set();

export function getState() {
  return state;
}

export function subscribe(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

function emit() {
  for (const fn of subscribers) fn(state);
}

function fail(error) {
  state.online = false;
  emit();
  throw error;
}

async function request(path, { method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("No se pudo conectar con la API");
  }

  if (!response.ok) {
    let message = `Error ${response.status}`;
    try {
      const data = await response.json();
      if (data.error) message = data.error;
    } catch {
      /* respuesta sin JSON */
    }
    throw new Error(message);
  }

  state.online = true;
  if (response.status === 204) return null;
  return response.json();
}

export async function loadData() {
  state.loading = true;
  emit();

  try {
    const [pacientes, citas, atenciones] = await Promise.all([
      request("/api/pacientes"),
      request("/api/citas"),
      request("/api/atenciones"),
    ]);

    state.pacientes = pacientes;
    state.citas = citas;
    state.atenciones = atenciones;
    state.online = true;

    if (!state.pacientes.some(p => p.id === state.selectedPatientId)) {
      state.selectedPatientId = state.pacientes[0]?.id ?? null;
    }
  } catch (error) {
    fail(error);
  } finally {
    state.loading = false;
    emit();
  }
}

export function setView(view) {
  if (!["pacientes", "citas", "atenciones"].includes(view)) return;
  state.view = view;
  state.query = "";
  emit();
}

export function setQuery(query) {
  state.query = query;
  emit();
}

export function selectPatient(id) {
  state.selectedPatientId = id;
  emit();
}

export function filterCitas(filter) {
  state.agendaFilter = filter === "todas" ? "todas" : "proximas";
  emit();
}

export async function createPaciente(data) {
  try {
    const paciente = await request("/api/pacientes", { method: "POST", body: data });
    state.pacientes = [paciente, ...state.pacientes];
    state.selectedPatientId = paciente.id;
    emit();
    return paciente;
  } catch (error) {
    return fail(error);
  }
}

export async function createCita(data) {
  try {
    const cita = await request("/api/citas", { method: "POST", body: data });
    state.citas = [...state.citas, cita];
    emit();
    return cita;
  } catch (error) {
    return fail(error);
  }
}

export async function createAtencion(data) {
  try {
    const atencion = await request("/api/atenciones", { method: "POST", body: data });
    state.atenciones = [...state.atenciones, atencion];
    emit();
    return atencion;
  } catch (error) {
    return fail(error);
  }
}

export async function deletePaciente(id) {
  try {
    await request(`/api/pacientes/${id}`, { method: "DELETE" });
    state.pacientes = state.pacientes.filter(p => p.id !== id);
    if (state.selectedPatientId === id) {
      state.selectedPatientId = state.pacientes[0]?.id ?? null;
    }
    emit();
  } catch (error) {
    fail(error);
  }
}

export async function deleteCita(id) {
  try {
    await request(`/api/citas/${id}`, { method: "DELETE" });
    state.citas = state.citas.filter(c => c.id !== id);
    emit();
  } catch (error) {
    fail(error);
  }
}
