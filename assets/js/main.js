/* Page-level behaviour: smooth scroll, nav state, typing role, hover effects, hero entrance. */
(() => {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Smooth scrolling (skipped for reduced motion) */
  let lenis = null;
  if (!reduceMotion && window.Lenis) {
    lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      const target = id === "#top" ? document.body : document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { offset: id === "#top" ? 0 : -70 });
      else target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
      history.replaceState(null, "", id);
    });
  });

  /* Nav background after scrolling */
  const nav = document.querySelector(".nav");
  const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 24);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();


  /* Theme toggle: remembers the choice; other scripts listen for "themechange" */
  const root = document.documentElement;
  const toggle = document.querySelector(".theme-toggle");
  const label = () => toggle && toggle.setAttribute("aria-label", root.dataset.theme === "light" ? "Switch to dark mode" : "Switch to light mode");
  label();
  toggle && toggle.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    try { localStorage.setItem("theme", root.dataset.theme); } catch (e) {}
    label();
    document.querySelector('meta[name="theme-color"]').setAttribute("content", root.dataset.theme === "light" ? "#F4F6FA" : "#0E1424");
    window.dispatchEvent(new Event("themechange"));
  });

  /* Mobile menu */
  const menuBtn = document.querySelector(".nav__menu");
  if (menuBtn) {
    const setOpen = (open) => { nav.classList.toggle("is-open", open); menuBtn.setAttribute("aria-expanded", String(open)); menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu"); };
    menuBtn.addEventListener("click", () => setOpen(!nav.classList.contains("is-open")));
    document.querySelectorAll(".nav__links a").forEach((a) => a.addEventListener("click", () => setOpen(false)));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
  }

  /* Reveal project diagrams and timeline once, as they scroll into view */
  const revealEls = document.querySelectorAll(".reveal");
  if (reduceMotion || !("IntersectionObserver" in window)) revealEls.forEach((el) => el.classList.add("is-in"));
  else {
    const ro = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add("is-in"); ro.unobserve(en.target); }
    }), { rootMargin: "0px 0px -12% 0px" });
    revealEls.forEach((el) => ro.observe(el));
  }

  /* Copy email */
  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
    const text = b.querySelector("span");
    try { await navigator.clipboard.writeText(b.dataset.copy); text.textContent = "Copied"; }
    catch (e) { text.textContent = "Press Ctrl+C"; }
    b.classList.add("is-done");
    setTimeout(() => { text.textContent = "Copy"; b.classList.remove("is-done"); }, 2000);
  }));

  /* Intro video: load the YouTube player only when someone presses play */
  document.querySelectorAll(".video__play").forEach((btn) => btn.addEventListener("click", () => {
    const id = btn.dataset.yt;
    const f = document.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
    f.title = "Abhishek Sharma: Performance and QA Automation Engineer";
    f.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    f.allowFullscreen = true;
    btn.replaceWith(f);
    f.focus();
  }));

  /* Typing role */
  const typeEl = document.querySelector(".type");
  if (typeEl) {
    const words = typeEl.dataset.words.split("|");
    if (reduceMotion) {
      typeEl.textContent = words[0]; document.querySelector(".caret").hidden = true;
    } else {
      let w = 0, i = 0, deleting = false;
      const tick = () => {
        const word = words[w];
        i += deleting ? -1 : 1;
        typeEl.textContent = word.slice(0, i);
        let delay = deleting ? 38 : 75;
        if (!deleting && i === word.length) { deleting = true; delay = 2200; }
        else if (deleting && i === 0) { deleting = false; w = (w + 1) % words.length; delay = 350; }
        setTimeout(tick, delay);
      };
      setTimeout(tick, 900);
    }
  }

  /* Hover polish, only for a real mouse */
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;

  // Spotlight that follows the mouse on surfaces marked .glow
  if (finePointer) {
    document.addEventListener("pointermove", (e) => {
      const el = e.target.closest && e.target.closest(".glow");
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    }, { passive: true });
  }

  if (finePointer && !reduceMotion && window.gsap) {
    // Cursor ring that trails the pointer and grows over anything clickable
    const cursor = document.querySelector(".cursor");
    const cx = gsap.quickTo(cursor, "x", { duration: .35, ease: "power3.out" });
    const cy = gsap.quickTo(cursor, "y", { duration: .35, ease: "power3.out" });
    const CLICKABLE = "a, button, [role=tab], label.switch, summary, .cert__open";
    addEventListener("pointermove", (e) => {
      cx(e.clientX); cy(e.clientY);
      cursor.classList.add("is-on");
      const t = e.target.closest && e.target.closest(CLICKABLE);
      cursor.classList.toggle("is-link", !!t && !t.disabled);
    }, { passive: true });
    document.addEventListener("pointerleave", () => cursor.classList.remove("is-on"));
    addEventListener("pointerdown", () => cursor.classList.add("is-down"));
    addEventListener("pointerup", () => cursor.classList.remove("is-down"));

    // Tiles tilt toward the pointer in 3D (Skills and Beyond work).
    // The pointer is tracked on the (untilted) group, using each card's untransformed layout box,
    // so a tilting card can't slip out from under the cursor and flicker back flat.
    const MAX_TILT = 6;
    document.querySelectorAll(".tools, .beyond").forEach((group) => {
      const cards = [...group.querySelectorAll(".tilt")];
      let active = null;
      const reset = (c) => { c.classList.remove("is-tilting"); for (const v of ["--rx", "--ry", "--ts"]) c.style.removeProperty(v); };
      group.addEventListener("pointermove", (e) => {
        const g = group.getBoundingClientRect();
        const x = e.clientX - g.left, y = e.clientY - g.top;
        const card = cards.find((c) => x >= c.offsetLeft && x <= c.offsetLeft + c.offsetWidth && y >= c.offsetTop && y <= c.offsetTop + c.offsetHeight);
        if (active && active !== card) reset(active);
        active = card || null;
        if (!card) return;
        const px = (x - card.offsetLeft) / card.offsetWidth - 0.5, py = (y - card.offsetTop) / card.offsetHeight - 0.5;
        card.classList.add("is-tilting");
        card.style.setProperty("--rx", `${(-py * 2 * MAX_TILT).toFixed(2)}deg`);
        card.style.setProperty("--ry", `${(px * 2 * MAX_TILT).toFixed(2)}deg`);
        card.style.setProperty("--ts", "1.02");
      });
      group.addEventListener("pointerleave", () => { if (active) reset(active); active = null; });
    });

    // Buttons lean slightly toward the pointer
    document.querySelectorAll(".btn").forEach((b) => {
      const bx = gsap.quickTo(b, "x", { duration: .4, ease: "power3.out" });
      const by = gsap.quickTo(b, "y", { duration: .4, ease: "power3.out" });
      b.addEventListener("pointermove", (e) => {
        const r = b.getBoundingClientRect();
        bx((e.clientX - r.left - r.width / 2) * .18);
        by((e.clientY - r.top - r.height / 2) * .3);
      });
      b.addEventListener("pointerleave", () => { bx(0); by(0); });
    });
  }

  /* Highlight the nav link for the section in view */
  const links = [...document.querySelectorAll(".nav__links a")];
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      links.forEach((l) => l.classList.toggle("is-active", l.getAttribute("href") === `#${en.target.id}`));
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  links.forEach((l) => { const sec = document.querySelector(l.getAttribute("href")); if (sec) spy.observe(sec); });

  /* One orchestrated entrance for the hero */
  if (!reduceMotion && window.gsap && document.querySelector(".hero")) {
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    tl.from(".hero__status .pill", { y: 12, opacity: 0, duration: .6, stagger: .08 })
      .from(".hero__name", { y: 40, opacity: 0, duration: .9 }, "-=.35")
      .from(".hero__role, .hero__lede, .hero__cta", { y: 18, opacity: 0, duration: .7, stagger: .1 }, "-=.55")
      .from(".hero__portrait", { y: 40, opacity: 0, duration: 1.1 }, .2)
      .from(".telemetry > div", { y: 20, opacity: 0, duration: .6, stagger: .08 }, "-=.6");
  }
})();
