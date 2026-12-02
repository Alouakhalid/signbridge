import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";

const LETTERS = ["A","B","C","D","I","L","O","U","V","Y"];
const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const HOLD_MS = 700;

const $ = id => document.getElementById(id);
const cam = $("cam"), overlay = $("overlay"), octx = overlay.getContext("2d");
const statusBox = $("camStatus"), statusText = $("camStatusText"), camStart = $("camStart");

const CONN = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];

let landmarker = null, model = null, running = false, mirror = true, skeleton = true;
let hist = [], lastT = 0, holdMs = 0, fpsN = 0, fpsT = 0;
let target = "A";
let session = { score: 0, streak: 0, attempts: 0, hits: 0, per: {} };
try { Object.assign(session, JSON.parse(localStorage.getItem("signbridge") || "{}")); } catch (e) {}
const save = () => localStorage.setItem("signbridge", JSON.stringify(session));

/* ---------- classifier (mirrors the training-time normalization) ---------- */
function features(lm) {
  const w = lm[0];
  const v9 = { x: lm[9].x - w.x, y: lm[9].y - w.y };
  const scale = Math.hypot(v9.x, v9.y) || 1e-6;
  const ang = Math.atan2(v9.y, v9.x);
  const ca = Math.cos(-ang - Math.PI / 2), sa = Math.sin(-ang - Math.PI / 2);
  const out = new Float32Array(63);
  for (let i = 0; i < 21; i++) {
    const x = lm[i].x - w.x, y = lm[i].y - w.y, z = (lm[i].z - w.z) || 0;
    out[i*3]   = (x * ca - y * sa) / scale;
    out[i*3+1] = (x * sa + y * ca) / scale;
    out[i*3+2] = z / scale;
  }
  return out;
}
function mlp(x) {
  let cur = x;
  const L = model.layers.length;
  for (let li = 0; li < L; li++) {
    const { W, b } = model.layers[li];
    const nIn = W.length, nOut = W[0].length;
    const nxt = new Float32Array(nOut);
    for (let j = 0; j < nOut; j++) {
      let s = b[j];
      for (let i = 0; i < nIn; i++) s += cur[i] * W[i][j];
      nxt[j] = li < L - 1 ? Math.max(0, s) : s;
    }
    cur = nxt;
  }
  let mx = -1e9; for (const v of cur) mx = Math.max(mx, v);
  let sum = 0; const p = cur.map(v => (sum += Math.exp(v - mx), Math.exp(v - mx)));
  let bi = 0; for (let i = 1; i < p.length; i++) if (p[i] > p[bi]) bi = i;
  return { letter: model.letters[bi], conf: p[bi] / sum };
}

/* ---------- boot ---------- */
async function boot() {
  try {
    model = await (await fetch("model.json")).json();
    const fs = await FilesetResolver.forVisionTasks(WASM);
    landmarker = await HandLandmarker.createFromOptions(fs, {
      baseOptions: { modelAssetPath: MODEL_URL },
      runningMode: "VIDEO", numHands: 1,
      minHandDetectionConfidence: 0.4, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.4,
    });
    statusText.textContent = "Model ready. Enable the camera to start.";
    document.querySelector(".spinner").classList.add("hidden");
    camStart.classList.remove("hidden");
    buildSamples(); buildLetters(); setTarget(randomTarget()); renderStats(); renderMap();
  } catch (e) {
    statusText.textContent = "Could not load the model. Check your connection and reload.";
  }
}
camStart.addEventListener("click", async () => {
  camStart.classList.add("hidden");
  document.querySelector(".spinner").classList.remove("hidden");
  statusText.textContent = "Starting camera…";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 960, height: 720, facingMode: "user" }, audio: false });
    cam.srcObject = stream;
    await cam.play();
    overlay.width = cam.videoWidth; overlay.height = cam.videoHeight;
    statusBox.classList.add("hidden");
    running = true; lastT = performance.now();
    requestAnimationFrame(loop);
  } catch (e) {
    statusText.textContent = "Camera blocked. Allow access, or try the sample photos on the right.";
    document.querySelector(".spinner").classList.add("hidden");
  }
});

/* ---------- live loop ---------- */
function loop(now) {
  if (!running) return;
  const dt = now - lastT; lastT = now;
  fpsN++; if (now - fpsT > 1000) { $("fps").textContent = fpsN + " fps"; fpsN = 0; fpsT = now; }
  let pred = null, lms = null;
  if (cam.readyState >= 2) {
    const res = landmarker.detectForVideo(cam, now);
    if (res.landmarks && res.landmarks.length) {
      lms = res.landmarks[0];
      pred = mlp(features(lms));
    }
  }
  hist.push(pred ? pred.letter : null);
  if (hist.length > 7) hist.shift();
  draw(lms);
  updateDetect(pred);
  coach(pred, dt);
  requestAnimationFrame(loop);
}

function stable() {
  if (hist.length < 5) return null;
  const c = {};
  let n = 0;
  for (const h of hist.slice(-7)) if (h) { c[h] = (c[h] || 0) + 1; n++; }
  const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 5 ? top[0] : null;
}

function updateDetect(pred) {
  const L = $("detectLetter"), lab = $("detectLabel"), fill = $("confFill");
  if (pred && pred.conf > 0.35) {
    L.textContent = pred.letter;
    lab.textContent = `detected · ${(pred.conf * 100).toFixed(0)}%`;
    fill.style.width = (pred.conf * 100).toFixed(0) + "%";
  } else {
    L.textContent = "–";
    lab.textContent = pred ? "uncertain…" : "waiting for a hand";
    fill.style.width = "0%";
  }
}

/* ---------- coach ---------- */
function randomTarget() {
  const pool = LETTERS.filter(l => l !== target);
  return pool[Math.floor(Math.random() * pool.length)];
}
function setTarget(l) {
  target = l; holdMs = 0;
  $("targetLetter").textContent = l;
  $("targetImg").src = `samples/${l}0.jpg`;
  renderMap();
}
function coach(pred, dt) {
  const s = stable();
  const ring = $("holdFg"), state = $("holdState");
  const C = 213.6;
  if (s === target) {
    holdMs += dt;
    ring.style.strokeDashoffset = C * (1 - Math.min(1, holdMs / HOLD_MS));
    state.textContent = holdMs >= HOLD_MS * 0.5 ? "Hold…" : "Good, hold it";
    if (holdMs >= HOLD_MS) {
      session.score++; session.streak++; session.hits++; session.attempts++;
      (session.per[target] ||= [0, 0]); session.per[target][0]++; session.per[target][1]++;
      save(); renderStats(); renderMap();
      $("camWrap").classList.remove("flash-good"); void $("camWrap").offsetWidth;
      $("camWrap").classList.add("flash-good");
      state.textContent = "Scored!";
      setTimeout(() => setTarget(randomTarget()), 650);
    }
  } else {
    if (s && s !== target && holdMs > 0) { session.attempts++; (session.per[target] ||= [0, 0]); session.per[target][1]++; save(); renderStats(); renderMap(); }
    holdMs = 0;
    ring.style.strokeDashoffset = C;
    state.textContent = s ? `That's ${s} — aim for ${target}` : "Show the sign";
  }
}
function renderStats() {
  $("scoreVal").textContent = session.score;
  $("streakVal").textContent = session.streak;
  $("accVal").textContent = session.attempts ? Math.round(100 * session.hits / session.attempts) + "%" : "—";
}
function renderMap() {
  const el = $("letterMap");
  el.innerHTML = "";
  for (const l of LETTERS) {
    const b = document.createElement("button");
    b.className = "lm-chip" + (l === target ? " active" : "");
    const p = session.per[l];
    b.innerHTML = l + (p ? `<span class="lm-acc">${p[0]}/${p[1]}</span>` : "");
    b.onclick = () => { session.streak = 0; save(); renderStats(); setTarget(l); };
    el.appendChild(b);
  }
}
$("newTargetBtn").onclick = () => { session.streak = 0; save(); renderStats(); setTarget(randomTarget()); };
$("resetBtn").onclick = () => { session = { score: 0, streak: 0, attempts: 0, hits: 0, per: {} }; save(); renderStats(); renderMap(); };
$("mirrorBtn").onclick = e => { mirror = !mirror; cam.classList.toggle("nomirror", !mirror); e.target.textContent = `Mirror: ${mirror ? "on" : "off"}`; };
$("skeletonBtn").onclick = e => { skeleton = !skeleton; e.target.textContent = `Skeleton: ${skeleton ? "on" : "off"}`; };

/* ---------- overlay drawing ---------- */
function draw(lms) {
  octx.clearRect(0, 0, overlay.width, overlay.height);
  if (!lms || !skeleton) return;
  const X = p => (mirror ? 1 - p.x : p.x) * overlay.width;
  const Y = p => p.y * overlay.height;
  octx.lineWidth = 3; octx.strokeStyle = "rgba(124,140,255,.9)";
  octx.beginPath();
  for (const [a, b] of CONN) { octx.moveTo(X(lms[a]), Y(lms[a])); octx.lineTo(X(lms[b]), Y(lms[b])); }
  octx.stroke();
  for (const p of lms) {
    octx.beginPath();
    octx.fillStyle = "#3ee6d8";
    octx.arc(X(p), Y(p), 4, 0, 7);
    octx.fill();
  }
}

/* ---------- samples + letters grid ---------- */
function buildSamples() {
  const row = $("samplesRow");
  for (const l of LETTERS) for (let k = 0; k < 3; k++) {
    const img = document.createElement("img");
    img.src = `samples/${l}${k}.jpg`; img.alt = "Sample " + l; img.loading = "lazy";
    img.onclick = () => testSample(img, l);
    row.appendChild(img);
  }
}
async function testSample(img, truth) {
  const out = $("sampleResult");
  out.textContent = "Reading…";
  await landmarker.setOptions({ runningMode: "IMAGE" });
  const res = landmarker.detect(img);
  await landmarker.setOptions({ runningMode: "VIDEO" });
  if (res.landmarks && res.landmarks.length) {
    const p = mlp(features(res.landmarks[0]));
    out.innerHTML = `Read as <b>${p.letter}</b> (${(p.conf * 100).toFixed(0)}%) — true sign: ${truth} ${p.letter === truth ? "✓" : "✗"}`;
  } else out.textContent = "No hand found in that photo.";
}
function buildLetters() {
  const g = $("lettersGrid");
  for (const l of LETTERS) {
    const d = document.createElement("div");
    d.className = "letter-card";
    d.innerHTML = `<img src="samples/${l}1.jpg" alt="ASL letter ${l}" loading="lazy"><div><b>${l}</b><span>tap to practice</span></div>`;
    d.onclick = () => { setTarget(l); document.getElementById("studio").scrollIntoView({ behavior: "smooth" }); };
    g.appendChild(d);
  }
}

/* ---------- reveal on scroll ---------- */
const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add("in")), { threshold: 0.12 });
document.querySelectorAll(".reveal").forEach(el => io.observe(el));

boot();
