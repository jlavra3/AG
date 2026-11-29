# Working on this repo

- **Ship to `main`.** The owner wants every change pushed live: commit and push to `main` (GitHub Pages
  publishes `main`). No feature branches or pull requests unless asked.
- **Bump the asset version.** `index.html` loads each file with `?v=...`. Change that value on all of them
  whenever any site file changes, or browsers mix cached old scripts with the new page.
- **No third parties.** The site must not load anything from outside the repo (no CDNs, Google Fonts,
  analytics or preview services). Fonts are self-hosted in `fonts/`.
- **Test before pushing:** load `data/History_and_Current_Rates.csv` on the start screen and check the
  Map, Lane Quote (incl. one-page Print) and other pages for console errors.
- Layout: v2 site at the repo root, `v1-server-data/` (older version), `prototype/`, `tools/build_net.py`
  (rebuilds `routes.js`), `data/` (client export). See `PROJECT.md` and `README.txt`.
