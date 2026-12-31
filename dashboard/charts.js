/* Small dependency-free SVG chart helpers. Colours are CSS variables so both themes work without redrawing. */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  let tip;
  function showTip(html, e) {
    if (!tip) { tip = document.createElement("div"); tip.className = "tip"; document.body.appendChild(tip); }
    tip.innerHTML = html; tip.style.display = "block";
    let x = e.clientX + 14, y = e.clientY + 14;
    if (x + tip.offsetWidth > innerWidth - 8) x = e.clientX - tip.offsetWidth - 14;
    if (y + tip.offsetHeight > innerHeight - 8) y = e.clientY - tip.offsetHeight - 14;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  const hideTip = () => { if (tip) tip.style.display = "none"; };
  const sw = (c, line) => `<span class="sw${line ? " sw-line" : ""}" style="--c:${c}"></span>`;

  function ticks(min, max, n = 5) {
    const span = max - min || 1, mag = Math.pow(10, Math.floor(Math.log10(span / n)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= n + 0.5) || mag * 10, out = [];
    for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(+v.toFixed(10));
    return out;
  }
  function legend(box, series) {
    if (series.length < 2) return;
    const d = document.createElement("div"); d.className = "legend";
    d.innerHTML = series.map(s => `<span>${sw(s.color, s.line !== false && s.kind !== "bar")}${s.name}</span>`).join(""); box.appendChild(d);
  }
  function frame(box, h, m) {
    const w = Math.max(box.clientWidth || 600, 260), svg = el("svg", { viewBox: `0 0 ${w} ${h}`, width: "100%", height: h, role: "img" });
    box.appendChild(svg); return { svg, w, h, x0: m.l, x1: w - m.r, y0: m.t, y1: h - m.b };
  }
  function yAxis(f, tk, sy, fmt, label) {
    tk.forEach(t => { el("line", { x1: f.x0, x2: f.x1, y1: sy(t), y2: sy(t), class: "gridl" }, f.svg); el("text", { x: f.x0 - 8, y: sy(t) + 4, "text-anchor": "end", class: "tick" }, f.svg).textContent = fmt(t); });
    if (label) el("text", { x: 10, y: f.y0 - 12, class: "axl" }, f.svg).textContent = label;
  }

  /* Bars. o: {categories, series:[{name,color,values,colors}], yMax, fmt, tickFmt, yLabel, height} */
  function bar(box, o) {
    box.innerHTML = ""; legend(box, o.series.map(s => ({ ...s, kind: "bar" })));
    const fmt = o.fmt || (v => v.toFixed(2)), f = frame(box, o.height || 280, { l: 46, r: 10, t: 26, b: 44 });
    const all = o.series.flatMap(s => s.values), lo = Math.min(0, ...all), hi = o.yMax || Math.max(...all) * 1.14 || 1;
    const sy = v => f.y1 - ((v - lo) / (hi - lo)) * (f.y1 - f.y0);
    yAxis(f, ticks(lo, hi), sy, o.tickFmt || fmt, o.yLabel);
    const n = o.categories.length, band = (f.x1 - f.x0) / n, k = o.series.length, gw = Math.min(band * 0.72, 46 * k + 2 * (k - 1)), bw = (gw - 2 * (k - 1)) / k;
    o.categories.forEach((cat, i) => {
      o.series.forEach((s, j) => {
        const v = s.values[i], x = f.x0 + band * i + (band - gw) / 2 + j * (bw + 2), y = Math.min(sy(v), sy(0)), h = Math.max(Math.abs(sy(v) - sy(0)), 1), r = Math.min(4, bw / 2, h);
        const c = s.colors ? s.colors[i] : s.color;
        const p = el("path", { d: v >= 0 ? `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${y + h}Z` : `M${x},${y}H${x + bw}V${y + h - r}Q${x + bw},${y + h} ${x + bw - r},${y + h}H${x + r}Q${x},${y + h} ${x},${y + h - r}Z`, class: "bar" }, f.svg);
        p.style.fill = c;
        if (o.labels !== false && bw >= 24) el("text", { x: x + bw / 2, y: v >= 0 ? y - 5 : y + h + 13, "text-anchor": "middle", class: "val" }, f.svg).textContent = fmt(v);
        const hit = el("rect", { x: x - 1, y: f.y0, width: bw + 2, height: f.y1 - f.y0, fill: "transparent" }, f.svg);
        hit.addEventListener("mousemove", e => { p.classList.add("hover"); showTip(`<b>${String(cat).replace(/\n/g, " ")}</b><div>${sw(c)}${k > 1 ? s.name + ": " : ""}<b>${fmt(v)}</b></div>`, e); });
        hit.addEventListener("mouseleave", () => { p.classList.remove("hover"); hideTip(); });
      });
      String(cat).split("\n").forEach((t, li) => el("text", { x: f.x0 + band * i + band / 2, y: f.y1 + 16 + li * 13, "text-anchor": "middle", class: "tick" }, f.svg).textContent = t);
    });
    el("line", { x1: f.x0, x2: f.x1, y1: sy(0), y2: sy(0), class: "axis" }, f.svg);
  }

  /* Horizontal bars. o: {items:[[label,value]], color, fmt} */
  function hbar(box, o) {
    box.innerHTML = ""; const fmt = o.fmt || (v => v.toFixed(3)), rh = 26, lw = Math.min(170, Math.max(...o.items.map(d => d[0].length)) * 7 + 14);
    const f = frame(box, o.items.length * rh + 10, { l: lw, r: 54, t: 4, b: 6 }), mx = Math.max(...o.items.map(d => d[1]));
    o.items.forEach(([name, v], i) => {
      const y = f.y0 + i * rh + 5, w = Math.max((v / mx) * (f.x1 - f.x0), 2), h = rh - 10, r = Math.min(4, w);
      el("text", { x: f.x0 - 8, y: y + h / 2 + 4, "text-anchor": "end", class: "tick" }, f.svg).textContent = name;
      el("path", { d: `M${f.x0},${y}H${f.x0 + w - r}Q${f.x0 + w},${y} ${f.x0 + w},${y + r}V${y + h - r}Q${f.x0 + w},${y + h} ${f.x0 + w - r},${y + h}H${f.x0}Z`, class: "bar" }, f.svg).style.fill = o.color;
      el("text", { x: f.x0 + w + 6, y: y + h / 2 + 4, class: "val" }, f.svg).textContent = fmt(v);
    });
  }

  /* Lines. o: {series:[{name,color,points:[[x,y]],dash,markers}], xLabel,yLabel,xFmt,yFmt,xTickFmt,yTickFmt,xDomain,yDomain,
               xTicks, bands:[{y0,y1,color,label}], vline, whiskers:[{x,y,e,color}], ref:[[x,y],[x,y]], height, tipTitle} */
  function line(box, o) {
    box.innerHTML = ""; legend(box, o.area ? o.series.concat([{ name: o.area.name, color: o.area.color, line: false }]) : o.series);
    const f = frame(box, o.height || 290, { l: 48, r: o.bands ? 84 : 14, t: 26, b: 44 });
    const all = o.series.flatMap(s => s.points), xd = o.xDomain || [Math.min(...all.map(p => p[0])), Math.max(...all.map(p => p[0]))];
    const yd = o.yDomain || [Math.min(0, ...all.map(p => p[1])), Math.max(...all.map(p => p[1])) * 1.1];
    const sx = v => f.x0 + ((v - xd[0]) / (xd[1] - xd[0] || 1)) * (f.x1 - f.x0), sy = v => f.y1 - ((v - yd[0]) / (yd[1] - yd[0] || 1)) * (f.y1 - f.y0);
    const yFmt = o.yFmt || (v => v.toFixed(2)), xFmt = o.xFmt || (v => v.toFixed(2));
    (o.bands || []).forEach(b => {
      const top = Math.min(b.y1, yd[1]), bot = Math.max(b.y0, yd[0]); if (top <= bot) return;
      const r = el("rect", { x: f.x0, y: sy(top), width: f.x1 - f.x0, height: sy(bot) - sy(top), opacity: 0.13 }, f.svg); r.style.fill = b.color;
      if (sy(bot) - sy(top) > 13) { const t = el("text", { x: f.x1 + 6, y: (sy(top) + sy(bot)) / 2 + 4, class: "bandlab" }, f.svg); t.textContent = b.label; t.style.fill = b.color; }
    });
    yAxis(f, ticks(yd[0], yd[1]), sy, o.yTickFmt || yFmt, o.yLabel);
    if (o.area && o.area.points.length > 1) {      // shaded range between a low and a high line: [[x, low, high], ...]
      const P = o.area.points, cl = v => sy(Math.max(yd[0], Math.min(v, yd[1])));
      const d = P.map((p, i) => (i ? "L" : "M") + sx(p[0]).toFixed(1) + "," + cl(p[2]).toFixed(1)).join("") + P.slice().reverse().map(p => "L" + sx(p[0]).toFixed(1) + "," + cl(p[1]).toFixed(1)).join("") + "Z";
      el("path", { d, opacity: 0.2 }, f.svg).style.fill = o.area.color;
    }
    (o.xTicks || ticks(xd[0], xd[1], 6)).forEach(t => el("text", { x: sx(t), y: f.y1 + 16, "text-anchor": "middle", class: "tick" }, f.svg).textContent = (o.xTickFmt || xFmt)(t));
    if (o.xLabel) el("text", { x: (f.x0 + f.x1) / 2, y: f.h - 6, "text-anchor": "middle", class: "axl" }, f.svg).textContent = o.xLabel;
    el("line", { x1: f.x0, x2: f.x1, y1: f.y1, y2: f.y1, class: "axis" }, f.svg);
    if (o.vline != null) el("line", { x1: sx(o.vline), x2: sx(o.vline), y1: f.y0, y2: f.y1, class: "axis", "stroke-dasharray": "3 4" }, f.svg);
    if (o.ref) el("line", { x1: sx(o.ref[0][0]), y1: sy(o.ref[0][1]), x2: sx(o.ref[1][0]), y2: sy(o.ref[1][1]), class: "axis", "stroke-dasharray": "3 4" }, f.svg);
    (o.whiskers || []).forEach(w => { const l = el("line", { x1: sx(w.x), x2: sx(w.x), y1: sy(Math.min(w.y + w.e, yd[1])), y2: sy(Math.max(w.y - w.e, yd[0])), "stroke-width": 6, "stroke-linecap": "round", opacity: 0.28 }, f.svg); l.style.stroke = w.color; });
    o.series.forEach(s => {
      if (s.points.length > 1) { const p = el("path", { d: s.points.map((q, i) => (i ? "L" : "M") + sx(q[0]).toFixed(1) + "," + sy(Math.min(q[1], yd[1])).toFixed(1)).join(""), class: "ln" }, f.svg); p.style.stroke = s.color; if (s.dash) p.setAttribute("stroke-dasharray", s.dash); }
      if (s.markers) s.points.forEach(q => { const c = s.markers === "diamond" ? el("rect", { x: sx(q[0]) - 4.5, y: sy(Math.min(q[1], yd[1])) - 4.5, width: 9, height: 9, transform: `rotate(45 ${sx(q[0])} ${sy(Math.min(q[1], yd[1]))})`, class: "pt" }, f.svg) : el("circle", { cx: sx(q[0]), cy: sy(Math.min(q[1], yd[1])), r: 5, class: "pt" }, f.svg); c.style.fill = s.color; });
    });
    const cross = el("line", { y1: f.y0, y2: f.y1, class: "cross", visibility: "hidden" }, f.svg);
    const hit = el("rect", { x: f.x0, y: f.y0, width: f.x1 - f.x0, height: f.y1 - f.y0, fill: "transparent" }, f.svg);
    hit.addEventListener("mousemove", e => {
      const b = f.svg.getBoundingClientRect(), px = (e.clientX - b.left) * (f.w / b.width), xv = xd[0] + ((px - f.x0) / (f.x1 - f.x0)) * (xd[1] - xd[0]);
      const snap = o.snap ? o.snap(xv) : xv, tol = o.tolerance != null ? o.tolerance : Infinity; let rowsHtml = "";
      o.series.forEach(s => { if (!s.points.length) return; const q = s.points.reduce((a, c) => (Math.abs(c[0] - snap) < Math.abs(a[0] - snap) ? c : a)); if (Math.abs(q[0] - snap) <= tol) rowsHtml += `<div>${sw(s.color, true)}${s.name}: <b>${yFmt(q[1])}</b></div>`; });
      cross.setAttribute("x1", sx(snap)); cross.setAttribute("x2", sx(snap)); cross.setAttribute("visibility", "visible");
      showTip(`<b>${o.tipTitle ? o.tipTitle(snap) : (o.xLabel ? o.xLabel + ": " : "") + xFmt(snap)}</b>${rowsHtml}`, e);
    });
    hit.addEventListener("mouseleave", () => { cross.setAttribute("visibility", "hidden"); hideTip(); });
  }

  /* Scatter. o: {points:[[x,y]], color, max, xLabel, yLabel} with the y = x diagonal. */
  function scatter(box, o) {
    box.innerHTML = ""; const f = frame(box, o.height || 300, { l: 48, r: 14, t: 22, b: 44 }), mx = o.max;
    const sx = v => f.x0 + (Math.min(v, mx) / mx) * (f.x1 - f.x0), sy = v => f.y1 - (Math.min(v, mx) / mx) * (f.y1 - f.y0);
    yAxis(f, ticks(0, mx), sy, v => String(v), o.yLabel);
    ticks(0, mx).forEach(t => el("text", { x: sx(t), y: f.y1 + 16, "text-anchor": "middle", class: "tick" }, f.svg).textContent = t);
    el("text", { x: (f.x0 + f.x1) / 2, y: f.h - 6, "text-anchor": "middle", class: "axl" }, f.svg).textContent = o.xLabel;
    el("line", { x1: sx(0), y1: sy(0), x2: sx(mx), y2: sy(mx), class: "axis", "stroke-dasharray": "3 4" }, f.svg);
    o.points.forEach(p => { const c = el("circle", { cx: sx(p[0]), cy: sy(p[1]), r: 2.6, opacity: 0.55 }, f.svg); c.style.fill = o.color;
      c.addEventListener("mousemove", e => showTip(`<div>Actual: <b>${p[0]}</b></div><div>Predicted: <b>${p[1]}</b></div>`, e)); c.addEventListener("mouseleave", hideTip); });
  }

  window.Charts = { bar, hbar, line, scatter, showTip, hideTip };
})();
