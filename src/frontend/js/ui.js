/* ============================================================
   ui.js — render del DOM a partir del estado
   ============================================================ */

import { MEDICOS, MOTIVOS } from "./store.js";

const dateFmt = new Intl.DateTimeFormat("es-CL", { day: "2-digit", month: "short" });
const monthFmt = new Intl.DateTimeFormat("es-CL", { month: "short" });
const timeFmt = new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
const dateTimeFmt = new Intl.DateTimeFormat("es-CL", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const dayFmt = new Intl.DateTimeFormat("es-CL", { day: "2-digit" });

const VIEW_META = {
  pacientes: {
    title: "Pacientes",
    placeholder: "Buscar pacientes por nombre o DNI…",
    cta: "Nuevo paciente",
  },
  citas: {
    title: "Agenda",
    placeholder: "Buscar por paciente, motivo o médico…",
    cta: "Agendar cita",
  },
  atenciones: {
    title: "Atenciones",
    placeholder: "Buscar por paciente, diagnóstico o tratamiento…",
    cta: "Registrar atención",
  },
};

const el = id => document.getElementById(id);
const qs = (root, selector) => root.querySelector(selector);
const qsa = (root, selector) => [...root.querySelectorAll(selector)];

function clone(templateId) {
  const template = el(templateId);
  return template.content.firstElementChild.cloneNode(true);
}

function bind(root, data) {
  qsa(root, "[data-bind]").forEach(node => {
    const value = data[node.dataset.bind];
    if (value === undefined || value === null || value === "") {
      node.hidden = true;
      return;
    }
    node.hidden = false;
    node.textContent = String(value);
  });
}

function parseDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value) {
  const date = parseDate(value);
  return date ? dateFmt.format(date) : "—";
}

function formatTime(value) {
  const date = parseDate(value);
  return date ? timeFmt.format(date) : "—";
}

function formatDateTime(value) {
  const date = parseDate(value);
  return date ? dateTimeFmt.format(date) : "—";
}

function ageOf(fechaNacimiento) {
  const birth = parseDate(fechaNacimiento);
  if (!birth) return "Edad no registrada";
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const month = today.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < birth.getDate())) age--;
  return age === 1 ? "1 año" : `${age} años`;
}

function initialsOf(nombre = "") {
  const parts = nombre.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "—";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

function patientName(state, id) {
  return state.pacientes.find(p => p.id === id)?.nombre ?? "Paciente eliminado";
}

function isUpcoming(cita) {
  const date = parseDate(cita.fechaCita);
  return date ? date.getTime() >= Date.now() : false;
}

function matches(value, query) {
  return String(value ?? "").toLowerCase().includes(query);
}

function setBadge(root, estado) {
  qsa(root, ".badge").forEach(badge => {
    badge.dataset.state = estado;
  });
}

function setEmpty(container, { title, copy, withAction }) {
  const titleNode = qs(container, ".empty-title");
  const copyNode = qs(container, ".empty-copy");
  const action = qs(container, ".btn");
  if (titleNode) titleNode.textContent = title;
  if (copyNode) copyNode.textContent = copy;
  if (action) action.hidden = !withAction;
  container.hidden = false;
}

function citasOfPatient(state, patientId) {
  return state.citas
    .filter(c => c.pacienteId === patientId)
    .sort((a, b) => new Date(a.fechaCita) - new Date(b.fechaCita));
}

function atencionesOfPatient(state, patientId) {
  const citaIds = new Set(citasOfPatient(state, patientId).map(c => c.id));
  return state.atenciones
    .filter(a => citaIds.has(a.citaId))
    .sort((a, b) => new Date(b.fechaAtencion) - new Date(a.fechaAtencion));
}

/* ============================================================
   Shell
   ============================================================ */

function renderShell(state) {
  const meta = VIEW_META[state.view];

  el("view-title").textContent = meta.title;
  el("primary-label").textContent = meta.cta;

  const search = el("global-search");
  search.placeholder = meta.placeholder;

  qsa(document, '[data-action="set-view"]').forEach(button => {
    const active = button.dataset.view === state.view;
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });

  qsa(document, ".view").forEach(view => {
    view.hidden = view.dataset.view !== state.view;
  });

  el("count-pacientes").textContent = state.pacientes.length;
  qsa(document, "[data-count]").forEach(node => {
    node.textContent = state[node.dataset.count].length;
  });

  const status = el("api-status");
  const statusText = el("api-status-text");
  if (state.loading) {
    status.removeAttribute("data-online");
    statusText.textContent = "Conectando…";
  } else {
    status.dataset.online = String(state.online);
    statusText.textContent = state.online ? "API conectada" : "Sin conexión";
  }
}

/* ============================================================
   Pacientes (master-detail)
   ============================================================ */

function renderPatientList(state) {
  const list = el("lista-pacientes");
  const empty = el("empty-pacientes");
  const query = state.query.trim().toLowerCase();
  const filtered = state.pacientes.filter(
    p => matches(p.nombre, query) || matches(p.dni, query)
  );

  el("count-pacientes").textContent = filtered.length;

  const items = filtered.map(paciente => {
    const item = clone("tpl-paciente");
    const button = qs(item, ".patient-item");
    const upcoming = citasOfPatient(state, paciente.id).find(isUpcoming);

    button.dataset.id = paciente.id;
    if (paciente.id === state.selectedPatientId) {
      button.setAttribute("aria-current", "true");
    }
    button.setAttribute("aria-label", `Ver ficha de ${paciente.nombre}`);

    bind(item, {
      iniciales: initialsOf(paciente.nombre),
      nombre: paciente.nombre,
      dni: paciente.dni,
      edad: ageOf(paciente.fechaNacimiento),
      proxima: upcoming
        ? `Próxima: ${formatDate(upcoming.fechaCita)} · ${formatTime(upcoming.fechaCita)}`
        : "",
    });

    return item;
  });

  list.replaceChildren(...items);

  if (items.length) {
    empty.hidden = true;
    return;
  }

  if (state.loading) {
    setEmpty(empty, { title: "Cargando pacientes…", copy: "Consultando la API.", withAction: false });
  } else if (state.pacientes.length === 0) {
    setEmpty(empty, {
      title: "Sin pacientes",
      copy: "Registra el primer paciente para comenzar a agendar citas.",
      withAction: true,
    });
  } else {
    setEmpty(empty, {
      title: "Sin resultados",
      copy: "Prueba con otro nombre o DNI.",
      withAction: false,
    });
  }
}

function renderPatientDetail(state) {
  const host = el("detalle-paciente");
  const paciente = state.pacientes.find(p => p.id === state.selectedPatientId);

  if (!paciente) {
    host.replaceChildren(clone("tpl-detalle-vacio"));
    return;
  }

  const detail = clone("tpl-detalle");
  const citas = citasOfPatient(state, paciente.id);
  const proximas = citas.filter(isUpcoming);
  const atenciones = atencionesOfPatient(state, paciente.id);

  detail.dataset.id = paciente.id;

  bind(detail, {
    iniciales: initialsOf(paciente.nombre),
    nombre: paciente.nombre,
    dni: paciente.dni,
    edad: ageOf(paciente.fechaNacimiento),
    telefono: paciente.telefono,
    email: paciente.email,
    numCitas: proximas.length,
    numAtenciones: atenciones.length,
  });

  const contact = qs(detail, "[data-contact]");
  contact.hidden = !paciente.telefono && !paciente.email;
  qs(detail, "[data-contact-phone]").hidden = !paciente.telefono;
  qs(detail, "[data-contact-email]").hidden = !paciente.email;

  const citasList = qs(detail, '[data-list="citas"]');
  citasList.replaceChildren(
    ...proximas.map(cita => {
      const item = clone("tpl-cita-mini");
      bind(item, {
        fecha: `${formatDate(cita.fechaCita)} · ${formatTime(cita.fechaCita)}`,
        motivo: cita.motivo,
        medico: cita.medico || "Sin médico asignado",
        estado: cita.estado,
      });
      setBadge(item, cita.estado);
      return item;
    })
  );
  qs(detail, '[data-empty="citas"]').hidden = proximas.length > 0;

  const atencionesList = qs(detail, '[data-list="atenciones"]');
  atencionesList.replaceChildren(
    ...atenciones.map(atencion => {
      const item = clone("tpl-atencion-mini");
      bind(item, {
        fecha: formatDateTime(atencion.fechaAtencion),
        diagnostico: atencion.diagnostico,
        tratamiento: atencion.tratamiento || "Sin tratamiento indicado",
      });
      return item;
    })
  );
  qs(detail, '[data-empty="atenciones"]').hidden = atenciones.length > 0;

  host.replaceChildren(detail);
}

/* ============================================================
   Agenda
   ============================================================ */

function renderCitas(state) {
  const list = el("lista-citas");
  const empty = el("empty-citas");
  const query = state.query.trim().toLowerCase();

  qsa(document, '[data-action="filter-citas"]').forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.filter === state.agendaFilter));
  });

  const filtered = state.citas
    .filter(cita => state.agendaFilter === "todas" || isUpcoming(cita))
    .filter(cita => {
      if (!query) return true;
      return (
        matches(patientName(state, cita.pacienteId), query) ||
        matches(cita.motivo, query) ||
        matches(cita.medico, query)
      );
    })
    .sort((a, b) =>
      state.agendaFilter === "todas"
        ? new Date(b.fechaCita) - new Date(a.fechaCita)
        : new Date(a.fechaCita) - new Date(b.fechaCita)
    );

  const items = filtered.map(cita => {
    const item = clone("tpl-cita");
    const date = parseDate(cita.fechaCita);
    const paciente = patientName(state, cita.pacienteId);

    item.dataset.id = cita.id;
    bind(item, {
      dia: date ? dayFmt.format(date) : "—",
      mes: date ? monthFmt.format(date) : "—",
      hora: formatTime(cita.fechaCita),
      paciente,
      motivo: cita.motivo,
      medico: cita.medico || "Sin médico asignado",
      estado: cita.estado,
    });
    setBadge(item, cita.estado);
    qs(item, '[data-action="delete-cita"]').setAttribute("aria-label", `Eliminar cita de ${paciente}`);

    return item;
  });

  list.replaceChildren(...items);

  if (items.length) {
    empty.hidden = true;
    return;
  }

  if (state.loading) {
    setEmpty(empty, { title: "Cargando citas…", copy: "Consultando la API.", withAction: false });
  } else if (state.citas.length === 0) {
    setEmpty(empty, {
      title: "Sin citas",
      copy: "Agenda una cita para un paciente registrado.",
      withAction: true,
    });
  } else if (state.agendaFilter === "proximas") {
    setEmpty(empty, {
      title: "Sin citas próximas",
      copy: "Cambia el filtro a Todas para ver el historial.",
      withAction: false,
    });
  } else {
    setEmpty(empty, {
      title: "Sin resultados",
      copy: "Prueba con otro paciente, motivo o médico.",
      withAction: false,
    });
  }
}

/* ============================================================
   Atenciones
   ============================================================ */

function renderAtenciones(state) {
  const list = el("lista-atenciones");
  const empty = el("empty-atenciones");
  const query = state.query.trim().toLowerCase();

  const filtered = state.atenciones
    .filter(atencion => {
      if (!query) return true;
      const cita = state.citas.find(c => c.id === atencion.citaId);
      return (
        matches(patientName(state, cita?.pacienteId), query) ||
        matches(atencion.diagnostico, query) ||
        matches(atencion.tratamiento, query)
      );
    })
    .sort((a, b) => new Date(b.fechaAtencion) - new Date(a.fechaAtencion));

  const items = filtered.map(atencion => {
    const item = clone("tpl-atencion");
    const cita = state.citas.find(c => c.id === atencion.citaId);

    bind(item, {
      paciente: patientName(state, cita?.pacienteId),
      diagnostico: atencion.diagnostico,
      tratamiento: atencion.tratamiento || "Sin tratamiento indicado",
      fecha: formatDateTime(atencion.fechaAtencion),
      motivo: cita?.motivo ?? "Atención",
    });

    return item;
  });

  list.replaceChildren(...items);

  if (items.length) {
    empty.hidden = true;
    return;
  }

  if (state.loading) {
    setEmpty(empty, { title: "Cargando atenciones…", copy: "Consultando la API.", withAction: false });
  } else if (state.atenciones.length === 0) {
    setEmpty(empty, {
      title: "Sin atenciones",
      copy: "Registra una atención desde la agenda o desde la ficha del paciente.",
      withAction: true,
    });
  } else {
    setEmpty(empty, {
      title: "Sin resultados",
      copy: "Prueba con otro paciente, diagnóstico o tratamiento.",
      withAction: false,
    });
  }
}

/* ============================================================
   Drawers
   ============================================================ */

function fillSelect(select, items, placeholder, toLabel, toValue) {
  const current = select.value;
  const options = [new Option(placeholder, "")];
  for (const item of items) {
    options.push(new Option(toLabel(item), String(toValue(item))));
  }
  select.replaceChildren(...options);
  select.value = items.some(item => String(toValue(item)) === current) ? current : "";
}

function syncDrawerOptions(state) {
  fillSelect(
    el("cita-paciente"),
    [...state.pacientes].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    "Seleccionar paciente…",
    p => `${p.nombre} (${p.dni})`,
    p => p.id
  );

  fillSelect(el("cita-motivo"), MOTIVOS, "Seleccionar motivo…", m => m, m => m);
  fillSelect(el("cita-medico"), MEDICOS, "Seleccionar médico…", m => m, m => m);

  fillSelect(
    el("atencion-cita"),
    [...state.citas].sort((a, b) => new Date(a.fechaCita) - new Date(b.fechaCita)),
    "Seleccionar cita…",
    c => `${formatDateTime(c.fechaCita)} — ${patientName(state, c.pacienteId)} (${c.motivo})`,
    c => c.id
  );

  const today = new Date();
  const iso = new Date(today.getTime() - today.getTimezoneOffset() * 60000);
  el("paciente-fecha").max = iso.toISOString().slice(0, 10);
  el("cita-fecha").min = iso.toISOString().slice(0, 16);
}

export function openDrawer(kind, state, options = {}) {
  const dialog = el(`drawer-${kind}`);
  if (!dialog) return;

  syncDrawerOptions(state);

  if (kind === "cita" && options.pacienteId) {
    el("cita-paciente").value = String(options.pacienteId);
  }

  if (kind === "atencion") {
    if (options.citaId) {
      el("atencion-cita").value = String(options.citaId);
    } else if (options.pacienteId) {
      const citas = state.citas
        .filter(c => c.pacienteId === options.pacienteId)
        .sort((a, b) => new Date(a.fechaCita) - new Date(b.fechaCita));
      const next = citas.find(c => new Date(c.fechaCita) >= new Date()) ?? citas[citas.length - 1];
      if (next) el("atencion-cita").value = String(next.id);
    }
  }

  dialog.showModal();

  const firstField = qs(dialog, ".drawer-body input, .drawer-body select, .drawer-body textarea");
  firstField?.focus();
}

export function closeDrawer(dialog) {
  if (dialog?.open) dialog.close();
}

/* ============================================================
   Toasts
   ============================================================ */

export function toast(message, tone = "success") {
  const host = el("toasts");
  const item = document.createElement("div");
  item.className = "toast";
  item.dataset.tone = tone;

  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("class", "icon");
  icon.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", tone === "error" ? "#i-triangle-alert" : "#i-circle-check");
  icon.append(use);

  const text = document.createElement("span");
  text.textContent = message;

  item.append(icon, text);
  while (host.children.length >= 3) host.firstElementChild.remove();
  host.append(item);

  window.setTimeout(() => item.remove(), 4000);
}

/* ============================================================
   Render principal
   ============================================================ */

export function render(state) {
  renderShell(state);
  renderPatientList(state);
  renderPatientDetail(state);
  renderCitas(state);
  renderAtenciones(state);
}
