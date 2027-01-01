const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createLocalSocket } = require("../docs/local-engine");
const { wait } = require("./helper");

function memStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test("PWA mandiri: menetas, elus giggle, camilan lucu, ganti warna, sandbox, dan export/import", async (t) => {
  const storage = memStorage();
  const sock = createLocalSocket({ storage });
  t.after(() => sock.destroy());

  let state = null;
  const events = [];
  sock.on("petState", (s) => { state = s; });
  sock.on("petEvent", (e) => events.push(e));
  sock.emit("registerHost");

  assert.equal(state.stage, "egg");
  // Tetaskan telur
  for (let i = 0; i < 8; i++) { sock.emit("petAction", { action: "feed" }); await wait(190); }
  assert.equal(state.stage, "baby");

  // Elus 5x memicu giggle & menyelesaikan misi solo
  for (let i = 0; i < 5; i++) { sock.emit("petStroke"); await wait(230); }
  const petted = events.filter((e) => e.type === "petted");
  assert.equal(petted[4].giggle, true);
  assert.equal(state.solo.missions.giggleOnce.done, true);

  // Beli camilan bereaksi lucu (cabai)
  sock.emit("shopBuy", { id: "chili" });
  await wait(260);
  const spicyEv = events.find((e) => e.type === "feed" && e.reaction === "spicy");
  assert.ok(spicyEv);

  // Mode Main Bebas
  sock.emit("setSandboxMode", { enabled: true });
  assert.equal(state.sandboxMode, true);

  // Export & Import ke sesi baru
  const exported = sock.exportSave();
  const sock2 = createLocalSocket({ storage: memStorage() });
  t.after(() => sock2.destroy());
  let state2 = null;
  sock2.on("petState", (s) => { state2 = s; });
  sock2.importSave(exported);
  assert.equal(state2.stage, "baby");
  assert.equal(state2.sandboxMode, true);

  // Pastikan file manifest & ikon PWA valid
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "../docs/manifest.json"), "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.ok(fs.existsSync(path.join(__dirname, "../docs/sw.js")));
  assert.ok(fs.existsSync(path.join(__dirname, "../docs/icon-192.png")));
  assert.ok(fs.existsSync(path.join(__dirname, "../docs/icon-512.png")));
});
