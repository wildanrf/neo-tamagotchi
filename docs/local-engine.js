// Mesin simulasi Neo Tamagotchi mandiri di browser (tanpa server Node.js).
// Menyediakan antarmuka event mirip Socket.io (on/emit) agar komponen UI bisa dipakai ulang.
(function (root) {
  const STORAGE_KEY = "neo_tamagotchi_pwa_v1";

  const CATALOG = [
    { id: "cookie", type: "snack", icon: "🍪", name: "Kue Kering", price: 8, effects: { hunger: 15, happiness: 10 } },
    { id: "juice", type: "snack", icon: "🧃", name: "Jus Energi", price: 15, effects: { energy: 35, happiness: 5 } },
    { id: "cake", type: "snack", icon: "🍰", name: "Kue Stroberi", price: 18, effects: { hunger: 30, happiness: 25 } },
    { id: "chili", type: "snack", icon: "🌶️", name: "Cabai Pedas", price: 10, effects: { hunger: 12, happiness: 15 }, reaction: "spicy" },
    { id: "lemon", type: "snack", icon: "🍋", name: "Lemon Asam", price: 10, effects: { hunger: 10, happiness: 15 }, reaction: "sour" },
    { id: "icecream", type: "snack", icon: "🍦", name: "Es Krim Dingin", price: 12, effects: { hunger: 15, happiness: 18, energy: 8 }, reaction: "cold" },

    { id: "party-hat", type: "accessory", slot: "head", name: "Topi Pesta", price: 40 },
    { id: "beanie", type: "accessory", slot: "head", name: "Kupluk", price: 60 },
    { id: "crown", type: "accessory", slot: "head", name: "Mahkota", price: 150 },
    { id: "round-glasses", type: "accessory", slot: "face", name: "Kacamata Bulat", price: 45 },
    { id: "sunglasses", type: "accessory", slot: "face", name: "Kacamata Hitam", price: 70 },
    { id: "bow", type: "accessory", slot: "neck", name: "Pita Merah", price: 35 },
    { id: "scarf", type: "accessory", slot: "neck", name: "Syal Hangat", price: 60 },

    { id: "sunny", type: "theme", name: "Kamar Ceria", price: 0 },
    { id: "ocean", type: "theme", name: "Bawah Laut", price: 120 },
    { id: "sakura", type: "theme", name: "Taman Sakura", price: 120 },
    { id: "space", type: "theme", name: "Luar Angkasa", price: 180 },

    { id: "mint", type: "color", name: "Mint Ceria", price: 0 },
    { id: "sky", type: "color", name: "Biru Langit", price: 50 },
    { id: "lemon-coat", type: "color", name: "Kuning Lemon", price: 50 },
    { id: "peach", type: "color", name: "Persik Hangat", price: 60 },
    { id: "lavender", type: "color", name: "Ungu Lavender", price: 60 },
    { id: "berry", type: "color", name: "Pink Stroberi", price: 75 },
  ];

  const byId = new Map(CATALOG.map((item) => [item.id, item]));
  const findItem = (id) => (typeof id === "string" ? byId.get(id) || null : null);
  const clamp = (v, min = 0, max = 100) => Math.max(min, Math.min(max, v));
  const pad2 = (n) => String(n).padStart(2, "0");
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };

  const SPEED = {
    demo: { mul: 10, callExpire: 45 },
    normal: { mul: 0.1, callExpire: 300 },
  };
  const OFFLINE_MIN_MS = 2 * 60 * 1000;
  const OFFLINE_FLOOR = 35;
  const OFFLINE_DROP_PER_HOUR = { hunger: 5, happiness: 4, cleanliness: 4, energy: 2 };
  const MG_COUNTDOWN_MS = 3000;

  function createShopState() {
    return { owned: ["sunny", "mint"], equipped: { head: null, face: null, neck: null }, theme: "sunny", color: "mint" };
  }

  function normalizeShop(raw) {
    const shop = createShopState();
    if (!raw || typeof raw !== "object") return shop;
    const owned = (Array.isArray(raw.owned) ? raw.owned : []).filter((id) => {
      const item = findItem(id);
      return item && item.type !== "snack";
    });
    shop.owned = [...new Set(["sunny", "mint", ...owned])];
    for (const slot of Object.keys(shop.equipped)) {
      const id = raw.equipped?.[slot];
      if (shop.owned.includes(id) && findItem(id).slot === slot) shop.equipped[slot] = id;
    }
    if (shop.owned.includes(raw.theme) && findItem(raw.theme).type === "theme") shop.theme = raw.theme;
    if (shop.owned.includes(raw.color) && findItem(raw.color).type === "color") shop.color = raw.color;
    return shop;
  }

  function createSoloMissions() {
    return {
      feedTwo: { count: 0, target: 2, done: false },
      giggleOnce: { count: 0, target: 1, done: false },
      playMinigame: { count: 0, target: 1, done: false },
    };
  }

  function createMissionRewards() {
    return { feedTwo: false, giggleOnce: false, playMinigame: false };
  }

  const VALID_SPECIES = new Set(["bunny", "cat", "dog", "bear", "dino"]);
  const cleanSpecies = (s) => (VALID_SPECIES.has(s) ? s : "bunny");

  function createInitialPet(name = "Chippy", species = "bunny", needsSpeciesPick = true) {
    return {
      petId: "chippy-1",
      name,
      species: cleanSpecies(species),
      needsSpeciesPick: Boolean(needsSpeciesPick),
      stage: "egg",
      evolutionPath: null,
      eggProgress: 0,
      ageSeconds: 0,
      simAge: 0,
      coins: 30,
      highScores: { catch: 0, bubble: 0 },
      stats: { hunger: 78, happiness: 80, cleanliness: 88, energy: 92, discipline: 55 },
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
      speedMode: "normal",
      sandboxMode: false,
      daycare: { active: false, reason: null, since: 0 },
      offlinePolicy: "safe",
      lastSavedAt: 0,
      shop: createShopState(),
      solo: {
        missions: createSoloMissions(),
        missionRewards: createMissionRewards(),
        dayKey: todayKey(),
      },
      logs: [{ ts: Date.now(), text: "Telur baru tiba di kamar!", actorColor: "#14b8a6" }],
    };
  }

  function normalizePet(parsed) {
    const init = createInitialPet();
    if (!parsed || typeof parsed !== "object" || !parsed.stats) return init;
    const rawSolo = parsed.solo || {};
    const rewards = createMissionRewards();
    for (const k of Object.keys(rewards)) {
      rewards[k] = Boolean(rawSolo.missionRewards?.[k] ?? rawSolo.missions?.[k]?.done);
    }
    return {
      ...init,
      ...parsed,
      species: cleanSpecies(parsed.species),
      needsSpeciesPick: Boolean(parsed.needsSpeciesPick),
      coins: Number(parsed.coins) || 0,
      highScores: { ...init.highScores, ...(parsed.highScores || {}) },
      stats: { ...init.stats, ...parsed.stats },
      daycare: { ...init.daycare, ...(parsed.daycare || {}) },
      sandboxMode: Boolean(parsed.sandboxMode),
      offlinePolicy: parsed.offlinePolicy === "light" ? "light" : "safe",
      lastSavedAt: Number(parsed.lastSavedAt) || 0,
      shop: normalizeShop(parsed.shop),
      solo: {
        missions: {
          feedTwo: { ...init.solo.missions.feedTwo, ...(rawSolo.missions?.feedTwo || {}) },
          giggleOnce: { ...init.solo.missions.giggleOnce, ...(rawSolo.missions?.giggleOnce || {}) },
          playMinigame: { ...init.solo.missions.playMinigame, ...(rawSolo.missions?.playMinigame || {}) },
        },
        missionRewards: rewards,
        dayKey: rawSolo.dayKey || todayKey(),
      },
      logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, 10) : init.logs,
    };
  }

  function formatDuration(ms) {
    const min = Math.max(1, Math.round(ms / 60000));
    if (min < 60) return `${min} menit`;
    const h = Math.floor(min / 60);
    if (h < 24) return min % 60 ? `${h} jam ${min % 60} menit` : `${h} jam`;
    return h % 24 ? `${Math.floor(h / 24)} hari ${h % 24} jam` : `${Math.floor(h / 24)} hari`;
  }

  const PING_MESSAGES = {
    feed: "Yuk bantu kasih makan Chippy!",
    clean: "Tolong bersihin kotoran Chippy dong!",
    play: "Ayo main mini-game bareng!",
    hug: "Elus bareng yuk biar Chippy makin senang!",
  };

  function createLocalSocket(opts = {}) {
    const storage = opts.storage || (typeof localStorage !== "undefined" ? localStorage : null);
    const listeners = new Map();
    const lastActionAt = new Map();
    const strokeCombo = { count: 0, lastAt: 0 };
    const moveDirs = new Map(); // slot -> { dir: -1|1, ts }
    const tilts = new Map(); // slot -> { tx, at }
    let stateDirty = false;
    let ticksSinceSave = 0;

    function fire(event, payload) {
      const fns = listeners.get(event);
      if (!fns) return;
      for (const fn of fns) fn(payload);
    }

    function allowAction(key, minMs = 150) {
      const now = Date.now();
      const prev = lastActionAt.get(key) || 0;
      if (now - prev < minMs) return false;
      lastActionAt.set(key, now);
      return true;
    }

    function loadPet() {
      if (!storage) return createInitialPet();
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return createInitialPet();
        return normalizePet(JSON.parse(raw));
      } catch {
        return createInitialPet();
      }
    }

    let pet = loadPet();
    let welcomeText = null;

    function savePet() {
      pet.lastSavedAt = Date.now();
      stateDirty = false;
      if (!storage) return;
      try { storage.setItem(STORAGE_KEY, JSON.stringify(pet)); } catch {}
    }

    function pushLog(text, actor = null) {
      pet.logs = [{
        ts: Date.now(),
        text,
        actorSlot: actor?.slot ?? 0,
        actorName: actor?.name || "Sistem",
        actorColor: actor?.color || "#0ea5e9",
      }, ...(pet.logs || [])].slice(0, 8);
      stateDirty = true;
    }

    // Pemulihan saat aplikasi lama ditutup
    (function applyOffline() {
      const away = pet.lastSavedAt ? Date.now() - pet.lastSavedAt : 0;
      if (away < OFFLINE_MIN_MS) return;
      const duration = formatDuration(away);
      if (pet.offlinePolicy === "light" && !pet.daycare.active && !pet.sandboxMode && pet.stage !== "egg") {
        const hours = away / 3600000;
        for (const [key, rate] of Object.entries(OFFLINE_DROP_PER_HOUR)) {
          const v = pet.stats[key];
          if (v > OFFLINE_FLOOR) pet.stats[key] = Math.max(OFFLINE_FLOOR, v - rate * hours);
        }
        welcomeText = `Kembali setelah ${duration}. ${pet.name} sedikit lapar dan kangen!`;
      } else {
        welcomeText = `Kembali setelah ${duration}. ${pet.name} aman di kamar!`;
      }
      pushLog(`🏠 ${welcomeText}`);
    })();

    const currentSpeed = () => SPEED[pet.speedMode] || SPEED.normal;

    function publicPetState() {
      const avgCare = pet.careSamples > 0 ? Math.round(pet.careSum / pet.careSamples) : 75;
      return {
        petId: pet.petId,
        name: pet.name,
        species: cleanSpecies(pet.species),
        needsSpeciesPick: Boolean(pet.needsSpeciesPick),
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
        solo: pet.solo,
        logs: pet.logs,
      };
    }

    const emitState = () => fire("petState", publicPetState());
    const emitEvent = (type, payload = {}) => fire("petEvent", { type, ...payload });

    function checkMissions() {
      const m = pet.solo.missions;
      const claimed = pet.solo.missionRewards;
      const doneList = [];
      const finish = (key, label, coins) => {
        m[key].done = true;
        if (claimed[key]) {
          doneList.push(`Misi Selesai: ${label} (hadiah hari ini sudah diambil)`);
          return;
        }
        claimed[key] = true;
        pet.coins += coins;
        pet.stats.happiness = clamp(pet.stats.happiness + 8);
        doneList.push(`Misi Selesai: ${label} (+${coins} Koin)`);
      };
      if (!m.feedTwo.done && m.feedTwo.count >= m.feedTwo.target) finish("feedTwo", "Beri makan 2x!", 10);
      if (!m.giggleOnce.done && m.giggleOnce.count >= m.giggleOnce.target) finish("giggleOnce", "Elus sampai tertawa!", 12);
      if (!m.playMinigame.done && m.playMinigame.count >= m.playMinigame.target) finish("playMinigame", "Main 1 mini-game!", 15);
      doneList.forEach((text) => {
        pushLog(`🎯 ${text}`);
        emitEvent("missionDone", { text });
      });
    }

    function resolveCall(bonus = 6) {
      if (!pet.callActive) return;
      pet.callActive = false;
      pet.callExpire = 0;
      pet.callTimer = 130 + Math.random() * 50;
      pet.stats.discipline = clamp(pet.stats.discipline + bonus);
      pushLog(`Sigap menjawab panggilan ${pet.name}! (+Disiplin)`);
    }

    function advanceEgg(amount, reason = "telur") {
      if (pet.stage !== "egg") return;
      pet.eggProgress = clamp(pet.eggProgress + amount, 0, 100);
      stateDirty = true;
      if (pet.eggProgress >= 100) {
        pet.stage = "baby";
        pet.eggProgress = 100;
        pet.activeMode = "idle";
        pushLog(`🎉 ${pet.name} menetas dari telur!`);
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
        emitEvent("evolve", { stage: "adult", evolutionPath: pet.evolutionPath, text: `Berevolusi jadi ${formName}!` });
        savePet();
      }
    }

    // ---------- Mini-Game Engine (20 Hz dengan real dt) ----------
    const mg = {
      active: false,
      type: null,
      startsAt: 0,
      lastStepAt: 0,
      timeLeft: 0,
      duration: 0,
      score: 0,
      progress: 0,
      maxProgress: 0,
      petX: 380,
      dashUntil: 0,
      dashCooldownAt: 0,
      stunUntil: 0,
      items: [],
      nextItemId: 1,
      spawnTimer: 0,
      streak: 0,
      lastResult: null,
      interval: null,
    };
    const mgCountingDown = () => Date.now() < mg.startsAt;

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
        coopBoost: false,
        items: mg.type === "catch"
          ? mg.items.map((it) => ({ id: it.id, kind: it.kind, x: Math.round(it.x), y: Math.round(it.y), vy: Math.round(it.vy) }))
          : [],
        result: mg.lastResult,
      };
    }

    const emitMgState = () => fire("mgState", publicMgState());

    function getSteering() {
      const now = Date.now();
      // Prioritaskan tombol sentuh/keyboard yang paling baru ditekan agar tidak saling tarik-menarik antar 3-4 HP
      let latest = null;
      for (const [slot, entry] of moveDirs.entries()) {
        if (now - entry.ts > 4500) { moveDirs.delete(slot); continue; }
        if (!latest || entry.ts > latest.ts) latest = entry;
      }
      if (latest) return latest.dir;

      // Jika tidak ada tombol ditekan, pakai kemiringan HP (dengan deadzone 0.14 agar pegangan santai tidak mengganggu)
      const vals = [];
      for (const t of tilts.values()) {
        if (now - t.at <= 1000 && Math.abs(t.tx) > 0.14) vals.push(t.tx);
      }
      if (vals.length === 0) return 0;
      return clamp(vals.reduce((a, b) => a + b, 0) / vals.length, -1, 1);
    }

    function spawnCatchItem() {
      const r = Math.random();
      let kind = "apple";
      let vy = 155 + Math.random() * 55;
      if (r < 0.14) { kind = "star"; vy = 235 + Math.random() * 55; }
      else if (r < 0.34) { kind = "berry"; vy = 185 + Math.random() * 55; }
      else if (r < 0.43) { kind = "chili"; vy = 195 + Math.random() * 50; }
      else if (r < 0.52) { kind = "icecream"; vy = 175 + Math.random() * 50; }
      else if (r > 0.78) { kind = "poop"; vy = 175 + Math.random() * 60; }
      const ramp = 1 + (1 - mg.timeLeft / mg.duration) * 0.25;
      mg.items.push({ id: mg.nextItemId++, kind, x: 130 + Math.random() * 500, y: 12, vy: vy * ramp });
    }

    function stopMinigame(canceled = false) {
      if (!mg.active) return;
      clearInterval(mg.interval);
      mg.interval = null;
      const finishedType = mg.type;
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

      if (finishedType === "catch") {
        scoreMetric = Math.max(0, Math.round(mg.score));
        coinsEarned = Math.max(4, Math.floor(scoreMetric / 8));
        isNewRecord = scoreMetric > (pet.highScores.catch || 0);
        if (isNewRecord) pet.highScores.catch = scoreMetric;
        pet.stats.happiness = clamp(pet.stats.happiness + Math.min(24, 8 + Math.floor(scoreMetric / 20)));
        pet.stats.hunger = clamp(pet.stats.hunger + Math.min(14, Math.floor(scoreMetric / 25)));
        pet.stats.energy = clamp(pet.stats.energy - 8);
        title = "🍎 Tangkap Camilan Selesai!";
        subtitle = "Refleks mantap!";
      } else {
        const popped = mg.progress >= 100;
        const speedBonus = popped ? Math.round(mg.timeLeft * 12) : 0;
        scoreMetric = Math.round(mg.maxProgress * 2 + speedBonus);
        coinsEarned = popped ? 18 + Math.floor(mg.timeLeft * 1.6) : Math.max(4, Math.floor(mg.maxProgress / 7));
        isNewRecord = scoreMetric > (pet.highScores.bubble || 0);
        if (isNewRecord) pet.highScores.bubble = scoreMetric;
        pet.stats.happiness = clamp(pet.stats.happiness + (popped ? 22 : 10));
        pet.stats.cleanliness = clamp(pet.stats.cleanliness + (popped ? 20 : 8));
        pet.stats.energy = clamp(pet.stats.energy - 9);
        if (popped && pet.poopCount > 0) pet.poopCount = Math.max(0, pet.poopCount - 1);
        title = popped ? "🫧 GELEMBUNG PECAH!" : "🫧 Waktu Habis!";
        subtitle = popped ? `Pecah dengan sisa ${mg.timeLeft.toFixed(1)} detik!` : `Gelembung mencapai ${Math.round(mg.maxProgress)}%.`;
      }

      if (pet.sandboxMode) {
        pet.stats.energy = Math.max(50, pet.stats.energy);
      }

      pet.coins = (pet.coins || 0) + coinsEarned;
      pet.activeMode = "idle";
      pet.solo.missions.playMinigame.count += 1;
      checkMissions();

      mg.lastResult = { type: finishedType, title, subtitle, score: scoreMetric, coins: coinsEarned, bond: 0, isNewRecord };
      pushLog(`🪙 ${title} Skor ${scoreMetric} (+${coinsEarned} Koin)`);
      emitEvent("mgEnd", mg.lastResult);
      savePet();
      emitMgState();
      emitState();
    }

    function stepMinigame() {
      if (!mg.active) return;
      const now = Date.now();
      const dt = Math.min(0.1, Math.max(0.01, (now - mg.lastStepAt) / 1000));
      mg.lastStepAt = now;
      if (mgCountingDown()) {
        emitMgState();
        return;
      }
      mg.timeLeft = Math.max(0, mg.timeLeft - dt);

      if (mg.type === "catch") {
        const steer = getSteering();
        const stunned = now < mg.stunUntil;
        const dashing = now < mg.dashUntil;
        const speed = stunned ? 140 : dashing ? 560 : 340;
        if (Math.abs(steer) > 0.02) mg.petX = clamp(mg.petX + steer * speed * dt, 130, 630);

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
              fire("mgFx", { kind: "poop", x: it.x, y: it.y, delta: -15 });
            } else {
              mg.streak += 1;
              const base = it.kind === "star" ? 30 : (it.kind === "chili" || it.kind === "icecream") ? 20 : it.kind === "berry" ? 15 : 10;
              const pts = base + (mg.streak >= 5 ? 5 : 0);
              const reaction = it.kind === "chili" ? "spicy" : it.kind === "icecream" ? "cold" : null;
              mg.score += pts;
              fire("mgFx", { kind: it.kind, reaction, x: it.x, y: it.y, delta: pts, streak: mg.streak });
            }
            continue;
          }
          if (it.y < 410) nextItems.push(it);
        }
        mg.items = nextItems;
        if (mg.timeLeft <= 0) return stopMinigame(false);
      } else if (mg.type === "bubble") {
        const decayRate = mg.progress > 65 ? 5.2 : 3.4;
        mg.progress = Math.max(0, mg.progress - decayRate * dt);
        mg.maxProgress = Math.max(mg.maxProgress, mg.progress);
        if (mg.timeLeft <= 0) return stopMinigame(false);
      }
      emitMgState();
    }

    function startMinigame(type) {
      if (type !== "catch" && type !== "bubble") return;
      if (mg.active) return emitEvent("notice", { text: "Mini-game sedang berlangsung!" });
      if (pet.daycare.active) return emitEvent("notice", { text: `${pet.name} sedang di Penitipan. Tekan Jemput dulu.` });
      if (pet.stage === "egg") return emitEvent("notice", { text: "Tetaskan telur dulu sebelum main mini-game!" });
      if (pet.isSleeping) return emitEvent("notice", { text: `${pet.name} sedang tidur! Nyalakan lampu dulu.` });
      if (pet.stats.energy < 10) return emitEvent("notice", { text: `${pet.name} terlalu lelah! Ajak tidur sebentar.` });

      if (mg.interval) clearInterval(mg.interval);
      mg.active = true;
      mg.type = type;
      mg.duration = type === "catch" ? 25 : 15;
      mg.timeLeft = mg.duration;
      mg.startsAt = Date.now() + MG_COUNTDOWN_MS;
      mg.lastStepAt = Date.now();
      mg.score = 0;
      mg.progress = 0;
      mg.maxProgress = 0;
      mg.petX = 380;
      mg.dashUntil = 0;
      mg.dashCooldownAt = 0;
      mg.stunUntil = 0;
      mg.items = [];
      mg.spawnTimer = 0.25;
      mg.streak = 0;
      mg.lastResult = null;
      pet.activeMode = "play";
      const label = type === "catch" ? "Tangkap Camilan" : "Gelembung Raksasa";
      pushLog(`🎮 Memulai mini-game ${label}!`);
      emitEvent("mgStart", { type, label });
      emitState();
      emitMgState();
      mg.interval = setInterval(stepMinigame, 50);
    }

    function handleDash() {
      if (!mg.active || mg.type !== "catch" || mgCountingDown()) return;
      const now = Date.now();
      if (now - mg.dashCooldownAt < 1400) return;
      mg.dashCooldownAt = now;
      mg.dashUntil = now + 520;
      fire("mgFx", { kind: "dash", x: mg.petX, y: 310, byColor: "#38bdf8" });
      emitMgState();
    }

    function handlePump(intensity = 1) {
      if (!mg.active || mg.type !== "bubble" || mgCountingDown()) return;
      if (!allowAction("pump", 95)) return;
      const gain = 6.2 * clamp(intensity, 0.75, 1.55);
      mg.progress = clamp(mg.progress + gain, 0, 100);
      mg.maxProgress = Math.max(mg.maxProgress, mg.progress);
      mg.score = Math.round(mg.progress * 2);
      fire("mgFx", { kind: "pump", progress: Math.round(mg.progress), byColor: "#38bdf8" });
      if (mg.progress >= 100) {
        fire("mgFx", { kind: "bubblePop" });
        return stopMinigame(false);
      }
      emitMgState();
    }

    // ---------- Simulasi 1 Hz ----------
    const simTimer = setInterval(() => {
      const today = todayKey();
      if (pet.solo.dayKey !== today) {
        pet.solo.dayKey = today;
        pet.solo.missions = createSoloMissions();
        pet.solo.missionRewards = createMissionRewards();
        pushLog("Hari baru! Misi harian diperbarui.");
        stateDirty = true;
      }
      if (mg.active || pet.daycare.active) {
        if (stateDirty) savePet();
        return;
      }
      const { mul, callExpire } = currentSpeed();
      if (pet.stage === "egg") {
        advanceEgg(0.28 * mul, "passive");
        ticksSinceSave += 1;
        if (ticksSinceSave >= 10 && stateDirty) { ticksSinceSave = 0; savePet(); }
        emitState();
        return;
      }
      pet.ageSeconds += 1;
      pet.simAge += mul;
      pet.careSum += (pet.stats.hunger + pet.stats.happiness + pet.stats.cleanliness) / 3;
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
      if (ticksSinceSave >= 10 && stateDirty) { ticksSinceSave = 0; savePet(); }
      emitState();
    }, 1000);

    function blockedByDaycare() {
      if (!pet.daycare.active) return false;
      if (allowAction("daycareNotice", 1500)) {
        emitEvent("notice", { text: `${pet.name} sedang di Penitipan. Tekan Jemput dulu.` });
      }
      return true;
    }

    function wearItem(item) {
      if (item.type === "theme") pet.shop.theme = item.id;
      else if (item.type === "color") pet.shop.color = item.id;
      else pet.shop.equipped[item.slot] = item.id;
    }

    // ---------- Event Dispatcher (meniru Socket.io) ----------
    const handlers = {
      registerHost() {
        fire("shopCatalog", CATALOG);
        emitState();
        emitMgState();
        if (welcomeText) {
          emitEvent("notice", { text: welcomeText });
          welcomeText = null;
        }
      },
      petAction({ action } = {}, actor = null) {
        const who = actor || { slot: 1, name: "Kamu", color: "#0ea5e9" };
        if (!allowAction(`act:${who.slot}`, 180) || blockedByDaycare()) return;
        if (mg.active) { if (action === "cancel") stopMinigame(true); return; }
        if (action === "cancel") { pet.activeMode = pet.isSleeping ? "sleep" : "idle"; return emitState(); }
        if (pet.stage === "egg") {
          advanceEgg(16, "touch");
          emitEvent("notice", { text: "Ketuk telur terus agar cepat menetas!" });
          return emitState();
        }
        if (action === "sleep") {
          pet.isSleeping = !pet.isSleeping;
          pet.activeMode = pet.isSleeping ? "sleep" : "idle";
          pushLog(pet.isSleeping ? `🌙 ${pet.name} tidur.` : `☀️ ${pet.name} bangun!`, actor);
          emitEvent(pet.isSleeping ? "sleepOn" : "sleepOff");
          savePet();
          return emitState();
        }
        if (pet.isSleeping) return emitEvent("notice", { text: `${pet.name} sedang tidur! Tekan Bangun dulu.` });
        if (action === "feed") {
          pet.activeMode = "feed";
          resolveCall(7);
          pet.stats.hunger = clamp(pet.stats.hunger + 22);
          pet.stats.happiness = clamp(pet.stats.happiness + 6);
          pet.stats.energy = clamp(pet.stats.energy + 4);
          pet.poopTimer -= 25;
          pet.solo.missions.feedTwo.count += 1;
          pushLog(`🍎 memberi makan ${pet.name}!`, actor);
          checkMissions();
          emitEvent("feed", { amount: 1, byColor: who.color, byName: who.name });
          savePet();
          emitState();
        } else if (action === "clean") {
          pet.activeMode = "clean";
          resolveCall(6);
          const cleaned = pet.poopCount;
          pet.poopCount = Math.max(0, pet.poopCount - 1);
          pet.stats.cleanliness = clamp(pet.stats.cleanliness + (cleaned > 0 ? 28 : 18));
          pet.stats.happiness = clamp(pet.stats.happiness + 4);
          pushLog(cleaned > 0 ? `🧼 membersihkan kotoran! (sisa ${pet.poopCount})` : `🧼 memandikan ${pet.name} sampai berkilau!`, actor);
          emitEvent("clean", { cleaned, byColor: who.color });
          savePet();
          emitState();
        } else if (action === "play") {
          pet.activeMode = "play";
          resolveCall(6);
          if (pet.stats.energy < 10) return emitEvent("notice", { text: `${pet.name} terlalu lelah. Ajak tidur sebentar!` });
          pet.stats.happiness = clamp(pet.stats.happiness + 8);
          pet.stats.energy = clamp(pet.stats.energy - 5);
          pet.stats.hunger = clamp(pet.stats.hunger - 2);
          pushLog(`⚽ mengajak ${pet.name} main bola!`, actor);
          emitEvent("ballThrow", { power: 1.0, byColor: who.color, byName: who.name });
          emitState();
        } else if (action === "heal") {
          pet.activeMode = "heal";
          resolveCall(8);
          if (pet.isSick) {
            pet.isSick = false;
            pet.stats.happiness = clamp(pet.stats.happiness + 18);
            pet.stats.hunger = Math.max(30, pet.stats.hunger);
            pet.stats.cleanliness = Math.max(30, clamp(pet.stats.cleanliness + 10));
            pet.stats.discipline = clamp(pet.stats.discipline + 6);
            pushLog(`💊 memberi obat dan ${pet.name} sembuh!`, actor);
            emitEvent("heal", { cured: true });
          } else {
            pet.stats.happiness = clamp(pet.stats.happiness + 3);
            emitEvent("heal", { cured: false, text: `${pet.name} sudah sehat!` });
          }
          savePet();
          emitState();
        }
      },
      petStroke(_, actor = null) {
        const who = actor || { slot: 1, name: "Kamu", color: "#0ea5e9" };
        if (mg.active || !allowAction(`stroke:${who.slot}`, 210) || blockedByDaycare()) return;
        if (pet.stage === "egg") { advanceEgg(8, "touch"); return emitState(); }
        if (pet.isSleeping) {
          pet.stats.energy = clamp(pet.stats.energy + 1.5);
          emitEvent("cradle", { text: "Zzz... nyaman" });
          return emitState();
        }
        resolveCall(5);
        const now = Date.now();
        strokeCombo.count = now - strokeCombo.lastAt <= 1800 ? strokeCombo.count + 1 : 1;
        strokeCombo.lastAt = now;
        const giggle = strokeCombo.count > 0 && strokeCombo.count % 5 === 0;
        pet.stats.happiness = clamp(pet.stats.happiness + (giggle ? 7 : 4));
        if (giggle) {
          pet.solo.missions.giggleOnce.count += 1;
          checkMissions();
        }
        emitEvent("petted", { bySlot: who.slot, byColor: who.color, byName: who.name, streak: strokeCombo.count, giggle });
        stateDirty = true;
        emitState();
      },
      ballCatch() {
        if (mg.active || pet.daycare.active || !allowAction("catch", 1200)) return;
        pet.stats.happiness = clamp(pet.stats.happiness + 5);
        pet.stats.discipline = clamp(pet.stats.discipline + 2);
        emitEvent("ballCatch");
        stateDirty = true;
        emitState();
      },
      motionTilt({ tx } = {}, actor = null) {
        const slot = actor?.slot ?? 1;
        const v = clamp(Number(tx) || 0, -1, 1);
        tilts.set(slot, { tx: v, at: Date.now() });
        if (!mg.active) fire("petMotion", { tx: getSteering() });
      },
      motionShake({ intensity } = {}, actor = null) {
        const who = actor || { slot: 1, name: "Kamu", color: "#0ea5e9" };
        const force = clamp(Number(intensity) || 1, 0.6, 1.8);
        if (mg.active) {
          if (mg.type === "catch") handleDash();
          else if (mg.type === "bubble") handlePump(force);
          return;
        }
        if (!allowAction(`shake:${who.slot}`, 260) || blockedByDaycare()) return;
        if (pet.stage === "egg") { advanceEgg(14 * force, "shake"); return emitState(); }
        if (pet.isSleeping) return emitEvent("notice", { text: "Ayun pelan saja agar tidak membangunkan Chippy!" });
        if (pet.poopCount > 0) {
          pet.poopCount = 0;
          pet.stats.cleanliness = clamp(pet.stats.cleanliness + 35);
          pushLog("🧼 menyapu bersih semua kotoran dengan goyangan HP!", actor);
          emitEvent("clean", { cleaned: 3, mega: true, byColor: who.color });
          savePet();
        } else {
          pet.activeMode = "play";
          pet.stats.happiness = clamp(pet.stats.happiness + 7);
          pet.stats.energy = clamp(pet.stats.energy - 4);
          emitEvent("ballThrow", { power: force, byColor: who.color, byName: who.name });
        }
        emitState();
      },
      coopPing({ key } = {}, actor = null) {
        const who = actor || { slot: 1, name: "Teman", color: "#0ea5e9" };
        if (!PING_MESSAGES[key] || !allowAction(`ping:${who.slot}`, 2500)) return;
        const payload = { fromSlot: who.slot, fromName: who.name, fromColor: who.color, key, text: PING_MESSAGES[key] };
        fire("coopPing", payload);
        pushLog(`📣 "${PING_MESSAGES[key]}"`, who);
        emitState();
      },
      startMinigame({ type } = {}) { if (allowAction("startMg", 400)) startMinigame(type); },
      stopMinigame() { stopMinigame(true); },
      dismissMgResult() { mg.lastResult = null; emitMgState(); },
      mgMove({ dir } = {}, actor = null) {
        const slot = actor?.slot ?? 1;
        const v = Math.max(-1, Math.min(1, Number(dir) || 0));
        if (v === 0) moveDirs.delete(slot);
        else moveDirs.set(slot, { dir: v, ts: Date.now() });
      },
      mgDash() { handleDash(); },
      mgPump({ intensity } = {}) { handlePump(Number(intensity) || 1); },
      shopBuy({ id } = {}, actor = null) {
        const who = actor || { slot: 1, name: "Kamu", color: "#0ea5e9" };
        const item = findItem(id);
        if (!item || !allowAction(`shop:${who.slot}`, 250)) return;
        if (mg.active) return emitEvent("notice", { text: "Selesaikan mini-game dulu, ya!" });
        if (pet.shop.owned.includes(item.id)) return emitEvent("notice", { text: `${item.name} sudah dimiliki.` });
        if (pet.coins < item.price) return emitEvent("notice", { text: `Koin kurang ${item.price - Math.floor(pet.coins)} untuk ${item.name}.` });
        if (item.type === "snack") {
          if (blockedByDaycare()) return;
          if (pet.stage === "egg") return emitEvent("notice", { text: "Telur belum bisa makan camilan." });
          if (pet.isSleeping) return emitEvent("notice", { text: `${pet.name} sedang tidur.` });
          if (!item.reaction && Object.keys(item.effects).every((k) => pet.stats[k] >= 99)) {
            return emitEvent("notice", { text: `${pet.name} belum butuh ${item.name}.` });
          }
        }
        pet.coins -= item.price;
        if (item.type === "snack") {
          resolveCall(7);
          for (const [k, amt] of Object.entries(item.effects)) pet.stats[k] = clamp(pet.stats[k] + amt);
          pet.poopTimer -= 25;
          pet.solo.missions.feedTwo.count += 1;
          checkMissions();
          emitEvent("feed", { amount: 1, icon: item.icon, reaction: item.reaction || null, byColor: who.color, byName: who.name });
        } else {
          pet.shop.owned.push(item.id);
          wearItem(item);
        }
        const text = `membeli ${item.name} (-${item.price} Koin)`;
        pushLog(`🛍️ ${text}`, actor);
        emitEvent("shop", { text: actor ? `${who.name} ${text}` : `Membeli ${item.name} (-${item.price} Koin)` });
        savePet();
        emitState();
      },
      shopWear({ id } = {}) {
        const item = findItem(id);
        if (!item || !allowAction("shop", 250) || !pet.shop.owned.includes(item.id)) return;
        const removing = item.type === "accessory" && pet.shop.equipped[item.slot] === item.id;
        if (removing) pet.shop.equipped[item.slot] = null;
        else wearItem(item);
        emitEvent("shop", { text: `${item.name} ${removing ? "dilepas" : "dipakai"}.` });
        savePet();
        emitState();
      },
      setDaycare({ active } = {}) {
        if (typeof active !== "boolean" || !allowAction("daycare", 500)) return;
        if (mg.active) return emitEvent("notice", { text: "Selesaikan mini-game dulu, ya!" });
        if (pet.daycare.active === active) return;
        const stayed = active ? 0 : Date.now() - pet.daycare.since;
        pet.daycare = active ? { active: true, reason: "manual", since: Date.now() } : { active: false, reason: null, since: 0 };
        const text = active
          ? `${pet.name} dititipkan. Semua stat dijeda.`
          : `${pet.name} pulang setelah ${formatDuration(stayed)} di Penitipan!`;
        if (!active) pet.activeMode = pet.isSleeping ? "sleep" : "idle";
        pushLog(`${active ? "🏠" : "👋"} ${text}`);
        emitEvent("daycare", { active, text });
        savePet();
        emitState();
      },
      setOfflinePolicy({ policy } = {}) {
        if (policy !== "safe" && policy !== "light") return;
        pet.offlinePolicy = policy;
        savePet();
        emitState();
      },
      setSandboxMode({ enabled } = {}) {
        if (typeof enabled !== "boolean") return;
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
      },
      setSpeed({ speedMode } = {}) {
        if (speedMode !== "demo" && speedMode !== "normal") return;
        pet.speedMode = speedMode;
        pushLog(speedMode === "demo" ? "Mode kecepatan: Demo Cepat" : "Mode kecepatan: Santai (harian)");
        savePet();
        emitState();
      },
      renamePet({ name } = {}) {
        const clean = String(name || "").trim().slice(0, 14);
        if (!clean) return;
        pet.name = clean;
        pushLog(`Nama peliharaan diubah menjadi ${clean}.`);
        savePet();
        emitState();
      },
      setSpecies({ species, name } = {}) {
        if (!VALID_SPECIES.has(species)) return;
        pet.species = species;
        pet.needsSpeciesPick = false;
        const clean = String(name || "").trim().slice(0, 14);
        if (clean) pet.name = clean;
        pushLog(`🐾 Jenis peliharaan dipilih: ${species} (${pet.name}).`);
        savePet();
        emitState();
      },
      walkReward({ coins = 0, hunger = 0, happiness = 0 } = {}) {
        if (pet.stage === "egg" || pet.isSleeping || pet.daycare.active) return;
        const addCoins = Math.max(0, Math.min(15, Math.round(Number(coins) || 0)));
        const addHunger = Math.max(0, Math.min(10, Number(hunger) || 0));
        const addHappy = Math.max(0, Math.min(10, Number(happiness) || 0));
        if (addCoins > 0) pet.coins = (pet.coins || 0) + addCoins;
        if (addHunger > 0) pet.stats.hunger = clamp(pet.stats.hunger + addHunger);
        if (addHappy > 0) pet.stats.happiness = clamp(pet.stats.happiness + addHappy);
        stateDirty = true;
        savePet();
        emitState();
      },
      resetMissions() {
        pet.solo.missions = createSoloMissions();
        pushLog("Misi hari ini diulang!");
        savePet();
        emitState();
      },
      resetPet({ species, name } = {}) {
        if (mg.active) stopMinigame(true);
        const prev = pet;
        const chosenSpecies = VALID_SPECIES.has(species) ? species : prev.species;
        const chosenName = String(name || "").trim().slice(0, 14) || prev.name;
        pet = createInitialPet(chosenName, chosenSpecies, !VALID_SPECIES.has(species));
        pet.coins = prev.coins;
        pet.highScores = prev.highScores;
        pet.speedMode = prev.speedMode;
        pet.sandboxMode = prev.sandboxMode;
        pet.offlinePolicy = prev.offlinePolicy;
        pet.shop = prev.shop;
        pet.solo.dayKey = prev.solo.dayKey;
        pet.solo.missionRewards = prev.solo.missionRewards;
        pushLog("Telur baru siap dirawat!");
        emitEvent("reset");
        savePet();
        emitState();
      },
    };

    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", savePet);
      window.addEventListener("beforeunload", savePet);
    }

    return {
      on(event, fn) {
        if (!listeners.has(event)) listeners.set(event, []);
        listeners.get(event).push(fn);
      },
      emit(event, payload, actor = null) {
        handlers[event]?.(payload, actor);
      },
      getSnapshot() {
        return { catalog: CATALOG, petState: publicPetState(), mgState: publicMgState() };
      },
      clearActor(slot) {
        moveDirs.delete(slot);
        tilts.delete(slot);
      },
      exportSave() {
        savePet();
        return JSON.stringify(pet, null, 2);
      },
      importSave(jsonText) {
        const parsed = JSON.parse(jsonText);
        if (!parsed || !parsed.stats) throw new Error("Format save tidak valid");
        pet = normalizePet(parsed);
        savePet();
        emitState();
        return pet;
      },
      destroy() {
        clearInterval(simTimer);
        if (mg.interval) clearInterval(mg.interval);
      },
    };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { createLocalSocket, CATALOG };
  } else {
    root.createLocalSocket = createLocalSocket;
  }
})(typeof window !== "undefined" ? window : globalThis);
