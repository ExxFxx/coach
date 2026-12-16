/* Speicher: Statistiken in localStorage UND IndexedDB (doppelt), Aufnahmen nur in IndexedDB.
   Alles bleibt auf dem Gerät. */
(function () {
  "use strict";
  const U = window.ACUTIL;
  const CFG = window.ACDATA.CFG;

  const LS_KEY = "ac_state_v1";
  const DB_NAME = "artikulationscoach";
  const KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
  let db = null;
  const memRecordings = new Map(); // Notnagel, falls IndexedDB nicht verfügbar ist

  const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);

  function defaultState() {
    return {
      v: 1,
      startDate: null,
      savedAt: 0,
      settings: { autoNext: true, sound: true, vibrate: true, lastBackup: null, iosHintSeen: false, trainDays: [0, 1, 2, 3, 4] }, // 0 = Montag
      baselines: [],   // Start- und Vergleichsaufnahmen: { id, kind: "basis"|"vergleich", date, ts, rate, seconds }
      days: {},        // "2026-11-24": { done, at, secs, words: [index] }
      sessions: [],    // { id, date, ts, week, structure, fillers, answers, completed }
      challenges: {},  // Montag-Datum: { id, done: null|"ja"|"teils"|"nein", note, updatedAt }
      recent: { topics: [], questions: [] }
    };
  }

  function normalize(s) {
    const d = defaultState();
    if (!isObj(s)) return d;
    const out = d;
    out.startDate = typeof s.startDate === "string" && KEY_RE.test(s.startDate) ? s.startDate : null;
    out.savedAt = Number(s.savedAt) || 0;
    if (isObj(s.settings)) {
      out.settings.autoNext = s.settings.autoNext !== false;
      out.settings.sound = s.settings.sound !== false;
      out.settings.vibrate = s.settings.vibrate !== false;
      out.settings.lastBackup = typeof s.settings.lastBackup === "string" ? s.settings.lastBackup : null;
      out.settings.iosHintSeen = !!s.settings.iosHintSeen;
      if (Array.isArray(s.settings.trainDays)) {
        const td = [...new Set(s.settings.trainDays.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
        if (td.length) out.settings.trainDays = td;
      }
    }
    if (Array.isArray(s.baselines)) {
      out.baselines = s.baselines.filter((b) => isObj(b) && typeof b.id === "string" && ["basis", "vergleich"].includes(b.kind) && typeof b.date === "string" && KEY_RE.test(b.date))
        .map((b) => ({ id: b.id, kind: b.kind, date: b.date, ts: Number(b.ts) || 0, rate: typeof b.rate === "number" ? b.rate : null, seconds: Number(b.seconds) || 0 }));
    }
    if (isObj(s.days)) {
      for (const k of Object.keys(s.days)) {
        const v = s.days[k];
        if (KEY_RE.test(k) && isObj(v)) {
          out.days[k] = {
            done: !!v.done,
            at: Number(v.at) || 0,
            secs: Number(v.secs) || 0,
            words: Array.isArray(v.words) ? v.words.filter((n) => Number.isInteger(n)) : []
          };
        }
      }
    }
    if (Array.isArray(s.sessions)) {
      out.sessions = s.sessions.filter((x) => isObj(x) && typeof x.id === "string" && typeof x.date === "string" && KEY_RE.test(x.date));
    }
    if (isObj(s.challenges)) {
      for (const k of Object.keys(s.challenges)) {
        const v = s.challenges[k];
        if (KEY_RE.test(k) && isObj(v) && Number.isInteger(v.id)) {
          out.challenges[k] = {
            id: v.id,
            done: ["ja", "teils", "nein"].includes(v.done) ? v.done : null,
            note: typeof v.note === "string" ? v.note.slice(0, 2000) : "",
            updatedAt: Number(v.updatedAt) || 0
          };
        }
      }
    }
    if (isObj(s.recent)) {
      out.recent.topics = Array.isArray(s.recent.topics) ? s.recent.topics.filter(Number.isInteger).slice(-30) : [];
      out.recent.questions = Array.isArray(s.recent.questions) ? s.recent.questions.filter(Number.isInteger).slice(-40) : [];
    }
    return out;
  }

  /* ---------- IndexedDB ---------- */
  function openDB() {
    return new Promise((resolve) => {
      try {
        if (!window.indexedDB) return resolve(null);
        const r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          if (!d.objectStoreNames.contains("recordings")) d.createObjectStore("recordings", { keyPath: "id" });
          if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv");
        };
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => resolve(null);
        r.onblocked = () => resolve(null);
      } catch (e) { resolve(null); }
    });
  }
  function tx(store, mode, fn) {
    return new Promise((resolve, reject) => {
      if (!db) return resolve(undefined);
      try {
        const t = db.transaction(store, mode);
        const s = t.objectStore(store);
        const req = fn(s);
        t.oncomplete = () => resolve(req ? req.result : undefined);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      } catch (e) { reject(e); }
    });
  }
  const idbGet = (store, key) => tx(store, "readonly", (s) => s.get(key));
  const idbPut = (store, val, key) => tx(store, "readwrite", (s) => (key === undefined ? s.put(val) : s.put(val, key)));
  const idbDel = (store, key) => tx(store, "readwrite", (s) => s.delete(key));
  const idbAll = (store) => tx(store, "readonly", (s) => s.getAll());
  const idbClear = (store) => tx(store, "readwrite", (s) => s.clear());

  /* ---------- Marker: "App wurde schon benutzt" (überlebt Teil-Löschungen) ---------- */
  function setMarkers() {
    try { document.cookie = "ac_used=1; max-age=34560000; path=/; SameSite=Lax"; } catch (e) { /* egal */ }
    try {
      if (window.caches) caches.open("ac-meta").then((c) => c.put("./__ac_used", new Response("1"))).catch(() => {});
    } catch (e) { /* egal */ }
  }
  async function hasMarkers() {
    let found = /(?:^|;\s*)ac_used=1/.test(document.cookie || "");
    try {
      if (!found && window.caches) found = await caches.has("ac-meta");
    } catch (e) { /* egal */ }
    return found;
  }

  /* ---------- Zustand ---------- */
  let state = defaultState();
  let markersSet = false;

  function save() {
    state.savedAt = Date.now();
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* voll oder gesperrt */ }
    if (db) idbPut("kv", state, "state").catch(() => {});
    if (!markersSet) { setMarkers(); markersSet = true; }
  }

  async function init() {
    db = await openDB();
    let ls = null, idb = null;
    try { const t = localStorage.getItem(LS_KEY); if (t) ls = JSON.parse(t); } catch (e) { ls = null; }
    try { if (db) idb = await idbGet("kv", "state"); } catch (e) { idb = null; }
    const a = isObj(ls) ? normalize(ls) : null;
    const b = isObj(idb) ? normalize(idb) : null;
    let found = null;
    if (a && b) found = a.savedAt >= b.savedAt ? a : b;
    else found = a || b;
    let repaired = false;
    if (found) {
      state = found;
      if (!a || !b) { repaired = true; save(); } // fehlende Kopie wiederherstellen
      return { fresh: false, repaired, needsRestore: false };
    }
    state = defaultState();
    const used = await hasMarkers();
    return { fresh: true, repaired: false, needsRestore: used };
  }

  async function requestPersist() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        if (navigator.storage.persisted && (await navigator.storage.persisted())) return true;
        return await navigator.storage.persist();
      }
    } catch (e) { /* egal */ }
    return false;
  }
  async function isPersisted() {
    try { return !!(navigator.storage && navigator.storage.persisted && (await navigator.storage.persisted())); } catch (e) { return false; }
  }

  /* ---------- Abgeleitete Werte ---------- */
  function doneSet() {
    return Object.keys(state.days).filter((k) => state.days[k].done).sort();
  }
  /* Trainingstage sind frei wählbar. Freie Tage (nicht gewählt) unterbrechen die Serie nicht.
     Ein verpasster Trainingstag unterbricht sie. Training an einem freien Tag zählt als Bonus. */
  function isTrainDay(k) { return state.settings.trainDays.includes(U.weekdayIndex(k)); }
  function streak(todayK) {
    todayK = todayK || U.todayKey();
    const done = new Set(doneSet());
    const keys = [...done].sort();
    if (!keys.length) return { current: 0, best: 0, total: 0 };
    const first = U.dayNum(keys[0]);
    // aktuelle Serie: rückwärts ab heute
    let cur = 0;
    let k = todayK;
    while (U.dayNum(k) >= first) {
      if (done.has(k)) cur++;
      else if (isTrainDay(k) && k !== todayK) break; // verpasster Trainingstag
      k = U.addDays(k, -1);
    }
    // längste Serie: vorwärts vom ersten bis zum letzten Trainingstag
    let best = 0, run = 0;
    const last = U.dayNum(keys[keys.length - 1]);
    for (let d = first; d <= last; d++) {
      const key = U.addDays(keys[0], d - first);
      if (done.has(key)) { run++; if (run > best) best = run; }
      else if (isTrainDay(key)) run = 0;
    }
    return { current: cur, best, total: keys.length };
  }
  function weekNumber(todayK) {
    todayK = todayK || U.todayKey();
    if (!state.startDate) return 1;
    return Math.max(1, Math.floor((U.dayNum(todayK) - U.dayNum(state.startDate)) / 7) + 1);
  }
  function ensureStart() {
    if (!state.startDate) { state.startDate = U.todayKey(); save(); }
  }
  function daysSinceStart(todayK) {
    if (!state.startDate) return 0;
    return U.dayNum(todayK || U.todayKey()) - U.dayNum(state.startDate);
  }
  function backupDue() {
    const lb = state.settings.lastBackup;
    if (!state.startDate) return false;
    if (!lb) return daysSinceStart() >= CFG.backupTage;
    const age = (Date.now() - new Date(lb).getTime()) / 86400000;
    return age >= CFG.backupTage;
  }
  function hasAnyData() {
    return state.sessions.length > 0 || Object.keys(state.days).length > 0;
  }

  /* ---------- Einheiten ---------- */
  function addSession(s) { state.sessions.push(s); save(); }
  function markDone(secs, wordIdx) {
    const k = U.todayKey();
    const d = state.days[k] || { done: false, at: 0, secs: 0, words: [] };
    d.done = true;
    d.at = Date.now();
    d.secs = Math.round(secs);
    if (Number.isInteger(wordIdx) && !d.words.includes(wordIdx)) d.words.push(wordIdx);
    state.days[k] = d;
    save();
  }
  function addWordToday(idx) {
    const k = U.todayKey();
    const d = state.days[k] || { done: false, at: 0, secs: 0, words: [] };
    if (!d.words.includes(idx)) d.words.push(idx);
    state.days[k] = d;
    save();
  }
  function pushRecent(list, id, max) {
    state.recent[list].push(id);
    if (state.recent[list].length > max) state.recent[list] = state.recent[list].slice(-max);
  }

  /* Challenge der Woche (wechselt jeden Montag) */
  function challengeFor(weekKey) {
    let c = state.challenges[weekKey];
    if (!c) {
      const idx = Math.floor(U.dayNum(weekKey) / 7) % window.ACDATA.CHALLENGES.length;
      c = { id: idx, done: null, note: "", updatedAt: 0 };
      state.challenges[weekKey] = c;
      save();
    }
    return c;
  }

  /* ---------- Aufnahmen ---------- */
  const Rec = {
    async add(rec) {
      if (db) {
        try { await idbPut("recordings", rec); return; } catch (e) { /* Fallback */ }
      }
      memRecordings.set(rec.id, rec);
    },
    async all() {
      let list = [];
      try { if (db) list = (await idbAll("recordings")) || []; } catch (e) { list = []; }
      for (const r of memRecordings.values()) list.push(r);
      return list.sort((x, y) => y.ts - x.ts);
    },
    async get(id) {
      if (memRecordings.has(id)) return memRecordings.get(id);
      try { return db ? await idbGet("recordings", id) : null; } catch (e) { return null; }
    },
    async remove(id) {
      memRecordings.delete(id);
      try { if (db) await idbDel("recordings", id); } catch (e) { /* egal */ }
    },
    async removeAll() {
      memRecordings.clear();
      try { if (db) await idbClear("recordings"); } catch (e) { /* egal */ }
    },
    /* Übungsaufnahmen nach 7 Tagen löschen. Start- und Vergleichsaufnahmen (keep) bleiben. */
    async cleanup() {
      const limit = Date.now() - CFG.aufnahmeTage * 86400000;
      const list = await Rec.all();
      let n = 0;
      for (const r of list) { if (!r.keep && r.ts < limit) { await Rec.remove(r.id); n++; } }
      return n;
    },
    async removePractice() {
      const list = await Rec.all();
      for (const r of list) { if (!r.keep) await Rec.remove(r.id); }
    },
    async info() {
      const list = await Rec.all();
      const kept = list.filter((r) => r.keep);
      return {
        count: list.length, kept: kept.length,
        bytes: list.reduce((s, r) => s + (r.blob ? r.blob.size : 0), 0)
      };
    }
  };

  /* ---------- Start- und Vergleichsaufnahmen ---------- */
  function baselineList() { return state.baselines.slice().sort((a, b) => a.ts - b.ts); }
  /* null = heute keine, "basis" = Startaufnahme fällig, "vergleich" = Vergleichsaufnahme fällig */
  function baselineDue(todayK) {
    todayK = todayK || U.todayKey();
    const list = baselineList();
    if (!list.length) return "basis";
    const last = list[list.length - 1];
    return U.dayNum(todayK) - U.dayNum(last.date) >= CFG.vergleichTage ? "vergleich" : null;
  }
  function nextBaselineDate() {
    const list = baselineList();
    return list.length ? U.addDays(list[list.length - 1].date, CFG.vergleichTage) : null;
  }
  function upsertBaseline(entry) {
    const i = state.baselines.findIndex((b) => b.id === entry.id);
    if (i >= 0) state.baselines[i] = Object.assign({}, state.baselines[i], entry);
    else state.baselines.push(entry);
    save();
  }

  /* ---------- Backup ---------- */
  function buildBackup() {
    const st = U.clone(state);
    const now = new Date().toISOString();
    st.settings.lastBackup = now;
    return { app: "artikulationscoach", version: 1, exportedAt: now, state: st };
  }
  function markBackup(iso) {
    state.settings.lastBackup = iso || new Date().toISOString();
    save();
  }
  function parseBackup(text) {
    let obj;
    try { obj = JSON.parse(text); } catch (e) { return { ok: false, error: "Die Datei ist kein gültiges Backup (JSON nicht lesbar)." }; }
    if (!isObj(obj) || obj.app !== "artikulationscoach" || !isObj(obj.state)) {
      return { ok: false, error: "Das ist keine Backup-Datei des Artikulationscoachs." };
    }
    const st = normalize(obj.state);
    const info = {
      days: Object.values(st.days).filter((d) => d.done).length,
      sessions: st.sessions.length,
      exportedAt: typeof obj.exportedAt === "string" ? obj.exportedAt : null
    };
    return { ok: true, state: st, info };
  }
  function replaceWith(st) {
    state = normalize(st);
    save();
  }
  function mergeWith(imp) {
    const out = state;
    if (imp.startDate && (!out.startDate || imp.startDate < out.startDate)) out.startDate = imp.startDate;
    for (const k of Object.keys(imp.days)) {
      const a = out.days[k], b = imp.days[k];
      if (!a) out.days[k] = b;
      else out.days[k] = {
        done: a.done || b.done,
        at: Math.max(a.at, b.at),
        secs: Math.max(a.secs, b.secs),
        words: [...new Set([...a.words, ...b.words])]
      };
    }
    const ids = new Set(out.sessions.map((s) => s.id));
    for (const s of imp.sessions) if (!ids.has(s.id)) out.sessions.push(s);
    out.sessions.sort((x, y) => (x.ts || 0) - (y.ts || 0));
    for (const k of Object.keys(imp.challenges)) {
      const a = out.challenges[k], b = imp.challenges[k];
      if (!a || b.updatedAt > a.updatedAt) out.challenges[k] = b;
    }
    const bIds = new Set(out.baselines.map((b) => b.id));
    for (const b of imp.baselines) if (!bIds.has(b.id)) out.baselines.push(b);
    const lbA = out.settings.lastBackup, lbB = imp.settings.lastBackup;
    if (lbB && (!lbA || lbB > lbA)) out.settings.lastBackup = lbB;
    save();
  }

  window.ACSTORE = {
    get state() { return state; },
    init, save, requestPersist, isPersisted, streak, weekNumber, ensureStart, daysSinceStart, backupDue,
    hasAnyData, addSession, markDone, addWordToday, pushRecent, challengeFor, doneSet, isTrainDay,
    baselineList, baselineDue, nextBaselineDate, upsertBaseline,
    Rec, buildBackup, markBackup, parseBackup, replaceWith, mergeWith
  };
})();
