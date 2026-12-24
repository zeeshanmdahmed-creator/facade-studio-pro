# Facade Studio Pro

Live: https://zeeshanmdahmed-creator.github.io/facade-studio-pro/

## Source / build

Complete source is in `src/` (85 files). Root `index.html` + `assets/` are the built GitHub Pages deploy (do not edit by hand).

Fresh clone build:

```bash
npm install
cp index.source.html index.html   # source entry; root index.html in repo is the deployed build
npx tsc --noEmit
npx vite build
```

Deploy: copy `dist/assets/*` and `dist/index.html` to repo root (`assets/` first, `index.html` last), plus `dist/sw.js`, `dist/manifest.webmanifest`, icons if changed. `build.emptyOutDir: true` prevents stale hashed bundles accumulating.
