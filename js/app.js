/* =========================================================================
 * 3D 英文單字卡沉浸式學習園區 — 主程式
 *  1. 工具函式與狀態保存
 *  2. 音效（Tone.js 延遲載入）與英語發音（Web Speech API）
 *  3. Three.js 3D 場景
 *  4. 相機操作（Pointer Events：滑鼠／觸控／觸控筆）
 *  5. 學習面板：教學、演練、測驗
 *  6. RWD 版面量測、PWA（Service Worker、安裝提示）、鍵盤快捷鍵
 * ========================================================================= */
"use strict";

// =========================================================================
// 1. UTILITIES, STATE & PERSISTENCE
// =========================================================================
const $ = (id) => document.getElementById(id);
const TOTAL_WORDS = VOCAB_DATA.length;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const mqMobile = window.matchMedia("(max-width: 767px)");
const isMobileLayout = () => mqMobile.matches;
const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** localStorage 安全包裝（無痕模式或停用儲存時不會讓程式中斷） */
const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* ignore */ }
  }
};

function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** Fisher–Yates 洗牌（取代偏差較大的 sort(() => Math.random() - 0.5)） */
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 克漏字：支援 e 結尾單字的變化形（conclude → concluded、replace → replaced…） */
function makeCloze(item, idx = 0) {
  const sentence = item.sentences[idx].en;
  const stem = item.word.replace(/e$/i, "");
  const re = new RegExp(`\\b${stem}[a-z]*\\b`, "i");
  return re.test(sentence) ? sentence.replace(re, "________") : `${sentence} (________)`;
}

function getWordById(id) {
  return VOCAB_DATA.find((w) => w.id === id) || VOCAB_DATA[0];
}

const savedSettings = store.get("vocab3d_settings", {});
const validWordId = (id) => VOCAB_DATA.some((w) => w.id === id);

const state = {
  activeWordId: validWordId(savedSettings.activeWordId) ? savedSettings.activeWordId : VOCAB_DATA[0].id,
  heroFlipped: false,
  heroFlipTargetRot: 0,
  heroFlipCurrentRot: 0,
  carouselAutoSpin: true,
  speechRate: savedSettings.speechRate === 0.75 ? 0.75 : 1.0,
  ambientEnabled: false,
  lightingMode: ["day", "sunset", "night"].includes(savedSettings.lightingMode) ? savedSettings.lightingMode : "day",
  activeTab: "teach",
  unitFilter: "all",
  practiceMode: "flashcard",
  practiceQueue: VOCAB_DATA.map((w) => w.id),
  practiceIndex: 0,
  practiceFlipped: false,
  spellingWordId: VOCAB_DATA[0].id,
  spellingLocked: false,
  masteredIds: new Set((store.get("vocab3d_mastered", []) || []).filter(validWordId)),
  activeCharId: null,
  charDialogueIndex: 0,
  hudCollapsed: false,
  quiz: { questions: [], currentIndex: 0, correct: 0, streak: 0, maxStreak: 0, answered: false, missedWordIds: [] }
};

function saveSettings() {
  store.set("vocab3d_settings", {
    activeWordId: state.activeWordId,
    speechRate: state.speechRate,
    lightingMode: state.lightingMode
  });
}

function saveMastery() {
  store.set("vocab3d_mastered", [...state.masteredIds]);
  $("mastery-count").textContent = state.masteredIds.size;
  if (typeof updateTelemetryScreen === "function") updateTelemetryScreen();
}

/**
 * 提示訊息
 * @param {string} msg
 * @param {{duration?: number, action?: {label: string, onClick: Function}}} [opts]
 *        duration = 0 代表常駐，直到按下動作按鈕
 */
function showToast(msg, opts = {}) {
  const box = $("toast-box");
  const actionBtn = $("toast-action");
  $("toast-text").textContent = msg;

  if (opts.action) {
    actionBtn.textContent = opts.action.label;
    actionBtn.hidden = false;
    actionBtn.onclick = () => {
      box.classList.remove("show", "has-action");
      opts.action.onClick();
    };
    box.classList.add("has-action");
  } else {
    actionBtn.hidden = true;
    actionBtn.onclick = null;
    box.classList.remove("has-action");
  }

  box.classList.add("show");
  clearTimeout(box._timer);
  const duration = opts.duration === undefined ? 2400 : opts.duration;
  if (duration > 0) {
    box._timer = setTimeout(() => box.classList.remove("show", "has-action"), duration);
  }
}

// =========================================================================
// 2. AUDIO ENGINE (Tone.js lazy-loaded) & WEB SPEECH PRONUNCIATION
// =========================================================================
const TONE_URL = "https://cdnjs.cloudflare.com/ajax/libs/tone/14.8.49/Tone.js";
let toneLoadPromise = null;
let toneReady = false;
let uiSynth = null;
let chordSynth = null;
let ambientLoop = null;
let ambientSynth = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.crossOrigin = "anonymous";
    s.onload = resolve;
    s.onerror = () => reject(new Error(`無法載入 ${src}`));
    document.head.appendChild(s);
  });
}

/** 預先下載 Tone.js（不啟動 AudioContext，因此不需要使用者手勢） */
function preloadTone() {
  if (window.Tone) return Promise.resolve();
  if (!toneLoadPromise) {
    toneLoadPromise = loadScript(TONE_URL).catch((err) => {
      toneLoadPromise = null;
      throw err;
    });
  }
  return toneLoadPromise;
}

async function ensureToneStarted() {
  if (toneReady) return true;
  try {
    await preloadTone();
    if (!window.Tone) return false;
    await Tone.start();
    if (toneReady) return true;

    uiSynth = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.01, decay: 0.14, sustain: 0.05, release: 0.25 }
    }).toDestination();
    uiSynth.volume.value = -12;

    chordSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: { attack: 0.02, decay: 0.25, sustain: 0.1, release: 0.5 }
    }).toDestination();
    chordSynth.volume.value = -14;

    ambientSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "sine" },
      envelope: { attack: 0.6, decay: 0.8, sustain: 0.4, release: 1.6 }
    }).toDestination();
    ambientSynth.volume.value = -24;

    const chords = [
      ["C4", "E4", "G4", "B4"],
      ["A3", "C4", "E4", "G4"],
      ["F3", "A3", "C4", "E4"],
      ["G3", "B3", "D4", "F4"]
    ];
    let step = 0;
    ambientLoop = new Tone.Loop((time) => {
      if (state.ambientEnabled && ambientSynth) {
        ambientSynth.triggerAttackRelease(chords[step % chords.length], "2n", time);
        step++;
      }
    }, "2m");
    Tone.Transport.bpm.value = 76;
    Tone.Transport.start();
    ambientLoop.start(0);

    toneReady = true;
    return true;
  } catch (err) {
    console.warn("Tone.js 無法使用，改為靜音模式：", err);
    return false;
  }
}

/** UI 音效：Tone.js 尚未就緒時不阻塞操作，只在背景啟動 */
function playSfx(type) {
  if (!toneReady) {
    ensureToneStarted();
    return;
  }
  const now = Tone.now();
  if (type === "flip") {
    uiSynth.triggerAttackRelease("E5", "32n", now);
    uiSynth.triggerAttackRelease("B5", "16n", now + 0.05);
  } else if (type === "select") {
    uiSynth.triggerAttackRelease("G5", "32n", now);
  } else if (type === "character") {
    chordSynth.triggerAttackRelease(["C5", "E5", "G5"], "16n", now);
  } else if (type === "correct") {
    chordSynth.triggerAttackRelease(["C5", "E5", "G5", "C6"], "8n", now);
  } else if (type === "wrong") {
    uiSynth.triggerAttackRelease("Eb3", "8n", now);
    uiSynth.triggerAttackRelease("D3", "8n", now + 0.12);
  }
}

async function toggleAmbientAudio() {
  const ok = await ensureToneStarted();
  if (!ok) {
    showToast("⚠️ 音樂模組載入失敗（請確認網路連線）");
    return;
  }
  state.ambientEnabled = !state.ambientEnabled;
  $("ambient-icon").textContent = state.ambientEnabled ? "🎵" : "🔇";
  $("ambient-label").textContent = state.ambientEnabled ? "音樂開啟" : "園區音樂";
  $("btn-ambient").setAttribute("aria-pressed", String(state.ambientEnabled));
  showToast(state.ambientEnabled ? "🎵 已開啟園區輕柔環境背景和弦" : "🔇 已靜音園區背景音樂");
}

// ---------- Web Speech API ----------
let preferredVoice = null;
function pickVoice() {
  if (!("speechSynthesis" in window)) return;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return;
  preferredVoice =
    voices.find((v) => v.lang === "en-US" && /Google|Natural|Samantha|Aria|Jenny/i.test(v.name)) ||
    voices.find((v) => /^en[-_]US/i.test(v.lang)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    null;
}
if ("speechSynthesis" in window) {
  pickVoice();
  window.speechSynthesis.addEventListener?.("voiceschanged", pickVoice);
}

function speakText(text, customRate = null, triggerBtn = null) {
  if (!("speechSynthesis" in window)) {
    showToast("⚠️ 您的瀏覽器不支援語音朗讀功能");
    return;
  }
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = customRate !== null ? customRate : state.speechRate;
    utter.pitch = 1.02;
    if (!preferredVoice) pickVoice();
    if (preferredVoice) utter.voice = preferredVoice;

    document.querySelectorAll(".speaking-active").forEach((el) => el.classList.remove("speaking-active"));
    if (triggerBtn && triggerBtn.classList) {
      triggerBtn.classList.add("speaking-active");
      const clear = () => triggerBtn.classList.remove("speaking-active");
      utter.onend = clear;
      utter.onerror = clear;
    }
    synth.speak(utter);
  } catch (e) {
    console.warn("Speech synthesis error:", e);
  }
}

function updateSpeechRateLabel() {
  $("speech-rate-label").textContent = state.speechRate === 1.0 ? "1.0x" : "0.75x 🐢";
}

// ---------- 字級（放大文字以利閱讀）：標準 → 大 → 特大 ----------
const FONT_LEVELS = [
  { key: "md", label: "標準", scale: "100%" },
  { key: "lg", label: "大", scale: "112.5%" },
  { key: "xl", label: "特大", scale: "125%" }
];
const FONT_STORE_KEY = "vocab3d_font_level";

function applyFontLevel(key, silent = false) {
  const level = FONT_LEVELS.find((l) => l.key === key) || FONT_LEVELS[0];
  document.documentElement.setAttribute("data-font", level.key);
  const label = $("font-level-label");
  if (label) label.textContent = level.label;
  const btn = $("btn-font-size");
  if (btn) btn.setAttribute("aria-label", `文字大小：${level.label}（點擊切換）`);
  store.set(FONT_STORE_KEY, level.key);
  if (!silent) showToast(`🔠 文字大小：${level.label}（${level.scale}）`);
}

function cycleFontSize() {
  const cur = document.documentElement.getAttribute("data-font") || "md";
  const idx = FONT_LEVELS.findIndex((l) => l.key === cur);
  applyFontLevel(FONT_LEVELS[(idx + 1) % FONT_LEVELS.length].key);
  playSfx("select");
}

function toggleSpeechRate() {
  state.speechRate = state.speechRate === 1.0 ? 0.75 : 1.0;
  updateSpeechRateLabel();
  saveSettings();
  playSfx("select");
  showToast(`🗣️ 英語發音語速：${state.speechRate === 1.0 ? "1.0x 正常速度" : "0.75x 慢速清晰"}`);
}

function speakWordById(id, rate = null, btn = null) {
  speakText(getWordById(id).word, rate, btn);
}

function speakSentenceById(id, idx = 0, btn = null) {
  const w = getWordById(id);
  const s = w.sentences[idx] || w.sentences[0];
  speakText(s.en, null, btn);
}

// =========================================================================
// 3. THREE.JS 3D SCENE
// =========================================================================
let scene, camera, renderer, clock;
let sceneReady = false;
let ambientLight, sunLight, hemiLight;
const pointLights = [];

let carouselGroup;
const carouselCardMeshes = [];
let heroCardGroup, heroFrontMesh, heroBackMesh, heroGlowRing;
let goldenTreasureMesh, radarDishMesh;
const windTurbineBlades = [];
let clockMinuteHand, clockHourHand, clockPendulum;
let monorailTrain, monorailProgress = 0, monorailDir = 1, monorailPauseTimer = 0;
let studyDrone, droneBeam;
let canalWaterMesh, waterLevelBarMesh;
let billboardCanvas, billboardCtx, billboardTex;
let telemetryCanvas, telemetryCtx, telemetryTex;
let missionCanvas, missionCtx, missionTex;
const character3DObjects = {};
const raycastTargets = [];

// 平滑球座標相機（target / goalTarget 在 init3DScene 建立）
const camCtrl = {
  target: null,
  goalTarget: null,
  radius: 26,
  goalRadius: 26,
  theta: 0.45,
  goalTheta: 0.45,
  phi: 1.05,
  goalPhi: 1.05,
  minRadius: 6,
  maxRadius: 60,
  minPhi: 0.22,
  maxPhi: 1.46
};

/**
 * 設定 Canvas 字型並自動縮小到不超過 maxWidth（放大字級後長單字也不會超出卡片）
 * @returns 實際使用的字級 px
 */
function fitFont(ctx, text, weight, size, family, maxWidth, minSize = 10) {
  let px = size;
  ctx.font = `${weight} ${px}px ${family}`;
  while (px > minSize && ctx.measureText(text).width > maxWidth) {
    px -= 2;
    ctx.font = `${weight} ${px}px ${family}`;
  }
  return px;
}

/** 依寬度斷行，最多 maxLines 行，超出時以「…」結尾 */
function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const wd of words) {
    const test = line ? `${line} ${wd}` : wd;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = wd;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last.trim()}…`;
    return kept;
  }
  return lines;
}

const FONT_EN = "Inter, 'Noto Sans TC', sans-serif";
const FONT_ZH = "'Noto Sans TC', 'Microsoft JhengHei', sans-serif";

function createCardFrontTexture(item, isHero = false) {
  const canvas = document.createElement("canvas");
  canvas.width = isHero ? 1024 : 512;
  canvas.height = isHero ? 640 : 320;
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;

  // Rich metallic slate gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#0f172a");
  grad.addColorStop(0.55, "#1e293b");
  grad.addColorStop(1, "#1e1b4b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Border frame
  ctx.strokeStyle = isHero ? "#38bdf8" : "#60a5fa";
  ctx.lineWidth = isHero ? 14 : 8;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  // Top badge
  ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
  ctx.fillRect(28, 28, isHero ? 250 : 138, isHero ? 66 : 40);
  ctx.fillStyle = "#7dd3fc";
  ctx.font = `bold ${isHero ? 38 : 22}px ${FONT_EN}`;
  ctx.textAlign = "left";
  ctx.fillText(`#${item.id}  UNIT ${item.unit}`, 42, isHero ? 73 : 56);

  const pad = isHero ? 80 : 44;

  // Main English Word（放大，過長時自動縮小）
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  fitFont(ctx, item.word, 800, isHero ? 132 : 68, FONT_EN, w - pad * 2);
  ctx.fillText(item.word, w / 2, h * 0.53);

  // IPA Phonetic
  ctx.fillStyle = "#7dd3fc";
  fitFont(ctx, item.ipa, 500, isHero ? 54 : 30, FONT_EN, w - pad * 2);
  ctx.fillText(item.ipa, w / 2, h * 0.71);

  // Footer prompt
  const footer = "🔊 點擊發音 / 翻面查看釋義";
  ctx.fillStyle = "#cbd5e1";
  fitFont(ctx, footer, 600, isHero ? 32 : 19, FONT_ZH, w - pad * 2);
  ctx.fillText(footer, w / 2, h - (isHero ? 40 : 24));

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function createCardBackTexture(item, isHero = false) {
  const canvas = document.createElement("canvas");
  canvas.width = isHero ? 1024 : 512;
  canvas.height = isHero ? 640 : 320;
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#1e1b4b");
  grad.addColorStop(0.5, "#0f172a");
  grad.addColorStop(1, "#064e3b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = isHero ? 14 : 8;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  const pad = isHero ? 70 : 38;
  const maxW = w - pad * 2;

  // Word header
  ctx.fillStyle = "#a7f3d0";
  ctx.textAlign = "center";
  const header = `#${item.id}  ${item.word}  ${item.ipa}`;
  fitFont(ctx, header, "bold", isHero ? 46 : 26, FONT_EN, maxW);
  ctx.fillText(header, w / 2, isHero ? 98 : 56);

  // Chinese Definition（放大，過長時自動縮小）
  ctx.fillStyle = "#fcd34d";
  fitFont(ctx, item.zh, 700, isHero ? 62 : 34, FONT_ZH, maxW);
  ctx.fillText(item.zh, w / 2, h * 0.45);

  // Example sentence wrapped（最多 2 行）
  ctx.fillStyle = "#f1f5f9";
  ctx.font = `500 ${isHero ? 38 : 21}px ${FONT_EN}`;
  const lineH = isHero ? 50 : 28;
  wrapLines(ctx, item.sentences[0].en, maxW, 2).forEach((ln, idx) => {
    ctx.fillText(ln, w / 2, h * 0.64 + idx * lineH);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function updateHeroCardTextures() {
  if (!heroFrontMesh || !heroBackMesh) return;
  const item = getWordById(state.activeWordId);
  if (heroFrontMesh.material.map) heroFrontMesh.material.map.dispose();
  if (heroBackMesh.material.map) heroBackMesh.material.map.dispose();
  heroFrontMesh.material.map = createCardFrontTexture(item, true);
  heroBackMesh.material.map = createCardBackTexture(item, true);
  heroFrontMesh.material.needsUpdate = true;
  heroBackMesh.material.needsUpdate = true;
  updateMainBillboard();
}

function updateMainBillboard() {
  if (!billboardCtx || !billboardTex) return;
  const item = getWordById(state.activeWordId);
  const ctx = billboardCtx;
  const w = billboardCanvas.width, h = billboardCanvas.height;

  ctx.fillStyle = "#090d16";
  ctx.fillRect(0, 0, w, h);

  // Neon grid accents
  ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  // Top bar
  ctx.fillStyle = "#38bdf8";
  ctx.font = `bold 32px ${FONT_EN}`;
  ctx.textAlign = "left";
  ctx.fillText(`ACTIVE VOCABULARY #${item.id} / ${TOTAL_WORDS}`, 40, 60);

  const isMastered = state.masteredIds.has(item.id);
  ctx.fillStyle = isMastered ? "#10b981" : "#f59e0b";
  ctx.textAlign = "right";
  ctx.fillText(isMastered ? "★ MASTERED" : "● LEARNING", w - 40, 60);

  // Word & IPA（同一行：單字放大，音標接在後面）
  const maxW = w - 80;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  fitFont(ctx, item.word, 800, 100, FONT_EN, maxW * 0.62);
  ctx.fillText(item.word, 40, 158);
  const wordW = ctx.measureText(item.word).width;

  ctx.fillStyle = "#7dd3fc";
  fitFont(ctx, item.ipa, 500, 44, FONT_EN, maxW - wordW - 28);
  ctx.fillText(item.ipa, 40 + wordW + 28, 156);

  // Chinese meaning
  ctx.fillStyle = "#fcd34d";
  fitFont(ctx, item.zh, "bold", 52, FONT_ZH, maxW);
  ctx.fillText(item.zh, 40, 238);

  // Sentence（最多 2 行）
  ctx.fillStyle = "#e2e8f0";
  ctx.font = `500 32px ${FONT_EN}`;
  wrapLines(ctx, `Ex: ${item.sentences[0].en}`, maxW, 2).forEach((ln, idx) => {
    ctx.fillText(ln, 40, 298 + idx * 40);
  });

  billboardTex.needsUpdate = true;
}

function updateTelemetryScreen(time = 0) {
  if (!telemetryCtx || !telemetryTex) return;
  const ctx = telemetryCtx;
  const w = telemetryCanvas.width, h = telemetryCanvas.height;

  ctx.fillStyle = "#061320";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#0ea5e9";
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = "#38bdf8";
  ctx.textAlign = "left";
  fitFont(ctx, "URBAN & HERITAGE TELEMETRY", "bold", 32, FONT_EN, w - 56);
  ctx.fillText("URBAN & HERITAGE TELEMETRY", 28, 52);

  const masteryPct = Math.round((state.masteredIds.size / TOTAL_WORDS) * 100);
  const metrics = [
    { label: "STUDY MASTERY", val: `${masteryPct}%`, pct: masteryPct / 100, color: "#10b981" },
    { label: "HERITAGE PRESERVATION", val: "96%", pct: 0.96, color: "#f59e0b" },
    { label: "MONORAIL TRANSIT", val: `${Math.round(68 + Math.sin(time * 2) * 12)} km/h`, pct: 0.78, color: "#38bdf8" }
  ];

  metrics.forEach((m, i) => {
    const y = 96 + i * 74;
    ctx.fillStyle = "#e2e8f0";
    fitFont(ctx, `${m.label}: ${m.val}`, "bold", 25, FONT_EN, w - 56);
    ctx.fillText(`${m.label}: ${m.val}`, 28, y);

    ctx.fillStyle = "#1e293b";
    ctx.fillRect(28, y + 12, w - 56, 22);
    ctx.fillStyle = m.color;
    ctx.fillRect(28, y + 12, (w - 56) * Math.max(0.05, m.pct), 22);
  });

  telemetryTex.needsUpdate = true;
}

function updateMissionScreen(time = 0) {
  if (!missionCtx || !missionTex) return;
  const ctx = missionCtx;
  const w = missionCanvas.width, h = missionCanvas.height;

  ctx.fillStyle = "#071a14";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#10b981";
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = "#34d399";
  ctx.textAlign = "left";
  fitFont(ctx, "MISSION & FLOODGATE MONITOR", "bold", 32, FONT_EN, w - 56);
  ctx.fillText("MISSION & FLOODGATE MONITOR", 28, 52);

  const level = (2.1 + Math.sin(time * 1.4) * 0.25).toFixed(2);
  ctx.fillStyle = "#fde047";
  fitFont(ctx, `CANAL WATER LEVEL: ${level} m (SAFE)`, "bold", 28, FONT_EN, w - 56);
  ctx.fillText(`CANAL WATER LEVEL: ${level} m (SAFE)`, 28, 104);

  ctx.fillStyle = "#a7f3d0";
  fitFont(ctx, "CAMPAIGN STATUS: ACTIVE (92% RESIDENTS)", 500, 24, FONT_EN, w - 56);
  ctx.fillText("CAMPAIGN STATUS: ACTIVE (92% RESIDENTS)", 28, 148);

  // Animated waveform
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = 28; x < w - 28; x += 8) {
    const wy = 225 + Math.sin(x * 0.04 + time * 4) * 24;
    if (x === 28) ctx.moveTo(x, wy);
    else ctx.lineTo(x, wy);
  }
  ctx.stroke();

  missionTex.needsUpdate = true;
}

function buildArticulatedCharacter(charCfg) {
  const root = new THREE.Group();
  root.position.set(charCfg.pos.x, charCfg.pos.y, charCfg.pos.z);

  const matSuit = new THREE.MeshStandardMaterial({ color: charCfg.color, roughness: 0.45, metalness: 0.15 });
  const matAccent = new THREE.MeshStandardMaterial({ color: charCfg.accent, roughness: 0.35, metalness: 0.3 });
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xfcd5b5, roughness: 0.6 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });

  // Pedestal ring
  const baseRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.05, 0.14, 24),
    new THREE.MeshStandardMaterial({ color: charCfg.accent, emissive: charCfg.accent, emissiveIntensity: 0.25, roughness: 0.3 })
  );
  baseRing.position.y = 0.07;
  baseRing.receiveShadow = true;
  root.add(baseRing);

  // Legs
  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.95, 12), matDark);
  leftLeg.position.set(-0.22, 0.6, 0);
  leftLeg.castShadow = true;
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.95, 12), matDark);
  rightLeg.position.set(0.22, 0.6, 0);
  rightLeg.castShadow = true;
  root.add(rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 1.05, 16), matSuit);
  torso.position.y = 1.55;
  torso.castShadow = true;
  root.add(torso);

  // Tie / Badge Accent
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.08), matAccent);
  badge.position.set(0.14, 1.78, 0.31);
  root.add(badge);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.38, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 20), matSkin);
  head.castShadow = true;
  headGroup.add(head);

  // Hair / Hat
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.335, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), matDark);
  hair.position.y = 0.03;
  headGroup.add(hair);

  // Eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), eyeMat);
  eyeL.position.set(-0.11, 0.04, 0.29);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), eyeMat);
  eyeR.position.set(0.11, 0.04, 0.29);
  headGroup.add(eyeL, eyeR);
  root.add(headGroup);

  // Left Arm
  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.46, 1.98, 0);
  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.82, 12), matSuit);
  leftArm.position.y = -0.35;
  leftArm.castShadow = true;
  leftArmGroup.add(leftArm);
  root.add(leftArmGroup);

  // Right Arm (Waving Arm)
  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.46, 1.98, 0);
  const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.82, 12), matSuit);
  rightArm.position.y = -0.35;
  rightArm.castShadow = true;
  rightArmGroup.add(rightArm);
  root.add(rightArmGroup);

  // Invisible generous hit collider for easy clicking/tapping
  const hitBox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.85, 3.0, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = 1.5;
  hitBox.userData = { type: "character", charId: charCfg.id };
  root.add(hitBox);
  raycastTargets.push(hitBox);

  scene.add(root);
  character3DObjects[charCfg.id] = {
    root,
    headGroup,
    rightArmGroup,
    leftArmGroup,
    waveTimer: 0
  };
}

function buildWestHeritageSector() {
  const westGroup = new THREE.Group();
  westGroup.position.set(-16, 0, -2);

  // Traditional Wooden Pavilion Platform
  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(4.8, 5.2, 0.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 })
  );
  platform.position.y = 0.25;
  platform.receiveShadow = true;
  platform.castShadow = true;
  westGroup.add(platform);

  // 6 Red Heritage Pillars
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 3.8, 16), pillarMat);
    pillar.position.set(Math.cos(a) * 3.8, 2.3, Math.sin(a) * 3.8);
    pillar.castShadow = true;
    westGroup.add(pillar);
  }

  // Tiered Heritage Roof
  const roofLower = new THREE.Mesh(
    new THREE.ConeGeometry(5.6, 1.8, 8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.2 })
  );
  roofLower.position.y = 4.9;
  roofLower.castShadow = true;
  westGroup.add(roofLower);

  const roofUpper = new THREE.Mesh(
    new THREE.ConeGeometry(3.2, 1.5, 8),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.4 })
  );
  roofUpper.position.y = 6.1;
  westGroup.add(roofUpper);

  // Glass Treasure Dome & Spinning Priceless Artifact
  const domePedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.3, 1.1, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 })
  );
  domePedestal.position.y = 1.0;
  westGroup.add(domePedestal);

  const glassDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.25, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.32, roughness: 0.1, metalness: 0.2 })
  );
  glassDome.position.y = 1.5;
  westGroup.add(glassDome);

  goldenTreasureMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.16, 16, 32),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.15 })
  );
  goldenTreasureMesh.position.y = 2.15;
  westGroup.add(goldenTreasureMesh);

  // Mechanical Heritage Clock Tower beside Pavilion
  const towerGroup = new THREE.Group();
  towerGroup.position.set(-1.5, 0, -7.5);
  const towerBody = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 9.5, 2.6),
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 })
  );
  towerBody.position.y = 4.75;
  towerBody.castShadow = true;
  towerGroup.add(towerBody);

  const towerRoof = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 2.5, 4),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
  );
  towerRoof.position.y = 10.7;
  towerRoof.rotation.y = Math.PI / 4;
  towerGroup.add(towerRoof);

  // Clock Face
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 32),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.25 })
  );
  clockFace.position.set(1.32, 7.6, 0);
  clockFace.rotation.y = Math.PI / 2;
  towerGroup.add(clockFace);

  clockHourHand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.08), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
  clockHourHand.position.set(1.35, 7.75, 0);
  towerGroup.add(clockHourHand);

  clockMinuteHand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.75, 0.06), new THREE.MeshBasicMaterial({ color: 0xb91c1c }));
  clockMinuteHand.position.set(1.36, 7.85, 0);
  towerGroup.add(clockMinuteHand);

  // Swinging Pendulum
  clockPendulum = new THREE.Group();
  clockPendulum.position.set(1.35, 5.4, 0);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 8), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8 }));
  rod.position.y = -0.9;
  const bob = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85 }));
  bob.position.y = -1.8;
  clockPendulum.add(rod, bob);
  towerGroup.add(clockPendulum);

  westGroup.add(towerGroup);

  // Lush Abundance Trees
  const treeCoords = [[-5.5, 4.5], [-6.2, -3.5], [2.5, 6.2], [3.5, -5.8]];
  treeCoords.forEach(([tx, tz]) => {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 2.2, 10), new THREE.MeshStandardMaterial({ color: 0x5c3a21 }));
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    const foliage = new THREE.Mesh(new THREE.SphereGeometry(1.45, 16, 16), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 }));
    foliage.position.y = 2.8;
    foliage.castShadow = true;
    tree.add(trunk, foliage);
    westGroup.add(tree);
  });

  // Scenic Canal & Floodgate Gauge ("drown")
  canalWaterMesh = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.25, 22),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.85 })
  );
  canalWaterMesh.position.set(-7.5, 0.08, 0);
  westGroup.add(canalWaterMesh);

  // Floodgate Structure & Animated Level Bar
  const gateFrame = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 3.2, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.4 })
  );
  gateFrame.position.set(-7.5, 1.5, -6.5);
  westGroup.add(gateFrame);

  waterLevelBarMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 2.2, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.5 })
  );
  waterLevelBarMesh.position.set(-5.2, 1.3, -6.5);
  westGroup.add(waterLevelBarMesh);

  scene.add(westGroup);
}

function buildEastUrbanSector() {
  const eastGroup = new THREE.Group();
  eastGroup.position.set(17, 0, -2);

  // Enormous Modern Glass Skyscrapers
  const towerSpecs = [
    { x: 1.5, z: -3.5, w: 4.2, h: 17.5, d: 4.2, color: 0x0ea5e9 },
    { x: 4.5, z: 3.5, w: 3.6, h: 13.0, d: 3.6, color: 0x3b82f6 },
    { x: -1.5, z: -8.5, w: 3.4, h: 11.0, d: 3.4, color: 0x6366f1 }
  ];
  towerSpecs.forEach(t => {
    const bldg = new THREE.Mesh(
      new THREE.BoxGeometry(t.w, t.h, t.d),
      new THREE.MeshStandardMaterial({ color: t.color, roughness: 0.18, metalness: 0.72 })
    );
    bldg.position.set(t.x, t.h / 2, t.z);
    bldg.castShadow = true;
    bldg.receiveShadow = true;
    eastGroup.add(bldg);

    // Glowing Crown Ring
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(t.w + 0.16, 0.28, t.d + 0.16),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.75 })
    );
    crown.position.set(t.x, t.h - 0.3, t.z);
    eastGroup.add(crown);
  });

  // Wind Turbines ("progress", "replace")
  [-4.5, 2.0].forEach((wz, idx) => {
    const turbine = new THREE.Group();
    turbine.position.set(6.5, 0, wz - 6);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 9.5, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }));
    mast.position.y = 4.75;
    turbine.add(mast);

    const rotor = new THREE.Group();
    rotor.position.set(-0.25, 9.4, 0);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 0.24), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
      blade.position.y = 1.25;
      const bladePivot = new THREE.Group();
      bladePivot.rotation.x = (b / 3) * Math.PI * 2;
      bladePivot.add(blade);
      rotor.add(bladePivot);
    }
    turbine.add(rotor);
    windTurbineBlades.push(rotor);
    eastGroup.add(turbine);
  });

  // 3D Urban Telemetry Screen mounted on East Plaza
  telemetryCanvas = document.createElement("canvas");
  telemetryCanvas.width = 512;
  telemetryCanvas.height = 340;
  telemetryCtx = telemetryCanvas.getContext("2d");
  telemetryTex = new THREE.CanvasTexture(telemetryCanvas);

  const teleStand = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 0.35), new THREE.MeshStandardMaterial({ color: 0x334155 }));
  teleStand.position.set(-3.2, 1.6, 4.5);
  eastGroup.add(teleStand);

  const teleScreen = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 2.9, 0.22),
    new THREE.MeshBasicMaterial({ map: telemetryTex })
  );
  teleScreen.position.set(-3.2, 3.6, 4.5);
  teleScreen.rotation.y = -0.55;
  eastGroup.add(teleScreen);

  scene.add(eastGroup);

  // --- ELEVATED MONORAIL TRACK & SHUTTLE TRAM ("transport") ---
  const railBeam = new THREE.Mesh(
    new THREE.BoxGeometry(42, 0.45, 0.75),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.4 })
  );
  railBeam.position.set(0, 6.8, -11.5);
  scene.add(railBeam);

  [-18, -6, 6, 18].forEach(px => {
    const pylon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.42, 6.8, 12),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5 })
    );
    pylon.position.set(px, 3.4, -11.5);
    pylon.castShadow = true;
    scene.add(pylon);
  });

  // Monorail Train Car
  monorailTrain = new THREE.Group();
  monorailTrain.position.set(-16, 7.45, -11.5);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 1.05, 1.15),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.35, roughness: 0.25 })
  );
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(5.26, 0.28, 1.18),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0284c7, emissiveIntensity: 0.4 })
  );
  const headLightR = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  headLightR.position.set(2.62, -0.1, 0);
  const headLightL = headLightR.clone();
  headLightL.position.set(-2.62, -0.1, 0);

  monorailTrain.add(body, stripe, headLightR, headLightL);
  scene.add(monorailTrain);
}

function buildNorthMissionSector() {
  const northGroup = new THREE.Group();
  northGroup.position.set(0, 0, -17.5);

  // Operations Building
  const opsBldg = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 3.8, 4.4),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.35 })
  );
  opsBldg.position.y = 1.9;
  opsBldg.castShadow = true;
  northGroup.add(opsBldg);

  // Rotating Radar Dish ("mission", "urgent")
  radarDishMesh = new THREE.Group();
  radarDishMesh.position.set(-2.2, 4.4, 0);
  const dish = new THREE.Mesh(
    new THREE.ConeGeometry(1.15, 0.65, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide, metalness: 0.5 })
  );
  dish.rotation.x = Math.PI / 3;
  radarDishMesh.add(dish);
  northGroup.add(radarDishMesh);

  // Main 3D Holographic Vocabulary Billboard on Roof
  billboardCanvas = document.createElement("canvas");
  billboardCanvas.width = 1024;
  billboardCanvas.height = 380;
  billboardCtx = billboardCanvas.getContext("2d");
  billboardTex = new THREE.CanvasTexture(billboardCanvas);

  const billboardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(8.6, 3.2, 0.28),
    new THREE.MeshBasicMaterial({ map: billboardTex })
  );
  billboardMesh.position.set(0, 5.8, 0.6);
  northGroup.add(billboardMesh);

  // Mission & Floodgate Monitor Screen beside Building
  missionCanvas = document.createElement("canvas");
  missionCanvas.width = 512;
  missionCanvas.height = 300;
  missionCtx = missionCanvas.getContext("2d");
  missionTex = new THREE.CanvasTexture(missionCanvas);

  const mScreen = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 2.5, 0.22),
    new THREE.MeshBasicMaterial({ map: missionTex })
  );
  mScreen.position.set(-6.2, 2.4, 2.2);
  mScreen.rotation.y = 0.42;
  northGroup.add(mScreen);

  scene.add(northGroup);
}

function buildStudyDrone() {
  studyDrone = new THREE.Group();
  studyDrone.position.set(0, 6.2, 2.5);

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5, metalness: 0.7 })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.06, 10, 24),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.6 })
  );
  ring.rotation.x = Math.PI / 2;

  droneBeam = new THREE.Mesh(
    new THREE.ConeGeometry(1.4, 3.4, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14, side: THREE.DoubleSide })
  );
  droneBeam.position.y = -1.8;

  studyDrone.add(core, ring, droneBeam);
  scene.add(studyDrone);
}

function swapMap(mesh, tex) {
  if (mesh.material.map) mesh.material.map.dispose();
  mesh.material.map = tex;
  mesh.material.needsUpdate = true;
}

/** 網頁字型載入完成後重繪所有卡片貼圖（避免 canvas 先用到後備字型） */
function refreshAllTextures() {
  if (!sceneReady) return;
  carouselCardMeshes.forEach((c) => {
    const item = getWordById(c.wordId);
    swapMap(c.front, createCardFrontTexture(item, false));
    swapMap(c.back, createCardBackTexture(item, false));
  });
  updateHeroCardTextures();
  updateTelemetryScreen(clock ? clock.getElapsedTime() : 0);
}

function isLowPowerDevice() {
  const cores = navigator.hardwareConcurrency || 8;
  const memory = navigator.deviceMemory || 8;
  return isCoarsePointer || cores <= 4 || memory <= 4;
}

function init3DScene() {
  if (typeof THREE === "undefined") throw new Error("three.js 尚未載入");
  const container = $("canvas-container");
  const lowPower = isLowPowerDevice();

  clock = new THREE.Clock();
  camCtrl.target = new THREE.Vector3(0, 2.2, 0);
  camCtrl.goalTarget = new THREE.Vector3(0, 2.2, 0);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.FogExp2(0x87ceeb, 0.0085);

  const w = container.clientWidth || window.innerWidth;
  const h = container.clientHeight || window.innerHeight;
  camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 220);

  renderer = new THREE.WebGLRenderer({
    antialias: !(lowPower && window.devicePixelRatio >= 2),
    powerPreference: "high-performance"
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);

  // WebGL 內容遺失（手機切換 App 時偶發）時提示重新整理
  renderer.domElement.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    showToast("⚠️ 3D 繪圖資源被系統回收", { duration: 0, action: { label: "重新載入", onClick: () => location.reload() } });
  });

  // --- LIGHTS ---
  hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.75);
  scene.add(hemiLight);

  ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
  scene.add(ambientLight);

  sunLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
  sunLight.position.set(26, 38, 22);
  sunLight.castShadow = true;
  const shadowSize = lowPower ? 1024 : 2048;
  sunLight.shadow.mapSize.width = shadowSize;
  sunLight.shadow.mapSize.height = shadowSize;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 110;
  const d = 32;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  [
    { color: 0x38bdf8, intensity: 1.2, distance: 22, pos: [0, 6, 0] },
    { color: 0xfbbf24, intensity: 1.3, distance: 16, pos: [-16, 4.5, -2] },
    { color: 0x0ea5e9, intensity: 1.3, distance: 20, pos: [17, 9, -3] }
  ].forEach((cfg) => {
    const p = new THREE.PointLight(cfg.color, cfg.intensity, cfg.distance);
    p.position.set(...cfg.pos);
    scene.add(p);
    pointLights.push(p);
  });

  // --- GROUND & PLAZA FLOOR ---
  const grassGround = new THREE.Mesh(
    new THREE.CircleGeometry(75, 64),
    new THREE.MeshStandardMaterial({ color: 0x2e6f40, roughness: 0.9 })
  );
  grassGround.rotation.x = -Math.PI / 2;
  grassGround.position.y = -0.05;
  grassGround.receiveShadow = true;
  scene.add(grassGround);

  const plazaFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 24.5, 0.16, 64),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65, metalness: 0.08 })
  );
  plazaFloor.position.y = 0.03;
  plazaFloor.receiveShadow = true;
  scene.add(plazaFloor);

  const ringMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0284c7, emissiveIntensity: 0.25, roughness: 0.3 });
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(8.8, 9.15, 64), ringMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.12;
  scene.add(innerRing);

  // --- CENTER STAGE & 3D FLIPPING HERO FLASHCARD ---
  const stageBase = new THREE.Mesh(
    new THREE.CylinderGeometry(4.5, 5.1, 0.45, 48),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.4 })
  );
  stageBase.position.y = 0.28;
  stageBase.receiveShadow = true;
  stageBase.castShadow = true;
  scene.add(stageBase);

  heroGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.08, 16, 64),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.8 })
  );
  heroGlowRing.rotation.x = Math.PI / 2;
  heroGlowRing.position.y = 0.54;
  scene.add(heroGlowRing);

  heroCardGroup = new THREE.Group();
  heroCardGroup.position.set(0, 3.05, 0);

  const cardW = 4.6, cardH = 2.85, cardD = 0.12;
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6, roughness: 0.2 });
  const cardCore = new THREE.Mesh(new THREE.BoxGeometry(cardW, cardH, cardD), edgeMat);
  cardCore.castShadow = true;
  heroCardGroup.add(cardCore);

  const initItem = getWordById(state.activeWordId);
  heroFrontMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardW - 0.08, cardH - 0.08),
    new THREE.MeshStandardMaterial({ map: createCardFrontTexture(initItem, true), roughness: 0.35 })
  );
  heroFrontMesh.position.z = cardD / 2 + 0.01;
  heroFrontMesh.userData = { type: "heroCard" };
  heroCardGroup.add(heroFrontMesh);
  raycastTargets.push(heroFrontMesh);

  heroBackMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardW - 0.08, cardH - 0.08),
    new THREE.MeshStandardMaterial({ map: createCardBackTexture(initItem, true), roughness: 0.35 })
  );
  heroBackMesh.position.z = -(cardD / 2 + 0.01);
  heroBackMesh.rotation.y = Math.PI;
  heroBackMesh.userData = { type: "heroCard" };
  heroCardGroup.add(heroBackMesh);
  raycastTargets.push(heroBackMesh);
  scene.add(heroCardGroup);

  // --- 3D ROTATING RING OF DOUBLE-SIDED FLASHCARDS（幾何與材質共用以節省記憶體）---
  carouselGroup = new THREE.Group();
  carouselGroup.position.set(0, 2.25, 0);
  const radius = 8.9;
  const cW = 1.75, cH = 1.12;
  const frameGeo = new THREE.BoxGeometry(cW + 0.08, cH + 0.08, 0.06);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.3 });
  const faceGeo = new THREE.PlaneGeometry(cW, cH);

  VOCAB_DATA.forEach((item, idx) => {
    const angle = (idx / VOCAB_DATA.length) * Math.PI * 2;
    const cardHolder = new THREE.Group();
    cardHolder.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
    cardHolder.rotation.y = angle;

    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.castShadow = true;
    cardHolder.add(frame);

    const front = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: createCardFrontTexture(item, false) }));
    front.position.z = 0.036;
    front.userData = { type: "vocabCard", wordId: item.id };
    cardHolder.add(front);
    raycastTargets.push(front);

    const back = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: createCardBackTexture(item, false) }));
    back.position.z = -0.036;
    back.rotation.y = Math.PI;
    back.userData = { type: "vocabCard", wordId: item.id };
    cardHolder.add(back);
    raycastTargets.push(back);

    carouselGroup.add(cardHolder);
    carouselCardMeshes.push({ holder: cardHolder, wordId: item.id, front, back });
  });
  scene.add(carouselGroup);

  buildWestHeritageSector();
  buildEastUrbanSector();
  buildNorthMissionSector();
  buildStudyDrone();
  Object.values(CHARACTERS_DATA).forEach(buildArticulatedCharacter);

  updateMainBillboard();
  updateTelemetryScreen(0);
  updateMissionScreen(0);
}

// =========================================================================
// 4. CAMERA CONTROLS (Pointer Events: mouse / touch / pen)
// =========================================================================
/** 直向窄螢幕時自動拉遠鏡頭，讓整個園區都能入鏡 */
function viewScale() {
  if (!camera || camera.aspect >= 1) return 1;
  return Math.min(1.5, Math.sqrt(1 / camera.aspect));
}

/** 讓目標角度取最近的等價值，避免拖曳多圈後「回到全景」時鏡頭狂轉 */
function nearestAngle(current, goal) {
  const TWO_PI = Math.PI * 2;
  return goal + TWO_PI * Math.round((current - goal) / TWO_PI);
}

function setCamGoal(x, y, z, r, theta, phi) {
  if (!sceneReady) return;
  camCtrl.goalTarget.set(x, y, z);
  camCtrl.goalRadius = clamp(r * viewScale(), camCtrl.minRadius, camCtrl.maxRadius);
  camCtrl.goalTheta = nearestAngle(camCtrl.theta, theta);
  camCtrl.goalPhi = phi;
}

function handleResize() {
  if (!sceneReady) return;
  const el = $("canvas-container");
  const w = el.clientWidth, h = el.clientHeight;
  if (!w || !h) return;
  const prevScale = viewScale();
  camera.aspect = w / h;
  camera.fov = camera.aspect < 0.8 ? 56 : 48;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  // 轉向（直/橫）時依比例調整目前鏡頭距離
  const ratio = viewScale() / prevScale;
  if (Math.abs(ratio - 1) > 0.01) {
    camCtrl.goalRadius = clamp(camCtrl.goalRadius * ratio, camCtrl.minRadius, camCtrl.maxRadius);
  }
}

function setupCameraInput() {
  const el = $("canvas-container");
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const tmpRight = new THREE.Vector3();
  const pointers = new Map();
  let gesture = null;
  let multiTouch = false;
  let pinchStartDist = 0, pinchStartRadius = 26, prevMidX = 0, prevMidY = 0;

  function pickObject(clientX, clientY) {
    const rect = el.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(raycastTargets, false);
    return hits.length ? hits[0].object.userData : null;
  }

  function handleTap(clientX, clientY) {
    const hit = pickObject(clientX, clientY);
    if (!hit) return;
    if (hit.type === "character") {
      interactWithCharacter(hit.charId);
    } else if (hit.type === "vocabCard") {
      selectActiveWord(hit.wordId, true, { scrollList: true });
      speakWordById(hit.wordId);
      playSfx("select");
    } else if (hit.type === "heroCard") {
      flipHero3DCard();
      speakWordById(state.activeWordId);
    }
  }

  function orbit(dx, dy, speed) {
    camCtrl.goalTheta -= dx * speed;
    camCtrl.goalPhi = clamp(camCtrl.goalPhi - dy * speed, camCtrl.minPhi, camCtrl.maxPhi);
  }

  function pan(dx, dy) {
    const k = 0.03 * (camCtrl.radius / 26);
    camera.getWorldDirection(tmpRight);
    tmpRight.cross(camera.up).normalize();
    camCtrl.goalTarget.addScaledVector(tmpRight, -dx * k);
    camCtrl.goalTarget.y = clamp(camCtrl.goalTarget.y + dy * k, 0.5, 12);
  }

  function pinchInfo() {
    const [a, b] = [...pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
  }

  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2) return;
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      multiTouch = false;
      gesture = {
        downX: e.clientX,
        downY: e.clientY,
        moved: false,
        isMouse: e.pointerType === "mouse",
        pan: e.button === 2 || e.shiftKey
      };
      el.classList.add("is-dragging");
    } else if (pointers.size === 2) {
      multiTouch = true;
      const info = pinchInfo();
      pinchStartDist = info.dist;
      pinchStartRadius = camCtrl.goalRadius;
      prevMidX = info.midX;
      prevMidY = info.midY;
    }
  });

  el.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === "mouse") updateHoverCursor(e);
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;

    if (pointers.size === 1 && gesture && !multiTouch) {
      const threshold = gesture.isMouse ? 5 : 9;
      if (Math.hypot(e.clientX - gesture.downX, e.clientY - gesture.downY) > threshold) gesture.moved = true;
      if (gesture.pan || e.shiftKey) pan(dx, dy);
      else orbit(dx, dy, gesture.isMouse ? 0.0065 : 0.0075);
    } else if (pointers.size === 2) {
      const info = pinchInfo();
      if (pinchStartDist > 0 && info.dist > 0) {
        camCtrl.goalRadius = clamp(pinchStartRadius * (pinchStartDist / info.dist), camCtrl.minRadius, camCtrl.maxRadius);
      }
      pan(info.midX - prevMidX, info.midY - prevMidY);
      prevMidX = info.midX;
      prevMidY = info.midY;
    }
  });

  const endPointer = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (e.type === "pointerup" && pointers.size === 0 && gesture && !gesture.moved && !multiTouch) {
      handleTap(e.clientX, e.clientY);
    }
    if (pointers.size === 0) {
      gesture = null;
      el.classList.remove("is-dragging");
    }
  };
  el.addEventListener("pointerup", endPointer);
  el.addEventListener("pointercancel", endPointer);
  el.addEventListener("contextmenu", (e) => e.preventDefault());

  el.addEventListener("wheel", (e) => {
    e.preventDefault();
    const factor = Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0012));
    camCtrl.goalRadius = clamp(camCtrl.goalRadius * factor, camCtrl.minRadius, camCtrl.maxRadius);
  }, { passive: false });

  // 桌機：滑過可互動物件時顯示手指游標（節流）
  let lastHover = 0;
  function updateHoverCursor(e) {
    const now = performance.now();
    if (now - lastHover < 90) return;
    lastHover = now;
    el.style.cursor = pickObject(e.clientX, e.clientY) ? "pointer" : "";
  }

  window.addEventListener("resize", handleResize);
  window.addEventListener("orientationchange", () => setTimeout(handleResize, 250));
}

function resetCameraOverview(silent = false) {
  setCamGoal(0, 2.2, 0, 26, 0.45, 1.05);
  if (!silent) {
    playSfx("select");
    showToast("🌐 已回到園區全景總覽視角");
  }
}

const ZONES = {
  carousel: { goal: [0, 2.5, 0, 13.5, 0.25, 1.18], msg: "🃏 聚焦：中央 3D 單字卡旋轉舞台" },
  heritage: { goal: [-16, 2.5, -2, 14.5, -0.85, 1.12], msg: "🏛️ 聚焦：西側古蹟保存亭與珍寶圓頂" },
  urban: { goal: [17, 4.5, -2, 17.5, 0.95, 1.1], msg: "🏙️ 聚焦：東側現代都市摩天樓與單軌樞紐" },
  mission: { goal: [0, 3.5, -16, 14, 0.05, 1.15], msg: "📡 聚焦：北側行動指揮塔與全息看板" }
};

function focusZone(zone) {
  if (zone === "overview") return resetCameraOverview();
  const z = ZONES[zone];
  if (!z) return;
  setCamGoal(...z.goal);
  playSfx("select");
  showToast(z.msg);
}

const LIGHTING = {
  day: { bg: 0x87ceeb, sun: 0xfffbeb, sunI: 1.35, hemiI: 0.75, pointI: 1.0, msg: "☀️ 切換為：晴朗白晝光照", theme: "#0f172a" },
  sunset: { bg: 0xfb923c, sun: 0xfdba74, sunI: 1.25, hemiI: 0.55, pointI: 1.6, msg: "🌅 切換為：黃昏暖陽光照", theme: "#1c1917" },
  night: { bg: 0x090d1a, sun: 0x6366f1, sunI: 0.45, hemiI: 0.35, pointI: 2.6, msg: "🌙 切換為：夜間霓虹光影", theme: "#090d1a" }
};

function setLightingMode(mode, silent = false) {
  const cfg = LIGHTING[mode];
  if (!cfg) return;
  state.lightingMode = mode;
  saveSettings();
  ["day", "sunset", "night"].forEach((m) => {
    const btn = $(`light-${m}`);
    btn.classList.toggle("is-active", m === mode);
    btn.setAttribute("aria-pressed", String(m === mode));
  });

  if (sceneReady) {
    scene.background.setHex(cfg.bg);
    scene.fog.color.setHex(cfg.bg);
    sunLight.color.setHex(cfg.sun);
    sunLight.intensity = cfg.sunI;
    hemiLight.intensity = cfg.hemiI;
    pointLights.forEach((p) => { p.intensity = cfg.pointI; });
  }
  if (!silent) {
    showToast(cfg.msg);
    playSfx("select");
  }
}

// =========================================================================
// 5. 3D CARD SELECTION, FLIPPING & CHARACTER INTERACTION
// =========================================================================
function selectActiveWord(wordId, resetToFront = true, opts = {}) {
  state.activeWordId = wordId;
  const item = getWordById(wordId);

  $("hud-word-num").textContent = `#${item.id}`;
  $("hud-word-en").textContent = item.word;
  $("hud-word-ipa").textContent = item.ipa;
  $("hud-word-zh").textContent = item.zh;

  if (resetToFront) {
    state.heroFlipped = false;
    state.heroFlipTargetRot = 0;
  }
  updateHeroCardTextures();
  saveSettings();

  // 教學清單同步高亮
  document.querySelectorAll("#teach-list .glass-card.is-active").forEach((el) => el.classList.remove("is-active"));
  const card = document.querySelector(`#teach-list [data-word-card="${wordId}"]`);
  if (card) {
    card.classList.add("is-active");
    if (opts.scrollList && state.activeTab === "teach" && !state.hudCollapsed) {
      card.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion ? "auto" : "smooth" });
    }
  }
}

function stepActiveWord(delta) {
  const idx = VOCAB_DATA.findIndex((w) => w.id === state.activeWordId);
  const next = VOCAB_DATA[(idx + delta + TOTAL_WORDS) % TOTAL_WORDS].id;
  selectActiveWord(next, true, { scrollList: true });
  speakWordById(next);
  playSfx("select");
}

function flipHero3DCard(forceFlipState = null) {
  state.heroFlipped = forceFlipState !== null ? forceFlipState : !state.heroFlipped;
  state.heroFlipTargetRot = state.heroFlipped ? Math.PI : 0;
  playSfx("flip");
}

function interactWithCharacter(charId) {
  const char = CHARACTERS_DATA[charId];
  if (!char) return;
  state.activeCharId = charId;
  state.charDialogueIndex = 0;

  setCamGoal(char.pos.x, char.pos.y + 1.8, char.pos.z, char.camOffset.dist, char.camOffset.theta, char.camOffset.phi);
  if (character3DObjects[charId]) character3DObjects[charId].waveTimer = 2.6;

  // 手機版：收起底部抽屜，讓角色與對話框都看得到
  if (isMobileLayout() && !state.hudCollapsed) setHudCollapsed(true);

  playSfx("character");
  renderCharacterDialog();
  speakCharacterLine();
}

function renderCharacterDialog() {
  const char = CHARACTERS_DATA[state.activeCharId];
  if (!char) return;
  const dlg = char.dialogues[state.charDialogueIndex % char.dialogues.length];

  $("character-dialog").classList.remove("hidden");
  $("char-avatar").textContent = char.avatar;
  $("char-name").textContent = char.name;
  $("char-role").textContent = char.role;
  $("char-zone-tag").textContent = char.zoneTag;
  $("char-line-en").textContent = `"${dlg.en}"`;
  $("char-line-zh").textContent = `「${dlg.zh}」`;

  $("char-related-words").innerHTML = char.wordIds.map((wid) => {
    const w = getWordById(wid);
    return `<button type="button" onclick="selectActiveWord(${wid}, true, { scrollList: true }); speakWordById(${wid}, null, this)"
      class="px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500 text-sky-200 hover:text-white text-2xs font-semibold border border-sky-400/30 transition">
      #${wid} ${escapeHTML(w.word)} 🔊
    </button>`;
  }).join("");
}

function speakCharacterLine() {
  const char = CHARACTERS_DATA[state.activeCharId];
  if (!char) return;
  const dlg = char.dialogues[state.charDialogueIndex % char.dialogues.length];
  speakText(dlg.en, null, $("char-speak-btn"));
}

function nextCharacterLine() {
  state.charDialogueIndex++;
  playSfx("select");
  renderCharacterDialog();
  speakCharacterLine();
}

function closeCharacterDialog() {
  $("character-dialog").classList.add("hidden");
  state.activeCharId = null;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

// 3D 角色名牌：投影到 2D 畫面
const labelEls = {};
const projVec = { v: null };

function setupFloatingLabels() {
  const container = $("floating-labels");
  container.innerHTML = Object.values(CHARACTERS_DATA).map((c) => `
    <button type="button" id="label-${c.id}" onclick="interactWithCharacter('${c.id}')" aria-label="與${escapeHTML(c.name)}對話"
      class="char-badge px-2.5 py-1 rounded-full glass-panel border border-amber-300/40 text-xs font-bold text-white shadow-lg flex items-center gap-1">
      <span aria-hidden="true">${c.avatar}</span>
      <span>${escapeHTML(c.name.split(" ")[0])}</span>
    </button>
  `).join("");
  Object.keys(CHARACTERS_DATA).forEach((id) => { labelEls[id] = $(`label-${id}`); });
  projVec.v = new THREE.Vector3();
}

function updateFloatingLabels() {
  const w = renderer.domElement.clientWidth;
  const h = renderer.domElement.clientHeight;
  const proj = projVec.v;

  Object.values(CHARACTERS_DATA).forEach((c) => {
    const el = labelEls[c.id];
    if (!el) return;
    proj.set(c.pos.x, c.pos.y + 3.15, c.pos.z).project(camera);
    const sx = (proj.x * 0.5 + 0.5) * w;
    const sy = (-proj.y * 0.5 + 0.5) * h;
    const visible = proj.z < 1 && sx > -60 && sx < w + 60 && sy > -20 && sy < h + 60;
    if (!visible) {
      if (el.style.opacity !== "0") {
        el.style.opacity = "0";
        el.style.pointerEvents = "none";
      }
      return;
    }
    el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    if (el.style.opacity !== "1") {
      el.style.opacity = "1";
      el.style.pointerEvents = "auto";
    }
  });
}

// =========================================================================
// 6. HUD TABS: TEACHING UNIT, PRACTICE DRILL, QUIZ
// =========================================================================
function setHudCollapsed(collapsed) {
  state.hudCollapsed = collapsed;
  document.body.classList.toggle("hud-collapsed", collapsed);
  $("collapse-icon").textContent = collapsed ? "▲" : "▼";
  $("collapse-text").textContent = collapsed ? "展開" : "收合";
  $("btn-hud-collapse").setAttribute("aria-expanded", String(!collapsed));
}

function toggleHudCollapse() {
  setHudCollapsed(!state.hudCollapsed);
  playSfx("select");
}

function switchTab(tab, silent = false) {
  // 手機抽屜：再次點擊目前分頁 → 收合
  if (!silent && tab === state.activeTab && !state.hudCollapsed && isMobileLayout()) {
    setHudCollapsed(true);
    return;
  }
  state.activeTab = tab;
  if (state.hudCollapsed && !silent) setHudCollapsed(false);

  ["teach", "practice", "quiz"].forEach((t) => {
    $(`tab-btn-${t}`).setAttribute("aria-selected", String(t === tab));
    $(`panel-${t}`).classList.toggle("hidden", t !== tab);
  });
  $("hud-body").scrollTop = 0;

  if (tab === "practice") {
    if (state.practiceMode === "flashcard") renderPracticeCard();
    else setupSpellingWord(state.spellingWordId);
  }
  if (tab === "quiz") renderQuizBest();
  if (!silent) playSfx("select");
}

// ---------- TAB 1: TEACHING UNIT ----------
function unitWordIds(unit) {
  return VOCAB_DATA.filter((w) => unit === "all" || String(w.unit) === unit).map((w) => w.id);
}

function setUnitFilter(unit, silent = false) {
  state.unitFilter = unit;
  ["all", "1", "2", "3"].forEach((u) => {
    const btn = $(`unit-btn-${u}`);
    btn.classList.toggle("is-active", u === unit);
    btn.setAttribute("aria-pressed", String(u === unit));
  });
  // 演練佇列跟著單元篩選
  state.practiceQueue = unitWordIds(unit);
  state.practiceIndex = 0;
  renderTeachList();
  if (!silent) playSfx("select");
}

function renderTeachList() {
  const container = $("teach-list");
  const rawQuery = ($("teach-search").value || "").trim();
  const query = rawQuery.toLowerCase();

  const filtered = VOCAB_DATA.filter((item) => {
    const matchUnit = state.unitFilter === "all" || String(item.unit) === state.unitFilter;
    const matchQuery = !query ||
      item.word.toLowerCase().includes(query) ||
      item.zh.toLowerCase().includes(query) ||
      item.sentences.some((s) => s.en.toLowerCase().includes(query) || s.zh.includes(rawQuery));
    return matchUnit && matchQuery;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">找不到符合「${escapeHTML(rawQuery)}」的單字</div>`;
    return;
  }

  container.innerHTML = filtered.map((item) => {
    const mastered = state.masteredIds.has(item.id);
    const active = item.id === state.activeWordId;
    return `
      <article class="glass-card rounded-2xl p-3 space-y-2 ${active ? "is-active" : ""}" data-word-card="${item.id}">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2 flex-wrap min-w-0">
            <span class="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300 text-2xs font-extrabold">#${item.id}</span>
            <button type="button" onclick="selectActiveWord(${item.id}, true); speakWordById(${item.id}, null, this)"
              class="text-lg font-extrabold text-white hover:text-sky-300 flex items-center gap-1.5 transition">
              <span>${item.word}</span>
              <span class="w-6 h-6 rounded-full bg-sky-500/25 hover:bg-sky-500 text-sky-200 hover:text-white flex items-center justify-center text-xs" aria-hidden="true">🔊</span>
            </button>
            <span class="text-sm text-slate-300 font-mono">${item.ipa}</span>
          </div>
          <button type="button" onclick="toggleWordMastery(${item.id})" aria-pressed="${mastered}"
            class="px-2 py-1 rounded-full text-2xs font-bold border transition shrink-0 ${mastered ? "bg-emerald-500/25 text-emerald-300 border-emerald-400/40" : "bg-slate-800 text-slate-400 border-slate-600 hover:text-white"}">
            ${mastered ? "✅ 已熟練" : "☆ 標記熟練"}
          </button>
        </div>

        <div class="text-sm font-bold text-amber-300">${item.zh}</div>
        <div class="text-2xs text-emerald-300/90 bg-emerald-950/40 px-2.5 py-1 rounded-lg border border-emerald-500/20">💡 ${item.tip}</div>

        <div class="space-y-1.5 pt-1">
          ${item.sentences.map((s, sIdx) => `
            <div class="p-2 rounded-xl bg-slate-900/75 border border-slate-700/60 space-y-0.5">
              <div class="flex items-start justify-between gap-2">
                <p onclick="speakSentenceById(${item.id}, ${sIdx})" class="text-sm text-slate-100 hover:text-sky-300 cursor-pointer leading-relaxed font-medium">${sIdx + 1}. ${s.en}</p>
                <button type="button" onclick="speakSentenceById(${item.id}, ${sIdx}, this)" aria-label="朗讀例句 ${sIdx + 1}"
                  class="w-7 h-7 rounded-full bg-sky-600/80 hover:bg-sky-500 text-white text-2xs flex items-center justify-center shrink-0 transition" title="朗讀此例句">🔊</button>
              </div>
              <p class="text-xs text-slate-400">${s.zh}</p>
            </div>
          `).join("")}
        </div>
      </article>
    `;
  }).join("");
}

function toggleWordMastery(wordId) {
  if (state.masteredIds.has(wordId)) {
    state.masteredIds.delete(wordId);
  } else {
    state.masteredIds.add(wordId);
    playSfx("correct");
  }
  saveMastery();
  renderTeachList();
  updateMainBillboard();
}

// ---------- TAB 2: PRACTICE DRILL ----------
function setPracticeMode(mode, silent = false) {
  state.practiceMode = mode;
  $("prac-mode-flashcard").classList.toggle("is-active", mode === "flashcard");
  $("prac-mode-spelling").classList.toggle("is-active", mode === "spelling");
  $("practice-flashcard-view").classList.toggle("hidden", mode !== "flashcard");
  $("practice-spelling-view").classList.toggle("hidden", mode !== "spelling");
  if (silent) return;
  if (mode === "flashcard") renderPracticeCard();
  else setupSpellingWord(getCurrentPracticeWord().id);
  playSfx("select");
}

function getCurrentPracticeWord() {
  if (!state.practiceQueue.length) state.practiceQueue = VOCAB_DATA.map((w) => w.id);
  const id = state.practiceQueue[state.practiceIndex % state.practiceQueue.length];
  return getWordById(id);
}

function shufflePracticeQueue() {
  state.practiceQueue = shuffle(unitWordIds(state.unitFilter));
  state.practiceIndex = 0;
  renderPracticeCard();
  playSfx("select");
  showToast("🔀 已隨機洗牌單字卡順序");
}

function renderPracticeCard() {
  const item = getCurrentPracticeWord();
  state.practiceFlipped = false;
  $("prac-card-inner").classList.remove("is-flipped");

  const unitLabel = state.unitFilter === "all" ? "" : `（單元${["", "一", "二", "三"][+state.unitFilter] || state.unitFilter}）`;
  $("prac-progress-label").textContent = `第 ${state.practiceIndex + 1} / ${state.practiceQueue.length} 張${unitLabel}`;
  $("prac-front-num").textContent = `#${item.id} · Unit ${item.unit}`;
  $("prac-front-word").textContent = item.word;
  $("prac-front-ipa").textContent = item.ipa;

  const mastered = state.masteredIds.has(item.id);
  const badge = $("prac-mastery-badge");
  badge.textContent = mastered ? "✅ 已熟練" : "待熟練";
  badge.className = mastered
    ? "px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 text-2xs font-bold"
    : "px-2 py-0.5 rounded-full bg-slate-700 text-slate-300 text-2xs";

  $("prac-back-word").textContent = `#${item.id} ${item.word} ${item.ipa}`;
  $("prac-back-zh").textContent = item.zh;
  $("prac-back-tip").textContent = `💡 ${item.tip}`;
  $("prac-back-ex-en").textContent = item.sentences[0].en;
  $("prac-back-ex-zh").textContent = item.sentences[0].zh;

  selectActiveWord(item.id, true);
}

function flipPracticeCard() {
  state.practiceFlipped = !state.practiceFlipped;
  $("prac-card-inner").classList.toggle("is-flipped", state.practiceFlipped);
  flipHero3DCard(state.practiceFlipped);
  if (state.practiceFlipped) speakSentenceById(getCurrentPracticeWord().id, 0);
  else speakWordById(getCurrentPracticeWord().id);
}

function markPracticeResult(known) {
  const item = getCurrentPracticeWord();
  if (known) {
    state.masteredIds.add(item.id);
    saveMastery();
    playSfx("correct");
    state.practiceIndex = (state.practiceIndex + 1) % state.practiceQueue.length;
    if (state.practiceIndex === 0) showToast("🎉 本輪單字卡已全部演練完畢！");
  } else {
    // 間隔重複：排到 3 張之後再次出現
    playSfx("select");
    const removed = state.practiceQueue.splice(state.practiceIndex, 1)[0];
    const insertAt = Math.min(state.practiceQueue.length, state.practiceIndex + 3);
    state.practiceQueue.splice(insertAt, 0, removed);
    showToast(`🔄 「${item.word}」已排入稍後再次演練`);
  }
  renderPracticeCard();
  speakWordById(getCurrentPracticeWord().id);
}

/** 從測驗報告直接演練錯題 */
function practiceMissedWords() {
  const ids = state.quiz.missedWordIds;
  if (!ids.length) return;
  state.practiceQueue = [...ids];
  state.practiceIndex = 0;
  switchTab("practice", true);
  setPracticeMode("flashcard");
  showToast(`🔁 開始演練 ${ids.length} 個錯題單字`);
}

// Mode B: Spelling & Cloze
function setupSpellingWord(wordId) {
  state.spellingWordId = wordId;
  state.spellingLocked = false;
  const item = getWordById(wordId);
  selectActiveWord(wordId, true);

  $("spell-zh-hint").textContent = item.zh;
  $("spell-cloze-en").textContent = makeCloze(item);

  const input = $("spell-input");
  input.value = "";
  if (!isCoarsePointer) input.focus({ preventScroll: true }); // 手機不自動彈出鍵盤
  $("spell-feedback").classList.add("hidden");

  speakWordById(wordId);
}

function speakSpellingPrompt(rate = null, btn = null) {
  speakWordById(state.spellingWordId, rate, btn);
}

function showSpellingLetterHint() {
  const w = getWordById(state.spellingWordId).word;
  const masked = w[0] + " _".repeat(Math.max(1, w.length - 2)) + " " + w[w.length - 1];
  const fb = $("spell-feedback");
  fb.className = "p-2.5 rounded-xl text-xs font-semibold bg-sky-500/20 text-sky-200 border border-sky-400/30";
  fb.textContent = `💡 字母提示（共 ${w.length} 個字母）：${masked}`;
}

function checkSpellingAnswer() {
  if (state.spellingLocked) return;
  const item = getWordById(state.spellingWordId);
  const userAns = ($("spell-input").value || "").trim().toLowerCase();
  const fb = $("spell-feedback");
  if (!userAns) {
    fb.className = "p-2.5 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 border border-slate-600";
    fb.textContent = "✏️ 請先輸入你聽到的英文單字";
    return;
  }

  if (userAns === item.word.toLowerCase()) {
    state.spellingLocked = true;
    playSfx("correct");
    state.masteredIds.add(item.id);
    saveMastery();
    fb.className = "p-2.5 rounded-xl text-xs font-bold bg-emerald-500/25 text-emerald-200 border border-emerald-400/40";
    fb.innerHTML = `🎉 完全正確！<strong>${escapeHTML(item.word)}</strong> ${escapeHTML(item.ipa)} — 即將進入下一題...`;
    speakWordById(item.id);
    setTimeout(nextSpellingWord, 1300);
  } else {
    playSfx("wrong");
    fb.className = "p-2.5 rounded-xl text-xs font-bold bg-rose-500/25 text-rose-200 border border-rose-400/40";
    fb.textContent = "❌ 再試一次！可點擊「💡 提示首尾字母」或「🔊 重聽」";
  }
}

function nextSpellingWord() {
  const queue = state.practiceQueue.length ? state.practiceQueue : VOCAB_DATA.map((w) => w.id);
  const pos = queue.indexOf(state.spellingWordId);
  setupSpellingWord(queue[(pos + 1) % queue.length]);
}

// ---------- TAB 3: QUIZ ----------
const QUIZ_TYPES = ["meaning", "listening", "cloze"];

function startQuiz(count) {
  const total = Math.min(count, TOTAL_WORDS);
  const pool = shuffle(VOCAB_DATA).slice(0, total);

  const questions = pool.map((target, idx) => {
    const distractors = shuffle(VOCAB_DATA.filter((w) => w.id !== target.id)).slice(0, 3);
    return { target, qType: QUIZ_TYPES[idx % QUIZ_TYPES.length], options: shuffle([target, ...distractors]) };
  });

  state.quiz = { questions, currentIndex: 0, correct: 0, streak: 0, maxStreak: 0, answered: false, missedWordIds: [] };

  $("quiz-start-view").classList.add("hidden");
  $("quiz-report-view").classList.add("hidden");
  $("quiz-active-view").classList.remove("hidden");
  $("quiz-q-total").textContent = total;

  playSfx("select");
  renderQuizQuestion();
}

function renderQuizQuestion() {
  const q = state.quiz.questions[state.quiz.currentIndex];
  const total = state.quiz.questions.length;
  state.quiz.answered = false;
  selectActiveWord(q.target.id, true);

  $("quiz-q-num").textContent = state.quiz.currentIndex + 1;
  $("quiz-score").textContent = state.quiz.correct;
  $("quiz-streak").textContent = state.quiz.streak;
  $("quiz-progress-bar").style.width = `${(state.quiz.currentIndex / total) * 100}%`;
  $("quiz-next-bar").classList.add("hidden");

  const badge = $("quiz-type-badge");
  const mainPrompt = $("quiz-prompt-main");
  const subPrompt = $("quiz-prompt-sub");
  const optContainer = $("quiz-options");

  const speakBtn = (opt) => `<button type="button" onclick="speakWordById(${opt.id}, null, this)" class="quiz-speak-btn" title="試聽此選項發音" aria-label="試聽 ${escapeHTML(opt.word)}">🔊</button>`;

  if (q.qType === "meaning") {
    badge.textContent = "📖 英中字義配對";
    mainPrompt.textContent = q.target.word;
    subPrompt.textContent = `${q.target.ipa} — 請選出最符合的中文解釋`;
    speakWordById(q.target.id);
    optContainer.innerHTML = q.options.map((opt) => `
      <button type="button" data-id="${opt.id}" onclick="submitQuizAnswer(${opt.id}, this)" class="quiz-opt-btn">${opt.zh}</button>
    `).join("");
  } else if (q.qType === "listening") {
    badge.textContent = "🎧 聽力發音辨識";
    mainPrompt.textContent = "請聆聽英語發音，選出正確的英文單字：";
    subPrompt.textContent = `釋義提示：${q.target.zh}`;
    speakWordById(q.target.id);
    optContainer.innerHTML = q.options.map((opt) => `
      <div class="flex items-center gap-1.5">
        <button type="button" data-id="${opt.id}" onclick="submitQuizAnswer(${opt.id}, this)" class="quiz-opt-btn flex-1 font-bold text-white">
          ${opt.word} <span class="text-xs font-normal text-slate-400 ml-1">${opt.ipa}</span>
        </button>
        ${speakBtn(opt)}
      </div>
    `).join("");
  } else {
    badge.textContent = "✍️ 例句語境克漏字";
    mainPrompt.textContent = makeCloze(q.target);
    subPrompt.textContent = q.target.sentences[0].zh;
    speakSentenceById(q.target.id, 0);
    optContainer.innerHTML = q.options.map((opt) => `
      <div class="flex items-center gap-1.5">
        <button type="button" data-id="${opt.id}" onclick="submitQuizAnswer(${opt.id}, this)" class="quiz-opt-btn flex-1 font-bold text-white">
          ${opt.word} <span class="text-xs font-normal text-slate-400 ml-1">(${opt.zh.split("；")[0]})</span>
        </button>
        ${speakBtn(opt)}
      </div>
    `).join("");
  }
}

function speakCurrentQuizPrompt(btn = null) {
  const q = state.quiz.questions[state.quiz.currentIndex];
  if (!q) return;
  if (q.qType === "cloze") speakSentenceById(q.target.id, 0, btn);
  else speakWordById(q.target.id, null, btn);
}

function submitQuizAnswer(selectedId, btnEl) {
  if (state.quiz.answered) return;
  state.quiz.answered = true;

  const q = state.quiz.questions[state.quiz.currentIndex];
  const isCorrect = selectedId === q.target.id;

  document.querySelectorAll(".quiz-opt-btn").forEach((b) => {
    b.disabled = true;
    if (Number(b.dataset.id) === q.target.id) b.classList.add("is-correct");
  });

  if (isCorrect) {
    playSfx("correct");
    state.quiz.correct++;
    state.quiz.streak++;
    state.quiz.maxStreak = Math.max(state.quiz.maxStreak, state.quiz.streak);
    state.masteredIds.add(q.target.id);
    saveMastery();
  } else {
    playSfx("wrong");
    state.quiz.streak = 0;
    if (!state.quiz.missedWordIds.includes(q.target.id)) state.quiz.missedWordIds.push(q.target.id);
    btnEl.classList.add("is-wrong");
  }

  $("quiz-score").textContent = state.quiz.correct;
  $("quiz-streak").textContent = state.quiz.streak;
  $("quiz-progress-bar").style.width = `${((state.quiz.currentIndex + 1) / state.quiz.questions.length) * 100}%`;
  $("quiz-explain-text").innerHTML =
    `${isCorrect ? "✅" : "❌"} 正解：<strong class="text-amber-300">${escapeHTML(q.target.word)}</strong> (${escapeHTML(q.target.zh)})`;
  $("quiz-next-bar").classList.remove("hidden");
  const isLast = state.quiz.currentIndex >= state.quiz.questions.length - 1;
  $("quiz-next-btn").textContent = isLast ? "查看成績 🏁" : "下一題 ▶";
  $("quiz-next-btn").focus({ preventScroll: true });
  speakWordById(q.target.id);
}

function nextQuizQuestion() {
  state.quiz.currentIndex++;
  if (state.quiz.currentIndex >= state.quiz.questions.length) showQuizReport();
  else renderQuizQuestion();
  $("hud-body").scrollTop = 0;
}

function showQuizReport() {
  $("quiz-active-view").classList.add("hidden");
  $("quiz-report-view").classList.remove("hidden");

  const total = state.quiz.questions.length;
  const correctCount = state.quiz.correct;
  const finalScore = Math.round((correctCount / total) * 100);

  $("report-score").textContent = finalScore;
  $("report-summary").textContent = `答對 ${correctCount} / ${total} 題，最高連對 ${state.quiz.maxStreak} 題！`;

  const best = store.get("vocab3d_quiz_best", null);
  if (!best || finalScore > best.score || (finalScore === best.score && total > best.total)) {
    store.set("vocab3d_quiz_best", { score: finalScore, total, date: new Date().toISOString().slice(0, 10) });
    if (best) showToast(`🏅 新紀錄！${finalScore} 分`);
  }

  const missedList = $("report-missed-list");
  const missedTitle = $("report-missed-box").querySelector("p");
  $("btn-retry-missed").disabled = state.quiz.missedWordIds.length === 0;
  $("btn-retry-missed").classList.toggle("opacity-40", state.quiz.missedWordIds.length === 0);

  if (state.quiz.missedWordIds.length === 0) {
    missedTitle.textContent = "🌟 太棒了！本次測驗全數答對，無錯題！";
    missedTitle.className = "text-xs text-emerald-300 font-bold text-center py-2";
    missedList.innerHTML = "";
  } else {
    missedTitle.textContent = "📌 建議複習單字（點擊發音）：";
    missedTitle.className = "text-xs font-bold text-amber-300";
    missedList.innerHTML = state.quiz.missedWordIds.map((wid) => {
      const w = getWordById(wid);
      return `
        <div class="p-2 rounded-xl bg-slate-800/90 flex items-center justify-between gap-2 text-xs">
          <div class="min-w-0">
            <span class="font-bold text-white">#${w.id} ${w.word}</span>
            <span class="text-amber-300 ml-1.5">${w.zh}</span>
          </div>
          <button type="button" onclick="speakWordById(${w.id}, null, this)" class="px-2 py-1 rounded-lg bg-sky-600 text-white text-2xs font-bold shrink-0">🔊 發音</button>
        </div>
      `;
    }).join("");
  }
  playSfx("correct");
}

function resetQuizToStart() {
  $("quiz-report-view").classList.add("hidden");
  $("quiz-active-view").classList.add("hidden");
  $("quiz-start-view").classList.remove("hidden");
  renderQuizBest();
}

function renderQuizBest() {
  const best = store.get("vocab3d_quiz_best", null);
  $("quiz-best").textContent = best ? `🏅 最佳紀錄：${best.score} 分（${best.total} 題，${best.date}）` : "";
}

// =========================================================================
// 7. MAIN ANIMATION LOOP
// =========================================================================
let lastScreenUpdate = 0;
let firstFrameRendered = false;

function animate() {
  requestAnimationFrame(animate);
  if (document.hidden) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  // 平滑相機阻尼
  camCtrl.target.lerp(camCtrl.goalTarget, 0.1);
  camCtrl.radius += (camCtrl.goalRadius - camCtrl.radius) * 0.12;
  camCtrl.theta += (camCtrl.goalTheta - camCtrl.theta) * 0.12;
  camCtrl.phi += (camCtrl.goalPhi - camCtrl.phi) * 0.12;

  const sinPhi = Math.sin(camCtrl.phi);
  camera.position.set(
    camCtrl.target.x + camCtrl.radius * sinPhi * Math.sin(camCtrl.theta),
    camCtrl.target.y + camCtrl.radius * Math.cos(camCtrl.phi),
    camCtrl.target.z + camCtrl.radius * sinPhi * Math.cos(camCtrl.theta)
  );
  camera.lookAt(camCtrl.target);

  // 中央主卡：漂浮＋翻轉
  heroCardGroup.position.y = 3.05 + Math.sin(elapsed * 2.0) * 0.12;
  state.heroFlipCurrentRot += (state.heroFlipTargetRot - state.heroFlipCurrentRot) * 0.14;
  heroCardGroup.rotation.y = state.heroFlipCurrentRot;

  // 單字卡轉盤
  if (state.carouselAutoSpin) carouselGroup.rotation.y += dt * (prefersReducedMotion ? 0.04 : 0.14);

  // 黃金珍寶
  goldenTreasureMesh.rotation.y += dt * 1.4;
  goldenTreasureMesh.position.y = 2.15 + Math.sin(elapsed * 2.6) * 0.1;

  // 鐘樓
  clockMinuteHand.rotation.x = -elapsed * 0.8;
  clockHourHand.rotation.x = -elapsed * 0.07;
  clockPendulum.rotation.x = Math.sin(elapsed * 2.5) * 0.35;

  // 運河水波與水位計
  canalWaterMesh.position.y = 0.08 + Math.sin(elapsed * 2.2) * 0.03;
  waterLevelBarMesh.scale.y = 0.85 + Math.sin(elapsed * 1.4) * 0.15;

  // 風力發電機
  windTurbineBlades.forEach((rotor, idx) => { rotor.rotation.x += dt * (1.8 + idx * 0.3); });

  // 高架單軌電車
  if (monorailPauseTimer > 0) {
    monorailPauseTimer -= dt;
  } else {
    monorailProgress += dt * 0.22 * monorailDir;
    if (monorailProgress >= 1) {
      monorailProgress = 1;
      monorailDir = -1;
      monorailPauseTimer = 1.4;
    } else if (monorailProgress <= 0) {
      monorailProgress = 0;
      monorailDir = 1;
      monorailPauseTimer = 1.4;
    }
    monorailTrain.position.x = -17 + monorailProgress * 34;
  }

  // 雷達
  radarDishMesh.rotation.y += dt * 1.1;

  // 學習無人機
  studyDrone.position.set(Math.cos(elapsed * 0.7) * 3.8, 6.1 + Math.sin(elapsed * 3.0) * 0.18, Math.sin(elapsed * 0.7) * 3.8);
  studyDrone.lookAt(0, 3.0, 0);

  // 角色待機與揮手
  Object.values(character3DObjects).forEach((obj, idx) => {
    obj.headGroup.rotation.y = Math.sin(elapsed * 1.3 + idx) * 0.18;
    if (obj.waveTimer > 0) {
      obj.waveTimer -= dt;
      obj.rightArmGroup.rotation.z = 2.4 + Math.sin(elapsed * 12) * 0.45;
    } else {
      obj.rightArmGroup.rotation.z = Math.sin(elapsed * 1.8 + idx) * 0.08;
    }
  });

  // 3D 螢幕定期刷新
  if (elapsed - lastScreenUpdate > 0.35) {
    lastScreenUpdate = elapsed;
    updateTelemetryScreen(elapsed);
    updateMissionScreen(elapsed);
  }

  updateFloatingLabels();
  renderer.render(scene, camera);

  if (!firstFrameRendered) {
    firstFrameRendered = true;
    hideLoader();
  }
}

// =========================================================================
// 8. RWD LAYOUT, PWA, KEYBOARD & INITIALIZATION
// =========================================================================
function hideLoader() {
  const loader = $("loader");
  if (loader) loader.classList.add("is-done");
}

/** 量測頂列／左下列／底部抽屜實際高度，寫入 CSS 變數供版面計算 */
function setupLayoutObservers() {
  const rootStyle = document.documentElement.style;
  const map = { topbar: "--header-h", dock: "--dock-h", "learning-hud": "--hud-h" };
  const measure = (el) => {
    const h = Math.ceil(el.getBoundingClientRect().height);
    if (h > 0) rootStyle.setProperty(map[el.id], `${h}px`);
  };
  const els = Object.keys(map).map($);
  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver((entries) => entries.forEach((en) => measure(en.target)));
    els.forEach((el) => ro.observe(el));
  } else {
    const all = () => els.forEach(measure);
    window.addEventListener("resize", all);
    all();
  }

  // 切換手機／桌機版面時，調整學習面板預設狀態
  const onLayoutChange = () => setHudCollapsed(isMobileLayout());
  if (mqMobile.addEventListener) mqMobile.addEventListener("change", onLayoutChange);
  else if (mqMobile.addListener) mqMobile.addListener(onLayoutChange);
}

// ---------- PWA：安裝提示 ----------
let deferredInstallPrompt = null;

function setupInstallPrompt() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    $("btn-install").hidden = false;
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    $("btn-install").hidden = true;
    showToast("📲 已安裝！之後可從主畫面直接開啟");
  });
}

async function promptInstall() {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  try {
    await deferredInstallPrompt.userChoice;
  } finally {
    deferredInstallPrompt = null;
    $("btn-install").hidden = true;
  }
}

// ---------- PWA：Service Worker ----------
function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || location.protocol === "file:") return;

  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    location.reload();
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").then((reg) => {
      const notifyUpdate = (worker) => {
        showToast("🆕 學習園區有新版本", {
          duration: 0,
          action: { label: "立即更新", onClick: () => worker.postMessage({ type: "SKIP_WAITING" }) }
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) notifyUpdate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener("statechange", () => {
          if (nw.state === "installed" && navigator.serviceWorker.controller) notifyUpdate(nw);
        });
      });
    }).catch((err) => console.warn("Service Worker 註冊失敗：", err));
  });
}

function setupNetworkStatus() {
  window.addEventListener("offline", () => showToast("📴 目前離線：仍可使用已快取的學習內容"));
  window.addEventListener("online", () => showToast("🌐 已恢復網路連線"));
}

// ---------- 鍵盤快捷鍵 ----------
function setupKeyboard() {
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key) {
      case "ArrowLeft": stepActiveWord(-1); break;
      case "ArrowRight": stepActiveWord(1); break;
      case "f": case "F": flipHero3DCard(); break;
      case "s": case "S": speakWordById(state.activeWordId); break;
      case "0": resetCameraOverview(); break;
      case "a": case "A": cycleFontSize(); break;
      case "Escape": closeCharacterDialog(); break;
      default: return;
    }
    e.preventDefault();
  });
}

/** 網址參數：?tab=practice|quiz|teach、?word=5（也供 PWA 捷徑使用） */
function applyUrlParams() {
  const params = new URLSearchParams(location.search);
  const word = Number(params.get("word"));
  if (validWordId(word)) state.activeWordId = word;
  const tab = params.get("tab");
  if (["teach", "practice", "quiz"].includes(tab)) {
    switchTab(tab, true);
    setHudCollapsed(false);
  }
}

function init() {
  applyFontLevel(store.get(FONT_STORE_KEY, "md"), true);
  $("total-count").textContent = TOTAL_WORDS;
  $("btn-quiz-all").textContent = `🎯 ${TOTAL_WORDS} 題全範圍總測驗`;
  $("teach-search").addEventListener("input", () => {
    clearTimeout(renderTeachList._t);
    renderTeachList._t = setTimeout(renderTeachList, 120);
  });

  setupLayoutObservers();
  setHudCollapsed(isMobileLayout());
  setUnitFilter("all", true);
  setPracticeMode("flashcard", true);
  switchTab("teach", true);
  updateSpeechRateLabel();
  saveMastery();
  applyUrlParams();

  try {
    init3DScene();
    setupCameraInput();
    setupFloatingLabels();
    sceneReady = true;
    handleResize();
    resetCameraOverview(true);
    camCtrl.radius = camCtrl.goalRadius;
  } catch (err) {
    console.error(err);
    $("loader-text").textContent = "⚠️ 此裝置無法顯示 3D 場景（不支援 WebGL 或資源未載入），仍可使用學習面板。";
    setHudCollapsed(false);
    setTimeout(hideLoader, 2800);
  }

  setLightingMode(state.lightingMode, true);
  selectActiveWord(state.activeWordId, true);

  if (sceneReady) {
    animate();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refreshAllTextures);
  }

  setupKeyboard();
  setupInstallPrompt();
  setupNetworkStatus();
  registerServiceWorker();

  // 閒置時預先下載 Tone.js（不阻塞首次載入）
  const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 2500));
  idle(() => preloadTone().catch(() => {}), { timeout: 5000 });
}

init();
