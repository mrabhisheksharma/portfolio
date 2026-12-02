# Abhishek Sharma | AI QA & Performance Engineer

Personal portfolio: https://mrabhisheksharma.vercel.app

A static site with no build step: plain HTML, CSS and JavaScript, with three.js, GSAP and Lenis stored locally in `assets/vendor`.

## What's here

| Path | Contents |
| --- | --- |
| `index.html` | The single-page portfolio |
| `certifications.html` | All 16 certificates, with topic filters and a preview |
| `assets/css/style.css` | All styles, including the light and dark themes |
| `assets/js/` | Page behaviour, the 3D hero network, the live test console and the certificate viewer |
| `assets/certs/` | Certificate preview images |
| `Certifications/` | Original certificate PDFs |
| `resume/` | Downloadable resumes |

## Run locally

```bash
python -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly from disk works, except for the 3D background, which browsers block on `file://` pages.

## Deploy

Vercel imports this repository as a static site (framework preset: Other, no build command). Every push to `main` redeploys.
