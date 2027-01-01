# PHOTOTS
## Build a World-Class, Advanced Desktop Photo Viewer

You are a principal software architect, senior Rust engineer, senior React engineer, image-processing specialist, and world-class product designer.

Your task is to design and build a complete, production-quality desktop photo viewer application called **Photots**.

This is a serious desktop software project, not a demo, prototype, website, or generic dashboard.

Build an extremely fast, feature-rich, reliable, beautiful, and extensible image-viewing application that can compete with professional desktop photo management software.

The application must have its own recognizable visual identity.

---

# 1. PRODUCT VISION

Product name: Photots

Product category: Advanced Desktop Photo Viewer and Image Library Manager.

Primary objective:

Create a universal image viewer that allows users to browse, organize, view, inspect, manage, and edit images of practically any supported format.

The application should be:

- Extremely fast.
- Visually minimal.
- Feature-rich.
- Resource-efficient.
- Highly customizable.
- Keyboard-friendly.
- Reliable with massive image collections.
- Designed for professional and everyday users.

The UI should never feel complicated despite the application's advanced capabilities.

The philosophy is:

**Maximum capability. Minimum interface.**

---

# 2. VISUAL DESIGN — FOLLOW THE PROVIDED REFERENCE

Use the provided Photots UI reference image as the primary design direction.

Do not redesign it into a conventional dashboard.

The reference establishes the following visual identity:

### Overall appearance

- Warm off-white background.
- Minimal monochromatic interface.
- Dark, understated typography.
- Very subtle borders.
- Restrained rounded corners.
- Clean image presentation.
- Large photography area.
- Elegant spacing.
- Minimal visual noise.
- Sophisticated desktop application appearance.

### Application window

Create a desktop application with:

- Custom application title area.
- Photots branding in the upper-left corner.
- Native window controls.
- Minimal navigation rail.
- Large gallery workspace.
- Carefully aligned toolbar.

The application should feel like a carefully engineered native desktop product.

### Sidebar

Follow the reference's narrow navigation rail.

Include custom-designed navigation symbols for:

- All Photos.
- Favorites.
- Albums.
- People.
- Places.
- Folders.
- Settings.

Use custom inline SVG icons.

Do not use Lucide, Font Awesome, Material Icons, Heroicons, or any icon library.

Icons must have consistent stroke weight, proportions, and visual language.

### Main gallery

The gallery is the primary focus.

Include:

- All Photos heading.
- Total image count.
- Search field.
- Grid/list view selector.
- Sorting controls.
- Filtering controls.
- Import button.

Images should be displayed in a beautiful adaptive grid.

Use different image aspect ratios while maintaining a visually balanced layout.

Group images by date:

- Today.
- Yesterday.
- Earlier dates.
- Months and years.

Images should have minimal corner rounding and precise spacing.

Avoid excessive cards, borders, labels, and decorative UI.

### Interaction aesthetics

- Subtle hover transitions.
- Elegant selection indicators.
- Smooth image transitions.
- Custom context menus.
- Carefully designed tooltips.
- No unnecessary animation.
- No distracting visual effects.

### Themes

Implement two complete themes:

1. Light: warm off-white and charcoal.
2. Dark: deep charcoal and soft neutral text.

Both must preserve the same visual identity.

---

# 3. TECHNOLOGY STACK

Use the following architecture.

## Desktop framework

Tauri 2.

## Frontend

- React.
- TypeScript.
- Vite.
- Custom CSS.
- CSS variables for theming.
- Custom inline SVG icons.

## Backend

Rust.

## Image processing

Use a modular image decoding architecture incorporating suitable libraries such as:

- libvips.
- image-rs.
- Format-specific RAW decoders.
- Dedicated HEIF/HEIC and AVIF decoders.
- Dedicated SVG rendering support.
- Appropriate platform codecs where necessary.

## GPU rendering

Use wgpu/WebGPU where appropriate for accelerated image rendering.

## Database

SQLite.

## Metadata

Use ExifTool or an appropriate Rust metadata implementation.

## Architecture

Separate the application into logical frontend and backend modules.

Do not put the entire production application into one React file.

Maintain clean separation between:

- UI.
- Application state.
- Image library.
- Image decoding.
- Rendering.
- File operations.
- Metadata.
- Database.
- Settings.
- Background jobs.

---

# 4. UNIVERSAL IMAGE FORMAT SUPPORT

One of the most important objectives is broad image format compatibility.

Build a modular format detection and decoding system.

Support the following formats wherever compatible decoders are available.

### Standard formats

- JPG.
- JPEG.
- PNG.
- BMP.
- GIF.
- WebP.
- TIFF.
- TIF.

### Modern formats

- AVIF.
- HEIC.
- HEIF.
- JPEG XL.
- JXL.
- APNG.
- QOI.

### Professional formats

- PSD.
- EXR.
- HDR.
- ICO.
- CUR.
- TGA.
- DDS.

### Camera RAW formats

- CR2.
- CR3.
- NEF.
- NRW.
- ARW.
- DNG.
- RAF.
- ORF.
- RW2.
- PEF.

### Vector formats

- SVG.
- EPS where an appropriate rendering engine is available.

### Requirements

- Automatically detect file formats.
- Detect actual file content instead of trusting extensions.
- Support embedded thumbnails where available.
- Display unsupported formats gracefully.
- Show useful decoding errors.
- Handle corrupt files safely.
- Handle large images without crashing.
- Maintain a modular decoder registry.
- Allow additional decoders to be integrated later.

Do not falsely claim support for formats that cannot actually be decoded.

Document any dependencies, licensing restrictions, and unsupported variants.

---

# 5. IMAGE VIEWING ENGINE

Build a professional image viewer.

This is the core of Photots.

### Viewing controls

- Zoom in.
- Zoom out.
- Fit to window.
- Fit to width.
- Fit to height.
- Actual size / 100%.
- Free zoom.
- Smooth zooming.
- Mouse-wheel zoom.
- Click-and-drag panning.
- Double-click zoom.
- Image rotation.
- Horizontal flip.
- Vertical flip.
- Previous image.
- Next image.
- Fullscreen mode.

### Rendering requirements

- High-quality interpolation.
- Correct aspect ratio.
- Proper image orientation.
- EXIF orientation handling.
- Color profile handling.
- ICC color management.
- Efficient memory management.
- Progressive rendering when beneficial.
- Large image support.
- GPU acceleration where beneficial.

### Image navigation

Allow users to navigate through images using:

- Arrow keys.
- Mouse wheel.
- Keyboard shortcuts.
- On-screen navigation controls.

Transitions should be fast and subtle.

---

# 6. ADVANCED GALLERY ENGINE

Build a powerful gallery browsing system.

Features:

- Adaptive thumbnail grid.
- Adjustable thumbnail sizes.
- Multiple layout modes.
- Masonry-style layout where appropriate.
- Compact grid.
- Detailed list view.
- Sorting by filename.
- Sorting by date.
- Sorting by file size.
- Sorting by resolution.
- Sorting by format.
- Filtering by file type.
- Filtering by date.
- Filtering by dimensions.
- Favorites filtering.
- Search filtering.

### Performance

The gallery must handle tens of thousands of images.

Implement:

- Virtualized scrolling.
- Lazy thumbnail loading.
- Thumbnail caching.
- Background indexing.
- Incremental loading.
- Memory-aware caching.
- Efficient database queries.
- Background task prioritization.

Never decode every full-resolution image just to display a gallery.

Generate and cache optimized thumbnails.

---

# 7. IMAGE INFORMATION AND METADATA

Create a detailed image information system.

Provide a toggleable information panel in the image viewer.

Display:

### File information

- Filename.
- Full path.
- File extension.
- MIME type.
- File size.
- Image dimensions.
- Resolution.
- Color depth.
- Color space.

### Metadata

- Date created.
- Date modified.
- Camera manufacturer.
- Camera model.
- Lens information.
- ISO.
- Aperture.
- Shutter speed.
- Focal length.
- GPS coordinates where available.

### Histogram

Provide an optional RGB histogram panel.

### Metadata editing

Where supported, allow users to edit metadata safely.

Always preserve the original file unless the user explicitly requests an operation that modifies it.

---

# 8. FILE MANAGEMENT

Implement practical file management functionality.

- Import images.
- Open individual images.
- Open folders.
- Add folders to library.
- Remove folders from library.
- Copy images.
- Move images.
- Rename images.
- Delete images.
- Reveal image in file manager.
- Copy image path.
- Copy image.
- Drag-and-drop import.
- Clipboard support.
- Multi-file selection.
- Batch operations.

### Safety

- Confirm destructive actions.
- Support undo where practical.
- Avoid accidental overwriting.
- Handle file permission errors.
- Handle missing files.
- Handle disconnected drives.
- Keep the library database synchronized with filesystem changes.

---

# 9. ALBUMS AND ORGANIZATION

Create an advanced organization system.

### Albums

- Create album.
- Rename album.
- Delete album.
- Add images to album.
- Remove images from album.
- Custom album covers.
- Smart albums.

### Favorites

Allow users to mark images as favorites.

### Other collections

- Recently Added.
- Recently Viewed.
- Recently Modified.
- Screenshots.
- Videos if supported by the viewing subsystem.
- RAW images.
- Large images.
- Custom collections.

### Folder monitoring

Allow users to monitor selected folders.

Detect:

- New files.
- Deleted files.
- Renamed files.
- Modified files.

Use efficient filesystem monitoring with periodic reconciliation.

---

# 10. SEARCH ENGINE

Build a fast local search system.

Search across:

- Filename.
- File extension.
- Folder name.
- Album.
- Date.
- Dimensions.
- Metadata.
- Camera model.
- Image properties.

Provide:

- Instant search suggestions.
- Search history.
- Search filters.
- Search shortcuts.
- Clear search functionality.

Search must work locally without requiring an internet connection.

---

# 11. ADVANCED IMAGE EDITING

Implement a non-destructive editing subsystem.

Initially support:

- Crop.
- Rotate.
- Flip.
- Brightness.
- Contrast.
- Saturation.
- Exposure.
- Temperature.
- Tint.
- Sharpness.
- Basic color adjustments.

Provide a clean editing interface that matches Photots' visual identity.

Keep editing controls hidden until the user requests them.

### Non-destructive editing

Store editing instructions separately.

Preserve the original image.

Allow users to:

- Undo.
- Redo.
- Reset adjustments.
- Preview changes.
- Export edited images.

Support exporting to common image formats with appropriate quality controls.

---

# 12. IMAGE COMPARISON

Build an image comparison mode.

Allow users to:

- Open two images side by side.
- Synchronize zoom.
- Synchronize panning.
- Compare resolution.
- Compare metadata.
- Compare file sizes.

Provide a clean interface without unnecessary decoration.

---

# 13. DUPLICATE DETECTION

Implement duplicate detection.

Support:

- Exact duplicate detection using file hashes.
- Similar-image detection using perceptual hashes.
- Duplicate grouping.
- Comparison of file sizes and resolutions.

Never automatically delete duplicates.

Require explicit user confirmation.

---

# 14. KEYBOARD SHORTCUTS

Implement comprehensive keyboard shortcuts.

Examples:

- Arrow Left: Previous image.
- Arrow Right: Next image.
- Space: Toggle slideshow.
- F: Toggle fullscreen.
- +: Zoom in.
- -: Zoom out.
- 0: Fit image.
- 1: Actual size.
- R: Rotate.
- Delete: Delete selected image.
- Ctrl+A: Select all.
- Ctrl+F: Search.
- Escape: Close viewer or dismiss current overlay.

Build a customizable keyboard shortcuts settings page.

Avoid shortcut conflicts with text input fields.

---

# 15. SLIDESHOW

Create a slideshow mode.

Features:

- Automatic image progression.
- Adjustable interval.
- Play and pause.
- Previous and next.
- Fullscreen slideshow.
- Randomized order.
- Loop.
- Optional transitions.

The slideshow should prioritize image quality and distraction-free viewing.

---

# 16. SETTINGS

Create a comprehensive settings section.

### General

- Startup behavior.
- Default viewing mode.
- Default folder.
- File associations where supported.

### Appearance

- Light theme.
- Dark theme.
- System theme.
- Gallery thumbnail size.
- UI density.
- Animation preferences.

### Performance

- Thumbnail cache size.
- Background indexing.
- Hardware acceleration.
- Memory usage preferences.

### Image handling

- Default zoom behavior.
- Default image sorting.
- RAW preview behavior.
- Color management.

### Shortcuts

- View shortcuts.
- Customize shortcuts.
- Reset shortcuts.

### About

- Photots version.
- Application information.
- License information.
- Open-source dependencies.

All settings must persist between application launches.

---

# 17. DATABASE AND LIBRARY ARCHITECTURE

Use SQLite for persistent application data.

Store:

- Indexed files.
- File metadata.
- Thumbnail references.
- Albums.
- Favorites.
- Recent history.
- User settings.
- Search information.
- Editing instructions.
- Duplicate detection data.

Requirements:

- Proper database schema.
- Index frequently queried fields.
- Database migrations.
- Transaction safety.
- Recovery from interrupted operations.
- Efficient queries.
- Avoid storing full-resolution images in SQLite.

The original image files should remain in their original locations unless the user explicitly chooses otherwise.

---

# 18. PERFORMANCE REQUIREMENTS

Performance is a first-class feature.

Optimize for:

- Fast application startup.
- Fast folder scanning.
- Smooth scrolling.
- Fast thumbnail generation.
- Instant image navigation where cached.
- Low idle CPU consumption.
- Controlled memory usage.
- Efficient background processing.

Use:

- Virtualization.
- Asynchronous processing.
- Worker threads.
- Thumbnail caching.
- Decode caching.
- Lazy loading.
- Intelligent prefetching.
- Background indexing.
- Cancellation of obsolete operations.

Do not block the UI thread with image processing.

Handle thousands of files without making the interface unresponsive.

---

# 19. RELIABILITY AND SECURITY

Build a reliable application.

Requirements:

- Validate filesystem paths.
- Restrict filesystem access appropriately.
- Avoid unsafe shell execution.
- Handle malformed image files.
- Handle decoder failures.
- Prevent UI crashes from backend errors.
- Use safe Rust practices.
- Apply appropriate Tauri permissions.
- Use atomic file operations where appropriate.
- Protect the database against corruption.
- Avoid silently overwriting user files.

Provide clear error messages.

---

# 20. CUSTOM UI IMPLEMENTATION RULES

This section is mandatory.

Do not use:

- Lucide.
- Font Awesome.
- Heroicons.
- Material UI.
- Shadcn.
- Bootstrap.
- Generic UI component libraries.
- Generic dashboard templates.

Build custom UI elements.

Use inline SVG and custom CSS for all icons and controls.

Create a consistent design system with:

- Typography tokens.
- Spacing tokens.
- Color tokens.
- Border tokens.
- Radius tokens.
- Animation tokens.
- Component interaction states.

Every interface element should look like it belongs to Photots.

Follow the provided visual reference closely.

Do not introduce arbitrary visual styles.

The UI should be minimal even when the application has hundreds of features.

---

# 21. APPLICATION STRUCTURE

Use a maintainable project structure similar to:

photots/
  src/
    app/
    components/
    features/
      gallery/
      viewer/
      albums/
      favorites/
      search/
      editor/
      comparison/
      settings/
      metadata/
    hooks/
    services/
    stores/
    styles/
    types/
    utils/

  src-tauri/
    src/
      commands/
      database/
      image_engine/
      filesystem/
      metadata/
      thumbnails/
      search/
      settings/
      services/

    capabilities/
    migrations/

Use appropriate modules and abstractions.

Do not put the whole application into App.tsx.

---

# 22. DEVELOPMENT METHODOLOGY

Build the project in clearly defined phases.

### Phase 1 — Foundation

- Set up Tauri.
- Set up React and TypeScript.
- Configure Rust backend.
- Establish the visual design system.
- Implement the application shell.
- Implement themes.

### Phase 2 — Image engine

- Build format detection.
- Integrate image decoders.
- Implement image rendering.
- Implement zoom and navigation.
- Implement metadata extraction.

### Phase 3 — Library

- Implement folder importing.
- Build indexing.
- Build thumbnail generation.
- Implement SQLite storage.
- Implement gallery virtualization.

### Phase 4 — Organization

- Albums.
- Favorites.
- Search.
- Filtering.
- Sorting.
- Folder monitoring.

### Phase 5 — Advanced features

- Editing.
- Comparison.
- Duplicate detection.
- Slideshow.
- Advanced metadata.

### Phase 6 — Optimization

- Performance profiling.
- Memory optimization.
- Error handling.
- Testing.
- Packaging.
- Final UI refinement.

Do not move forward with broken foundations.

Every phase must be testable.

---

# 23. TESTING

Implement appropriate tests.

### Backend tests

- Image format detection.
- Image decoding.
- Metadata extraction.
- Thumbnail generation.
- Database operations.
- File operations.
- Error handling.

### Frontend tests

- Gallery navigation.
- Search.
- Selection.
- Viewer controls.
- Theme switching.
- Settings persistence.

### Integration tests

Test the complete workflow:

1. Launch Photots.
2. Import a folder.
3. Index its images.
4. Generate thumbnails.
5. Open an image.
6. Navigate between images.
7. Zoom and rotate.
8. Mark an image as favorite.
9. Create an album.
10. Search for an image.
11. Restart the application.
12. Verify that the library and settings persist.

---

# 24. FINAL PRODUCT QUALITY

The final application should feel like a professional, finished desktop product.

It must not feel like an AI-generated prototype.

Prioritize:

1. Reliability.
2. Performance.
3. Image compatibility.
4. Image quality.
5. User experience.
6. Visual consistency.
7. Maintainability.

Do not create fake functionality.

Do not use placeholder buttons for unfinished features.

Do not claim a format is supported until its decoder works.

Do not sacrifice performance for unnecessary animations.

Do not sacrifice usability for minimalism.

---

# 25. FINAL INSTRUCTION

Build Photots as a real, complete, extensible desktop photo viewer.

Use the provided visual reference as the foundation for its visual identity.

Preserve its minimal, warm, image-first appearance.

Build a sophisticated backend that can support advanced features without making the frontend complicated.

Start by examining the existing project, establishing the architecture, and implementing the first working phase.

Create the actual source code, configure dependencies, run the application, test it, identify errors, and fix them.

Do not stop after generating a project plan or UI mockup.

Do not merely describe what needs to be implemented.

Actually implement the application incrementally.

The ultimate goal is to make **Photots a premium, extremely capable, fast, universal desktop image viewer with a beautiful and distinctive interface.**