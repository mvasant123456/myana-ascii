# KUNAL — ASCII

**Turning Pixels Into Personality.**

Created by **Kunal Sengar**

KUNAL — ASCII is an interactive animated ASCII portrait experience built with HTML5, CSS3, Vanilla JavaScript, and the HTML5 Canvas API. It transforms ordinary photographs into expressive, living typographic portraits—complete with a decoding reveal, natural breathing, automatic blinking, cursor-following gaze, strand-by-strand hair movement, interactive ripples, and local PNG export—running entirely inside your browser with zero external dependencies.

---

## Preview

> **Built-in Live Preview:** When opened without an embedded photograph, KUNAL — ASCII automatically renders a procedural studio portrait on the live `<canvas>` stage so you can test the decoding reveal, eye tracking, breathing, hair physics, and animation controls immediately.

No static screenshot or GIF files are currently tracked in the repository. Once you capture screenshots or screen recordings from the workspace (for example via the **Export PNG** button or `S` shortcut), you can store them in a dedicated `docs/` directory (un-ignored in `.gitignore`) and link them here.

---

## Overview

Digital ASCII art is typically static. **KUNAL — ASCII** treats character grids as a kinetic, reactive medium:

1. **Pixel-to-Glyph Luminance Engine:** Downsamples a photograph onto a grid sized to your viewport, boosts local contrast so fine facial details stand out, flood-fills plain light or transparent backgrounds away, and feathers edges seamlessly into a drifting ASCII atmosphere.
2. **Living Facial & Hair Motion:** Calibrated eye coordinates isolate pupils and eyelids for smooth blinking and pointer-guided gaze, while dark hair outside the face oval splits into independent strands and fine flyaway wisps (`-`, `/`, `|`, `\`, `~`) that respond to wind direction.
3. **Interactive Lighting & Physics:** Moving the pointer casts a subtle radial spotlight and rolling character ripples; clicking or tapping sends expanding shockwave rings across the portrait.

---

## Features

All features listed below are verified directly in the codebase:

- **Animated ASCII Portrait Generation:** Converts local photos into color-sampled ASCII characters (`"  .:-~=+*?!7%8@0"`) with local contrast enhancement, percentile tone stretching, and soft edge feathering.
- **Photograph Processing & Background Removal:** Automatically removes transparent backgrounds and border-connected near-white backdrops via flood-fill, plus 4×4 subsampled flyaway hair detection.
- **Decoding Reveal & Camera Pull-Back:** Launches with a camera pull-back from the eyes and a face-outward character scramble (`SCRAMBLE`) settling into the final portrait.
- **Eye Tracking & Automatic Blinking:** Pupils shift dynamically toward your cursor (or wander subtly when idle) and eyelids close naturally with periodic single and double blinks.
- **Breathing Motion:** Lower body/shoulder regions gently rise, widen, and sway at ~12 breaths per minute.
- **Strand-Based Hair & Wind Animation:** Splits hair into curved strands with randomized phase/speed, directional gusts (`settings.wind`), and animated flyaway strands.
- **Mouse Spotlight & Ripples:** Smooth pointer presence drives a soft radial spotlight, subtle concentric ripples around the cursor, and expanding click/tap shockwaves.
- **Atmospheric Backdrop & Cinematic Post-Effects:** Drifting background ASCII waves, a diagonal light beam, 90 floating dust motes, multi-pass character glow/bloom (Dark mode), vignette, and subtle film grain.
- **Live Animation Controls Panel:** Real-time sliders and toggles for Breathing Intensity, Hair Movement, Wind Intensity, Character Density, ASCII Brightness, Glow Intensity, Eye Tracking, and Background Animation.
- **Eye & Chin Calibration (`C`):** Interactive 3-click setup (`left eye`, `right eye`, `chin`) that updates settings immediately and formats copyable coordinates.
- **Debug Geometry Overlay (`D`):** Overlays the source image with green calibration shapes for face, eyes, body, hand, and fingers.
- **Theme Switching (`T`):** Switches between **Dark** (`#050505`) and **Paper** (`#f2f2f2`) ink modes, persisted via `localStorage`.
- **PNG Export (`S`):** Exports the rendered ASCII canvas frame cleanly as `kunal-ascii-portrait.png` without UI overlays.
- **Keyboard Shortcuts & Reduced Motion Support:** Full keyboard control and automatic motion scaling when `prefers-reduced-motion: reduce` is enabled.

---

## Technologies Used

- **HTML5:** Semantic document structure, `<canvas>`, and `<input type="file">`.
- **CSS3:** Responsive layout, CSS custom properties for Dark/Paper theming, `backdrop-filter`, and `prefers-reduced-motion` queries.
- **Vanilla JavaScript (ES6+):** Self-contained rendering, physics, and UI state management with zero frameworks or npm packages.
- **Canvas API:** Offscreen pixel sampling (`getImageData`), 2D glyph rendering, radial gradients, bloom compositing, and PNG export (`toDataURL`).
- **Browser File API:** Client-side image reading via `FileReader` and HTML5 Drag & Drop.
- **`requestAnimationFrame`:** Smooth frame-by-frame animation loop.
- **Node.js *(optional CLI utility only)*:** Used solely by `tools/embed-photo.js` if you want to embed a permanent portrait locally.

---

## Project Architecture

| File | Responsibility |
|---|---|
| `index.html` | Document metadata, loading overlay, `<canvas id="portrait">`, Welcome landing view, Workspace dock, Engine Controls panel, About panel, and Footer. |
| `style.css` | Monochrome `#050505` / `#101010` visual system, Paper theme tokens, slide-over panels, glassmorphic HUD bars, and responsive tablet/mobile rules. |
| `animated-ascii.js` | Core ASCII conversion engine, background flood-fill, flyaway detection, animation loop, mouse/ripple physics, procedural preview portrait, live control bindings, calibration, debug overlay, and PNG export. |
| `portrait.js` | Default `window.PORTRAIT_SETTINGS` template (`eyes`, `face`, `wind`, `body`, `hand`, `fingers`) and empty `window.PORTRAIT_SRC` placeholder. |
| `tools/embed-photo.js` | Optional Node.js CLI script that reads a local photo and writes a gitignored `my-portrait.js` embedding the image as base64 alongside your settings. |
| `.gitignore` | Keeps `my-portrait.js` and local photograph files out of version control. |

---

## Installation and Setup

### 1. Clone the repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd Kunal-ASCII
```

### 2. Run a local server (Recommended)

Use Python's built-in HTTP server:

```bash
python3 -m http.server 8000
```

Then visit:

```text
http://localhost:8000
```

### 3. Opening `index.html` directly

Yes — opening `index.html` directly in your browser (`file://`) is supported. You can explore the built-in preview portrait, choose a photo via **Create Your Portrait** / **Upload Photo**, or drag and drop an image directly onto the page.

> **Note on permanent local portraits:** Browsers restrict reading pixels from external local image paths over `file://`. If you want `index.html` to open straight to your own permanent portrait when double-clicked, use `node tools/embed-photo.js <your-photo.jpg>` to embed it into `my-portrait.js`.

---

## How to Use

1. **Select a Photograph:** On the welcome screen, click **Create Your Portrait** (or click **Upload** in the workspace toolbar) and select a portrait image from your device.
2. **Drag & Drop:** Drag any image file anywhere onto the browser window to replace the active portrait immediately.
3. **Explore Without Uploading:** Click **Explore Experience** on the welcome screen to interact with the built-in procedural studio portrait preview.
4. **Interact with the Portrait:**
   - Move your cursor or drag on touchscreens to steer the eyes and cast a soft spotlight with subtle ripples.
   - Click or tap anywhere on the portrait to trigger expanding character ripples.
   - Open **Controls / Tune** to adjust breathing, hair movement, wind intensity, character density, brightness, glow, eye tracking, and background animation in real time.
5. **Calibrate Facial Positions (`C`):**
   - Press `C` (or click **Calibrate**).
   - Click the center of the eye on the **left** of the screen, the center of the eye on the **right**, and the **bottom of the chin**.
   - Blinking and eye-tracking align automatically, and the generated `eyes` / `face` block is displayed (and copied to clipboard when permitted) so you can paste it into `my-portrait.js` or `portrait.js`.
   - Press `D` to verify the green calibration ellipses over the source photograph.
6. **Export PNG (`S`):** Press `S` or click **Export PNG** to download the current canvas frame as `kunal-ascii-portrait.png`.

---

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `C` | Configure eyes and chin |
| `D` | Toggle debug mode |
| `T` | Switch theme |
| `S` | Save portrait as PNG |
| `R` | Replay animation |
| `ESC` | Cancel calibration (or close active panel) |

*(Shortcuts automatically ignore modifier combinations like `Ctrl+S` / `Cmd+R` so native browser shortcuts continue working.)*

---

## Customization

### Live Engine Controls
Use the **Animation Controls** drawer in the workspace to tune:
- **Breathing Intensity** (`0%–200%`)
- **Hair Movement** (`0%–200%`)
- **Wind Intensity** (`0%–250%`)
- **Character Density** (`60%–150%`)
- **ASCII Brightness** (`60%–150%`)
- **Glow Intensity** (`0%–200%`)
- **Eye Tracking** (`On / Off`)
- **Background Animation** (`On / Off`)

### Portrait Configuration (`portrait.js` / `my-portrait.js`)
Normalized `[0..1]` coordinates let you refine:
- `eyes`: Center `(x, y)` and bounding `(w, h)` for each eye.
- `face`: Face oval used to separate skin from hair outside the oval.
- `wind`: Wind vector (`{ x: 1, y: -0.2 }`).
- `body`: Optional polygon array for dark clothing so shoulders breathe rather than blow like hair.
- `hand` & `fingers`: Optional polygon and polyline paths for finger glint and crease highlights.

### Engine Constants (`animated-ascii.js`)
Advanced users can customize top-level constants in `animated-ascii.js`:
- `CHAR_SIZE` (`9.5`): Base character cell height in pixels.
- `RAMP` (`"  .:-~=+*?!7%8@0"`): Light-to-dense character ramp.
- `BG_RAMP` (`" .,:;~-"`): Backdrop wave character palette.
- `REVEAL_SECONDS` (`3.4`): Opening reveal duration.

### Permanent Local Portrait (`tools/embed-photo.js`)
Requires [Node.js](https://nodejs.org/) (no external npm packages):

```bash
node tools/embed-photo.js path/to/photo.jpg
```

This creates `my-portrait.js`, preserving any existing `PORTRAIT_SETTINGS` from `my-portrait.js` or `portrait.js`.

---

## Privacy

- **100% Client-Side Processing:** Uploaded and dropped photographs are read locally via the browser `FileReader` API and rendered directly on an in-memory `<canvas>`. No photos leave your computer and no backend or analytics service exists.
- **Git Protection:** `my-portrait.js` and image extensions (`*.jpg`, `*.jpeg`, `*.png`, `*.webp`, `*.gif`, `*.heic`, `*.bmp`, `*.avif`) are listed in `.gitignore`. Do **not** remove `my-portrait.js` from `.gitignore` or commit generated portrait files if you want your personal photograph to remain private.

---

## Project Structure

```text
Kunal-ASCII/
├── .gitignore
├── LICENSE
├── README.md
├── index.html
├── style.css
├── animated-ascii.js
├── portrait.js
└── tools/
    └── embed-photo.js
```

---

## Browser Compatibility

Built with standard web platform APIs (`CanvasRenderingContext2D`, `ctx.filter`, `FileReader`, `PointerEvent`, `requestAnimationFrame`, and CSS `backdrop-filter`). Reasonably supported on modern versions of:

- Google Chrome / Chromium
- Microsoft Edge
- Mozilla Firefox
- Apple Safari (macOS & iOS)

Note: Dark-mode bloom relies on `CanvasRenderingContext2D.filter` (`blur(5px)`), whose exact GPU/software appearance can vary slightly across browser engines.

---

## Roadmap

The items below represent **planned future improvements** (not yet implemented):

- [ ] Automatic client-side face and eye landmark detection
- [ ] Advanced portrait customization (custom color grading, contrast curve, and framing controls)
- [ ] Curated animation presets (e.g., Calm Studio, Storm Wind, Minimal Print)
- [ ] High-resolution upscaled PNG and vector SVG export
- [ ] Selectable character palettes (block glyphs, katakana, binary, custom ramps)
- [ ] Further mobile calibration ergonomics (pinch-zoom assist and magnification loupe)

---

## Contributing

Contributions, refinements, and bug fixes are welcome:

1. Fork the repository and create a feature branch (`git checkout -b feat/your-improvement`).
2. Run locally with `python3 -m http.server 8000` and test desktop and mobile viewports.
3. Verify `git status` before committing to ensure no personal photographs or `my-portrait.js` are staged.
4. Open a Pull Request describing your changes clearly.

---

## License

Licensed under the **MIT License**. See [LICENSE](LICENSE) for full terms and copyright notice (`Copyright (c) 2026 Animated ASCII Portrait contributors`).

---

## Credits

**Created and personalized by Kunal Sengar.**

Built upon the MIT-licensed **Animated ASCII Portrait** engine, preserving its original open-source foundation and contributor attribution while extending it with the **KUNAL — ASCII** visual identity, workspace UX, live animation controls, procedural landing preview, and documentation.
