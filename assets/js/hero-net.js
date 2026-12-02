/* Hero background: a slowly turning service network with request packets moving between nodes.
   Most packets are green (healthy); a few turn amber (slow) or red (error), like a live load test. */
import {
  Scene, PerspectiveCamera, WebGLRenderer, Group, BufferGeometry, BufferAttribute,
  Points, PointsMaterial, LineSegments, LineBasicMaterial, CanvasTexture, AdditiveBlending, NormalBlending, Color, Vector3,
} from "../vendor/three.module.min.js";

const canvas = document.querySelector(".hero__net");
const hero = document.querySelector(".hero");
if (canvas && hero) init();

function init() {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = matchMedia("(max-width: 960px)").matches;

  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  } catch { return; } // no WebGL: the page still works without the background
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.25 : 1.75));
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 14);

  const net = new Group();
  scene.add(net);

  /* Nodes in a loose, wide ellipsoid */
  const N = small ? 38 : 72;
  const nodes = [];
  for (let i = 0; i < N; i++) {
    const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1);
    const r = 0.55 + Math.random() * 0.45;
    nodes.push(new Vector3(
      Math.sin(v) * Math.cos(u) * 7.5 * r,
      Math.sin(v) * Math.sin(u) * 4.2 * r,
      Math.cos(v) * 4 * r,
    ));
  }

  /* Edges: each node links to its nearest neighbours */
  const edgeSet = new Set(), adj = nodes.map(() => []);
  nodes.forEach((a, i) => {
    nodes.map((b, j) => [j, a.distanceToSquared(b)])
      .filter(([j]) => j !== i).sort((x, y) => x[1] - y[1]).slice(0, 3)
      .forEach(([j]) => {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!edgeSet.has(key)) { edgeSet.add(key); adj[i].push(j); adj[j].push(i); }
      });
  });
  const linePos = new Float32Array(edgeSet.size * 6);
  [...edgeSet].forEach((k, e) => {
    const [i, j] = k.split("-").map(Number);
    nodes[i].toArray(linePos, e * 6); nodes[j].toArray(linePos, e * 6 + 3);
  });
  const lineGeo = new BufferGeometry();
  lineGeo.setAttribute("position", new BufferAttribute(linePos, 3));
  const lineMat = new LineBasicMaterial({ color: 0x33447a, transparent: true, opacity: 0.45 });
  net.add(new LineSegments(lineGeo, lineMat));

  /* Soft round sprite shared by nodes and packets */
  const spriteCanvas = document.createElement("canvas");
  spriteCanvas.width = spriteCanvas.height = 64;
  const g = spriteCanvas.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,.85)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const sprite = new CanvasTexture(spriteCanvas);

  const nodeGeo = new BufferGeometry();
  nodeGeo.setAttribute("position", new BufferAttribute(new Float32Array(nodes.flatMap((n) => n.toArray())), 3));
  const nodeMat = new PointsMaterial({
    size: small ? 0.2 : 0.32, map: sprite, color: 0x7fa6ff, transparent: true, opacity: 0.75,
    depthWrite: false, blending: AdditiveBlending,
  });
  net.add(new Points(nodeGeo, nodeMat));

  /* Packets doing a random walk along the edges */
  const COLORS = { ok: new Color(0x4be3a0), slow: new Color(0xf6b546), err: new Color(0xf2716b) };
  const M = small ? 22 : 46;
  const pPos = new Float32Array(M * 3), pCol = new Float32Array(M * 3);
  const packets = Array.from({ length: M }, (_, k) => newPacket(Math.floor(Math.random() * N), k, true));
  function newPacket(from, k, scatter = false) {
    const to = adj[from][Math.floor(Math.random() * adj[from].length)];
    const roll = Math.random();
    const kind = roll < 0.03 ? "err" : roll < 0.12 ? "slow" : "ok";
    COLORS[kind].toArray(pCol, k * 3);
    return { kind, from, to, t: scatter ? Math.random() : 0, speed: (kind === "slow" ? 0.18 : 0.45) * (0.7 + Math.random() * 0.6) };
  }
  const pGeo = new BufferGeometry();
  pGeo.setAttribute("position", new BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new BufferAttribute(pCol, 3));
  const packetMat = new PointsMaterial({
    size: small ? 0.26 : 0.42, map: sprite, vertexColors: true, transparent: true,
    depthWrite: false, blending: AdditiveBlending,
  });
  net.add(new Points(pGeo, packetMat));
  const tmp = new Vector3();

  /* Colours per theme: glowing on dark, solid ink-like on light */
  function applyTheme() {
    const light = document.documentElement.dataset.theme === "light";
    lineMat.color.set(light ? 0xa9b6d6 : 0x33447a); lineMat.opacity = light ? 0.75 : 0.45;
    nodeMat.color.set(light ? 0x2f5bd3 : 0x7fa6ff); nodeMat.opacity = light ? 0.6 : 0.75;
    COLORS.ok.set(light ? 0x0a7f55 : 0x4be3a0); COLORS.slow.set(light ? 0xc07a0a : 0xf6b546); COLORS.err.set(light ? 0xc9383a : 0xf2716b);
    for (const m of [nodeMat, packetMat]) { m.blending = light ? NormalBlending : AdditiveBlending; m.needsUpdate = true; }
    packets.forEach((p, k) => COLORS[p.kind].toArray(pCol, k * 3));
    pGeo.attributes.color.needsUpdate = true;
  }
  applyTheme();

  /* Layout: sit the network to the right of the text on wide screens */
  function resize() {
    const w = hero.clientWidth, h = hero.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const wide = w > 960;
    net.position.set(wide ? 3.4 : 0, wide ? 0.4 : (camera.position.z * Math.tan(25 * Math.PI / 180)) * 0.62, 0);
    net.scale.setScalar(wide ? 1 : 0.62);
  }
  resize();
  addEventListener("resize", resize);

  /* Gentle mouse parallax */
  let mx = 0, my = 0;
  if (!small) addEventListener("pointermove", (e) => {
    mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5;
  }, { passive: true });

  function step(dt) {
    packets.forEach((p, k) => {
      p.t += p.speed * dt;
      if (p.t >= 1) packets[k] = p = newPacket(p.to, k);
      tmp.lerpVectors(nodes[p.from], nodes[p.to], p.t).toArray(pPos, k * 3);
    });
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
  }

  addEventListener("themechange", () => { applyTheme(); renderer.render(scene, camera); });
  if (reduceMotion) { step(0); renderer.render(scene, camera); return; }

  let visible = true, last = performance.now(), running = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(hero);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });

  function frame(now) {
    if (!visible || document.hidden) { running = false; return; }
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    net.rotation.y += dt * 0.05;
    net.rotation.x += ((my * 0.25) - net.rotation.x) * 0.04;
    net.rotation.z += ((-mx * 0.12) - net.rotation.z) * 0.04;
    step(dt);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); }
  start();
}
