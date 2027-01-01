# Image Format Support Matrix

Photos uses **magic-byte signature detection** (`src-tauri/src/image_engine/formats.rs`) and a modular decoder registry (`src-tauri/src/image_engine/decoder.rs`). Formats are never claimed as supported unless an active decoder is compiled and verified.

## Active (Pure-Rust Decoders — No External Native Toolchain Required)

| Format | Extensions | Engine | Notes |
| --- | --- | --- | --- |
| JPEG | `.jpg`, `.jpeg`, `.jpe` | `image-rs` (0.25) | EXIF orientation applied automatically |
| PNG / APNG | `.png`, `.apng` | `image-rs` (0.25) | Static frame decoding for APNG |
| GIF | `.gif` | `image-rs` (0.25) | First frame in Phase 2 |
| WebP | `.webp` | `image-rs` (0.25) | Lossy & lossless |
| BMP | `.bmp`, `.dib` | `image-rs` (0.25) | Standard uncompressed & RLE variants |
| TIFF | `.tif`, `.tiff` | `image-rs` (0.25) | EXIF orientation applied |
| QOI | `.qoi` | `image-rs` (0.25) | Quite OK Image format |
| ICO | `.ico` | `image-rs` (0.25) | Windows icon container |
| TGA | `.tga`, `.targa` | `image-rs` (0.25) | Headerless fallback by extension |
| DDS | `.dds` | `image-rs` (0.25) | DirectDraw Surface |
| Radiance HDR | `.hdr`, `.pic` | `image-rs` (0.25) | High dynamic range |
| OpenEXR | `.exr` | `image-rs` (0.25) | Professional linear HDR |
| PNM | `.pnm`, `.pbm`, `.pgm`, `.ppm` | `image-rs` (0.25) | Portable Anymap family |
| SVG | `.svg`, `.svgz` | `resvg` (0.45) | Vector rasterization on demand |

## Recognized (Requires External Codec / Planned)

These signatures are detected accurately and reported cleanly in the viewer with an explanation instead of crashing or showing broken pixels:

| Format | Extensions | Dependency / Restriction |
| --- | --- | --- |
| AVIF | `.avif` | Requires `libdav1d` + CMake toolchain |
| HEIC / HEIF | `.heic`, `.heif`, `.hif` | Requires `libheif` / platform codec (HEVC licensing) |
| JPEG XL | `.jxl` | Planned pure-Rust `jxl-oxide` integration |
| PSD | `.psd` | Planned dedicated compositor |
| CUR | `.cur` | Planned Windows cursor variant |
| Camera RAW (`CR2`, `CR3`, `NEF`, `NRW`, `ARW`, `DNG`, `RAF`, `ORF`, `RW2`, `PEF`) | various | Requires `LibRaw` or `rawler` integration |
| EPS | `.eps` | Requires external PostScript interpreter (e.g. Ghostscript) |
