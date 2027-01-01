# Photos

A fast, minimal desktop photo viewer and image library manager built with **Tauri 2**, **React + TypeScript**, **Vite**, and **Rust**.

## Development Status

- [x] **Phase 1 — Foundation**: Tauri 2 + React/TS + Rust scaffold, warm light & dark themes, custom inline SVG icon set, borderless custom title bar, sidebar navigation rail, toolbar, and persistent settings.
- [x] **Phase 2 — Image Engine**: Magic-byte format detection, modular pure-Rust decoder registry (`image-rs`, `resvg`), viewer (zoom/pan/rotate/flip/fullscreen/drag-and-drop), EXIF metadata extraction (`kamadak-exif`), and RGB/luminance histogram. See [FORMATS.md](FORMATS.md) for the exact format support matrix.
- [x] **Phase 3 — Library**: SQLite schema & migrations (`rusqlite`), incremental background folder indexing (`walkdir`), SHA-256 disk/LRU thumbnail cache, adaptive date-grouped justified gallery, list view, and connected folders manager.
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
