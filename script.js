const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

canvas.width  = window.innerWidth;
canvas.height = window.innerHeight;

window.addEventListener("resize", () => {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
  updateResponsiveLayout();
  relayout();
});

// =====================
// SUPABASE CONFIG
// =====================
const SUPABASE_URL = "https://ssbrllexbnmrgbpoisgj.supabase.co";   // 🔁 Replace with your project URL
const SUPABASE_KEY = 'sb_publishable_4ur2Z6hdioon4bt834Y4Lw_ozdEV7SS';  // 🔁 Replace with your anon key
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// =====================
// CAMERA & ZOOM STATE
// =====================
let cameraX = 0;
let cameraY = 0;
let isDragging = false;
let startX, startY;
let scale    = 1;
const minScale = 0.05;
const maxScale = 3;

// =====================
// RESPONSIVE LAYOUT
// =====================
let GAP       = 20;
let COL_WIDTH = 260;
let NUM_COLS  = 4;

function updateResponsiveLayout() {
  const w = window.innerWidth;

  if (w < 480) {
    NUM_COLS  = 1;
    GAP       = 12;
    COL_WIDTH = w - 32;
  } else if (w < 768) {
    NUM_COLS  = 2;
    GAP       = 14;
    COL_WIDTH = Math.floor((w - GAP * (NUM_COLS + 1)) / NUM_COLS);
  } else if (w < 1100) {
    NUM_COLS  = 3;
    GAP       = 16;
    COL_WIDTH = Math.floor((w - GAP * (NUM_COLS + 1)) / NUM_COLS);
  } else {
    NUM_COLS  = 4;
    GAP       = 20;
    COL_WIDTH = 260;
  }
}

updateResponsiveLayout();

// =====================
// ITEMS ARRAY
// =====================
let items = [];

// =====================
// LOAD POSTERS FROM SUPABASE
// =====================
async function loadPosters() {
  const { data, error } = await db
    .from("posters")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Failed to load posters:", error.message);
    return;
  }

  items = data.map(row => {
    const item = {
      img: new Image(),
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      loaded: false,
      span: row.span || 1,
      title: row.title || "",
    };

    item.img.onload = () => {
      item.loaded = true;
      relayout();
    };

    item.img.crossOrigin = "anonymous";
    item.img.src = row.src;
    return item;
  });

  document.getElementById("imageCount").innerText = `${items.length} posters`;
  relayout();
}

// =====================
// LAYOUT (BIN PACKING)
// =====================
function relayout() {
  if (items.length === 0) return;

  const colHeights = new Array(NUM_COLS).fill(0);

  items.forEach(item => {
    const span    = Math.min(item.span || 1, NUM_COLS);
    const posterW = span * COL_WIDTH + (span - 1) * GAP;

    const posterH = item.img.naturalWidth > 0
      ? Math.round((item.img.naturalHeight / item.img.naturalWidth) * posterW)
      : posterW; // square placeholder until loaded

    item.width  = posterW;
    item.height = posterH;

    // Find best column group (lowest combined max height)
    let bestCol    = 0;
    let bestHeight = Infinity;

    for (let c = 0; c <= NUM_COLS - span; c++) {
      const maxH = Math.max(...colHeights.slice(c, c + span));
      if (maxH < bestHeight) {
        bestHeight = maxH;
        bestCol    = c;
      }
    }

    item.x = bestCol * (COL_WIDTH + GAP);
    item.y = bestHeight === 0 ? 0 : bestHeight + GAP;

    for (let c = bestCol; c < bestCol + span; c++) {
      colHeights[c] = item.y + item.height;
    }
  });
}

// =====================
// ROUNDED RECT HELPER
// =====================
function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// =====================
// DRAW GRID DOTS
// =====================
function drawGrid() {
  const spacing = 30;
  ctx.fillStyle = "rgba(124,180,255,0.12)";
  const startX = -((cameraX % spacing) + spacing);
  const startY = -((cameraY % spacing) + spacing);
  for (let x = startX; x < canvas.width + spacing; x += spacing) {
    for (let y = startY; y < canvas.height + spacing; y += spacing) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// =====================
// MAIN DRAW LOOP
// =====================
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  items.forEach(item => {
    const sx = (item.x - cameraX) * scale;
    const sy = (item.y - cameraY) * scale;
    const sw = item.width  * scale;
    const sh = item.height * scale;
    const r  = 8 * scale;

    // Shadow
    ctx.save();
    ctx.shadowColor   = "rgba(0,0,0,0.55)";
    ctx.shadowBlur    = 24 * scale;
    ctx.shadowOffsetX = 4  * scale;
    ctx.shadowOffsetY = 8  * scale;
    ctx.fillStyle     = "#1a2235";
    roundedRect(sx, sy, sw, sh, r);
    ctx.fill();
    ctx.restore();

    if (item.loaded) {
      // Cover fit — no stretching, crops overflow
      ctx.save();
      roundedRect(sx, sy, sw, sh, r);
      ctx.clip();

      const imgAspect = item.img.naturalWidth / item.img.naturalHeight;
      const boxAspect = sw / sh;
      let drawW, drawH, drawX, drawY;

      if (imgAspect > boxAspect) {
        drawH = sh;
        drawW = sh * imgAspect;
        drawX = sx - (drawW - sw) / 2;
        drawY = sy;
      } else {
        drawW = sw;
        drawH = sw / imgAspect;
        drawX = sx;
        drawY = sy - (drawH - sh) / 2;
      }

      ctx.drawImage(item.img, drawX, drawY, drawW, drawH);
      ctx.restore();

      // Shine overlay
      ctx.save();
      roundedRect(sx, sy, sw, sh * 0.4, 0);
      ctx.clip();
      const shine = ctx.createLinearGradient(sx, sy, sx, sy + sh * 0.4);
      shine.addColorStop(0, "rgba(255,255,255,0.07)");
      shine.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = shine;
      ctx.fillRect(sx, sy, sw, sh * 0.4);
      ctx.restore();

      // Border
      ctx.save();
      roundedRect(sx, sy, sw, sh, r);
      ctx.strokeStyle = "rgba(255,255,255,0.09)";
      ctx.lineWidth   = 1;
      ctx.stroke();
      ctx.restore();

    } else {
      // Shimmer placeholder while loading
      ctx.save();
      roundedRect(sx, sy, sw, sh, r);
      ctx.clip();
      const shimmer = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
      shimmer.addColorStop(0,   "#1a2235");
      shimmer.addColorStop(0.5, "#1f2d45");
      shimmer.addColorStop(1,   "#1a2235");
      ctx.fillStyle = shimmer;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = "rgba(255,255,255,0.13)";
      ctx.font      = `${12 * scale}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("Loading...", sx + sw / 2, sy + sh / 2);
      ctx.restore();
    }
  });

  requestAnimationFrame(draw);
}

// =====================
// MOUSE EVENTS (desktop)
// =====================
canvas.addEventListener("mousedown", (e) => {
  isDragging = true;
  startX = e.clientX;
  startY = e.clientY;
});
canvas.addEventListener("mouseup",    () => { isDragging = false; });
canvas.addEventListener("mouseleave", () => { isDragging = false; });
canvas.addEventListener("mousemove",  (e) => {
  if (!isDragging) return;
  cameraX -= (e.clientX - startX) / scale;
  cameraY -= (e.clientY - startY) / scale;
  startX = e.clientX;
  startY = e.clientY;
});

canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const prevScale  = scale;
  const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
  scale *= zoomFactor;
  scale = Math.min(Math.max(scale, minScale), maxScale);
  cameraX += e.clientX / prevScale - e.clientX / scale;
  cameraY += e.clientY / prevScale - e.clientY / scale;
}, { passive: false });

// =====================
// TOUCH EVENTS (mobile)
// =====================
let lastTouchX    = 0;
let lastTouchY    = 0;
let lastPinchDist = null;

function getTouchDist(touches) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.sqrt(dx * dx + dy * dy);
}

function getTouchMidpoint(touches) {
  return {
    x: (touches[0].clientX + touches[1].clientX) / 2,
    y: (touches[0].clientY + touches[1].clientY) / 2,
  };
}

canvas.addEventListener("touchstart", (e) => {
  e.preventDefault();
  if (e.touches.length === 1) {
    isDragging = true;
    lastTouchX = e.touches[0].clientX;
    lastTouchY = e.touches[0].clientY;
  } else if (e.touches.length === 2) {
    isDragging    = false;
    lastPinchDist = getTouchDist(e.touches);
  }
}, { passive: false });

canvas.addEventListener("touchmove", (e) => {
  e.preventDefault();

  if (e.touches.length === 1 && isDragging) {
    const dx   = e.touches[0].clientX - lastTouchX;
    const dy   = e.touches[0].clientY - lastTouchY;
    cameraX   -= dx / scale;
    cameraY   -= dy / scale;
    lastTouchX = e.touches[0].clientX;
    lastTouchY = e.touches[0].clientY;

  } else if (e.touches.length === 2) {
    const dist = getTouchDist(e.touches);
    const mid  = getTouchMidpoint(e.touches);

    if (lastPinchDist !== null) {
      const prevScale = scale;
      scale *= dist / lastPinchDist;
      scale  = Math.min(Math.max(scale, minScale), maxScale);
      cameraX += mid.x / prevScale - mid.x / scale;
      cameraY += mid.y / prevScale - mid.y / scale;
    }

    lastPinchDist = dist;
  }
}, { passive: false });

canvas.addEventListener("touchend", (e) => {
  e.preventDefault();
  if (e.touches.length === 0) {
    isDragging    = false;
    lastPinchDist = null;
  } else if (e.touches.length === 1) {
    lastPinchDist = null;
    lastTouchX    = e.touches[0].clientX;
    lastTouchY    = e.touches[0].clientY;
    isDragging    = true;
  }
}, { passive: false });

// =====================
// CENTER BUTTON
// =====================
const centerBtn = document.getElementById("centerBtn");

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

centerBtn.addEventListener("click", () => {
  if (items.length === 0) return;

  const maxX = Math.max(...items.map(i => i.x + i.width));
  const maxY = Math.max(...items.map(i => i.y + i.height));

  const padding     = 60;
  const fitScaleX   = (canvas.width  - padding * 2) / maxX;
  const fitScaleY   = (canvas.height - padding * 2) / maxY;
  const targetScale = Math.min(fitScaleX, fitScaleY, 1);

  const targetCameraX = (maxX / 2) - (canvas.width  / 2) / targetScale;
  const targetCameraY = (maxY / 2) - (canvas.height / 2) / targetScale;

  const startCameraX = cameraX;
  const startCameraY = cameraY;
  const startScale   = scale;
  const duration     = 700;
  const startTime    = performance.now();

  function animateCenter(now) {
    const t    = Math.min((now - startTime) / duration, 1);
    const ease = easeInOut(t);
    scale   = startScale   + (targetScale   - startScale)   * ease;
    cameraX = startCameraX + (targetCameraX - startCameraX) * ease;
    cameraY = startCameraY + (targetCameraY - startCameraY) * ease;
    if (t < 1) requestAnimationFrame(animateCenter);
  }

  requestAnimationFrame(animateCenter);
});

// =====================
// START
// =====================
draw();        // start render loop immediately
loadPosters(); // fetch from Supabase and populate