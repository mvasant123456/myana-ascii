/*
 * Myana — ASCII | Digital Portrait Experience
 * -------------------------------------------
 * Turns any photograph into animated ASCII characters on an HTML5 <canvas>:
 * a cinematic camera pull-back reveal, breathing, strand-by-strand swaying hair,
 * blinking eyes that follow your cursor, drifting ASCII backdrop with a beam
 * of light, film grain, cursor spotlight, and click ripples.
 *
 * Plain JavaScript, no frameworks, no build step, 100% local in-browser processing.
 * Personalized and extended by Kunal Sengar.
 * Based on Animated ASCII Portrait (MIT licensed).
 */
(() => {
  "use strict";

  // ---------- Settings you can tweak ----------
  // Light → dense. Plain keyboard characters, sorted by how much "ink" they use.
  const RAMP = "  .:-~=+*?!7%8@0";   // a space means "leave this spot black"
  const BG_RAMP = " .,:;~-";           // characters for the drifting backdrop
  const SCRAMBLE = "!<>-_\\/[]{}=+*^?#%@$&01";
  const FONT = "'Courier New', ui-monospace, Menlo, monospace";
  const CHAR_ASPECT = 0.6;             // monospace glyph width ÷ height
  const CHAR_SIZE = 9.5;               // character height in px: smaller = more detail
  const REVEAL_SECONDS = 3.4;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const canvas = document.getElementById("portrait");
  const ctx = canvas.getContext("2d");

  let settings = window.PORTRAIT_SETTINGS || {};
  let theme = localStorage.getItem("ascii-theme") || "dark"; // "dark" | "paper"
  let image = null;
  let cells = [];        // every visible character of the portrait
  let grid = [];         // grid[row][col] -> cell or null
  let eyes = [];
  let cols = 0, rows = 0, cellW = 0, cellH = 0, offsetX = 0, offsetY = 0;
  let stage = { x: 0, y: 0, w: 0, h: 0 };   // the scene area (the whole window)
  let bg = { cols: 0, rows: 0, w: 0, h: 0, skip: null };
  let mouseRadius = 180;
  let grain = null;
  let startTime = performance.now();
  let debug = false;
  let sourceKind = "sample"; // "sample" | "embedded" | "upload"
  let sourceLabel = "Sample Studio Portrait";

  // Live engine parameters exposed via the Animation Controls panel.
  const DEFAULT_CONTROLS = {
    breathingIntensity: 1.0,
    hairMovement: 1.0,
    windIntensity: 1.0,
    density: 1.0,
    brightness: 1.0,
    glowIntensity: 1.0,
    eyeTracking: true,
    bgAnimation: true,
  };
  const controls = Object.assign({}, DEFAULT_CONTROLS);

  // Mouse: raw position, a smoothed position that glides after it, and a 0..1
  // "presence" that fades in and out so the effect never pops.
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, active: false, presence: 0 };
  const gaze = { x: 0, y: 0 };
  const ripples = [];
  const dust = Array.from({ length: 90 }, () => ({
    x: Math.random(), y: Math.random(), s: 0.2 + Math.random() * 0.8, p: Math.random() * 6.28,
  }));

  // ---------- Helpers ----------
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const hash = (a, b, c = 0) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // Is point (x, y) inside the polygon [[x, y], ...]?
  const pointInPoly = (x, y, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };

  // ---------- Built-in procedural studio portrait for initial landing preview ----------
  const SAMPLE_SETTINGS = {
    eyes: [
      { x: 0.415, y: 0.39, w: 0.085, h: 0.044 },
      { x: 0.585, y: 0.39, w: 0.085, h: 0.044 },
    ],
    face: { x: 0.5, y: 0.448, w: 0.175, h: 0.2 },
    wind: { x: 1, y: -0.2 },
    body: [[[0.1, 0.7], [0.9, 0.7], [0.98, 1.0], [0.02, 1.0]]],
    hand: [],
    fingers: [],
  };

  function createSamplePortrait() {
    const W = 640, H = 800;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");

    // Clean studio backdrop so background removal and flyaway strands work naturally.
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, W, H);

    // Back hair silhouette
    g.fillStyle = "#141518";
    g.beginPath();
    g.moveTo(W * 0.24, H * 0.52);
    g.bezierCurveTo(W * 0.16, H * 0.30, W * 0.25, H * 0.10, W * 0.50, H * 0.09);
    g.bezierCurveTo(W * 0.76, H * 0.09, W * 0.86, H * 0.31, W * 0.78, H * 0.56);
    g.bezierCurveTo(W * 0.74, H * 0.67, W * 0.65, H * 0.71, W * 0.50, H * 0.70);
    g.bezierCurveTo(W * 0.34, H * 0.70, W * 0.26, H * 0.64, W * 0.24, H * 0.52);
    g.closePath();
    g.fill();

    // Subtle sheen on crown and left hair volume
    const hairGrad = g.createRadialGradient(W * 0.41, H * 0.20, 10, W * 0.45, H * 0.25, W * 0.32);
    hairGrad.addColorStop(0, "rgba(115, 118, 126, 0.55)");
    hairGrad.addColorStop(0.55, "rgba(42, 44, 50, 0.25)");
    hairGrad.addColorStop(1, "rgba(18, 19, 22, 0)");
    g.fillStyle = hairGrad;
    g.fill();

    // Sculpted shoulders & dark architectural collar
    const coatGrad = g.createLinearGradient(W * 0.15, H * 0.68, W * 0.85, H * 0.98);
    coatGrad.addColorStop(0, "#2b2d33");
    coatGrad.addColorStop(0.45, "#18191d");
    coatGrad.addColorStop(1, "#0e0f12");
    g.fillStyle = coatGrad;
    g.beginPath();
    g.moveTo(W * 0.04, H * 1.0);
    g.lineTo(W * 0.12, H * 0.81);
    g.bezierCurveTo(W * 0.18, H * 0.73, W * 0.32, H * 0.70, W * 0.50, H * 0.70);
    g.bezierCurveTo(W * 0.68, H * 0.70, W * 0.82, H * 0.73, W * 0.88, H * 0.81);
    g.lineTo(W * 0.96, H * 1.0);
    g.closePath();
    g.fill();

    // Subtle shoulder rim lighting
    g.strokeStyle = "rgba(185, 185, 192, 0.45)";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(W * 0.12, H * 0.81);
    g.bezierCurveTo(W * 0.19, H * 0.74, W * 0.31, H * 0.71, W * 0.41, H * 0.705);
    g.stroke();

    // Neck cylinder with chin shadow
    const neckGrad = g.createLinearGradient(W * 0.40, H * 0.57, W * 0.60, H * 0.72);
    neckGrad.addColorStop(0, "#76716c");
    neckGrad.addColorStop(0.35, "#b8b2ab");
    neckGrad.addColorStop(0.85, "#8b857f");
    neckGrad.addColorStop(1, "#4e4a47");
    g.fillStyle = neckGrad;
    g.beginPath();
    g.moveTo(W * 0.415, H * 0.57);
    g.lineTo(W * 0.585, H * 0.57);
    g.lineTo(W * 0.605, H * 0.74);
    g.bezierCurveTo(W * 0.55, H * 0.78, W * 0.45, H * 0.78, W * 0.395, H * 0.74);
    g.closePath();
    g.fill();

    // Chin shadow cast onto neck
    const chinShadow = g.createRadialGradient(W * 0.50, H * 0.60, 12, W * 0.50, H * 0.62, W * 0.12);
    chinShadow.addColorStop(0, "rgba(22, 20, 20, 0.72)");
    chinShadow.addColorStop(1, "rgba(22, 20, 20, 0)");
    g.fillStyle = chinShadow;
    g.fillRect(W * 0.36, H * 0.56, W * 0.28, H * 0.14);

    // Head / Face contour
    g.save();
    g.beginPath();
    g.moveTo(W * 0.50, H * 0.195);
    g.bezierCurveTo(W * 0.65, H * 0.195, W * 0.695, H * 0.31, W * 0.682, H * 0.44);
    g.bezierCurveTo(W * 0.67, H * 0.535, W * 0.585, H * 0.622, W * 0.50, H * 0.625);
    g.bezierCurveTo(W * 0.415, H * 0.622, W * 0.33, H * 0.535, W * 0.318, H * 0.44);
    g.bezierCurveTo(W * 0.305, H * 0.31, W * 0.35, H * 0.195, W * 0.50, H * 0.195);
    g.closePath();
    g.clip();

    // Base studio skin lighting (bright key light from upper-left)
    const skinBase = g.createRadialGradient(W * 0.43, H * 0.35, 18, W * 0.52, H * 0.44, W * 0.28);
    skinBase.addColorStop(0, "#f2eee9");
    skinBase.addColorStop(0.45, "#cbc4bc");
    skinBase.addColorStop(0.82, "#8f8882");
    skinBase.addColorStop(1, "#5c5753");
    g.fillStyle = skinBase;
    g.fillRect(W * 0.25, H * 0.18, W * 0.5, H * 0.48);

    // Cheekbone highlights
    const drawHighlight = (cx, cy, rx, ry, alpha) => {
      g.save();
      g.translate(cx, cy);
      g.scale(1, ry / rx);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, `rgba(252, 249, 245, ${alpha})`);
      gr.addColorStop(1, "rgba(252, 249, 245, 0)");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, rx, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };
    drawHighlight(W * 0.40, H * 0.445, 52, 34, 0.55);
    drawHighlight(W * 0.59, H * 0.448, 46, 30, 0.35);
    drawHighlight(W * 0.47, H * 0.295, 76, 36, 0.48);

    // Subtle eye socket shading
    const drawShadow = (cx, cy, rx, ry, alpha) => {
      g.save();
      g.translate(cx, cy);
      g.scale(1, ry / rx);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, `rgba(42, 39, 38, ${alpha})`);
      gr.addColorStop(1, "rgba(42, 39, 38, 0)");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, rx, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };
    drawShadow(W * 0.415, H * 0.388, 38, 22, 0.45);
    drawShadow(W * 0.585, H * 0.388, 38, 22, 0.52);

    // Nose bridge & tip shadow
    drawHighlight(W * 0.495, H * 0.435, 16, 48, 0.65);
    drawShadow(W * 0.515, H * 0.465, 18, 42, 0.28);
    drawShadow(W * 0.50, H * 0.503, 24, 10, 0.55);
    drawHighlight(W * 0.497, H * 0.488, 12, 9, 0.65);

    // Lips
    g.fillStyle = "#5b5553";
    g.beginPath();
    g.moveTo(W * 0.438, H * 0.545);
    g.quadraticCurveTo(W * 0.475, H * 0.530, W * 0.50, H * 0.538);
    g.quadraticCurveTo(W * 0.525, H * 0.530, W * 0.562, H * 0.545);
    g.quadraticCurveTo(W * 0.50, H * 0.551, W * 0.438, H * 0.545);
    g.fill();

    g.fillStyle = "#b5aea8";
    g.beginPath();
    g.moveTo(W * 0.444, H * 0.547);
    g.quadraticCurveTo(W * 0.50, H * 0.576, W * 0.556, H * 0.547);
    g.quadraticCurveTo(W * 0.50, H * 0.553, W * 0.444, H * 0.547);
    g.fill();

    g.strokeStyle = "#222021";
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(W * 0.436, H * 0.546);
    g.quadraticCurveTo(W * 0.50, H * 0.552, W * 0.564, H * 0.546);
    g.stroke();

    // Chin highlight
    drawHighlight(W * 0.50, H * 0.585, 24, 15, 0.45);

    // Eyebrows
    g.strokeStyle = "#19191d";
    g.lineCap = "round";
    g.lineWidth = 6.5;
    g.beginPath();
    g.moveTo(W * 0.358, H * 0.348);
    g.quadraticCurveTo(W * 0.415, H * 0.328, W * 0.464, H * 0.345);
    g.moveTo(W * 0.536, H * 0.345);
    g.quadraticCurveTo(W * 0.585, H * 0.328, W * 0.642, H * 0.348);
    g.stroke();

    // Expressive eyes aligned to SAMPLE_SETTINGS.eyes
    const drawEye = (cx, cy) => {
      const ew = W * 0.044, eh = H * 0.019;
      g.save();
      g.beginPath();
      g.moveTo(cx - ew, cy);
      g.quadraticCurveTo(cx, cy - eh * 1.15, cx + ew, cy);
      g.quadraticCurveTo(cx, cy + eh * 1.05, cx - ew, cy);
      g.closePath();
      g.fillStyle = "#f4f4f4";
      g.fill();
      g.clip();

      // Iris
      const ir = eh * 0.98;
      g.fillStyle = "#1d2229";
      g.beginPath();
      g.arc(cx, cy, ir, 0, Math.PI * 2);
      g.fill();

      // Pupil
      g.fillStyle = "#050505";
      g.beginPath();
      g.arc(cx, cy, ir * 0.54, 0, Math.PI * 2);
      g.fill();

      // Specular catchlight
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(cx - ir * 0.32, cy - ir * 0.32, ir * 0.24, 0, Math.PI * 2);
      g.fill();
      g.restore();

      // Upper lash line
      g.strokeStyle = "#0b0b0d";
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(cx - ew * 1.05, cy + 1);
      g.quadraticCurveTo(cx, cy - eh * 1.25, cx + ew * 1.05, cy + 1);
      g.stroke();
    };
    drawEye(W * 0.415, H * 0.39);
    drawEye(W * 0.585, H * 0.39);

    // Sweeping front hair lock over upper forehead
    g.fillStyle = "#15161a";
    g.beginPath();
    g.moveTo(W * 0.30, H * 0.34);
    g.bezierCurveTo(W * 0.33, H * 0.23, W * 0.46, H * 0.18, W * 0.62, H * 0.20);
    g.bezierCurveTo(W * 0.50, H * 0.235, W * 0.39, H * 0.26, W * 0.31, H * 0.38);
    g.closePath();
    g.fill();

    g.restore();

    // Fine flyaway hair wisps over the white backdrop for addFlyaways()
    g.strokeStyle = "#1b1c21";
    g.lineCap = "round";
    for (let i = 0; i < 32; i++) {
      const side = i % 3 === 0 ? -1 : 1;
      const sx = W * (side > 0 ? 0.72 + (i % 5) * 0.015 : 0.24 - (i % 4) * 0.01);
      const sy = H * (0.14 + (i / 32) * 0.48);
      const len = 26 + (i % 6) * 14;
      g.lineWidth = 1.2 + (i % 3) * 0.45;
      g.beginPath();
      g.moveTo(sx, sy);
      g.quadraticCurveTo(
        sx + side * len * 0.55,
        sy - 10 + (i % 5) * 5,
        sx + side * len,
        sy + 8 + (i % 4) * 9
      );
      g.stroke();
    }

    return c.toDataURL("image/png");
  }

  // ---------- Layout: the portrait framed inside the window ----------
  function build() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth, H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stage = { x: 0, y: 0, w: W, h: H };
    if (!image) return;

    // The scene fills the whole window: no bars or frame, the backdrop runs edge to edge.
    stage = { x: 0, y: 0, w: W, h: H };

    // Portrait fills the frame height and runs off the bottom edge, like a film close-up.
    const imgAspect = image.width / image.height;
    const portraitH = W >= H ? stage.h * (imgAspect > 1 ? 1.0 : 1.1) : Math.min(stage.h * 0.9, (stage.w * 0.96) / imgAspect);
    const effectiveCharSize = CHAR_SIZE / controls.density;
    const maxRows = Math.round(130 * Math.max(1, controls.density));
    rows = clamp(Math.round(portraitH / effectiveCharSize), 36, maxRows);
    cols = Math.round((rows * imgAspect) / CHAR_ASPECT);
    cellH = portraitH / rows; cellW = cellH * CHAR_ASPECT;
    offsetX = stage.x + (stage.w - cols * cellW) / 2;
    offsetY = W >= H ? stage.y + stage.h * 0.04 : stage.y + (stage.h - rows * cellH) / 2;
    mouseRadius = Math.max(100, stage.h * 0.16);

    // Shrink the photo to one pixel per character and read the pixels.
    const off = document.createElement("canvas");
    off.width = cols; off.height = rows;
    const octx = off.getContext("2d", { willReadFrequently: true });
    octx.imageSmoothingQuality = "high";
    octx.drawImage(image, 0, 0, cols, rows);
    const px = octx.getImageData(0, 0, cols, rows).data;
    const lumAt = (c, r) => {
      const j = (clamp(r, 0, rows - 1) * cols + clamp(c, 0, cols - 1)) * 4;
      return (0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2]) / 255;
    };
    const localMean = (c, r) => {
      let sum = 0, n = 0;
      for (let y = r - 2; y <= r + 2; y++) for (let x = c - 4; x <= c + 4; x++) { sum += lumAt(x, y); n++; }
      return sum / n;
    };

    // Background = transparent pixels, plus near-white pixels connected to the
    // photo's border (flood fill), so plain white backdrops disappear too.
    const isBackdrop = (c, r) => {
      const j = (r * cols + c) * 4;
      if (px[j + 3] < 200) return true;
      const sat = Math.max(px[j], px[j + 1], px[j + 2]) - Math.min(px[j], px[j + 1], px[j + 2]);
      return lumAt(c, r) > 0.8 && sat < 30;
    };
    const bgMask = new Uint8Array(cols * rows);
    const stack = [];
    for (let c = 0; c < cols; c++) stack.push(c, 0, c, rows - 1);
    for (let r = 0; r < rows; r++) stack.push(0, r, cols - 1, r);
    while (stack.length) {
      const r = stack.pop(), c = stack.pop();
      if (c < 0 || r < 0 || c >= cols || r >= rows || bgMask[r * cols + c] || !isBackdrop(c, r)) continue;
      bgMask[r * cols + c] = 1;
      stack.push(c + 1, r, c - 1, r, c, r + 1, c, r - 1);
    }
    const bgAt = (c, r) => c < 0 || r < 0 || c >= cols || r >= rows ? r < rows : bgMask[r * cols + c];

    const hand = settings.hand && settings.hand.length > 2 ? settings.hand : null;
    const fingers = (settings.fingers || []).map((line) => line.map(([x, y]) => [x * cols, y * rows]));
    // Distance from cell (c, r) to a finger line, plus position along it (0..1).
    const distToLine = (c, r, pts) => {
      let best = 1e9, bestU = 0, total = 0, run = 0;
      for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy, len = Math.sqrt(len2);
        const k = clamp(((c - ax) * dx + (r - ay) * dy) / len2, 0, 1);
        const d = Math.hypot((ax + dx * k - c) * CHAR_ASPECT, ay + dy * k - r);
        if (d < best) { best = d; bestU = (run + k * len) / total; }
        run += len;
      }
      return [best, bestU];
    };

    const face = settings.face || { x: 0.5, y: 0.35, w: 0.22, h: 0.28 };
    const fcx = face.x * cols, fcy = face.y * rows;
    cells = []; grid = Array.from({ length: rows }, () => new Array(cols).fill(null));

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = (r * cols + c) * 4;
        // Skip the background, and trim one cell off its edge to remove halos.
        if (bgAt(c, r) || bgAt(c - 1, r) || bgAt(c + 1, r) || bgAt(c, r - 1) || bgAt(c, r + 1)) continue;
        const R = px[i], G = px[i + 1], B = px[i + 2];
        // Brightness, with local contrast boosted so hair strands and features pop.
        const base = lumAt(c, r);
        const detail = base - localMean(c, r);
        const inHand = hand && pointInPoly(c / cols, r / rows, hand);
        const lum = clamp(base + detail * 1.6, 0, 1);

        const cell = { c, r, R, G, B, lum };
        // Face oval distance (1 = on the edge). Hair = darker cells outside the face.
        const fd = Math.hypot((c - fcx) / (face.w * cols), (r - fcy) / (face.h * rows));
        const onBody = (settings.body || []).some((poly) => pointInPoly(c / cols, r / rows, poly));
        cell.hair = fd > 1 && lum < 0.33 && !onBody ? clamp((fd - 1) * 1.4, 0, 1) * smooth(fcy - face.h * rows, rows * 0.7, r) : 0;
        cell.body = r / rows;   // 0 at the top → 1 at the bottom (used for breathing)
        // Reveal from the face outwards, with a little randomness.
        cell.delay = 0.4 + clamp(fd / 3.2, 0, 1) * (REVEAL_SECONDS - 1.2) + hash(c, r) * 0.6;
        cell.seed = hash(r, c, 7);
        if (inHand && fingers.length) {
          // Find the nearest finger line (distance in character heights) and how far along it we are.
          let d1 = 1e9, d2 = 1e9, best = -1, along = 0;
          fingers.forEach((line, fi) => {
            const [d, u] = distToLine(c, r, line);
            if (d < d1) { d2 = d1; d1 = d; best = fi; along = u; } else if (d < d2) d2 = d;
          });
          if (d1 < 2.2) {
            cell.finger = best;                 // which finger (0 = index)
            cell.along = along;                 // 0 at the knuckle → 1 at the tip
            cell.crease = d2 - d1 < 0.6;        // halfway between two fingers = the gap
            cell.core = d1 < 0.7;               // the middle of the finger
          }
        }
        if (cell.hair) {
          // Split hair into thin strands that follow the hair's gentle curve.
          // Every strand gets its own speed, swing and timing so they move independently.
          const strand = Math.floor((c + Math.sin(r * 0.08) * 2.5) / 1.5);
          cell.sPhase = hash(strand, 1) * 6.283;
          cell.sSpeed = 0.6 + hash(strand, 2) * 0.8;
          cell.strand = strand;
          cell.windSide = smooth(face.x - 0.05, face.x + 0.3, c / cols);   // 0 = sheltered side
        }
        cells.push(cell);
        grid[r][c] = cell;
      }
    }

    // Backdrop grid: bigger, faint characters. Skip spots hidden behind the portrait.
    bg.h = cellH * 2; bg.w = bg.h * CHAR_ASPECT;
    bg.cols = Math.ceil(stage.w / bg.w); bg.rows = Math.ceil(stage.h / bg.h);
    bg.skip = new Uint8Array(bg.cols * bg.rows);
    for (let r = 0; r < bg.rows; r++) for (let c = 0; c < bg.cols; c++) {
      const gc = Math.floor((stage.x + (c + 0.5) * bg.w - offsetX) / cellW);
      const gr = Math.floor((stage.y + (r + 0.5) * bg.h - offsetY) / cellH);
      if (grid[gr] && grid[gr][gc]) bg.skip[r * bg.cols + c] = 1;
    }

    // Stretch the tones so the darkest 3% and brightest 3% use the full ramp.
    const sorted = cells.map((k) => k.lum).sort((a, b) => a - b);
    const lo = sorted[Math.floor(sorted.length * 0.03)] || 0, hi = sorted[Math.floor(sorted.length * 0.97)] || 1;
    for (const k of cells) if (!k.hand) k.lum = clamp((k.lum - lo) / (hi - lo || 1), 0, 1);

    // Feather: how many cells each character is from the background (or the photo's edge).
    // Characters near the edge fade out, so the portrait melts into the backdrop.
    const FEATHER = Math.round(60 / cellH);   // ~60px soft edge, whatever the character size
    const dist = new Float32Array(cols * rows).fill(FEATHER);
    const queue = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (bgMask[i]) { dist[i] = 0; queue.push(i); }
      else {
        const edge = Math.min(c + 1, cols - c, r + 1, rows - r);   // distance to the photo's border
        if (edge < FEATHER) { dist[i] = edge; queue.push(i); }
      }
    }
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q], c = i % cols, r = (i / cols) | 0, d = dist[i] + 1;
      if (d >= FEATHER) continue;
      for (const j of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, r > 0 ? i - cols : -1, r < rows - 1 ? i + cols : -1]) {
        if (j >= 0 && dist[j] > d) { dist[j] = d; queue.push(j); }
      }
    }
    for (const k of cells) {
      const f = smooth(0, FEATHER, dist[k.r * cols + k.c]);
      k.fade = f;
      if (k.hair) {
        const loose = f < 0.9;
        const active = hash(k.strand, 4) > 0.75 || (loose && hash(k.strand, 5) > 0.4);
        k.sAmp = active ? (0.6 + hash(k.strand, 3) * 0.9) * (0.3 + 0.7 * k.windSide) : 0.08;
      }
    }

    addFlyaways();
    applyTheme();
    buildEyes();
    updateTelemetry();
  }

  // Flyaway hairs: thin strands that reach out over the photo's white background.
  // They are only a pixel or two wide, so we look at the photo in finer detail (4×4 samples
  // per character), measure how much of each background spot is covered by dark hair, and
  // work out which way the strand runs so it can be drawn as - / | \ .
  function addFlyaways() {
    const SUB = 4, w = cols * SUB, h = rows * SUB;
    const hi = document.createElement("canvas");
    hi.width = w; hi.height = h;
    const hctx = hi.getContext("2d", { willReadFrequently: true });
    hctx.drawImage(image, 0, 0, w, h);
    const d = hctx.getImageData(0, 0, w, h).data;
    const dark = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const j = i * 4;
      if (d[j + 3] < 128) continue;
      if ((0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]) / 255 < 0.8) dark[i] = 1;
    }
    const face = settings.face || { x: 0.5 };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c]) continue;   // already a normal character
        let touching = false;
        for (let y = r - 1; y <= r + 1 && !touching; y++) for (let x = c - 1; x <= c + 1; x++) if (grid[y]?.[x]) { touching = true; break; }
        if (touching) continue;
        let n = 0, R = 0, G = 0, B = 0;
        for (let y = r * SUB; y < (r + 1) * SUB; y++) for (let x = c * SUB; x < (c + 1) * SUB; x++) {
          const i = y * w + x;
          if (dark[i]) { n++; R += d[i * 4]; G += d[i * 4 + 1]; B += d[i * 4 + 2]; }
        }
        const cover = n / (SUB * SUB);
        if (cover < 0.06 || cover > 0.55) continue;   // thin strands only, not solid hair
        let m = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
        for (let y = (r - 1) * SUB; y < (r + 2) * SUB; y++) for (let x = (c - 1) * SUB; x < (c + 2) * SUB; x++) {
          if (x < 0 || y < 0 || x >= w || y >= h || !dark[y * w + x]) continue;
          const X = x * CHAR_ASPECT, Y = y;
          m++; sx += X; sy += Y; sxx += X * X; syy += Y * Y; sxy += X * Y;
        }
        const mx = sx / m, my = sy / m;
        const cxx = sxx / m - mx * mx, cyy = syy / m - my * my, cxy = sxy / m - mx * my;
        const angle = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
        const spread = Math.sqrt((cxx - cyy) ** 2 + 4 * cxy * cxy) / (cxx + cyy + 1e-6);
        let ch = "~";
        if (spread > 0.35) {
          const a = ((angle % Math.PI) + Math.PI) % Math.PI;
          ch = a < Math.PI / 8 || a > (7 * Math.PI) / 8 ? "-" : a < (3 * Math.PI) / 8 ? "\\" : a < (5 * Math.PI) / 8 ? "|" : "/";
        }
        const strand = Math.floor((c + Math.sin(r * 0.08) * 2.5) / 1.5);
        cells.push({
          c, r, R: R / n, G: G / n, B: B / n, lum: 0.3, wisp: ch,
          fade: clamp(cover * 2.2, 0.25, 0.85),
          hair: 1, strand, body: r / rows,
          sPhase: hash(strand, 1) * 6.283, sSpeed: 0.6 + hash(strand, 2) * 0.8,
          sAmp: (0.7 + hash(strand, 3) * 0.8) * (0.4 + 0.6 * smooth(face.x - 0.05, face.x + 0.3, c / cols)),
          delay: 0.4 + (REVEAL_SECONDS - 1.2) + hash(c, r) * 0.6, seed: hash(r, c, 7),
        });
      }
    }
  }

  // Character + colour for every cell depend on the theme and ASCII brightness control.
  function applyTheme() {
    document.body.dataset.theme = theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute("content", theme === "dark" ? "#050505" : "#f2f2f2");

    const bright = controls.brightness;
    for (const cell of cells) {
      const { lum, R, G, B } = cell;
      const mappedLum = clamp(lum * bright, 0, 1);
      // High contrast: shadows thin out, skin and highlights become bright solid glyphs.
      const n = clamp(((theme === "dark" ? mappedLum : 1 - mappedLum) - 0.04) / 0.92, 0, 1);
      // Dark hair still gets light strokes; edge characters get lighter so the outline dissolves.
      const ink = (0.2 + 0.8 * Math.pow(n, 0.85)) * (0.45 + 0.55 * cell.fade);
      cell.ink = ink;
      cell.ch = cell.wisp || RAMP[clamp(Math.round(ink * (RAMP.length - 1)), 0, RAMP.length - 1)];

      // Colour: the photo's own colour, a little more saturated, at the brightness of the tone.
      const grey = (R + G + B) / 3, sat = 1.35;
      let r = grey + (R - grey) * sat, g = grey + (G - grey) * sat, b = grey + (B - grey) * sat;
      const m = Math.max(r, g, b, 1);
      const value = theme === "dark"
        ? clamp((120 + ink * 135) * (0.65 + 0.35 * bright), 0, 255)
        : clamp((110 - ink * 100) / Math.max(0.65, bright * 0.85 + 0.15), 0, 255);
      r = clamp((r / m) * value, 0, 255) | 0; g = clamp((g / m) * value, 0, 255) | 0; b = clamp((b / m) * value, 0, 255) | 0;
      cell.color = `rgb(${r},${g},${b})`;
    }
    // Film grain texture, made once.
    if (!grain) {
      const gCanvas = document.createElement("canvas");
      gCanvas.width = gCanvas.height = 160;
      const g = gCanvas.getContext("2d");
      const img = g.createImageData(160, 160);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      grain = ctx.createPattern(gCanvas, "repeat");
    }
    updateStatusUI();
  }

  // Collect the cells inside each eye so we can blink and move the pupils.
  function buildEyes() {
    eyes = (settings.eyes || []).map((e) => {
      const cx = e.x * cols, cy = e.y * rows, rx = (e.w * cols) / 2, ry = Math.max((e.h * rows) / 2, 1.5);
      const list = [];
      for (let r = Math.floor(cy - ry); r <= Math.ceil(cy + ry); r++) {
        for (let c = Math.floor(cx - rx); c <= Math.ceil(cx + rx); c++) {
          const cell = grid[r] && grid[r][c];
          if (!cell) continue;
          const u = (c - cx) / rx, v = (r - cy) / ry;
          if (u * u + v * v <= 1) { cell.eye = { u, v }; list.push(cell); }
        }
      }
      // Eyelid colour = skin just above the eye.
      const lid = grid[Math.round(cy - ry - 1.5)]?.[Math.round(cx)] || list[0];
      for (const cell of list) cell.eye.lid = lid;
      return { cells: list, cx, cy, rx, ry };
    });
  }

  // 0 = open, 1 = closed. Blinks every few seconds, sometimes twice.
  function blinkAmount(t) {
    const period = 4.2;
    const n = Math.floor(t / period);
    const local = t - n * period - hash(n, 3) * 1.5;
    const one = (x) => (x > 0 && x < 0.22 ? Math.sin((x / 0.22) * Math.PI) : 0);
    return Math.max(one(local), hash(n, 9) > 0.7 ? one(local - 0.3) : 0);
  }

  // ---------- Draw one frame ----------
  function frame(now) {
    requestAnimationFrame(frame);
    const W = window.innerWidth, H = window.innerHeight;
    const t = (now - startTime) / 1000;
    const motion = calib && !calib.done ? 0 : reduceMotion ? 0.2 : 1;   // hold still during set-up
    const dark = theme === "dark";
    const S = stage;

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.rect(S.x, S.y, S.w, S.h); ctx.clip();
    ctx.fillStyle = dark ? "#050505" : "#f2f2f2";
    ctx.fillRect(S.x, S.y, S.w, S.h);
    if (!cells.length) { ctx.restore(); return; }

    // Smooth mouse: glide toward the pointer, fade in/out.
    mouse.sx += (mouse.x - mouse.sx) * 0.14;
    mouse.sy += (mouse.y - mouse.sy) * 0.14;
    mouse.presence += ((mouse.active ? 1 : 0) - mouse.presence) * 0.06;

    drawBackdrop(t, motion, dark);

    // Camera: starts close on the eyes and pulls back during the reveal,
    // then keeps a slow drift and gentle push-in.
    const face = settings.face || { x: 0.5, y: 0.35 };
    const eyeY = eyes.length ? eyes[0].cy / rows : face.y;
    const intro = easeOut(t / (REVEAL_SECONDS + 1.6));
    const fx = offsetX + face.x * cols * cellW;
    const fy = offsetY + (eyeY + (face.y - eyeY) * intro) * rows * cellH;
    const zoom = (1 + (1 - intro) * 0.9 * motion) *
                 (1 + motion * 0.05 * smooth(REVEAL_SECONDS, REVEAL_SECONDS + 5, t) * (0.5 - 0.5 * Math.cos(t * 0.14)));
    const driftX = Math.sin(t * 0.21) * 8 * motion, driftY = Math.cos(t * 0.17) * 5 * motion;
    const breathe = Math.sin(t * 1.25) * motion * controls.breathingIntensity;  // ~12 breaths a minute
    ctx.save();
    ctx.translate(fx + driftX, fy + driftY);
    ctx.scale(zoom, zoom);
    ctx.translate(-fx, -fy);

    // Screen → portrait space (so the cursor lines up even while zoomed).
    const toWorld = (sx, sy) => [(sx - fx - driftX) / zoom + fx, (sy - fy - driftY) / zoom + fy];
    const [mx, my] = toWorld(mouse.sx, mouse.sy);
    const R = mouseRadius / zoom, pres = mouse.presence;

    // Soft spotlight under the cursor.
    if (pres > 0.01) {
      const spot = ctx.createRadialGradient(mx, my, 0, mx, my, R * 1.3);
      spot.addColorStop(0, dark ? `rgba(255,255,255,${0.12 * pres})` : `rgba(255,255,255,${0.5 * pres})`);
      spot.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = spot;
      ctx.fillRect(mx - R * 1.3, my - R * 1.3, R * 2.6, R * 2.6);
    }

    // Eyes follow the cursor (or wander when idle), controlled by eyeTracking toggle.
    const eyeMidX = offsetX + (eyes.length ? eyes.reduce((s, e) => s + e.cx, 0) / eyes.length : 0) * cellW;
    const eyeMidY = offsetY + (eyes.length ? eyes[0].cy : 0) * cellH;
    const wanderX = Math.sin(t * 0.4) * 0.4, wanderY = Math.sin(t * 0.3) * 0.2;
    const targetX = controls.eyeTracking ? wanderX + (clamp((mx - eyeMidX) / 300, -1, 1) - wanderX) * pres : 0;
    const targetY = controls.eyeTracking ? wanderY + (clamp((my - eyeMidY) / 300, -1, 1) - wanderY) * pres : 0;
    gaze.x += (targetX - gaze.x) * 0.08; gaze.y += (targetY - gaze.y) * 0.08;
    const blink = blinkAmount(t);
    const wind = settings.wind || { x: 1, y: 0 };
    const chestX = offsetX + cols * cellW * 0.5;

    for (let i = ripples.length - 1; i >= 0; i--) if (t - ripples[i].t > 2.5) ripples.splice(i, 1);
    const rippleWorld = ripples.map((rp) => { const [x, y] = toWorld(rp.x, rp.y); return { x, y, age: t - rp.t }; });

    ctx.font = `bold ${cellH * 1.1}px ${FONT}`;
    ctx.textBaseline = "top";
    let lastStyle = "";
    const glowing = [];   // characters to re-draw with a light overlay

    for (const cell of cells) {
      // Reveal: characters scramble, then settle into place.
      const p = (t - cell.delay) / 0.7;
      if (p <= 0) continue;
      let ch = cell.ch, color = cell.color, alpha = cell.fade;
      if (p < 1) {
        alpha *= p;
        ch = SCRAMBLE[(Math.floor(t * 30 + cell.seed * 100)) % SCRAMBLE.length];
      }

      let x = offsetX + cell.c * cellW;
      let y = offsetY + cell.r * cellH;
      let glow = 0;

      // Shoulders rise and fall a little with each breath.
      const lower = smooth(0.45, 1, cell.body);
      y -= breathe * 3.2 * lower;
      x += (x - chestX) * 0.006 * breathe * lower + Math.sin(t * 0.55) * 1.6 * lower * motion * controls.breathingIntensity;

      // Hair sways like it is caught in a soft breeze.
      if (cell.hair) {
        const w = cell.hair * motion * cell.sAmp * controls.hairMovement;
        const sp = cell.sSpeed, ph = cell.sPhase;
        const gust = Math.pow(0.5 + 0.5 * Math.sin(t * sp + ph - cell.r * 0.09), 2);   // 0..1
        const flutter = Math.sin(t * sp * 3.1 + cell.r * 0.35 + ph * 2) * 0.25;
        x += (wind.x * controls.windIntensity * gust * 2.4 + flutter) * w * cellW;
        y += (wind.y * controls.windIntensity * gust * 2.4) * w * cellH * 0.6;
      }

      // Fingers: a dark gap between them, a brighter core, and a glint that runs
      // from knuckle to fingertip, one finger after another.
      if (cell.finger !== undefined && p >= 1) {
        if (cell.crease) { ch = ":"; alpha *= 0.5; }
        else {
          if (cell.core) ch = "@";
          const wave = (t * 0.7 - cell.finger * 0.18) % 2.5;
          const glint = 1 - Math.abs(wave * 1.6 - cell.along) * 4;
          glow = Math.max(glow, cell.core ? 0.25 : 0.1, glint > 0 ? glint * 0.9 : 0);
        }
      }

      // Eyes: move pupils toward the gaze, close the lids when blinking.
      if (cell.eye && p >= 1) {
        const src = grid[cell.r - Math.round(gaze.y)]?.[cell.c - Math.round(gaze.x * 2)];
        if (src && src.eye && Math.abs(cell.eye.u) < 0.85) { ch = src.ch; color = src.color; }
        const lidLine = -1 + 2.2 * blink;
        if (cell.eye.v < lidLine - 0.35) { ch = cell.eye.lid.ch; color = cell.eye.lid.color; }
        else if (cell.eye.v < lidLine + 0.35 && blink > 0.05) { ch = "-"; color = dark ? "#2a2a2a" : "#111"; }
      }

      // Cursor: soft water-like ripples that keep rolling outward from the pointer.
      if (pres > 0.01) {
        const dx = x - mx, dy = y - my, d2 = dx * dx + dy * dy;
        if (d2 < R * R) {
          const d = Math.sqrt(d2) || 1;
          const f = Math.pow(1 - d2 / (R * R), 2) * pres;
          const wave = Math.sin(d * 0.09 - t * 6);
          const push = wave * f * 4.5 * motion;
          x += (dx / d) * push; y += (dy / d) * push;
          glow = Math.max(0, wave) * f * 0.6;
        }
      }

      // Click ripples: an expanding ring that lifts and lights the characters.
      for (const rp of rippleWorld) {
        const radius = rp.age * 420;
        const rdx = x - rp.x, rdy = y - rp.y, rd = Math.hypot(rdx, rdy);
        const band = 1 - Math.abs(rd - radius) / 50;
        if (band > 0) {
          const k = band * band * (1 - rp.age / 2.5);
          x += (rdx / (rd || 1)) * k * 10; y += (rdy / (rd || 1)) * k * 10;
          glow = Math.max(glow, k);
        }
      }

      // Shimmer: a few random characters twinkle each moment.
      if (p >= 1 && hash(cell.c, cell.r, Math.floor(t * 4)) > 0.996) glow = Math.max(glow, 0.6);

      if (ch === " ") continue;
      if (color + alpha !== lastStyle) {
        ctx.fillStyle = color; ctx.globalAlpha = alpha; lastStyle = color + alpha;
      }
      ctx.fillText(ch, x, y);
      if (glow > 0.03) glowing.push(ch, x, y, glow * cell.fade);
    }

    // Light overlay for glowing characters: fades smoothly with the glow amount.
    if (controls.glowIntensity > 0.01) {
      ctx.fillStyle = dark ? "#ffffff" : "#000000";
      for (let i = 0; i < glowing.length; i += 4) {
        ctx.globalAlpha = Math.min(1, glowing[i + 3] * 0.8 * controls.glowIntensity);
        ctx.fillText(glowing[i], glowing[i + 1], glowing[i + 2]);
      }
    }
    ctx.globalAlpha = 1;

    if (debug) {   // press D to check eye/face positions against the photo
      ctx.globalAlpha = 0.4;
      ctx.drawImage(image, offsetX, offsetY, cols * cellW, rows * cellH);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "lime"; ctx.lineWidth = 1;
      const f = settings.face || {};
      ctx.beginPath();
      ctx.ellipse(offsetX + f.x * cols * cellW, offsetY + f.y * rows * cellH, f.w * cols * cellW, f.h * rows * cellH, 0, 0, 6.29);
      for (const e of eyes) { ctx.moveTo(offsetX + (e.cx + e.rx) * cellW, offsetY + e.cy * cellH); ctx.ellipse(offsetX + e.cx * cellW, offsetY + e.cy * cellH, e.rx * cellW, e.ry * cellH, 0, 0, 6.29); }
      for (const poly of settings.body || []) {
        poly.forEach(([hx, hy], i) => ctx[i ? "lineTo" : "moveTo"](offsetX + hx * cols * cellW, offsetY + hy * rows * cellH));
        ctx.closePath();
      }
      for (const line of settings.fingers || []) {
        line.forEach(([hx, hy], i) => ctx[i ? "lineTo" : "moveTo"](offsetX + hx * cols * cellW, offsetY + hy * rows * cellH));
      }
      if (settings.hand) {
        settings.hand.forEach(([hx, hy], i) => ctx[i ? "lineTo" : "moveTo"](offsetX + hx * cols * cellW, offsetY + hy * rows * cellH));
        ctx.closePath();
      }
      ctx.stroke();
    }
    ctx.restore();

    if (dark && controls.glowIntensity > 0.01) drawBloom(W, H);
    drawLens(t, dark);
    ctx.restore();
  }

  // Faint drifting ASCII "fog" behind the portrait, brighter inside a beam of light.
  function drawBackdrop(t, motion, dark) {
    const S = stage;
    ctx.font = `${bg.h * 0.95}px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.fillStyle = dark ? "rgb(200,200,200)" : "rgb(90,90,90)";
    const bgMotion = controls.bgAnimation ? motion : 0;
    const tm = t * bgMotion;
    const fade = smooth(0, 1.5, t);
    for (let r = 0; r < bg.rows; r++) {
      for (let c = 0; c < bg.cols; c++) {
        if (bg.skip[r * bg.cols + c]) continue;
        // Layered waves = cheap smooth noise.
        const n = Math.sin(c * 0.09 + tm * 0.35) + Math.sin(r * 0.15 - tm * 0.25 + c * 0.03) +
                  Math.sin((c + r) * 0.05 + tm * 0.2);
        const v = (n + 3) / 6;
        // Diagonal beam from the top-left corner.
        const u = c / bg.cols, w = r / bg.rows;
        const beam = Math.exp(-Math.pow((u - 0.15 - w * 0.55) * 4.2, 2)) * (1 - w * 0.5);
        const level = v * (0.35 + beam * 0.9);
        if (level < 0.26) continue;
        ctx.globalAlpha = fade * clamp((level - 0.26) * (dark ? 0.9 : 0.6), 0, 0.45);
        ctx.fillText(BG_RAMP[clamp(Math.floor(level * BG_RAMP.length), 1, BG_RAMP.length - 1)], S.x + c * bg.w, S.y + r * bg.h);
      }
    }
    ctx.globalAlpha = 1;

    // Floating dust motes.
    ctx.fillStyle = dark ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.2)";
    for (const d of dust) {
      const dt = t * (controls.bgAnimation ? 1 : 0);
      const x = S.x + ((d.x + dt * 0.004 * d.s) % 1) * S.w;
      const y = S.y + ((d.y - dt * 0.006 * d.s + 1) % 1) * S.h + Math.sin(dt * 0.5 + d.p) * 8;
      ctx.fillRect(x, y, d.s * 1.8, d.s * 1.8);
    }
  }

  // Glow: a blurred copy of the frame added on top, so the white characters bloom
  // like a bright screen. Done at low resolution so it stays fast.
  const bloom = document.createElement("canvas");
  const bctx = bloom.getContext("2d");
  function drawBloom(W, H) {
    const bw = Math.ceil(W / 3), bh = Math.ceil(H / 3);
    if (bloom.width !== bw || bloom.height !== bh) { bloom.width = bw; bloom.height = bh; }
    bctx.drawImage(canvas, 0, 0, bloom.width, bloom.height);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = clamp(0.6 * controls.glowIntensity, 0, 1);
    ctx.filter = "blur(5px)";
    ctx.drawImage(bloom, 0, 0, W, H);
    ctx.restore();
  }

  // Finishing touches over the whole frame: vignette, film grain, fade from black.
  function drawLens(t, dark) {
    const S = stage, cx = S.x + S.w / 2, cy = S.y + S.h / 2;
    const vig = ctx.createRadialGradient(cx, cy, S.h * 0.45, cx, cy, S.w * 0.66);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, dark ? "rgba(0,0,0,0.6)" : "rgba(0,0,0,0.25)");
    ctx.fillStyle = vig;
    ctx.fillRect(S.x, S.y, S.w, S.h);

    if (grain) {
      ctx.save();
      ctx.globalAlpha = dark ? 0.05 : 0.06;
      ctx.globalCompositeOperation = "overlay";
      ctx.translate(Math.random() * 160, Math.random() * 160);
      ctx.fillStyle = grain;
      ctx.fillRect(S.x - 160, S.y - 160, S.w + 160, S.h + 160);
      ctx.restore();
    }

    const fadeIn = 1 - smooth(0, 1.2, t);
    if (fadeIn > 0) { ctx.fillStyle = `rgba(0,0,0,${fadeIn})`; ctx.fillRect(S.x, S.y, S.w, S.h); }
  }

  // ---------- UI References & State ----------
  const loader = document.getElementById("loader");
  const welcome = document.getElementById("welcome");
  const workspaceDock = document.getElementById("workspace-dock");
  const controlsPanel = document.getElementById("controls-panel");
  const aboutPanel = document.getElementById("about-panel");
  const dropzone = document.getElementById("dropzone");
  const toast = document.getElementById("toast");
  const statusPill = document.getElementById("status-pill");
  const themeLabel = document.getElementById("theme-label");
  const telemetrySource = document.getElementById("telemetry-source");
  const telemetryGrid = document.getElementById("telemetry-grid");
  const btnDebug = document.getElementById("btn-debug");
  const navControls = document.getElementById("nav-controls");
  const btnControls = document.getElementById("btn-controls");
  const navAbout = document.getElementById("nav-about");
  const picker = document.getElementById("picker");

  let toastTimer = null;
  const showToast = (html, durationMs = 0) => {
    clearTimeout(toastTimer);
    toast.innerHTML = html;
    toast.hidden = !html;
    if (html && durationMs > 0) {
      toastTimer = setTimeout(() => { if (!calib) showToast(""); }, durationMs);
    }
  };

  function setMode(mode) {
    const isWelcome = mode === "welcome";
    if (welcome) welcome.hidden = !isWelcome;
    if (workspaceDock) workspaceDock.hidden = isWelcome;
    if (isWelcome) closePanels();
  }

  function openPanel(panel) {
    if (controlsPanel) controlsPanel.hidden = panel !== "controls";
    if (aboutPanel) aboutPanel.hidden = panel !== "about";
    const cOpen = panel === "controls";
    const aOpen = panel === "about";
    if (navControls) navControls.setAttribute("aria-expanded", String(cOpen));
    if (btnControls) btnControls.setAttribute("aria-expanded", String(cOpen));
    if (navAbout) navAbout.setAttribute("aria-expanded", String(aOpen));
  }

  function closePanels() {
    openPanel(null);
  }

  function updateStatusUI() {
    if (themeLabel) themeLabel.textContent = theme === "dark" ? "Dark" : "Paper";
    if (btnDebug) btnDebug.setAttribute("aria-pressed", String(debug));
    if (!statusPill) return;
    if (calib && !calib.done) {
      statusPill.textContent = "CALIBRATING";
      statusPill.classList.add("is-alert");
    } else if (debug) {
      statusPill.textContent = "DEBUG";
      statusPill.classList.add("is-alert");
    } else {
      statusPill.textContent = sourceKind === "sample" ? "PREVIEW" : sourceKind === "embedded" ? "EMBEDDED" : "CUSTOM";
      statusPill.classList.remove("is-alert");
    }
  }

  function updateTelemetry() {
    if (telemetrySource) telemetrySource.textContent = `Source: ${sourceLabel}`;
    if (telemetryGrid) telemetryGrid.textContent = `Grid: ${cols} × ${rows} (${cells.length.toLocaleString()} glyphs)`;
    updateStatusUI();
  }

  // ---------- Loading photos ----------
  function load(src, newSettings, meta) {
    const img = new Image();
    img.onload = () => {
      calib = null;
      image = img;
      if (newSettings) settings = newSettings;
      if (meta) {
        sourceKind = meta.kind || sourceKind;
        sourceLabel = meta.label || sourceLabel;
      }
      startTime = performance.now();
      build();
    };
    img.src = src;
  }

  function loadSamplePreview(enterWorkspace = false) {
    load(createSamplePortrait(), Object.assign({}, SAMPLE_SETTINGS), {
      kind: "sample",
      label: "Sample Studio Portrait",
    });
    if (enterWorkspace) setMode("workspace");
  }

  // ---------- Choosing a photo in the browser ----------
  // Nothing is uploaded anywhere: the photo is read and drawn right here on your computer.
  function loadFile(file) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      // A new photo: keep the wind/clothing defaults, but eyes and hand are unknown until set up.
      const base = window.PORTRAIT_SETTINGS || {};
      load(
        reader.result,
        { face: base.face || { x: 0.5, y: 0.42, w: 0.18, h: 0.28 }, wind: base.wind },
        { kind: "upload", label: file.name || "Uploaded Photograph" }
      );
      setMode("workspace");
      showToast("Photo loaded locally. Press <b>C</b> (or click <b>Calibrate</b>) to align eyes and chin for blinking and gaze tracking.", 8000);
    };
    reader.readAsDataURL(file);
  }

  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
  window.addEventListener("dragenter", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    if (dropzone) dropzone.hidden = false;
  });
  window.addEventListener("dragover", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
  });
  window.addEventListener("dragleave", (e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0 && dropzone) dropzone.hidden = true;
  });
  window.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    if (dropzone) dropzone.hidden = true;
    loadFile(e.dataTransfer.files[0]);
  });

  if (picker) {
    picker.addEventListener("change", () => {
      if (picker.files[0]) loadFile(picker.files[0]);
      picker.value = "";
    });
  }

  // Allow keyboard Enter/Space activation on label[role="button"] upload triggers
  document.querySelectorAll('label[for="picker"][role="button"]').forEach((lbl) => {
    lbl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (picker) picker.click();
      }
    });
  });

  // ---------- Set-up mode (press C): click left eye, right eye, chin ----------
  let calib = null;
  const CALIB_STEPS = [
    "the centre of the eye on the <b>left</b> of the screen",
    "the centre of the eye on the <b>right</b> of the screen",
    "the <b>bottom of the chin</b>",
  ];

  function cancelCalib() {
    calib = null;
    showToast("");
    updateStatusUI();
  }

  function renderCalibToast(stepIndex) {
    showToast(
      `Calibration ${stepIndex + 1}/3: click ${CALIB_STEPS[stepIndex]}.` +
      `<div class="toast-actions"><button type="button" class="toast-cancel-btn" data-cancel-calib>Cancel (Esc)</button></div>`
    );
  }

  function startCalib() {
    if (!image) return;
    setMode("workspace");
    closePanels();
    calib = { pts: [] };
    startTime = performance.now() - 60000;   // skip the intro so the camera stands still
    updateStatusUI();
    renderCalibToast(0);
  }

  function calibClick(x, y) {
    // The camera is still during set-up, so screen → photo is a simple mapping.
    calib.pts.push([(x - offsetX) / (cols * cellW), (y - offsetY) / (rows * cellH)]);
    const n = calib.pts.length;
    if (n < 3) { renderCalibToast(n); return; }
    const [[lx, ly], [rx, ry], [, chinY]] = calib.pts;
    const dx = Math.abs(rx - lx), eyeY = (ly + ry) / 2, aspect = image.width / image.height;
    const r3 = (v) => Math.round(v * 1000) / 1000;
    const ew = r3(dx * 0.45), eh = r3(dx * 0.45 * aspect * 0.42);
    const eyesSet = [{ x: r3(lx), y: r3(ly), w: ew, h: eh }, { x: r3(rx), y: r3(ry), w: ew, h: eh }];
    const faceSet = { x: r3((lx + rx) / 2), y: r3(eyeY + (chinY - eyeY) * 0.25), w: r3(dx), h: r3((chinY - eyeY) * 0.83) };
    settings = Object.assign({}, settings, { eyes: eyesSet, face: faceSet });
    calib = null;
    build();
    const code = `eyes: [\n    ${JSON.stringify(eyesSet[0])},\n    ${JSON.stringify(eyesSet[1])}\n  ],\n  face: ${JSON.stringify(faceSet)},`
      .replace(/"(\w+)":/g, "$1: ").replace(/,(?=\w)/g, ", ");
    if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
    showToast(
      `Calibration complete! Blinking and eye-tracking are active. To save permanently, paste into <b>my-portrait.js</b> (or portrait.js):<pre>${code}</pre>` +
      `<i>Press D to inspect green geometry shapes. Click anywhere on the canvas to dismiss.</i>` +
      `<div class="toast-actions"><button type="button" class="toast-cancel-btn" data-cancel-calib>Dismiss</button></div>`
    );
    calib = { done: true };
    updateStatusUI();
  }

  function exportPNG() {
    const dpr = canvas.width / window.innerWidth;
    const out = document.createElement("canvas");
    out.width = Math.round(stage.w * dpr); out.height = Math.round(stage.h * dpr);
    out.getContext("2d").drawImage(canvas, stage.x * dpr, stage.y * dpr, out.width, out.height, 0, 0, out.width, out.height);
    const a = document.createElement("a");
    a.download = "kunal-ascii-portrait.png";
    a.href = out.toDataURL("image/png");
    a.click();
    if (!calib) showToast("Exported kunal-ascii-portrait.png", 2600);
  }

  function toggleTheme() {
    theme = theme === "dark" ? "paper" : "dark";
    localStorage.setItem("ascii-theme", theme);
    applyTheme();
  }

  function toggleDebug() {
    debug = !debug;
    updateStatusUI();
  }

  function replayReveal() {
    startTime = performance.now();
  }

  // ---------- Wire UI Buttons & Animation Controls ----------
  function syncControlInputs() {
    const map = [
      ["ctrl-breathing", "val-breathing", Math.round(controls.breathingIntensity * 100) + "%", Math.round(controls.breathingIntensity * 100)],
      ["ctrl-hair", "val-hair", Math.round(controls.hairMovement * 100) + "%", Math.round(controls.hairMovement * 100)],
      ["ctrl-wind", "val-wind", Math.round(controls.windIntensity * 100) + "%", Math.round(controls.windIntensity * 100)],
      ["ctrl-density", "val-density", Math.round(controls.density * 100) + "%", Math.round(controls.density * 100)],
      ["ctrl-brightness", "val-brightness", Math.round(controls.brightness * 100) + "%", Math.round(controls.brightness * 100)],
      ["ctrl-glow", "val-glow", Math.round(controls.glowIntensity * 100) + "%", Math.round(controls.glowIntensity * 100)],
    ];
    for (const [id, outId, label, val] of map) {
      const el = document.getElementById(id);
      const out = document.getElementById(outId);
      if (el) el.value = String(val);
      if (out) out.textContent = label;
    }
    const eyeEl = document.getElementById("ctrl-eye-tracking");
    if (eyeEl) eyeEl.checked = controls.eyeTracking;
    const bgEl = document.getElementById("ctrl-bg-animation");
    if (bgEl) bgEl.checked = controls.bgAnimation;
  }

  const bindRange = (id, outId, key, after) => {
    const el = document.getElementById(id);
    const out = document.getElementById(outId);
    if (!el) return;
    el.addEventListener("input", () => {
      const pct = Number(el.value);
      controls[key] = pct / 100;
      if (out) out.textContent = `${pct}%`;
      if (after) after();
    });
  };

  let densityTimer = null;
  bindRange("ctrl-breathing", "val-breathing", "breathingIntensity");
  bindRange("ctrl-hair", "val-hair", "hairMovement");
  bindRange("ctrl-wind", "val-wind", "windIntensity");
  bindRange("ctrl-density", "val-density", "density", () => {
    clearTimeout(densityTimer);
    densityTimer = setTimeout(build, 45);
  });
  bindRange("ctrl-brightness", "val-brightness", "brightness", applyTheme);
  bindRange("ctrl-glow", "val-glow", "glowIntensity");

  const eyeToggle = document.getElementById("ctrl-eye-tracking");
  if (eyeToggle) eyeToggle.addEventListener("change", () => { controls.eyeTracking = eyeToggle.checked; });

  const bgToggle = document.getElementById("ctrl-bg-animation");
  if (bgToggle) bgToggle.addEventListener("change", () => { controls.bgAnimation = bgToggle.checked; });

  document.getElementById("btn-reset-controls")?.addEventListener("click", () => {
    Object.assign(controls, DEFAULT_CONTROLS);
    syncControlInputs();
    build();
  });

  document.getElementById("explore-btn")?.addEventListener("click", () => setMode("workspace"));
  document.getElementById("nav-workspace")?.addEventListener("click", () => setMode("workspace"));
  document.getElementById("brand-btn")?.addEventListener("click", () => setMode("welcome"));

  const toggleControlsPanel = () => {
    const opening = controlsPanel && controlsPanel.hidden;
    if (opening) setMode("workspace");
    openPanel(opening ? "controls" : null);
  };
  navControls?.addEventListener("click", toggleControlsPanel);
  btnControls?.addEventListener("click", toggleControlsPanel);
  document.getElementById("btn-close-controls")?.addEventListener("click", closePanels);

  navAbout?.addEventListener("click", () => {
    const opening = aboutPanel && aboutPanel.hidden;
    openPanel(opening ? "about" : null);
  });
  document.getElementById("btn-close-about")?.addEventListener("click", closePanels);

  document.getElementById("btn-replay")?.addEventListener("click", replayReveal);
  document.getElementById("btn-calib")?.addEventListener("click", startCalib);
  document.getElementById("panel-calib-btn")?.addEventListener("click", startCalib);
  document.getElementById("panel-sample-btn")?.addEventListener("click", () => {
    loadSamplePreview(true);
    showToast("Sample studio portrait restored.", 2600);
  });
  btnDebug?.addEventListener("click", toggleDebug);
  document.getElementById("btn-theme")?.addEventListener("click", toggleTheme);
  document.getElementById("btn-export")?.addEventListener("click", exportPNG);

  document.getElementById("repo-link")?.addEventListener("click", (e) => {
    e.preventDefault();
    showToast("GitHub repository placeholder: update the link in <b>index.html</b> once Kunal-ASCII is published.", 4500);
  });

  toast?.addEventListener("click", (e) => {
    if (e.target.closest("[data-cancel-calib]")) cancelCalib();
  });

  // ---------- Interaction ----------
  const setMouse = (x, y) => {
    if (!mouse.active && mouse.presence < 0.05) { mouse.sx = x; mouse.sy = y; }
    mouse.x = x; mouse.y = y; mouse.active = true;
  };
  window.addEventListener("pointermove", (e) => setMouse(e.clientX, e.clientY));
  document.addEventListener("pointerleave", () => { mouse.active = false; });
  window.addEventListener("blur", () => { mouse.active = false; });
  window.addEventListener("pointerdown", (e) => {
    if (e.target.closest && e.target.closest("[data-ui-chrome]")) return;
    if (calib && calib.done) { cancelCalib(); return; }
    if (calib) { calibClick(e.clientX, e.clientY); return; }
    setMouse(e.clientX, e.clientY);
    ripples.push({ x: e.clientX, y: e.clientY, t: (performance.now() - startTime) / 1000 });
  });

  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === "TEXTAREA" || (tag === "INPUT" && e.target.type === "text")) return;
    const k = e.key.toLowerCase();
    if (k === "t") toggleTheme();
    if (k === "s") exportPNG();
    if (k === "r") replayReveal();
    if (k === "d") toggleDebug();
    if (k === "c") startCalib();
    if (k === "escape") {
      if (calib) cancelCalib();
      else closePanels();
    }
  });

  let resizeTimer;
  window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(build, 150); });

  // ---------- Boot ----------
  syncControlInputs();
  applyTheme();
  build();   // size the canvas right away

  if (window.PORTRAIT_SRC) {
    sourceKind = "embedded";
    sourceLabel = "Embedded Portrait (my-portrait.js)";
    setMode("workspace");
    load(window.PORTRAIT_SRC, null, { kind: "embedded", label: "Embedded Portrait (my-portrait.js)" });
  } else {
    setMode("welcome");
    loadSamplePreview(false);
  }

  const dismissLoader = () => {
    if (!loader) return;
    loader.classList.add("is-done");
    loader.setAttribute("aria-hidden", "true");
  };
  setTimeout(dismissLoader, reduceMotion ? 20 : 420);

  requestAnimationFrame(frame);
})();
