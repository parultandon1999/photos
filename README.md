# Photos

A fast, minimal desktop photo viewer and image library manager built with **Tauri 2**, **React + TypeScript**, **Vite**, and **Rust**.

## Development Status

- [x] **Phase 1 — Foundation**: Tauri 2 + React/TS + Rust scaffold, warm light & dark themes, custom inline SVG icon set, borderless custom title bar, sidebar navigation rail, toolbar, and persistent settings.
- [x] **Phase 2 — Image Engine**: Magic-byte format detection, modular pure-Rust decoder registry (`image-rs`, `resvg`), viewer (zoom/pan/rotate/flip/fullscreen/drag-and-drop), EXIF metadata extraction (`kamadak-exif`), and RGB/luminance histogram. See [FORMATS.md](FORMATS.md) for the exact format support matrix.
- [x] **Phase 3 — Library**: SQLite schema & migrations (`rusqlite`), incremental background folder indexing (`walkdir`), SHA-256 disk/LRU thumbnail cache, adaptive date-grouped justified gallery, list view, and connected folders manager.
- [x] **Phase 4 — Organization**: Favorites, custom albums & smart collections, format filters, album/camera search, GPS Places grouping, custom context menus, safe file operations (rename, Recycle Bin delete, Reveal in Explorer), and debounced live folder watching (`notify`).
- [x] **Phase 5 — Advanced Features**: Non-destructive editor with SQLite recipes, undo/redo, crop & JPEG/PNG/WebP export, side-by-side synchronized compare overlay, exact SHA-256 + perceptual `dHash` duplicate detection, slideshow mode, and customizable keyboard shortcuts.
- [x] **Phase 6 — Optimization & Polish**: React ErrorBoundary, 4-slot adjacent image prefetch cache, seamless slideshow looping with animated progress bar, end-to-end Rust workflow integration test, and Windows production build.

## Running Locally

```powershell
npm.cmd install
npm.cmd run tauri dev
```

## Production Build & Installer

```powershell
npm.cmd run tauri build
```

## Checks

```powershell
npm.cmd run build
cd src-tauri && cargo test --lib
```
