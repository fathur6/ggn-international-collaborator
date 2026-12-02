/* ==========================================================================
   50 — Charts
   Dependency-free inline SVG. Every chart degrades to a readable empty state,
   includes <title> tooltips, and inherits colour from the design tokens.
   ========================================================================== */
(function () {
  'use strict';

  const U = window.SCCC.U;
  const C = window.SCCC.C;
  const Charts = {};

  const SERIES = C.CHART_COLORS;

  function esc(s) { return U.escapeHtml(s); }

  function niceMax(value, steps) {
    if (!value || value <= 0) return steps;
    const unit = Math.ceil(value / steps);
    return unit * steps;
  }

  Charts.empty = function (message) {
    return '<div class="chart-empty">' + esc(message || 'No data for the current selection') + '</div>';
  };

  /* ------------------------------------------------------------------ donut */
  Charts.donut = function (items, opts) {
    const options = opts || {};
    const data = (items || []).filter(d => d.value > 0);
    if (!data.length) return Charts.empty(options.emptyText || 'No data to display');
    const total = U.sum(data, d => d.value);
    const size = options.size || 168;
    const stroke = options.stroke || 18;
    const r = (size - stroke) / 2;
    const cx = size / 2; const cy = size / 2;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    const arcs = data.map((d, i) => {
      const frac = d.value / total;
      const len = frac * circ;
      const color = d.color || SERIES[i % SERIES.length];
      const seg = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + color +
        '" stroke-width="' + stroke + '" stroke-dasharray="' + (len - 1.5) + ' ' + (circ - len + 1.5) +
        '" stroke-dashoffset="' + (-offset) + '" stroke-linecap="butt" transform="rotate(-90 ' + cx + ' ' + cy + ')">' +
        '<title>' + esc(d.label) + ': ' + d.value + ' (' + Math.round(frac * 100) + '%)</title></circle>';
      offset += len;
      return seg;
    }).join('');

    const centerValue = options.centerValue !== undefined ? options.centerValue : total;
    const centerLabel = options.centerLabel || 'Total';

    const legend = options.legend === false ? '' : '<div class="chart-legend">' + data.map((d, i) =>
      '<span class="chart-legend__item"><span class="chart-legend__swatch" style="background:' + (d.color || SERIES[i % SERIES.length]) + '"></span>' +
      esc(d.label) + ' <span class="chart-legend__value">' + d.value + '</span></span>'
    ).join('') + '</div>';

    return '<div class="donut-wrap">' +
      '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" role="img" aria-label="' + esc(centerLabel) + '">' +
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="var(--surface-3)" stroke-width="' + stroke + '"/>' +
        arcs +
        '<text x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle" class="chart__value" style="font-size:20px;font-weight:660">' + esc(centerValue) + '</text>' +
        '<text x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle" style="font-size:8.5px;letter-spacing:.08em;text-transform:uppercase">' + esc(centerLabel) + '</text>' +
      '</svg>' + legend +
    '</div>';
  };

  /* ------------------------------------------------------- horizontal bars */
  Charts.hbars = function (items, opts) {
    const options = opts || {};
    const data = (items || []).filter(d => d.value !== null && d.value !== undefined);
    if (!data.length) return Charts.empty(options.emptyText || 'No data to display');
    const max = Math.max.apply(null, data.map(d => Number(d.value) || 0)) || 1;
    const labelW = options.labelWidth || 62;
    const width = 420;
    const rightPad = 38;
    const barArea = width - labelW - rightPad;
    const rowH = options.rowHeight || 30;
    const barH = options.barHeight || 11;
    const height = data.length * rowH + 6;
    const maxValue = options.max !== undefined ? options.max : null;

    const rows = data.map((d, i) => {
      const y = i * rowH + 4;
      const w = maxValue ? (Math.max(0, Math.min(1, (Number(d.value) || 0) / maxValue)) * barArea) : ((Number(d.value) || 0) / max) * barArea;
      const color = d.color || SERIES[i % SERIES.length];
      const valueLabel = d.display !== undefined ? d.display : d.value;
      return '<g class="chart__bar" data-chart-key="' + esc(d.key || d.label) + '">' +
        '<title>' + esc(d.label) + ': ' + esc(valueLabel) + (d.hint ? ' — ' + esc(d.hint) : '') + '</title>' +
        '<text x="0" y="' + (y + barH - 1) + '" style="font-size:10px;font-weight:600">' + esc(d.label) + '</text>' +
        '<rect x="' + labelW + '" y="' + y + '" width="' + barArea + '" height="' + barH + '" rx="' + (barH / 2) + '" fill="var(--surface-3)"/>' +
        '<rect x="' + labelW + '" y="' + y + '" width="' + Math.max(w, 2) + '" height="' + barH + '" rx="' + (barH / 2) + '" fill="' + color + '" opacity="0.9"/>' +
        '<text class="chart__value" x="' + (width - 2) + '" y="' + (y + barH - 1) + '" text-anchor="end">' + esc(valueLabel) + '</text>' +
        '<rect x="0" y="' + y + '" width="' + width + '" height="' + rowH + '" fill="transparent"/>' +
      '</g>';
    }).join('');

    return '<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + esc(options.ariaLabel || 'Bar chart') + '">' + rows + '</svg>';
  };

  /* ------------------------------------------------------- stacked columns */
  Charts.stacked = function (items, series, opts) {
    const options = opts || {};
    const data = (items || []).filter(Boolean);
    if (!data.length) return Charts.empty(options.emptyText || 'No data to display');
    const width = 720;
    const height = options.height || 210;
    const padL = 24; const padB = 26; const padT = 8; const padR = 6;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const rawMax = Math.max(1, Math.max.apply(null, data.map(d => U.sum(series, s => Number(d.values[s.key]) || 0))));
    const steps = 4;
    const max = niceMax(rawMax, steps);
    const groupW = plotW / data.length;
    const barW = Math.min(26, groupW * 0.55);

    let grid = '';
    for (let i = 0; i <= steps; i++) {
      const y = padT + plotH - (plotH / steps) * i;
      grid += '<line class="chart__grid" x1="' + padL + '" y1="' + y + '" x2="' + (width - padR) + '" y2="' + y + '"/>';
      grid += '<text x="' + (padL - 5) + '" y="' + (y + 3) + '" text-anchor="end" style="font-size:9px">' + Math.round((max / steps) * i) + '</text>';
    }

    const bars = data.map((d, i) => {
      const x = padL + groupW * i + (groupW - barW) / 2;
      let y = padT + plotH;
      const total = U.sum(series, s => Number(d.values[s.key]) || 0);
      const segs = series.map((s, si) => {
        const v = Number(d.values[s.key]) || 0;
        if (!v) return '';
        const h = (v / max) * plotH;
        y -= h;
        return '<rect x="' + x + '" y="' + y + '" width="' + barW + '" height="' + Math.max(h - 1, 1) + '" rx="2" fill="' + (s.color || SERIES[si % SERIES.length]) + '">' +
          '<title>' + esc(d.label) + ' — ' + esc(s.label) + ': ' + v + '</title></rect>';
      }).join('');
      const label = '<text x="' + (x + barW / 2) + '" y="' + (height - 8) + '" text-anchor="middle" style="font-size:9.5px">' + esc(d.label) + '</text>';
      const totalLabel = total ? '<text class="chart__value" x="' + (x + barW / 2) + '" y="' + (padT + plotH - (total / max) * plotH - 4) + '" text-anchor="middle">' + total + '</text>' : '';
      return '<g>' + segs + label + totalLabel + '</g>';
    }).join('');

    return '<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + esc(options.ariaLabel || 'Stacked column chart') + '">' +
      grid + bars + '<line class="chart__axis" x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (width - padR) + '" y2="' + (padT + plotH) + '"/></svg>' +
      '<div class="chart-legend">' + series.map((s, i) =>
        '<span class="chart-legend__item"><span class="chart-legend__swatch" style="background:' + (s.color || SERIES[i % SERIES.length]) + '"></span>' + esc(s.label) + '</span>'
      ).join('') + '</div>';
  };

  /* ------------------------------------------------------------- line/area */
  Charts.line = function (points, series, opts) {
    const options = opts || {};
    const data = points || [];
    if (!data.length) return Charts.empty(options.emptyText || 'No trend data yet');
    const width = 720;
    const height = options.height || 200;
    const padL = 26; const padB = 24; const padT = 10; const padR = 10;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const allValues = [];
    series.forEach(s => data.forEach(d => { const v = Number(d[s.key]); if (!isNaN(v)) allValues.push(v); }));
    const gridCount = 4;
    const max = niceMax(Math.max.apply(null, allValues.concat([1])), gridCount);
    const stepX = data.length > 1 ? plotW / (data.length - 1) : plotW;

    const pathFor = key => {
      let started = false;
      return data.map((d, i) => {
        const x = padL + stepX * i;
        const v = Number(d[key]) || 0;
        const y = padT + plotH - (v / max) * plotH;
        const cmd = started ? 'L' : 'M';
        started = true;
        return cmd + x.toFixed(1) + ' ' + y.toFixed(1);
      }).join(' ');
    };

    let grid = '';
    for (let i = 0; i <= gridCount; i++) {
      const y = padT + plotH - (plotH / gridCount) * i;
      grid += '<line class="chart__grid" x1="' + padL + '" y1="' + y + '" x2="' + (width - padR) + '" y2="' + y + '"/>';
      grid += '<text x="' + (padL - 4) + '" y="' + (y + 3) + '" text-anchor="end" style="font-size:9px">' + Math.round((max / gridCount) * i) + '</text>';
    }

    const labelEvery = Math.ceil(data.length / 6);
    const labels = data.map((d, i) => {
      if (i % labelEvery !== 0 && i !== data.length - 1) return '';
      const x = padL + stepX * i;
      return '<text x="' + x + '" y="' + (height - 7) + '" text-anchor="middle" style="font-size:9px">' + esc(d.label) + '</text>';
    }).join('');

    const areas = series.map((s, si) => {
      const color = s.color || SERIES[si % SERIES.length];
      const path = pathFor(s.key);
      const area = path + ' L' + (padL + stepX * (data.length - 1)).toFixed(1) + ' ' + (padT + plotH) + ' L' + padL + ' ' + (padT + plotH) + ' Z';
      return '<path d="' + area + '" fill="' + color + '" opacity="0.07"/>' +
        '<path d="' + path + '" fill="none" stroke="' + color + '" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>' +
        data.map((d, i) => {
          const x = padL + stepX * i;
          const v = Number(d[s.key]) || 0;
          const y = padT + plotH - (v / max) * plotH;
          return '<circle cx="' + x + '" cy="' + y + '" r="2.4" fill="var(--surface)" stroke="' + color + '" stroke-width="1.6"><title>' + esc(d.label) + ' — ' + esc(s.label) + ': ' + v + '</title></circle>';
        }).join('');
    }).join('');

    return '<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + esc(options.ariaLabel || 'Trend chart') + '">' +
      grid + areas + labels + '</svg>' +
      '<div class="chart-legend">' + series.map((s, i) =>
        '<span class="chart-legend__item"><span class="chart-legend__swatch" style="background:' + (s.color || SERIES[i % SERIES.length]) + '"></span>' + esc(s.label) + '</span>'
      ).join('') + '</div>';
  };

  /* ------------------------------------------------------------- sparkline */
  Charts.spark = function (values, opts) {
    const options = opts || {};
    const data = (values || []).map(Number).filter(v => !isNaN(v));
    if (data.length < 2) return '';
    const w = options.width || 62;
    const h = options.height || 20;
    const max = Math.max.apply(null, data) || 1;
    const min = Math.min.apply(null, data);
    const span = max - min || 1;
    const step = w / (data.length - 1);
    const path = data.map((v, i) => (i ? 'L' : 'M') + (i * step).toFixed(1) + ' ' + (h - ((v - min) / span) * (h - 2) - 1).toFixed(1)).join(' ');
    const color = options.color || 'var(--brand)';
    return '<svg class="kpi__spark" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' +
      '<path d="' + path + '" fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  };

  /* ---------------------------------------------------------- progress ring */
  Charts.ring = function (percent, opts) {
    const options = opts || {};
    const size = options.size || 64;
    const stroke = options.stroke || 6;
    const r = (size - stroke) / 2;
    const circ = 2 * Math.PI * r;
    const pct = percent === null || percent === undefined ? 0 : U.clamp(percent, 0, 100);
    const color = options.color || 'var(--brand)';
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + esc(options.label || 'Score') + '">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--surface-3)" stroke-width="' + stroke + '"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="' + stroke +
      '" stroke-dasharray="' + ((pct / 100) * circ).toFixed(1) + ' ' + circ.toFixed(1) + '" stroke-linecap="round" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>' +
      (options.showValue === false ? '' : '<text x="' + size / 2 + '" y="' + (size / 2 + 4) + '" text-anchor="middle" style="font-size:13px;font-weight:660;fill:var(--text)">' + (percent === null ? '–' : pct) + '</text>') +
      '</svg>';
  };

  /* ------------------------------------------------ mini gantt (table cell) */
  Charts.miniGantt = function (activity, windowStart, windowEnd, todayIso) {
    const start = U.parseDate(activity.PlannedStartDate || activity.ActualStartDate);
    const end = U.parseDate(activity.TargetCompletionDate || activity.ActualCompletionDate);
    if (!start && !end) {
      return '<div class="mini-gantt"><div class="mini-gantt__empty">Not yet scheduled</div></div>';
    }
    const s = start || end;
    const e = end || start;
    const span = Math.max(windowEnd - windowStart, 1);
    const left = U.clamp(((s - windowStart) / span) * 100, 0, 100);
    const right = U.clamp(((e - windowStart) / span) * 100, 0, 100);
    const width = Math.max(right - left, 2.5);
    const instantaneous = Math.abs(e - s) < 3 * 86400000;
    const progress = U.pct(activity.ProgressPercentage);
    const status = activity._effectiveStatus || activity.ActivityStatus;
    const todayPct = U.clamp(((U.parseDate(todayIso) - windowStart) / span) * 100, 0, 100);
    const showToday = todayPct > 0 && todayPct < 100;

    const spanMarkup = instantaneous
      ? '<div class="mini-gantt__dot" data-status="' + esc(status) + '" style="left:' + left + '%" title="' + esc(U.fmtDate(s) + ' · ' + (progress === null ? 'no progress recorded' : progress + '%')) + '"></div>'
      : '<div class="mini-gantt__span" style="left:' + left + '%;width:' + width + '%" title="' + esc(U.fmtDate(s) + ' → ' + U.fmtDate(e)) + '">' +
          '<div class="mini-gantt__fill" data-status="' + esc(status) + '" style="width:' + (progress === null ? 0 : progress) + '%"></div>' +
        '</div>';

    return '<div class="mini-gantt">' +
      '<div class="mini-gantt__track">' +
        (showToday ? '<div class="mini-gantt__today" style="left:' + todayPct + '%"></div>' : '') +
        spanMarkup +
      '</div>' +
      '<div class="mini-gantt__meta">' +
        '<span>' + esc(U.fmtShort(s)) + ' – ' + esc(U.fmtShort(e)) + '</span>' +
        '<span class="dotsep"></span>' +
        '<strong>' + (progress === null ? 'No progress recorded' : progress + '%') + '</strong>' +
      '</div>' +
    '</div>';
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.Charts = Charts;
})();
