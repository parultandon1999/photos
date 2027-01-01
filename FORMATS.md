# Image Format Support Matrix

Photos uses **magic-byte signature detection** (`src-tauri/src/image_engine/formats.rs`) and a modular decoder registry (`src-tauri/src/image_engine/decoder.rs`).

## Active Decoders

| Format | Extensions | Engine | Notes |
| --- | --- | --- | --- |
| JPEG | `.jpg`, `.jpeg`, `.jpe` | `image-rs` (0.25) | EXIF orientation applied automatically |
| PNG / APNG | `.png`, `.apng` | `image-rs` (0.25) | Static frame decoding for APNG |
| GIF | `.gif` | `image-rs` (0.25) | First frame |
| WebP | `.webp` | `image-rs` (0.25) | Lossy & lossless |
| BMP | `.bmp`, `.dib` | `image-rs` (0.25) | Uncompressed & RLE |
| TIFF | `.tif`, `.tiff` | `image-rs` (0.25) | EXIF orientation applied |
| QOI | `.qoi` | `image-rs` (0.25) | Quite OK Image format |
| ICO | `.ico` | `image-rs` (0.25) | Windows icon container |
| CUR | `.cur` | Windows WIC | Windows cursor files |
| TGA | `.tga`, `.targa` | `image-rs` (0.25) | Headerless fallback by extension |
| DDS | `.dds` | `image-rs` (0.25) | DirectDraw Surface |
| Radiance HDR | `.hdr`, `.pic` | `image-rs` (0.25) | High dynamic range |
| OpenEXR | `.exr` | `image-rs` (0.25) | Linear HDR |
| PNM | `.pnm`, `.pbm`, `.pgm`, `.ppm` | `image-rs` (0.25) | Portable Anymap family |
| SVG | `.svg`, `.svgz` | `resvg` (0.45) | Pure-Rust vector rasterization |
| **JPEG XL** | `.jxl` | **`jxl-oxide` (0.12)** | **Pure-Rust native decoder** |
| **HEIC / HEIF** | `.heic`, `.heif`, `.hif` | **Windows WIC** | Uses Microsoft HEIF Image Extension (built into most Win 11 PCs) |
| **AVIF** | `.avif` | **Windows WIC** | Uses Microsoft AV1 Video Extension |
| **Camera RAW** | `.cr2`, `.cr3`, `.nef`, `.nrw`, `.arw`, `.dng`, `.raf`, `.orf`, `.rw2`, `.pef` | **Windows WIC + Embedded JPEG Preview** | Uses Microsoft Raw Image Extension when installed; falls back to pure-Rust embedded JPEG preview extraction (`raw_preview.rs`) |
| **Video** | `.mp4`, `.m4v`, `.mov`, `.webm`, `.mkv`, `.avi` | **WebView2 Native + Windows Shell Thumbnails** | Range-streamed playback via Tauri `assetProtocol` + poster frames via `IShellItemImageFactory` |

## Recognized (Requires External Tool)

| Format | Extensions | Reason |
| --- | --- | --- |
| PSD | `.psd` | Dedicated layer compositor planned |
| EPS | `.eps` | Requires external PostScript interpreter (e.g. Ghostscript) |
