/* Oberfläche: Router, Ansichten, Dialoge, Backup */
(function () {
  "use strict";
  const U = window.ACUTIL;
  const D = window.ACDATA;
  const S = window.ACSTORE;
  const C = window.ACCHARTS;
  const CFG = D.CFG;
  const E = U.esc;

  const viewEl = () => document.getElementById("view");
  const BACKUP_WARNUNG = "Vor dem Löschen des Browserverlaufs bitte ein Backup machen. Bei der Löschung nur Cookies und Cache wählen, nicht ‘Websitedaten’.";

  const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const isMobile = () => isIOS() || /Android/i.test(navigator.userAgent);
  const isStandalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  const tage = (n) => n + (n === 1 ? " Tag" : " Tage");

  /* ---------------- Dialog und Hinweis ---------------- */
  function modal(opts) {
    return new Promise((resolve) => {
      const m = document.getElementById("modal");
      const btns = (opts.buttons || []).map((b) => b.html
        ? b.html
        : `<button class="btn ${b.cls || "ghost"} big" data-mv="${E(b.value)}">${E(b.label)}</button>`).join("");
      m.innerHTML = `<div class="modal-back"><div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="m-title">
        <h2 id="m-title">${E(opts.title)}</h2>${opts.text ? `<p>${E(opts.text)}</p>` : ""}${opts.html || ""}
        <div class="modal-btns">${btns}</div></div></div>`;
      m.hidden = false;
      document.body.classList.add("modal-open");
      const first = m.querySelector(".btn");
      if (first) try { first.focus(); } catch (e) { /* egal */ }
      const close = (v) => {
        m.hidden = true; m.innerHTML = "";
        document.body.classList.remove("modal-open");
        m.removeEventListener("click", onClick);
        document.removeEventListener("keydown", onKey);
        window.ACUI._closeModal = null;
        resolve(v);
      };
      const onClick = (e) => {
        const b = e.target.closest("[data-mv]");
        if (b) close(b.dataset.mv);
      };
      const onKey = (e) => { if (e.key === "Escape") close(null); };
      m.addEventListener("click", onClick);
      document.addEventListener("keydown", onKey);
      window.ACUI._closeModal = close;
    });
  }
  let toastTimer = null;
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3800);
  }

  /* ---------------- Router ---------------- */
  const ROUTES = { heute: home, fortschritt: progress, rueckblick: review, info: info, einstellungen: settings };
  let recUrls = [];

  function route() {
    recUrls.forEach((u) => URL.revokeObjectURL(u)); recUrls = [];
    let name = (location.hash || "#/heute").replace(/^#\//, "") || "heute";
    if (!ROUTES[name]) name = "heute";
    document.body.classList.remove("in-session");
    document.querySelectorAll("#nav a").forEach((a) => {
      const on = a.dataset.r === name;
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    viewEl().innerHTML = ROUTES[name]();
    window.scrollTo(0, 0);
    if (name === "fortschritt") loadRecList();
    if (name === "einstellungen") loadStorageInfo();
  }
  window.addEventListener("hashchange", () => {
    if (window.ACSESSION.isActive()) {
      if (location.hash !== "#/einheit") {
        history.pushState(null, "", "#/einheit");
        window.ACSESSION.actions["s-quit"]();
      }
      return;
    }
    route();
  });

  /* ---------------- Startseite ---------------- */
  function weekInfo(w) {
    if (w <= 2) return "Leichte Themen und freundliche Fragen, 60 Sekunden Sprechzeit.";
    if (w <= 4) return "Schwierigere und kritischere Elternfragen, Antwortzeit bis 75 Sekunden.";
    return "Spontantraining ohne sichtbare Struktur, nur eine Erinnerung danach.";
  }
  function home() {
    const st = S.state, today = U.todayKey(), sk = S.streak(), week = S.weekNumber();
    const doneToday = !!(st.days[today] && st.days[today].done);
    const plan = window.ACSESSION.plan();
    let h = `<div class="page"><p class="date">${E(U.fmtLong(today))}</p>`;

    if (S.backupDue()) {
      h += `<div class="card alert"><h2>Backup erstellen?</h2>
        <p>${st.settings.lastBackup ? "Dein letztes Backup ist älter als " + CFG.backupTage + " Tage." : "Du hast noch kein Backup gemacht."} Damit bleiben Statistik und Fortschritt auch bei gelöschtem Browserverlauf erhalten.</p>
        <button class="btn primary big" data-act="export">Backup erstellen</button></div>`;
    }
    if (U.isSunday(today)) {
      h += `<div class="card tip"><h2>Heute ist Sonntag</h2><p>Zeit für deinen Wochenrückblick mit Auswertung und Challenge.</p>
        <a class="btn ghost big" href="#/rueckblick">Zum Wochenrückblick</a></div>`;
    }

    h += `<div class="card hero"><div class="streak"><span class="flame" aria-hidden="true">🔥</span><b>${sk.current}</b>
      <span>${sk.current === 1 ? "Tag" : "Tage"} in Folge</span></div>
      <p class="hero-text">${doneToday ? "Heute ist geschafft. Stark!"
        : S.isTrainDay(today) ? "Heute noch offen: etwa 9 Minuten."
        : "Heute ist ein freier Tag. Deine Serie bleibt, du kannst trotzdem üben."}</p>
      <button class="btn primary big" data-act="start">${doneToday ? "Noch einmal trainieren" : "Einheit starten"}</button></div>`;

    h += `<div class="card"><h2>Heute dran</h2><ul class="facts">
      <li><span>Woche</span><b>${week}</b></li>
      <li><span>Antwortstruktur</span><b>${E(plan.struct.name)}</b></li>
      <li><span>Wort des Tages</span><b>${E(plan.word[0])}</b></li>
      ${plan.base ? `<li><span>Heute zusätzlich</span><b>${plan.base === "basis" ? "Startaufnahme" : "Vergleichsaufnahme"}</b></li>` : ""}
      </ul><p class="hint">${E(weekInfo(week))}</p></div>`;

    const wk = U.weekStart(today);
    const ch = S.challengeFor(wk);
    h += `<div class="card challenge"><h2>${U.isMonday(today) ? "Neue Challenge der Woche" : "Challenge der Woche"}</h2>
      <p class="big-q">${E(D.CHALLENGES[ch.id])}</p>
      <p class="hint">${ch.done ? "Eingetragen: " + (ch.done === "ja" ? "hat geklappt" : ch.done === "teils" ? "teilweise geklappt" : "noch nicht geklappt") + "." : "Im Wochenrückblick hakst du ab, wie es lief."}</p></div>`;

    if (isIOS() && !isStandalone() && !st.settings.iosHintSeen) {
      h += `<div class="card tip"><h2>Tipp für das iPhone</h2><p>Tippe auf das Teilen-Symbol und dann auf „Zum Home-Bildschirm“. So bleibt die App wie eine App erhalten und Safari löscht deine Daten nicht nach sieben Tagen ohne Nutzung.</p>
        <button class="btn ghost" data-act="ios-hint-ok">Verstanden</button></div>`;
    }
    if (window.__acInstall) {
      h += `<div class="card"><h2>Als App installieren</h2><button class="btn ghost big" data-act="install">Installieren</button></div>`;
    }
    h += `<p class="warn" role="note">${E(BACKUP_WARNUNG)}</p></div>`;
    return h;
  }

  /* ---------------- Fortschritt ---------------- */
  let calView = null;
  let range = 30;

  function dailyPoints(getter) {
    const by = {};
    S.state.sessions.forEach((s) => {
      const v = getter(s);
      if (v === null || v === undefined || Number.isNaN(v)) return;
      (by[s.date] = by[s.date] || []).push(v);
    });
    const minDay = range ? U.dayNum(U.todayKey()) - range : -Infinity;
    return Object.keys(by).sort().filter((d) => U.dayNum(d) >= minDay).map((d) => ({ d, y: Math.round(U.avg(by[d]) * 100) / 100 }));
  }
  function progress() {
    const sk = S.streak();
    const today = U.todayKey();
    const now = new Date();
    if (!calView) calView = { y: now.getFullYear(), m: now.getMonth() };
    const done = new Set(S.doneSet());
    const fill = dailyPoints((s) => (s.fillers ? s.fillers.rate : null));
    const rate = dailyPoints((s) => {
      const a = (s.answers || []).filter((x) => typeof x.avg === "number").map((x) => x.avg);
      return a.length ? U.avg(a) : null;
    });
    const rbtn = (v, t) => `<button class="seg ${range === v ? "on" : ""}" data-act="range" data-v="${v}" aria-pressed="${range === v}">${t}</button>`;
    return `<div class="page"><h1>Fortschritt</h1>
      <div class="stat-row">
        <div class="stat"><b>${sk.current}</b><span>aktuelle Serie</span></div>
        <div class="stat"><b>${sk.best}</b><span>längste Serie</span></div>
        <div class="stat"><b>${sk.total}</b><span>Tage gesamt</span></div>
      </div>
      <p class="hint small center">Freie Tage unterbrechen die Serie nicht. Deine Trainingstage stellst du unter „Mehr“ ein.</p>
      <div class="card"><div class="cal-head"><button class="icon-btn" data-act="cal-prev" aria-label="Vorheriger Monat">‹</button>
        <h2>${U.MONATE[calView.m]} ${calView.y}</h2>
        <button class="icon-btn" data-act="cal-next" aria-label="Nächster Monat">›</button></div>
        ${C.calendar(calView.y, calView.m, done, today, (k) => S.isTrainDay(k))}</div>
      <div class="card"><h2>Start und Vergleich</h2><div id="bl-list"><p class="hint">Lädt …</p></div></div>
      <div class="seg-row" role="group" aria-label="Zeitraum">${rbtn(30, "30 Tage")}${rbtn(90, "90 Tage")}${rbtn(0, "Alles")}</div>
      <div class="card"><h2>Füllwörter pro Minute</h2>
        ${fill.length ? C.lineChart(fill, { label: "Füllwörter pro Minute", digits: 1 }) + `<p class="hint small">Niedriger ist besser. Letzter Wert: ${U.fmtNum(fill[fill.length - 1].y, 1)}.</p>` : `<p class="hint">Noch keine Werte. Sie erscheinen nach dem ersten Ähm-Training.</p>`}</div>
      <div class="card"><h2>Selbstbewertung (Durchschnitt)</h2>
        ${rate.length ? C.lineChart(rate, { yMin: 1, yMax: 5, ticks: 4, label: "Selbstbewertung", digits: 1 }) + `<p class="hint small">Skala 1 bis 5. Höher ist besser. Letzter Wert: ${U.fmtNum(rate[rate.length - 1].y, 1)}.</p>` : `<p class="hint">Noch keine Werte. Sie erscheinen nach der ersten Selbstbewertung im Spontantraining.</p>`}</div>
      <div class="card"><h2>Übungsaufnahmen der letzten ${CFG.aufnahmeTage} Tage</h2><div id="rec-list"><p class="hint">Lädt …</p></div>
        <p class="hint small">Aufnahmen bleiben auf diesem Gerät und werden nie hochgeladen. Übungsaufnahmen werden nach ${CFG.aufnahmeTage} Tagen automatisch gelöscht, die Statistik bleibt.</p></div></div>`;
  }
  const recCache = new Map(); // id -> Aufnahme, damit Teilen ohne Wartezeit aus dem Tippen heraus startet
  const kindLabel = (k) => (k === "basis" ? "Startaufnahme" : "Vergleichsaufnahme");
  async function loadRecList() {
    const list = await S.Rec.all();
    recCache.clear();
    list.forEach((r) => recCache.set(r.id, r));

    // Start- und Vergleichsaufnahmen
    const bbox = document.getElementById("bl-list");
    if (bbox) {
      const bl = S.baselineList();
      const next = S.nextBaselineDate();
      let h = "";
      if (!bl.length) {
        h += `<p class="hint">Die Startaufnahme machst du in deiner ersten Einheit: 60 Sekunden zu einem festen Thema. Alle ${CFG.vergleichTage / 7} Wochen folgt eine Vergleichsaufnahme zum selben Thema.</p>`;
      } else {
        const rated = bl.filter((b) => b.rate !== null);
        if (rated.length >= 2) {
          const first = rated[0], last = rated[rated.length - 1];
          const diff = last.rate - first.rate;
          h += `<p class="lead">Von ${U.fmtNum(first.rate, 1)} auf ${U.fmtNum(last.rate, 1)} Füllwörter pro Minute` +
            (Math.abs(diff) < 0.05 ? "." : diff < 0 ? ` (${U.fmtNum(-diff, 1)} weniger).` : ` (${U.fmtNum(diff, 1)} mehr).`) + `</p>`;
        }
        h += bl.map((b) => {
          const r = recCache.get(b.id);
          const meta = `${b.rate === null ? "nicht gezählt" : U.fmtNum(b.rate, 1) + " Füllwörter pro Minute"} · ${U.fmtClock(b.seconds)}`;
          return `<div class="rec-item"><div class="rec-meta"><b>${kindLabel(b.kind)} · ${E(U.fmtDate(b.date))}</b><span>${E(meta)}${r ? "" : " · Aufnahme gelöscht"}</span></div>` +
            (r ? `<div class="rec-btns"><button class="btn ghost" data-act="rec-play" data-id="${E(b.id)}">Anhören</button>
              <button class="btn ghost" data-act="rec-share" data-id="${E(b.id)}">Sichern</button>
              <button class="btn ghost" data-act="bl-del" data-id="${E(b.id)}" aria-label="Aufnahme löschen">Löschen</button></div>` : "") + `</div>`;
        }).join("");
        const playable = bl.filter((b) => recCache.has(b.id)).length;
        if (playable >= 2) h += `<button class="btn primary big" data-act="bl-playall">Nacheinander anhören</button><div id="bl-player" class="audio-wrap"></div>`;
        h += `<p class="hint small">${next ? "Nächste Vergleichsaufnahme ab " + U.fmtDate(next) + "." : ""} Start- und Vergleichsaufnahmen bleiben gespeichert, bis du sie selbst löschst. „Sichern“ öffnet das Teilen-Menü, damit du die Aufnahme ablegen kannst.</p>`;
      }
      bbox.innerHTML = h;
    }

    // Übungsaufnahmen
    const box = document.getElementById("rec-list");
    if (!box) return;
    const prac = list.filter((r) => !r.keep);
    if (!prac.length) { box.innerHTML = `<p class="hint">Keine Übungsaufnahmen vorhanden.</p>`; return; }
    box.innerHTML = prac.map((r) => {
      const d = new Date(r.ts);
      const when = U.fmtShort(r.date) + " " + U.pad(d.getHours()) + ":" + U.pad(d.getMinutes());
      return `<div class="rec-item" id="ri-${E(r.id)}"><div class="rec-meta"><b>${E(when)}</b><span>${r.kind === "aehm" ? "Ähm-Training" : "Spontantraining"} · ${U.fmtClock(r.seconds)}</span></div>
        <div class="rec-btns"><button class="btn ghost" data-act="rec-play" data-id="${E(r.id)}">Anhören</button>
        <button class="btn ghost" data-act="rec-del" data-id="${E(r.id)}" aria-label="Aufnahme löschen">Löschen</button></div></div>`;
    }).join("");
  }
  function recExt(mime) { return /mp4|aac/.test(mime || "") ? "m4a" : /ogg/.test(mime || "") ? "ogg" : "webm"; }
  /* Einzelne Aufnahme sichern: auf dem Handy über das Teilen-Menü, am PC als Download */
  function shareRecording(r) {
    const base = r.kind === "basis" ? "startaufnahme" : r.kind === "vergleich" ? "vergleichsaufnahme" : "aufnahme";
    const name = "artikulationscoach-" + base + "-" + r.date + "." + recExt(r.mime);
    const download = () => {
      const url = URL.createObjectURL(r.blob);
      const a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    };
    try {
      if (isMobile() && navigator.share && navigator.canShare) {
        const file = new File([r.blob], name, { type: r.mime || "audio/webm" });
        if (navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: "Artikulationscoach Aufnahme" }).catch((e) => { if (!e || e.name !== "AbortError") download(); });
          return;
        }
      }
    } catch (e) { /* weiter mit Download */ }
    download();
  }

  /* ---------------- Wochenrückblick ---------------- */
  let reviewWeek = null;
  const FOKUS = {
    kern: "Beginne jede Antwort mit der Kernaussage, auch wenn es sich anfangs knapp anfühlt.",
    tempo: "Setze nach jedem Satz eine kurze Pause und atme dabei ein.",
    fuell: "Ersetze „ähm“ bewusst durch eine Atempause, besonders am Satzanfang.",
    sicher: "Sprich mit fester Stimme und lass Sätze nach unten ausklingen.",
    deutlich: "Öffne den Mund beim Sprechen etwas weiter und artikuliere Konsonanten bewusst.",
    endungen: "Achte auf Wortenden wie „-en“, „-t“ und „-e“. Sprich jedes Wort bis zum Ende, auch wenn du schnell wirst.",
    zeit: "Nutze einen Brückensatz oder eine Rückfrage, bevor du antwortest."
  };
  function weekStats(wk) {
    const keys = [0, 1, 2, 3, 4, 5, 6].map((i) => U.addDays(wk, i));
    const set = new Set(keys);
    const trained = keys.filter((k) => S.state.days[k] && S.state.days[k].done);
    const sess = S.state.sessions.filter((s) => set.has(s.date));
    const rates = sess.filter((s) => s.fillers).map((s) => s.fillers.rate);
    const per = {};
    D.BEWERTUNG.forEach((b) => { per[b[0]] = []; });
    sess.forEach((s) => (s.answers || []).forEach((a) => { if (a.ratings) D.BEWERTUNG.forEach((b) => { if (a.ratings[b[0]]) per[b[0]].push(a.ratings[b[0]]); }); }));
    const perAvg = {};
    D.BEWERTUNG.forEach((b) => { perAvg[b[0]] = U.avg(per[b[0]]); });
    const all = [].concat(...D.BEWERTUNG.map((b) => per[b[0]]));
    const words = [];
    keys.forEach((k) => { const d = S.state.days[k]; if (d) d.words.forEach((w) => { if (D.WOERTER[w] && !words.includes(w)) words.push(w); }); });
    return { keys, trained: trained.length, fill: U.avg(rates), perAvg, rating: U.avg(all), words, sessions: sess.length };
  }
  function review() {
    const today = U.todayKey();
    const thisWeek = U.weekStart(today);
    if (!reviewWeek) reviewWeek = thisWeek;
    const wk = reviewWeek;
    const cur = weekStats(wk), prev = weekStats(U.addDays(wk, -7));
    const isCur = wk === thisWeek;
    const end = U.addDays(wk, 6);

    const lines = [];
    const goal = S.state.settings.trainDays.length;
    lines.push(cur.trained === 0 ? "In dieser Woche gibt es noch kein abgeschlossenes Training."
      : `Du hast an ${cur.trained} ${cur.trained === 1 ? "Tag" : "Tagen"} trainiert, geplant waren ${goal}.` +
        (cur.trained >= goal ? " Das Wochenziel ist erreicht." : cur.trained >= Math.ceil(goal / 2) ? " Das ist ein solider Rhythmus." : " Schon kurze, regelmäßige Einheiten helfen."));
    if (cur.fill !== null) {
      if (prev.fill !== null) {
        const diff = cur.fill - prev.fill;
        lines.push(`Füllwörter pro Minute: ${U.fmtNum(cur.fill, 1)}. ` + (Math.abs(diff) < 0.3 ? "Das ist etwa so viel wie in der Vorwoche."
          : diff < 0 ? `Das sind ${U.fmtNum(-diff, 1)} weniger als in der Vorwoche. Weiter so.` : `Das sind ${U.fmtNum(diff, 1)} mehr als in der Vorwoche. Achte besonders auf bewusste Pausen.`));
      } else lines.push(`Füllwörter pro Minute: ${U.fmtNum(cur.fill, 1)}.`);
    }
    if (cur.rating !== null) {
      lines.push(`Selbstbewertung im Durchschnitt: ${U.fmtNum(cur.rating, 1)} von 5` +
        (prev.rating !== null ? (cur.rating - prev.rating > 0.1 ? ", besser als in der Vorwoche." : cur.rating - prev.rating < -0.1 ? ", etwas niedriger als in der Vorwoche." : ", ähnlich wie in der Vorwoche.") : "."));
    }
    const rated = D.BEWERTUNG.filter((b) => cur.perAvg[b[0]] !== null);
    let fokus = "";
    if (rated.length > 1) {
      const sorted = rated.slice().sort((a, b) => cur.perAvg[b[0]] - cur.perAvg[a[0]]);
      const best = sorted[0], worst = sorted[sorted.length - 1];
      lines.push(`Am besten lief: ${best[1].replace(/\?$/, "")} (${U.fmtNum(cur.perAvg[best[0]], 1)}).`);
      lines.push(`Daran arbeiten: ${worst[1].replace(/\?$/, "")} (${U.fmtNum(cur.perAvg[worst[0]], 1)}).`);
      fokus = FOKUS[worst[0]];
    }

    const ch = S.challengeFor(wk);
    const chBtn = (v, t) => `<button class="seg ${ch.done === v ? "on" : ""}" data-act="ch-done" data-v="${v}" aria-pressed="${ch.done === v}">${t}</button>`;
    const calDays = cur.keys.map((k) => `<span class="wd ${S.state.days[k] && S.state.days[k].done ? "done" : S.isTrainDay(k) ? "" : "free"}" title="${E(U.fmtLong(k))}"><i>${U.WT_KURZ[U.weekdayIndex(k)]}</i></span>`).join("");

    return `<div class="page"><h1>Wochenrückblick</h1>
      <div class="week-nav"><button class="icon-btn" data-act="week-prev" aria-label="Vorherige Woche">‹</button>
        <div><b>${U.fmtShort(wk)} bis ${U.fmtShort(end)}</b><span>${isCur ? "diese Woche" : ""}</span></div>
        <button class="icon-btn" data-act="week-next" aria-label="Nächste Woche" ${isCur ? "disabled" : ""}>›</button></div>
      ${isCur && U.isSunday(today) ? `<div class="card tip"><p>Heute ist Sonntag. Nimm dir zwei Minuten für diese Auswertung.</p></div>` : ""}
      <div class="card"><div class="week-days" aria-hidden="true">${calDays}</div>
        <ul class="eval">${lines.map((l) => `<li>${E(l)}</li>`).join("")}</ul>
        ${fokus ? `<p class="focus"><b>Fokus für nächste Woche:</b> ${E(fokus)}</p>` : ""}</div>
      <div class="card"><h2>Challenge dieser Woche</h2><p class="big-q">${E(D.CHALLENGES[ch.id])}</p>
        <p class="who">Hat es geklappt?</p>
        <div class="seg-row" role="group" aria-label="Hat die Challenge geklappt?">${chBtn("ja", "Ja")}${chBtn("teils", "Teilweise")}${chBtn("nein", "Nein")}</div>
        <label class="who" for="ch-note">Wie lief es?</label>
        <textarea id="ch-note" data-input="ch-note" rows="4" maxlength="2000" placeholder="Kurze Notiz …">${E(ch.note)}</textarea></div>
      <div class="card"><h2>Wörter der Woche</h2>${cur.words.length ? `<p class="hint">Wiederhole sie laut und bilde je einen Satz.</p>` +
        cur.words.map((w) => `<div class="wk-word"><b>${E(D.WOERTER[w][0])}</b><span>${E(D.WOERTER[w][1].join(", "))}</span></div>`).join("")
        : `<p class="hint">In dieser Woche gibt es noch keine Wörter.</p>`}</div></div>`;
  }

  /* ---------------- Info ---------------- */
  function info() {
    return `<div class="page"><h1>Warum das funktioniert</h1>
      <div class="card"><h2>Habit Reversal Training</h2>
        <p>Füllwörter sind meist eine Gewohnheit. Die Methode hat drei Teile: <b>Bewusstwerden</b> (du zählst deine „ähm“), <b>Gegenreaktion</b> (du machst eine Pause statt „ähm“) und <b>Rückmeldung</b> (die Statistik zeigt deinen Fortschritt). Diese Methode wurde auch speziell bei Füllwörtern im öffentlichen Sprechen untersucht (z. B. Mancuso und Miltenberger, 2016).</p></div>
      <div class="card"><h2>Pausen wirken besser</h2>
        <p>Wer bewusst Pausen macht, wirkt in der Regel ruhiger und kompetenter als jemand, der Pausen mit „ähm“ füllt. Die Pause gibt dir außerdem Zeit zum Denken.</p></div>
      <div class="card"><h2>Feste Antwortstrukturen</h2>
        <p>Strukturen aus der Rhetorik wie PREP oder Vergangenheit, Gegenwart, Zukunft geben dir in spontanen Situationen Halt. Du musst nicht mehr überlegen, wie du anfängst, sondern nur noch, was du sagst.</p></div>
      <div class="card"><h2>Kurz und täglich</h2>
        <p>Kurze tägliche Einheiten wirken besser als seltene lange. Dieses verteilte Üben festigt neue Gewohnheiten stabiler. Deshalb dauert eine Einheit nur etwa 9 Minuten.</p></div>
      <div class="card"><h2>Datenschutz</h2>
        <p>Alles bleibt auf deinem Gerät. Aufnahmen werden nie hochgeladen. Übungsaufnahmen löscht die App nach ${CFG.aufnahmeTage} Tagen automatisch, die Statistik bleibt erhalten. Start- und Vergleichsaufnahmen bleiben, bis du sie selbst löschst.</p></div></div>`;
  }

  /* ---------------- Einstellungen ---------------- */
  function settings() {
    const st = S.state.settings;
    const lb = st.lastBackup ? new Date(st.lastBackup) : null;
    const sw = (key, label) => `<label class="switch-row"><span>${label}</span><input type="checkbox" data-change="toggle" data-key="${key}" ${st[key] ? "checked" : ""}></label>`;
    return `<div class="page"><h1>Einstellungen</h1>
      <div class="card"><h2>Training</h2>
        ${sw("autoNext", "Automatisch zum nächsten Schritt")}
        ${sw("sound", "Signalton am Ende eines Schritts")}
        ${sw("vibrate", "Vibration")}</div>
      <div class="card"><h2>Trainingstage</h2>
        <p class="hint">Wähle die Tage, an denen du trainierst. Freie Tage unterbrechen deine Serie nicht. Training an einem freien Tag zählt trotzdem.</p>
        <div class="days-row" role="group" aria-label="Trainingstage">${U.WT_KURZ.map((n, i) =>
          `<button class="seg ${st.trainDays.includes(i) ? "on" : ""}" data-act="trainday" data-d="${i}" aria-pressed="${st.trainDays.includes(i)}" aria-label="${U.WOCHENTAGE[i]}">${n}</button>`).join("")}</div></div>
      <div class="card"><h2>Datensicherung</h2>
        <p class="hint">Letztes Backup: <b>${lb ? E(U.fmtDate(U.keyOf(lb))) : "noch keines"}</b></p>
        <p class="warn" role="note">${E(BACKUP_WARNUNG)}</p>
        <button class="btn primary big" data-act="export">Backup erstellen</button>
        <label class="btn ghost big file-btn">Backup einspielen<input class="vh" type="file" accept=".json,application/json" data-change="import-file"></label>
        <p class="hint small">Das Backup enthält Statistiken, Einstellungen, Serie und Challenges. Aufnahmen sind nicht enthalten.</p></div>
      <div class="card"><h2>Speicher</h2>
        <p class="hint" id="persist-info">Prüfe Speicherschutz …</p>
        <p class="hint" id="rec-info">Prüfe Aufnahmen …</p>
        <button class="btn danger big" data-act="del-recs">Alle Aufnahmen löschen</button></div>
      <div class="card"><h2>Über die App</h2>
        <p class="hint">Artikulationscoach. Läuft ohne Server, ohne Konto und ohne KI-Schnittstelle. Alle Daten bleiben auf diesem Gerät.</p>
        <a class="btn ghost" href="#/info">Warum das funktioniert</a></div></div>`;
  }
  async function loadStorageInfo() {
    const p = await S.isPersisted();
    const pi = document.getElementById("persist-info");
    if (pi) pi.innerHTML = p ? "Dauerhafter Speicher: <b>aktiv</b>. Der Browser löscht die Daten nicht von selbst."
      : "Dauerhafter Speicher: <b>nicht bestätigt</b>. Mach regelmäßig ein Backup" + (isIOS() ? " und lege die App auf den Home-Bildschirm." : ".");
    const info = await S.Rec.info();
    const ri = document.getElementById("rec-info");
    if (ri) ri.textContent = info.count
      ? `${info.count} ${info.count === 1 ? "Aufnahme" : "Aufnahmen"} gespeichert (${(info.bytes / 1048576).toFixed(1).replace(".", ",")} MB), davon ${info.kept} Start- oder Vergleichsaufnahmen.`
      : "Keine Aufnahmen gespeichert.";
  }

  /* ---------------- Backup ---------------- */
  function exportBackup() {
    // alles synchron, damit das Teilen-Menü direkt aus dem Tippen heraus geöffnet werden darf
    const obj = S.buildBackup();
    const name = "artikulationscoach-backup-" + U.todayKey() + ".json";
    const json = JSON.stringify(obj, null, 2);
    const finish = () => { S.markBackup(obj.exportedAt); toast("Backup erstellt."); const n = location.hash; if (n === "#/einstellungen" || n === "#/heute" || n === "" || n === "#/") route(); };
    const download = () => {
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      finish();
    };
    try {
      if (isMobile() && navigator.share && navigator.canShare) {
        const file = new File([json], name, { type: "application/json" });
        if (navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: "Artikulationscoach Backup" })
            .then(finish)
            .catch((e) => { if (!e || e.name !== "AbortError") download(); });
          return;
        }
      }
    } catch (e) { /* weiter mit Download */ }
    download();
  }
  async function importFile(input) {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    let text;
    try { text = await file.text(); } catch (e) { toast("Die Datei konnte nicht gelesen werden."); return; }
    const res = S.parseBackup(text);
    if (!res.ok) { toast(res.error); return; }
    if (window.ACUI._closeModal) window.ACUI._closeModal("closed");
    const sum = `Das Backup enthält ${tage(res.info.days)} mit Training und ${res.info.sessions} ${res.info.sessions === 1 ? "Einheit" : "Einheiten"}` +
      (res.info.exportedAt ? ` (erstellt am ${U.fmtDate(U.keyOf(new Date(res.info.exportedAt)))})` : "") + ".";
    let choice = "replace";
    if (S.hasAnyData()) {
      choice = await modal({
        title: "Backup einspielen",
        text: sum + " Auf diesem Gerät gibt es schon Daten. Was soll passieren?",
        buttons: [
          { label: "Zusammenführen", value: "merge", cls: "primary" },
          { label: "Bestehende Daten ersetzen", value: "replace", cls: "danger" },
          { label: "Abbrechen", value: "cancel", cls: "ghost" }
        ]
      });
    }
    if (choice === "merge") S.mergeWith(res.state);
    else if (choice === "replace") S.replaceWith(res.state);
    else return;
    toast("Backup eingespielt.");
    route();
  }
  async function restorePrompt() {
    await modal({
      title: "Backup einspielen?",
      text: "Die App wurde schon benutzt, aber auf diesem Gerät sind keine Daten mehr vorhanden. Wenn du ein Backup hast, kannst du es jetzt einspielen.",
      html: "",
      buttons: [
        { html: `<label class="btn primary big file-btn">Backup-Datei wählen<input class="vh" type="file" accept=".json,application/json" data-change="import-file"></label>` },
        { label: "Neu anfangen", value: "new", cls: "ghost" }
      ]
    });
  }

  /* ---------------- Aktionen ---------------- */
  const A = {
    start: () => {
      history.pushState(null, "", "#/einheit");
      window.ACSESSION.start();
    },
    export: () => exportBackup(),
    "ios-hint-ok": () => { S.state.settings.iosHintSeen = true; S.save(); route(); },
    install: async () => {
      const ev = window.__acInstall; if (!ev) return;
      ev.prompt();
      try { await ev.userChoice; } catch (e) { /* egal */ }
      window.__acInstall = null; route();
    },
    range: (el) => { range = Number(el.dataset.v); route(); },
    "cal-prev": () => { calView.m--; if (calView.m < 0) { calView.m = 11; calView.y--; } route(); },
    "cal-next": () => { calView.m++; if (calView.m > 11) { calView.m = 0; calView.y++; } route(); },
    "week-prev": () => { reviewWeek = U.addDays(reviewWeek, -7); route(); },
    "week-next": () => {
      const cw = U.weekStart(U.todayKey());
      const n = U.addDays(reviewWeek, 7);
      reviewWeek = n > cw ? cw : n; route();
    },
    "ch-done": (el) => {
      const c = S.challengeFor(reviewWeek);
      c.done = c.done === el.dataset.v ? null : el.dataset.v;
      c.updatedAt = Date.now(); S.save(); route();
    },
    "rec-play": async (el) => {
      const r = await S.Rec.get(el.dataset.id);
      if (!r || !r.blob) { toast("Aufnahme nicht gefunden."); return; }
      const url = URL.createObjectURL(r.blob); recUrls.push(url);
      const box = el.closest(".rec-item");
      let a = box.querySelector("audio");
      if (!a) { a = document.createElement("audio"); a.controls = true; a.setAttribute("playsinline", ""); box.appendChild(a); }
      a.src = url; a.play().catch(() => {});
    },
    "rec-del": async (el) => { await S.Rec.remove(el.dataset.id); loadRecList(); },
    "rec-share": (el) => {
      const r = recCache.get(el.dataset.id);
      if (!r || !r.blob) { toast("Aufnahme nicht gefunden."); return; }
      shareRecording(r);
    },
    "bl-del": async (el) => {
      const r = await modal({
        title: "Aufnahme löschen?",
        text: "Die Aufnahme wird dauerhaft von diesem Gerät entfernt. Der Wert „Füllwörter pro Minute“ bleibt in der Statistik. Tipp: Sichere sie vorher mit „Sichern“.",
        buttons: [{ label: "Aufnahme löschen", value: "yes", cls: "danger" }, { label: "Abbrechen", value: "no", cls: "ghost" }]
      });
      if (r === "yes") { await S.Rec.remove(el.dataset.id); loadRecList(); }
    },
    "bl-playall": async () => {
      const items = S.baselineList().filter((b) => recCache.has(b.id) && recCache.get(b.id).blob);
      const box = document.getElementById("bl-player");
      if (items.length < 2 || !box) { toast("Es sind nicht genug Aufnahmen vorhanden."); return; }
      box.innerHTML = `<p class="who" id="bl-now"></p><audio controls playsinline></audio>`;
      const a = box.querySelector("audio");
      const now = document.getElementById("bl-now");
      let i = 0;
      const play = () => {
        const b = items[i];
        const url = URL.createObjectURL(recCache.get(b.id).blob); recUrls.push(url);
        a.src = url;
        now.textContent = `${i + 1} von ${items.length}: ${kindLabel(b.kind)}, ${U.fmtDate(b.date)}` + (b.rate !== null ? `, ${U.fmtNum(b.rate, 1)} Füllwörter pro Minute` : "");
        a.play().catch(() => {});
      };
      a.onended = () => { i++; if (i < items.length) play(); else now.textContent = "Fertig."; };
      play();
    },
    trainday: (el) => {
      const d = Number(el.dataset.d);
      const td = S.state.settings.trainDays.slice();
      const at = td.indexOf(d);
      if (at >= 0) { if (td.length === 1) { toast("Mindestens ein Trainingstag muss gewählt sein."); return; } td.splice(at, 1); }
      else td.push(d);
      S.state.settings.trainDays = td.sort();
      S.save(); route();
    },
    "del-recs": async () => {
      const r = await modal({
        title: "Alle Aufnahmen löschen?",
        text: "Die Aufnahmen werden dauerhaft von diesem Gerät entfernt, auch deine Start- und Vergleichsaufnahmen. Deine Statistiken bleiben erhalten.",
        buttons: [
          { label: "Alle Aufnahmen löschen", value: "all", cls: "danger" },
          { label: "Nur Übungsaufnahmen löschen", value: "practice", cls: "ghost" },
          { label: "Abbrechen", value: "no", cls: "ghost" }
        ]
      });
      if (r === "all") { await S.Rec.removeAll(); toast("Alle Aufnahmen gelöscht."); loadStorageInfo(); }
      if (r === "practice") { await S.Rec.removePractice(); toast("Übungsaufnahmen gelöscht."); loadStorageInfo(); }
    }
  };

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el || el.disabled) return;
    const act = el.dataset.act;
    const fn = A[act] || window.ACSESSION.actions[act];
    if (fn) { e.preventDefault(); fn(el, e); }
  });
  document.addEventListener("change", (e) => {
    const el = e.target.closest("[data-change]");
    if (!el) return;
    if (el.dataset.change === "toggle") { S.state.settings[el.dataset.key] = el.checked; S.save(); }
    if (el.dataset.change === "import-file") importFile(el);
  });
  let noteTimer = null;
  document.addEventListener("input", (e) => {
    const el = e.target.closest("[data-input]");
    if (!el || el.dataset.input !== "ch-note") return;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      const c = S.challengeFor(reviewWeek);
      c.note = el.value.slice(0, 2000); c.updatedAt = Date.now(); S.save();
    }, 400);
  });
  window.addEventListener("pagehide", () => {
    const n = document.getElementById("ch-note");
    if (n && reviewWeek) { const c = S.challengeFor(reviewWeek); c.note = n.value.slice(0, 2000); c.updatedAt = Date.now(); S.save(); }
  });
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.__acInstall = e; if ((location.hash || "#/heute") === "#/heute" && !window.ACSESSION.isActive()) route(); });

  /* ---------------- Start ---------------- */
  async function boot() {
    const r = await S.init();
    S.Rec.cleanup();
    S.requestPersist();
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
    if (location.hash === "#/einheit") history.replaceState(null, "", "#/heute");
    route();
    if (r.needsRestore) restorePrompt();
  }

  window.ACUI = { route, modal, toast, boot, _closeModal: null };
  boot();
})();
