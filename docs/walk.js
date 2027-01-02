// Mode eksplorasi santai: 🌳 Jalan-Jalan ke Taman (3 zona side-scrolling, tanpa batas waktu).
// Berdiri sendiri sebagai modul agar docs/index.html tetap ringkas dan mudah dirawat.
(function (root) {
  const WORLD_W = 2280;
  const VIEW_W = 760;
  const GROUND_Y = 342;
  const MAX_ITEMS = 12;
  const RESPAWN_MS = 3500;
  const SESSION_COIN_CAP = 80;
  const GRAVITY = 1250;
  const JUMP_VY = -430;
  const TRAMPOLINE_VY = -560;
  const WALK_SPEED = 270;

  const ZONES = [
    { start: 0, end: 760, label: "🏡 Halaman Rumah" },
    { start: 760, end: 1520, label: "🛝 Taman Bermain" },
    { start: 1520, end: 2280, label: "🌊 Tepi Kolam" },
  ];

  const BUSH_XS = [540, 1160, 1860];
  const MAILBOX_X = 190;
  const TREE_X = 1020;
  const TRAMPOLINE_X = 1290;

  const ITEM_DEFS = {
    coin: { glyph: "🪙", coins: 3, hunger: 0, happiness: 0, yOffset: 0 },
    apple: { glyph: "🍎", coins: 4, hunger: 3, happiness: 0, yOffset: 0 },
    berry: { glyph: "🍓", coins: 4, hunger: 0, happiness: 3, yOffset: 0 },
    star: { glyph: "⭐", coins: 10, hunger: 0, happiness: 2, yOffset: -72 },
  };

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function buildWorldMarkup() {
    return `
      <defs>
        <linearGradient id="walkSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#38bdf8" />
          <stop offset="68%" stop-color="#bae6fd" />
          <stop offset="100%" stop-color="#e0f2fe" />
        </linearGradient>
        <linearGradient id="walkGrass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#4ade80" />
          <stop offset="100%" stop-color="#16a34a" />
        </linearGradient>
      </defs>

      <!-- Langit & Bukit Latar -->
      <rect x="0" y="0" width="${WORLD_W}" height="320" fill="url(#walkSky)" />
      <circle cx="210" cy="72" r="30" fill="#fde047" />
      <g fill="#ffffff" opacity="0.92">
        <ellipse cx="420" cy="68" rx="44" ry="18" /><ellipse cx="456" cy="62" rx="30" ry="15" />
        <ellipse cx="960" cy="84" rx="52" ry="20" /><ellipse cx="1005" cy="78" rx="34" ry="15" />
        <ellipse cx="1480" cy="64" rx="48" ry="18" /><ellipse cx="1520" cy="58" rx="28" ry="13" />
        <ellipse cx="1980" cy="78" rx="54" ry="20" /><ellipse cx="2028" cy="72" rx="36" ry="16" />
      </g>
      <path d="M 0 315 Q 240 245 480 315 T 960 315 T 1440 315 T 1920 315 T 2280 315 L 2280 440 L 0 440 Z" fill="#86efac" />
      <rect x="0" y="315" width="${WORLD_W}" height="125" fill="url(#walkGrass)" />
      <rect x="0" y="346" width="${WORLD_W}" height="32" fill="#fde68a" opacity="0.58" />

      <!-- Pagar Kayu Zona Halaman -->
      <g stroke="#92400e" stroke-width="2" fill="#fef3c7">
        <rect x="24" y="294" width="660" height="8" rx="3" />
        <rect x="24" y="308" width="660" height="8" rx="3" />
        ${Array.from({ length: 16 }, (_, i) => `<rect x="${42 + i * 40}" y="280" width="12" height="44" rx="4" />`).join("")}
      </g>

      <!-- Zona 1: Rumah Kecil & Kotak Surat -->
      <g transform="translate(26, 178)">
        <rect x="16" y="54" width="118" height="92" rx="6" fill="#fef9c3" stroke="#b45309" stroke-width="3" />
        <path d="M 4 60 L 75 8 L 146 60 Z" fill="#ea580c" stroke="#7c2d12" stroke-width="3" stroke-linejoin="round" />
        <rect x="54" y="92" width="42" height="54" rx="6" fill="#78350f" />
        <circle cx="86" cy="120" r="4" fill="#facc15" />
        <rect x="28" y="72" width="22" height="22" rx="4" fill="#7dd3fc" stroke="#b45309" stroke-width="2.5" />
        <rect x="100" y="72" width="22" height="22" rx="4" fill="#7dd3fc" stroke="#b45309" stroke-width="2.5" />
      </g>
      <g data-walk-mailbox class="room-toy" transform="translate(${MAILBOX_X}, 290)">
        <rect x="-4" y="0" width="8" height="44" fill="#92400e" />
        <rect x="-18" y="-20" width="36" height="24" rx="6" fill="#ef4444" stroke="#7f1d1d" stroke-width="2.5" />
        <rect x="10" y="-12" width="12" height="5" fill="#facc15" />
      </g>
      <g font-size="22">
        <text x="310" y="334">🌼</text><text x="395" y="328">🌷</text><text x="640" y="334">🌻</text>
      </g>

      <!-- Zona 2: Taman Bermain (Pohon Apel & Trampolin) -->
      <g transform="translate(815, 224)">
        <path d="M 0 112 L 56 42 L 80 42 L 80 112" fill="none" stroke="#c2410c" stroke-width="7" stroke-linecap="round" />
        <path d="M 0 112 L 56 42" stroke="#facc15" stroke-width="10" stroke-linecap="round" />
      </g>
      <g data-walk-tree class="room-toy" transform="translate(${TREE_X}, 212)">
        <rect x="-16" y="42" width="32" height="84" rx="6" fill="#92400e" stroke="#78350f" stroke-width="2.5" />
        <circle cx="-36" cy="24" r="44" fill="#22c55e" stroke="#15803d" stroke-width="2.5" />
        <circle cx="36" cy="24" r="44" fill="#22c55e" stroke="#15803d" stroke-width="2.5" />
        <circle cx="0" cy="-14" r="50" fill="#4ade80" stroke="#15803d" stroke-width="2.5" />
        <text x="-28" y="18" font-size="22">🍎</text>
        <text x="16" y="6" font-size="22">🍎</text>
        <text x="-2" y="38" font-size="20">🍎</text>
      </g>
      <g data-walk-trampoline class="room-toy" transform="translate(${TRAMPOLINE_X}, 330)">
        <rect x="-42" y="2" width="8" height="18" rx="3" fill="#334155" />
        <rect x="34" y="2" width="8" height="18" rx="3" fill="#334155" />
        <ellipse cx="0" cy="0" rx="46" ry="12" fill="#2563eb" stroke="#1e3a8a" stroke-width="3" />
        <ellipse cx="0" cy="0" rx="34" ry="8" fill="#0f172a" />
      </g>
      <g font-size="22">
        <text x="780" y="334">🌸</text><text x="1420" y="332">🌼</text>
      </g>

      <!-- Zona 3: Tepi Kolam & Jembatan -->
      <g transform="translate(1660, 326)">
        <ellipse cx="0" cy="26" rx="138" ry="30" fill="#0ea5e9" stroke="#0369a1" stroke-width="3" />
        <ellipse cx="-20" cy="22" rx="90" ry="16" fill="#38bdf8" opacity="0.7" />
        <text x="-40" y="28" font-size="24">🦆</text>
        <text x="48" y="32" font-size="18">🪷</text>
      </g>
      <g transform="translate(2040, 290)" fill="#cbd5e1" stroke="#64748b" stroke-width="2.5">
        <ellipse cx="0" cy="40" rx="32" ry="18" />
        <ellipse cx="36" cy="44" rx="22" ry="13" />
      </g>
      <g font-size="22">
        <text x="1950" y="334">🦋</text><text x="2160" y="332">🌷</text><text x="2200" y="326">🌻</text>
      </g>

      <!-- 3 Semak Kejutan Interaktif -->
      ${BUSH_XS.map((bx, i) => `
        <g data-walk-bush="${i}" class="room-toy" transform="translate(${bx}, 328)">
          <ellipse cx="-20" cy="0" rx="24" ry="20" fill="#16a34a" stroke="#14532d" stroke-width="2.5" />
          <ellipse cx="20" cy="0" rx="24" ry="20" fill="#16a34a" stroke="#14532d" stroke-width="2.5" />
          <ellipse cx="0" cy="-8" rx="26" ry="22" fill="#22c55e" stroke="#14532d" stroke-width="2.5" />
          <text x="0" y="2" text-anchor="middle" font-size="18">❓</text>
        </g>`).join("")}

      <!-- Lapisan Item & Efek -->
      <g data-walk-items></g>

      <!-- Hewan Peliharaan -->
      <g data-walk-pet transform="translate(260, ${GROUND_Y})">
        <ellipse data-walk-shadow cx="0" cy="24" rx="44" ry="11" fill="rgba(15, 23, 42, 0.2)" />
        <g data-walk-body></g>
      </g>

      <g data-walk-fx></g>
    `;
  }

  function createWalkMode({
    stageEl,
    walkBarEl,
    onReward = () => {},
    onExit = () => {},
    onToast = () => {},
    onEffect = () => {},
    onBeep = () => {},
    onMusicChange = () => {},
  } = {}) {
    const layer = document.createElement("div");
    layer.className = "walk-layer";
    layer.id = "walkLayer";
    layer.innerHTML = `
      <div class="walk-hud">
        <div class="walk-hud-left">
          <span class="mg-pill walk-zone" data-walk-zone>🏡 Halaman Rumah</span>
          <span class="mg-pill" data-walk-coins>🪙 +0</span>
        </div>
        <button type="button" class="walk-home-btn" data-walk-home>🏠 Pulang</button>
      </div>
      <svg class="walk-svg" viewBox="0 0 ${VIEW_W} 440" preserveAspectRatio="xMidYMid slice" aria-label="Taman Jalan-Jalan">
        <g data-walk-world>${buildWorldMarkup()}</g>
      </svg>
    `;
    stageEl.appendChild(layer);

    const q = (sel) => layer.querySelector(sel);
    const svg = q(".walk-svg");
    const worldEl = q("[data-walk-world]");
    const itemsEl = q("[data-walk-items]");
    const fxEl = q("[data-walk-fx]");
    const petRootEl = q("[data-walk-pet]");
    const petBodyEl = q("[data-walk-body]");
    const petShadowEl = q("[data-walk-shadow]");
    const zoneEl = q("[data-walk-zone]");
    const coinsEl = q("[data-walk-coins]");
    const homeBtn = q("[data-walk-home]");
    petBodyEl.innerHTML = CHIPPY_ART;

    let active = false;
    let rafId = null;
    let lastTs = 0;
    let petState = null;

    let petX = 260;
    let petY = 0; // offset negatif = melompat ke atas
    let petVy = 0;
    let targetX = null;
    let keyDir = 0;
    let tiltX = 0;
    let phase = 0;
    let sessionCoins = 0;

    let reactionKind = null;
    let reactionUntil = 0;
    let giggleUntil = 0;

    let items = [];
    let nextItemId = 1;
    let lastSpawnAt = 0;
    const bushCooldowns = BUSH_XS.map(() => 0);
    let mailboxReadyAt = 0;
    let treeReadyAt = 0;
    let trampolineReadyAt = 0;

    function spawnFx(symbol, x, y, size = 24, color = "#0f172a") {
      const ns = "http://www.w3.org/2000/svg";
      const txt = document.createElementNS(ns, "text");
      txt.setAttribute("x", (x + (Math.random() - 0.5) * 26).toFixed(1));
      txt.setAttribute("y", y.toFixed(1));
      txt.setAttribute("font-size", String(size));
      txt.setAttribute("fill", color);
      txt.setAttribute("text-anchor", "middle");
      txt.setAttribute("class", "fx-item");
      txt.textContent = symbol;
      fxEl.appendChild(txt);
      setTimeout(() => txt.remove(), 1100);
    }

    function updateCoinsHud() {
      coinsEl.textContent = `🪙 +${sessionCoins}`;
    }

    function grantReward({ coins = 0, hunger = 0, happiness = 0 }) {
      const allowedCoins = Math.max(0, Math.min(coins, SESSION_COIN_CAP - sessionCoins));
      if (allowedCoins > 0) sessionCoins += allowedCoins;
      updateCoinsHud();
      if (allowedCoins > 0 || hunger > 0 || happiness > 0) {
        onReward({ coins: allowedCoins, hunger, happiness });
      }
      return allowedCoins;
    }

    function spawnItem(nearX = null) {
      if (items.length >= MAX_ITEMS) return;
      const r = Math.random();
      const kind = r < 0.42 ? "coin" : r < 0.68 ? "apple" : r < 0.88 ? "berry" : "star";
      let x = 140 + Math.random() * (WORLD_W - 260);
      if (nearX !== null) x = clamp(nearX + (Math.random() - 0.5) * 180, 120, WORLD_W - 120);
      const def = ITEM_DEFS[kind];
      items.push({ id: nextItemId++, kind, x, y: GROUND_Y - 10 + def.yOffset, phase: Math.random() * 6 });
    }

    function renderItems(now) {
      itemsEl.innerHTML = "";
      const ns = "http://www.w3.org/2000/svg";
      for (const it of items) {
        const bob = Math.sin(now / 260 + it.phase) * 5;
        const t = document.createElementNS(ns, "text");
        t.setAttribute("x", it.x.toFixed(1));
        t.setAttribute("y", (it.y + bob).toFixed(1));
        t.setAttribute("font-size", it.kind === "star" ? "32" : "28");
        t.setAttribute("text-anchor", "middle");
        t.textContent = ITEM_DEFS[it.kind].glyph;
        itemsEl.appendChild(t);
      }
    }

    function bounceEl(el) {
      if (!el) return;
      el.classList.remove("toy-bounce");
      void el.getBoundingClientRect();
      el.classList.add("toy-bounce");
    }

    function triggerBush(idx) {
      const now = performance.now();
      if (now < bushCooldowns[idx]) return;
      bushCooldowns[idx] = now + 9000;
      const bx = BUSH_XS[idx];
      bounceEl(q(`[data-walk-bush="${idx}"]`));

      const roll = Math.random();
      if (roll < 0.22) {
        const got = grantReward({ coins: 8 });
        onEffect("twinkle");
        spawnFx(`⭐ +${got}`, bx, 270, 26, "#eab308");
        onToast(got > 0 ? `Ketemu bintang di semak! (+${got} Koin)` : "Ketemu bintang berkilau!");
      } else if (roll < 0.44) {
        const got = grantReward({ coins: 3, happiness: 5 });
        giggleUntil = now + 1300;
        onEffect("giggle");
        spawnFx("🦋", bx, 270, 28, "#ec4899");
        spawnFx("💖", petX, 240, 22, "#f43f5e");
        onToast(got > 0 ? `Kupu-kupu lucu keluar! (+${got} Koin)` : "Kupu-kupu lucu keluar! 🦋");
      } else if (roll < 0.66) {
        // Prank pup mainan: tanpa penalti koin, murni reaksi lucu
        reactionKind = "dizzy";
        reactionUntil = now + 1500;
        onEffect("splat");
        ["💩", "💫", "😆"].forEach((s, i) => setTimeout(() => spawnFx(s, petX, 240 - i * 8, 24), i * 80));
        onToast("Ups! Semak ada pup mainan! 💩😆");
      } else if (roll < 0.84) {
        const got = grantReward({ coins: 3, happiness: 4 });
        reactionKind = "spicy";
        reactionUntil = now + 1500;
        onEffect("spicy");
        spawnFx("🌶️", bx, 270, 26, "#ef4444");
        onToast(got > 0 ? `Semak cabai pedas! 🥵 (+${got} Koin)` : "Semak cabai pedas! 🥵");
      } else {
        const got = grantReward({ coins: 3, happiness: 4 });
        reactionKind = "cold";
        reactionUntil = now + 1500;
        onEffect("cold");
        spawnFx("🍦", bx, 270, 26, "#0284c7");
        onToast(got > 0 ? `Ketemu es krim dingin! 🥶 (+${got} Koin)` : "Ketemu es krim dingin! 🥶");
      }
    }

    function triggerMailbox() {
      const now = performance.now();
      if (now < mailboxReadyAt) return;
      mailboxReadyAt = now + 12000;
      bounceEl(q("[data-walk-mailbox]"));
      const got = grantReward({ coins: 2, happiness: 2 });
      onEffect("chirp");
      spawnFx(got > 0 ? `💌 +${got}` : "💌", MAILBOX_X, 255, 24, "#e11d48");
      onToast(got > 0 ? `Ada surat koin di kotak surat! (+${got} Koin)` : "Ada surat manis di kotak surat! 💌");
    }

    function triggerTree() {
      const now = performance.now();
      if (now < treeReadyAt) return;
      treeReadyAt = now + 8000;
      bounceEl(q("[data-walk-tree]"));
      onEffect("boing");
      spawnFx("🍎", TREE_X - 24, 240, 24);
      spawnFx("🪙", TREE_X + 24, 232, 24);
      spawnItem(TREE_X);
      spawnItem(TREE_X);
      onToast("Apel dan koin jatuh dari pohon! 🌳");
    }

    function jump(vy = JUMP_VY) {
      if (!active || petY < -2) return;
      petVy = vy;
      onEffect("boing");
    }

    function toWorldX(e) {
      const rect = svg.getBoundingClientRect();
      const camX = clamp(petX - VIEW_W / 2, 0, WORLD_W - VIEW_W);
      return ((e.clientX - rect.left) / rect.width) * VIEW_W + camX;
    }

    q("[data-walk-mailbox]").addEventListener("pointerdown", (e) => { e.stopPropagation(); triggerMailbox(); });
    q("[data-walk-tree]").addEventListener("pointerdown", (e) => { e.stopPropagation(); triggerTree(); });
    q("[data-walk-trampoline]").addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      targetX = TRAMPOLINE_X;
      jump(TRAMPOLINE_VY);
    });
    BUSH_XS.forEach((_, idx) => {
      q(`[data-walk-bush="${idx}"]`).addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        triggerBush(idx);
      });
    });

    svg.addEventListener("pointerdown", (e) => {
      if (!active) return;
      const wx = clamp(toWorldX(e), 90, WORLD_W - 90);
      if (Math.abs(wx - petX) < 55) {
        jump();
      } else {
        targetX = wx;
        spawnFx("🐾", wx, GROUND_Y + 14, 18, "#0f766e");
      }
    });

    homeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      stop();
    });

    function step(now) {
      if (!active) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      // Input gerak: keyboard/tombol sentuh > tilt > tap-to-walk
      const inputDir = keyDir !== 0 ? keyDir : Math.abs(tiltX) > 0.14 ? tiltX : 0;
      let moving = false;
      if (inputDir !== 0) {
        targetX = null;
        petX = clamp(petX + inputDir * WALK_SPEED * dt, 90, WORLD_W - 90);
        moving = true;
      } else if (targetX !== null) {
        const diff = targetX - petX;
        if (Math.abs(diff) > 6) {
          petX += Math.sign(diff) * Math.min(Math.abs(diff), WALK_SPEED * dt);
          moving = true;
        } else {
          targetX = null;
        }
      }

      // Gravitasi & lompat
      if (petY < 0 || petVy < 0) {
        petVy += GRAVITY * dt;
        petY += petVy * dt;
        if (petY >= 0) {
          petY = 0;
          petVy = 0;
        }
      }

      // Trampolin otomatis memantulkan hewan saat melewatinya
      if (Math.abs(petX - TRAMPOLINE_X) < 42 && petY >= -4 && now >= trampolineReadyAt) {
        trampolineReadyAt = now + 6000;
        petVy = TRAMPOLINE_VY;
        bounceEl(q("[data-walk-trampoline]"));
        const got = grantReward({ coins: 2, happiness: 4 });
        onEffect("boing");
        spawnFx(got > 0 ? `🤸 +${got}` : "🤸", TRAMPOLINE_X, 240, 26, "#2563eb");
        onToast(got > 0 ? `Weee! Lompat tinggi di trampolin! (+${got} Koin)` : "Weee! Lompat tinggi di trampolin!");
      }

      // Cek interaksi otomatis saat berjalan dekat kotak surat atau semak
      if (Math.abs(petX - MAILBOX_X) < 34) triggerMailbox();
      BUSH_XS.forEach((bx, idx) => {
        if (Math.abs(petX - bx) < 36) triggerBush(idx);
      });

      // Ambil item yang disentuh
      const petCenterY = GROUND_Y + petY - 26;
      const keep = [];
      for (const it of items) {
        const hitX = Math.abs(it.x - petX) < 52;
        const hitY = Math.abs(it.y - petCenterY) < 56;
        if (hitX && hitY) {
          const def = ITEM_DEFS[it.kind];
          const got = grantReward({ coins: def.coins, hunger: def.hunger, happiness: def.happiness });
          spawnFx(got > 0 ? `${def.glyph} +${got}` : def.glyph, it.x, it.y - 16, 22, "#16a34a");
          onBeep(it.kind === "star" ? 1046 : 740, 0.08, "triangle", 0.065);
        } else {
          keep.push(it);
        }
      }
      items = keep;

      if (now - lastSpawnAt >= RESPAWN_MS) {
        lastSpawnAt = now;
        spawnItem();
      }
      renderItems(now);

      // Update kamera & label zona
      const camX = clamp(petX - VIEW_W / 2, 0, WORLD_W - VIEW_W);
      worldEl.setAttribute("transform", `translate(${(-camX).toFixed(1)}, 0)`);
      const zone = ZONES.find((z) => petX >= z.start && petX <= z.end) || ZONES[0];
      zoneEl.textContent = zone.label;

      // Animasi hewan
      phase += dt * (moving ? 10 : 4);
      const bob = petY < 0 ? 0 : Math.abs(Math.sin(phase)) * (moving ? -10 : -5);
      const isGig = now < giggleUntil;
      const rx = now < reactionUntil ? reactionKind : null;
      const rot = rx === "dizzy" ? Math.sin(now / 32) * 17
        : rx === "spicy" ? Math.sin(now / 40) * 14
        : rx === "cold" ? Math.sin(now / 26) * 8
        : isGig ? Math.sin(now / 55) * 12
        : moving ? Math.sin(phase) * 6 : 0;

      petRootEl.setAttribute("transform", `translate(${petX.toFixed(1)}, ${GROUND_Y})`);
      petBodyEl.setAttribute("transform", `translate(0, ${(petY + bob).toFixed(1)}) rotate(${rot.toFixed(1)})`);
      const shadowScale = clamp(1 + petY / 280, 0.45, 1);
      petShadowEl.setAttribute("rx", (44 * shadowScale).toFixed(1));
      petShadowEl.setAttribute("opacity", (0.2 * shadowScale).toFixed(2));
      setPartOpacity(petBodyEl, "dizzyMark", rx === "dizzy");

      if (petState && petState.stage !== "egg") {
        paintFace({
          sleeping: false,
          happy: isGig || moving || petY < -2,
          giggle: isGig,
          reaction: rx,
          sad: false,
        }, petBodyEl);
      }

      rafId = requestAnimationFrame(step);
    }

    function start(state) {
      if (active) return;
      petState = state;
      active = true;
      sessionCoins = 0;
      petX = 260;
      petY = 0;
      petVy = 0;
      targetX = null;
      keyDir = 0;
      tiltX = 0;
      reactionKind = null;
      reactionUntil = 0;
      giggleUntil = 0;
      items = [];
      for (let i = 0; i < 9; i++) spawnItem();
      lastSpawnAt = performance.now();
      updateCoinsHud();
      if (petState) paintChippy(petState, petBodyEl);

      layer.classList.add("show");
      if (walkBarEl) walkBarEl.classList.add("show");
      stageEl.closest(".room-card")?.classList.add("walking");
      onMusicChange();
      onToast("🌳 Selamat jalan-jalan di taman! Ketuk tanah atau pohon!");
      lastTs = performance.now();
      rafId = requestAnimationFrame(step);
    }

    function stop() {
      if (!active) return;
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      keyDir = 0;
      tiltX = 0;
      targetX = null;
      layer.classList.remove("show");
      if (walkBarEl) walkBarEl.classList.remove("show");
      stageEl.closest(".room-card")?.classList.remove("walking");
      onMusicChange();
      onExit(sessionCoins);
    }

    return {
      start,
      stop,
      updatePet(state) {
        petState = state;
        if (active && petState) paintChippy(petState, petBodyEl);
      },
      isActive: () => active,
      setKey(dir) { keyDir = clamp(Number(dir) || 0, -1, 1); },
      setTilt(tx) { tiltX = clamp(Number(tx) || 0, -1, 1); },
      jump,
    };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { createWalkMode };
  } else {
    root.createWalkMode = createWalkMode;
  }
})(typeof window !== "undefined" ? window : globalThis);
