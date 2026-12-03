const pad = (n) => String(n).padStart(2, "0");

export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const mondayOf = (d = new Date()) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return toISO(x);
};
export const addDays = (iso, n) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const weekDates = (mon, weekends = true) =>
  Array.from({ length: weekends ? 7 : 5 }, (_, i) => addDays(mon, i));
export const todayISO = () => toISO(new Date());
export const fmtDay = (iso) => fromISO(iso).toLocaleDateString("en-GB", { weekday: "short" });
export const fmtDayLong = (iso) => fromISO(iso).toLocaleDateString("en-GB", { weekday: "long" });
export const fmtDM = (iso) => fromISO(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit" });
export const fmtDate = (iso) => fromISO(iso).toLocaleDateString("en-GB");
export const fmtDateTime = (s) =>
  new Date(s).toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "short", timeStyle: "short" });
export const periodTimes = (settings, p) =>
  settings ? (p === "AM" ? `${settings.am_start}–${settings.am_end}` : `${settings.pm_start}–${settings.pm_end}`) : "";
