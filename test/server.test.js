const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { fork } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
// Klien bawaan paket socket.io, jadi tidak perlu dependency tambahan
const { io } = require(path.join(ROOT, "node_modules/socket.io/client-dist/socket.io.js"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let nextPort = 4100 + Math.floor(Math.random() * 800);

function makeSave(over = {}) {
  return {
    petId: "chippy-1", name: "Chippy", stage: "adult", evolutionPath: "chill", eggProgress: 100,
    simAge: 5000, coins: 50, highScores: { catch: 99, bubble: 10 },
    callTimer: 9999, poopTimer: 9999, poopCount: 0, speedMode: "normal",
    ...over,
    stats: { hunger: 70, happiness: 70, cleanliness: 70, energy: 70, discipline: 70, ...(over.stats || {}) },
  };
}

// Menjalankan server asli di folder data sementara, tidak pernah menyentuh data/ milik pemain
async function boot(t, { save, files = {}, env = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "neo-tama-"));
  if (save) fs.writeFileSync(path.join(dir, "pet-state.json"), JSON.stringify(save));
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  const g = { dir, clients: [] };
  g.start = async () => {
    const port = nextPort++;
    g.url = `http://localhost:${port}`;
    g.proc = fork(path.join(ROOT, "server.js"), [], {
      execArgv: ["-r", path.join(__dirname, "shutdown-hook.js")],
      env: { ...process.env, PORT: String(port), NEO_DATA_DIR: dir, ...env },
      silent: true,
    });
    await new Promise((ok, fail) => {
      g.proc.stdout.on("data", (d) => String(d).includes("Controller HP") && ok());
      g.proc.once("exit", () => fail(new Error("server berhenti saat start")));
    });
  };
  g.stop = async (signal) => {
    g.clients.splice(0).forEach((c) => c.disconnect());
    if (g.proc.exitCode !== null || g.proc.signalCode) return;
    const done = new Promise((r) => g.proc.once("exit", r));
    if (signal) g.proc.send(signal); else g.proc.kill();
    await done;
  };
  g.read = () => JSON.parse(fs.readFileSync(path.join(dir, "pet-state.json"), "utf8"));
  g.client = async (role) => {
    const c = io(g.url, { transports: ["websocket"], forceNew: true });
    g.clients.push(c);
    c.events = [];
    c.on("petState", (s) => { c.state = s; });
    c.on("petEvent", (e) => c.events.push(e));
    await new Promise((r) => c.on("connect", r));
    if (role === "host") c.emit("registerHost");
    if (role === 1 || role === 2) c.emit("joinSlot", { slot: role, name: `P${role}`, clientId: `c${role}` });
    await wait(150);
    return c;
  };
  t.after(async () => {
    await g.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await g.start();
  return g;
}

test("obat menyembuhkan tanpa langsung kambuh", async (t) => {
  const g = await boot(t, { save: makeSave({ isSick: true, stats: { hunger: 2, cleanliness: 1 } }) });
  const host = await g.client("host");
  host.emit("petAction", { action: "heal" });
  await wait(2300);
  assert.equal(host.state.isSick, false);
});

test("telur baru mempertahankan koin dan rekor, dan hanya bisa dari laptop", async (t) => {
  const g = await boot(t, { save: makeSave() });
  const hp = await g.client(1);
  hp.emit("resetPet");
  await wait(200);
  assert.equal(hp.state.stage, "adult");
  const host = await g.client("host");
  host.emit("resetPet");
  await wait(200);
  assert.equal(host.state.stage, "egg");
  assert.equal(host.state.coins, 50);
  assert.equal(host.state.highScores.catch, 99);
  assert.equal(host.state.speedMode, "normal");
});

test("hadiah misi hanya sekali sehari walau misi di-reset", async (t) => {
  const g = await boot(t, { save: makeSave() });
  const host = await g.client("host");
  const a = await g.client(1);
  const b = await g.client(2);
  const round = async () => {
    a.emit("petAction", { action: "feed" });
    await wait(6200); // hindari bonus kombo agar koin murni dari misi
    b.emit("petAction", { action: "feed" });
    await wait(200);
    assert.equal(host.state.coop.missions.feedBoth.done, true);
    return host.state.coins;
  };
  assert.equal(await round(), 62);
  host.emit("resetMissions");
  await wait(6200);
  assert.equal(await round(), 62);
});

test("save rusak dipulihkan dari cadangan dan tidak ditimpa", async (t) => {
  const g = await boot(t, { files: { "pet-state.json": '{"petId":"chi', "pet-state.bak.json": JSON.stringify(makeSave()) } });
  const host = await g.client("host");
  assert.equal(host.state.coins, 50);
  assert.ok(fs.readdirSync(g.dir).some((f) => f.startsWith("pet-state.rusak-")));
});

test("mode Santai turun pelan", async (t) => {
  const g = await boot(t, { save: makeSave() });
  await g.client("host");
  await wait(3100);
  await g.client("host").then((h) => h.emit("renamePet", { name: "Tes" })); // memicu simpan
  await wait(200);
  const lost = 70 - g.read().stats.hunger;
  assert.ok(lost > 0 && lost < 0.05, `turun ${lost}`);
});

test("penitipan manual menjeda stat dan memblokir aksi", async (t) => {
  const g = await boot(t, { save: makeSave({ speedMode: "demo" }) });
  const host = await g.client("host");
  const hp = await g.client(1);
  hp.emit("setDaycare", { active: true });
  await wait(200);
  const before = g.read().stats;
  hp.emit("petAction", { action: "feed" });
  host.emit("startMinigame", { type: "bubble" });
  await wait(2300);
  assert.equal(host.state.daycare.active, true);
  assert.equal(hp.events.filter((e) => e.type === "mgStart").length, 0);
  host.emit("setDaycare", { active: false });
  await wait(100);
  const after = g.read();
  assert.equal(after.daycare.active, false);
  assert.ok(Math.abs(after.stats.hunger - before.hunger) <= 0.61, "stat berubah selama dititipkan");
});

test("auto-idle masuk saat tak ada layar dan keluar saat layar dibuka", async (t) => {
  const g = await boot(t, { save: makeSave(), env: { NEO_IDLE_MS: "1500" } });
  await wait(3200);
  assert.equal(g.read().daycare.reason, "idle");
  const host = await g.client("host");
  assert.equal(host.state.daycare.active, false);
});

test("penitipan manual tidak dijemput otomatis, juga setelah restart", async (t) => {
  const g = await boot(t, { save: makeSave() });
  const host = await g.client("host");
  host.emit("setDaycare", { active: true });
  await wait(200);
  await g.stop("SIGINT");
  await g.start();
  const again = await g.client("host");
  assert.equal(again.state.daycare.active, true);
  assert.equal(again.state.daycare.reason, "manual");
});

test("menutup server menyimpan progres dan lastSavedAt", async (t) => {
  const g = await boot(t, { save: makeSave() });
  await g.client("host");
  await wait(1200);
  assert.equal(g.read().lastSavedAt, undefined); // belum waktunya simpan berkala
  await g.stop("SIGINT");
  assert.equal(g.proc.exitCode, 0);
  assert.ok(Date.now() - g.read().lastSavedAt < 3000);
});

const HOUR = 3600000;
for (const [label, over, expected] of [
  ["Aman: stat utuh", { offlinePolicy: "safe" }, 70],
  ["Ringan 2 jam: turun perlahan", { offlinePolicy: "light", lastSavedAt: Date.now() - 2 * HOUR }, 60],
  ["Ringan 3 hari: berhenti di 35", { offlinePolicy: "light" }, 35],
  ["Ringan saat dititipkan: stat utuh", { offlinePolicy: "light", daycare: { active: true, reason: "manual", since: 1 } }, 70],
  ["Ringan di bawah 2 menit: diabaikan", { offlinePolicy: "light", lastSavedAt: Date.now() - 30000 }, 70],
]) {
  test(`laptop mati, ${label}`, async (t) => {
    const g = await boot(t, { save: makeSave({ lastSavedAt: Date.now() - 72 * HOUR, ...over }) });
    const host = await g.client("host");
    assert.equal(host.state.stats.hunger, expected);
    assert.equal(host.state.isSick, false);
  });
}
