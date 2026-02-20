const canvas = document.getElementById("canvas");
const ctx    = canvas.getContext("2d");

canvas.width  = window.innerWidth;
canvas.height = window.innerHeight;

window.addEventListener("resize", () => {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
  updateResponsiveLayout();
  relayout();
});

// =====================
// SUPABASE
// =====================
const SUPABASE_URL = "https://ssbrllexbnmrgbpoisgj.supabase.co";
const SUPABASE_KEY = "sb_publishable_4ur2Z6hdioon4bt834Y4Lw_ozdEV7SS";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// =====================
// CAMERA — horizontal only
// =====================
let   cameraX    = 0;
const cameraY    = 0;
let   isDragging = false;
let   startX, startY;
let   scale      = 0.5;
const minScale   = 0.5;
const maxScale   = 4;

// =====================
// WORLD SPACE CONSTANTS
// =====================
const WORLD_RAIL_Y   = 60;
const WORLD_FLOOR_Y  = 1500;
const WORLD_WALL_MID = WORLD_RAIL_Y + (WORLD_FLOOR_Y - WORLD_RAIL_Y) * 0.42;

// =====================
// RESPONSIVE COLUMNS
// =====================
let NUM_COLS  = 4;
let COL_WIDTH = 260;
let GAP       = 40;

function updateResponsiveLayout() {
  const w = window.innerWidth;
  if (w < 500) {
    NUM_COLS = 1; GAP = 20;
    COL_WIDTH = Math.max(120, w - GAP * 2);
  } else if (w < 800) {
    NUM_COLS = 2; GAP = 28;
    COL_WIDTH = Math.max(120, Math.floor((w - GAP * 3) / 2));
  } else if (w < 1200) {
    NUM_COLS = 3; GAP = 36;
    COL_WIDTH = Math.max(120, Math.floor((w - GAP * 4) / 3));
  } else {
    NUM_COLS = 4; GAP = 40;
    COL_WIDTH = 260;
  }
}
updateResponsiveLayout();

let items = [];

// =====================
// LOAD
// =====================
async function loadPosters() {
  const { data, error } = await db
    .from("posters").select("*").order("created_at", { ascending: true });
  if (error) { console.error(error.message); return; }

  items = data.map(row => ({
    img: new Image(), x: 0, y: 0,
    width: 0, height: 0, loaded: false,
    span: row.span || 1, title: row.title || "",
  }));

  data.forEach((row, i) => {
    items[i].img.crossOrigin = "anonymous";
    items[i].img.onload = () => { items[i].loaded = true; relayout(); };
    items[i].img.src = row.src;
  });

  document.getElementById("imageCount").innerText = `${items.length} works`;
  relayout();
}

// =====================
// LAYOUT
// All positions in WORLD space.
// Each poster gets a UNIQUE column — no overlapping.
// =====================
// =====================
// LAYOUT
// =====================
function relayout() {
  if (items.length === 0) return;
  updateResponsiveLayout();

  items.forEach(item => {
    const span = Math.min(item.span || 1, NUM_COLS);
    item.width = span * COL_WIDTH + (span - 1) * GAP;
    item.height = item.img.naturalWidth > 0
      ? Math.round((item.img.naturalHeight / item.img.naturalWidth) * item.width)
      : item.width * 0.75;
  });

  const leftMargin = GAP * 2;
  const verticalOffset = 100; // INCREASE THIS NUMBER TO MOVE IMAGES FURTHER DOWN
  
  let totalCols = 0; 

  items.forEach(item => {
    const span = Math.min(item.span || 1, NUM_COLS);

    item.x = leftMargin + totalCols * (COL_WIDTH + GAP);
    
    // We add the verticalOffset here to push them down from the center
    item.y = (WORLD_WALL_MID - item.height / 2) + verticalOffset;

    totalCols += span;
  });
}
relayout();

// =====================
// COORDINATE HELPERS
// =====================
function toScreenX(wx) { return (wx - cameraX) * scale; }
function toScreenY(wy) { return wy * scale; }

// =====================
// DRAW WALL
// =====================
function drawGalleryWall() {
  const w       = canvas.width;
  const h       = canvas.height;
  const floorSY = toScreenY(WORLD_FLOOR_Y);
  const railSY  = toScreenY(WORLD_RAIL_Y);
  const wallH   = Math.max(floorSY, 0);

  // Wall base
  ctx.fillStyle = "#ede8df";
  ctx.fillRect(0, 0, w, wallH);

  // Plaster texture
  for (let i = 0; i < 6; i++) {
    const ox = ((-cameraX * scale * 0.3 + i * 137) % w + w) % w;
    const oy = railSY + i * 90 * scale;
    const sz = (280 + i * 110) * scale;
    const g  = ctx.createRadialGradient(ox, oy, 0, ox, oy, sz);
    g.addColorStop(0, `rgba(${i%2===0?"255,250,240":"180,165,140"},0.04)`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, wallH);
  }

  // Top-down light
  const wl = ctx.createLinearGradient(0, 0, 0, wallH);
  wl.addColorStop(0,    "rgba(255,252,240,0.18)");
  wl.addColorStop(0.25, "rgba(255,248,230,0.06)");
  wl.addColorStop(0.7,  "rgba(0,0,0,0)");
  wl.addColorStop(1,    "rgba(0,0,0,0.08)");
  ctx.fillStyle = wl; ctx.fillRect(0, 0, w, wallH);

  // Edge shadows
  const ls = ctx.createLinearGradient(0, 0, 100, 0);
  ls.addColorStop(0, "rgba(0,0,0,0.09)"); ls.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = ls; ctx.fillRect(0, 0, 100, wallH);
  const rs = ctx.createLinearGradient(w-100, 0, w, 0);
  rs.addColorStop(0, "rgba(0,0,0,0)"); rs.addColorStop(1, "rgba(0,0,0,0.09)");
  ctx.fillStyle = rs; ctx.fillRect(w-100, 0, 100, wallH);

  // Spotlights
  const spotSp  = 420;
  const spotOff = ((-cameraX * scale) % spotSp + spotSp) % spotSp - spotSp;
  for (let sx = spotOff; sx < w + spotSp; sx += spotSp) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx - 170, wallH);
    ctx.lineTo(sx + 170, wallH);
    ctx.closePath();
    const cone = ctx.createLinearGradient(sx, 0, sx, wallH);
    cone.addColorStop(0, "rgba(255,252,230,0.12)");
    cone.addColorStop(0.6, "rgba(255,248,220,0.04)");
    cone.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = cone; ctx.fill(); ctx.restore();

    const midY = railSY + (wallH - railSY) * 0.5;
    const spot = ctx.createRadialGradient(sx, midY, 0, sx, midY, 240 * scale);
    spot.addColorStop(0, "rgba(255,252,235,0.13)");
    spot.addColorStop(0.5, "rgba(255,248,220,0.04)");
    spot.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = spot; ctx.fillRect(0, 0, w, wallH);
  }

  // Cornice
  const cH = Math.max(10, 16 * scale);
  const cg = ctx.createLinearGradient(0, 0, 0, cH);
  cg.addColorStop(0, "#d4cfc6"); cg.addColorStop(1, "#ede8df");
  ctx.fillStyle = cg; ctx.fillRect(0, 0, w, cH);
  ctx.fillStyle = "rgba(0,0,0,0.1)"; ctx.fillRect(0, cH, w, 2);

  // Picture rail
  const rH = Math.max(4, 7 * scale);
  const rg = ctx.createLinearGradient(0, railSY, 0, railSY + rH);
  rg.addColorStop(0, "#b8a88a"); rg.addColorStop(0.4, "#d4c4a8"); rg.addColorStop(1, "#9a8a70");
  ctx.fillStyle = rg; ctx.fillRect(0, railSY, w, rH);
  ctx.fillStyle = "rgba(255,255,255,0.3)"; ctx.fillRect(0, railSY, w, 1.5);
  ctx.fillStyle = "rgba(0,0,0,0.15)"; ctx.fillRect(0, railSY + rH, w, 2);

  // Baseboard
  const bH = Math.max(8, 20 * scale);
  const bg = ctx.createLinearGradient(0, floorSY - bH, 0, floorSY);
  bg.addColorStop(0, "#d8d0c4"); bg.addColorStop(0.5, "#e8e2d8"); bg.addColorStop(1, "#c8c0b4");
  ctx.fillStyle = bg; ctx.fillRect(0, floorSY - bH, w, bH);
  ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.fillRect(0, floorSY - bH, w, 1.5);
  ctx.fillStyle = "rgba(0,0,0,0.14)"; ctx.fillRect(0, floorSY - 2, w, 2);

  // Marble floor
  if (floorSY < h) {
    const mg = ctx.createLinearGradient(0, floorSY, 0, h);
    mg.addColorStop(0, "#d4ccbe"); mg.addColorStop(0.3, "#c8c0b2"); mg.addColorStop(1, "#b0a898");
    ctx.fillStyle = mg; ctx.fillRect(0, floorSY, w, h - floorSY);

    ctx.save();
    ctx.rect(0, floorSY, w, h - floorSY);
    ctx.clip();
    for (let i = 0; i < 8; i++) {
      const vx = ((-cameraX * scale * 0.5 + i * 193) % (w*1.5) + w*1.5) % (w*1.5) - w*0.25;
      const vy = floorSY + (i * 57) % Math.max(1, h - floorSY);
      ctx.beginPath();
      ctx.moveTo(vx, floorSY);
      ctx.bezierCurveTo(vx+60, vy+20, vx-40, vy+60, vx+80, h);
      ctx.strokeStyle = `rgba(${i%2===0?"255,252,245":"180,170,155"},${0.06+(i%3)*0.03})`;
      ctx.lineWidth = 1 + (i%3)*0.8;
      ctx.stroke();
    }
    ctx.restore();

    // Spotlight reflections
    for (let sx = spotOff; sx < w + spotSp; sx += spotSp) {
      const r = ctx.createRadialGradient(sx, floorSY, 0, sx, floorSY+80, 280);
      r.addColorStop(0,   "rgba(255,255,245,0.5)");
      r.addColorStop(0.3, "rgba(255,252,235,0.18)");
      r.addColorStop(1,   "rgba(0,0,0,0)");
      ctx.fillStyle = r; ctx.fillRect(0, floorSY, w, h-floorSY);
    }

    const sh = ctx.createLinearGradient(0, floorSY, 0, floorSY+(h-floorSY)*0.5);
    sh.addColorStop(0, "rgba(255,255,245,0.32)"); sh.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sh; ctx.fillRect(0, floorSY, w, h-floorSY);

    const fd = ctx.createLinearGradient(0, floorSY, 0, h);
    fd.addColorStop(0, "rgba(0,0,0,0)"); fd.addColorStop(1, "rgba(0,0,0,0.2)");
    ctx.fillStyle = fd; ctx.fillRect(0, floorSY, w, h-floorSY);

    // Artwork floor reflections
    items.forEach(item => {
      if (!item.loaded) return;
      const sx = toScreenX(item.x);
      const sy = toScreenY(item.y);
      const sw = item.width  * scale;
      const sh = item.height * scale;
      if (sx+sw < 0 || sx > w) return;
      const dist = Math.max(0, sy+sh - floorSY);
      const op   = Math.max(0, 0.12 - dist/(h*0.3));
      if (op <= 0) return;
      ctx.save();
      ctx.rect(0, floorSY, w, h-floorSY);
      ctx.clip();
      ctx.globalAlpha = op;
      ctx.transform(1, 0, 0, -1, 0, floorSY*2);
      ctx.drawImage(item.img, sx, sy, sw, sh);
      ctx.restore();
    });
  }

  // Vignette
  const vg = ctx.createRadialGradient(w/2, h/2, h*0.2, w/2, h/2, h*0.9);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.2)");
  ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
}

// =====================
// ROUNDED RECT
// =====================
function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x+r, y); ctx.lineTo(x+w-r, y);
  ctx.quadraticCurveTo(x+w, y, x+w, y+r);
  ctx.lineTo(x+w, y+h-r);
  ctx.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
  ctx.lineTo(x+r, y+h);
  ctx.quadraticCurveTo(x, y+h, x, y+h-r);
  ctx.lineTo(x, y+r);
  ctx.quadraticCurveTo(x, y, x+r, y);
  ctx.closePath();
}

// =====================
// DRAW POSTER
// =====================
function drawPoster(item) {
  const sx = toScreenX(item.x);
  const sy = toScreenY(item.y);
  const sw = item.width  * scale;
  const sh = item.height * scale;
  const r  = 2 * scale;

  if (sx+sw < 0 || sx > canvas.width) return;

  // Shadow
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.4)";
  ctx.shadowBlur  = 36*scale;
  ctx.shadowOffsetX = 5*scale; ctx.shadowOffsetY = 10*scale;
  ctx.fillStyle   = "#1a1410";
  roundedRect(sx, sy, sw, sh, r); ctx.fill();
  ctx.restore();

  // Frame
  const fs = 10 * scale;
  ctx.save();
  const fg = ctx.createLinearGradient(sx, sy, sx+sw, sy+sh);
  fg.addColorStop(0, "#2a2218"); fg.addColorStop(0.5, "#3a3025"); fg.addColorStop(1, "#1e1a12");
  ctx.fillStyle = fg;
  roundedRect(sx-fs, sy-fs, sw+fs*2, sh+fs*2, r+fs*0.5); ctx.fill();
  ctx.strokeStyle = "rgba(255,240,200,0.11)"; ctx.lineWidth = 1.5;
  roundedRect(sx-fs, sy-fs, sw+fs*2, sh+fs*2, r+fs*0.5); ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.lineWidth = 1;
  roundedRect(sx-fs*0.3, sy-fs*0.3, sw+fs*0.6, sh+fs*0.6, r); ctx.stroke();
  ctx.restore();

  if (item.loaded) {
    ctx.save();
    roundedRect(sx, sy, sw, sh, r); ctx.clip();
    const ia = item.img.naturalWidth / item.img.naturalHeight;
    const ba = sw / sh;
    let dw, dh, dx, dy;
    if (ia > ba) { dh=sh; dw=sh*ia; dx=sx-(dw-sw)/2; dy=sy; }
    else         { dw=sw; dh=sw/ia; dx=sx; dy=sy-(dh-sh)/2; }
    ctx.drawImage(item.img, dx, dy, dw, dh);
    const gl = ctx.createLinearGradient(sx, sy, sx, sy+sh);
    gl.addColorStop(0,   "rgba(255,248,230,0.07)");
    gl.addColorStop(0.4, "rgba(0,0,0,0)");
    gl.addColorStop(1,   "rgba(0,0,0,0.05)");
    ctx.fillStyle = gl; ctx.fillRect(sx, sy, sw, sh);
    ctx.restore();

  } else {
    ctx.save();
    roundedRect(sx, sy, sw, sh, r); ctx.clip();
    ctx.fillStyle = "#e8e4dc"; ctx.fillRect(sx, sy, sw, sh);
    ctx.fillStyle = "rgba(100,90,75,0.25)";
    ctx.font = `${11*scale}px 'DM Sans', sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("Loading…", sx+sw/2, sy+sh/2);
    ctx.restore();
  }
}

// =====================
// DRAW LOOP
// =====================
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGalleryWall();
  items.forEach(drawPoster);
  requestAnimationFrame(draw);
}

// =====================
// MOUSE
// =====================
canvas.addEventListener("mousedown", e => { isDragging=true; startX=e.clientX; startY=e.clientY; });
canvas.addEventListener("mouseup",   () => { isDragging=false; });
canvas.addEventListener("mouseleave",() => { isDragging=false; });
canvas.addEventListener("mousemove", e => {
  if (!isDragging) return;
  cameraX -= (e.clientX - startX) / scale;
  startX=e.clientX; startY=e.clientY;
});

// canvas.addEventListener("wheel", e => {
//   e.preventDefault();
//   const prev = scale;
//   scale = Math.min(Math.max(scale*(e.deltaY<0?1.1:0.9), minScale), maxScale);
//   console.log(scale)
//   cameraX += e.clientX/prev - e.clientX/scale;
// }, { passive: false });

// =====================
// TOUCH
// =====================
let lastTouchX=0, lastTouchY=0, lastPinchDist=null;
const getTouchDist = t => Math.hypot(t[0].clientX-t[1].clientX, t[0].clientY-t[1].clientY);
const getTouchMid  = t => ({ x:(t[0].clientX+t[1].clientX)/2, y:(t[0].clientY+t[1].clientY)/2 });

canvas.addEventListener("touchstart", e => {
  e.preventDefault();
  if (e.touches.length===1) { isDragging=true; lastTouchX=e.touches[0].clientX; lastTouchY=e.touches[0].clientY; }
  else if (e.touches.length===2) { isDragging=false; lastPinchDist=getTouchDist(e.touches); }
}, { passive:false });

canvas.addEventListener("touchmove", e => {
  e.preventDefault();
  if (e.touches.length===1 && isDragging) {
    cameraX -= (e.touches[0].clientX - lastTouchX) / scale;
    lastTouchX=e.touches[0].clientX; lastTouchY=e.touches[0].clientY;
  } else if (e.touches.length===2) {
    const dist=getTouchDist(e.touches), mid=getTouchMid(e.touches);
    if (lastPinchDist) {
      const prev=scale;
      scale=Math.min(Math.max(scale*dist/lastPinchDist, minScale), maxScale);
      cameraX += mid.x/prev - mid.x/scale;
    }
    lastPinchDist=dist;
  }
}, { passive:false });

canvas.addEventListener("touchend", e => {
  e.preventDefault();
  if (e.touches.length===0) { isDragging=false; lastPinchDist=null; }
  else if (e.touches.length===1) { lastPinchDist=null; lastTouchX=e.touches[0].clientX; isDragging=true; }
}, { passive:false });

// =====================
// CENTER BUTTON
// =====================
const centerBtn = document.getElementById("centerBtn");
function easeInOut(t) { return t<0.5 ? 2*t*t : -1+(4-2*t)*t; }

centerBtn.addEventListener("click", () => {
  if (!items.length) return;
  const minX = Math.min(...items.map(i => i.x));
  const maxX = Math.max(...items.map(i => i.x + i.width));
  const totalW = maxX - minX;
  const targetScale = Math.min((canvas.width - 160) / totalW, 1);
  const targetCamX  = minX - (canvas.width/targetScale - totalW)/2;

  const s0=scale, c0=cameraX;
  const dur=700, t0=performance.now();
  function anim(now) {
    const t=Math.min((now-t0)/dur,1), e=easeInOut(t);
    scale   = 0.5;
    cameraX = c0+(targetCamX-c0)*e;
    if (t<1) requestAnimationFrame(anim);
  }
  requestAnimationFrame(anim);
});

draw();
loadPosters();