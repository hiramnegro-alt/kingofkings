import { db } from "./firebase-config.js";
import {
  collection,
  getDocs,
  addDoc,
  query,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const barberCardsEl = document.getElementById("barber-cards");
const menuListEl = document.getElementById("menu-list");
const barberSelect = document.getElementById("barber-select");
const serviceSelect = document.getElementById("service-select");
const daySelect = document.getElementById("day-select");
const dateInput = document.getElementById("date-input");
const scheduleBlocksInfo = document.getElementById("schedule-blocks-info");
const slotsContainer = document.getElementById("slots-container");
const selectedTimeInput = document.getElementById("selected-time");
const bookingForm = document.getElementById("booking-form");
const bookingResult = document.getElementById("booking-result");
const clientNameInput = document.getElementById("client-name");
const clientPhoneInput = document.getElementById("client-phone");

const sumClientEl = document.getElementById("sum-client");
const sumBarberEl = document.getElementById("sum-barber");
const sumServiceEl = document.getElementById("sum-service");
const sumDatetimeEl = document.getElementById("sum-datetime");
const sumDurationEl = document.getElementById("sum-duration");
const sumPriceEl = document.getElementById("sum-price");

const DAY_NAMES = {
  "0": "Domingo",
  "1": "Lunes",
  "2": "Martes",
  "3": "Miércoles",
  "4": "Jueves",
  "5": "Viernes",
  "6": "Sábado"
};

let barbers = [];
let services = [];

function toMinutes(hhmm) {
  const [h, m] = String(hhmm || "00:00").split(":").map(Number);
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

function getDayKeyFromDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return String(new Date(y, m - 1, d).getDay());
}

function getNextDateForDayKey(targetDayKey) {
  const target = Number(targetDayKey);
  const now = new Date();
  for (let offset = 0; offset < 14; offset++) {
    const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    if (candidate.getDay() === target) {
      const y = candidate.getFullYear();
      const m = String(candidate.getMonth() + 1).padStart(2, "0");
      const d = String(candidate.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }
  return now.toISOString().split("T")[0];
}

function renderBarberCards() {
  if (!barbers.length) {
    barberCardsEl.innerHTML = "<p>No hay barberos activos.</p>";
    return;
  }

  barberCardsEl.innerHTML = barbers
    .map((b) => {
      const isSelected = b.id === barberSelect.value;
      const masterBadge = b.role === "master" ? `<span class="badge-master">Admin Master</span>` : "";
      const roleLabel = b.role === "master" ? "Admin Master" : "Barbero";
      return `
        <button type="button" class="pick-card ${isSelected ? "selected" : ""}" data-barber-id="${b.id}">
          <div class="pick-top">
            <div class="pick-title">${b.name} ${masterBadge}</div>
            <span class="pick-status">${isSelected ? "• Elegido" : "Elegir"}</span>
          </div>
          <div class="pick-sub">${roleLabel} • ${b.station || "Estación"}</div>
          <div class="pick-foot">✂ ${b.specialty || "Cortes & Estilo"}</div>
        </button>
      `;
    })
    .join("");

  barberCardsEl.querySelectorAll(".pick-card").forEach((btn) => {
    btn.addEventListener("click", async () => {
      barberSelect.value = btn.dataset.barberId;
      renderBarberCards();
      updateSummary();
      await loadSlots();
    });
  });
}

function renderServiceCards() {
  if (!services.length) {
    menuListEl.innerHTML = "<p>Sin cortes disponibles.</p>";
    return;
  }

  menuListEl.innerHTML = services
    .map((s) => {
      const isSelected = s.id === serviceSelect.value;
      return `
        <button type="button" class="pick-card ${isSelected ? "selected" : ""}" data-service-id="${s.id}">
          <div class="service-row-top">
            <div>
              <div class="pick-title">${s.name}</div>
              <div class="pick-foot">⏱ Duración estimada: ${s.durationMin} min</div>
            </div>
            <div class="service-price">$${s.price}<span>MXN</span></div>
          </div>
        </button>
      `;
    })
    .join("");

  menuListEl.querySelectorAll(".pick-card").forEach((btn) => {
    btn.addEventListener("click", async () => {
      serviceSelect.value = btn.dataset.serviceId;
      renderServiceCards();
      updateSummary();
      await loadSlots();
    });
  });
}

function updateSummary() {
  const barber = barbers.find((b) => b.id === barberSelect.value);
  const service = services.find((s) => s.id === serviceSelect.value);
  const clientName = clientNameInput.value.trim();
  const dayName = DAY_NAMES[daySelect.value] || "";
  const timeVal = selectedTimeInput.value;

  sumClientEl.textContent = clientName || "—";
  sumBarberEl.textContent = barber ? barber.name : "—";
  sumServiceEl.textContent = service ? service.name : "—";
  sumDatetimeEl.textContent = timeVal ? `${dayName} • ${timeVal}` : dayName;
  sumDurationEl.textContent = service ? `${service.durationMin} min` : "—";
  sumPriceEl.textContent = service ? `$${service.price} MXN` : "$0 MXN";
}

function renderDayBlocks(barber, dayKey) {
  const blocks = barber?.schedule?.[dayKey] || [];
  if (!barber || !blocks.length) {
    scheduleBlocksInfo.innerHTML = `<span>Sin bloques configurados para ${DAY_NAMES[dayKey] || "este día"}.</span>`;
    return;
  }

  const chips = blocks
    .map((b) => `<span class="block-chip">${b.start} – ${b.end}</span>`)
    .join("");

  scheduleBlocksInfo.innerHTML = `
    <strong>Horario configurado de ${barber.name} (${DAY_NAMES[dayKey]}):</strong>
    ${chips}
  `;
}

async function init() {
  const today = new Date().toISOString().split("T")[0];
  dateInput.value = today;
  daySelect.value = getDayKeyFromDate(today);

  const [barbersSnap, servicesSnap] = await Promise.all([
    getDocs(query(collection(db, "barbers"), where("active", "==", true))),
    getDocs(query(collection(db, "services"), where("active", "==", true)))
  ]);

  barbers = barbersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  services = servicesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  barberSelect.innerHTML = barbers
    .map((b) => `<option value="${b.id}">${b.name}</option>`)
    .join("");

  serviceSelect.innerHTML = services
    .map((s) => `<option value="${s.id}">${s.name}</option>`)
    .join("");

  renderBarberCards();
  renderServiceCards();
  updateSummary();
  await loadSlots();
}

async function loadSlots() {
  selectedTimeInput.value = "";
  updateSummary();
  slotsContainer.innerHTML = "Buscando horarios...";

  const barber = barbers.find((b) => b.id === barberSelect.value);
  const service = services.find((s) => s.id === serviceSelect.value);
  const dateStr = dateInput.value;

  if (!barber || !service || !dateStr) {
    slotsContainer.innerHTML = "Selecciona barbero, corte y fecha.";
    return;
  }

  const dayKey = getDayKeyFromDate(dateStr);
  renderDayBlocks(barber, dayKey);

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
      updateSummary();
    });
    slotsContainer.appendChild(btn);
  });
}

bookingForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const barber = barbers.find((b) => b.id === barberSelect.value);
  const service = services.find((s) => s.id === serviceSelect.value);
  const clientName = clientNameInput.value.trim();
  const clientPhone = cleanPhone(clientPhoneInput.value);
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
    <div class="wa-box">
      <strong>Cita registrada para el ${dateStr} a las ${startTime}.</strong>
      <a class="wa-link" href="${waUrl}" target="_blank" rel="noopener">Confirmar por WhatsApp a ${barber.name}</a>
    </div>
  `;

  await loadSlots();
});

daySelect.addEventListener("change", async () => {
  dateInput.value = getNextDateForDayKey(daySelect.value);
  updateSummary();
  await loadSlots();
});

dateInput.addEventListener("change", async () => {
  daySelect.value = getDayKeyFromDate(dateInput.value);
  updateSummary();
  await loadSlots();
});

clientNameInput.addEventListener("input", updateSummary);

init();
