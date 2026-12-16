/* Die geführte Einheit: Timer, Aufnahme, Zählen, Selbstbewertung */
(function () {
  "use strict";
  const U = window.ACUTIL;
  const D = window.ACDATA;
  const S = window.ACSTORE;
  const CFG = D.CFG;
  const E = U.esc;

  let X = null; // Kontext der laufenden Einheit

  /* ---------------- Ton, Vibration, Bildschirm wach halten ---------------- */
  let actx = null;
  function unlockAudio() {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
    } catch (e) { /* egal */ }
  }
  function beep(freq, dur) {
    if (!S.state.settings.sound || !actx) return;
    try {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = "sine"; o.frequency.value = freq || 880;
      o.connect(g); g.connect(actx.destination);
      const t = actx.currentTime, d = dur || 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.start(t); o.stop(t + d + 0.03);
    } catch (e) { /* egal */ }
  }
  function buzz(p) {
    if (S.state.settings.vibrate && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* egal */ } }
  }
  /* Bildschirm während der Übung anlassen (Screen Wake Lock API, falls verfügbar) */
  let wake = null;
  async function wakeOn() {
    try { if (navigator.wakeLock) wake = await navigator.wakeLock.request("screen"); } catch (e) { wake = null; }
  }
  function wakeOff() { try { if (wake) wake.release(); } catch (e) { /* egal */ } wake = null; }
  document.addEventListener("visibilitychange", () => { if (X && document.visibilityState === "visible" && !wake) wakeOn(); });

  /* ---------------- Aufnahme ---------------- */
  const Rec = {
    stream: null, mr: null, chunks: [], mime: "", active: false,
    supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); },
    async prepare() {
      if (!this.supported()) return false;
      if (this.stream && this.stream.getTracks().some((t) => t.readyState === "live")) return true;
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        return true;
      } catch (e) { this.stream = null; return false; }
    },
    /* Format passend zum Browser wählen: Safari/iPhone nimmt mp4/aac auf, Chrome/Android webm/opus.
       Beide Formate lassen sich im jeweiligen Browser auch wieder abspielen. */
    begin() {
      try {
        const ua = navigator.userAgent;
        const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ||
          (/safari/i.test(ua) && !/chrome|crios|android|chromium|edg/i.test(ua));
        const types = apple
          ? ["audio/mp4", "audio/aac", "audio/webm;codecs=opus", "audio/webm"]
          : ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
        let m = "";
        for (const t of types) { if (MediaRecorder.isTypeSupported(t)) { m = t; break; } }
        this.mr = m ? new MediaRecorder(this.stream, { mimeType: m }) : new MediaRecorder(this.stream);
        this.mime = this.mr.mimeType || m || "audio/webm";
        this.chunks = [];
        this.mr.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
        this.mr.start();
        this.active = true;
        return true;
      } catch (e) { this.active = false; return false; }
    },
    pause() { try { if (this.mr && this.mr.state === "recording") this.mr.pause(); } catch (e) { /* egal */ } },
    resume() { try { if (this.mr && this.mr.state === "paused") this.mr.resume(); } catch (e) { /* egal */ } },
    stop() {
      return new Promise((resolve) => {
        const done = () => {
          const blob = new Blob(this.chunks, { type: this.mime });
          this.active = false;
          this.release();
          resolve({ blob: blob.size ? blob : null, mime: this.mime });
        };
        if (!this.mr || this.mr.state === "inactive") return done();
        this.mr.onstop = done;
        try { this.mr.stop(); } catch (e) { done(); }
      });
    },
    release() {
      if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
    },
    abort() {
      try { if (this.mr && this.mr.state !== "inactive") { this.mr.onstop = null; this.mr.stop(); } } catch (e) { /* egal */ }
      this.active = false;
      this.release();
    }
  };

  /* Anleitung, falls das Mikrofon nicht freigegeben ist */
  function micHelpList() {
    return `<ol class="help">
      <li><b>iPhone (Safari):</b> Tippe in der Adressleiste auf „aA“, dann auf „Websiteeinstellungen“ und stelle das Mikrofon auf „Erlauben“. Lade die Seite danach neu. Bei der App vom Home-Bildschirm: Einstellungen, Safari (bei neueren iOS-Versionen: Einstellungen, Apps, Safari), Mikrofon.</li>
      <li><b>Android (Chrome):</b> Tippe links in der Adressleiste auf das Schloss- oder Einstellungssymbol, dann auf „Berechtigungen“ und erlaube das Mikrofon. Lade die Seite danach neu.</li>
      <li>Die Adresse muss mit <b>https://</b> beginnen. Beende außerdem Telefonate oder Apps, die das Mikrofon gerade benutzen.</li></ol>`;
  }
  function micHelpCard() {
    return `<div class="card tip"><p class="who">Ohne Aufnahme</p><p>Das Mikrofon ist nicht freigegeben. Du übst ohne Aufnahme weiter.</p>
      <button class="btn ghost" data-act="mic-help">Anleitung zur Freigabe</button></div>`;
  }
  async function ensureMic() {
    for (;;) {
      if (!Rec.supported()) {
        await window.ACUI.modal({
          title: "Aufnahme nicht möglich",
          text: "Dieser Browser kann keine Aufnahmen machen. Öffne die App in Safari (iPhone) oder Chrome (Android). Du kannst auch ohne Aufnahme üben.",
          buttons: [{ label: "Ohne Aufnahme weiter", value: "skip", cls: "primary" }]
        });
        return false;
      }
      if (await Rec.prepare()) return true;
      const r = await window.ACUI.modal({
        title: "Mikrofon nicht freigegeben",
        html: `<p>Die App darf dein Mikrofon nicht benutzen. So gibst du es frei:</p>${micHelpList()}`,
        buttons: [{ label: "Nochmal versuchen", value: "retry", cls: "primary" }, { label: "Ohne Aufnahme weiter", value: "skip", cls: "ghost" }]
      });
      if (r !== "retry") return false;
    }
  }

  /* ---------------- tägliche Auswahl ---------------- */
  const dayIdx = () => U.dayNum(U.todayKey());
  const structureToday = () => D.STRUKTUREN[dayIdx() % D.STRUKTUREN.length];
  const twistersToday = () => {
    const n = D.ZUNGENBRECHER.length, d = dayIdx();
    return [0, 1].map((i) => (d * 2 + i) % n);
  };
  const sentenceToday = () => D.STIMMSAETZE[dayIdx() % D.STIMMSAETZE.length];
  const variantToday = () => dayIdx() % 3; // 0 Betonung, 1 Tempo, 2 Lautstärke
  const wordIdxToday = () => dayIdx() % D.WOERTER.length;
  const m3Seconds = (w) => (w <= 2 ? 60 : 75);
  const structVisible = (w) => w < 5;

  function pickIndex(pool, recentList, filter) {
    const all = pool.map((_, i) => i).filter((i) => filter(pool[i]));
    const recent = S.state.recent[recentList];
    const fresh = all.filter((i) => !recent.includes(i));
    const from = fresh.length ? fresh : all;
    return from[Math.floor(Math.random() * from.length)];
  }
  function pickTopic(week) {
    const idx = pickIndex(D.THEMEN, "topics", (t) => (week <= 2 ? t[0] === 1 : true));
    S.pushRecent("topics", idx, 30);
    return idx;
  }
  function pickQuestion(week) {
    const idx = pickIndex(D.FRAGEN, "questions", (q) => (week <= 2 ? q[0] === 1 : q[0] >= 2));
    S.pushRecent("questions", idx, 40);
    return idx;
  }
  const topicText = () => (X.baseKind ? D.BASIS_THEMA : D.THEMEN[X.topic][1]);

  /* ---------------- kleine HTML-Bausteine ---------------- */
  const NAMEN_HINWEIS = `<p class="namehint"><b>Wichtig:</b> Nenne keine echten Namen von Kindern oder Eltern.</p>`;

  function structCard(st) {
    const bridge = D.BRUECKENSAETZE[dayIdx() % D.BRUECKENSAETZE.length];
    const rf = D.RUECKFRAGEN[dayIdx() % D.RUECKFRAGEN.length];
    let h = `<div class="card struct"><h2>Struktur heute: ${E(st.name)}</h2><ol>` +
      st.schritte.map((s) => `<li><b>${E(s[0])}</b><span>${E(s[1])}</span></li>`).join("") + `</ol>`;
    if (st.id === "bruecke") h += `<p class="example">Beispiel: „${E(bridge)}“</p>`;
    if (st.id === "rueckfrage") h += `<p class="example">Beispiel: ${E(rf)}</p>`;
    return h + `</div>`;
  }
  function structMini(st) {
    return `<div class="struct-mini" aria-label="Struktur ${E(st.name)}">` +
      st.schritte.map((s, i) => `<span>${i + 1}. ${E(s[0])}</span>`).join("") + `</div>`;
  }
  function questionCard(q) {
    const who = q[1] === "E" ? "Eltern fragen" : "Aus dem Kollegium";
    return `<div class="card question"><p class="who">${who}</p><p class="big-q">„${E(q[2])}“</p></div>`;
  }
  const pauseBtn = `<button class="btn ghost" id="pause-btn" data-act="s-pause">Pause</button>`;

  /* ---------------- Schritte ---------------- */
  function buildSteps() {
    const w = X.week;
    const st = X.struct;
    const bk = X.baseKind; // null | "basis" | "vergleich"
    const steps = [];

    // --- Start ---
    steps.push({
      mod: "Heute", title: "Bereit?", dur: 0,
      html: () => `<p class="lead">Deine Einheit dauert etwa 9 Minuten. Such dir einen ruhigen Platz.</p>
        <ol class="plan">
          <li><b>Aufwärmen</b><span>Atmung, Lockerung, zwei Zungenbrecher, ein Satz</span></li>
          <li><b>${bk === "basis" ? "Startaufnahme" : bk === "vergleich" ? "Vergleichsaufnahme" : "Ähm-Training"}</b><span>60 Sekunden spontan sprechen, danach zählen</span></li>
          <li><b>Spontantraining</b><span>Eine Frage, ${m3Seconds(w)} Sekunden Antwort, Selbstbewertung</span></li>
          <li><b>Wortschatz</b><span>Ein Wort, zwei Sätze</span></li>
        </ol>
        <p class="hint">Woche ${w}. Struktur des Tages: <b>${E(st.name)}</b>.${structVisible(w) ? "" : " Ab Woche 5 ohne sichtbare Struktur."}</p>
        ${bk ? `<p class="hint"><b>Heute:</b> ${bk === "basis" ? "Startaufnahme" : "Vergleichsaufnahme"} im Ähm-Training. Sie bleibt gespeichert, bis du sie löschst.</p>` : ""}
        <p class="hint">Aufnahmen bleiben auf diesem Gerät und werden nie hochgeladen.</p>`,
      foot: () => `<button class="btn primary big" data-act="s-next">Los geht’s</button>`
    });

    // --- Modul 1: Aufwärmen (20 + 20 + 60 + 20 = 120 s) ---
    const M1 = "Modul 1 · Aufwärmen";
    steps.push({
      mod: M1, title: "Bauchatmung", dur: CFG.atem,
      phases: [{ d: 4, label: "Einatmen", grp: 0 }, { d: 6, label: "Ausatmen", grp: 1 }], loop: true,
      html: () => `<p class="lead">Eine Hand auf den Bauch. 4 Sekunden einatmen, 6 Sekunden ausatmen.</p>
        <div class="breath-wrap"><div class="breath" id="breath"><span id="ph-label">Einatmen</span></div></div>`
    });
    const lk = CFG.lockerung / 3;
    steps.push({
      mod: M1, title: "Lockerung", dur: CFG.lockerung,
      phases: [{ d: lk, label: "Kiefer lockern", grp: 0 }, { d: lk, label: "Lippen flattern", grp: 1 }, { d: lk, label: "Zunge kreisen", grp: 2 }],
      html: () => `<ul class="steplist">
          <li data-grp="0"><b>Kiefer lockern</b><span>Mund leicht öffnen, den Kiefer locker hin und her gleiten lassen.</span></li>
          <li data-grp="1"><b>Lippen flattern</b><span>Lippen locker schließen, Luft ausblasen: brrrr.</span></li>
          <li data-grp="2"><b>Zunge kreisen</b><span>Mit der Zunge hinter den Lippen große Kreise ziehen.</span></li>
        </ul>`
    });
    twistersToday().forEach((zi, n) => {
      const sd = CFG.zungenbrecher / 3;
      steps.push({
        mod: M1, title: `Zungenbrecher ${n + 1} von 2`, dur: CFG.zungenbrecher,
        phases: [{ d: sd, label: "Langsam und überdeutlich", grp: 0 }, { d: sd, label: "Normal", grp: 1 }, { d: sd, label: "Schnell", grp: 2 }],
        html: () => `<div class="card twister"><p class="twister-text">${E(D.ZUNGENBRECHER[zi])}</p></div>
          <ul class="stages">
            <li data-grp="0"><b>1</b> langsam und überdeutlich</li>
            <li data-grp="1"><b>2</b> normal</li>
            <li data-grp="2"><b>3</b> schnell</li>
          </ul>
          <p class="hint cork"><b>Korkenübung:</b> Sprich den Satz einmal mit einem Stift quer zwischen den Zähnen, dann ohne.</p>`
      });
    });
    {
      // Ein Satz, täglich wechselnde Variante: Betonung, Tempo oder Lautstärke
      const sentence = sentenceToday();
      const words = sentence.split(" ");
      const clean = (s) => s.replace(/[.,!?]/g, "");
      const variant = variantToday();
      let ph, titles, list;
      if (variant === 0) {
        const cand = words.map((wd, i) => [wd.replace(/[^\p{L}]/gu, ""), i]).filter((x) => x[0].length >= 4).map((x) => x[1]);
        const emph = cand.length >= 3 ? [cand[0], cand[Math.floor(cand.length / 2)], cand[cand.length - 1]]
          : [0, Math.min(1, words.length - 1), Math.min(2, words.length - 1)];
        const d = CFG.stimme / 3;
        ph = emph.map((ei, i) => ({ d, grp: i, emph: ei, label: "Betone „" + clean(words[ei]) + "“" }));
        titles = "Ein Satz: Betonung";
        list = emph.map((ei, i) => `<li data-grp="${i}"><b>${i + 1}</b> Betonung auf „${E(clean(words[ei]))}“</li>`).join("");
      } else if (variant === 1) {
        const d = CFG.stimme / 2;
        ph = [{ d, grp: 0, label: "Langsam und deutlich" }, { d, grp: 1, label: "Schnell" }];
        titles = "Ein Satz: Tempo";
        list = `<li data-grp="0"><b>1</b> langsam und deutlich</li><li data-grp="1"><b>2</b> schnell</li>`;
      } else {
        const d = CFG.stimme / 2;
        ph = [{ d, grp: 0, label: "Leise" }, { d, grp: 1, label: "Laut" }];
        titles = "Ein Satz: Lautstärke";
        list = `<li data-grp="0"><b>1</b> leise</li><li data-grp="1"><b>2</b> laut</li>`;
      }
      steps.push({
        mod: M1, title: titles, dur: CFG.stimme, phases: ph,
        html: () => `<div class="card twister"><p class="twister-text" id="sentence">${words.map((wd, i) => `<span data-w="${i}">${E(wd)}</span>`).join(" ")}</p></div>
          <p class="phase-label" id="ph-label" aria-live="polite">&nbsp;</p>
          <ul class="stages">${list}</ul>`
      });
    }

    // --- Modul 2: Ähm-Training (oder Start-/Vergleichsaufnahme) ---
    const M2 = "Modul 2 · Ähm-Training";
    const recTitle = bk === "basis" ? "Startaufnahme" : bk === "vergleich" ? "Vergleichsaufnahme" : "Dein Thema";
    steps.push({
      mod: M2, title: recTitle, dur: 0,
      html: () => {
        if (!bk && X.topic === undefined) X.topic = pickTopic(w);
        const tip = D.AEHM_TIPPS[dayIdx() % D.AEHM_TIPPS.length];
        const baseInfo = bk ? `<div class="card tip"><p class="who">${bk === "basis" ? "Startaufnahme" : "Vergleichsaufnahme"}</p>
          <p>${bk === "basis"
            ? "Das ist dein Ausgangspunkt. Sprich ganz natürlich. Das Thema bleibt bei jeder Vergleichsaufnahme gleich."
            : "Gleiches Thema wie bei der Startaufnahme, damit du den Fortschritt hören kannst."} Die Aufnahme bleibt gespeichert, bis du sie selbst löschst.</p></div>` : "";
        return `${baseInfo}<div class="card tip"><p class="who">Gegenreaktion</p><p>${E(tip)}</p></div>
          <div class="card question"><p class="who">Thema</p><p class="big-q">${E(topicText())}</p></div>
          ${NAMEN_HINWEIS}
          <p class="hint">Gleich sprichst du ${CFG.aehmRec} Sekunden spontan. Die App nimmt dich auf.</p>`;
      },
      foot: () => `<button class="btn primary big" id="start-rec" data-act="s-startrec">Aufnahme starten</button>`
    });
    steps.push({
      mod: M2, title: "Sprich jetzt", dur: CFG.aehmRec, rec: { kind: bk || "aehm", max: CFG.aehmRec, keep: !!bk },
      html: () => `<div class="rec-dot" aria-hidden="true"></div>
        <p class="rec-state" id="rec-state">${X.micOK ? "Aufnahme läuft" : "Ohne Aufnahme"}</p>
        <div class="card question"><p class="big-q">${E(topicText())}</p></div>
        ${X.micOK ? "" : micHelpCard()}
        ${NAMEN_HINWEIS}
        <p class="hint">Statt „ähm“: Mund schließen, einatmen, Pause.</p>`,
      foot: () => `${pauseBtn}<button class="btn danger big" data-act="s-stop">Stopp</button>`
    });
    steps.push({
      mod: M2, title: "Hören und zählen", dur: 0,
      enter: () => setupAudio(),
      leave: () => cleanupAudio(),
      html: () => `${audioBlock()}
        <p class="hint">Höre dich an und tippe bei jedem Füllwort.</p>
        <div class="counters">
          <div class="ctr"><button class="count-btn" data-act="cnt" data-k="a" aria-label="ähm oder äh zählen"><span class="lbl">ähm / äh</span><span class="num" id="cnt-a">0</span></button>
            <button class="minus" data-act="cnt-minus" data-k="a" aria-label="ähm oder äh minus eins">−1</button></div>
          <div class="ctr"><button class="count-btn alt" data-act="cnt" data-k="o" aria-label="andere Füllwörter zählen"><span class="lbl">andere Füllwörter</span><span class="num" id="cnt-o">0</span></button>
            <button class="minus" data-act="cnt-minus" data-k="o" aria-label="andere Füllwörter minus eins">−1</button></div>
        </div>
        <p class="hint small">Andere Füllwörter: also, halt, quasi, sozusagen …</p>
        <p class="rate" id="rate-line">Füllwörter pro Minute: <b id="rate">0,0</b></p>
        <p class="hint small" id="rate-prev"></p>`,
      foot: () => `<button class="btn primary big" data-act="cnt-done">Fertig</button>`
    });

    // --- Modul 3: Spontantraining (genau eine Runde) ---
    steps.push({
      mod: "Modul 3 · Spontantraining", title: "Gleich kommt eine Frage", dur: 0,
      html: () => `<p class="lead">Du bekommst eine Frage, wie sie Eltern oder Kollegen stellen könnten. ${CFG.denkzeit} Sekunden Denkzeit, dann antwortest du bis zu ${m3Seconds(w)} Sekunden lang.</p>
        ${structVisible(w) ? structCard(st) : `<div class="card tip"><p class="who">Ab Woche 5</p><p>Heute ohne sichtbare Struktur. Nutze die Struktur, die du im Kopf hast. Danach gibt es eine Erinnerung.</p></div>`}
        ${NAMEN_HINWEIS}`,
      foot: () => `<button class="btn primary big" data-act="s-startm3">Frage zeigen</button>`
    });
    steps.push(...m3Steps());

    // --- Wortschatz ---
    steps.push({
      mod: "Wortschatz", title: "Ein Wort, viele Möglichkeiten", dur: CFG.wort,
      enter: () => S.addWordToday(wordIdxToday()),
      html: () => {
        const wd = D.WOERTER[wordIdxToday()];
        return `<div class="card word"><p class="who">Allerweltswort</p><p class="big-word">${E(wd[0])}</p>
          <p class="who">Genauere Alternativen</p>
          <div class="chips">${wd[1].map((a) => `<span class="chip">${E(a)}</span>`).join("")}</div></div>
          <p class="lead">Bilde laut <b>zwei Sätze</b> und nutze dabei je eine Alternative.</p>`;
      }
    });

    // --- Abschluss ---
    steps.push({
      mod: "Geschafft", title: "Einheit abgeschlossen", dur: 0, final: true,
      pre: () => finishData(),
      html: () => finalHtml(),
      foot: () => finalFoot()
    });
    return steps;
  }

  function m3Steps() {
    const w = X.week, st = X.struct;
    const R = { q: undefined, ratings: {}, skipped: false, saved: false };
    X.round = R;
    const M3 = "Modul 3 · Spontantraining";
    const secs = m3Seconds(w);
    const prep = {
      mod: M3, title: "Denkzeit", dur: CFG.denkzeit,
      enter: () => { X.micPromise = Rec.prepare().then((ok) => { X.micOK = ok; return ok; }); },
      timeout: async () => { beep(660, 0.12); await X.micPromise; next(); },
      html: () => {
        if (R.q === undefined) R.q = pickQuestion(w);
        return `${questionCard(D.FRAGEN[R.q])}
          ${structVisible(w) ? structMini(st) : `<p class="hint">Heute ohne sichtbare Struktur.</p>`}
          ${NAMEN_HINWEIS}
          <p class="hint">Denke kurz nach. Die Aufnahme startet gleich von selbst.</p>`;
      },
      foot: () => `${pauseBtn}<button class="btn primary big" data-act="s-skipthink">Jetzt starten</button>`
    };
    const rec = {
      mod: M3, title: "Antworte jetzt", dur: secs, rec: { kind: "spont", max: secs, keep: false },
      html: () => `<div class="rec-dot" aria-hidden="true"></div>
        <p class="rec-state" id="rec-state">${X.micOK ? "Aufnahme läuft" : "Ohne Aufnahme"}</p>
        ${questionCard(D.FRAGEN[R.q])}
        ${structVisible(w) ? structMini(st) : ""}
        ${X.micOK ? "" : micHelpCard()}
        ${NAMEN_HINWEIS}
        <p class="hint">Du kannst jederzeit früher stoppen.</p>`,
      foot: () => `${pauseBtn}<button class="btn danger big" data-act="s-stop">Stopp</button>`
    };
    const rate = {
      mod: M3, title: "Anhören und bewerten", dur: 0,
      enter: () => setupAudio(),
      leave: () => cleanupAudio(),
      html: () => {
        const reminder = structVisible(w) ? "" :
          `<div class="card tip"><p class="who">Zur Erinnerung</p><p>Heute wäre die Struktur „${E(st.name)}“ dran gewesen: ${E(st.kurz)}${/[?.!]$/.test(st.kurz) ? "" : "."}</p></div>`;
        return `${audioBlock()}${reminder}
          <div class="rate-list">${D.BEWERTUNG.map((b) => `<div class="rate-row" data-q="${b[0]}"><p class="q">${E(b[1])}</p>
            <div class="scale" role="radiogroup" aria-label="${E(b[1])}">${[1, 2, 3, 4, 5].map((v) =>
              `<button type="button" role="radio" aria-checked="false" data-act="rate" data-q="${b[0]}" data-v="${v}">${v}</button>`).join("")}</div></div>`).join("")}</div>
          <p class="hint small center">1 = gar nicht · 5 = voll und ganz</p>
          <button class="linkbtn" data-act="rate-skip">Ohne Bewertung weiter</button>`;
      },
      foot: () => `<button class="btn primary big" id="rate-next" data-act="m3-done" disabled>Weiter zum Wortschatz</button>`
    };
    return [prep, rec, rate];
  }

  /* ---------------- Audio-Wiedergabe ---------------- */
  function audioBlock() {
    if (X.last && X.last.blob) {
      return `<div class="audio-wrap"><audio id="player" controls preload="auto" playsinline></audio></div>`;
    }
    return `<div class="card tip"><p class="who">Keine Aufnahme</p><p>Es gibt keine Aufnahme dieser Runde. Zähle oder bewerte nach deinem Gefühl.</p></div>`;
  }
  function setupAudio() {
    if (X.last && X.last.blob) {
      const p = document.getElementById("player");
      if (p) {
        X.url = URL.createObjectURL(X.last.blob);
        p.src = X.url;
      }
    }
    if (cur().title === "Hören und zählen") updateRate();
  }
  function cleanupAudio() {
    const p = document.getElementById("player");
    if (p) { try { p.pause(); } catch (e) { /* egal */ } p.removeAttribute("src"); try { p.load(); } catch (e) { /* egal */ } }
    if (X.url) { URL.revokeObjectURL(X.url); X.url = null; }
  }

  /* ---------------- Timer und Phasen ---------------- */
  const cur = () => X.steps[X.i];
  const elapsed = () => (Date.now() - X.t0) / 1000;

  function startTimer(sec) {
    X.t = { end: Date.now() + sec * 1000, total: sec, paused: false, left: sec * 1000 };
    X.iv = setInterval(tick, 200);
    tick();
  }
  function clearTimer() { if (X && X.iv) { clearInterval(X.iv); X.iv = null; } if (X) X.t = null; }
  function tick() {
    const t = X && X.t;
    if (!t || t.paused) return;
    let left = t.end - Date.now();
    if (left <= 0) left = 0;
    const secLeft = Math.ceil(left / 1000);
    const el = document.getElementById("timer");
    if (el) el.textContent = U.fmtClock(secLeft);
    const bar = document.getElementById("t-bar");
    if (bar) bar.style.width = Math.max(0, Math.min(100, (1 - left / (t.total * 1000)) * 100)) + "%";
    const st = cur();
    if (st.phases) updatePhase(st, t.total - left / 1000);
    if (left <= 0) { clearTimer(); onTimeUp(); }
  }
  function updatePhase(st, el) {
    const phases = st.phases;
    const totalD = phases.reduce((s, p) => s + p.d, 0);
    const e = st.loop ? el % totalD : Math.min(el, totalD - 0.001);
    let idx = 0, acc = 0;
    for (let i = 0; i < phases.length; i++) {
      if (e < acc + phases[i].d) { idx = i; break; }
      acc += phases[i].d; idx = i;
    }
    if (X.phaseIdx === idx && X.phaseStep === X.i) return;
    X.phaseIdx = idx; X.phaseStep = X.i;
    const p = phases[idx];
    const lab = document.getElementById("ph-label");
    if (lab) lab.textContent = p.label;
    document.querySelectorAll("#s-content [data-grp]").forEach((n) => n.classList.toggle("active", Number(n.dataset.grp) === p.grp));
    document.querySelectorAll("#s-content [data-w]").forEach((n) => n.classList.toggle("emph", p.emph !== undefined && Number(n.dataset.w) === p.emph));
    const b = document.getElementById("breath");
    if (b) b.dataset.phase = p.grp === 0 ? "in" : "out";
    if (st.title === "Bauchatmung") buzz(30);
  }
  function onTimeUp() {
    const st = cur();
    beep(880, 0.2); buzz(180);
    if (st.rec) { stopRecording(); return; }
    if (st.timeout) { st.timeout(); return; }
    if (S.state.settings.autoNext) { next(); return; }
    const btn = document.querySelector('[data-act="s-next"]');
    if (btn) btn.classList.add("pulse");
  }
  function updateTotal() {
    const n = document.getElementById("s-total");
    if (n && X) n.textContent = U.fmtClock(elapsed());
  }

  /* ---------------- Rahmen ---------------- */
  function frame(st) {
    const total = X.steps.length;
    const pct = Math.round((X.i / Math.max(1, total - 1)) * 100);
    const foot = st.foot ? st.foot() : defaultFoot(st);
    return `<section class="session">
      <div class="s-top"><button class="icon-btn" data-act="s-quit" aria-label="Einheit abbrechen">✕</button>
        <div class="s-mod">${E(st.mod)}</div><div class="s-total" id="s-total" title="Gesamtzeit">0:00</div></div>
      <div class="s-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Fortschritt der Einheit"><i style="width:${pct}%"></i></div>
      <div class="s-body" id="s-body">
        <h1 class="s-title" id="s-title" tabindex="-1">${E(st.title)}</h1>
        ${st.dur ? `<div class="timer" id="timer" role="timer">${U.fmtClock(st.dur)}</div><div class="t-bar"><i id="t-bar"></i></div>` : ""}
        <div id="s-content">${st.html(X)}</div>
      </div>
      <div class="s-foot ${st.footClass || ""}" id="s-foot">${foot}</div>
    </section>`;
  }
  function defaultFoot(st) {
    if (!st.dur) return `<button class="btn primary big" data-act="s-next">Weiter</button>`;
    return `${pauseBtn}
      <button class="btn ghost" data-act="s-extend">+${CFG.extend} s</button>
      <button class="btn primary" data-act="s-next">Weiter</button>`;
  }
  function show() {
    clearTimer();
    X.phaseIdx = -1;
    const st = cur();
    if (st.pre) st.pre();
    document.getElementById("view").innerHTML = frame(st);
    window.scrollTo(0, 0);
    if (st.enter) st.enter();
    if (st.rec) beginRecording();
    if (st.dur) startTimer(st.dur);
    updateTotal();
    const h = document.getElementById("s-title");
    if (h) try { h.focus({ preventScroll: true }); } catch (e) { /* egal */ }
  }
  function next() {
    if (!X) return;
    const st = cur();
    clearTimer();
    if (st.leave) st.leave();
    X.i++;
    if (X.i >= X.steps.length) { endSession(); return; }
    show();
  }

  /* ---------------- Aufnahme-Schritte ---------------- */
  function beginRecording() {
    X.rc = { start: Date.now(), pausedMs: 0, pauseT: 0 };
    X.last = null;
    if (X.micOK && Rec.stream) {
      if (!Rec.begin()) { X.micOK = false; const s = document.getElementById("rec-state"); if (s) s.textContent = "Ohne Aufnahme"; }
    }
  }
  function recSeconds() {
    const rc = X.rc;
    const now = Date.now();
    return Math.max(0, (now - rc.start - rc.pausedMs - (rc.pauseT ? now - rc.pauseT : 0)) / 1000);
  }
  async function stopRecording() {
    if (X.stopping) return;
    const st = cur();
    X.stopping = true;
    clearTimer();
    const seconds = Math.min(recSeconds(), st.rec.max + 2);
    let res = { blob: null, mime: "" };
    if (Rec.active) res = await Rec.stop();
    res.seconds = seconds;
    X.last = res;
    if (res.blob) {
      const id = "r" + U.uid();
      X.last.id = id;
      try {
        await S.Rec.add({ id, ts: Date.now(), date: U.todayKey(), kind: st.rec.kind, keep: !!st.rec.keep, seconds: Math.round(seconds), mime: res.mime, blob: res.blob });
      } catch (e) { /* Wiedergabe klappt trotzdem */ }
    }
    X.stopping = false;
    next();
  }

  /* ---------------- Zählen ---------------- */
  function secondsForRate() { return Math.max(1, (X.last && X.last.seconds) || CFG.aehmRec); }
  function updateRate() {
    const a = X.cnt.a, o = X.cnt.o;
    const rate = (a + o) / (secondsForRate() / 60);
    const ea = document.getElementById("cnt-a"), eo = document.getElementById("cnt-o"), er = document.getElementById("rate");
    if (ea) ea.textContent = a;
    if (eo) eo.textContent = o;
    if (er) er.textContent = U.fmtNum(rate, 1);
    const prev = document.getElementById("rate-prev");
    if (prev) {
      if (X.baseKind === "vergleich") {
        const b = S.baselineList().find((x) => x.kind === "basis" && x.rate !== null);
        prev.textContent = b ? "Startaufnahme: " + U.fmtNum(b.rate, 1) + " pro Minute." : "";
      } else {
        const last = lastRate();
        prev.textContent = last === null ? "" : "Letztes Mal: " + U.fmtNum(last, 1) + " pro Minute.";
      }
    }
  }
  function lastRate() {
    const list = S.state.sessions.filter((s) => s.fillers && s.id !== X.sess.id);
    if (!list.length) return null;
    return list[list.length - 1].fillers.rate;
  }
  function persistSess() {
    if (!X.sessAdded) { S.addSession(X.sess); X.sessAdded = true; } else S.save();
  }

  /* ---------------- Abschluss ---------------- */
  function finishData() {
    X.sess.completed = true;
    X.sess.word = wordIdxToday();
    persistSess();
    S.markDone(elapsed(), wordIdxToday());
  }
  function finalHtml() {
    const f = X.sess.fillers;
    const answers = X.sess.answers.filter((a) => a.avg !== null && a.avg !== undefined);
    const avgR = U.avg(answers.map((a) => a.avg));
    const sk = S.streak();
    const today = U.todayKey();
    let extra = "";
    if (X.baseKind) extra += `<div class="card tip"><p class="who">Gespeichert</p><p>Deine ${X.baseKind === "basis" ? "Startaufnahme" : "Vergleichsaufnahme"} findest du unter „Fortschritt“. Nächste Vergleichsaufnahme in ${CFG.vergleichTage / 7} Wochen.</p></div>`;
    if (U.isMonday(today)) extra += `<div class="card tip"><p class="who">Neu heute</p><p>Die Challenge der Woche wartet auf der Startseite.</p></div>`;
    if (U.isSunday(today)) extra += `<div class="card tip"><p class="who">Sonntag</p><p>Zeit für deinen Wochenrückblick.</p></div>`;
    return `<div class="done-badge" aria-hidden="true">✓</div>
      <p class="lead center">Starke Leistung. Heute zählt.</p>
      <div class="stat-row">
        <div class="stat"><b>${sk.current}</b><span>${sk.current === 1 ? "Tag" : "Tage"} in Folge</span></div>
        <div class="stat"><b>${f ? U.fmtNum(f.rate, 1) : "–"}</b><span>Füllwörter pro Minute</span></div>
        <div class="stat"><b>${avgR === null ? "–" : U.fmtNum(avgR, 1)}</b><span>Selbstbewertung Ø</span></div>
      </div>
      <p class="hint center">Dauer: ${U.fmtClock(elapsed())} Minuten</p>
      ${extra}`;
  }
  function finalFoot() {
    const sun = U.isSunday(U.todayKey());
    return (sun ? `<button class="btn ghost big" data-act="s-review">Zum Wochenrückblick</button>` : "") +
      `<button class="btn primary big" data-act="s-end">Fertig</button>`;
  }

  /* ---------------- Start / Ende ---------------- */
  function start() {
    unlockAudio();
    S.ensureStart();
    const week = S.weekNumber();
    X = {
      week, struct: structureToday(), baseKind: S.baselineDue(), t0: Date.now(), i: 0, steps: [], round: null, cnt: { a: 0, o: 0 },
      micOK: false, last: null, url: null, iv: null, t: null, sessAdded: false, rc: null,
      sess: { id: "s" + U.uid(), date: U.todayKey(), ts: Date.now(), week, structure: structureToday().id, fillers: null, answers: [], completed: false }
    };
    X.steps = buildSteps();
    document.body.classList.add("in-session");
    wakeOn();
    X.clock = setInterval(updateTotal, 1000);
    show();
  }
  function cleanup() {
    if (!X) return;
    clearTimer();
    clearInterval(X.clock);
    try { cleanupAudio(); } catch (e) { /* egal */ }
    Rec.abort();
    wakeOff();
    document.body.classList.remove("in-session");
    X = null;
  }
  function endSession(target) {
    cleanup();
    if (location.hash === (target || "#/heute")) window.ACUI.route();
    else location.hash = target || "#/heute";
  }

  /* ---------------- Aktionen (data-act) ---------------- */
  const A = {
    "s-next": () => { unlockAudio(); next(); },
    "mic-help": async () => {
      const wasRunning = X && X.t && !X.t.paused;
      if (wasRunning) A["s-pause"]();
      await window.ACUI.modal({
        title: "Mikrofon freigeben",
        html: micHelpList(),
        buttons: [{ label: "Verstanden", value: "ok", cls: "primary" }]
      });
      if (X && wasRunning && X.t && X.t.paused) A["s-pause"]();
    },
    "s-pause": () => {
      const t = X.t; if (!t) return;
      const btn = document.getElementById("pause-btn");
      const now = Date.now();
      const isRec = !!cur().rec;
      if (t.paused) {
        t.end = now + t.left; t.paused = false; if (btn) btn.textContent = "Pause";
        if (isRec && X.rc) { Rec.resume(); X.rc.pausedMs += now - X.rc.pauseT; X.rc.pauseT = 0; }
      } else {
        t.left = Math.max(0, t.end - now); t.paused = true; if (btn) btn.textContent = "Weiter";
        if (isRec && X.rc) { Rec.pause(); X.rc.pauseT = now; }
      }
      const b = document.getElementById("breath"); if (b) b.classList.toggle("paused", t.paused);
      const d = document.querySelector(".rec-dot"); if (d) d.classList.toggle("paused", t.paused);
      const rs = document.getElementById("rec-state");
      if (rs && isRec) rs.textContent = t.paused ? "Pausiert" : (X.micOK ? "Aufnahme läuft" : "Ohne Aufnahme");
    },
    "s-extend": () => {
      const t = X.t; if (!t) return;
      if (t.paused) t.left += CFG.extend * 1000; else t.end += CFG.extend * 1000;
      t.total += CFG.extend;
      tick();
    },
    "s-quit": async () => {
      const wasRunning = X.t && !X.t.paused;
      if (wasRunning) A["s-pause"]();
      const r = await window.ACUI.modal({
        title: "Einheit abbrechen?",
        text: "Bereits gespeicherte Werte bleiben erhalten. Der Tag zählt aber erst, wenn du die Einheit abschließt.",
        buttons: [{ label: "Abbrechen und beenden", value: "quit", cls: "danger" }, { label: "Weitermachen", value: "stay", cls: "primary" }]
      });
      if (r === "quit") { endSession(); return; }
      if (X && wasRunning && X.t && X.t.paused) A["s-pause"]();
    },
    "s-startrec": async () => {
      unlockAudio();
      const b = document.getElementById("start-rec");
      if (b) { b.disabled = true; b.textContent = "Mikrofon wird vorbereitet …"; }
      X.micOK = await ensureMic();
      next();
    },
    "s-startm3": () => { unlockAudio(); next(); },
    "s-skipthink": async () => { clearTimer(); await X.micPromise; next(); },
    "s-stop": () => stopRecording(),
    "cnt": (el) => { X.cnt[el.dataset.k]++; updateRate(); buzz(15); },
    "cnt-minus": (el) => { if (X.cnt[el.dataset.k] > 0) X.cnt[el.dataset.k]--; updateRate(); },
    "cnt-done": () => {
      const secs = secondsForRate();
      const total = X.cnt.a + X.cnt.o;
      const rate = Math.round((total / (secs / 60)) * 10) / 10;
      X.sess.fillers = { aehm: X.cnt.a, other: X.cnt.o, seconds: Math.round(secs), rate, topic: X.baseKind ? null : X.topic, base: X.baseKind || null };
      persistSess();
      if (X.baseKind) {
        S.upsertBaseline({ id: (X.last && X.last.id) || "n" + U.uid(), kind: X.baseKind, date: U.todayKey(), ts: Date.now(), rate, seconds: Math.round(secs) });
      }
      next();
    },
    "rate": (el) => {
      const R = X.round; if (!R) return;
      const q = el.dataset.q, v = Number(el.dataset.v);
      R.ratings[q] = v;
      document.querySelectorAll(`.scale button[data-q="${q}"]`).forEach((b) => {
        const on = Number(b.dataset.v) === v;
        b.classList.toggle("on", on);
        b.setAttribute("aria-checked", on ? "true" : "false");
      });
      if (D.BEWERTUNG.every((b) => R.ratings[b[0]])) enableRateButtons();
    },
    "rate-skip": () => {
      const R = X.round; if (!R) return;
      R.skipped = true; enableRateButtons();
      const n = document.querySelector('[data-act="rate-skip"]'); if (n) n.hidden = true;
    },
    "m3-done": () => { saveAnswer(); next(); },
    "s-review": () => endSession("#/rueckblick"),
    "s-end": () => endSession()
  };
  function enableRateButtons() {
    const b = document.getElementById("rate-next"); if (b) b.disabled = false;
  }
  function saveAnswer() {
    const R = X.round; if (!R || R.saved) return;
    R.saved = true;
    const vals = D.BEWERTUNG.map((b) => R.ratings[b[0]]).filter(Boolean);
    const rated = vals.length === D.BEWERTUNG.length;
    X.sess.answers.push({
      q: R.q, structure: X.struct.id, seconds: Math.round((X.last && X.last.seconds) || 0),
      ratings: rated ? Object.assign({}, R.ratings) : null,
      avg: rated ? Math.round(U.avg(vals) * 100) / 100 : null
    });
    persistSess();
  }

  window.ACSESSION = {
    start, actions: A,
    isActive: () => !!X,
    abort: () => cleanup(),
    plan: () => ({
      struct: structureToday(), twisters: twistersToday(), sentence: sentenceToday(), word: D.WOERTER[wordIdxToday()],
      m3: m3Seconds, visible: structVisible, base: S.baselineDue()
    }),
    wordIdxToday
  };
})();
