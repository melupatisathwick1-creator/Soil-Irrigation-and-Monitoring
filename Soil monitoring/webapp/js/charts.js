/* SoilSense — dependency-free SVG charts */
(function () {
  'use strict';
  const U = SM.util;
  let uid = 0;

  const escape = U.esc;

  function smoothPath(pts) {
    if (!pts.length) return '';
    if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  function legendHtml(series) {
    return `<div class="chart-legend">${series.map((s) => `<span class="legend-item"><i style="background:${escape(s.color)}"></i>${escape(s.name)}</span>`).join('')}</div>`;
  }

  /**
   * Line chart
   * opts: { series:[{name,color,points:[{x,y}]}], yMin, yMax, height, suffix, thresholds:[{y,label,color}], fill, xFormat }
   */
  function lineChart(el, opts) {
    if (!el) return;
    const series = (opts.series || []).filter((s) => s.points && s.points.length);
    if (!series.length) {
      el.innerHTML = '<div class="chart-empty">No sensor history available yet.</div>';
      return;
    }
    const W = 760;
    const H = opts.height || 280;
    const m = { l: 46, r: 20, t: 18, b: 32 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;

    const allX = series.flatMap((s) => s.points.map((p) => new Date(p.x).getTime()));
    let xmin = Math.min(...allX);
    let xmax = Math.max(...allX);
    if (xmin === xmax) { xmin -= 3600000; xmax += 3600000; }

    const allY = series.flatMap((s) => s.points.map((p) => Number(p.y)));
    (opts.thresholds || []).forEach((t) => allY.push(Number(t.y)));
    let ymin = opts.yMin != null ? opts.yMin : Math.max(0, Math.floor((Math.min(...allY) - 4) / 5) * 5);
    let ymax = opts.yMax != null ? opts.yMax : Math.ceil((Math.max(...allY) + 4) / 5) * 5;
    if (ymax <= ymin) ymax = ymin + 10;

    const sx = (t) => m.l + ((new Date(t).getTime() - xmin) / (xmax - xmin)) * iw;
    const sy = (v) => m.t + ih - ((U.clamp(v, ymin, ymax) - ymin) / (ymax - ymin)) * ih;
    const suffix = opts.suffix != null ? opts.suffix : '%';
    const xFormat = opts.xFormat || ((d) => U.fmtTime(d));

    const gridTicks = 5;
    let grid = '';
    for (let i = 0; i <= gridTicks; i++) {
      const val = ymin + ((ymax - ymin) * i) / gridTicks;
      const y = sy(val);
      grid += `<line x1="${m.l}" y1="${y.toFixed(1)}" x2="${W - m.r}" y2="${y.toFixed(1)}" class="c-grid"/>`;
      grid += `<text x="${m.l - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="c-axis-text">${escape(U.round(val, 0))}${escape(suffix)}</text>`;
    }
    let xlabels = '';
    const labels = Math.min(5, Math.max(2, Math.floor(iw / 120)));
    for (let i = 0; i <= labels; i++) {
      const t = xmin + ((xmax - xmin) * i) / labels;
      const x = sx(t);
      const anchor = i === 0 ? 'start' : i === labels ? 'end' : 'middle';
      xlabels += `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="${anchor}" class="c-axis-text">${escape(xFormat(new Date(t)))}</text>`;
    }

    let thresholds = '';
    (opts.thresholds || []).forEach((th) => {
      if (th.y == null) return;
      const y = sy(th.y);
      const color = th.color || '#C6473B';
      thresholds += `<line x1="${m.l}" y1="${y.toFixed(1)}" x2="${W - m.r}" y2="${y.toFixed(1)}" stroke="${escape(color)}" stroke-width="1.2" stroke-dasharray="5 5" opacity="0.85"/>`;
      thresholds += `<text x="${W - m.r - 2}" y="${(y - 5).toFixed(1)}" text-anchor="end" class="c-threshold-text" fill="${escape(color)}">${escape(th.label)}</text>`;
    });

    let defs = '';
    let paths = '';
    const fillFirst = opts.fill && series.length === 1;
    series.forEach((s, idx) => {
      const pts = s.points
        .map((p) => ({ x: sx(p.x), y: sy(Number(p.y)), raw: p }))
        .sort((a, b) => a.x - b.x);
      const d = smoothPath(pts);
      if (fillFirst) {
        const gid = `grad-${++uid}`;
        defs += `<linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="${escape(s.color)}" stop-opacity="0.22"/><stop offset="100%" stop-color="${escape(s.color)}" stop-opacity="0"/></linearGradient>`;
        const area = `${d} L ${pts[pts.length - 1].x.toFixed(1)} ${(m.t + ih).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(m.t + ih).toFixed(1)} Z`;
        paths += `<path d="${area}" fill="url(#${gid})"/>`;
      }
      paths += `<path d="${d}" fill="none" stroke="${escape(s.color)}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
      const last = pts[pts.length - 1];
      paths += `<circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="4.5" fill="#fff" stroke="${escape(s.color)}" stroke-width="2.4"/>`;
      // hover targets
      pts.forEach((p) => {
        const tip = `${s.name} · ${U.fmtDateTime(p.raw.x)} · ${p.raw.y}${suffix}`;
        paths += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="8" fill="transparent" class="c-hover"><title>${escape(tip)}</title></circle>`;
      });
    });

    el.innerHTML = `${legendHtml(series)}<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escape(opts.ariaLabel || 'Line chart')}" preserveAspectRatio="xMidYMid meet"><defs>${defs}</defs>${grid}${xlabels}${thresholds}${paths}</svg>`;
  }

  /**
   * Grouped bar chart
   * opts: { categories:['Tomato'], series:[{name,color,values:[..]}], height, suffix }
   */
  function groupedBars(el, opts) {
    if (!el) return;
    const categories = opts.categories || [];
    const series = opts.series || [];
    if (!categories.length || !series.some((s) => s.values.some((v) => Number(v) > 0))) {
      el.innerHTML = '<div class="chart-empty">No yield records to compare yet.</div>';
      return;
    }
    const W = 760;
    const H = opts.height || 280;
    const m = { l: 58, r: 20, t: 26, b: 42 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const maxVal = Math.max(1, ...series.flatMap((s) => s.values.map((v) => Number(v) || 0)));
    const mag = Math.pow(10, Math.floor(Math.log10(maxVal)));
    const stepBase = maxVal / mag;
    let step = stepBase <= 1 ? 1 : stepBase <= 2 ? 2 : stepBase <= 5 ? 5 : 10;
    let ymax = step * mag;
    if (ymax < maxVal) ymax = (step + 1) * mag;
    const suffix = opts.suffix || '';
    const fmtVal = opts.valueFormat || ((v) => U.num(v));

    const gridTicks = 4;
    let grid = '';
    for (let i = 0; i <= gridTicks; i++) {
      const val = (ymax * i) / gridTicks;
      const y = m.t + ih - (val / ymax) * ih;
      grid += `<line x1="${m.l}" y1="${y.toFixed(1)}" x2="${W - m.r}" y2="${y.toFixed(1)}" class="c-grid"/>`;
      grid += `<text x="${m.l - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="c-axis-text">${escape(fmtVal(Math.round(val)))}${escape(suffix)}</text>`;
    }

    const groupW = iw / categories.length;
    const innerPad = Math.min(18, groupW * 0.12);
    const gap = 6;
    const barW = Math.max(10, Math.min(46, (groupW - innerPad * 2 - gap * (series.length - 1)) / series.length));
    let bars = '';
    categories.forEach((cat, ci) => {
      const gx = m.l + ci * groupW;
      const totalW = barW * series.length + gap * (series.length - 1);
      const startX = gx + (groupW - totalW) / 2;
      series.forEach((s, si) => {
        const val = Number(s.values[ci]) || 0;
        const h = (val / ymax) * ih;
        const x = startX + si * (barW + gap);
        const y = m.t + ih - h;
        bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="4" fill="${escape(s.color)}"><title>${escape(`${cat} · ${s.name}: ${fmtVal(val)}${suffix}`)}</title></rect>`;
        if (val > 0) {
          bars += `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" class="c-bar-value">${escape(fmtVal(val))}</text>`;
        }
      });
      bars += `<text x="${(gx + groupW / 2).toFixed(1)}" y="${H - 14}" text-anchor="middle" class="c-axis-text">${escape(cat)}</text>`;
    });

    el.innerHTML = `${legendHtml(series)}<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escape(opts.ariaLabel || 'Bar chart')}" preserveAspectRatio="xMidYMid meet">${grid}${bars}<line x1="${m.l}" y1="${(m.t + ih).toFixed(1)}" x2="${W - m.r}" y2="${(m.t + ih).toFixed(1)}" class="c-axis"/>${''}</svg>`;
  }

  SM.charts = { lineChart, groupedBars };
})();
