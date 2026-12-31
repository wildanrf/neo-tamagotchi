const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { fork } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
// Klien bawaan paket socket.io, jadi tidak perlu dependency tambahan
const { io } = require(path.join(ROOT, "node_modules/socket.io/client-dist/socket.io.js"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Port bebas dari sistem, supaya file test yang berjalan paralel tidak bertabrakan
const freePort = () => new Promise((ok, fail) => {
  const s = net.createServer();
  s.once("error", fail);
  s.listen(0, () => { const { port } = s.address(); s.close(() => ok(port)); });
});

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
    const port = await freePort();
    const securePort = await freePort();
    g.secureUrl = `https://localhost:${securePort}`;
    g.url = `http://localhost:${port}`;
    g.proc = fork(path.join(ROOT, "server.js"), [], {
      execArgv: ["-r", path.join(__dirname, "shutdown-hook.js")],
      env: { ...process.env, PORT: String(port), HTTPS_PORT: String(securePort), NEO_DATA_DIR: dir, ...env },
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

module.exports = { boot, makeSave, wait };
