# BhoutoLab — Physics 1st Paper Interactive Simulation Platform

An interactive, mobile-first digital physics laboratory for **Physics 1st Paper (পদার্থবিজ্ঞান প্রথম পত্র)** built from the supplied simulation blueprint. Students explore 12 real-time simulations across 11 topic clusters with adjustable variables, SI measurements, dynamic graphs, KaTeX-formatted live formula substitutions, student-friendly Bangla explanations, prediction challenges, and an offline-friendly PWA shell.

## Included Simulations (12 Modules)

1. **Measurement & Uncertainty Lab** — Vernier/digital scale, absolute/relative/percentage error, mean & standard deviation, dot plot & histogram.
2. **Vector Operations Studio** — 2D/3D isometric projection, resultant, components, dot & cross product, relative velocity, and `grad`/`div`/`curl` field explorer.
3. **Motion & Kinematics Lab** — Uniform velocity/acceleration, free fall, vertical throw, compare mode, strobe markers, and shaded `v-t` area graph.
4. **Projectile Motion Explorer** — Analytic & RK4 air-resistance integration, dual-launch compare mode, velocity component arrows, apex & range markers.
5. **Circular & Rotational Motion Lab** — Disk/ring/sphere/point mass geometries, torque, moment of inertia, centripetal & tangential vectors, `τ` vs `α` plot.
6. **Forces, Friction & Collisions Lab** — Inclined plane free-body diagram (static/kinetic friction) and 1D collisions with coefficient of restitution `e`.
7. **Work, Energy & Power Laboratory** — Ramp descent, angled box push, spring release, live energy bars (`K, Ug, Us, Eth`), and `F(x)` work area graph.
8. **Gravity, Orbits & Escape Velocity** — RK4 orbital integrator (circular, elliptical, crash, escape), interior depth & altitude `g` profiles, Kepler period plot.
9. **Elasticity & Fluid Properties Lab** — Stress–strain & Young's modulus with elastic limit warning, plus labeled recommended fluid pressure & buoyancy module.
10. **Simple Harmonic Motion Studio** — Spring–mass & simple pendulum, optional damping decay, energy exchange, and phase space (`v` vs `x`) diagram.
11. **Wave & Sound Laboratory** — Transverse, longitudinal compression/rarefaction, standing wave superposition (nodes), and sound intensity/decibel curves.
12. **Gas Laws & Molecular Kinetic Theory** — Animated piston chamber with gas molecules, Ideal vs van der Waals real gas toggle, `P-V` isotherm, and Maxwell speed distribution.

---

## Local Development

### Prerequisites

- **Node.js** 20 or higher (Node 22 recommended)
- **npm** 10 or higher

### 1. Install Dependencies

```bash
npm install
```

### 2. Run Locally

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### 3. Type Check & Build for Production

```bash
npm run lint
npm run build
```

The production static site is generated inside the `dist/` directory. You can preview the production build locally with:

```bash
npm run preview
```

---

## Automatic Deployment to GitHub Pages (GitHub Actions)

This repository is pre-configured for **zero-edit deployment** under any GitHub repository subpath:

- `vite.config.ts` uses `base: './'` so all JS, CSS, font, and PWA icon paths resolve correctly under `https://<username>.github.io/<repo-name>/` without hardcoding a repository name.
- Routing uses `HashRouter` (`react-router-dom`) so direct links and page refreshes never produce 404 errors on GitHub Pages.
- `.github/workflows/build.yml` automatically installs dependencies, type-checks, builds `dist/`, and deploys using the official GitHub Pages Actions workflow.

### Step 1: Push Your Project to GitHub

```bash
git init
git add .
git commit -m "Initial commit: BhoutoLab Physics 1st Paper Lab"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo-name>.git
git push -u origin main
```

### Step 2: Enable GitHub Pages with GitHub Actions

1. Open your repository on GitHub.
2. Go to **Settings** → **Pages** (in the left sidebar).
3. Under **Build and deployment → Source**, select **GitHub Actions** *(do not choose "Deploy from a branch")*.
4. Wait ~1–2 minutes for the workflow in the **Actions** tab to finish.

### Step 3: Verify Successful Deployment

1. Open the **Actions** tab in your repository and confirm the **Build and Deploy to GitHub Pages** workflow has a green checkmark.
2. Click the deployment URL shown in the `deploy` job (usually `https://<your-username>.github.io/<your-repo-name>/`).
3. Refresh the page inside any simulation route (for example `/#/sim/projectile-motion`) to confirm direct navigation works.

### Updating the Site

Every time you push commits to the `main` branch, GitHub Actions will rebuild and redeploy automatically:

```bash
git add .
git commit -m "Update simulation content"
git push
```

You can also trigger a manual deploy from **Actions → Build and Deploy to GitHub Pages → Run workflow**.

---

## Troubleshooting Deployment

- **Blank page after deployment:** Ensure `vite.config.ts` still has `base: './'` and `App.tsx` uses `HashRouter`.
- **Workflow fails on `npm ci`:** Make sure `package-lock.json` is committed to the repository and in sync with `package.json`. Run `npm install` locally and commit the updated lockfile.
- **Permission error during `deploy` job:** Go to **Settings → Actions → General → Workflow permissions** and confirm GitHub Actions is enabled for the repository; `.github/workflows/build.yml` already declares `pages: write` and `id-token: write`.
- **Pages source mismatch:** Confirm **Settings → Pages → Source** is set to **GitHub Actions**.
- **Offline caching (PWA):** Previously loaded pages and core static assets are cached by the generated service worker (`vite-plugin-pwa`). Google Fonts require an initial online load to be cached.
