/* Kleine Hilfsfunktionen: Datum, Escaping, Zufall */
(function () {
  "use strict";

  const pad = (n) => String(n).padStart(2, "0");

  function keyOf(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function todayKey() { return keyOf(new Date()); }
  function parseKey(k) {
    const [y, m, d] = k.split("-").map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }
  /* fortlaufende Tageszahl (unabhängig von Zeitzone/Sommerzeit) */
  function dayNum(k) {
    const [y, m, d] = k.split("-").map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  }
  function addDays(k, n) {
    const d = parseKey(k);
    d.setDate(d.getDate() + n);
    return keyOf(d);
  }
  /* Montag der Woche (Woche = Mo bis So) */
  function weekStart(k) {
    const d = parseKey(k);
    const wd = (d.getDay() + 6) % 7; // Mo = 0
    return addDays(k, -wd);
  }
  function weekdayIndex(k) { return (parseKey(k).getDay() + 6) % 7; } // Mo = 0 ... So = 6
  function isSunday(k) { return weekdayIndex(k) === 6; }
  function isMonday(k) { return weekdayIndex(k) === 0; }

  const WOCHENTAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
  const WT_KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

  function fmtDate(k) {
    const d = parseKey(k);
    return pad(d.getDate()) + "." + pad(d.getMonth() + 1) + "." + d.getFullYear();
  }
  function fmtShort(k) {
    const d = parseKey(k);
    return pad(d.getDate()) + "." + pad(d.getMonth() + 1) + ".";
  }
  function fmtLong(k) {
    const d = parseKey(k);
    return WOCHENTAGE[weekdayIndex(k)] + ", " + d.getDate() + ". " + MONATE[d.getMonth()] + " " + d.getFullYear();
  }
  function fmtClock(sec) {
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ":" + pad(sec % 60);
  }
  function fmtNum(x, digits) {
    if (x === null || x === undefined || Number.isNaN(x)) return "–";
    return x.toLocaleString("de-DE", { minimumFractionDigits: digits === undefined ? 1 : digits, maximumFractionDigits: digits === undefined ? 1 : digits });
  }

  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, (c) => ESC[c]); }

  function avg(arr) {
    const a = arr.filter((x) => typeof x === "number" && !Number.isNaN(x));
    return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  }
  function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  window.ACUTIL = {
    pad, keyOf, todayKey, parseKey, dayNum, addDays, weekStart, weekdayIndex, isSunday, isMonday,
    WOCHENTAGE, WT_KURZ, MONATE, fmtDate, fmtShort, fmtLong, fmtClock, fmtNum, esc, avg, pickRandom, clone, uid
  };
})();
