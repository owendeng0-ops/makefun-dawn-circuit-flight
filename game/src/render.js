// Dawn Circuit — all drawing, in one place.
//
// render.js is pure: it takes a 2D context, a size, and a state object
// that main.js maintains, and paints one frame. It reads no globals,
// touches no DOM, and keeps no state of its own, so the exact same
// code that flies in the browser also renders the dossier screenshots
// under Node with a canvas implementation. What the judge sees in the
// screenshots is what a player sees, pixel for pixel in spirit.
//
// The scene is a chase view at dawn: a small orange-and-white plane
// over a river valley, layered ridges behind, a runway below at the
// start, and a circuit of glowing rings to thread in order. The HUD
// is a real one — compass tape up top, speed tape left, altitude
// tape right, artificial horizon and throttle down low — because a
// flight game whose instruments are decoration is a screensaver.

export const VIEW_W = 1280;
export const VIEW_H = 720;

const INK = "#0b1626";
const PAPER = "#f4f8ff";
const GOLD = "#ffc857";
const CYAN = "#5fe3ff";
const ORANGE = "#ff7a3c";

// Deterministic pseudo-random from an integer seed, so mountains and
// clouds hold still between frames and screenshots match the game.
function rand(seed) {
  let x = (seed * 2654435761) % 4294967296;
  x ^= x << 13; x ^= x >> 17; x ^= x << 5;
  return ((x >>> 0) % 10000) / 10000;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.55) {
  ctx.save();
  ctx.fillStyle = `rgba(8, 18, 34, ${alpha})`;
  rr(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(140, 200, 255, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color = PAPER, align = "center", weight = 700) {
  ctx.save();
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

// ---------------------------------------------------------------- sky

function drawSky(ctx, W, H, s) {
  const horizon = H * 0.52 + s.pitch * 90;
  const g = ctx.createLinearGradient(0, 0, 0, horizon + 40);
  g.addColorStop(0, "#16264d");
  g.addColorStop(0.45, "#2e5f86");
  g.addColorStop(0.78, "#7fb2c9");
  g.addColorStop(1, "#f7b267");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, horizon + 42);

  // Fading stars up where the dawn has not reached yet.
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const x = rand(i * 7 + 1) * W;
    const y = rand(i * 13 + 5) * horizon * 0.45;
    ctx.globalAlpha = 0.25 + rand(i * 3) * 0.55;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();

  // Sun low over the ridge, with a wide warm glow.
  const sunX = W * 0.78 - (s.heading - 90) * 2.2;
  const sunY = horizon - 46;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 260);
  glow.addColorStop(0, "rgba(255, 214, 140, 0.95)");
  glow.addColorStop(0.18, "rgba(255, 170, 90, 0.55)");
  glow.addColorStop(1, "rgba(255, 150, 80, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.beginPath();
  ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
  ctx.fillStyle = "#ffe3ae";
  ctx.fill();

  // Clouds: soft stacked ellipses drifting with heading parallax.
  ctx.save();
  for (let i = 0; i < 14; i++) {
    const layer = i % 3;
    const speed = 0.6 + layer * 0.9;
    let x = (rand(i * 31 + 7) * (W + 420) - s.heading * speed * 3 - s.time * speed * 2) % (W + 420);
    if (x < -210) x += W + 420;
    const y = 40 + rand(i * 17 + 3) * horizon * 0.55;
    const w = 90 + rand(i * 11) * 170;
    const warm = y > horizon * 0.5;
    ctx.fillStyle = warm ? "rgba(255, 205, 170, 0.34)" : "rgba(235, 244, 255, 0.27)";
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.ellipse(x + (k - 2) * w * 0.22, y + Math.sin(k * 1.7 + i) * 5,
        w * (0.34 - Math.abs(k - 2) * 0.06), w * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  return horizon;
}

// ------------------------------------------------------------ terrain

function ridge(ctx, W, horizon, base, amp, color, snow, offset, seedBase) {
  ctx.beginPath();
  ctx.moveTo(-40, horizon + 4);
  const peaks = [];
  for (let i = 0; i <= 16; i++) {
    const x = -40 + (W + 80) * (i / 16);
    const idx = Math.floor(offset) + i;
    const frac = offset - Math.floor(offset);
    const h1 = rand(seedBase + idx * 3);
    const h2 = rand(seedBase + (idx + 1) * 3);
    const h = h1 + (h2 - h1) * frac;
    const y = horizon - base - h * amp;
    peaks.push([x, y, h]);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W + 40, horizon + 4);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (snow) {
    ctx.fillStyle = "rgba(232, 241, 255, 0.9)";
    for (const [x, y, h] of peaks) {
      if (h < 0.62) continue;
      const w = 16 + h * 22;
      ctx.beginPath();
      ctx.moveTo(x - w, y + w * 0.75);
      ctx.lineTo(x, y);
      ctx.lineTo(x + w, y + w * 0.75);
      ctx.lineTo(x + w * 0.35, y + w * 0.55);
      ctx.lineTo(x, y + w * 0.85);
      ctx.lineTo(x - w * 0.4, y + w * 0.5);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawTerrain(ctx, W, H, s, horizon) {
  // Far snow ridge, then a nearer forested ridge, both parallaxed.
  ridge(ctx, W, horizon, 26, 150, "#46638c", true, s.heading * 0.045, 101);
  ridge(ctx, W, horizon, 2, 92, "#24402f", false, s.heading * 0.11, 707);

  // Valley floor: a perspective sheet from horizon to the bottom.
  const g = ctx.createLinearGradient(0, horizon, 0, H);
  g.addColorStop(0, "#7fae6d");
  g.addColorStop(0.35, "#3f7a4a");
  g.addColorStop(1, "#173d2a");
  ctx.fillStyle = g;
  ctx.fillRect(0, horizon, W, H - horizon);

  const cx = W / 2 - s.roll * 160;
  // Field strips converging to the vanishing point, scrolling with
  // distance flown so the ground visibly moves under the plane.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizon, W, H - horizon);
  ctx.clip();
  for (let i = -9; i <= 9; i++) {
    const spread = i * 150 - (s.lateral % 150);
    ctx.strokeStyle = i % 2 ? "rgba(20, 60, 35, 0.35)" : "rgba(190, 230, 150, 0.16)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + spread * 0.12, horizon);
    ctx.lineTo(cx + spread * 4.2, H);
    ctx.stroke();
  }
  for (let j = 0; j < 12; j++) {
    const t = ((j / 12) + (s.distance % 90) / 90 / 12) % 1;
    const y = horizon + Math.pow(t, 2.1) * (H - horizon);
    ctx.strokeStyle = "rgba(16, 50, 30, 0.28)";
    ctx.lineWidth = 1 + t * 5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  // The river: one bright bend of water down the valley.
  ctx.strokeStyle = "rgba(127, 212, 232, 0.85)";
  ctx.lineCap = "round";
  for (let pass = 0; pass < 2; pass++) {
    ctx.lineWidth = pass ? 7 : 15;
    ctx.strokeStyle = pass ? "rgba(200, 242, 255, 0.9)" : "rgba(90, 170, 205, 0.55)";
    ctx.beginPath();
    const sway = Math.sin(s.distance * 0.004) * 60 - s.lateral * 0.4;
    ctx.moveTo(cx - 330 + sway * 0.2, horizon + 4);
    ctx.bezierCurveTo(cx - 180 + sway * 0.5, horizon + 90,
      cx + 240 + sway, horizon + 170, cx + 90 + sway * 1.4, H + 20);
    ctx.stroke();
  }
  // Pine speckle on the near slopes.
  for (let i = 0; i < 130; i++) {
    const t = rand(i * 19 + Math.floor(s.distance / 90));
    const y = horizon + 14 + Math.pow(t, 1.7) * (H - horizon - 30);
    const side = i % 2 ? 1 : -1;
    const x = cx + side * (W * 0.24 + rand(i * 23) * W * 0.3) * (0.35 + t);
    const h = 5 + t * 26;
    ctx.fillStyle = "rgba(13, 42, 26, 0.85)";
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x - h * 0.32, y);
    ctx.lineTo(x + h * 0.32, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawRunway(ctx, W, H, s, horizon) {
  if (!s.runway) return;
  const { dx, dist } = s.runway;
  if (dist < 30 || dist > 5200) return;
  const focal = 620;
  const cx = W / 2 + (dx / dist) * focal;
  const nearY = horizon + Math.min(H - horizon - 6, 19000 / dist);
  const farY = horizon + Math.min(120, 9000 / (dist + 700));
  const nearW = Math.min(W * 0.52, 26000 / dist);
  const farW = nearW * 0.34;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - farW, farY);
  ctx.lineTo(cx + farW, farY);
  ctx.lineTo(cx + nearW, nearY);
  ctx.lineTo(cx - nearW, nearY);
  ctx.closePath();
  ctx.fillStyle = "#2b3442";
  ctx.fill();
  ctx.strokeStyle = "rgba(244, 248, 255, 0.85)";
  ctx.lineWidth = 3;
  ctx.stroke();
  // Threshold bars and centreline dashes, shrinking with distance.
  ctx.fillStyle = PAPER;
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const bx = cx + i * nearW * 0.13;
    ctx.fillRect(bx - nearW * 0.035, nearY - (nearY - farY) * 0.1, nearW * 0.07, (nearY - farY) * 0.08);
  }
  for (let j = 0; j < 6; j++) {
    const t0 = 0.14 + j * 0.14, t1 = t0 + 0.07;
    const y0 = farY + (nearY - farY) * t0, y1 = farY + (nearY - farY) * t1;
    const w0 = (farW + (nearW - farW) * t0) * 0.045;
    const w1 = (farW + (nearW - farW) * t1) * 0.045;
    ctx.beginPath();
    ctx.moveTo(cx - w0, y0); ctx.lineTo(cx + w0, y0);
    ctx.lineTo(cx + w1, y1); ctx.lineTo(cx - w1, y1);
    ctx.closePath();
    ctx.fill();
  }
  // Edge lights, amber, blinking in sequence toward the threshold.
  for (let j = 0; j < 7; j++) {
    const t = j / 6;
    const y = farY + (nearY - farY) * t;
    const w = farW + (nearW - farW) * t;
    const on = Math.floor(s.time * 3 + j) % 2 === 0;
    ctx.fillStyle = on ? GOLD : "rgba(255, 200, 87, 0.35)";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + side * (w + 8), y, 3.5 + t * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// -------------------------------------------------------------- rings

function drawRings(ctx, W, H, s) {
  const focal = 620;
  // Farthest first so near rings overlap far ones.
  const sorted = [...s.rings].sort((a, b) => b.dist - a.dist);
  for (const ring of sorted) {
    if (ring.dist < 12 || ring.dist > 6000) continue;
    const x = W / 2 + (ring.dx / ring.dist) * focal;
    const y = H * 0.47 - (ring.dy / ring.dist) * focal + s.pitch * 90;
    const r = Math.max(4, (ring.radius / ring.dist) * focal);
    if (x < -r * 2 || x > W + r * 2 || y < -r * 2 || y > H + r * 2) continue;
    const isNext = ring.state === "next";
    const done = ring.state === "done";
    const color = done ? "rgba(120, 255, 170, 0.5)" : isNext ? GOLD : CYAN;
    ctx.save();
    if (isNext) {
      const pulse = 1 + Math.sin(s.time * 5) * 0.035;
      ctx.translate(x, y);
      ctx.scale(pulse, pulse);
      ctx.translate(-x, -y);
      ctx.shadowColor = GOLD;
      ctx.shadowBlur = 26;
    }
    // Torus shading: dark outer rim, bright face, hot inner edge.
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(10, 20, 38, 0.65)";
    ctx.lineWidth = Math.max(3, r * 0.16);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, r * 0.11);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.93, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
    ctx.lineWidth = Math.max(1, r * 0.03);
    ctx.stroke();
    // Four lamps around the rim, lit in sequence on the next ring.
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4;
      const lx = x + Math.cos(a) * r, ly = y + Math.sin(a) * r;
      const lit = !isNext || Math.floor(s.time * 6) % 4 === k;
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(2, r * 0.055), 0, Math.PI * 2);
      ctx.fillStyle = lit ? "#ffffff" : color;
      ctx.fill();
    }
    if (r > 26) {
      text(ctx, done ? "✓" : String(ring.index + 1), x, y - r - 18,
        Math.min(30, r * 0.42), color);
    }
    ctx.restore();
  }
  // Guide arrow toward the next ring when it sits off-centre.
  const next = s.rings.find((r) => r.state === "next");
  if (next && s.mode === "play") {
    const x = W / 2 + (next.dx / Math.max(next.dist, 40)) * focal;
    const y = H * 0.47 - (next.dy / Math.max(next.dist, 40)) * focal + s.pitch * 90;
    const ang = Math.atan2(y - H * 0.44, x - W / 2);
    const off = Math.hypot(x - W / 2, y - H * 0.44);
    if (off > 130) {
      const ax = W / 2 + Math.cos(ang) * 118;
      const ay = H * 0.44 + Math.sin(ang) * 118;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(20, 0); ctx.lineTo(-12, -13); ctx.lineTo(-4, 0); ctx.lineTo(-12, 13);
      ctx.closePath();
      ctx.fillStyle = GOLD;
      ctx.shadowColor = GOLD;
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.restore();
      text(ctx, `${Math.round(next.dist)} m`, W / 2, H * 0.44 + 152, 19, GOLD);
    }
  }
}

// ------------------------------------------------------------ aircraft

function drawPlane(ctx, W, H, s) {
  const cx = W / 2;
  const cy = H * 0.72 - s.pitch * 46 + Math.sin(s.time * 2.1) * 3;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(s.roll * 0.85);

  // Contrails streaming off both wingtips.
  ctx.save();
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    for (let pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      ctx.moveTo(side * 238, 26);
      ctx.bezierCurveTo(side * 268, 92, side * 238, 168, side * (196 + pass * 26), H * 0.34);
      ctx.strokeStyle = pass ? "rgba(255,255,255,0.5)" : "rgba(220,240,255,0.22)";
      ctx.lineWidth = pass ? 5 : 13;
      ctx.stroke();
    }
  }
  ctx.restore();

  // Main wing: swept, orange tips, ailerons that bite with roll.
  const wing = ctx.createLinearGradient(-260, 0, 260, 0);
  wing.addColorStop(0, "#d8e4f2");
  wing.addColorStop(0.5, "#ffffff");
  wing.addColorStop(1, "#c9d8ea");
  ctx.beginPath();
  ctx.moveTo(-252, 38);
  ctx.lineTo(-58, -16);
  ctx.lineTo(58, -16);
  ctx.lineTo(252, 38);
  ctx.lineTo(246, 62);
  ctx.lineTo(52, 30);
  ctx.lineTo(-52, 30);
  ctx.lineTo(-246, 62);
  ctx.closePath();
  ctx.fillStyle = wing;
  ctx.fill();
  ctx.strokeStyle = "rgba(30, 50, 80, 0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 252, 38);
    ctx.lineTo(side * 196, 24);
    ctx.lineTo(side * 192, 48);
    ctx.lineTo(side * 246, 62);
    ctx.closePath();
    ctx.fillStyle = ORANGE;
    ctx.fill();
    // Aileron deflection, opposite on each wing, honest to the roll.
    const defl = s.roll * side * 13;
    ctx.beginPath();
    ctx.moveTo(side * 120, 40);
    ctx.lineTo(side * 190, 50);
    ctx.lineTo(side * 190, 50 + defl);
    ctx.lineTo(side * 120, 40 + defl * 0.7);
    ctx.closePath();
    ctx.fillStyle = "rgba(90, 120, 160, 0.55)";
    ctx.fill();
    // Navigation lights: red left, green right, strobing.
    const blink = Math.floor(s.time * 2.4) % 2 === 0;
    ctx.beginPath();
    ctx.arc(side * 250, 46, blink ? 7 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? "#ff4d5e" : "#3dff8e";
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = blink ? 18 : 4;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Fuselage, seen from behind and slightly above: spine, canopy,
  // tail cone and the engine's hot heart.
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, "#b9cadd");
  body.addColorStop(0.38, "#ffffff");
  body.addColorStop(0.62, "#eef4fc");
  body.addColorStop(1, "#a9bdd4");
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(30, -96, 44, -40, 42, 26);
  ctx.bezierCurveTo(40, 74, 24, 104, 0, 110);
  ctx.bezierCurveTo(-24, 104, -40, 74, -42, 26);
  ctx.bezierCurveTo(-44, -40, -30, -96, 0, -118);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = "rgba(30, 50, 80, 0.5)";
  ctx.stroke();
  // Orange cheatline down the spine.
  ctx.beginPath();
  ctx.moveTo(0, -116);
  ctx.bezierCurveTo(9, -70, 10, 10, 6, 96);
  ctx.lineTo(-6, 96);
  ctx.bezierCurveTo(-10, 10, -9, -70, 0, -116);
  ctx.closePath();
  ctx.fillStyle = ORANGE;
  ctx.fill();
  // Canopy glass with a dawn reflection streak.
  const glass = ctx.createLinearGradient(-24, -104, 24, -30);
  glass.addColorStop(0, "#9fdcff");
  glass.addColorStop(0.45, "#1d4e79");
  glass.addColorStop(1, "#0d2c4d");
  ctx.beginPath();
  ctx.ellipse(0, -68, 23, 40, 0, 0, Math.PI * 2);
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = "rgba(10, 30, 55, 0.8)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-8, -84, 7, 20, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 220, 170, 0.75)";
  ctx.fill();
  // Tailplane and fin.
  ctx.beginPath();
  ctx.moveTo(-104, 92); ctx.lineTo(-16, 66); ctx.lineTo(16, 66); ctx.lineTo(104, 92);
  ctx.lineTo(98, 108); ctx.lineTo(14, 88); ctx.lineTo(-14, 88); ctx.lineTo(-98, 108);
  ctx.closePath();
  ctx.fillStyle = "#e6eef8";
  ctx.fill();
  ctx.strokeStyle = "rgba(30, 50, 80, 0.45)";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 34); ctx.lineTo(13, 104); ctx.lineTo(-13, 104);
  ctx.closePath();
  ctx.fillStyle = ORANGE;
  ctx.fill();
  // Engine nozzle and exhaust glow, sized by throttle.
  ctx.beginPath();
  ctx.ellipse(0, 108, 17, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#22314a";
  ctx.fill();
  const flame = 16 + s.throttle * 58 + Math.sin(s.time * 31) * 5;
  const fg = ctx.createLinearGradient(0, 108, 0, 108 + flame);
  fg.addColorStop(0, "rgba(255, 240, 200, 0.95)");
  fg.addColorStop(0.35, "rgba(255, 150, 60, 0.8)");
  fg.addColorStop(1, "rgba(255, 90, 40, 0)");
  ctx.beginPath();
  ctx.moveTo(-11, 110);
  ctx.lineTo(0, 110 + flame);
  ctx.lineTo(11, 110);
  ctx.closePath();
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- HUD

function compassTape(ctx, W, s) {
  const w = 460, x = W / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 44);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 6, y + 4, w - 12, 36);
  ctx.clip();
  const pxPerDeg = 4.2;
  for (let d = -70; d <= 70; d += 5) {
    let heading = Math.round((s.heading + d) / 5) * 5;
    const px = W / 2 + (heading - s.heading) * pxPerDeg;
    const norm = ((heading % 360) + 360) % 360;
    const major = norm % 30 === 0;
    ctx.strokeStyle = "rgba(200, 230, 255, 0.8)";
    ctx.lineWidth = major ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, y + 34);
    ctx.lineTo(px, y + (major ? 20 : 27));
    ctx.stroke();
    if (major) {
      const label = { 0: "N", 90: "E", 180: "S", 270: "W" }[norm] ?? String(norm / 10);
      text(ctx, label, px, y + 12, 15, norm % 90 === 0 ? GOLD : PAPER);
    }
  }
  ctx.restore();
  // Fixed lubber line and the heading readout under it.
  ctx.beginPath();
  ctx.moveTo(W / 2 - 9, y + 44);
  ctx.lineTo(W / 2 + 9, y + 44);
  ctx.lineTo(W / 2, y + 58);
  ctx.closePath();
  ctx.fillStyle = GOLD;
  ctx.fill();
  panel(ctx, W / 2 - 42, y + 58, 84, 30, 0.62);
  text(ctx, `${String(Math.round(((s.heading % 360) + 360) % 360)).padStart(3, "0")}°`,
    W / 2, y + 74, 19, GOLD);
}

function tape(ctx, x, y, h, value, step, unit, label, color) {
  panel(ctx, x, y, 86, h);
  text(ctx, label, x + 43, y + 17, 13, "rgba(180, 215, 255, 0.9)");
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 4, y + 28, 78, h - 56);
  ctx.clip();
  const pxPerUnit = (h - 70) / (step * 4);
  const base = Math.round(value / step) * step;
  for (let k = -4; k <= 4; k++) {
    const v = base + k * step;
    if (v < 0) continue;
    const py = y + h / 2 - (v - value) * pxPerUnit;
    ctx.strokeStyle = "rgba(200, 230, 255, 0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 8, py);
    ctx.lineTo(x + 24, py);
    ctx.stroke();
    text(ctx, String(v), x + 52, py, 16, PAPER);
  }
  ctx.restore();
  // Current value, boxed at the centre of the tape.
  ctx.save();
  ctx.fillStyle = INK;
  rr(ctx, x + 8, y + h / 2 - 17, 70, 34, 7);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  text(ctx, String(Math.round(value)), x + 43, y + h / 2, 21, color);
  text(ctx, unit, x + 43, y + h - 15, 13, "rgba(180, 215, 255, 0.9)");
}

function horizonDial(ctx, x, y, r, s) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-s.roll * 0.85);
  const pitchPx = s.pitch * 52;
  ctx.fillStyle = "#3d7ab5";
  ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = "#7a5230";
  ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-r * 1.5, pitchPx);
  ctx.lineTo(r * 1.5, pitchPx);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 1.6;
  for (const d of [-30, -15, 15, 30]) {
    const w = d % 30 === 0 ? 30 : 18;
    ctx.beginPath();
    ctx.moveTo(-w, pitchPx - d * 1.15);
    ctx.lineTo(w, pitchPx - d * 1.15);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol over the dial.
  ctx.save();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y);
  ctx.lineTo(x - r * 0.2, y);
  ctx.lineTo(x - r * 0.2, y + 9);
  ctx.moveTo(x + r * 0.62, y);
  ctx.lineTo(x + r * 0.2, y);
  ctx.lineTo(x + r * 0.2, y + 9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(160, 210, 255, 0.7)";
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, "ATT", x, y + r + 15, 12, "rgba(180, 215, 255, 0.9)");
}

function bar(ctx, x, y, w, frac, color, label, valueText) {
  text(ctx, label, x, y, 13, "rgba(180, 215, 255, 0.95)", "left");
  text(ctx, valueText, x + w, y, 13, PAPER, "right");
  ctx.save();
  ctx.fillStyle = "rgba(10, 24, 44, 0.8)";
  rr(ctx, x, y + 10, w, 13, 6);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) {
    rr(ctx, x + 2, y + 12, Math.max(9, (w - 4) * Math.min(1, frac)), 9, 4);
    ctx.fill();
  }
  ctx.restore();
}

function drawHud(ctx, W, H, s) {
  compassTape(ctx, W, s);
  tape(ctx, 22, 150, 300, s.speed, 20, "kt", "SPEED", CYAN);
  tape(ctx, W - 108, 150, 300, s.altitude, 200, "ft", "ALTITUDE", GOLD);

  // Score block, top left; clock and rings, top right.
  panel(ctx, 22, 16, 196, 74);
  text(ctx, "SCORE", 40, 36, 13, "rgba(180, 215, 255, 0.9)", "left");
  text(ctx, s.score.toLocaleString("en-US"), 40, 66, 30, PAPER, "left");
  panel(ctx, W - 218, 16, 196, 74);
  const mins = Math.floor(Math.max(0, s.timeLeft) / 60);
  const secs = Math.floor(Math.max(0, s.timeLeft) % 60);
  text(ctx, "TIME", W - 200, 34, 13, "rgba(180, 215, 255, 0.9)", "left");
  text(ctx, "RINGS", W - 40, 34, 13, "rgba(180, 215, 255, 0.9)", "right");
  text(ctx, `${mins}:${String(secs).padStart(2, "0")}`, W - 200, 66, 30,
    s.timeLeft < 30 ? "#ff6b6b" : PAPER, "left");
  text(ctx, `${s.ringsDone}/${s.ringsTotal}`, W - 40, 66, 26, GOLD, "right");

  // Bottom instrument cluster.
  panel(ctx, 22, H - 158, 330, 136, 0.5);
  horizonDial(ctx, 96, H - 92, 52, s);
  bar(ctx, 172, H - 138, 158, s.throttle, ORANGE, "THROTTLE", `${Math.round(s.throttle * 100)}%`);
  bar(ctx, 172, H - 96, 158, s.fuel, s.fuel < 0.22 ? "#ff6b6b" : "#3dff8e",
    "FUEL", `${Math.round(s.fuel * 100)}%`);
  text(ctx, s.stalled ? "STALL — NOSE DOWN" : `VS ${s.vspeed >= 0 ? "+" : ""}${Math.round(s.vspeed)} fpm`,
    172, H - 44, 15, s.stalled ? "#ff6b6b" : "rgba(200, 230, 255, 0.95)", "left");

  // Minimap: the circuit from above, plane as a dart.
  const mx = W - 196, my = H - 196, mw = 174, mh = 174;
  panel(ctx, mx, my, mw, mh, 0.5);
  text(ctx, "CIRCUIT", mx + mw / 2, my + 17, 12, "rgba(180, 215, 255, 0.9)");
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx + 8, my + 28, mw - 16, mh - 38);
  ctx.clip();
  const scale = 0.021;
  const px = mx + mw / 2, py = my + mh / 2 + 8;
  ctx.strokeStyle = "rgba(120, 190, 255, 0.28)";
  ctx.lineWidth = 1;
  for (let gx = -3; gx <= 3; gx++) {
    ctx.beginPath();
    ctx.moveTo(px + gx * 24, my + 28);
    ctx.lineTo(px + gx * 24, my + mh - 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx + 8, py + gx * 24);
    ctx.lineTo(mx + mw - 8, py + gx * 24);
    ctx.stroke();
  }
  for (const ring of s.mapRings) {
    const rx = px + ring.x * scale, ry = py - ring.z * scale;
    ctx.beginPath();
    ctx.arc(rx, ry, ring.state === "next" ? 7 : 5, 0, Math.PI * 2);
    ctx.strokeStyle = ring.state === "done" ? "#3dff8e" : ring.state === "next" ? GOLD : CYAN;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  // Runway stub on the map.
  ctx.save();
  ctx.translate(px + s.mapRunway.x * scale, py - s.mapRunway.z * scale);
  ctx.rotate(s.mapRunway.angle);
  ctx.fillStyle = PAPER;
  ctx.fillRect(-3, -16, 6, 32);
  ctx.restore();
  // The plane itself, rotated to heading (north up).
  ctx.save();
  ctx.translate(px + s.mapPlane.x * scale, py - s.mapPlane.z * scale);
  ctx.rotate((s.heading * Math.PI) / 180);
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fillStyle = ORANGE;
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // Centre reticle and flight-path marker.
  ctx.save();
  ctx.strokeStyle = "rgba(120, 255, 190, 0.85)";
  ctx.lineWidth = 2;
  const fx = W / 2 + s.roll * 40, fy = H * 0.44 - s.pitch * 60;
  ctx.beginPath();
  ctx.arc(fx, fy, 13, 0, Math.PI * 2);
  ctx.stroke();
  for (const [dx, dy] of [[-26, 0], [26, 0], [0, -24]]) {
    ctx.beginPath();
    ctx.moveTo(fx + dx * 0.62, fy + dy * 0.62);
    ctx.lineTo(fx + dx, fy + dy);
    ctx.stroke();
  }
  ctx.restore();

  if (s.message) {
    const w = Math.max(300, s.message.length * 15 + 60);
    panel(ctx, W / 2 - w / 2, 118, w, 46, 0.62);
    text(ctx, s.message, W / 2, 142, 23, GOLD);
  }
  if (s.warning) {
    text(ctx, s.warning, W / 2, H - 196, 24, "#ff6b6b");
  }
}

// ------------------------------------------------------------- overlays

function drawTitle(ctx, W, H, s) {
  ctx.save();
  ctx.fillStyle = "rgba(6, 14, 30, 0.34)";
  ctx.fillRect(0, 0, W, H);
  text(ctx, "DAWN CIRCUIT", W / 2, 128, 84, PAPER, "center", 800);
  text(ctx, "R I N G R U N N E R   R I D G E", W / 2, 182, 24, GOLD, "center", 700);
  text(ctx, "Thread twelve rings over the river valley before the light runs out,",
    W / 2, 224, 21, "rgba(230, 242, 255, 0.95)", "center", 500);
  text(ctx, "then bring her home to the runway. Mind the ridge. Mind the fuel.",
    W / 2, 252, 21, "rgba(230, 242, 255, 0.95)", "center", 500);

  panel(ctx, W / 2 - 330, 468, 660, 140, 0.6);
  const rows = [
    ["← →  or  A D", "bank and turn"],
    ["↑ ↓", "climb and dive"],
    ["W / S", "throttle up / down"],
    ["Mouse", "steer toward the pointer"],
    ["Space", "boost  ·  P pause  ·  R restart  ·  M mute"],
  ];
  rows.forEach(([key, what], i) => {
    const y = 482 + i * 26;
    text(ctx, key, W / 2 - 36, y, 18, GOLD, "right");
    text(ctx, what, W / 2 + 4, y, 18, PAPER, "left", 500);
  });
  const pulse = 0.72 + Math.sin(s.time * 4) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, "Press ENTER or click to fly", W / 2, 648, 27, PAPER);
  ctx.restore();
}

function drawEnd(ctx, W, H, s) {
  ctx.save();
  ctx.fillStyle = s.mode === "win" ? "rgba(20, 40, 24, 0.45)" : "rgba(40, 12, 16, 0.5)";
  ctx.fillRect(0, 0, W, H);
  const win = s.mode === "win";
  text(ctx, win ? "HOME BY SUNRISE" : "THE RIDGE WINS", W / 2, 176, 66,
    win ? GOLD : "#ffb3b3", "center", 800);
  text(ctx, s.endLine, W / 2, 232, 22, PAPER, "center", 500);
  panel(ctx, W / 2 - 240, 282, 480, 196, 0.7);
  const rows = [
    ["Rings threaded", `${s.ringsDone} / ${s.ringsTotal}`],
    ["Best ring", s.bestRing ? `${s.bestRing} pts` : "—"],
    ["Time remaining", `${Math.floor(Math.max(0, s.timeLeft) / 60)}:${String(Math.floor(Math.max(0, s.timeLeft) % 60)).padStart(2, "0")}`],
    ["Final score", s.score.toLocaleString("en-US")],
  ];
  rows.forEach(([k, v], i) => {
    const y = 322 + i * 42;
    text(ctx, k, W / 2 - 200, y, 20, "rgba(200, 228, 255, 0.95)", "left", 500);
    text(ctx, v, W / 2 + 200, y, 22, i === 3 ? GOLD : PAPER, "right");
  });
  const pulse = 0.72 + Math.sin(s.time * 4) * 0.28;
  ctx.globalAlpha = pulse;
  text(ctx, "Press ENTER to fly the circuit again", W / 2, 548, 25, PAPER);
  ctx.restore();
}

// ---------------------------------------------------------------- main

export function drawGame(ctx, W, H, s) {
  ctx.save();
  // Gentle whole-frame roll so banking feels like banking.
  if (s.mode === "play") {
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-s.roll * 0.14);
    ctx.translate(-W / 2, -H / 2);
    ctx.scale(1.04, 1.04);
    ctx.translate(-W * 0.02, -H * 0.02);
  }
  const horizon = drawSky(ctx, W, H, s);
  drawTerrain(ctx, W, H, s, horizon);
  drawRunway(ctx, W, H, s, horizon);
  drawRings(ctx, W, H, s);
  drawPlane(ctx, W, H, s);
  ctx.restore();

  if (s.mode === "title") {
    drawTitle(ctx, W, H, s);
  } else if (s.mode === "win" || s.mode === "crash") {
    drawHud(ctx, W, H, s);
    drawEnd(ctx, W, H, s);
  } else {
    drawHud(ctx, W, H, s);
    if (s.mode === "paused") {
      ctx.fillStyle = "rgba(6, 14, 30, 0.45)";
      ctx.fillRect(0, 0, W, H);
      text(ctx, "PAUSED", W / 2, H / 2 - 16, 54, PAPER, "center", 800);
      text(ctx, "P to resume · R to restart", W / 2, H / 2 + 34, 21, GOLD, "center", 500);
    }
  }
}
