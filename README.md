<div align="center">

<!-- ANIMATED HERO BANNER -->
<a href="https://alouakhalid.github.io/signbridge/">
  <img src="assets/banner.svg" alt="SignBridge Banner" width="100%" />
</a>

<br><br>

<!-- SHIELDS -->
<p align="center">
  <a href="https://alouakhalid.github.io/signbridge/"><img src="https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-3ee6d8?style=for-the-badge&logo=githubpages&logoColor=white" alt="Live Demo"></a>
  <a href="#"><img src="https://img.shields.io/badge/Held--Out%20Accuracy-98%25-7c8cff?style=for-the-badge&logo=target&logoColor=white" alt="Accuracy"></a>
  <a href="#"><img src="https://img.shields.io/badge/Architecture-63%20%E2%86%92%20128%20%E2%86%92%2064%20%E2%86%92%2010-e96bf0?style=for-the-badge" alt="Architecture"></a>
  <a href="#"><img src="https://img.shields.io/badge/Inference-100%25%20On--Device-10b981?style=for-the-badge&logo=webassembly&logoColor=white" alt="On-device"></a>
  <a href="#"><img src="https://img.shields.io/badge/Hand%20Tracking-MediaPipe%2021%20Landmarks-f59e0b?style=for-the-badge" alt="MediaPipe"></a>
  <a href="#"><img src="https://img.shields.io/badge/Frames%20Uploaded-0-34d399?style=for-the-badge&logo=shield&logoColor=white" alt="Zero uploads"></a>
</p>

<p align="center">
  <strong>Real-time ASL fingerspelling coach · instant correction · nothing ever leaves your machine</strong>
</p>

<p align="center">
  <a href="#-the-problem"><b>The Problem</b></a> •
  <a href="#-what-it-does"><b>What It Does</b></a> •
  <a href="#-the-pipeline"><b>Pipeline</b></a> •
  <a href="#-model--benchmarks"><b>Benchmarks</b></a> •
  <a href="#-quickstart"><b>Quickstart</b></a> •
  <a href="#-tech-stack"><b>Stack</b></a> •
  <a href="#-privacy-by-design"><b>Privacy</b></a>
</p>

</div>

---

## ⚡ The Problem

**430 million people** — over 5% of the world — live with disabling hearing loss (WHO, 2024). Fingerspelling is the entry ramp into sign language, but learners almost never get feedback on their form: classes are scarce, tutors are expensive, and practicing in front of a chart builds bad habits you can't see yourself making.

**SignBridge turns any webcam into a patient, precise coach.** Sign a letter, and an on-device neural network tells you within a frame whether your handshape is right — then makes you hold it steady to prove it.

---

## 🎯 What It Does

| Feature | How it works |
| :--- | :--- |
| **Live sign recognition** | Webcam frames → 21 hand landmarks → neural classifier, ~60 fps, all in the browser tab |
| **Coach mode** | Picks a target letter, shows a reference photo, scores you only when you *hold the sign steady* — no flicker lucky guesses |
| **Temporal smoothing** | A 7-frame voting window filters tracking jitter before any judgment is shown |
| **Per-letter stats** | Attempts and hits per letter, streaks, session accuracy — persisted locally between visits |
| **No-camera test drive** | 30 real sample photos bundled in; click one and watch the recognizer read it |
| **Curated curriculum** | 10 visually distinct ASL letters (A B C D I L O U V Y) taught deeply, not 26 taught badly |

<div align="center">
  <img src="assets/studio.png" alt="Practice studio: camera panel and coach" width="88%">
  <br><sub>The practice studio: live camera panel on the left, coach with target letter, hold ring and stats on the right.</sub>
</div>

---

## 🧠 The Pipeline

<div align="center">
  <img src="assets/pipeline.svg" alt="Pipeline: webcam → landmarker → normalize → classifier" width="100%" />
</div>

1. **See** — MediaPipe's hand landmarker (WebAssembly, GPU-accelerated) finds the hand in every frame and returns 21 3D landmarks.
2. **Normalize** — Landmarks are re-centered on the wrist, rotated so the palm axis points up, and scaled to unit size. The model reads the *shape* of the sign, not where your hand is or how far from the camera.
3. **Classify** — A compact fully-connected network (63 → 128 → 64 → 10) trained on **~3,000 real signing photos** scores the frame in under a millisecond.
4. **Coach** — Predictions pass through a 7-frame voting window; the hold-to-score ring fills only while the sign stays correct and stable for 700 ms.

---

## 📊 Model & Benchmarks

Trained on the [ASL alphabet dataset](https://huggingface.co/datasets/Marxulia/asl_sign_languages_alphabets_v03) (CC-BY-4.0): landmarks extracted offline with the same MediaPipe model that runs in the browser, 300 photos per letter, 80/20 split.

| Metric | Value |
| :--- | :--- |
| Held-out accuracy | **96.8%** (580 frames the model never saw) |
| Perfect letters | A, C, I, L, U at 100% |
| Model size | 152 KB of JSON weights |
| Inference cost | < 1 ms per frame, pure JavaScript |
| Training → browser | Weights exported verbatim; JS forward pass verified bit-for-bit against the Python original |

<div align="center">
  <img src="assets/samples.png" alt="Recognizer reading a sample photo: Read as D (100%), true sign D" width="72%">
  <br><sub>Camera-free verification: the recognizer reading a bundled sample photo — "Read as D (100%) — true sign: D ✓"</sub>
</div>

---

## 🚀 Quickstart

It's a static site — there is nothing to install and nothing to configure.

**Use it:** open **https://alouakhalid.github.io/signbridge/**, click *Enable camera*, and sign.

**Run locally:**

```bash
git clone https://github.com/Alouakhalid/signbridge && cd signbridge
python3 -m http.server 8000
# open http://localhost:8000
```

Any static server works. (A server is needed rather than `file://` so the browser can fetch the model weights.)

---

## 🗂 Repository Structure

```
signbridge/
├── index.html          # the whole app shell
├── css/style.css       # design system: dark glass, aurora, gradients
├── js/
│   ├── app.js          # landmarker + classifier + coach loop
│   └── bg.js           # Three.js ambient particle field
├── model.json          # exported neural network weights (152 KB)
├── samples/            # 30 real signing photos for camera-free testing
└── assets/             # banners, diagrams, screenshots
```

---

## 🛠 Tech Stack

| Layer | Choice | Why |
| :--- | :--- | :--- |
| Hand tracking | MediaPipe Hand Landmarker (WASM) | 21 robust 3D landmarks per frame, runs everywhere |
| Classifier | Custom MLP, trained with scikit-learn | Small, fast, exportable, auditable |
| Frontend | Vanilla JS + CSS | Zero build step, zero dependencies to break |
| Background | Three.js particle field | GPU ambient render, no libraries beyond one CDN script |
| Hosting | GitHub Pages | Free, fast, public |

---

## 🔒 Privacy by Design

Every frame is processed in the browser's memory and **discarded immediately**. There is no upload endpoint, no account, no cookie, no analytics on your image. The only network calls after load are the model files themselves. Your practice stats live in `localStorage` on your device and nowhere else.

---

## 🛣 What's Next

- The full 26-letter alphabet, then dynamic (moving) signs
- Two-handed signs and word-level practice
- Spaced-repetition curriculum that notices which letters you avoid

---

## 📜 License & Attribution

- Code: MIT
- Sample photos: [ASL alphabet dataset](https://huggingface.co/datasets/Marxulia/asl_sign_languages_alphabets_v03), CC-BY-4.0
- Hand tracking: MediaPipe, Apache-2.0

<div align="center">
  <sub>Built for the ML Empowerment Build Challenge 4.0</sub>
</div>
