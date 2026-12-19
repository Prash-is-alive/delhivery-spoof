export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function escapeHtml(value) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (ch) => map[ch]);
}

export const lower = (text) => String(text ?? "").trim().toLowerCase();

/** "VEHICLE_DEPARTED" or "Vehicle Departed" -> "Vehicle departed" */
export function sentenceCase(text) {
  const s = lower(text).replace(/_/g, " ");
  return s ? s[0].toUpperCase() + s.slice(1) : "";
}

/** "Gurgaon_Tauru_GW (Haryana)" -> { name: "Gurgaon Tauru GW", region: "Haryana" } */
export function parsePlace(raw) {
  if (!raw) return null;
  const match = String(raw).match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  const name = (match ? match[1] : raw).replace(/_/g, " ").replace(/\s+/g, " ").trim();
  return { name, region: match ? match[2] : "" };
}

export const placeShortName = (raw) => parsePlace(raw)?.name.split(" ")[0] ?? "";

/** Parse the API's ISO-like timestamps (microseconds, no timezone). */
export function parseTimestamp(value) {
  if (!value) return null;
  const date = new Date(String(value).replace(/(\.\d{3})\d+/, "$1"));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "24 Dec 2026, Evening" -> { date, label: "Thu 24 Dec", slot: "Evening" } */
export function parseDeliveryDate(value) {
  if (!value) return null;
  const [datePart, ...rest] = String(value).split(",");
  const slot = rest.join(",").trim();
  const match = datePart.match(/(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})/);
  const monthIndex = match ? MONTHS.findIndex((m) => lower(m) === lower(match[2])) : -1;
  if (monthIndex < 0) return { date: null, label: String(value), slot: "" };

  const date = new Date(Number(match[3]), monthIndex, Number(match[1]));
  return { date, label: shortDate(date), slot };
}

export const shortDate = (date) => `${DAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;

export function clockTime(date) {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? "am" : "pm"}`;
}

/** "today" / "yesterday" / "tomorrow" / "Thu 24 Dec" */
export function relativeDay(date) {
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfDay(date) - startOfDay(new Date())) / 86_400_000);
  if (diffDays === 0) return "today";
  if (diffDays === -1) return "yesterday";
  if (diffDays === 1) return "tomorrow";
  return shortDate(date);
}

export const relativeDateTime = (date) => `${relativeDay(date)} at ${clockTime(date)}`;

export const capitalize = (text) => (text ? text[0].toUpperCase() + text.slice(1) : "");
