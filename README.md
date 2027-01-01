# Photos

A fast, minimal desktop photo viewer and image library manager built with **Tauri 2**, **React + TypeScript**, **Vite**, and **Rust**.

## Development Status

- [x] **Phase 1 — Foundation**: Tauri 2 + React/TS + Rust scaffold, warm light & dark themes, custom inline SVG icon set, borderless custom title bar, sidebar navigation rail, toolbar, and persistent settings.
- [ ] **Phase 2 — Image Engine**: Magic-byte format detection, modular decoders, viewer (zoom/pan/rotate/flip/fullscreen), and EXIF metadata extraction.
- [ ] **Phase 3 — Library**: Folder import, background indexing, thumbnail caching, SQLite schema/migrations, and virtualized adaptive gallery.
- [ ] **Phase 4 — Organization**: Albums, favorites, local search, filtering/sorting, file operations, and live folder watching.
- [ ] **Phase 5 — Advanced Features**: Non-destructive editing, side-by-side comparison, duplicate detection, slideshow, histogram, and custom shortcuts.
- [ ] **Phase 6 — Optimization & Polish**: Profiling, memory tuning, full test suite, and packaging.

## Running Locally

```powershell
npm.cmd install
npm.cmd run tauri dev
```

## Checks

```powershell
npm.cmd run build
cd src-tauri && cargo test --lib
```
