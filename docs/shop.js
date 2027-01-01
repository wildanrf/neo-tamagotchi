// Komponen toko bersama untuk layar laptop dan HP.
// Aksesori digambar dalam koordinat tubuh Chippy (mata di x ±16, y -32; puncak kepala y -66).
const ACCESSORY_ART = {
  "party-hat": `<path d="M -17 -58 L 0 -104 L 17 -58 Q 0 -51 -17 -58 Z" fill="#a855f7" stroke="#6b21a8" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M -11 -73 L 7 -84 M -15 -62 L 12 -72" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>
    <circle cx="0" cy="-105" r="6" fill="#f43f5e" stroke="#9f1239" stroke-width="2"/>`,
  beanie: `<path d="M -31 -53 Q -29 -87 0 -87 Q 29 -87 31 -53 Z" fill="#3b82f6" stroke="#1e3a8a" stroke-width="2.5"/>
    <rect x="-35" y="-59" width="70" height="12" rx="6" fill="#dbeafe" stroke="#1e3a8a" stroke-width="2.5"/>
    <circle cx="0" cy="-90" r="8" fill="#dbeafe" stroke="#1e3a8a" stroke-width="2.5"/>`,
  crown: `<path d="M -23 -54 L -27 -86 L -12 -71 L 0 -93 L 12 -71 L 27 -86 L 23 -54 Q 0 -47 -23 -54 Z" fill="#facc15" stroke="#a16207" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="0" cy="-64" r="4.5" fill="#ef4444"/><circle cx="-14" cy="-62" r="3.2" fill="#3b82f6"/><circle cx="14" cy="-62" r="3.2" fill="#22c55e"/>`,
  "round-glasses": `<g fill="#ffffff" fill-opacity="0.25" stroke="#7c2d12" stroke-width="3">
    <circle cx="-16" cy="-32" r="12.5"/><circle cx="16" cy="-32" r="12.5"/></g>
    <path d="M -3.5 -33 Q 0 -37 3.5 -33 M -28.5 -33 L -41 -37 M 28.5 -33 L 41 -37" fill="none" stroke="#7c2d12" stroke-width="3"/>`,
  sunglasses: `<path d="M -31 -41 L -2 -41 Q -2 -20 -16 -20 Q -29 -20 -31 -41 Z M 31 -41 L 2 -41 Q 2 -20 16 -20 Q 29 -20 31 -41 Z" fill="#0f172a" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
    <path d="M -42 -40 L 42 -40" stroke="#0f172a" stroke-width="4"/>
    <path d="M -25 -36 L -18 -27 M 8 -36 L 15 -27" stroke="#94a3b8" stroke-width="3" stroke-linecap="round"/>`,
  bow: `<path d="M 0 -1 L -19 -11 Q -23 -1 -19 9 Z M 0 -1 L 19 -11 Q 23 -1 19 9 Z" fill="#ef4444" stroke="#991b1b" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="0" cy="-1" r="5" fill="#fca5a5" stroke="#991b1b" stroke-width="2.5"/>`,
  scarf: `<path d="M 16 -2 L 30 -5 L 34 20 L 20 22 Z" fill="#ea580c" stroke="#7c2d12" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M -42 -14 Q 0 9 42 -14 L 40 -3 Q 0 20 -40 -3 Z" fill="#f97316" stroke="#7c2d12" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M -24 -5 L -26 6 M -6 0 L -6 11 M 12 -1 L 14 10" stroke="#fed7aa" stroke-width="4"/>`,
};

const ROOM_THEMES = {
  sunny: {
    wall: ["#fef9c3", "#fde68a"], floor: ["#eab308", "#ca8a04"], sky: ["#38bdf8", "#bae6fd"],
    stripe: "#f59e0b", base: "#d97706", plank: "#a16207", rug: ["#fef3c7", "#f59e0b"], night: false, decor: "",
  },
  ocean: {
    wall: ["#a5f3fc", "#38bdf8"], floor: ["#fde68a", "#d6b25e"], sky: ["#0ea5e9", "#0c4a6e"],
    stripe: "#ffffff", base: "#0e7490", plank: "#a16207", rug: ["#ccfbf1", "#0d9488"], night: false,
    decor: `<g fill="none" stroke="#ffffff" stroke-width="3" opacity="0.8">
        <circle cx="180" cy="70" r="9"/><circle cx="194" cy="42" r="5"/><circle cx="455" cy="190" r="11"/><circle cx="474" cy="160" r="6"/><circle cx="700" cy="150" r="8"/><circle cx="30" cy="180" r="7"/></g>
      <g stroke="#9a3412" stroke-width="2.5"><path d="M 478 62 L 496 50 L 496 76 Z" fill="#fb923c"/><ellipse cx="460" cy="62" rx="23" ry="14" fill="#fb923c"/><circle cx="449" cy="59" r="3" fill="#0f172a" stroke="none"/></g>
      <g stroke="#854d0e" stroke-width="2.5"><path d="M 672 50 L 656 40 L 656 62 Z" fill="#fde047"/><ellipse cx="689" cy="51" rx="21" ry="12" fill="#fde047"/><circle cx="699" cy="48" r="3" fill="#0f172a" stroke="none"/></g>
      <g fill="none" stroke="#15803d" stroke-width="8" stroke-linecap="round"><path d="M 172 284 Q 156 258 172 234 Q 186 212 174 196"/><path d="M 192 284 Q 206 262 194 242"/><path d="M 448 284 Q 434 262 448 240 Q 460 224 450 212"/></g>`,
  },
  sakura: {
    wall: ["#fff1f2", "#fbcfe8"], floor: ["#d6a77a", "#a97142"], sky: ["#7dd3fc", "#fce7f3"],
    stripe: "#ec4899", base: "#9d5c3c", plank: "#7c4a2d", rug: ["#dcfce7", "#65a30d"], night: false,
    decor: `<path d="M 0 26 Q 80 24 132 50 T 202 62 M 84 32 Q 104 14 136 14" fill="none" stroke="#78350f" stroke-width="7" stroke-linecap="round"/>
      <g fill="#f472b6" stroke="#db2777" stroke-width="1.5"><circle cx="34" cy="20" r="10"/><circle cx="66" cy="38" r="9"/><circle cx="100" cy="24" r="10"/><circle cx="138" cy="14" r="9"/><circle cx="128" cy="54" r="10"/><circle cx="164" cy="50" r="8"/><circle cx="198" cy="62" r="9"/></g>
      <g fill="#f9a8d4"><ellipse cx="180" cy="130" rx="7" ry="4" transform="rotate(30 180 130)"/><ellipse cx="450" cy="190" rx="7" ry="4" transform="rotate(-25 450 190)"/><ellipse cx="175" cy="225" rx="7" ry="4"/><ellipse cx="690" cy="160" rx="7" ry="4" transform="rotate(40 690 160)"/><ellipse cx="470" cy="250" rx="7" ry="4" transform="rotate(15 470 250)"/></g>
      <g stroke="#991b1b" stroke-width="2.5"><path d="M 455 0 L 455 34 M 695 0 L 695 24"/><ellipse cx="455" cy="56" rx="20" ry="23" fill="#ef4444"/><ellipse cx="695" cy="46" rx="20" ry="23" fill="#ef4444"/><path d="M 446 35 H 464 M 446 78 H 464 M 686 25 H 704 M 686 68 H 704" stroke="#facc15" stroke-width="5"/></g>`,
  },
  space: {
    wall: ["#1e1b4b", "#4338ca"], floor: ["#94a3b8", "#475569"], sky: ["#020617", "#312e81"],
    stripe: "#818cf8", base: "#334155", plank: "#1e293b", rug: ["#c7d2fe", "#6366f1"], night: true,
    decor: `<g fill="#fef9c3"><circle cx="30" cy="40" r="2.5"/><circle cx="90" cy="30" r="2"/><circle cx="180" cy="80" r="2.5"/><circle cx="170" cy="190" r="2"/><circle cx="195" cy="240" r="2.5"/><circle cx="440" cy="150" r="2.5"/><circle cx="480" cy="220" r="2"/><circle cx="560" cy="36" r="2.5"/><circle cx="620" cy="60" r="2"/><circle cx="735" cy="130" r="2.5"/><circle cx="25" cy="200" r="2"/><circle cx="530" cy="180" r="2.5"/></g>
      <circle cx="458" cy="62" r="22" fill="#fb923c" stroke="#9a3412" stroke-width="2.5"/><ellipse cx="458" cy="62" rx="37" ry="9" transform="rotate(-18 458 62)" fill="none" stroke="#fde68a" stroke-width="5"/>
      <g transform="translate(696 74) rotate(28)" stroke="#334155" stroke-width="2.5"><path d="M -12 14 L -24 30 L -10 26 Z M 12 14 L 24 30 L 10 26 Z" fill="#ef4444"/><path d="M -6 28 L 0 46 L 6 28 Z" fill="#facc15" stroke="none"/><path d="M 0 -42 Q 18 -18 12 28 L -12 28 Q -18 -18 0 -42 Z" fill="#f1f5f9"/><circle cx="0" cy="-8" r="7" fill="#38bdf8"/></g>`,
  },
};

const BODY_COLORS = {
  mint: { body: "#5eead4", belly: "#ccfbf1", feet: "#0d9488", stroke: "#0f766e" },
  sky: { body: "#7dd3fc", belly: "#e0f2fe", feet: "#0284c7", stroke: "#0369a1" },
  "lemon-coat": { body: "#fde047", belly: "#fef9c3", feet: "#eab308", stroke: "#a16207" },
  peach: { body: "#fdba74", belly: "#ffedd5", feet: "#ea580c", stroke: "#9a3412" },
  lavender: { body: "#d8b4fe", belly: "#f3e8ff", feet: "#9333ea", stroke: "#6b21a8" },
  berry: { body: "#f9a8d4", belly: "#fce7f3", feet: "#db2777", stroke: "#9d174d" },
};

const STAT_LABELS = { hunger: "Kenyang", happiness: "Bahagia", cleanliness: "Bersih", energy: "Energi" };
const ACCESSORY_VIEWBOX = { head: "-46 -116 92 74", face: "-46 -62 92 60", neck: "-46 -26 92 60" };

function colorPreview(id) {
  const c = BODY_COLORS[id] || BODY_COLORS.mint;
  return `<svg viewBox="-52 -66 104 82" aria-hidden="true">
    <ellipse cx="-18" cy="-48" rx="9" ry="18" transform="rotate(-14 -18 -48)" fill="${c.body}" stroke="${c.stroke}" stroke-width="3"/>
    <ellipse cx="18" cy="-48" rx="9" ry="18" transform="rotate(14 18 -48)" fill="${c.body}" stroke="${c.stroke}" stroke-width="3"/>
    <ellipse cx="0" cy="-16" rx="34" ry="30" fill="${c.body}" stroke="${c.stroke}" stroke-width="3"/>
    <ellipse cx="0" cy="-9" rx="20" ry="16" fill="${c.belly}"/>
    <circle cx="-11" cy="-21" r="4" fill="#0f172a"/><circle cx="11" cy="-21" r="4" fill="#0f172a"/>
    <path d="M -6 -12 Q 0 -6 6 -12" fill="none" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round"/></svg>`;
}

function themePreview(id) {
  const t = ROOM_THEMES[id];
  return `<svg viewBox="0 0 760 390" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="760" height="290" fill="${t.wall[1]}"/><rect y="290" width="760" height="100" fill="${t.floor[0]}"/>
    <rect y="282" width="760" height="14" fill="${t.base}"/><rect x="215" y="42" width="190" height="146" rx="10" fill="${t.sky[0]}" stroke="#b45309" stroke-width="8"/>
    ${t.decor}<ellipse cx="380" cy="345" rx="175" ry="30" fill="${t.rug[0]}" stroke="${t.rug[1]}" stroke-width="5"/></svg>`;
}

function createShop(socket) {
  const dialog = document.createElement("dialog");
  dialog.className = "shop-dialog";
  dialog.setAttribute("aria-label", "Toko Chippy");
  dialog.innerHTML = `<div class="shop-head"><div class="shop-head-row"><h2>🛍️ Toko</h2><span class="shop-coins"></span>
    <button class="shop-close" type="button">Tutup</button></div><p class="shop-msg" role="status"></p></div><div class="shop-body"></div>`;
  document.body.appendChild(dialog);
  const q = (s) => dialog.querySelector(s);
  const cards = new Map();
  let pet = null;
  let msgTimer = null;

  function say(text) {
    q(".shop-msg").textContent = text;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => { q(".shop-msg").textContent = ""; }, 3500);
  }

  const isWorn = (item) => (
    item.type === "theme" ? pet.shop.theme === item.id
    : item.type === "color" ? (pet.shop.color || "mint") === item.id
    : pet.shop.equipped[item.slot] === item.id
  );

  function refresh() {
    if (!pet?.shop) return;
    q(".shop-coins").textContent = `🪙 ${pet.coins}`;
    for (const { item, el, btn } of cards.values()) {
      const owned = pet.shop.owned.includes(item.id);
      const worn = owned && isWorn(item);
      const missing = item.price - pet.coins;
      const lockedWorn = worn && (item.type === "theme" || item.type === "color");
      el.classList.toggle("worn", worn);
      btn.classList.toggle("wear", owned);
      if (owned) {
        btn.textContent = worn ? (lockedWorn ? "Dipakai" : "Lepas") : "Pakai";
        btn.disabled = lockedWorn;
      } else {
        btn.textContent = missing > 0 ? `Kurang ${missing} 🪙` : `Beli 🪙 ${item.price}`;
        btn.disabled = missing > 0;
      }
    }
  }

  function build(catalog) {
    const body = q(".shop-body");
    body.innerHTML = "";
    cards.clear();
    for (const [type, title] of [["snack", "Camilan"], ["color", "Warna Chippy"], ["accessory", "Aksesori"], ["theme", "Tema kamar"]]) {
      const section = document.createElement("section");
      section.className = "shop-section";
      section.innerHTML = `<h3>${title}</h3><div class="shop-grid"></div>`;
      for (const item of catalog.filter((i) => i.type === type)) {
        const el = document.createElement("div");
        el.className = "shop-item";
        const art = type === "snack" ? item.icon
          : type === "color" ? colorPreview(item.id)
          : type === "theme" ? themePreview(item.id)
          : `<svg viewBox="${ACCESSORY_VIEWBOX[item.slot]}" aria-hidden="true">${ACCESSORY_ART[item.id]}</svg>`;
        const note = type === "snack"
          ? Object.entries(item.effects).map(([k, v]) => `${STAT_LABELS[k]} +${v}`).join(", ")
          : type === "accessory" ? { head: "Kepala", face: "Wajah", neck: "Leher" }[item.slot] : "";
        el.innerHTML = `<div class="shop-art">${art}</div><div class="shop-name">${item.name}</div><div class="shop-note">${note}</div>`;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "shop-btn";
        btn.dataset.item = item.id;
        btn.addEventListener("click", () => {
          socket.emit(pet.shop.owned.includes(item.id) ? "shopWear" : "shopBuy", { id: item.id });
        });
        el.appendChild(btn);
        section.querySelector(".shop-grid").appendChild(el);
        cards.set(item.id, { item, el, btn });
      }
      body.appendChild(section);
    }
    refresh();
  }

  q(".shop-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  socket.on("shopCatalog", build);
  socket.on("petState", (s) => { pet = s; refresh(); });
  socket.on("petEvent", (ev) => { if (ev.type === "shop" || ev.type === "notice") say(ev.text); });
  socket.on("mgState", (s) => { if (s?.active && dialog.open) dialog.close(); });

  return {
    open: () => { if (!dialog.open) dialog.showModal(); },
    close: () => { if (dialog.open) dialog.close(); },
  };
}
