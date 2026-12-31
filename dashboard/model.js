/* Runs the trained XGBoost forecasting models directly in the browser.
   model.json holds the trees exported by the notebook; data.json holds the hourly test-year data.
   The feature code below mirrors make_features() in the notebook line by line. */
(function (root) {
  const WIND = ["NE", "NW", "SE", "cv"];
  const f32 = Math.fround;

  function create(model, data) {
    const startMs = Date.parse(data.start.replace(" ", "T") + "Z");
    const timeOf = i => new Date(startMs + i * 3600000);

    // XGBoost compares 32-bit floats, so split thresholds are rounded to 32 bits once, at load time.
    for (const set of ["models", "q10", "q90"]) {
      if (!model[set]) continue;
      for (const h in model[set]) for (const tr of model[set][h].trees) for (let n = 0; n < tr.f.length; n++) if (tr.f[n] >= 0) tr.v[n] = f32(tr.v[n]);
    }
    // Which explanation group each feature belongs to (for the "why this forecast" panel).
    const groupNames = Object.keys(model.groups || {}), groupOf = model.features.map(f => groupNames.findIndex(g => model.groups[g].includes(f)));

    /* Feature vector for hour index i. `o` may override the current conditions (what-if mode):
       {pm, temp, dewp, pres, wind_speed, wind_dir, rain_hours, snow_hours}. Returns null if history is incomplete. */
    function features(i, o = {}) {
      if (i < 24 || i >= data.hours) return null;
      const pm = k => (k === i && o.pm != null ? o.pm : data.pm[k]);
      const last24 = [];
      for (let k = i - 23; k <= i; k++) { const v = pm(k); if (v == null) return null; last24.push(v); }
      if (pm(i - 24) == null) return null;
      const now = pm(i), mean = a => a.reduce((s, v) => s + v, 0) / a.length;
      const m24 = mean(last24), m6 = mean(last24.slice(18));
      const sd24 = Math.sqrt(last24.reduce((s, v) => s + (v - m24) * (v - m24), 0) / 23);      // sample standard deviation
      const cur = name => (o[name] != null ? o[name] : data[name][i]);
      const temp = cur("temp"), dewp = cur("dewp"), pres = cur("pres"), wd = cur("wind_dir");
      const t = timeOf(i), hour = t.getUTCHours(), month = t.getUTCMonth() + 1;
      const x = [now, pm(i - 1), pm(i - 2), pm(i - 3), pm(i - 6), pm(i - 12), pm(i - 24),
        m6, m24, sd24, Math.max(...last24), now - pm(i - 1), now - pm(i - 3),
        dewp, temp, pres, cur("wind_speed"), cur("snow_hours"), cur("rain_hours"), temp - dewp, pres - data.pres[i - 3],
        wd === 0 ? 1 : 0, wd === 1 ? 1 : 0, wd === 2 ? 1 : 0, wd === 3 ? 1 : 0,
        Math.sin(2 * Math.PI * hour / 24), Math.cos(2 * Math.PI * hour / 24), Math.sin(2 * Math.PI * month / 12), Math.cos(2 * Math.PI * month / 12)];
      return x.map(f32);                         // XGBoost works in 32-bit floats
    }

    /* Sum the leaf values of every tree: go to the "yes" child when feature < threshold. */
    function predictOne(m, x) {
      let sum = m.base;
      for (const tr of m.trees) {
        let n = 0;
        while (tr.f[n] >= 0) n = x[tr.f[n]] < tr.v[n] ? tr.y[n] : tr.n[n];
        sum += tr.v[n];
      }
      return Math.max(sum, 0);                   // a concentration cannot be negative
    }

    /* Forecast for every horizon from hour index i: [{h, value, lo, hi}] or null.
       lo and hi are the 10th and 90th percentile models (an 80% interval). */
    function forecast(i, overrides) {
      const x = features(i, overrides);
      if (!x) return null;
      return model.horizons.map(h => {
        const value = predictOne(model.models[h], x);
        if (!model.q10) return { h, value };
        const a = predictOne(model.q10[h], x), b = predictOne(model.q90[h], x);
        return { h, value, lo: Math.min(a, b, value), hi: Math.max(a, b, value) };
      });
    }

    /* Why is the forecast what it is? Every time a tree splits on a feature, the expected prediction changes;
       that change is credited to the feature's group. average + sum of the parts = the forecast. */
    function explain(i, h, overrides) {
      const x = features(i, overrides), m = model.models[h];
      if (!x || !m.trees[0].e) return null;
      const parts = groupNames.map(() => 0); let average = m.base;
      for (const tr of m.trees) {
        let n = 0; average += tr.e[0];
        while (tr.f[n] >= 0) { const next = x[tr.f[n]] < tr.v[n] ? tr.y[n] : tr.n[n]; parts[groupOf[tr.f[n]]] += tr.e[next] - tr.e[n]; n = next; }
      }
      return { average, parts: groupNames.map((g, k) => ({ group: g, value: parts[k] })), total: average + parts.reduce((s, v) => s + v, 0) };
    }

    const indexOf = date => Math.round((date.getTime() - startMs) / 3600000);
    return { features, forecast, explain, timeOf, indexOf, horizons: model.horizons, wind: WIND, data };
  }

  root.SmogModel = { create };
  if (typeof module !== "undefined") module.exports = { create };
})(typeof window !== "undefined" ? window : globalThis);
