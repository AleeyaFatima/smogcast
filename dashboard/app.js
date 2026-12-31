/* SmogCast dashboard logic. Loads the exported model, the test-year data and the notebook results,
   then runs every forecast in the browser. */
(async function () {
  const $ = id => document.getElementById(id);
  const root = document.documentElement;

  // ---------- Load the three JSON files (or the inlined copy used by the single-file preview) ----------
  let R, MODEL, DATA;
  try {
    if (window.INLINE) ({ results: R, model: MODEL, data: DATA } = window.INLINE);
    else [R, MODEL, DATA] = await Promise.all(["results.json", "model.json", "data.json"].map(f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); })));
  } catch (e) {
    $("view-studio").innerHTML = `<div class="card"><h3>The model files could not be loaded</h3><p>Open this page through a web server (for example <code>python -m http.server</code> in this folder) or deploy it. Browsers block file loading when a page is opened directly from disk.</p></div>`;
    return;
  }
  const M = SmogModel.create(MODEL, DATA), H = R.horizons;
  const treeCount = H.reduce((s, h) => s + MODEL.models[h].trees.length, 0);
  $("modelPill").innerHTML = `<span class="dot"></span>Model ready · ${treeCount} trees`;

  // ---------- Helpers ----------
  const AQI = { edges: R.aqi.edges, names: R.aqi.names, colors: ["#2e9d57", "#c79a00", "#e07a1f", "#d93f3f", "#9b59d0", "#b0305c"],
    advice: ["Air quality is satisfactory. Enjoy outdoor activities.", "Acceptable air. Unusually sensitive people should consider shorter outdoor exertion.",
      "People with heart or lung disease, older adults and children should reduce long or heavy outdoor exertion.", "Everyone should reduce long or heavy outdoor exertion; sensitive groups should avoid it.",
      "Everyone should avoid long or heavy outdoor exertion; sensitive groups should stay indoors.", "Everyone should avoid all outdoor physical activity."] };
  const cat = pm => { let c = 0; for (let k = 1; k < AQI.edges.length; k++) if (pm >= AQI.edges[k]) c = k; return c; };
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = n => String(n).padStart(2, "0");
  const fmtTime = d => `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:00`;
  const fmtShort = d => `${DAYS[d.getUTCDay()]} ${pad(d.getUTCHours())}:00`;
  const f0 = v => Math.round(v).toString(), f1 = v => v.toFixed(1), f3 = v => v.toFixed(3), pct = (v, d = 0) => (100 * v).toFixed(d) + "%";
  const WIND_LABEL = ["North-east", "North-west", "South-east", "Calm"];
  const mae = h => R.metrics["XGBoost"][h].mae;

  // ---------- Theme and navigation ----------
  $("themeBtn").addEventListener("click", () => { const t = root.dataset.theme === "dark" ? "light" : "dark"; root.dataset.theme = t; $("themeBtn").textContent = t === "dark" ? "Light theme" : "Dark theme"; });
  let view = "studio";
  document.querySelectorAll(".nav-btn").forEach(b => b.addEventListener("click", () => {
    view = b.dataset.view;
    document.querySelectorAll(".nav-btn").forEach(x => x.classList.toggle("on", x === b));
    document.querySelectorAll(".view").forEach(v => v.classList.toggle("on", v.id === "view-" + view));
    draw(); window.scrollTo({ top: 0 });
  }));

  // =====================================================================================
  // Forecast studio
  // =====================================================================================
  const iMin = M.indexOf(new Date(Date.UTC(2014, 0, 1, 0))), iMax = DATA.hours - 25;
  const S = { i: M.indexOf(new Date(Date.UTC(2014, 3, 14, 9))), reveal: false, o: {}, timer: null, why: 24 };
  const SLIDERS = [["pm", "Current PM2.5", "µg/m³", 0, 600, 1], ["wind_speed", "Wind speed (cumulated)", "m/s", 0, 200, 1], ["temp", "Temperature", "°C", -20, 42, 1],
                   ["dewp", "Dew point", "°C", -40, 28, 1], ["pres", "Air pressure", "hPa", 990, 1046, 1], ["rain_hours", "Hours of rain so far", "h", 0, 36, 1]];

  $("ctl").innerHTML = SLIDERS.map(([k, name, unit, lo, hi, st]) => `<label id="lab-${k}"><span>${name}<b id="val-${k}"></b></span><input type="range" id="sl-${k}" min="${lo}" max="${hi}" step="${st}"></label>`).join("");
  SLIDERS.forEach(([k]) => $("sl-" + k).addEventListener("input", e => { S.o[k] = +e.target.value; drawStudio(); }));
  $("windSeg").innerHTML = WIND_LABEL.map((w, k) => `<button class="seg" data-w="${k}" type="button">${w}</button>`).join("");
  $("windSeg").addEventListener("click", e => { if (e.target.dataset.w != null) { S.o.wind_dir = +e.target.dataset.w; drawStudio(); } });
  $("reset").addEventListener("click", () => { S.o = {}; drawStudio(); });
  $("reveal").addEventListener("change", e => { S.reveal = e.target.checked; drawStudio(); });

  $("whyCtl").innerHTML = H.map(h => `<button class="seg" data-h="${h}" type="button">${h} h ahead</button>`).join("");
  $("whyCtl").addEventListener("click", e => { if (e.target.dataset.h) { S.why = +e.target.dataset.h; drawStudio(); } });

  function drawWhy(changed) {
    document.querySelectorAll("#whyCtl .seg").forEach(b => b.classList.toggle("on", +b.dataset.h === S.why));
    const e = M.explain(S.i, S.why, changed ? S.o : undefined);
    if (!e) { $("why").innerHTML = ""; $("whySum").textContent = ""; return; }
    const parts = e.parts.slice().sort((a, b) => Math.abs(b.value) - Math.abs(a.value)), mx = Math.max(1, ...parts.map(p => Math.abs(p.value)));
    $("why").innerHTML = parts.map(p => { const w = 50 * Math.abs(p.value) / mx, up = p.value >= 0;
      return `<div class="why-row"><span>${p.group}</span><div class="why-track"><div class="why-bar" style="width:${w.toFixed(1)}%;${up ? "left:50%" : `right:50%`};background:var(${up ? "--up" : "--down"})"></div></div><span class="why-val">${up ? "+" : "−"}${f0(Math.abs(p.value))}</span></div>`; }).join("");
    $("whySum").innerHTML = `Average forecast <b>${f0(e.average)}</b> µg/m³, plus and minus the effects above, gives <b>${f0(Math.max(e.total, 0))}</b> µg/m³ for ${S.why} hour${S.why > 1 ? "s" : ""} ahead${changed ? " (what-if values)" : ""}.`;
  }

  function goTo(i) { S.i = Math.max(iMin, Math.min(iMax, i)); S.o = {}; drawStudio(); }
  $("date").addEventListener("change", e => { if (!e.target.value) return; const [y, m, d] = e.target.value.split("-").map(Number); goTo(M.indexOf(new Date(Date.UTC(y, m - 1, d, M.timeOf(S.i).getUTCHours())))); });
  $("hour").addEventListener("input", e => { const t = M.timeOf(S.i); goTo(M.indexOf(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), +e.target.value)))); });
  $("back").addEventListener("click", () => goTo(S.i - 1)); $("fwd").addEventListener("click", () => goTo(S.i + 1));
  $("play").addEventListener("click", () => {
    if (S.timer) { clearInterval(S.timer); S.timer = null; $("play").textContent = "▶ Play"; return; }
    $("play").textContent = "❚❚ Pause";
    S.timer = setInterval(() => { if (S.i >= iMax) { $("play").click(); return; } goTo(S.i + 1); }, 650);
  });
  // Moments worth jumping to: heavy smog and very clean air (only where a forecast can be made).
  const smogIdx = [], cleanIdx = [];
  for (let i = iMin; i <= iMax; i += 3) { const p = DATA.pm[i]; if (p == null || !M.features(i)) continue; if (p >= 250) smogIdx.push(i); else if (p <= 12) cleanIdx.push(i); }
  const pick = a => a[Math.floor(Math.random() * a.length)];
  $("smogJump").addEventListener("click", () => goTo(pick(smogIdx))); $("cleanJump").addEventListener("click", () => goTo(pick(cleanIdx)));

  function drawStudio() {
    const i = S.i, t = M.timeOf(i), now = DATA.pm[i], changed = Object.keys(S.o).length > 0;
    $("date").value = `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; $("hour").value = t.getUTCHours(); $("hourOut").textContent = pad(t.getUTCHours()) + ":00";
    $("nowTime").textContent = fmtTime(t);
    $("nowPm").textContent = now == null ? "–" : f0(now);
    const c0 = now == null ? null : cat(now);
    $("nowBadge").textContent = c0 == null ? "No reading" : AQI.names[c0]; $("nowBadge").style.setProperty("--b", c0 == null ? "#666" : AQI.colors[c0]);
    $("nowChips").innerHTML = [["Wind", `${WIND_LABEL[DATA.wind_dir[i]]} · ${f1(DATA.wind_speed[i])} m/s`], ["Temperature", `${DATA.temp[i]} °C`], ["Dew point", `${DATA.dewp[i]} °C`], ["Pressure", `${DATA.pres[i]} hPa`],
      ["Rain", DATA.rain_hours[i] ? `${DATA.rain_hours[i]} h` : "none"]].map(([a, b]) => `<span class="chip">${a} <b>${b}</b></span>`).join("");

    // Sliders show the real values unless the user has changed them.
    SLIDERS.forEach(([k, , unit]) => { const real = k === "pm" ? (now == null ? 0 : now) : DATA[k][i], v = S.o[k] != null ? S.o[k] : real; $("sl-" + k).value = v; $("val-" + k).textContent = `${Math.round(v)} ${unit}`; $("lab-" + k).classList.toggle("changed", S.o[k] != null && S.o[k] !== Math.round(real)); });
    const wd = S.o.wind_dir != null ? S.o.wind_dir : DATA.wind_dir[i];
    document.querySelectorAll("#windSeg .seg").forEach(b => b.classList.toggle("on", +b.dataset.w === wd));

    const fc = M.forecast(i), wf = changed ? M.forecast(i, S.o) : null;
    if (!fc) {
      $("chForecast").innerHTML = `<p class="note">The monitor has a gap of more than 6 hours in the last 24 hours, so no forecast can be made for this moment. Move to another hour.</p>`;
      $("tiles").innerHTML = ""; $("advice").textContent = ""; $("delta").textContent = "No forecast available here."; $("why").innerHTML = ""; $("whySum").textContent = ""; return;
    }

    // ----- Chart: 48 hours of history, forecast points, optional actual future and what-if line -----
    const hist = [], future = [];
    for (let k = i - 48; k <= i; k++) if (k >= 0 && DATA.pm[k] != null) hist.push([k - i, DATA.pm[k]]);
    for (let k = i; k <= i + 24; k++) if (DATA.pm[k] != null && DATA.observed[k]) future.push([k - i, DATA.pm[k]]);
    const series = [{ name: "Measured (past 48 h)", color: "var(--c-history)", points: hist },
                    { name: "Forecast", color: "var(--c-forecast)", markers: true, points: [[0, now]].concat(fc.map(p => [p.h, p.value])) }];
    if (wf) series.push({ name: "What-if forecast", color: "var(--c-whatif)", markers: "diamond", dash: "2 5", points: [[0, S.o.pm != null ? S.o.pm : now]].concat(wf.map(p => [p.h, p.value])) });
    if (S.reveal) series.push({ name: "What actually happened", color: "var(--c-actual)", dash: "7 5", points: future });
    const top = Math.max(120, ...series.flatMap(s => s.points.map(p => p[1])), ...fc.map(p => p.hi)) * 1.1;
    Charts.line($("chForecast"), { series, height: 360, xDomain: [-48, 24], yDomain: [0, top], vline: 0, yLabel: "PM2.5 (µg/m³)", yFmt: f0, yTickFmt: f0,
      xTicks: [-48, -36, -24, -12, 0, 6, 12, 24], xTickFmt: v => (v === 0 ? "now" : (v > 0 ? "+" : "−") + Math.abs(v) + " h"), snap: Math.round, tolerance: 0.4,
      tipTitle: v => fmtTime(M.timeOf(i + v)), area: { name: "80% range", color: "var(--c-forecast)", points: [[0, now, now]].concat(fc.map(p => [p.h, p.lo, p.hi])) },
      bands: AQI.names.map((n, k) => ({ y0: AQI.edges[k], y1: k < 5 ? AQI.edges[k + 1] : 1e9, color: AQI.colors[k], label: ["Good", "Moderate", "Sensitive", "Unhealthy", "Very unhealthy", "Hazardous"][k] })) });

    // ----- Forecast tiles -----
    $("tiles").innerHTML = fc.map(p => {
      const c = cat(p.value), when = M.timeOf(i + p.h), act = DATA.observed[i + p.h] ? DATA.pm[i + p.h] : null;
      let reveal = `<span>Likely ${f0(p.lo)}–${f0(p.hi)}</span>`;
      if (S.reveal) reveal = act == null ? "Actual: no reading" : `Actual <b>${f0(act)}</b> · ${act >= p.lo && act <= p.hi ? "inside" : "outside"} the range ${f0(p.lo)}–${f0(p.hi)}`;
      return `<div class="tile" style="--b:${AQI.colors[c]}"><div class="h">+${p.h} h · ${fmtShort(when)}</div><div class="v">${f0(p.value)}</div><div class="c" style="color:${AQI.colors[c]}">${AQI.names[c]}</div><div class="a">${reveal}</div></div>`;
    }).join("");

    const last = fc[fc.length - 1], cl = cat(last.value);
    $("advice").style.setProperty("--b", AQI.colors[cl]);
    $("advice").innerHTML = `<b>In 24 hours (${fmtTime(M.timeOf(i + 24))}): ${AQI.names[cl]}, about ${f0(last.value)} µg/m³.</b> ${AQI.advice[cl]}`;

    drawWhy(changed);

    // ----- What-if summary -----
    if (!wf) $("delta").innerHTML = "Move a slider or change the wind direction to ask the model a what-if question.";
    else $("delta").innerHTML = [6, 24].map(h => { const a = fc.find(p => p.h === h).value, b = wf.find(p => p.h === h).value, d = b - a; return `<div>+${h} h: ${f0(a)} → <b>${f0(b)}</b> µg/m³ (${d >= 0 ? "+" : "−"}${f0(Math.abs(d))})</div>`; }).join("") +
      `<div class="note" style="margin-top:4px">${cat(wf[4].value) === cl ? "Same air-quality category in 24 hours." : `Category in 24 hours changes to <b>${AQI.names[cat(wf[4].value)]}</b>.`}</div>`;
  }

  // =====================================================================================
  // Model arena
  // =====================================================================================
  const MODELS = R.models, MC = { "Persistence": "var(--m-persistence)", "Ridge": "var(--m-ridge)", "Random Forest": "var(--m-rf)", "XGBoost": "var(--m-xgb)", "LSTM": "var(--m-lstm)", "Ensemble": "var(--m-ens)" };
  const METRICS = { rmse: ["RMSE", "Root mean squared error in µg/m³. Lower is better.", f1, false], mae: ["MAE", "Mean absolute error in µg/m³. Lower is better.", f1, false],
    r2: ["R²", "Share of the variance explained. Higher is better; below zero is worse than predicting the average.", f3, true],
    skill: ["Skill vs persistence", "Improvement in RMSE over the naive “future = now” baseline. Higher is better.", v => pct(v, 1), true],
    category_accuracy: ["Category accuracy", "Share of hours whose air-quality category was predicted correctly.", v => pct(v, 1), true],
    alert_f1: ["Alert F1", "Quality of “Unhealthy or worse” warnings (balance of precision and recall).", f3, true] };
  const A = { metric: "rmse", h: 24, sc: 24, cm: 24, imp: 24 };
  const val = (n, h, m) => R.metrics[n][h][m];
  const bestAt = (h, m) => MODELS.reduce((a, b) => ((METRICS[m][3] ? val(b, h, m) > val(a, h, m) : val(b, h, m) < val(a, h, m)) ? b : a));
  const FEAT = { pm: "PM2.5 now", pm_lag1: "PM2.5 1 h ago", pm_lag2: "PM2.5 2 h ago", pm_lag3: "PM2.5 3 h ago", pm_lag6: "PM2.5 6 h ago", pm_lag12: "PM2.5 12 h ago", pm_lag24: "PM2.5 24 h ago",
    pm_mean6: "6 h average", pm_mean24: "24 h average", pm_std24: "24 h variability", pm_max24: "24 h maximum", pm_diff1: "Change in last hour", pm_diff3: "Change in last 3 h",
    dewp: "Dew point", temp: "Temperature", pres: "Pressure", wind_speed: "Wind speed", snow_hours: "Snow hours", rain_hours: "Rain hours", dryness: "Dryness (temp − dew)", pres_diff3: "Pressure trend",
    wind_NE: "Wind: north-east", wind_NW: "Wind: north-west", wind_SE: "Wind: south-east", wind_cv: "Wind: calm", hour_sin: "Hour of day (sin)", hour_cos: "Hour of day (cos)", month_sin: "Month (sin)", month_cos: "Month (cos)" };

  const segs = (id, items, get, set) => { $(id).innerHTML = items.map(([k, lab]) => `<button class="seg" data-k="${k}" type="button">${lab}</button>`).join(""); $(id).style.display = "flex";
    $(id).addEventListener("click", e => { if (e.target.dataset.k != null) { set(e.target.dataset.k); drawArena(); } });
    return () => document.querySelectorAll(`#${id} .seg`).forEach(b => b.classList.toggle("on", String(get()) === b.dataset.k)); };
  const syncMetric = segs("metricCtl", Object.keys(METRICS).map(k => [k, METRICS[k][0]]), () => A.metric, k => (A.metric = k));
  const syncH = segs("hCtl", H.map(h => [h, h + " h ahead"]), () => A.h, k => (A.h = +k));
  const syncSc = segs("scCtl", Object.keys(R.scatter).map(h => [h, h + " h ahead"]), () => A.sc, k => (A.sc = +k));
  const syncCm = segs("cmCtl", Object.keys(R.confusion).map(h => [h, h + " h ahead"]), () => A.cm, k => (A.cm = +k));
  const syncImp = segs("impCtl", Object.keys(R.importance).map(h => [h, h + " h ahead"]), () => A.imp, k => (A.imp = +k));

  const b1 = bestAt(1, "rmse"), b24 = bestAt(24, "rmse");
  $("arenaLead").textContent = `All models were scored on about ${R.dataset.rows.test["1"].toLocaleString("en-US")} hours of 2014. One hour ahead, ${b1} is best but only ${pct(val(b1, 1, "skill"), 1)} better than the naive baseline. ` +
    `Twenty-four hours ahead, ${b24} is best and ${pct(val(b24, 24, "skill"), 1)} better than the baseline, yet it explains only ${pct(val(b24, 24, "r2"))} of the variance: day-ahead smog is hard to predict without a weather forecast.`;
  $("arenaKpis").innerHTML = [[f1(val(b1, 1, "rmse")), `best RMSE 1 h ahead · ${b1}`], [f1(val(b24, 24, "rmse")), `best RMSE 24 h ahead · ${b24}`], [f1(val("Persistence", 24, "rmse")), "naive baseline RMSE 24 h ahead"],
    [f3(val(bestAt(24, "alert_f1"), 24, "alert_f1")), `best alert F1 24 h ahead · ${bestAt(24, "alert_f1")}`]].map(([n, l]) => `<div class="kpi"><div class="n">${n}</div><div class="l">${l}</div></div>`).join("");

  function drawArena() {
    syncMetric(); syncH(); syncSc(); syncCm(); syncImp();
    const [name, sub, fmt, hib] = METRICS[A.metric];
    $("metricSub").textContent = sub;
    Charts.line($("chHorizon"), { series: MODELS.map(n => ({ name: n, color: MC[n], markers: true, dash: n === "Persistence" ? "6 4" : null, points: H.map((h, k) => [k, val(n, h, A.metric)]) })),
      height: 320, xDomain: [-0.15, H.length - 0.85], xTicks: H.map((h, k) => k), xTickFmt: k => H[k] + " h", xLabel: "Hours ahead", yLabel: name, yFmt: fmt, yTickFmt: fmt, snap: Math.round, tipTitle: k => H[k] + " hours ahead",
      yDomain: (() => { const v = MODELS.flatMap(n => H.map(h => val(n, h, A.metric))), lo = Math.min(...v), hi = Math.max(...v), p = (hi - lo) * 0.12; return [lo < 0 ? lo - p : Math.max(0, lo - p), hi + p]; })() });
    Charts.bar($("chModels"), { categories: MODELS.map(n => n.replace(" ", "\n")), series: [{ name, values: MODELS.map(n => val(n, A.h, A.metric)), colors: MODELS.map(n => MC[n]) }], fmt, tickFmt: fmt, height: 300 });
    Charts.scatter($("chScatter"), { points: R.scatter[A.sc], color: "var(--m-xgb)", max: 500, xLabel: "Actual PM2.5 (µg/m³)", yLabel: "Predicted" });
    $("tableSub").textContent = `${name} for every model and horizon. The best value in each column is highlighted.`;
    $("table").innerHTML = `<table><thead><tr><th>Model</th>${H.map(h => `<th>${h} h</th>`).join("")}<th>Train time</th></tr></thead><tbody>` + MODELS.map(n =>
      `<tr><td><span class="sw" style="--c:${MC[n]}"></span>${n}</td>${H.map(h => `<td class="${bestAt(h, A.metric) === n ? "best" : ""}">${fmt(val(n, h, A.metric))}</td>`).join("")}<td>${R.train_seconds[n] != null ? R.train_seconds[n] + " s" : "–"}</td></tr>`).join("") + `</tbody></table>`;
    const cm = R.confusion[A.cm], short = ["Good", "Moderate", "Sensitive", "Unhealthy", "Very unh.", "Hazardous"];
    $("cm").innerHTML = `<div class="cmx"><div class="lab">actual ↓ · predicted →</div>${short.map(s => `<div class="lab">${s}</div>`).join("")}` + cm.map((row, a) => { const tot = row.reduce((s, v) => s + v, 0) || 1;
      return `<div class="lab">${short[a]}</div>` + row.map((v, p) => { const q = v / tot; return `<div class="cell" style="background:color-mix(in srgb, var(--accent-strong) ${Math.round(q * 100)}%, var(--surface-2));color:${q > 0.5 ? "#fff" : "var(--ink)"};${a === p ? "outline:1px solid var(--accent)" : ""}" title="${v} hours">${Math.round(q * 100)}</div>`; }).join(""); }).join("") + `</div>`;
    Charts.hbar($("chImp"), { items: R.importance[A.imp].map(([k, v]) => [FEAT[k] || k, v]), color: "var(--m-xgb)" });

    // ----- Extra experiments -----
    const O = R.oracle, I = R.intervals, AL = R.alert;
    $("oracleSub").textContent = `XGBoost retrained with the real weather of the target hour as extra input. At 24 hours the error falls from ${f1(val("XGBoost", 24, "rmse"))} to ${f1(O[24].rmse)} µg/m³ (${pct(O[24].gain_vs_xgboost)} lower) and R² rises from ${val("XGBoost", 24, "r2").toFixed(2)} to ${O[24].r2.toFixed(2)}.`;
    Charts.bar($("chOracle"), { categories: H.map(h => h + " h"), height: 300, fmt: f1, tickFmt: f0, yLabel: "RMSE (µg/m³)", series: [
      { name: "Persistence", color: "var(--m-persistence)", values: H.map(h => val("Persistence", h, "rmse")) },
      { name: "XGBoost (current weather only)", color: "var(--m-xgb)", values: H.map(h => val("XGBoost", h, "rmse")) },
      { name: "XGBoost (perfect weather forecast)", color: "var(--m-rf)", values: H.map(h => O[h].rmse) }] });
    Charts.bar($("chCover"), { categories: H.map(h => h + " h"), height: 260, yMax: 1, fmt: v => pct(v), tickFmt: v => pct(v), series: [{ name: "Coverage", color: "var(--accent-strong)", values: H.map(h => I[h].coverage) }] });
    $("coverNote").innerHTML = `Target: <b>80%</b>. One hour ahead the ranges cover ${pct(I[1].coverage)}; a day ahead only ${pct(I[24].coverage)}, even though the average range is ${f0(I[24].mean_width)} µg/m³ wide. The model is overconfident at long horizons.`;
    $("alertTable").innerHTML = `<table class="mini"><thead><tr><th>Ahead</th><th>Classifier</th><th>Threshold</th><th>Persistence</th></tr></thead><tbody>` +
      H.map(h => `<tr><td>${h} h</td><td>${f3(AL[h].classifier.f1)}</td><td>${f3(AL[h].regression.f1)}</td><td>${f3(val("Persistence", h, "alert_f1"))}</td></tr>`).join("") + `</tbody></table>`;
    const dA = AL[24].classifier.f1 - AL[24].regression.f1;
    $("alertNote").innerHTML = `No real gain: at 24 hours the classifier scores ${f3(AL[24].classifier.f1)} and the thresholded forecast ${f3(AL[24].regression.f1)} (difference ${dA >= 0 ? "+" : "−"}${Math.abs(dA).toFixed(3)}). Both beat persistence.`;
  }

  // =====================================================================================
  // Data explorer
  // =====================================================================================
  const E = R.explore;
  $("exploreLead").textContent = `${R.dataset.records.toLocaleString("en-US")} hourly readings from ${R.dataset.start} to ${R.dataset.end}, measured at the US Embassy in Beijing. The air was “Unhealthy” or worse in ${pct(R.dataset.unhealthy_share)} of all measured hours.`;
  $("exploreKpis").innerHTML = [[R.dataset.records.toLocaleString("en-US"), "hourly records"], [f1(R.dataset.mean_pm), "mean PM2.5 (µg/m³)"], [pct(R.dataset.unhealthy_share), "of hours Unhealthy or worse"], [f0(R.dataset.max_pm), "highest reading (µg/m³)"]]
    .map(([n, l]) => `<div class="kpi"><div class="n">${n}</div><div class="l">${l}</div></div>`).join("");
  function drawExplore() {
    const flat = E.heatmap.flat(), lo = Math.min(...flat), hi = Math.max(...flat);
    $("heat").innerHTML = `<div class="heat" style="grid-template-columns:34px repeat(24, minmax(0,1fr))"><div></div>${Array.from({ length: 24 }, (_, h) => `<div class="lab">${h % 3 === 0 ? h : ""}</div>`).join("")}` +
      E.heatmap.map((row, m) => `<div class="lab">${MONTHS[m]}</div>` + row.map((v, h) => `<div class="cell" data-t="${MONTHS[m]}, ${pad(h)}:00" data-v="${v}" style="background:color-mix(in srgb, var(--seq-1) ${Math.round(8 + 92 * (v - lo) / (hi - lo))}%, var(--seq-0))"></div>`).join("")).join("") + `</div><div class="note" style="margin-top:8px">Columns are hours of the day (0 to 23). Range: ${f0(lo)} to ${f0(hi)} µg/m³.</div>`;
    Charts.bar($("chCat"), { categories: ["Good", "Moderate", "Sensitive\ngroups", "Unhealthy", "Very\nunhealthy", "Hazardous"], series: [{ name: "Share", values: E.category_share, colors: AQI.colors }], fmt: v => pct(v, 1), tickFmt: v => pct(v), height: 280 });
    Charts.bar($("chMonth"), { categories: MONTHS, series: [{ name: "Mean PM2.5", values: E.monthly, color: "var(--accent-strong)" }], fmt: f0, tickFmt: f0, labels: false, height: 280, yLabel: "µg/m³" });
    Charts.bar($("chDir"), { categories: ["North-east", "North-west", "South-east", "Calm /\nvariable"], series: [{ name: "Mean PM2.5", values: E.by_wind_dir, color: "var(--accent-strong)" }], fmt: f0, tickFmt: f0, height: 260, yLabel: "µg/m³" });
    Charts.bar($("chSpeed"), { categories: E.by_wind_speed.labels, series: [{ name: "Mean PM2.5", values: E.by_wind_speed.values, color: "var(--accent-strong)" }], fmt: f0, tickFmt: f0, height: 260, yLabel: "µg/m³" });
    Charts.line($("chAc"), { series: [{ name: "Autocorrelation", color: "var(--c-forecast)", points: E.autocorr.map((v, k) => [k + 1, v]) }], height: 260, xDomain: [1, 72], yDomain: [0, 1], xTicks: [1, 3, 6, 12, 24, 36, 48, 72], xTickFmt: v => v + " h",
      xLabel: "Hours earlier", yLabel: "Correlation", yFmt: f3, yTickFmt: v => v.toFixed(1), snap: Math.round, tipTitle: v => v + " hours earlier" });

    // ----- Lahore case study -----
    const LA = R.lahore, t0 = Date.parse(LA.test_series.start + "T00:00Z"), dayLabel = k => { const d = new Date(t0 + k * 86400000); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
    Charts.bar($("chLahoreMonth"), { categories: MONTHS, height: 280, fmt: f0, tickFmt: f0, labels: false, yLabel: "µg/m³", series: [
      { name: "Beijing 2010–2014", color: "var(--accent-strong)", values: LA.beijing_monthly }, { name: "Lahore 2022–2026", color: "var(--m-lstm)", values: LA.monthly }] });
    const n = LA.test_series.actual.length;
    Charts.line($("chLahoreSeries"), { height: 280, yLabel: "PM2.5 (µg/m³)", yFmt: f0, yTickFmt: f0, snap: Math.round, tipTitle: dayLabel,
      xTicks: [0, Math.round(n / 4), Math.round(n / 2), Math.round(3 * n / 4), n - 1], xTickFmt: k => { const d = new Date(t0 + k * 86400000); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; },
      series: [{ name: "Actual", color: "var(--c-history)", points: LA.test_series.actual.map((v, k) => [k, v]) }, { name: "XGBoost, one day earlier", color: "var(--m-lstm)", points: LA.test_series.predicted.map((v, k) => [k, v]) }] });
    const lr = LA.results, lbest = Object.keys(lr).reduce((a, b) => (lr[b].rmse < lr[a].rmse ? b : a));
    $("lahoreSub").textContent = `Trained on ${LA.train_days} days (2022–2024), tested on ${LA.test_days} days. ${lbest} is best and beats “tomorrow = today” by ${pct(lr[lbest].skill, 1)}.`;
    $("lahoreTable").innerHTML = `<table><thead><tr><th>Model</th><th>RMSE</th><th>MAE</th><th>R²</th><th>Skill</th></tr></thead><tbody>` + Object.keys(lr).map(k =>
      `<tr><td>${k}</td><td class="${k === lbest ? "best" : ""}">${f1(lr[k].rmse)}</td><td>${f1(lr[k].mae)}</td><td>${f3(lr[k].r2)}</td><td>${pct(lr[k].skill, 1)}</td></tr>`).join("") + `</tbody></table>`;
  }
  $("lahoreLead").textContent = `${R.lahore.days.toLocaleString("en-US")} days of daily mean PM2.5 from ${R.lahore.start} to ${R.lahore.end}, average ${f1(R.lahore.mean_pm)} µg/m³.`;
  $("heat").addEventListener("mousemove", e => { const c = e.target.closest(".cell"); if (c) Charts.showTip(`<b>${c.dataset.t}</b><div>Mean PM2.5: <b>${c.dataset.v}</b> µg/m³</div>`, e); else Charts.hideTip(); });
  $("heat").addEventListener("mouseleave", Charts.hideTip);

  // ---------- About ----------
  const kb = Math.round(JSON.stringify(MODEL).length / 1024);
  $("sizeLine").textContent = `The exported models (${treeCount} forecast trees plus the range models) take ${(kb / 1024).toFixed(1)} MB, downloaded once.`;
  $("deployStep").textContent = `${treeCount} XGBoost trees are exported to JSON and evaluated in JavaScript`;

  function draw() { if (view === "studio") drawStudio(); else if (view === "arena") drawArena(); else if (view === "explore") drawExplore(); }
  draw();
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(draw, 150); });
})();
