import { auth, db } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const loginView = document.getElementById("login-view");
const panelView = document.getElementById("panel-view");
const loginForm = document.getElementById("login-form");
const loginMsg = document.getElementById("login-msg");
const logoutBtn = document.getElementById("logout-btn");
const userNameEl = document.getElementById("user-name");
const userRoleEl = document.getElementById("user-role");
const daySelect = document.getElementById("day-select");
const blocksContainer = document.getElementById("blocks-container");
const addBlockBtn = document.getElementById("add-block-btn");
const saveScheduleBtn = document.getElementById("save-schedule-btn");
const appointmentsList = document.getElementById("appointments-list");
const masterPanel = document.getElementById("master-panel");
const serviceForm = document.getElementById("service-form");
const servicesAdminList = document.getElementById("services-admin-list");
const barberForm = document.getElementById("barber-form");
const barbersAdminList = document.getElementById("barbers-admin-list");

let currentUser = null;
let currentProfile = null;
let currentBlocks = [];

function cleanPhone(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function renderBlocks() {
  blocksContainer.innerHTML = "";
  currentBlocks.forEach((b, idx) => {
    const row = document.createElement("div");
    row.className = "block-row";
    row.innerHTML = `
      <input type="time" value="${b.start || "09:00"}" data-idx="${idx}" data-field="start" />
      <span>a</span>
      <input type="time" value="${b.end || "10:00"}" data-idx="${idx}" data-field="end" />
      <button type="button" data-del="${idx}">Quitar</button>
    `;
    blocksContainer.appendChild(row);
  });

  blocksContainer.querySelectorAll("input").forEach((inp) => {
    inp.addEventListener("change", (e) => {
      const idx = Number(e.target.dataset.idx);
      const field = e.target.dataset.field;
      currentBlocks[idx][field] = e.target.value;
    });
  });

  blocksContainer.querySelectorAll("button[data-del]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const idx = Number(e.target.dataset.del);
      currentBlocks.splice(idx, 1);
      renderBlocks();
    });
  });
}

function loadDayBlocks() {
  const dayKey = daySelect.value;
  const saved = currentProfile.schedule?.[dayKey] || [];
  currentBlocks = saved.map((x) => ({ start: x.start, end: x.end }));
  renderBlocks();
}

async function loadAppointments() {
  const q =
    currentProfile.role === "master"
      ? collection(db, "appointments")
      : query(collection(db, "appointments"), where("barberId", "==", currentUser.uid));

  const snap = await getDocs(q);
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  if (!rows.length) {
    appointmentsList.innerHTML = "<p>No hay citas registradas.</p>";
    return;
  }

  appointmentsList.innerHTML = "";
  rows.forEach((a) => {
    const msg = encodeURIComponent(
      `Hola ${a.clientName}, te confirmamos tu cita en King of Kings el ${a.date} a las ${a.startTime} para ${a.serviceName} con ${a.barberName}.`
    );
    const waUrl = `https://wa.me/${cleanPhone(a.clientPhone)}?text=${msg}`;

    const div = document.createElement("div");
    div.className = "appt-row";
    div.innerHTML = `
      <span><strong>${a.date} ${a.startTime}</strong> — ${a.clientName} (${a.serviceName}) con ${a.barberName} [${a.status}]</span>
      <a class="wa-btn" href="${waUrl}" target="_blank" rel="noopener">WhatsApp cliente</a>
      <button type="button" data-confirm="${a.id}">Confirmar</button>
    `;
    div.querySelector("button[data-confirm]").addEventListener("click", async () => {
      await updateDoc(doc(db, "appointments", a.id), { status: "confirmed" });
      await loadAppointments();
    });
    appointmentsList.appendChild(div);
  });
}

async function loadMasterData() {
  if (currentProfile.role !== "master") return;

  const sSnap = await getDocs(collection(db, "services"));
  servicesAdminList.innerHTML = "";
  sSnap.forEach((d) => {
    const s = d.data();
    const row = document.createElement("div");
    row.className = "block-row";
    row.innerHTML = `
      <span>${s.name} — $${s.price} (${s.durationMin} min)</span>
      <button type="button" data-del-srv="${d.id}">Eliminar</button>
    `;
    row.querySelector("button").addEventListener("click", async () => {
      await deleteDoc(doc(db, "services", d.id));
      await loadMasterData();
    });
    servicesAdminList.appendChild(row);
  });

  const bSnap = await getDocs(collection(db, "barbers"));
  barbersAdminList.innerHTML = "";
  bSnap.forEach((d) => {
    const b = d.data();
    const row = document.createElement("div");
    row.className = "block-row";
    row.innerHTML = `<span><strong>${b.name}</strong> (${b.role}) — ${b.station || ""} — WA: ${b.whatsapp || ""} [UID: ${d.id}]</span>`;
    barbersAdminList.appendChild(row);
  });
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginMsg.textContent = "Ingresando...";
  try {
    const email = document.getElementById("login-email").value.trim();
    const pass = document.getElementById("login-password").value;
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (err) {
    loginMsg.textContent = "Credenciales inválidas.";
  }
});

logoutBtn.addEventListener("click", () => signOut(auth));

addBlockBtn.addEventListener("click", () => {
  currentBlocks.push({ start: "09:00", end: "10:00" });
  renderBlocks();
});

daySelect.addEventListener("change", loadDayBlocks);

saveScheduleBtn.addEventListener("click", async () => {
  const dayKey = daySelect.value;
  const nextSchedule = { ...(currentProfile.schedule || {}), [dayKey]: currentBlocks };
  await updateDoc(doc(db, "barbers", currentUser.uid), { schedule: nextSchedule });
  currentProfile.schedule = nextSchedule;
  alert("Horario guardado.");
});

serviceForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "services"), {
    name: document.getElementById("service-name").value.trim(),
    price: Number(document.getElementById("service-price").value),
    durationMin: Number(document.getElementById("service-duration").value),
    active: true
  });
  serviceForm.reset();
  await loadMasterData();
});

barberForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const uid = document.getElementById("barber-uid").value.trim();
  await setDoc(
    doc(db, "barbers", uid),
    {
      name: document.getElementById("barber-name").value.trim(),
      station: document.getElementById("barber-station").value.trim(),
      whatsapp: cleanPhone(document.getElementById("barber-wa").value),
      role: document.getElementById("barber-role").value,
      active: true,
      schedule: {}
    },
    { merge: true }
  );
  barberForm.reset();
  await loadMasterData();
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    currentUser = null;
    currentProfile = null;
    panelView.hidden = true;
    loginView.hidden = false;
    return;
  }

  const snap = await getDoc(doc(db, "barbers", user.uid));
  if (!snap.exists() || snap.data().active === false) {
    loginMsg.textContent = "Usuario sin perfil activo en King of Kings.";
    await signOut(auth);
    return;
  }

  currentUser = user;
  currentProfile = snap.data();

  loginView.hidden = true;
  panelView.hidden = false;
  userNameEl.textContent = `${currentProfile.name} (${currentProfile.station || ""})`;
  userRoleEl.textContent = ` — Rol: ${currentProfile.role}`;
  masterPanel.hidden = currentProfile.role !== "master";

  loadDayBlocks();
  await loadAppointments();
  await loadMasterData();
});
