const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const os = require("os");
const express = require("express");
const { Server } = require("socket.io");
const QRCode = require("qrcode");
const { loadCertificate } = require("./certificate");
const { CATALOG, findItem, createShopState, normalizeShop } = require("./catalog");

const PORT = process.env.PORT || 3000;
const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 3443; // khusus sensor gerak HP
const DATA_DIR = process.env.NEO_DATA_DIR || path.join(__dirname, "data");
const SAVE_FILE = path.join(DATA_DIR, "pet-state.json");
const BACKUP_FILE = path.join(DATA_DIR, "pet-state.bak.json");

const app = express();
app.use(express.static(path.join(__dirname, "public")));

const server = http.createServer(app);
const io = new Server(server);
let securePort = null; // terisi setelah server HTTPS siap

// Game tetap jalan lewat HTTP walau HTTPS gagal; hanya sensor gerak yang tidak tersedia
async function startSecureServer() {
  try {
    const pair = await loadCertificate({ rootDir: __dirname, dataDir: DATA_DIR, ip: localIp });
    const secure = https.createServer(pair, app);
    io.attach(secure);
    await new Promise((ok, fail) => {
      secure.once("error", fail);
      secure.listen(HTTPS_PORT, "0.0.0.0", ok);
    });
    securePort = HTTPS_PORT;
  } catch (err) {
    console.warn("HTTPS untuk sensor gerak tidak aktif:", err.message);
  }
}

function getLocalIP() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) candidates.push(net.address);
    }
  }
  return (
    candidates.find((ip) => ip.startsWith("192.168.")) ||
    candidates.find((ip) => ip.startsWith("10.")) ||
    candidates.find((ip) => ip.startsWith("172.")) ||
    candidates[0] ||
    "localhost"
  );
}

const localIp = getLocalIP();

// ---------- Slot Pengasuh ----------
const SLOT_META = {
  1: { color: "#0ea5e9", defaultName: "Ayah" },
  2: { color: "#f97316", defaultName: "Bunda" },
};

const slots = { 1: null, 2: null };
const mgDirections = new Map(); // socketId -> -1 | 0 | 1

const PING_MESSAGES = {
  feed: "Yuk bantu kasih makan Chippy!",
  clean: "Tolong bersihin kotoran Chippy dong!",
  play: "Gantian ajak Chippy main mini-game yuk!",
  sleep: "Waktunya matiin lampu & nidurin Chippy.",
  hug: "Elus bareng yuk biar Chippy makin senang!",
};

// ---------- Helper & State ----------
const clamp = (v, min = 0, max = 100) => Math.max(min, Math.min(max, v));
const pad2 = (n) => String(n).padStart(2, "0");
// Tanggal lokal laptop (bukan UTC) agar misi berganti tepat tengah malam
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

// Pengali waktu simulasi. "normal" dirancang untuk seharian: Kenyang penuh habis dalam ±4,5 jam.
const SPEED = {
  demo: { mul: 10, callExpire: 45 },
  normal: { mul: 0.1, callExpire: 300 },
};
// Mode Penitipan
const IDLE_DAYCARE_MS = Number(process.env.NEO_IDLE_MS) || 5 * 60 * 1000;
const OFFLINE_MIN_MS = 2 * 60 * 1000;
const OFFLINE_FLOOR = 35;
const OFFLINE_DROP_PER_HOUR = { hunger: 5, happiness: 4, cleanliness: 4, energy: 2 };
const currentSpeed = () => SPEED[pet.speedMode] || SPEED.demo;

function createEmptyCaregiverStat(slot) {
  return {
    name: SLOT_META[slot].defaultName,
    actions: 0,
    feeds: 0,
    cleans: 0,
    plays: 0,
    heals: 0,
    strokes: 0,
    rescues: 0,
    combos: 0,
  };
}

function createInitialMissions() {
  return {
    feedBoth: { slot1: false, slot2: false, done: false },
    playPass: { count: 0, target: 2, done: false },
    comboTwice: { count: 0, target: 2, done: false },
  };
}

function createMissionRewards() {
  return { feedBoth: false, playPass: false, comboTwice: false };
}

function createInitialCoop() {
  return {
    bond: 0,
    combos: 0,
    lastCare: null,
    lastComboAt: 0,
    lastBallBy: null,
    lastPassAt: 0,
    lastStrokeBy: null,
    lastHugAt: 0,
    statsBySlot: {
      1: createEmptyCaregiverStat(1),
      2: createEmptyCaregiverStat(2),
    },
    missions: createInitialMissions(),
    missionRewards: createMissionRewards(), // hadiah yang sudah diklaim hari ini
    dayKey: todayKey(),
  };
}

function createInitialPet(name = "Chippy") {
  return {
    petId: "chippy-1",
    name,
    stage: "egg",
    evolutionPath: null,
    eggProgress: 0,
    ageSeconds: 0,
    simAge: 0,
    coins: 0,
    highScores: {
      catch: 0,
      bubble: 0,
    },
    stats: {
      hunger: 78,
      happiness: 80,
      cleanliness: 88,
      energy: 92,
      discipline: 55,
    },
    careSum: 0,
    careSamples: 0,
    poopCount: 0,
    isSleeping: false,
    isSick: false,
    callActive: false,
    callTimer: 90,
    callExpire: 0,
    poopTimer: 160,
    activeMode: "idle",
    speedMode: "demo",
    sandboxMode: false, // true = ramah sensorik: tidak pernah sakit & stat minimal 50%
    daycare: { active: false, reason: null, since: 0 }, // reason: 'manual' | 'idle'
    offlinePolicy: "safe", // 'safe' = stat utuh, 'light' = turun perlahan saat laptop mati
    lastSavedAt: 0,
    shop: createShopState(),
    coop: createInitialCoop(),
    logs: [
      { ts: Date.now(), text: "Telur baru tiba di kamar!", actorSlot: 0, actorName: "Sistem", actorColor: "#14b8a6" },
    ],
  };
}

function mergeCoop(rawCoop) {
  const base = createInitialCoop();
  if (!rawCoop || typeof rawCoop !== "object") return base;
  const rewards = createMissionRewards();
  for (const key of Object.keys(rewards)) {
    // Save lama belum punya missionRewards: misi yang sudah selesai dianggap sudah dihadiahi
    rewards[key] = Boolean(rawCoop.missionRewards?.[key] ?? rawCoop.missions?.[key]?.done);
  }
  return {
    ...base,
    ...rawCoop,
    statsBySlot: {
      1: { ...base.statsBySlot[1], ...(rawCoop.statsBySlot?.[1] || {}) },
      2: { ...base.statsBySlot[2], ...(rawCoop.statsBySlot?.[2] || {}) },
    },
    missions: {
      feedBoth: { ...base.missions.feedBoth, ...(rawCoop.missions?.feedBoth || {}) },
      playPass: { ...base.missions.playPass, ...(rawCoop.missions?.playPass || {}) },
      comboTwice: { ...base.missions.comboTwice, ...(rawCoop.missions?.comboTwice || {}) },
    },
    missionRewards: rewards,
  };
}

function readSave(file) {
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!parsed || !parsed.petId || !parsed.stats) throw new Error("isi save tidak lengkap");
  const init = createInitialPet();
  return {
    ...init,
    ...parsed,
    coins: Number(parsed.coins) || 0,
    highScores: { ...init.highScores, ...(parsed.highScores || {}) },
    stats: { ...init.stats, ...parsed.stats },
    daycare: { ...init.daycare, ...(parsed.daycare || {}) },
    sandboxMode: Boolean(parsed.sandboxMode),
    offlinePolicy: parsed.offlinePolicy === "light" ? "light" : "safe",
    lastSavedAt: Number(parsed.lastSavedAt) || 0,
    shop: normalizeShop(parsed.shop),
    coop: mergeCoop(parsed.coop),
    logs: Array.isArray(parsed.logs) ? parsed.logs : init.logs,
  };
}

function loadPet() {
  if (fs.existsSync(SAVE_FILE)) {
    try {
      return readSave(SAVE_FILE);
    } catch (err) {
      console.warn("Save utama tidak terbaca:", err.message);
      // Sisihkan file rusak, jangan sampai tertimpa
      const aside = path.join(DATA_DIR, `pet-state.rusak-${Date.now()}.json`);
      try {
        fs.renameSync(SAVE_FILE, aside);
        console.warn("File rusak disimpan di:", aside);
      } catch (e) {
        console.warn("Gagal menyisihkan file rusak:", e.message);
      }
    }
  }
  if (fs.existsSync(BACKUP_FILE)) {
    try {
      const restored = readSave(BACKUP_FILE);
      console.warn("Progres dipulihkan dari cadangan.");
      return restored;
    } catch (err) {
      console.warn("Cadangan juga tidak terbaca, membuat telur baru:", err.message);
    }
  }
  return createInitialPet();
}

let pet = loadPet();
let stateDirty = false;
let ticksSinceSave = 0;

function savePet() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    pet.lastSavedAt = Date.now();
    // Tulis ke file sementara lalu ganti nama, agar mati listrik tidak merusak save utama
    const tmp = `${SAVE_FILE}.tmp`;
    const fd = fs.openSync(tmp, "w");
    try {
      fs.writeFileSync(fd, JSON.stringify(pet, null, 2), "utf8");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    if (fs.existsSync(SAVE_FILE)) fs.copyFileSync(SAVE_FILE, BACKUP_FILE);
    fs.renameSync(tmp, SAVE_FILE);
    stateDirty = false;
  } catch (err) {
    console.warn("Gagal menyimpan progres:", err.message);
  }
}

function pushLog(text, actor = null) {
  const entry = {
    ts: Date.now(),
    text,
    actorSlot: actor?.slot ?? 0,
    actorName: actor?.name || "Sistem",
    actorColor: actor?.color || "#14b8a6",
  };
  pet.logs = [entry, ...(pet.logs || [])].slice(0, 8);
  stateDirty = true;
}

// ---------- Mode Penitipan (Daycare) ----------
let idleSince = Date.now(); // kapan layar terakhir terputus; null = ada layar terhubung
let welcomeText = null; // pesan sambutan untuk layar laptop pertama yang dibuka

function formatDuration(ms) {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min} menit`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} jam ${min % 60} menit` : `${h} jam`;
  return h % 24 ? `${Math.floor(h / 24)} hari ${h % 24} jam` : `${Math.floor(h / 24)} hari`;
}

function applyOfflineTime() {
  const away = pet.lastSavedAt ? Date.now() - pet.lastSavedAt : 0;
  if (away < OFFLINE_MIN_MS) return;
  const duration = formatDuration(away);

  // Sudah dititipkan sebelum laptop mati atau Mode Main Bebas: tetap aman apa pun kebijakannya
  if (pet.offlinePolicy === "light" && !pet.daycare.active && !pet.sandboxMode && pet.stage !== "egg") {
    const hours = away / 3600000;
    for (const [key, rate] of Object.entries(OFFLINE_DROP_PER_HOUR)) {
      const v = pet.stats[key];
      if (v > OFFLINE_FLOOR) pet.stats[key] = Math.max(OFFLINE_FLOOR, v - rate * hours);
    }
    welcomeText = `Laptop mati ${duration}. ${pet.name} sedikit lapar dan kangen!`;
  } else {
    welcomeText = `Laptop mati ${duration}. ${pet.name} aman di Penitipan!`;
  }
  pushLog(`🏠 ${welcomeText}`);
}
applyOfflineTime();

function setDaycare(active, reason, actor = null) {
  if (pet.daycare.active === active) return;
  const stayed = active ? 0 : Date.now() - pet.daycare.since;
  pet.daycare = active
    ? { active: true, reason, since: Date.now() }
    : { active: false, reason: null, since: 0 };

  let text;
  if (active) {
    text = reason === "idle"
      ? `${pet.name} masuk Penitipan otomatis karena tidak ada layar terbuka.`
      : `${pet.name} dititipkan. Semua stat dijeda.`;
  } else {
    pet.activeMode = pet.isSleeping ? "sleep" : "idle";
    text = `${pet.name} pulang setelah ${formatDuration(stayed)} di Penitipan!`;
  }
  pushLog(`${active ? "🏠" : "👋"} ${text}`, actor);
  emitEvent("daycare", { active, text });
  notifyPartner(actor, "daycare", `${actor?.name}: ${text}`);
  savePet();
  emitState();
}

// Dipakai di awal setiap interaksi; true berarti aksi harus dibatalkan
function blockedByDaycare(socket) {
  if (!pet.daycare.active) return false;
  if (allowAction(socket.id, "daycareNotice", 1500)) {
    socket.emit("petEvent", { type: "notice", text: `${pet.name} sedang di Penitipan. Tekan Jemput dulu.` });
  }
  return true;
}

function onScreenConnected() {
  idleSince = null;
  if (pet.daycare.active && pet.daycare.reason === "idle") setDaycare(false);
}

function checkIdleDaycare() {
  if (io.of("/").sockets.size > 0) {
    idleSince = null;
    return;
  }
  if (idleSince === null) idleSince = Date.now();
  if (!pet.daycare.active && Date.now() - idleSince >= IDLE_DAYCARE_MS) setDaycare(true, "idle");
}

function publicSlots() {
  return {
    1: slots[1] ? { name: slots[1].name, color: slots[1].color } : null,
    2: slots[2] ? { name: slots[2].name, color: slots[2].color } : null,
  };
}

function publicPetState() {
  const avgCare = pet.careSamples > 0 ? Math.round(pet.careSum / pet.careSamples) : 75;
  const bond = Math.floor(pet.coop.bond || 0);
  return {
    petId: pet.petId,
    name: pet.name,
    stage: pet.stage,
    evolutionPath: pet.evolutionPath,
    eggProgress: Math.round(pet.eggProgress),
    ageSeconds: Math.floor(pet.ageSeconds),
    simAge: Math.floor(pet.simAge),
    coins: Math.floor(pet.coins || 0),
    highScores: {
      catch: Math.floor(pet.highScores?.catch || 0),
      bubble: Math.floor(pet.highScores?.bubble || 0),
    },
    nextEvoAt: pet.stage === "egg" ? 100 : pet.stage === "baby" ? 600 : pet.stage === "teen" ? 1800 : null,
    stats: {
      hunger: Math.round(pet.stats.hunger),
      happiness: Math.round(pet.stats.happiness),
      cleanliness: Math.round(pet.stats.cleanliness),
      energy: Math.round(pet.stats.energy),
      discipline: Math.round(pet.stats.discipline),
    },
    careScore: avgCare,
    poopCount: pet.poopCount,
    isSleeping: pet.isSleeping,
    isSick: pet.isSick,
    callActive: pet.callActive,
    activeMode: pet.activeMode,
    speedMode: pet.speedMode,
    sandboxMode: Boolean(pet.sandboxMode),
    daycare: pet.daycare,
    offlinePolicy: pet.offlinePolicy,
    shop: pet.shop,
    coop: {
      bond,
      bondLevel: Math.floor(bond / 100) + 1,
      bondPct: bond % 100,
      combos: pet.coop.combos || 0,
      statsBySlot: pet.coop.statsBySlot,
      missions: pet.coop.missions,
      dayKey: pet.coop.dayKey,
    },
    logs: pet.logs,
  };
}

function emitState() {
  io.emit("petState", publicPetState());
}

function emitEvent(type, payload = {}) {
  io.emit("petEvent", { type, ...payload });
}

function emitSlots() {
  io.emit("slotsUpdate", publicSlots());
}

function findSlotBySocket(socketId) {
  if (slots[1] && slots[1].socketId === socketId) return { slot: 1, ...slots[1] };
  if (slots[2] && slots[2].socketId === socketId) return { slot: 2, ...slots[2] };
  return null;
}

function resolveActor(socket) {
  const held = findSlotBySocket(socket.id);
  if (held) return held;
  if (socket.rooms.has("hosts")) {
    return { slot: 0, name: "Laptop", color: "#64748b", socketId: socket.id };
  }
  return null;
}

function notifyPartner(actor, action, text) {
  if (!actor || (actor.slot !== 1 && actor.slot !== 2)) return;
  const partnerSlot = actor.slot === 1 ? 2 : 1;
  const partner = slots[partnerSlot];
  if (partner) {
    io.to(partner.socketId).emit("partnerAction", {
      fromSlot: actor.slot,
      fromName: actor.name,
      fromColor: actor.color,
      action,
      text,
    });
  }
}

// ---------- Mini-Game Motion Engine (Server-Authoritative 20 Hz) ----------
const MG_COUNTDOWN_MS = 3000;
const mgCountingDown = () => Date.now() < mg.startsAt;
const mg = {
  active: false,
  type: null,         // 'catch' | 'bubble'
  startsAt: 0, // akhir aba-aba 3-2-1, memakai jam sebenarnya
  timeLeft: 0,
  duration: 0,
  score: 0,
  progress: 0,
  maxProgress: 0,
  petX: 380,
  dashUntil: 0,
  dashCooldownByActor: {}, // slot -> ts
  stunUntil: 0,
  items: [],
  nextItemId: 1,
  spawnTimer: 0,
  streak: 0,
  pumps: 0,
  lastPumpActor: null, // { slot, ts }
  coopBoostUntil: 0,
  participants: new Set(),
  lastResult: null,
  interval: null,
};

function publicMgState() {
  const now = Date.now();
  return {
    active: mg.active,
    type: mg.type,
    countdown: mg.active ? Math.max(0, Math.ceil((mg.startsAt - now) / 1000)) : 0,
    timeLeft: Number(mg.timeLeft.toFixed(1)),
    duration: mg.duration,
    score: Math.round(mg.score),
    progress: Math.round(mg.progress),
    petX: Math.round(mg.petX),
    dashing: now < mg.dashUntil,
    stunned: now < mg.stunUntil,
    streak: mg.streak,
    coopBoost: now < mg.coopBoostUntil,
    items: mg.type === "catch"
      ? mg.items.map((it) => ({
          id: it.id,
          kind: it.kind,
          x: Math.round(it.x),
          y: Math.round(it.y),
          vy: Math.round(it.vy),
        }))
      : [],
    result: mg.lastResult,
  };
}

function emitMgState() {
  io.emit("mgState", publicMgState());
}

function getBlendedSteering() {
  const now = Date.now();
  const values = [];

  // Kemiringan HP (gyroscope/orientation)
  [slots[1], slots[2]].forEach((s) => {
    if (s && now - (s.lastTiltAt || 0) <= 1200 && Math.abs(s.lastTilt || 0) > 0.06) {
      values.push(s.lastTilt);
    }
  });

  // Tombol sentuh kiri/kanan (HP) atau keyboard (laptop)
  for (const dir of mgDirections.values()) {
    if (dir !== 0) values.push(dir);
  }

  if (values.length === 0) return 0;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  return clamp(avg, -1, 1);
}

function startMinigame(type, actor) {
  if (type !== "catch" && type !== "bubble") return;
  if (mg.active) {
    emitEvent("notice", { text: "Mini-game sedang berlangsung!" });
    return;
  }
  if (pet.stage === "egg") {
    emitEvent("notice", { text: "Tetaskan telur dulu sebelum main mini-game!" });
    return;
  }
  if (pet.isSleeping) {
    emitEvent("notice", { text: `${pet.name} sedang tidur! Nyalakan lampu dulu.` });
    return;
  }
  if (pet.stats.energy < 10) {
    emitEvent("notice", { text: `${pet.name} terlalu lelah! Ajak tidur sebentar.` });
    return;
  }

  if (mg.interval) clearInterval(mg.interval);

  mg.active = true;
  mg.type = type;
  mg.duration = type === "catch" ? 25 : 15;
  mg.timeLeft = mg.duration;
  mg.startsAt = Date.now() + MG_COUNTDOWN_MS;
  mg.score = 0;
  mg.progress = 0;
  mg.maxProgress = 0;
  mg.petX = 380;
  mg.dashUntil = 0;
  mg.dashCooldownByActor = {};
  mg.stunUntil = 0;
  mg.items = [];
  mg.spawnTimer = 0.25;
  mg.streak = 0;
  mg.pumps = 0;
  mg.lastPumpActor = null;
  mg.coopBoostUntil = 0;
  mg.participants = new Set();
  if (actor && (actor.slot === 1 || actor.slot === 2)) mg.participants.add(actor.slot);
  mg.lastResult = null;

  pet.activeMode = "play";
  const label = type === "catch" ? "Tangkap Camilan" : "Gelembung Raksasa";
  pushLog(`🎮 Memulai mini-game ${label}!`, actor);
  emitEvent("mgStart", { type, label });
  emitState();
  emitMgState();

  mg.interval = setInterval(stepMinigame, 50); // 20 Hz
}

function stopMinigame(canceled = false) {
  if (!mg.active) return;
  clearInterval(mg.interval);
  mg.interval = null;

  const finishedType = mg.type;
  const bothPlayed = mg.participants.size >= 2;
  mg.active = false;
  mg.type = null;
  mg.items = [];

  if (canceled) {
    mg.lastResult = null;
    pet.activeMode = "idle";
    emitEvent("notice", { text: "Mini-game dibatalkan." });
    emitMgState();
    emitState();
    return;
  }

  let coinsEarned = 0;
  let scoreMetric = 0;
  let isNewRecord = false;
  let title = "";
  let subtitle = "";
  let bondGain = bothPlayed ? 14 : 4;

  if (finishedType === "catch") {
    scoreMetric = Math.max(0, Math.round(mg.score));
    coinsEarned = Math.max(4, Math.floor(scoreMetric / 8) + (bothPlayed ? 5 : 0));
    isNewRecord = scoreMetric > (pet.highScores.catch || 0);
    if (isNewRecord) pet.highScores.catch = scoreMetric;

    pet.stats.happiness = clamp(pet.stats.happiness + Math.min(24, 8 + Math.floor(scoreMetric / 20)));
    pet.stats.hunger = clamp(pet.stats.hunger + Math.min(14, Math.floor(scoreMetric / 25)));
    pet.stats.energy = clamp(pet.stats.energy - 8);

    title = "🍎 Tangkap Camilan Selesai!";
    subtitle = bothPlayed ? "Kerja sama kompak banget!" : "Refleks mantap!";
  } else {
    const popped = mg.progress >= 100;
    const speedBonus = popped ? Math.round(mg.timeLeft * 12) : 0;
    scoreMetric = Math.round(mg.maxProgress * 2 + speedBonus);
    coinsEarned = popped
      ? 18 + Math.floor(mg.timeLeft * 1.6) + (bothPlayed ? 6 : 0)
      : Math.max(4, Math.floor(mg.maxProgress / 7));

    isNewRecord = scoreMetric > (pet.highScores.bubble || 0);
    if (isNewRecord) pet.highScores.bubble = scoreMetric;

    pet.stats.happiness = clamp(pet.stats.happiness + (popped ? 22 : 10));
    pet.stats.cleanliness = clamp(pet.stats.cleanliness + (popped ? 20 : 8));
    pet.stats.energy = clamp(pet.stats.energy - 9);
    if (popped && pet.poopCount > 0) pet.poopCount = Math.max(0, pet.poopCount - 1);

    title = popped ? "🫧 GELEMBUNG PECAH!" : "🫧 Waktu Habis!";
    subtitle = popped
      ? `Pecah dengan sisa ${mg.timeLeft.toFixed(1)} detik!`
      : `Gelembung mencapai ${Math.round(mg.maxProgress)}%.`;
  }

  pet.coins = (pet.coins || 0) + coinsEarned;
  if (mg.participants.size > 0) {
    pet.coop.bond += bondGain;
    mg.participants.forEach((slotNum) => {
      if (pet.coop.statsBySlot[slotNum]) {
        pet.coop.statsBySlot[slotNum].plays += 1;
        pet.coop.statsBySlot[slotNum].actions += 1;
      }
    });
  }
  pet.activeMode = "idle";

  mg.lastResult = {
    type: finishedType,
    title,
    subtitle,
    score: scoreMetric,
    coins: coinsEarned,
    bond: mg.participants.size > 0 ? bondGain : 0,
    isNewRecord,
    bothPlayed,
  };

  pushLog(`🪙 ${title} Skor ${scoreMetric} (+${coinsEarned} Koin)`);
  emitEvent("mgEnd", mg.lastResult);
  savePet();
  emitMgState();
  emitState();
}

function spawnCatchItem() {
  const r = Math.random();
  let kind = "apple";
  let vy = 155 + Math.random() * 55;

  if (r < 0.14) {
    kind = "star";
    vy = 235 + Math.random() * 55;
  } else if (r < 0.34) {
    kind = "berry";
    vy = 185 + Math.random() * 55;
  } else if (r < 0.43) {
    kind = "chili";
    vy = 195 + Math.random() * 50;
  } else if (r < 0.52) {
    kind = "icecream";
    vy = 175 + Math.random() * 50;
  } else if (r > 0.78) {
    kind = "poop";
    vy = 175 + Math.random() * 60;
  }

  // Semakin akhir permainan sedikit lebih cepat
  const ramp = 1 + (1 - mg.timeLeft / mg.duration) * 0.25;
  mg.items.push({
    id: mg.nextItemId++,
    kind,
    x: 130 + Math.random() * 500,
    y: 12,
    vy: vy * ramp,
  });
}

function stepMinigame() {
  if (!mg.active) return;
  const dt = 0.05;
  if (mgCountingDown()) {
    emitMgState();
    return;
  }
  const now = Date.now();
  mg.timeLeft = Math.max(0, mg.timeLeft - dt);

  if (mg.type === "catch") {
    const steer = getBlendedSteering();
    const stunned = now < mg.stunUntil;
    const dashing = now < mg.dashUntil;
    const speed = stunned ? 140 : dashing ? 560 : 340;

    if (Math.abs(steer) > 0.02) {
      mg.petX = clamp(mg.petX + steer * speed * dt, 130, 630);
    }

    mg.spawnTimer -= dt;
    if (mg.spawnTimer <= 0) {
      spawnCatchItem();
      mg.spawnTimer = Math.max(0.38, 0.68 - (1 - mg.timeLeft / mg.duration) * 0.22);
    }

    const catchHalfW = dashing ? 68 : 50;
    const nextItems = [];
    for (const it of mg.items) {
      it.y += it.vy * dt;

      const hit = it.y >= 280 && it.y <= 355 && Math.abs(it.x - mg.petX) <= catchHalfW;
      if (hit) {
        if (it.kind === "poop") {
          mg.score = Math.max(0, mg.score - 15);
          mg.streak = 0;
          mg.stunUntil = now + 900;
          io.emit("mgFx", { kind: "poop", x: it.x, y: it.y, delta: -15 });
        } else {
          mg.streak += 1;
          const base = it.kind === "star" ? 30 : (it.kind === "chili" || it.kind === "icecream") ? 20 : it.kind === "berry" ? 15 : 10;
          const bonus = mg.streak >= 5 ? 5 : 0;
          const pts = base + bonus;
          const reaction = it.kind === "chili" ? "spicy" : it.kind === "icecream" ? "cold" : null;
          mg.score += pts;
          io.emit("mgFx", { kind: it.kind, reaction, x: it.x, y: it.y, delta: pts, streak: mg.streak });
        }
        continue;
      }

      if (it.y < 410) nextItems.push(it);
    }
    mg.items = nextItems;

    if (mg.timeLeft <= 0) {
      stopMinigame(false);
      return;
    }
  } else if (mg.type === "bubble") {
    // Sedikit mengempis kalau berhenti menggoyang
    const decayRate = mg.progress > 65 ? 5.2 : 3.4;
    mg.progress = Math.max(0, mg.progress - decayRate * dt);
    mg.maxProgress = Math.max(mg.maxProgress, mg.progress);

    if (mg.timeLeft <= 0) {
      stopMinigame(false);
      return;
    }
  }

  emitMgState();
}

function handleMgDash(actor) {
  if (!mg.active || mg.type !== "catch" || mgCountingDown()) return;
  const now = Date.now();
  const key = actor?.slot ?? 0;
  const last = mg.dashCooldownByActor[key] || 0;
  if (now - last < 1400) return;

  mg.dashCooldownByActor[key] = now;
  mg.dashUntil = now + 520;
  if (key === 1 || key === 2) mg.participants.add(key);

  io.emit("mgFx", {
    kind: "dash",
    x: mg.petX,
    y: 310,
    byColor: actor?.color || "#38bdf8",
    byName: actor?.name || "Laptop",
  });
  emitMgState();
}

function handleMgPump(actor, intensity = 1) {
  if (!mg.active || mg.type !== "bubble" || mgCountingDown()) return;
  const now = Date.now();
  const slotKey = actor?.slot ?? 0;
  if (slotKey === 1 || slotKey === 2) mg.participants.add(slotKey);

  // Deteksi goyang kompak berdua (bergantian <= 1.2 detik)
  let mult = 1;
  if (
    (slotKey === 1 || slotKey === 2) &&
    mg.lastPumpActor &&
    mg.lastPumpActor.slot !== slotKey &&
    now - mg.lastPumpActor.ts <= 1200
  ) {
    mg.coopBoostUntil = now + 1500;
  }
  if (now < mg.coopBoostUntil) mult = 1.4;
  if (slotKey === 1 || slotKey === 2) {
    mg.lastPumpActor = { slot: slotKey, ts: now };
  }

  // Skala target sedikit lebih menantang jika 2 HP aktif bersamaan
  const bothOnline = Boolean(slots[1] && slots[2]);
  const baseGain = bothOnline ? 4.4 : 6.2;
  const gain = baseGain * clamp(intensity, 0.75, 1.55) * mult;

  mg.pumps += 1;
  mg.progress = clamp(mg.progress + gain, 0, 100);
  mg.maxProgress = Math.max(mg.maxProgress, mg.progress);
  mg.score = Math.round(mg.progress * 2);

  io.emit("mgFx", {
    kind: "pump",
    progress: Math.round(mg.progress),
    byColor: actor?.color || "#38bdf8",
    coopBoost: now < mg.coopBoostUntil,
  });

  if (mg.progress >= 100) {
    io.emit("mgFx", { kind: "bubblePop" });
    stopMinigame(false);
    return;
  }
  emitMgState();
}

// ---------- Mekanik Co-Parenting ----------
function checkMissions(actor) {
  const m = pet.coop.missions;
  const claimed = pet.coop.missionRewards;
  const rewards = [];

  // Hadiah tiap misi hanya sekali per hari, walau misinya di-reset lalu diulang
  const finish = (key, label) => {
    m[key].done = true;
    if (claimed[key]) {
      rewards.push(`Misi Selesai: ${label} (hadiah hari ini sudah diambil)`);
      return false;
    }
    claimed[key] = true;
    return true;
  };

  if (!m.feedBoth.done && m.feedBoth.slot1 && m.feedBoth.slot2 && finish("feedBoth", "Beri makan berdua!")) {
    pet.coop.bond += 15;
    pet.coins += 12;
    pet.stats.happiness = clamp(pet.stats.happiness + 10);
    pet.stats.discipline = clamp(pet.stats.discipline + 5);
    rewards.push("Misi Selesai: Beri makan berdua! (+15 Bond, +12 Koin)");
  }
  if (!m.playPass.done && m.playPass.count >= m.playPass.target && finish("playPass", "Operan bola 2x!")) {
    pet.coop.bond += 15;
    pet.coins += 12;
    pet.stats.happiness = clamp(pet.stats.happiness + 10);
    rewards.push("Misi Selesai: Operan bola 2x! (+15 Bond, +12 Koin)");
  }
  if (!m.comboTwice.done && m.comboTwice.count >= m.comboTwice.target && finish("comboTwice", "2x Kombo Kompak!")) {
    pet.coop.bond += 20;
    pet.coins += 18;
    pet.stats.happiness = clamp(pet.stats.happiness + 12);
    pet.stats.discipline = clamp(pet.stats.discipline + 8);
    rewards.push("Misi Selesai: 2x Kombo Kompak! (+20 Bond, +18 Koin)");
  }

  rewards.forEach((text) => {
    pushLog(`🎯 ${text}`, actor);
    emitEvent("missionDone", { text });
    stateDirty = true;
  });
}

function recordCaregiverActivity(actor, statKey, { triggerCombo = true, actionName = statKey } = {}) {
  if (!actor || (actor.slot !== 1 && actor.slot !== 2)) return;

  const s = pet.coop.statsBySlot[actor.slot];
  s.name = actor.name;
  s.actions += 1;
  if (statKey && typeof s[statKey] === "number") s[statKey] += 1;

  pet.coop.bond += statKey === "strokes" ? 1 : 3;

  if (statKey === "feeds") {
    pet.coop.missions.feedBoth[`slot${actor.slot}`] = true;
  }

  const now = Date.now();
  if (triggerCombo) {
    const prev = pet.coop.lastCare;
    if (
      prev &&
      prev.slot !== actor.slot &&
      now - prev.ts <= 6000 &&
      now - (pet.coop.lastComboAt || 0) >= 3500
    ) {
      pet.coop.lastComboAt = now;
      pet.coop.combos += 1;
      pet.coop.bond += 12;
      pet.coins += 6;
      pet.coop.statsBySlot[actor.slot].combos += 1;
      pet.coop.statsBySlot[prev.slot].combos += 1;
      pet.coop.missions.comboTwice.count += 1;
      pet.stats.happiness = clamp(pet.stats.happiness + 10);
      pet.stats.discipline = clamp(pet.stats.discipline + 6);

      const text = `Kombo Kompak! ${prev.name} + ${actor.name} (+12 Bond, +6 Koin)`;
      pushLog(`💕 ${text}`, actor);
      emitEvent("coopCombo", {
        text,
        slotA: prev.slot,
        slotB: actor.slot,
        nameA: prev.name,
        nameB: actor.name,
      });
    }
    pet.coop.lastCare = { slot: actor.slot, name: actor.name, action: actionName, ts: now };
  }

  checkMissions(actor);
  stateDirty = true;
}

function checkBallPass(actor) {
  if (!actor || (actor.slot !== 1 && actor.slot !== 2)) return;
  const now = Date.now();
  const prev = pet.coop.lastBallBy;
  if (
    prev &&
    prev.slot !== actor.slot &&
    now - prev.ts <= 5000 &&
    now - (pet.coop.lastPassAt || 0) >= 2200
  ) {
    pet.coop.lastPassAt = now;
    pet.coop.bond += 8;
    pet.coins += 4;
    pet.coop.missions.playPass.count += 1;
    pet.stats.happiness = clamp(pet.stats.happiness + 6);
    const text = `Operan Kompak! ${prev.name} → ${actor.name} (+8 Bond, +4 Koin)`;
    pushLog(`🤝 ${text}`, actor);
    emitEvent("coopPass", { text, from: prev.name, to: actor.name, color: actor.color });
    checkMissions(actor);
  }
  pet.coop.lastBallBy = { slot: actor.slot, name: actor.name, ts: now };
}

function resolveCall(bonus = 6, actor = null) {
  if (!pet.callActive) return;
  pet.callActive = false;
  pet.callExpire = 0;
  pet.callTimer = 130 + Math.random() * 50;
  pet.stats.discipline = clamp(pet.stats.discipline + bonus);
  if (actor && (actor.slot === 1 || actor.slot === 2)) {
    pet.coop.statsBySlot[actor.slot].rescues += 1;
    pet.coop.bond += 6;
  }
  pushLog(`${actor ? actor.name : "Pengasuh"} sigap menjawab panggilan ${pet.name}! (+Disiplin)`, actor);
}

function advanceEgg(amount, reason = "telur", actor = null) {
  if (pet.stage !== "egg") return;
  pet.eggProgress = clamp(pet.eggProgress + amount, 0, 100);
  stateDirty = true;

  if (pet.eggProgress >= 100) {
    pet.stage = "baby";
    pet.eggProgress = 100;
    pet.activeMode = "idle";
    pushLog(`🎉 ${pet.name} menetas dari telur bersama kalian!`, actor);
    emitEvent("hatch", { text: `${pet.name} menetas!` });
    savePet();
  } else if (reason === "touch" || reason === "shake") {
    emitEvent("eggWobble", { intensity: reason === "shake" ? 1.2 : 0.8 });
  }
}

function checkEvolution() {
  if (pet.stage === "baby" && pet.simAge >= 600) {
    pet.stage = "teen";
    pushLog(`✨ ${pet.name} berevolusi menjadi Remaja!`);
    emitEvent("evolve", { stage: "teen", text: `${pet.name} jadi Remaja!` });
    savePet();
  } else if (pet.stage === "teen" && pet.simAge >= 1800) {
    const avgCare = pet.careSamples > 0 ? pet.careSum / pet.careSamples : 70;
    pet.stage = "adult";
    pet.evolutionPath = avgCare >= 60 ? "angel" : "chill";
    const formName = pet.evolutionPath === "angel" ? "Chippy Bersayap" : "Chippy Santai";
    pushLog(`🌟 ${pet.name} tumbuh Dewasa (${formName})!`);
    emitEvent("evolve", {
      stage: "adult",
      evolutionPath: pet.evolutionPath,
      text: `Berevolusi jadi ${formName}!`,
    });
    savePet();
  }
}

function emitBlendedTilt() {
  const now = Date.now();
  const active = [slots[1], slots[2]].filter(
    (s) => s && now - (s.lastTiltAt || 0) <= 1200 && Math.abs(s.lastTilt || 0) > 0.05
  );
  if (active.length === 0) {
    io.to("hosts").emit("petMotion", { tx: 0, activeSlots: [] });
    return;
  }
  const sum = active.reduce((acc, s) => acc + s.lastTilt, 0);
  const tx = clamp(sum / active.length, -1, 1);
  io.to("hosts").emit("petMotion", { tx });
}

// ---------- Loop Simulasi Server (1 Hz) ----------
setInterval(() => {
  const today = todayKey();
  if (pet.coop.dayKey !== today) {
    pet.coop.dayKey = today;
    pet.coop.missions = createInitialMissions();
    pet.coop.missionRewards = createMissionRewards();
    pushLog("Hari baru! Misi harian bersama diperbarui.");
    stateDirty = true;
  }

  // Jeda penurunan stat selama mini-game berlangsung agar adil
  if (mg.active) return;

  checkIdleDaycare();
  if (pet.daycare.active) {
    if (stateDirty) savePet();
    emitState();
    return;
  }

  const { mul, callExpire } = currentSpeed();

  if (pet.stage === "egg") {
    advanceEgg(0.28 * mul, "passive");
    ticksSinceSave += 1;
    if (ticksSinceSave >= 10 && stateDirty) {
      ticksSinceSave = 0;
      savePet();
    }
    emitState();
    return;
  }

  pet.ageSeconds += 1;
  pet.simAge += mul;

  const snapshotCare = (pet.stats.hunger + pet.stats.happiness + pet.stats.cleanliness) / 3;
  pet.careSum += snapshotCare;
  pet.careSamples += 1;

  if (pet.isSleeping) {
    pet.stats.energy = clamp(pet.stats.energy + 3.2);
    pet.stats.hunger = clamp(pet.stats.hunger - 0.015 * mul);
    pet.stats.happiness = clamp(pet.stats.happiness + 0.06);
  } else {
    pet.stats.hunger = clamp(pet.stats.hunger - 0.06 * mul);
    pet.stats.happiness = clamp(pet.stats.happiness - 0.05 * mul);
    pet.stats.cleanliness = clamp(pet.stats.cleanliness - (0.04 + pet.poopCount * 0.08) * mul);
    pet.stats.energy = clamp(pet.stats.energy - 0.035 * mul);

    pet.poopTimer -= mul;
    if (pet.poopTimer <= 0) {
      pet.poopTimer = 210 + Math.random() * 80;
      if (pet.poopCount < 3) {
        pet.poopCount += 1;
        pushLog(`${pet.name} buang air — ayo bersihkan!`);
        emitEvent("poop", { count: pet.poopCount });
      }
    }

    if (pet.sandboxMode) {
      pet.stats.hunger = Math.max(50, pet.stats.hunger);
      pet.stats.happiness = Math.max(50, pet.stats.happiness);
      pet.stats.cleanliness = Math.max(50, pet.stats.cleanliness);
      pet.stats.energy = Math.max(50, pet.stats.energy);
      pet.isSick = false;
    }

    if (!pet.callActive && !pet.isSick) {
      pet.callTimer -= mul;
      if (pet.callTimer <= 0) {
        pet.callActive = true;
        pet.callExpire = callExpire;
        pushLog(`${pet.name} memanggil minta perhatian!`);
        emitEvent("call", { text: `${pet.name} memanggil!` });
      }
    } else if (pet.callActive) {
      pet.callExpire -= 1;
      if (pet.callExpire <= 0) {
        pet.callActive = false;
        pet.callTimer = 140;
        if (!pet.sandboxMode) {
          pet.stats.discipline = clamp(pet.stats.discipline - 5);
          pushLog(`Panggilan ${pet.name} terlewat (-Disiplin)`);
        }
      }
    }
  }

  if (!pet.sandboxMode && !pet.isSick && (pet.stats.hunger <= 15 || pet.stats.cleanliness <= 15)) {
    pet.isSick = true;
    pushLog(`🤒 ${pet.name} kurang sehat! Beri obat 💊.`);
    emitEvent("sick", { text: `${pet.name} sakit!` });
  }

  checkEvolution();
  stateDirty = true;

  ticksSinceSave += 1;
  if (ticksSinceSave >= 10 && stateDirty) {
    ticksSinceSave = 0;
    savePet();
  }
  emitState();
}, 1000);

// ---------- Endpoint Info & QR ----------
app.get("/api/info", async (req, res) => {
  try {
    const reqHost = req.headers.host || "";
    const fwdProto = (req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
    const isLocalhost = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqHost);
    const isTunnel =
      Boolean(fwdProto) ||
      (!isLocalhost && !/^\d+\.\d+\.\d+\.\d+(:\d+)?$/.test(reqHost));

    const activeProto = isTunnel ? fwdProto || req.protocol : "http";
    const controllerUrl = isTunnel
      ? `${activeProto}://${reqHost}/controller.html`
      : `http://${localIp}:${PORT}/controller.html`;

    const qrDataUrl = await QRCode.toDataURL(controllerUrl, {
      width: 220,
      margin: 1,
    });

    res.json({
      controllerUrl,
      protocol: activeProto,
      securePort,
      isSecureForMotion: activeProto === "https",
      qrDataUrl,
    });
  } catch (err) {
    console.error("Gagal membuat QR:", err);
    res.status(500).json({ error: "QR generation failed" });
  }
});

// ---------- Throttle ----------
const lastActionAt = new Map();
const strokeCombo = { count: 0, lastAt: 0 };

function allowAction(socketId, key, minMs = 150) {
  const mapKey = `${socketId}:${key}`;
  const now = Date.now();
  const prev = lastActionAt.get(mapKey) || 0;
  if (now - prev < minMs) return false;
  lastActionAt.set(mapKey, now);
  return true;
}

// ---------- Aksi Normal ----------
function performAction(action, actor) {
  if (mg.active) {
    if (action === "cancel") stopMinigame(true);
    return;
  }

  if (action === "cancel") {
    pet.activeMode = pet.isSleeping ? "sleep" : "idle";
    emitState();
    return;
  }

  if (pet.stage === "egg") {
    advanceEgg(16, "touch", actor);
    recordCaregiverActivity(actor, "strokes", { triggerCombo: true, actionName: "warm" });
    notifyPartner(actor, "warm", `${actor.name} ikut menghangatkan telur!`);
    emitEvent("notice", { text: "Ketuk atau goyang HP berdua agar telur cepat menetas!" });
    emitState();
    return;
  }

  if (action === "sleep") {
    pet.isSleeping = !pet.isSleeping;
    pet.activeMode = pet.isSleeping ? "sleep" : "idle";
    const text = pet.isSleeping
      ? `mematikan lampu — ${pet.name} tidur.`
      : `menyalakan lampu — ${pet.name} bangun!`;
    pushLog(`${pet.isSleeping ? "🌙" : "☀️"} ${actor.name} ${text}`, actor);
    recordCaregiverActivity(actor, null, { triggerCombo: false, actionName: "sleep" });
    notifyPartner(actor, "sleep", `${actor.name} ${text}`);
    emitEvent(pet.isSleeping ? "sleepOn" : "sleepOff");
    savePet();
    emitState();
    return;
  }

  if (pet.isSleeping) {
    emitEvent("notice", { text: `${pet.name} sedang tidur! Tekan Tidur untuk membangunkan.` });
    return;
  }

  if (action === "feed") {
    pet.activeMode = "feed";
    resolveCall(7, actor);
    pet.stats.hunger = clamp(pet.stats.hunger + 22);
    pet.stats.happiness = clamp(pet.stats.happiness + 6);
    pet.stats.energy = clamp(pet.stats.energy + 4);
    pet.poopTimer -= 25;
    pushLog(`memberi makan ${pet.name}! (+Kenyang)`, actor);
    recordCaregiverActivity(actor, "feeds", { actionName: "feed" });
    notifyPartner(actor, "feed", `${actor.name} baru saja memberi makan!`);
    emitEvent("feed", { amount: 1, byColor: actor.color, byName: actor.name });
    savePet();
    emitState();
  } else if (action === "clean") {
    pet.activeMode = "clean";
    resolveCall(6, actor);
    const cleaned = pet.poopCount;
    pet.poopCount = Math.max(0, pet.poopCount - 1);
    pet.stats.cleanliness = clamp(pet.stats.cleanliness + (cleaned > 0 ? 28 : 18));
    pet.stats.happiness = clamp(pet.stats.happiness + 4);
    pushLog(
      cleaned > 0 ? `membersihkan kotoran! (sisa ${pet.poopCount})` : `menyikat ${pet.name} sampai berkilau!`,
      actor
    );
    recordCaregiverActivity(actor, "cleans", { actionName: "clean" });
    notifyPartner(actor, "clean", `${actor.name} membersihkan kamar!`);
    emitEvent("clean", { cleaned, byColor: actor.color });
    savePet();
    emitState();
  } else if (action === "play") {
    pet.activeMode = "play";
    resolveCall(6, actor);
    if (pet.stats.energy < 10) {
      emitEvent("notice", { text: `${pet.name} terlalu lelah. Ajak tidur sebentar!` });
      emitState();
      return;
    }
    pet.stats.happiness = clamp(pet.stats.happiness + 8);
    pet.stats.energy = clamp(pet.stats.energy - 5);
    pet.stats.hunger = clamp(pet.stats.hunger - 2);
    pushLog(`mengajak ${pet.name} main bola!`, actor);
    recordCaregiverActivity(actor, "plays", { actionName: "play" });
    checkBallPass(actor);
    notifyPartner(actor, "play", `${actor.name} melempar bola! Ayo sambut!`);
    emitEvent("ballThrow", { power: 1.0, bySlot: actor.slot, byColor: actor.color, byName: actor.name });
    emitState();
  } else if (action === "heal") {
    pet.activeMode = "heal";
    resolveCall(8, actor);
    if (pet.isSick) {
      pet.isSick = false;
      pet.stats.happiness = clamp(pet.stats.happiness + 18);
      // Obat memulihkan ke batas aman (di atas ambang sakit 15) agar tidak langsung kambuh
      pet.stats.hunger = Math.max(30, pet.stats.hunger);
      pet.stats.cleanliness = Math.max(30, clamp(pet.stats.cleanliness + 10));
      pet.stats.discipline = clamp(pet.stats.discipline + 6);
      pushLog(`memberi obat dan ${pet.name} sembuh!`, actor);
      notifyPartner(actor, "heal", `${actor.name} sudah mengobati ${pet.name}!`);
      emitEvent("heal", { cured: true });
    } else {
      pet.stats.happiness = clamp(pet.stats.happiness + 3);
      emitEvent("heal", { cured: false, text: `${pet.name} sudah sehat!` });
    }
    recordCaregiverActivity(actor, "heals", { actionName: "heal" });
    savePet();
    emitState();
  }
}

// ---------- Toko ----------
const notify = (socket, text) => socket.emit("petEvent", { type: "notice", text });

function eatSnack(item, actor) {
  resolveCall(7, actor);
  for (const [key, amount] of Object.entries(item.effects)) {
    pet.stats[key] = clamp(pet.stats[key] + amount);
  }
  pet.poopTimer -= 25;
  recordCaregiverActivity(actor, "feeds", { actionName: "feed" });
  emitEvent("feed", { amount: 1, icon: item.icon, reaction: item.reaction || null, byColor: actor.color, byName: actor.name });
}

function wearItem(item) {
  if (item.type === "theme") pet.shop.theme = item.id;
  else if (item.type === "color") pet.shop.color = item.id;
  else pet.shop.equipped[item.slot] = item.id;
}

function buyItem(socket, actor, item) {
  if (mg.active) return notify(socket, "Selesaikan mini-game dulu, ya!");
  if (pet.shop.owned.includes(item.id)) return notify(socket, `${item.name} sudah dimiliki.`);
  if (pet.coins < item.price) return notify(socket, `Koin kurang ${item.price - Math.floor(pet.coins)} untuk ${item.name}.`);

  if (item.type === "snack") {
    // Tolak sebelum koin dipotong kalau camilannya tidak bisa atau percuma dimakan
    if (blockedByDaycare(socket)) return;
    if (pet.stage === "egg") return notify(socket, "Telur belum bisa makan camilan.");
    if (pet.isSleeping) return notify(socket, `${pet.name} sedang tidur.`);
    if (!item.reaction && Object.keys(item.effects).every((key) => pet.stats[key] >= 99)) {
      return notify(socket, `${pet.name} belum butuh ${item.name}.`);
    }
  }

  pet.coins -= item.price;
  if (item.type === "snack") {
    eatSnack(item, actor);
  } else {
    pet.shop.owned.push(item.id);
    wearItem(item);
  }
  const text = `membeli ${item.name} (-${item.price} Koin)`;
  pushLog(`🛍️ ${text}`, actor);
  notifyPartner(actor, "shop", `${actor.name} ${text}`);
  emitEvent("shop", { text: `${actor.name} ${text}` });
  savePet();
  emitState();
}

function toggleWear(item) {
  if (!pet.shop.owned.includes(item.id)) return;
  const removing = item.type === "accessory" && pet.shop.equipped[item.slot] === item.id;
  if (removing) pet.shop.equipped[item.slot] = null;
  else wearItem(item);
  emitEvent("shop", { text: `${item.name} ${removing ? "dilepas" : "dipakai"}.` });
  savePet();
  emitState();
}

// ---------- Socket.io ----------
io.on("connection", (socket) => {
  onScreenConnected();
  socket.emit("shopCatalog", CATALOG);
  socket.emit("petState", publicPetState());
  socket.emit("slotsUpdate", publicSlots());
  socket.emit("mgState", publicMgState());

  socket.on("registerHost", () => {
    socket.join("hosts");
    socket.emit("petState", publicPetState());
    socket.emit("slotsUpdate", publicSlots());
    socket.emit("mgState", publicMgState());
    if (welcomeText) {
      socket.emit("petEvent", { type: "notice", text: welcomeText });
      welcomeText = null;
    }
  });

  socket.on("registerController", () => {
    socket.join("controllers");
    socket.emit("petState", publicPetState());
    socket.emit("slotsUpdate", publicSlots());
    socket.emit("mgState", publicMgState());
  });

  socket.on("joinSlot", ({ slot, name, clientId } = {}) => {
    const target = Number(slot);
    if (target !== 1 && target !== 2) return;
    const cid = String(clientId || socket.id).slice(0, 64);

    if (slots[target] && slots[target].clientId !== cid && slots[target].socketId !== socket.id) {
      socket.emit("joinError", `Slot Pengasuh ${target} sedang dipakai ${slots[target].name}.`);
      return;
    }

    [1, 2].forEach((s) => {
      if (s !== target && slots[s] && (slots[s].socketId === socket.id || slots[s].clientId === cid)) {
        slots[s] = null;
      }
    });

    const cleanName = String(name || "").trim().slice(0, 14) || SLOT_META[target].defaultName;
    const color = SLOT_META[target].color;

    slots[target] = {
      socketId: socket.id,
      clientId: cid,
      name: cleanName,
      color,
      joinedAt: Date.now(),
      lastTilt: 0,
      lastTiltAt: 0,
    };

    pet.coop.statsBySlot[target].name = cleanName;
    socket.join("controllers");
    pushLog(`bergabung sebagai Pengasuh ${target}.`, { slot: target, name: cleanName, color });
    socket.emit("joined", { slot: target, name: cleanName, color, clientId: cid });
    emitSlots();
    emitState();
    savePet();
  });

  socket.on("leaveSlot", () => {
    const held = findSlotBySocket(socket.id);
    if (!held) return;
    slots[held.slot] = null;
    mgDirections.delete(socket.id);
    emitBlendedTilt();
    pushLog(`meninggalkan slot sementara.`, held);
    emitSlots();
    emitState();
  });

  socket.on("kickSlot", ({ slot } = {}) => {
    if (!socket.rooms.has("hosts")) return;
    const target = Number(slot);
    if ((target !== 1 && target !== 2) || !slots[target]) return;
    const removed = slots[target];
    slots[target] = null;
    mgDirections.delete(removed.socketId);
    io.to(removed.socketId).emit("slotKicked", "Slot dilepas oleh layar utama.");
    emitBlendedTilt();
    emitSlots();
  });

  // Mini-Game Socket Handlers
  socket.on("startMinigame", ({ type } = {}) => {
    const actor = resolveActor(socket);
    if (!actor) return;
    if (!allowAction(socket.id, "startMg", 400)) return;
    if (blockedByDaycare(socket)) return;
    startMinigame(type, actor);
  });

  socket.on("stopMinigame", () => {
    if (!resolveActor(socket)) return;
    stopMinigame(true);
  });

  socket.on("dismissMgResult", () => {
    if (!resolveActor(socket)) return;
    mg.lastResult = null;
    emitMgState();
  });

  socket.on("mgMove", ({ dir } = {}) => {
    const actor = resolveActor(socket);
    if (!actor) return;
    const val = Math.max(-1, Math.min(1, Number(dir) || 0));
    if (val === 0) mgDirections.delete(socket.id);
    else {
      mgDirections.set(socket.id, val);
      if (mg.active && (actor.slot === 1 || actor.slot === 2)) mg.participants.add(actor.slot);
    }
  });

  socket.on("mgDash", () => {
    const actor = resolveActor(socket);
    if (!actor) return;
    handleMgDash(actor);
  });

  socket.on("mgPump", ({ intensity } = {}) => {
    const actor = resolveActor(socket);
    if (!actor) return;
    if (!allowAction(socket.id, "pump", 95)) return;
    handleMgPump(actor, Number(intensity) || 1);
  });

  // Normal Care Handlers
  socket.on("petAction", ({ action } = {}) => {
    const actor = resolveActor(socket);
    if (!actor) return;
    if (!allowAction(socket.id, "act", 180)) return;
    const allowed = new Set(["feed", "clean", "play", "heal", "sleep", "cancel"]);
    if (!allowed.has(action)) return;
    if (blockedByDaycare(socket)) return;
    performAction(action, actor);
  });

  socket.on("petStroke", () => {
    if (mg.active) return;
    const actor = resolveActor(socket);
    if (!actor) return;
    if (!allowAction(socket.id, "stroke", 210)) return;
    if (blockedByDaycare(socket)) return;

    if (pet.stage === "egg") {
      advanceEgg(8, "touch", actor);
      recordCaregiverActivity(actor, "strokes", { triggerCombo: false });
      emitState();
      return;
    }

    if (pet.isSleeping) {
      pet.stats.energy = clamp(pet.stats.energy + 1.5);
      recordCaregiverActivity(actor, "strokes", { triggerCombo: false });
      emitEvent("cradle", { text: "Zzz... nyaman" });
      emitState();
      return;
    }

    resolveCall(5, actor);
    const now = Date.now();
    strokeCombo.count = now - strokeCombo.lastAt <= 1800 ? strokeCombo.count + 1 : 1;
    strokeCombo.lastAt = now;
    const giggle = strokeCombo.count > 0 && strokeCombo.count % 5 === 0;

    pet.stats.happiness = clamp(pet.stats.happiness + (giggle ? 7 : 4));
    recordCaregiverActivity(actor, "strokes", { triggerCombo: true, actionName: "stroke" });

    if (actor.slot === 1 || actor.slot === 2) {
      const prev = pet.coop.lastStrokeBy;
      if (
        prev &&
        prev.slot !== actor.slot &&
        now - prev.ts <= 3000 &&
        now - (pet.coop.lastHugAt || 0) >= 5000
      ) {
        pet.coop.lastHugAt = now;
        pet.coop.bond += 10;
        pet.stats.happiness = clamp(pet.stats.happiness + 8);
        const text = `Peluk Bareng! ${prev.name} & ${actor.name} (+10 Bond)`;
        pushLog(`💞 ${text}`, actor);
        emitEvent("coopHug", { text, nameA: prev.name, nameB: actor.name });
      }
      pet.coop.lastStrokeBy = { slot: actor.slot, name: actor.name, ts: now };
    }

    emitEvent("petted", { bySlot: actor.slot, byColor: actor.color, streak: strokeCombo.count, giggle });
    stateDirty = true;
    emitState();
  });

  socket.on("ballThrow", ({ power } = {}) => {
    if (mg.active) return;
    const actor = resolveActor(socket);
    if (!actor || pet.stage === "egg" || pet.isSleeping) return;
    if (!allowAction(socket.id, "throw", 300)) return;
    if (blockedByDaycare(socket)) return;
    const p = clamp(Number(power) || 1, 0.6, 1.8);
    pet.activeMode = "play";
    pet.stats.happiness = clamp(pet.stats.happiness + 6);
    pet.stats.energy = clamp(pet.stats.energy - 3);
    recordCaregiverActivity(actor, "plays", { triggerCombo: true, actionName: "play" });
    checkBallPass(actor);
    notifyPartner(actor, "play", `${actor.name} mengoper bola! Giliranmu!`);
    emitEvent("ballThrow", { power: p, bySlot: actor.slot, byColor: actor.color, byName: actor.name });
    stateDirty = true;
    emitState();
  });

  socket.on("ballCatch", () => {
    if (mg.active || pet.daycare.active || !socket.rooms.has("hosts")) return;
    if (!allowAction(socket.id, "catch", 1200)) return;
    pet.stats.happiness = clamp(pet.stats.happiness + 5);
    pet.stats.discipline = clamp(pet.stats.discipline + 2);
    emitEvent("ballCatch");
    stateDirty = true;
    emitState();
  });

  socket.on("motionShake", ({ intensity } = {}) => {
    const actor = findSlotBySocket(socket.id);
    if (!actor) return;
    const force = clamp(Number(intensity) || 1, 0.6, 1.8);

    // Prioritaskan input ke mini-game jika sedang aktif
    if (mg.active) {
      if (mg.type === "catch") {
        handleMgDash(actor);
      } else if (mg.type === "bubble") {
        if (allowAction(socket.id, "pump", 95)) handleMgPump(actor, force);
      }
      return;
    }

    if (!allowAction(socket.id, "shake", 260)) return;
    if (blockedByDaycare(socket)) return;

    if (pet.stage === "egg") {
      advanceEgg(14 * force, "shake", actor);
      recordCaregiverActivity(actor, "strokes", { triggerCombo: true, actionName: "warm" });
      emitState();
      return;
    }
    if (pet.isSleeping) {
      emitEvent("notice", { text: "Ayun pelan saja agar tidak membangunkan Chippy!" });
      return;
    }

    if (pet.activeMode === "clean" || (pet.poopCount > 0 && pet.activeMode === "idle")) {
      pet.poopCount = 0;
      pet.stats.cleanliness = clamp(pet.stats.cleanliness + 35);
      pet.stats.happiness = clamp(pet.stats.happiness + 5);
      pushLog(`menyapu bersih semua kotoran dengan goyangan HP!`, actor);
      recordCaregiverActivity(actor, "cleans", { actionName: "clean" });
      notifyPartner(actor, "clean", `${actor.name} menyapu bersih kamar!`);
      emitEvent("clean", { cleaned: 3, mega: true, byColor: actor.color });
      savePet();
    } else if (pet.activeMode === "feed") {
      pet.stats.hunger = clamp(pet.stats.hunger + 14);
      pet.stats.happiness = clamp(pet.stats.happiness + 5);
      recordCaregiverActivity(actor, "feeds", { actionName: "feed" });
      notifyPartner(actor, "feed", `${actor.name} memberi camilan!`);
      emitEvent("feed", { amount: 2, byColor: actor.color });
    } else {
      pet.activeMode = "play";
      pet.stats.happiness = clamp(pet.stats.happiness + 7);
      pet.stats.energy = clamp(pet.stats.energy - 4);
      recordCaregiverActivity(actor, "plays", { actionName: "play" });
      checkBallPass(actor);
      notifyPartner(actor, "play", `${actor.name} melempar bola!`);
      emitEvent("ballThrow", { power: force, bySlot: actor.slot, byColor: actor.color, byName: actor.name });
    }
    emitState();
  });

  socket.on("motionTilt", ({ tx } = {}) => {
    const held = findSlotBySocket(socket.id);
    if (!held) return;
    if (!allowAction(socket.id, "tilt", 50)) return;
    slots[held.slot].lastTilt = clamp(Number(tx) || 0, -1, 1);
    slots[held.slot].lastTiltAt = Date.now();
    if (mg.active && mg.type === "catch" && Math.abs(slots[held.slot].lastTilt) > 0.1) {
      mg.participants.add(held.slot);
    } else if (!mg.active) {
      emitBlendedTilt();
    }
  });

  socket.on("motionCradle", () => {
    if (mg.active) return;
    const actor = findSlotBySocket(socket.id);
    if (!actor) return;
    if (!allowAction(socket.id, "cradle", 550)) return;
    if (blockedByDaycare(socket)) return;
    if (pet.stage === "egg") {
      advanceEgg(10, "shake", actor);
      recordCaregiverActivity(actor, "strokes", { triggerCombo: false });
      emitState();
      return;
    }
    if (pet.isSleeping) {
      pet.stats.energy = clamp(pet.stats.energy + 6);
      pet.stats.happiness = clamp(pet.stats.happiness + 4);
      recordCaregiverActivity(actor, "strokes", { triggerCombo: true, actionName: "cradle" });
      emitEvent("cradle", { text: `${actor.name} menimang lembut... (+Energi)` });
      stateDirty = true;
      emitState();
    } else {
      pet.stats.happiness = clamp(pet.stats.happiness + 3);
      recordCaregiverActivity(actor, "strokes", { triggerCombo: true, actionName: "stroke" });
      emitEvent("petted", { bySlot: actor.slot, byColor: actor.color });
      emitState();
    }
  });

  socket.on("coopPing", ({ key } = {}) => {
    const actor = findSlotBySocket(socket.id);
    if (!actor || !PING_MESSAGES[key]) return;
    if (!allowAction(socket.id, "ping", 4000)) return;

    const payload = {
      fromSlot: actor.slot,
      fromName: actor.name,
      fromColor: actor.color,
      key,
      text: PING_MESSAGES[key],
    };

    io.to("hosts").emit("coopPing", payload);
    const partnerSlot = actor.slot === 1 ? 2 : 1;
    if (slots[partnerSlot]) {
      io.to(slots[partnerSlot].socketId).emit("coopPing", payload);
    }
    pushLog(`📣 "${PING_MESSAGES[key]}"`, actor);
    emitState();
  });

  socket.on("shopBuy", ({ id } = {}) => {
    const actor = resolveActor(socket);
    const item = findItem(id);
    if (!actor || !item || !allowAction(socket.id, "shop", 250)) return;
    buyItem(socket, actor, item);
  });

  socket.on("shopWear", ({ id } = {}) => {
    const item = findItem(id);
    if (!resolveActor(socket) || !item || !allowAction(socket.id, "shop", 250)) return;
    toggleWear(item);
  });

  socket.on("setDaycare", ({ active } = {}) => {
    const actor = resolveActor(socket);
    if (!actor || typeof active !== "boolean") return;
    if (!allowAction(socket.id, "daycare", 500)) return;
    if (mg.active) {
      socket.emit("petEvent", { type: "notice", text: "Selesaikan mini-game dulu, ya!" });
      return;
    }
    setDaycare(active, "manual", actor);
  });

  // Pengaturan game: hanya dari layar laptop
  const isHost = () => socket.rooms.has("hosts");

  socket.on("setOfflinePolicy", ({ policy } = {}) => {
    if (!isHost() || (policy !== "safe" && policy !== "light")) return;
    pet.offlinePolicy = policy;
    savePet();
    emitState();
  });

  socket.on("setSandboxMode", ({ enabled } = {}) => {
    if (!isHost() || typeof enabled !== "boolean") return;
    pet.sandboxMode = enabled;
    if (enabled) {
      pet.isSick = false;
      pet.stats.hunger = Math.max(50, pet.stats.hunger);
      pet.stats.happiness = Math.max(50, pet.stats.happiness);
      pet.stats.cleanliness = Math.max(50, pet.stats.cleanliness);
      pet.stats.energy = Math.max(50, pet.stats.energy);
      pushLog("🌈 Mode Main Bebas aktif: Chippy tidak akan sakit dan stat tetap aman.");
    } else {
      pushLog("Mode Main Bebas dimatikan.");
    }
    savePet();
    emitState();
  });

  socket.on("setSpeed", ({ speedMode } = {}) => {
    if (!isHost()) return;
    if (speedMode !== "demo" && speedMode !== "normal") return;
    pet.speedMode = speedMode;
    pushLog(speedMode === "demo" ? "Mode kecepatan: Demo Cepat" : "Mode kecepatan: Santai (harian)");
    savePet();
    emitState();
  });

  socket.on("renamePet", ({ name } = {}) => {
    if (!isHost()) return;
    const clean = String(name || "").trim().slice(0, 14);
    if (!clean) return;
    pet.name = clean;
    pushLog(`Nama peliharaan diubah menjadi ${clean}.`);
    savePet();
    emitState();
  });

  socket.on("resetMissions", () => {
    if (!isHost()) return;
    pet.coop.missions = createInitialMissions();
    pushLog("Misi bersama di-reset untuk sesi baru!");
    savePet();
    emitState();
  });

  socket.on("resetPet", () => {
    if (!isHost()) return;
    if (mg.active) stopMinigame(true);
    // Koin, rekor, barang toko, pengaturan, dan klaim hadiah harian milik keluarga, bukan milik satu telur
    const prev = pet;
    pet = createInitialPet(prev.name);
    pet.coins = prev.coins;
    pet.highScores = prev.highScores;
    pet.speedMode = prev.speedMode;
    pet.sandboxMode = prev.sandboxMode;
    pet.offlinePolicy = prev.offlinePolicy;
    pet.shop = prev.shop;
    pet.coop.dayKey = prev.coop.dayKey;
    pet.coop.missionRewards = prev.coop.missionRewards;
    if (slots[1]) pet.coop.statsBySlot[1].name = slots[1].name;
    if (slots[2]) pet.coop.statsBySlot[2].name = slots[2].name;
    pushLog("Telur baru siap dirawat bersama!");
    emitEvent("reset");
    savePet();
    emitState();
  });

  socket.on("disconnect", () => {
    mgDirections.delete(socket.id);
    const held = findSlotBySocket(socket.id);
    if (held && slots[held.slot]?.socketId === socket.id) {
      slots[held.slot] = null;
      emitBlendedTilt();
      emitSlots();
    }
    for (const key of Array.from(lastActionAt.keys())) {
      if (key.startsWith(`${socket.id}:`)) lastActionAt.delete(key);
    }
  });
});

// Simpan progres saat server ditutup (Ctrl+C, terminal ditutup, atau dihentikan sistem)
let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  savePet();
  console.log(`Progres ${pet.name} tersimpan. Sampai jumpa!`);
  process.exit(0);
}
["SIGINT", "SIGTERM", "SIGHUP"].forEach((sig) => process.on(sig, shutdown));

server.listen(PORT, "0.0.0.0", async () => {
  await startSecureServer();
  console.log(`\n=== Neo Tamagotchi Tahap 5 (Toko & Dekorasi) ===`);
  console.log(`Layar Kamar (Host) : http://localhost:${PORT}`);
  if (securePort) console.log(`Sensor gerak HP    : https://${localIp}:${securePort}/controller.html`);
  console.log(`Controller HP      : http://${localIp}:${PORT}/controller.html`);
  console.log(`=================================================\n`);
});