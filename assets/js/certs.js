/* Certificate preview dialog (both pages) and category filters (certifications page). */
(() => {
  const viewer = document.getElementById("viewer");
  if (viewer) {
    const title = viewer.querySelector("#viewer-title");
    const img = viewer.querySelector(".viewer__img");
    const meta = viewer.querySelector(".viewer__meta");
    const pdf = viewer.querySelector(".viewer__foot a");
    let opener = null;

    document.querySelectorAll(".cert__open").forEach((b) => b.addEventListener("click", () => {
      opener = b;
      title.textContent = b.dataset.title;
      meta.textContent = `Infosys. ${b.dataset.meta}.`;
      img.src = b.dataset.img;
      img.alt = `Certificate: ${b.dataset.title}, awarded to Abhishek Sharma`;
      pdf.href = b.dataset.pdf;
      viewer.showModal();
    }));
    viewer.querySelector(".viewer__close").addEventListener("click", () => viewer.close());
    viewer.addEventListener("click", (e) => { if (e.target === viewer) viewer.close(); }); // click on backdrop
    viewer.addEventListener("close", () => opener && opener.focus());
  }

  const filters = [...document.querySelectorAll(".filter")];
  if (filters.length) {
    const cards = [...document.querySelectorAll(".cert")];
    const count = document.querySelector(".gallery__count");
    const apply = (key) => {
      let shown = 0;
      cards.forEach((c) => {
        const on = key === "all" || c.dataset.cats.split(" ").includes(key);
        c.hidden = !on; if (on) shown++;
      });
      filters.forEach((f) => f.setAttribute("aria-pressed", String(f.dataset.filter === key)));
      if (count) count.textContent = `Showing ${shown} of ${cards.length}`;
    };
    filters.forEach((f) => f.addEventListener("click", () => apply(f.dataset.filter)));
    apply("all");
  }
})();
