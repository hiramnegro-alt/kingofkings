import { db } from "./firebase-config.js";
import {
  collection,
  getDocs,
  addDoc,
  query,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const menuListEl = document.getElementById("menu-list");
const barberSelect = document.getElementById("barber-select");
const serviceSelect = document.getElementById("service-select");
const dateInput = document.getElementById("date-input");
const slotsContainer = document.getElementById("slots-container");
const selectedTimeInput = document.getElementById("selected-time");
const bookingForm = document.getElementById("booking-form");
const bookingResult = document.getElementById("booking-result");

let barbers = [];
let services = [];

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function toHHMM(mins) {
  const h = String(Math.floor(mins / 60)).padStart(2, "0");
  const m = String(mins % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function cleanPhone(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function getDayKey(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const day = new Date(y, m - 1, d).getDay();
  return String(day); // "0" = Dom, "1" = Lun ... "6" = Sab
}

async function init() {
  const today = new Date().toISOString().split("T")[0];
  dateInput.value = today;

  const [barbersSnap, servicesSnap] = await Promise.all([
    getDocs(query(collection(db, "barbers"), where("active", "==", true))),
    getDocs(query(collection(db, "services"), where("active", "==", true)))
  ]);

  barbers = barbersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  services = servicesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  menuListEl.innerHTML = services.length
    ? services
        .map(
          (s) =>
            `<div class="menu-item"><span>${s.name} (${s.durationMin} min)</span><strong>$${s.price}</strong></div>`
        )
        .join("")
    : "<p>Sin cortes disponibles.</p>";

  barberSelect.innerHTML = barbers
    .map((b) => `<option value="${b.id}">${b.name} — ${b.station || "Estación"}</option>`)
    .join("");

  serviceSelect.innerHTML = services
    .map((s) => `<option value="${s.id}">${s.name} (${s.durationMin} min — $${s.price})</option>`)
    .join("");

  await loadSlots();
}

async function loadSlots() {
  selectedTimeInput.value = "";
  slotsContainer.innerHTML = "Buscando horarios...";

  const barber = barbers.find((b) => b.id === barberSelect.value);
  const service = services.find((s) => s.id === serviceSelect.value);
  const dateStr = dateInput.value;

  if (!barber || !service || !dateStr) {
    slotsContainer.innerHTML = "Selecciona barbero, corte y fecha.";
    return;
  }

  const dayKey = getDayKey(dateStr);
  const blocks = barber.schedule?.[dayKey] || [];
  const duration = Number(service.durationMin) || 30;

  const qAppts = query(
    collection(db, "appointments"),
    where("barberId", "==", barber.id),
    where("date", "==", dateStr)
  );
  const apptsSnap = await getDocs(qAppts);
  const booked = apptsSnap.docs
    .map((d) => d.data())
    .filter((a) => a.status !== "cancelled")
    .map((a) => ({
      start: toMinutes(a.startTime),
      end: toMinutes(a.endTime)
    }));

  const step = 15;
  const available = [];

  for (const block of blocks) {
    const blockStart = toMinutes(block.start);
    const blockEnd = toMinutes(block.end);

    for (let t = blockStart; t + duration <= blockEnd; t += step) {
      const slotEnd = t + duration;
      const overlaps = booked.some((b) => t < b.end && slotEnd > b.start);
      if (!overlaps) {
        available.push(toHHMM(t));
      }
    }
  }

  if (!available.length) {
    slotsContainer.innerHTML = "<p>No hay horarios libres este día.</p>";
    return;
  }

  slotsContainer.innerHTML = "";
  available.forEach((timeStr) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "slot-btn";
    btn.textContent = timeStr;
    btn.addEventListener("click", () => {
      document.querySelectorAll(".slot-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedTimeInput.value = timeStr;
    });
    slotsContainer.appendChild(btn);
  });
}

bookingForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const barber = barbers.find((b) => b.id === barberSelect.value);
  const service = services.find((s) => s.id === serviceSelect.value);
  const clientName = document.getElementById("client-name").value.trim();
  const clientPhone = cleanPhone(document.getElementById("client-phone").value);
  const dateStr = dateInput.value;
  const startTime = selectedTimeInput.value;

  if (!startTime) {
    alert("Selecciona un horario disponible.");
    return;
  }

  const durationMin = Number(service.durationMin) || 30;
  const endTime = toHHMM(toMinutes(startTime) + durationMin);

  await addDoc(collection(db, "appointments"), {
    barberId: barber.id,
    barberName: barber.name,
    barberWhatsapp: cleanPhone(barber.whatsapp),
    serviceId: service.id,
    serviceName: service.name,
    durationMin,
    clientName,
    clientPhone,
    date: dateStr,
    startTime,
    endTime,
    status: "pending",
    createdAt: new Date().toISOString()
  });

  const msg = encodeURIComponent(
    `Hola ${barber.name}, soy ${clientName} (${clientPhone}). Reservé ${service.name} el ${dateStr} a las ${startTime} en King of Kings.`
  );
  const waUrl = `https://wa.me/${cleanPhone(barber.whatsapp)}?text=${msg}`;

  bookingResult.innerHTML = `
    <p>Cita registrada para el <strong>${dateStr}</strong> a las <strong>${startTime}</strong>.</p>
    <a class="wa-link" href="${waUrl}" target="_blank" rel="noopener">Confirmar por WhatsApp a ${barber.name}</a>
  `;

  await loadSlots();
});

barberSelect.addEventListener("change", loadSlots);
serviceSelect.addEventListener("change", loadSlots);
dateInput.addEventListener("change", loadSlots);

init();
