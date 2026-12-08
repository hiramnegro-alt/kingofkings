import { db } from "./firebase-config.js";
import {
  collection,
  getDocs,
  addDoc,
  query,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const openBookingBtn = document.getElementById("open-booking-btn");
const bookingDrawer = document.getElementById("booking-drawer");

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
const countryCodeSelect = document.getElementById("country-code");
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

const MONTH_NAMES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
];

const WA_ICON_SVG = `
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.82 14.02c-.24.68-1.42 1.3-1.95 1.38-.52.08-1.18.12-1.91-.12-.44-.14-1.01-.33-1.73-.65-3.04-1.31-5.03-4.37-5.18-4.57-.15-.2-1.24-1.65-1.24-3.15s.79-2.23 1.07-2.54c.28-.31.61-.39.81-.39.2 0 .41 0 .59.01.19.01.44-.07.69.53.25.61.86 2.11.94 2.26.08.15.13.33.03.53-.1.2-.15.33-.3.51-.15.18-.32.4-.45.54-.15.15-.31.32-.13.62.18.3.79 1.3 1.69 2.1 1.16 1.03 2.14 1.35 2.44 1.5.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.41-.25.69-.15.28.1 1.78.84 2.09.99.31.15.51.23.59.36.08.13.08.76-.16 1.44z"/>
  </svg>
`;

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

function formatFullPhone(rawPhone, code) {
  const digits = cleanPhone(rawPhone);
  if (!digits) return "";
  if (code === "52" && digits.startsWith("52") && digits.length >= 12) return digits;
  if (code === "1" && digits.startsWith("1") && digits.length >= 11) return digits;
  return `${code}${digits}`;
}

function formatSpanishDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const dayLabel = DAY_NAMES[String(dt.getDay())] || "";
  const monthLabel = MONTH_NAMES[dt.getMonth()] || "";
  return `${dayLabel.toLowerCase()} ${d} de ${monthLabel}`;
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
      return `
        <button type="button" class="pick-card ${isSelected ? "selected" : ""}" data-barber-id="${b.id}">
          <div class="pick-top">
            <div class="pick-title">${b.name}</div>
            <span class="pick-status">${isSelected ? "• Elegido" : "Elegir"}</span>
          </div>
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
    menuListEl.innerHTML = "<p>Sin servicios disponibles.</p>";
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

openBookingBtn.addEventListener("click", () => {
  bookingDrawer.classList.add("is-open");
  bookingDrawer.scrollIntoView({ behavior: "smooth", block: "start" });
});

bookingForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const barber = barbers.find((b) => b.id === barberSelect.value);
  const service = services.find((s) => s.id === serviceSelect.value);
  const clientName = clientNameInput.value.trim();
  const clientPhone = formatFullPhone(clientPhoneInput.value, countryCodeSelect.value);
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

  const fechaTexto = formatSpanishDate(dateStr);
  const rawMessage = `Hola ${barber.name}, soy ${clientName}. Reservé para el ${fechaTexto} a las ${startTime}, me gustaría un ${service.name}`;
  const waUrl = `https://wa.me/${cleanPhone(barber.whatsapp)}?text=${encodeURIComponent(rawMessage)}`;

  bookingResult.innerHTML = `
    <div class="wa-box">
      <strong>Cita registrada para el ${fechaTexto} a las ${startTime}.</strong>
      <a class="wa-link" href="${waUrl}" target="_blank" rel="noopener">${WA_ICON_SVG}Confirmar con ${barber.name}</a>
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
