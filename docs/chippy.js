// Bagian bersama: gambar peliharaan multi-spesies (multi-pet ready), kebutuhannya, dan tombol perawatan.
const SPECIES_LIST = [
  { id: "bunny", name: "Kelinci", icon: "🐰" },
  { id: "cat", name: "Kucing", icon: "🐱" },
  { id: "dog", name: "Anjing", icon: "🐶" },
  { id: "bear", name: "Beruang", icon: "🐻" },
  { id: "dino", name: "Dino", icon: "🦕" },
];

const SPECIES_ART = {
  bunny: {
    back: "",
    ears: `
      <ellipse class="chippy-fur" cx="-22" cy="-76" rx="13" ry="30" transform="rotate(-14 -22 -76)" fill="#5eead4" stroke="#0f766e" stroke-width="3.5" />
      <ellipse cx="-22" cy="-74" rx="6" ry="18" transform="rotate(-14 -22 -74)" fill="#fda4af" opacity="0.8" />
      <ellipse class="chippy-fur" cx="22" cy="-76" rx="13" ry="30" transform="rotate(14 22 -76)" fill="#5eead4" stroke="#0f766e" stroke-width="3.5" />
      <ellipse cx="22" cy="-74" rx="6" ry="18" transform="rotate(14 22 -74)" fill="#fda4af" opacity="0.8" />`,
    face: "",
  },
  cat: {
    back: `<path class="chippy-fur" d="M 36 -4 Q 68 -10 64 -38 Q 62 -50 53 -44 Q 56 -22 36 -14 Z" fill="#5eead4" stroke="#0f766e" stroke-width="3" stroke-linejoin="round" />`,
    ears: `
      <path class="chippy-fur" d="M -38 -48 L -34 -88 L -8 -62 Z" fill="#5eead4" stroke="#0f766e" stroke-width="3.5" stroke-linejoin="round" />
      <path d="M -33 -55 L -30 -77 L -15 -62 Z" fill="#fda4af" opacity="0.85" />
      <path class="chippy-fur" d="M 38 -48 L 34 -88 L 8 -62 Z" fill="#5eead4" stroke="#0f766e" stroke-width="3.5" stroke-linejoin="round" />
      <path d="M 33 -55 L 30 -77 L 15 -62 Z" fill="#fda4af" opacity="0.85" />`,
    face: `
      <g stroke="#0f172a" stroke-width="2.2" stroke-linecap="round" opacity="0.7">
        <line x1="-29" y1="-26" x2="-46" y2="-29" /><line x1="-29" y1="-20" x2="-47" y2="-20" />
        <line x1="29" y1="-26" x2="46" y2="-29" /><line x1="29" y1="-20" x2="47" y2="-20" />
      </g>`,
  },
  dog: {
    back: `<path class="chippy-fur" d="M 38 -6 Q 58 -18 55 -30 Q 48 -34 38 -16 Z" fill="#5eead4" stroke="#0f766e" stroke-width="3" stroke-linejoin="round" />`,
    ears: `
      <ellipse class="chippy-feet" cx="-44" cy="-34" rx="13" ry="26" transform="rotate(18 -44 -34)" fill="#0d9488" stroke="#0f766e" stroke-width="3.2" />
      <ellipse class="chippy-feet" cx="44" cy="-34" rx="13" ry="26" transform="rotate(-18 44 -34)" fill="#0d9488" stroke="#0f766e" stroke-width="3.2" />`,
    face: `<ellipse cx="0" cy="-25" rx="5.5" ry="3.8" fill="#0f172a" />`,
  },
  bear: {
    back: "",
    ears: `
      <circle class="chippy-fur" cx="-31" cy="-60" r="15" fill="#5eead4" stroke="#0f766e" stroke-width="3.5" />
      <circle cx="-31" cy="-60" r="7.5" fill="#fda4af" opacity="0.75" />
      <circle class="chippy-fur" cx="31" cy="-60" r="15" fill="#5eead4" stroke="#0f766e" stroke-width="3.5" />
      <circle cx="31" cy="-60" r="7.5" fill="#fda4af" opacity="0.75" />`,
    face: `
      <ellipse class="chippy-belly" cx="0" cy="-21" rx="14" ry="10" fill="#ccfbf1" />
      <ellipse cx="0" cy="-25" rx="5" ry="3.5" fill="#0f172a" />`,
  },
  dino: {
    back: `<path class="chippy-fur" d="M 32 -2 Q 66 2 62 -20 Q 52 -16 36 -18 Z" fill="#5eead4" stroke="#0f766e" stroke-width="3" stroke-linejoin="round" />`,
    ears: `
      <path class="chippy-feet" d="M -22 -61 L -14 -82 L -4 -64 L 0 -86 L 8 -64 L 18 -80 L 24 -60 Z" fill="#0d9488" stroke="#0f766e" stroke-width="3" stroke-linejoin="round" />`,
    face: "",
  },
};

const CHIPPY_ART = `
  <g data-part="eggGroup">
    <ellipse cx="0" cy="-22" rx="38" ry="46" fill="#f0fdfa" stroke="#0f766e" stroke-width="3.5" />
    <circle cx="-14" cy="-34" r="9" fill="#5eead4" />
    <circle cx="16" cy="-16" r="11" fill="#99f6e4" />
    <circle cx="-8" cy="-4" r="6" fill="#38bdf8" opacity="0.6" />
    <path data-part="eggCrack1" d="M -18 -26 L -4 -18 L 6 -28 L 16 -20" fill="none" stroke="#0f172a" stroke-width="3" opacity="0" stroke-linecap="round" />
    <path data-part="eggCrack2" d="M -24 -12 L -10 -4 L 2 -14 L 18 -6 L 26 -14" fill="none" stroke="#0f172a" stroke-width="3.5" opacity="0" stroke-linecap="round" />
  </g>

  <g data-part="creatureGroup" style="display:none;">
    <g data-part="speciesBack"></g>
    <g data-part="wingsGroup" opacity="0">
      <path d="M -30 -32 Q -78 -62 -68 -18 Q -50 -6 -28 -16 Z" fill="#fefce8" stroke="#ca8a04" stroke-width="2.5" />
      <path d="M 30 -32 Q 78 -62 68 -18 Q 50 -6 28 -16 Z" fill="#fefce8" stroke="#ca8a04" stroke-width="2.5" />
    </g>
    <g data-part="earsGroup">${SPECIES_ART.bunny.ears}</g>
    <ellipse class="chippy-feet" cx="-18" cy="14" rx="14" ry="8" fill="#0d9488" stroke="#0f766e" stroke-width="3" />
    <ellipse class="chippy-feet" cx="18" cy="14" rx="14" ry="8" fill="#0d9488" stroke="#0f766e" stroke-width="3" />
    <ellipse class="chippy-fur" cx="0" cy="-24" rx="44" ry="42" fill="#5eead4" stroke="#0f766e" stroke-width="3.5" />
    <ellipse class="chippy-belly" cx="0" cy="-14" rx="28" ry="24" fill="#ccfbf1" />
    <ellipse data-part="spicyFlush" cx="0" cy="-24" rx="43" ry="41" fill="#ef4444" opacity="0" />
    <ellipse data-part="coldTint" cx="0" cy="-24" rx="43" ry="41" fill="#38bdf8" opacity="0" />
    <g data-part="chillBand" opacity="0">
      <rect x="-38" y="-54" width="76" height="10" rx="5" fill="#f97316" stroke="#9a3412" stroke-width="2" />
    </g>
    <ellipse data-part="angelHalo" cx="0" cy="-106" rx="20" ry="6" fill="none" stroke="#facc15" stroke-width="4" opacity="0" />
    <g data-part="speciesFace"></g>
    <g data-part="eyesOpen">
      <ellipse cx="-16" cy="-32" rx="6" ry="8" fill="#0f172a" />
      <ellipse cx="16" cy="-32" rx="6" ry="8" fill="#0f172a" />
      <circle cx="-18" cy="-35" r="2.5" fill="#ffffff" />
      <circle cx="14" cy="-35" r="2.5" fill="#ffffff" />
    </g>
    <g data-part="eyesHappy" opacity="0" fill="none" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round">
      <path d="M -23 -31 Q -16 -40 -9 -31" />
      <path d="M 9 -31 Q 16 -40 23 -31" />
    </g>
    <g data-part="eyesGiggle" opacity="0" fill="none" stroke="#0f172a" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M -23 -37 L -11 -31 L -23 -25" />
      <path d="M 23 -37 L 11 -31 L 23 -25" />
    </g>
    <g data-part="eyesShock" opacity="0">
      <circle cx="-16" cy="-32" r="9.5" fill="#ffffff" stroke="#0f172a" stroke-width="2.6" />
      <circle cx="16" cy="-32" r="9.5" fill="#ffffff" stroke="#0f172a" stroke-width="2.6" />
      <circle cx="-16" cy="-32" r="3.4" fill="#0f172a" />
      <circle cx="16" cy="-32" r="3.4" fill="#0f172a" />
    </g>
    <g data-part="eyesSleep" opacity="0" fill="none" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round">
      <line x1="-22" y1="-31" x2="-10" y2="-31" />
      <line x1="10" y1="-31" x2="22" y2="-31" />
    </g>
    <ellipse data-part="blushL" cx="-26" cy="-22" rx="7" ry="4" fill="#fb7185" opacity="0.55" />
    <ellipse data-part="blushR" cx="26" cy="-22" rx="7" ry="4" fill="#fb7185" opacity="0.55" />
    <path data-part="mouthPath" d="M -8 -20 Q 0 -12 8 -20" fill="none" stroke="#0f172a" stroke-width="3" stroke-linecap="round" />
    <g data-part="mouthLaugh" opacity="0">
      <path d="M -11 -21 Q 0 -19 11 -21 Q 10 -6 0 -6 Q -10 -6 -11 -21 Z" fill="#f43f5e" stroke="#0f172a" stroke-width="2.6" stroke-linejoin="round" />
      <ellipse cx="0" cy="-10" rx="5.5" ry="3" fill="#fda4af" />
    </g>
    <ellipse data-part="mouthOpen" cx="0" cy="-14" rx="7.5" ry="9.5" fill="#ef4444" stroke="#0f172a" stroke-width="2.6" opacity="0" />
    <path data-part="mouthSour" d="M -11 -16 L -5 -20 L 0 -14 L 5 -20 L 11 -16" fill="none" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" opacity="0" />
    <ellipse class="chippy-fur" cx="-44" cy="-16" rx="10" ry="16" transform="rotate(24 -44 -16)" fill="#5eead4" stroke="#0f766e" stroke-width="3" />
    <ellipse class="chippy-fur" cx="44" cy="-16" rx="10" ry="16" transform="rotate(-24 44 -16)" fill="#5eead4" stroke="#0f766e" stroke-width="3" />
    <g data-part="wearNeck"></g>
    <g data-part="wearFace"></g>
    <g data-part="wearHead"></g>
    <g data-part="petHand" opacity="0">
      <g data-part="petHandMove">
        <rect data-part="petHandCuff" x="-14" y="-114" width="28" height="14" rx="6" fill="#0ea5e9" stroke="#0f172a" stroke-width="2.5" />
        <path d="M -15 -102 Q -22 -96 -21 -83 Q -20 -73 -13 -73 Q -9 -73 -8 -81 L -8 -74 Q -8 -68 -2 -68 Q 3 -68 4 -75 L 4 -74 Q 4 -69 10 -69 Q 15 -69 15 -77 L 15 -84 Q 21 -82 22 -88 Q 23 -95 14 -102 Z" fill="#fed7aa" stroke="#9a3412" stroke-width="2.6" stroke-linejoin="round" />
        <path d="M -12 -85 L -12 -77 M -3 -84 L -3 -73 M 6 -84 L 6 -74" stroke="#c2410c" stroke-width="2" stroke-linecap="round" opacity="0.55" />
      </g>
    </g>
    <text data-part="sickMark" x="34" y="-66" font-size="22" opacity="0">🤒</text>
    <text data-part="dizzyMark" x="0" y="-108" text-anchor="middle" font-size="22" opacity="0">💫</text>
    <text data-part="reactionMark" x="0" y="-108" text-anchor="middle" font-size="24" opacity="0"></text>
  </g>
`;

const partOf = (root, name) => (root || document).querySelector(`[data-part="${name}"]`);
const setPartOpacity = (root, name, on) => {
  const n = partOf(root, name);
  if (n) n.setAttribute("opacity", on ? "1" : "0");
};

// Badan membesar di tiap tahap. lift menjaga telapak kaki dewasa tetap di lantai
const BODY_SIZE = { baby: { scale: 0.72, lift: 0 }, teen: { scale: 0.92, lift: 0 }, adult: { scale: 1.3, lift: -5.5 } };
const renderCache = new WeakMap();

function applyBodyColor(root, colorId) {
  if (typeof BODY_COLORS === "undefined") return;
  const c = BODY_COLORS[colorId] || BODY_COLORS.mint;
  (root || document).querySelectorAll(".chippy-fur").forEach((n) => {
    n.setAttribute("fill", c.body);
    n.setAttribute("stroke", c.stroke);
  });
  (root || document).querySelectorAll(".chippy-belly").forEach((n) => n.setAttribute("fill", c.belly));
  (root || document).querySelectorAll(".chippy-feet").forEach((n) => {
    n.setAttribute("fill", c.feet);
    n.setAttribute("stroke", c.stroke);
  });
}

// Bentuk badan: spesies, tahap umur, evolusi, warna, aksesori, tanda sakit (mendukung banyak peliharaan di 1 layar)
function paintChippy(state, root = document) {
  const scope = root || document;
  let cache = renderCache.get(scope);
  if (!cache) { cache = { wear: {}, color: "", species: "" }; renderCache.set(scope, cache); }

  const isEgg = state.stage === "egg";
  partOf(scope, "eggGroup").style.display = isEgg ? "" : "none";
  partOf(scope, "creatureGroup").style.display = isEgg ? "none" : "";
  if (isEgg) {
    setPartOpacity(scope, "eggCrack1", state.eggProgress >= 35);
    setPartOpacity(scope, "eggCrack2", state.eggProgress >= 70);
    return;
  }

  const sp = SPECIES_ART[state.species] ? state.species : "bunny";
  let needRecolor = false;
  if (cache.species !== sp) {
    cache.species = sp;
    const art = SPECIES_ART[sp];
    partOf(scope, "speciesBack").innerHTML = art.back;
    partOf(scope, "earsGroup").innerHTML = art.ears;
    partOf(scope, "speciesFace").innerHTML = art.face;
    needRecolor = true;
  }

  const colorId = state.shop?.color || "mint";
  if (needRecolor || cache.color !== colorId) {
    cache.color = colorId;
    applyBodyColor(scope, colorId);
    if (scope === document || scope.id === "petBodyAnim") {
      const peek = document.getElementById("housePeek");
      if (peek) applyBodyColor(peek, colorId);
    }
  }

  const { scale, lift } = BODY_SIZE[state.stage] || BODY_SIZE.baby;
  partOf(scope, "creatureGroup").setAttribute("transform", `translate(0, ${lift}) scale(${scale})`);
  partOf(scope, "earsGroup").setAttribute("opacity", state.stage === "baby" && sp === "bunny" ? "0.45" : "1");
  const adult = state.stage === "adult";
  // Halo dan bando bawaan disembunyikan saat memakai topi agar tidak bertumpuk
  const bareHead = adult && !state.shop?.equipped?.head;
  setPartOpacity(scope, "wingsGroup", adult && state.evolutionPath === "angel");
  setPartOpacity(scope, "angelHalo", bareHead && state.evolutionPath === "angel");
  setPartOpacity(scope, "chillBand", bareHead && state.evolutionPath === "chill");
  setPartOpacity(scope, "sickMark", state.isSick);

  [["head", "wearHead"], ["face", "wearFace"], ["neck", "wearNeck"]].forEach(([slot, part]) => {
    const item = state.shop?.equipped?.[slot] || "";
    if (cache.wear[slot] === item) return;
    cache.wear[slot] = item;
    const node = partOf(scope, part);
    if (node) node.innerHTML = (typeof ACCESSORY_ART !== "undefined" && ACCESSORY_ART[item]) || "";
  });
}

const REACTION_MARKS = { spicy: "🥵", sour: "😖", cold: "🥶", splash: "🫧", dizzy: "💫" };

function paintFace({ sleeping, happy, sad, giggle = false, petting = false, reaction = null }, root = document) {
  const scope = root || document;
  const rx = sleeping ? null : reaction;
  const spicy = rx === "spicy";
  const sour = rx === "sour";
  const cold = rx === "cold";
  const splash = rx === "splash";
  const dizzy = rx === "dizzy";
  const laughing = !sleeping && !spicy && !sour && !cold && !dizzy && (giggle || petting || splash);

  setPartOpacity(scope, "eyesSleep", sleeping);
  setPartOpacity(scope, "eyesShock", spicy || cold);
  setPartOpacity(scope, "eyesGiggle", !sleeping && !spicy && !cold && (giggle || sour || splash || dizzy));
  setPartOpacity(scope, "eyesHappy", !sleeping && !spicy && !cold && !sour && !splash && !dizzy && !giggle && happy);
  setPartOpacity(scope, "eyesOpen", !sleeping && !spicy && !cold && !sour && !splash && !dizzy && !giggle && !happy);

  setPartOpacity(scope, "mouthOpen", spicy);
  setPartOpacity(scope, "mouthSour", sour || cold || dizzy);
  setPartOpacity(scope, "mouthLaugh", laughing);
  setPartOpacity(scope, "mouthPath", !spicy && !sour && !cold && !dizzy && !laughing);
  const mouth = partOf(scope, "mouthPath");
  if (mouth) mouth.setAttribute("d", sad ? "M -8 -14 Q 0 -22 8 -14" : "M -8 -20 Q 0 -12 8 -20");

  const flush = partOf(scope, "spicyFlush");
  if (flush) flush.setAttribute("opacity", spicy ? "0.38" : "0");
  const chill = partOf(scope, "coldTint");
  if (chill) chill.setAttribute("opacity", cold ? "0.32" : "0");
  const mark = partOf(scope, "reactionMark");
  if (mark) {
    mark.textContent = REACTION_MARKS[rx] || "";
    mark.setAttribute("opacity", rx ? "1" : "0");
  }

  ["blushL", "blushR"].forEach((part) => {
    const b = partOf(scope, part);
    if (!b) return;
    const rosy = laughing || spicy;
    b.setAttribute("opacity", rosy ? "0.95" : "0.55");
    b.setAttribute("rx", rosy ? "9.5" : "7");
    b.setAttribute("ry", rosy ? "5.5" : "4");
  });
}

function speciesPreviewSvg(speciesId, colorId = "mint") {
  const sp = SPECIES_ART[speciesId] || SPECIES_ART.bunny;
  const c = (typeof BODY_COLORS !== "undefined" && BODY_COLORS[colorId]) || { body: "#5eead4", belly: "#ccfbf1", feet: "#0d9488", stroke: "#0f766e" };
  const colorize = (s) => s
    .replace(/#5eead4/g, c.body)
    .replace(/#ccfbf1/g, c.belly)
    .replace(/#0d9488/g, c.feet)
    .replace(/#0f766e/g, c.stroke);
  return `<svg viewBox="-64 -96 128 118" aria-hidden="true">
    ${colorize(sp.back)}
    ${colorize(sp.ears)}
    <ellipse cx="-18" cy="14" rx="14" ry="8" fill="${c.feet}" stroke="${c.stroke}" stroke-width="3" />
    <ellipse cx="18" cy="14" rx="14" ry="8" fill="${c.feet}" stroke="${c.stroke}" stroke-width="3" />
    <ellipse cx="0" cy="-24" rx="44" ry="42" fill="${c.body}" stroke="${c.stroke}" stroke-width="3.5" />
    <ellipse cx="0" cy="-14" rx="28" ry="24" fill="${c.belly}" />
    ${colorize(sp.face)}
    <ellipse cx="-16" cy="-32" rx="6" ry="8" fill="#0f172a" />
    <ellipse cx="16" cy="-32" rx="6" ry="8" fill="#0f172a" />
    <circle cx="-18" cy="-35" r="2.5" fill="#ffffff" />
    <circle cx="14" cy="-35" r="2.5" fill="#ffffff" />
    <ellipse cx="-26" cy="-22" rx="7" ry="4" fill="#fb7185" opacity="0.55" />
    <ellipse cx="26" cy="-22" rx="7" ry="4" fill="#fb7185" opacity="0.55" />
    <path d="M -8 -20 Q 0 -12 8 -20" fill="none" stroke="#0f172a" stroke-width="3" stroke-linecap="round" />
  </svg>`;
}

// Satu kebutuhan paling penting saat ini, dari yang paling mendesak. null = Chippy baik-baik saja.
function chippyNeed(state) {
  if (!state || state.daycare?.active) return null;
  const { hunger, happiness, cleanliness, energy } = state.stats;
  if (state.stage === "egg") return { action: "warm", icon: "👆", text: "Ketuk telurnya!" };
  if (state.isSleeping) return energy >= 95 ? { action: "sleep", icon: "☀️", text: "Aku sudah segar!" } : null;
  if (state.isSick) return { action: "heal", icon: "💊", text: "Aku sakit, minta obat!" };
  if (hunger < 40) return { action: "feed", icon: "🍎", text: "Aku lapar!" };
  if (state.poopCount > 0) return { action: "clean", icon: "🧼", text: "Ada kotoran!" };
  if (cleanliness < 40) return { action: "clean", icon: "🧼", text: "Aku mau mandi!" };
  if (energy < 25) return { action: "sleep", icon: "🌙", text: "Aku mengantuk!" };
  if (happiness < 45) return { action: "play", icon: "⚽", text: "Ayo main!" };
  if (state.callActive) return { action: "stroke", icon: "❤️", text: "Elus aku, ya!" };
  return null;
}

// Tombol perawatan sekaligus meter: anak cukup menekan yang isinya tinggal sedikit
const CARE_BUTTONS = [
  { act: "feed", icon: "🍎", label: "Makan", stat: "hunger" },
  { act: "clean", icon: "🧼", label: "Mandi", stat: "cleanliness" },
  { act: "play", icon: "⚽", label: "Main", stat: "happiness" },
  { act: "sleep", icon: "🌙", label: "Tidur", stat: "energy" },
  { act: "heal", icon: "💊", label: "Obat" },
];

function createCareBar(root, onAction) {
  root.classList.add("care-bar");
  const buttons = CARE_BUTTONS.map((def) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `care-btn ${def.act}`;
    btn.dataset.act = def.act;
    btn.innerHTML = `<span class="care-icon">${def.icon}</span><span class="care-label">${def.label}</span>`
      + (def.stat ? '<span class="care-meter"><i></i></span>' : '<span class="care-note"></span>');
    btn.addEventListener("click", () => onAction(def.act));
    root.appendChild(btn);
    return { ...def, btn };
  });
  const egg = document.createElement("button");
  egg.type = "button";
  egg.className = "care-btn warm";
  egg.innerHTML = '<span class="care-icon">🥚</span><span class="care-label">Hangatkan telur</span><span class="care-meter"><i></i></span>';
  egg.addEventListener("click", () => onAction("warm"));
  root.appendChild(egg);

  return {
    update(state) {
      const need = chippyNeed(state);
      const isEgg = state.stage === "egg";
      const away = Boolean(state.daycare?.active);
      egg.hidden = !isEgg;
      egg.disabled = away;
      egg.querySelector("i").style.width = `${state.eggProgress}%`;
      for (const { act, stat, btn } of buttons) {
        btn.hidden = isEgg;
        btn.classList.toggle("needed", need?.action === act);
        btn.disabled = away || (state.isSleeping && act !== "sleep") || (act === "heal" && !state.isSick);
        if (stat) {
          const v = state.stats[stat];
          btn.querySelector("i").style.width = `${v}%`;
          btn.classList.toggle("low", v < 40);
          btn.title = `${v}%`;
        } else {
          btn.querySelector(".care-note").textContent = state.isSick ? "Sakit!" : "Sehat";
        }
        if (act === "sleep") {
          btn.querySelector(".care-icon").textContent = state.isSleeping ? "☀️" : "🌙";
          btn.querySelector(".care-label").textContent = state.isSleeping ? "Bangun" : "Tidur";
        }
      }
    },
  };
}
