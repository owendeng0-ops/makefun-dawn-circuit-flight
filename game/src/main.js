// Dawn Circuit — Ringrunner Ridge.
//
// A complete little flight game in one module: you are airborne at
// dawn over a river valley, twelve rings hang in a circuit over the
// ridge, and the light (and the fuel) runs out in four minutes.
// Thread the rings in order — gold is next, cyan are waiting, green
// are done — then bring the plane back down to the runway strip.
// Bank to turn, pitch to climb and dive, work the throttle, and do
// not stall her over the pines.
//
// All painting lives in render.js; this file owns the world, the
// physics (such as they are — honest arcade, not a simulator), the
// input, and the sound. It also exports shotState(), the frozen
// moments the dossier screenshots are rendered from, so the pictures
// are this game's own frames and not an artist's impression.

import { drawGame, VIEW_W, VIEW_H } from "./render.js";

const RING_COUNT = 12;
const CIRCUIT = { x: 0, z: 2700, radius: 1850 };
const RUNWAY = { x: 0, z: 950, halfWidth: 70, halfLength: 420 };
const TIME_LIMIT = 240;

function buildRings() {
  const rings = [];
  for (let i = 0; i < RING_COUNT; i++) {
    // Start at the south of the circuit and run clockwise, so the
    // first ring hangs dead ahead of the starting heading.
    const a = Math.PI + (i / RING_COUNT) * Math.PI * 2;
    rings.push({
      index: i,
      x: CIRCUIT.x + Math.sin(a) * CIRCUIT.radius,
      z: CIRCUIT.z + Math.cos(a) * CIRCUIT.radius,
      alt: 330 + Math.sin(i * 1.7) * 130 + (i % 3) * 45,
      radius: 62,
      state: i === 0 ? "next" : "todo",
    });
  }
  return rings;
}

function terrainHeight(x, z) {
  // Valley floor near the river, ridges rising to both sides and a
  // shoulder of high ground far to the north.
  const side = Math.max(0, (Math.abs(x) - 1500) / 7);
  const north = Math.max(0, (z - 5200) / 9);
  const hills = 26 + 18 * Math.sin(x * 0.004 + z * 0.002);
  return Math.min(460, side + north) + (Math.abs(x) > 900 ? hills : 6);
}

export function freshState() {
  return {
    mode: "title",
    time: 0,
    timeLeft: TIME_LIMIT,
    // Plane, in metres and metres per second. Heading is degrees
    // clockwise from north; pitch and roll are -1..1 control throws
    // that the renderer also reads for the attitude of the frame.
    x: 0, z: -350, alt: 330, heading: 0,
    speed: 68, pitch: 0, roll: 0, throttle: 0.62,
    vspeed: 0, stalled: false,
    fuel: 1, score: 0, bestRing: 0,
    rings: buildRings(), ringsDone: 0, ringsTotal: RING_COUNT,
    distance: 0, lateral: 0,
    message: "", messageUntil: 0, warning: "",
    endLine: "",
    keys: new Set(), mouse: null, muted: false,
  };
}

// Project the world into the view-space lists render.js paints.
export function viewState(s) {
  const h = (s.heading * Math.PI) / 180;
  const sinH = Math.sin(h), cosH = Math.cos(h);
  const project = (x, z, alt) => {
    const rx = x - s.x, rz = z - s.z;
    return {
      dx: rx * cosH - rz * sinH,
      dist: rx * sinH + rz * cosH,
      dy: alt - s.alt,
    };
  };
  const rings = s.rings
    .map((r) => ({ ...project(r.x, r.z, r.alt), radius: r.radius, state: r.state, index: r.index }))
    .filter((r) => r.dist > 8);
  const rw = project(RUNWAY.x, RUNWAY.z, 0);
  const mapScale = 1.9;
  return {
    mode: s.mode, time: s.time, timeLeft: s.timeLeft,
    heading: s.heading, pitch: s.pitch, roll: s.roll,
    throttle: s.throttle, fuel: s.fuel,
    speed: s.speed * 1.944, altitude: Math.max(0, s.alt * 3.281),
    vspeed: s.vspeed * 196.85, stalled: s.stalled,
    score: s.score, ringsDone: s.ringsDone, ringsTotal: s.ringsTotal,
    bestRing: s.bestRing, endLine: s.endLine,
    distance: s.distance, lateral: s.lateral,
    message: s.time < s.messageUntil ? s.message : "",
    warning: s.warning,
    rings,
    runway: rw.dist > 8 ? { dx: rw.dx, dist: rw.dist } : null,
    mapRings: s.rings.map((r) => ({ x: r.x * mapScale, z: (r.z - CIRCUIT.z) * mapScale, state: r.state })),
    mapPlane: { x: s.x * mapScale, z: (s.z - CIRCUIT.z) * mapScale },
    mapRunway: { x: RUNWAY.x * mapScale, z: (RUNWAY.z - CIRCUIT.z) * mapScale, angle: 0 },
  };
}

function say(s, message, seconds = 2.6) {
  s.message = message;
  s.messageUntil = s.time + seconds;
}

function endGame(s, mode, line, audio) {
  s.mode = mode;
  s.endLine = line;
  if (mode === "win") {
    const bonus = Math.round(s.timeLeft) * 25 + Math.round(s.fuel * 500);
    s.score += bonus;
    s.endLine = `${line} Time and fuel bonus +${bonus.toLocaleString("en-US")}.`;
  }
  audio?.sting(mode === "win");
}

export function step(s, dt, audio) {
  s.time += dt;
  if (s.mode !== "play") return;
  s.timeLeft -= dt;
  if (s.timeLeft <= 0) {
    endGame(s, "crash", "The light ran out over the ridge, and so did the circuit.", audio);
    return;
  }

  // Controls: keys first, mouse steering when the pointer is held
  // away from centre. Throws ease back to neutral on their own.
  const k = s.keys;
  let rollTarget = 0, pitchTarget = 0;
  if (k.has("arrowleft") || k.has("a")) rollTarget -= 1;
  if (k.has("arrowright") || k.has("d")) rollTarget += 1;
  if (k.has("arrowup")) pitchTarget += 1;
  if (k.has("arrowdown")) pitchTarget -= 1;
  if (s.mouse) {
    rollTarget += Math.max(-1, Math.min(1, (s.mouse.x - VIEW_W / 2) / 320));
    pitchTarget += Math.max(-1, Math.min(1, (VIEW_H * 0.44 - s.mouse.y) / 260));
  }
  const ease = Math.min(1, dt * 4.5);
  s.roll += (Math.max(-1, Math.min(1, rollTarget)) - s.roll) * ease;
  s.pitch += (Math.max(-1, Math.min(1, pitchTarget)) - s.pitch) * ease;
  if (k.has("w")) s.throttle = Math.min(1, s.throttle + dt * 0.55);
  if (k.has("s")) s.throttle = Math.max(0, s.throttle - dt * 0.55);
  const boost = k.has(" ") && s.fuel > 0.02;

  // Arcade flight model: throttle and pitch trade against speed,
  // bank turns the nose, and slow plus nose-up is a stall.
  const targetSpeed = 34 + s.throttle * 62 + (boost ? 22 : 0) - s.pitch * 17;
  s.speed += (targetSpeed - s.speed) * Math.min(1, dt * 0.85);
  s.stalled = s.speed < 40 && s.pitch > 0.25;
  const turnRate = s.roll * (26 + s.speed * 0.16);
  s.heading = (s.heading + turnRate * dt + 360) % 360;
  s.vspeed = s.pitch * (s.speed * 0.34) - (s.stalled ? 15 : 0)
    + (s.throttle - 0.42) * 4;
  s.alt += s.vspeed * dt;
  const h = (s.heading * Math.PI) / 180;
  s.x += Math.sin(h) * s.speed * dt;
  s.z += Math.cos(h) * s.speed * dt;
  s.distance += s.speed * dt;
  s.lateral = s.x;
  s.fuel = Math.max(0, s.fuel - dt * (0.0016 + s.throttle * 0.0026 + (boost ? 0.006 : 0)));
  if (s.fuel <= 0) s.throttle = Math.max(0, s.throttle - dt * 0.3);
  audio?.engine(s.throttle, s.speed, s.muted);

  // The next ring: threading it scores by how close to centre you
  // crossed, and the one after lights gold.
  const next = s.rings.find((r) => r.state === "next");
  if (next) {
    const d = Math.hypot(next.x - s.x, next.z - s.z, next.alt - s.alt);
    if (d < next.radius) {
      const points = Math.max(250, Math.round(1000 - d * 11));
      s.score += points;
      s.bestRing = Math.max(s.bestRing, points);
      next.state = "done";
      s.ringsDone += 1;
      const following = s.rings.find((r) => r.state === "todo");
      if (following) {
        following.state = "next";
        say(s, `Ring ${next.index + 1} threaded  +${points}`);
      } else {
        say(s, "Circuit complete — bring her home to the runway", 4.5);
      }
      audio?.chime(s.ringsDone);
    }
  }

  // Warnings worth shouting about, in priority order.
  const ground = terrainHeight(s.x, s.z);
  s.warning = "";
  if (s.stalled) s.warning = "STALL";
  else if (s.alt - ground < 55 && s.ringsDone < s.ringsTotal) s.warning = "TERRAIN — CLIMB";
  else if (s.fuel < 0.15) s.warning = "LOW FUEL";

  // Landing: every ring done, over the strip, low and slow enough.
  const overStrip = Math.abs(s.x - RUNWAY.x) < RUNWAY.halfWidth
    && Math.abs(s.z - RUNWAY.z) < RUNWAY.halfLength;
  if (s.ringsDone === s.ringsTotal && overStrip && s.alt < 46) {
    if (s.speed < 82 && s.vspeed > -13) {
      endGame(s, "win", "Twelve rings, one valley, and a landing the runway crew applauded.", audio);
    } else {
      endGame(s, "crash", "You found the runway at entirely the wrong speed.", audio);
    }
    return;
  }
  if (s.alt <= ground + 6) {
    endGame(s, "crash",
      s.ringsDone === s.ringsTotal
        ? "So close to home, and the pines collected their toll."
        : "The ridge keeps what it catches. The rings keep their counsel.",
      audio);
  }
}

// ------------------------------------------------------------ sound

function makeAudio() {
  let ctx = null, engineOsc = null, engineGain = null;
  const ensure = () => {
    if (ctx || typeof AudioContext === "undefined") return ctx;
    ctx = new AudioContext();
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return ctx;
  };
  const tone = (freq, at, dur, type = "sine", gain = 0.12) => {
    if (!ensure()) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, ctx.currentTime + at);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.05);
  };
  return {
    unlock: ensure,
    engine(throttle, speed, muted) {
      if (!ctx) return;
      engineOsc.frequency.value = 52 + throttle * 74 + speed * 0.22;
      engineGain.gain.value = muted ? 0 : 0.016 + throttle * 0.03;
    },
    chime(n) {
      const base = 523 * Math.pow(2, Math.min(n, 12) / 12);
      tone(base, 0, 0.5);
      tone(base * 1.5, 0.09, 0.55);
    },
    sting(win) {
      if (win) [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.7));
      else [330, 262, 196].forEach((f, i) => tone(f, i * 0.2, 0.8, "triangle"));
      if (engineGain) engineGain.gain.value = 0;
    },
  };
}

// ------------------------------------------------------- screenshots

// Frozen moments for the dossier: the title over the valley, a banked
// run at the gold ring, the heartbeat after threading one, and home.
export function shotState(name) {
  const s = freshState();
  const place = (patch) => Object.assign(s, patch);
  if (name === "title") {
    place({ mode: "title", time: 3.2, heading: 14, pitch: 0.08, roll: -0.12, throttle: 0.66 });
  } else if (name === "play") {
    place({
      mode: "play", time: 41, timeLeft: 199, heading: 24, pitch: 0.22, roll: 0.52,
      throttle: 0.78, speed: 79, alt: 412, x: -1780, z: 3180, vspeed: 9,
      score: 3240, ringsDone: 4, fuel: 0.81, distance: 5200,
    });
    s.rings.forEach((r, i) => { r.state = i < 4 ? "done" : i === 4 ? "next" : "todo"; });
    say(s, "Ring 4 threaded  +880", 99);
  } else if (name === "ring") {
    place({
      mode: "play", time: 87, timeLeft: 153, heading: 146, pitch: -0.06, roll: -0.3,
      throttle: 0.7, speed: 84, alt: 498, x: 1280, z: 4060, vspeed: -3,
      score: 6910, ringsDone: 8, fuel: 0.63, distance: 9800,
    });
    s.rings.forEach((r, i) => { r.state = i < 8 ? "done" : i === 8 ? "next" : "todo"; });
    say(s, "Ring 8 threaded  +940", 99);
  } else {
    place({
      mode: "win", time: 201, timeLeft: 39, heading: 4, pitch: 0.02, roll: 0.04,
      throttle: 0.3, speed: 58, alt: 190, x: 30, z: 180, vspeed: -2,
      score: 12480, ringsDone: 12, bestRing: 960, fuel: 0.34, distance: 14900,
      endLine: "Twelve rings, one valley, and a landing the crew applauded.",
    });
    s.rings.forEach((r) => { r.state = "done"; });
  }
  return viewState(s);
}

// ------------------------------------------------------------- browser

if (typeof document !== "undefined") {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const audio = makeAudio();
  let state = freshState();
  const params = new URLSearchParams(location.search);
  const shot = params.get("shot");
  if (shot) {
    // ?shot=title|play|ring|win freezes one moment, for screenshots.
    const frozen = shotState(shot);
    drawGame(ctx, VIEW_W, VIEW_H, frozen);
  } else {
    const start = () => {
      audio.unlock();
      if (state.mode === "title" || state.mode === "win" || state.mode === "crash") {
        const muted = state.muted;
        state = freshState();
        state.muted = muted;
        state.mode = "play";
        say(state, "Thread the gold ring", 3);
      }
    };
    addEventListener("keydown", (e) => {
      const key = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) e.preventDefault();
      if (key === "enter") start();
      else if (key === "p" && (state.mode === "play" || state.mode === "paused")) {
        state.mode = state.mode === "play" ? "paused" : "play";
      } else if (key === "r") {
        const muted = state.muted;
        state = freshState();
        state.muted = muted;
        state.mode = "play";
      } else if (key === "m") state.muted = !state.muted;
      else state.keys.add(key);
    });
    addEventListener("keyup", (e) => state.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener("pointermove", (e) => {
      const rect = canvas.getBoundingClientRect();
      state.mouse = {
        x: ((e.clientX - rect.left) / rect.width) * VIEW_W,
        y: ((e.clientY - rect.top) / rect.height) * VIEW_H,
      };
    });
    canvas.addEventListener("pointerleave", () => { state.mouse = null; });
    canvas.addEventListener("pointerdown", start);
    let last = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (state.mode === "title" || state.mode === "win" || state.mode === "crash") {
        state.time += dt;
        state.distance += dt * 42;
        state.heading = (state.heading + dt * 2.2) % 360;
      } else if (state.mode === "play") {
        step(state, dt, audio);
      }
      drawGame(ctx, VIEW_W, VIEW_H, viewState(state));
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
