// Daftar barang toko. Harga dan efek hanya ditentukan di sini (server).
// Gambar aksesori dan warna tema ada di public/shop.js dengan id yang sama.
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

function createShopState() {
  return { owned: ["sunny", "mint"], equipped: { head: null, face: null, neck: null }, theme: "sunny", color: "mint" };
}

// Membuang id yang tidak dikenal atau tidak dimiliki dari file save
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

module.exports = { CATALOG, findItem, createShopState, normalizeShop };
