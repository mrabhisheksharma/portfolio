/* Water ripples for the "Beyond work" section.
   A small WebGL height-field simulation (the same approach as jquery.ripples by Pim Schreurs, MIT),
   rewritten without jQuery. Ripples follow the pointer and bend a faint graph-paper grid underneath.
   Skipped for reduced motion or when the GPU can't render to float textures: the grid then stays static. */
(() => {
  const section = document.getElementById("beyond");
  if (!section || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  canvas.className = "water";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, premultipliedAlpha: false });
  if (!gl) return;

  // Float render targets: half float first (best mobile support), then full float.
  let texType = null, linear = false;
  const hf = gl.getExtension("OES_texture_half_float");
  const f = gl.getExtension("OES_texture_float");
  const candidates = [];
  if (hf) candidates.push([hf.HALF_FLOAT_OES, !!gl.getExtension("OES_texture_half_float_linear")]);
  if (f) candidates.push([gl.FLOAT, !!gl.getExtension("OES_texture_float_linear")]);
  for (const [type, lin] of candidates) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 4, 4, 0, gl.RGBA, type, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.deleteFramebuffer(fb); gl.deleteTexture(t);
    if (ok) { texType = type; linear = lin; break; }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (texType === null) return;

  section.classList.add("has-water");
  section.prepend(canvas);

  /* ---------- Shaders ---------- */
  const VS = "attribute vec2 v; varying vec2 coord; void main(){ coord = v * 0.5 + 0.5; gl_Position = vec4(v, 0.0, 1.0); }";
  const HEAD = "precision highp float; varying vec2 coord;";
  const DROP = HEAD + `
    const float PI = 3.141592653589793;
    uniform sampler2D tex; uniform vec2 center; uniform float radius; uniform float strength; uniform float aspect;
    void main() {
      vec4 info = texture2D(tex, coord);
      float d = max(0.0, 1.0 - length((center - coord) * vec2(aspect, 1.0)) / radius);
      d = 0.5 - cos(d * PI) * 0.5;
      info.r += d * strength;
      gl_FragColor = info;
    }`;
  const UPDATE = HEAD + `
    uniform sampler2D tex; uniform vec2 delta;
    void main() {
      vec4 info = texture2D(tex, coord);
      vec2 dx = vec2(delta.x, 0.0), dy = vec2(0.0, delta.y);
      float avg = (texture2D(tex, coord - dx).r + texture2D(tex, coord - dy).r +
                   texture2D(tex, coord + dx).r + texture2D(tex, coord + dy).r) * 0.25;
      info.g += (avg - info.r) * 2.0;
      info.g *= 0.985;
      info.r += info.g;
      gl_FragColor = info;
    }`;
  const RENDER = HEAD + `
    uniform sampler2D bg; uniform sampler2D ripples; uniform vec2 delta; uniform float perturbance; uniform float light;
    void main() {
      float h = texture2D(ripples, coord).r;
      float hx = texture2D(ripples, vec2(coord.x + delta.x, coord.y)).r;
      float hy = texture2D(ripples, vec2(coord.x, coord.y + delta.y)).r;
      vec3 dx = vec3(delta.x, hx - h, 0.0);
      vec3 dy = vec3(0.0, hy - h, delta.y);
      vec2 offset = -normalize(cross(dy, dx)).xz;
      vec2 dir = normalize(vec2(-0.6, 1.0));
      float spec = pow(max(0.0, dot(offset, dir)), 4.0);
      float shade = pow(max(0.0, dot(offset, -dir)), 4.0);
      vec4 c = texture2D(bg, coord + offset * perturbance);
      gl_FragColor = vec4(c.rgb + spec * light - shade * 0.12, 1.0);
    }`;

  function program(fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "v");
    gl.linkProgram(p);
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  const pDrop = program(DROP), pUpdate = program(UPDATE), pRender = program(RENDER);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  /* ---------- Simulation targets ---------- */
  let simW = 0, simH = 0, targets = [], read = 0;
  function makeTargets() {
    targets.forEach((t) => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); });
    targets = [0, 1].map(() => {
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      const filter = linear ? gl.LINEAR : gl.NEAREST;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, simW, simH, 0, gl.RGBA, texType, null);
      const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      return { tex, fb };
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function pass(prog, setUniforms) {
    const src = targets[read], dst = targets[1 - read];
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
    gl.viewport(0, 0, simW, simH);
    gl.useProgram(prog.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(prog.u.tex, 0);
    setUniforms(prog.u);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    read = 1 - read;
  }

  /* ---------- Background: graph paper drawn in the theme's colours ---------- */
  const bgTex = gl.createTexture();
  let bgDirty = true;
  function drawBackground() {
    const css = getComputedStyle(section);
    const v = (n) => css.getPropertyValue(n).trim();
    const w = canvas.width, h = canvas.height, s = w / section.clientWidth;
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.fillStyle = v("--ink-2"); g.fillRect(0, 0, w, h);
    const glow = (x, y, r, rgb, a) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${rgb.split(/\s+/).join(",")},${a})`); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    };
    glow(w * 0.12, h * 0.2, w * 0.35, v("--pass-rgb"), 0.10);
    glow(w * 0.88, h * 0.85, w * 0.35, v("--trace-rgb"), 0.10);
    g.strokeStyle = v("--line"); g.lineWidth = Math.max(1, s); g.globalAlpha = 0.9;
    const step = 48 * s;
    g.beginPath();
    for (let x = (w % step) / 2; x < w; x += step) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, h); }
    for (let y = 0; y < h; y += step) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(w, Math.round(y) + 0.5); }
    g.stroke();
    gl.bindTexture(gl.TEXTURE_2D, bgTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    bgDirty = false;
  }

  /* ---------- Size ---------- */
  function resize() {
    const w = section.clientWidth, h = section.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const res = w < 700 ? 200 : 320;
    simW = res; simH = Math.max(32, Math.round(res * h / w));
    makeTargets();
    bgDirty = true;
  }
  new ResizeObserver(resize).observe(section);
  addEventListener("themechange", () => { bgDirty = true; });

  /* ---------- Drops ---------- */
  function drop(clientX, clientY, radiusPx, strength, wakeUp = true) {
    if (!simW) return;
    const r = section.getBoundingClientRect();
    const x = (clientX - r.left) / r.width, y = 1 - (clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    pass(pDrop, (u) => {
      gl.uniform2f(u.center, x, y);
      gl.uniform1f(u.radius, radiusPx / r.height);
      gl.uniform1f(u.strength, strength);
      gl.uniform1f(u.aspect, r.width / r.height);
    });
    if (wakeUp) wake();
  }
  let lastDrop = 0;
  section.addEventListener("pointermove", (e) => {
    const now = performance.now();
    if (now - lastDrop < 28) return;
    lastDrop = now;
    drop(e.clientX, e.clientY, e.pointerType === "touch" ? 26 : 22, 0.028);
  }, { passive: true });
  section.addEventListener("pointerdown", (e) => drop(e.clientX, e.clientY, 34, 0.09), { passive: true });

  /* ---------- Loop: runs only while visible, sleeps when the water is calm ---------- */
  let visible = false, running = false, calmAt = 0, ambientAt = 0;
  function wake() { calmAt = performance.now() + 5000; start(); }
  function frame(now) {
    if (!visible || document.hidden || now > calmAt) { running = false; return; }
    if (bgDirty) drawBackground();
    if (now > ambientAt) { // an occasional drop so the effect shows on touch screens too
      ambientAt = now + 2600 + Math.random() * 2400;
      const r = section.getBoundingClientRect();
      drop(r.left + r.width * (0.1 + Math.random() * 0.8), r.top + r.height * (0.15 + Math.random() * 0.7), 28, 0.05, false);
    }
    pass(pUpdate, (u) => gl.uniform2f(u.delta, 1 / simW, 1 / simH));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(pRender.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, bgTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, targets[read].tex);
    gl.uniform1i(pRender.u.bg, 0); gl.uniform1i(pRender.u.ripples, 1);
    gl.uniform2f(pRender.u.delta, 1 / simW, 1 / simH);
    gl.uniform1f(pRender.u.perturbance, 0.045);
    gl.uniform1f(pRender.u.light, document.documentElement.dataset.theme === "light" ? 0.35 : 0.55);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(frame);
  }
  function start() { if (running || !visible) return; running = true; requestAnimationFrame(frame); }

  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) { ambientAt = 0; wake(); }
  }, { rootMargin: "100px" }).observe(section);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
})();
