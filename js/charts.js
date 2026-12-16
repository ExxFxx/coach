/* Liniendiagramme (SVG) und Kalender, ohne Bibliothek */
(function () {
  "use strict";
  const U = window.ACUTIL;

  /* points: [{ d: "YYYY-MM-DD", y: Zahl }]  opts: { yMin, yMax, fixed, digits, label } */
  function lineChart(points, opts) {
    opts = opts || {};
    const W = 360, H = 210, L = 38, R = 14, T = 14, B = 32;
    const pw = W - L - R, ph = H - T - B;
    if (!points.length) return "";
    const xs = points.map((p) => U.dayNum(p.d));
    const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    let yMin = opts.yMin !== undefined ? opts.yMin : 0;
    let yMax = opts.yMax;
    if (yMax === undefined) {
      const m = Math.max.apply(null, points.map((p) => p.y));
      yMax = Math.max(8, Math.ceil((m * 1.1) / 4) * 4);
    }
    const sx = (x) => (x1 === x0 ? L + pw / 2 : L + ((x - x0) / (x1 - x0)) * pw);
    const sy = (y) => T + ph - ((y - yMin) / (yMax - yMin)) * ph;
    const ticks = opts.ticks || 4;
    let g = "";
    for (let i = 0; i <= ticks; i++) {
      const v = yMin + ((yMax - yMin) * i) / ticks;
      const y = sy(v);
      g += `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
      g += `<text class="ch-ylab" x="${L - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end">${U.fmtNum(v, Number.isInteger(v) ? 0 : 1)}</text>`;
    }
    const path = points.map((p, i) => `${i ? "L" : "M"}${sx(U.dayNum(p.d)).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ");
    const dots = points.map((p) => {
      const cx = sx(U.dayNum(p.d)).toFixed(1), cy = sy(p.y).toFixed(1);
      return `<circle class="ch-dot" cx="${cx}" cy="${cy}" r="5"><title>${U.fmtShort(p.d)}: ${U.fmtNum(p.y, opts.digits === undefined ? 1 : opts.digits)}</title></circle>`;
    }).join("");
    let xl = `<text class="ch-xlab" x="${sx(x0).toFixed(1)}" y="${H - 10}" text-anchor="${x1 === x0 ? "middle" : "start"}">${U.fmtShort(points[0].d)}</text>`;
    if (x1 !== x0) {
      xl += `<text class="ch-xlab" x="${sx(x1).toFixed(1)}" y="${H - 10}" text-anchor="end">${U.fmtShort(points[points.length - 1].d)}</text>`;
    }
    const first = points[0], last = points[points.length - 1];
    const aria = (opts.label || "Diagramm") + ": " + points.length + " Werte, zuletzt " + U.fmtNum(last.y, opts.digits === undefined ? 1 : opts.digits) +
      (points.length > 1 ? ", zuerst " + U.fmtNum(first.y, opts.digits === undefined ? 1 : opts.digits) : "");
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${U.esc(aria)}" preserveAspectRatio="xMidYMid meet">${g}` +
      (points.length > 1 ? `<path class="ch-line" d="${path}"/>` : "") + dots + xl + `</svg>`;
  }

  /* Monatskalender, Woche beginnt am Montag */
  function calendar(year, month, doneSet, todayK, isTrain) {
    const first = new Date(year, month, 1, 12);
    const lead = (first.getDay() + 6) % 7;
    const days = new Date(year, month + 1, 0).getDate();
    let cells = "";
    for (const w of U.WT_KURZ) cells += `<div class="cal-h" aria-hidden="true">${w}</div>`;
    for (let i = 0; i < lead; i++) cells += `<div class="cal-c empty"></div>`;
    for (let d = 1; d <= days; d++) {
      const k = year + "-" + U.pad(month + 1) + "-" + U.pad(d);
      const done = doneSet.has(k);
      const free = !done && isTrain && !isTrain(k);
      const cls = "cal-c" + (done ? " done" : "") + (free ? " free" : "") + (k === todayK ? " today" : "");
      const lab = U.fmtLong(k) + (done ? ", trainiert" : free ? ", freier Tag" : "");
      cells += `<div class="${cls}" role="img" aria-label="${U.esc(lab)}"><span>${d}</span></div>`;
    }
    return `<div class="cal-grid">${cells}</div>`;
  }

  window.ACCHARTS = { lineChart, calendar };
})();
