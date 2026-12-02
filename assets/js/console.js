/* Live Test Console: two simulated runs (load test, AI regression pipeline). Sample numbers only. */
(() => {
  const $ = (id) => document.getElementById(id);
  const C = {};
  const readColors = () => {
    const css = getComputedStyle(document.documentElement);
    for (const k of ["pass", "warn", "fail", "trace", "line", "muted"]) C[k] = css.getPropertyValue(`--${k}`).trim();
    C.traceRgb = css.getPropertyValue("--trace-rgb").trim().split(/\s+/).join(",");
  };
  readColors();
  const fmt = (n) => Math.round(n).toLocaleString("en-US");
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------- Tabs ---------- */
  const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
  function select(tab) {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
      $(t.getAttribute("aria-controls")).hidden = !on;
    });
    if (tab.id === "tab-load") chart.resize();
  }
  document.querySelectorAll("[data-open-tab]").forEach((a) => a.addEventListener("click", () => select($(a.dataset.openTab))));
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
      select(n); n.focus();
    });
  });

  /* ---------- Log helper ---------- */
  function logger(listEl) {
    const box = listEl.parentElement;
    const t0 = { v: 0 };
    return {
      reset() { listEl.innerHTML = ""; t0.v = performance.now(); },
      add(msg, cls = "") {
        const s = Math.floor((performance.now() - t0.v) / 1000);
        const li = document.createElement("li");
        if (cls) li.className = cls;
        li.innerHTML = `<time>${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}</time>`;
        li.append(msg);
        listEl.append(li);
        box.scrollTop = box.scrollHeight;
      },
    };
  }

  /* ---------- Load test chart ---------- */
  const chart = (() => {
    const cv = $("load-chart"), ctx = cv.getContext("2d");
    const MAX_MS = 2000, MAX_VU = 500, SLA = 800;
    let runs = []; // [{points:[{x,vu,p95}], faded}]
    function resize() {
      const r = cv.getBoundingClientRect();
      if (!r.width) return;
      const d = Math.min(devicePixelRatio, 2);
      cv.width = r.width * d; cv.height = r.height * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      draw();
    }
    function draw() {
      const w = cv.clientWidth, h = cv.clientHeight;
      const pad = { l: 52, r: 44, t: 48, b: 28 };
      const X = (x) => pad.l + x * (w - pad.l - pad.r);
      const Yms = (ms) => h - pad.b - (Math.min(ms, MAX_MS) / MAX_MS) * (h - pad.t - pad.b);
      const Yvu = (vu) => h - pad.b - (vu / MAX_VU) * (h - pad.t - pad.b);
      ctx.clearRect(0, 0, w, h);

      // grid + axes labels
      ctx.font = '11px "Plex Mono", monospace';
      ctx.lineWidth = 1;
      for (let ms = 0; ms <= MAX_MS; ms += 500) {
        const y = Math.round(Yms(ms)) + 0.5;
        ctx.strokeStyle = C.line; ctx.globalAlpha = 0.6;
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
        ctx.globalAlpha = 1; ctx.fillStyle = C.muted; ctx.textAlign = "right";
        ctx.fillText(ms === 0 ? "0" : `${ms / 1000}s`, pad.l - 8, y + 4);
        ctx.textAlign = "left";
        ctx.fillText(String(Math.round((ms / MAX_MS) * MAX_VU)), w - pad.r + 8, y + 4);
      }
      // SLA line
      ctx.setLineDash([4, 3]); ctx.strokeStyle = C.fail; ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.moveTo(pad.l, Yms(SLA)); ctx.lineTo(w - pad.r, Yms(SLA)); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;

      runs.forEach((run) => {
        const pts = run.points;
        if (pts.length < 2) return;
        ctx.globalAlpha = run.faded ? 0.3 : 1;
        // virtual users area
        const grad = ctx.createLinearGradient(0, pad.t, 0, h - pad.b);
        grad.addColorStop(0, `rgba(${C.traceRgb},.22)`); grad.addColorStop(1, `rgba(${C.traceRgb},0)`);
        if (!run.faded) {
          ctx.beginPath(); ctx.moveTo(X(pts[0].x), Yvu(0));
          pts.forEach((p) => ctx.lineTo(X(p.x), Yvu(p.vu)));
          ctx.lineTo(X(pts.at(-1).x), Yvu(0)); ctx.closePath();
          ctx.fillStyle = grad; ctx.fill();
          ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(p.x), Yvu(p.vu)));
          ctx.strokeStyle = C.trace; ctx.lineWidth = 1.5; ctx.stroke();
        }
        // p95 line, green under SLA and amber above
        ctx.lineWidth = 2.25; ctx.lineJoin = "round";
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          ctx.strokeStyle = Math.max(a.p95, b.p95) > SLA ? C.warn : C.pass;
          ctx.beginPath(); ctx.moveTo(X(a.x), Yms(a.p95)); ctx.lineTo(X(b.x), Yms(b.p95)); ctx.stroke();
        }
        if (!run.faded) { // live head
          const p = pts.at(-1);
          ctx.fillStyle = p.p95 > SLA ? C.warn : C.pass;
          ctx.beginPath(); ctx.arc(X(p.x), Yms(p.p95), 4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      });
    }
    addEventListener("resize", resize);
    addEventListener("themechange", () => { readColors(); draw(); });
    requestAnimationFrame(resize);
    return {
      resize, draw,
      newRun() { runs.forEach((r) => (r.faded = true)); runs.push({ points: [] }); },
      push(p) { runs.at(-1).points.push(p); draw(); },
      clear() { runs = []; draw(); },
    };
  })();

  /* ---------- Load test simulation ---------- */
  const L = { vus: $("k-vus"), p95: $("k-p95"), tps: $("k-tps"), err: $("k-err") };
  const kP95 = $("kpi-p95"), kErr = $("kpi-err");
  const loadBtn = $("load-run"), loadLabel = loadBtn.querySelector("span");
  const alertBox = $("load-alert"), resultBox = $("load-result"), fixBtn = $("load-fix");
  const loadLog = logger($("load-log"));
  let busy = false;

  const noise = (amt) => (Math.random() - 0.5) * amt;
  const p95Slow = (vu) => vu < 200 ? 190 + noise(20) : 190 + 1650 * Math.pow((vu - 200) / 300, 1.6) + noise(40);
  const p95Fast = (vu) => 170 + 60 * Math.pow(vu / 500, 2) + noise(14);
  const errSlow = (vu) => vu < 420 ? 0 : ((vu - 420) / 80) * 2.4;

  function setKpis(vu, p95, err) {
    const tps = vu / (1 + p95 / 1000);
    L.vus.textContent = fmt(vu);
    L.p95.textContent = `${fmt(p95)} ms`;
    L.tps.textContent = `${fmt(tps)} req/s`;
    L.err.textContent = `${err.toFixed(2)}%`;
    kP95.classList.toggle("is-warn", p95 > 800);
    kErr.classList.toggle("is-warn", err > 0.5);
  }

  async function runLoad(fixed) {
    busy = true; loadBtn.disabled = true; loadLabel.textContent = "Running…";
    $("chart-empty").hidden = true;
    alertBox.hidden = true; resultBox.hidden = true;
    kP95.classList.remove("is-good");
    chart.newRun();
    const DURATION = fixed ? 11000 : 18000, STEP = 120;
    const p95At = fixed ? p95Fast : p95Slow;
    const said = new Set();
    let breachVu = null, last = { p95: 0 };
    loadLog.add(fixed ? "Re-running the same 500-user test on the patched build" : "Starting load test: 0 to 500 virtual users, 1 s think time", "info");
    for (let t = 0; t <= DURATION; t += STEP) {
      const x = t / DURATION;
      const vu = Math.min(500, Math.round(x * 520));
      const p95 = Math.max(120, p95At(vu));
      const err = fixed ? 0 : errSlow(vu);
      setKpis(vu, p95, err);
      chart.push({ x, vu, p95 });
      last = { p95, vu };
      for (const m of [100, 250, 400]) if (vu >= m && !said.has(m)) {
        said.add(m); loadLog.add(`Ramped to ${m} users, p95 ${fmt(p95)} ms`, p95 > 800 ? "warn" : "");
      }
      if (!fixed && p95 > 800 && breachVu === null) {
        breachVu = Math.round(vu / 10) * 10;
        loadLog.add(`p95 ${fmt(p95)} ms breached the 800 ms SLA at ${breachVu} users`, "warn");
        loadLog.add("APM trace: GET /reports spends 74% of its time in one SQL query", "info");
      }
      if (!fixed && err > 0 && !said.has("err")) { said.add("err"); loadLog.add("Timeouts starting on GET /reports", "err"); }
      await sleep(STEP);
    }
    if (!fixed) {
      const before = Math.round(last.p95 / 10) * 10;
      $("r-before").textContent = `${fmt(before)} ms`;
      loadLog.add(`Run finished. p95 at 500 users: ${fmt(before)} ms, errors ${errSlow(500).toFixed(2)}%`, "err");
      loadLog.add("Root cause: full table scan on reports.created_at (no index)", "warn");
      alertBox.querySelector("p:nth-child(2)").textContent =
        `p95 crossed the 800 ms SLA at about ${breachVu} users. Traces point to an unindexed query behind the reports page.`;
      alertBox.hidden = false;
      loadLabel.textContent = "Run load test";
      fixBtn.focus({ preventScroll: true });
    } else {
      const after = Math.round(last.p95 / 10) * 10;
      const before = parseInt($("r-before").textContent.replace(/\D/g, ""), 10);
      $("r-after").textContent = `${fmt(after)} ms`;
      resultBox.querySelector("strong").textContent = `${Math.round(before / after)}× faster`;
      kP95.classList.add("is-good");
      loadLog.add(`Run finished. p95 at 500 users: ${fmt(after)} ms, errors 0.00%`, "ok");
      loadLog.add("SLA met at peak load. Ready for release sign-off.", "ok");
      resultBox.hidden = false;
      loadLabel.textContent = "Run again";
      loadBtn.disabled = false;
    }
    busy = false;
  }

  loadBtn.addEventListener("click", () => {
    if (busy) return;
    chart.clear(); loadLog.reset();
    runLoad(false);
  });
  fixBtn.addEventListener("click", async () => {
    alertBox.hidden = true;
    loadLog.add("Fix applied: index on reports.created_at, query rewritten with developers", "info");
    await sleep(500);
    runLoad(true);
  });

  /* ---------- AI regression pipeline ---------- */
  const flow = $("flow");
  const stages = [...flow.querySelectorAll(".step")];
  const hops = [...flow.querySelectorAll(".flow__handoff")];
  const aiBtn = $("ai-run"), aiLabel = aiBtn.querySelector("span"), regress = $("ai-regress");
  const report = $("ai-report"), aiLog = logger($("ai-log"));
  let aiBusy = false;

  function setStage(i, state) {
    stages[i].classList.remove("is-running", "is-done", "is-flag");
    if (state) stages[i].classList.add(state);
  }
  async function travel(i) { // move the packet from step i to step i+1
    flow.classList.add("is-moving");
    flow.style.setProperty("--p", (i + 1) / 4);
    hops[i].classList.add("is-on");
    await sleep(900);
    flow.classList.remove("is-moving");
  }

  function stageLogs(i, bad) {
    return [
      [["Recorded 6 browser flows from the release build (HAR)", ""], ["212 requests captured across login, search, checkout, reports", ""]],
      [["Python generator built the JMX: 6 thread groups, 42 transactions", ""], ["Rule-based correlation matched 31 of 34 dynamic values", ""], ["AI correlation filled the last 3 (csrf token, cart id, report job id)", "info"]],
      [["Azure DevOps stage 'perf-gate' started on build 1427", ""], ["BlazeMeter: 300 virtual users for 10 minutes", ""], ["Run complete. 128,440 samples collected", "ok"]],
      [["Retrieved 5 past benchmark runs from the vector store", ""], ["LLM compared p95, throughput and errors per transaction", ""],
        bad ? ["Checkout API p95 up 38% (880 → 1,214 ms). Likely cause: new ORDER BY on the orders table", "err"]
            : ["All 42 transactions within ±5% of baseline", "ok"],
        ["Hallucination check: 18 of 18 quoted figures match raw metrics", "ok"]],
      [["Agent drafted the summary for stakeholders", ""],
        bad ? ["Outlook email sent: 'Build 1427 blocked, checkout regression' with traces attached", "warn"]
            : ["Outlook email sent: 'Build 1427 passed the performance gate'", "ok"]],
    ][i];
  }
  const STAGE_MS = [1100, 1500, 1900, 1700, 1100];

  function reportHtml(bad) {
    const rows = [
      ["Login", 410, 402], ["Search", 620, 634],
      ["Checkout API", 880, bad ? 1214 : 871], ["Reports", 1120, 1098],
    ];
    const body = rows.map(([n, a, b]) => {
      const d = Math.round(((b - a) / a) * 100);
      return `<tr><td>${n}</td><td>${fmt(a)}</td><td>${fmt(b)}</td><td class="${d > 10 ? "up" : "flat"}">${d > 0 ? "+" : ""}${d}%</td></tr>`;
    }).join("");
    const verdict = bad
      ? `<p class="verdict verdict--bad">Gate failed<span>Checkout API is 38% slower than the baseline. Deployment paused and the team was emailed the traces.</span></p>`
      : `<p class="verdict verdict--ok">Gate passed<span>No regressions across 42 transactions. Build 1427 can ship.</span></p>`;
    return `<h3>Performance report, build 1427</h3>
      <p class="meta">p95 in ms against the last 5 releases</p>
      <table><thead><tr><th>Transaction</th><th>Baseline</th><th>This build</th><th>Change</th></tr></thead><tbody>${body}</tbody></table>
      ${verdict}
      <p class="verdict verdict--ok">Hallucination check passed<span>18 of 18 figures in the AI summary match the raw run metrics.</span></p>`;
  }

  aiBtn.addEventListener("click", async () => {
    if (aiBusy) return;
    aiBusy = true; aiBtn.disabled = true; regress.disabled = true; aiLabel.textContent = "Running…";
    const bad = regress.checked;
    stages.forEach((_, i) => setStage(i, null));
    hops.forEach((h) => h.classList.remove("is-on", "is-bad"));
    hops[3].textContent = "AI summary";
    flow.classList.remove("is-bad");
    flow.style.transition = "none"; flow.style.setProperty("--p", 0);
    flow.offsetWidth; flow.style.transition = "";
    report.innerHTML = '<p class="report__empty">Pipeline running…</p>';
    aiLog.reset();
    aiLog.add(`Build 1427 deployed to staging${bad ? " (contains a slower checkout query)" : ""}`, "info");

    for (let i = 0; i < stages.length; i++) {
      setStage(i, "is-running");
      const logs = stageLogs(i, bad);
      for (const [m, c] of logs) { await sleep(STAGE_MS[i] / logs.length); aiLog.add(m, c); }
      const flagged = i === 3 && bad;
      setStage(i, flagged ? "is-flag" : "is-done");
      if (flagged) { flow.classList.add("is-bad"); hops[3].textContent = "Regression found"; hops[3].classList.add("is-bad"); }
      if (i < stages.length - 1) await travel(i);
    }
    report.innerHTML = reportHtml(bad);
    aiLabel.textContent = "Run again";
    aiBtn.disabled = false; regress.disabled = false; aiBusy = false;
  });
})();
