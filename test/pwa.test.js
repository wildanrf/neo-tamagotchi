const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createLocalSocket } = require("../docs/local-engine");
const { createMultiplayerSocket } = require("../docs/multiplayer");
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
  assert.equal(state.species, "bunny");
  assert.equal(state.needsSpeciesPick, true);

  // Pilih jenis hewan Dino + nama panggilan, dan tolak jenis tak dikenal
  sock.emit("setSpecies", { species: "naga" });
  assert.equal(state.species, "bunny");
  sock.emit("setSpecies", { species: "dino", name: "Rexy" });
  assert.equal(state.species, "dino");
  assert.equal(state.name, "Rexy");
  assert.equal(state.needsSpeciesPick, false);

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
  assert.equal(state2.species, "dino");
  assert.equal(state2.name, "Rexy");
  assert.equal(state2.sandboxMode, true);

  // Pastikan file manifest, walk.js & ikon PWA valid
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "../docs/manifest.json"), "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.ok(fs.existsSync(path.join(__dirname, "../docs/sw.js")));
  assert.ok(fs.existsSync(path.join(__dirname, "../docs/walk.js")));
  assert.ok(fs.existsSync(path.join(__dirname, "../docs/icon-192.png")));
  assert.ok(fs.existsSync(path.join(__dirname, "../docs/icon-512.png")));
});

test("walkReward menambah koin dan stat, membatasi nilai maks, serta menolak saat telur/tidur/dititipkan", async (t) => {
  const sock = createLocalSocket({ storage: memStorage() });
  t.after(() => sock.destroy());
  let state = null;
  sock.on("petState", (s) => { state = s; });
  sock.emit("registerHost");

  const startCoins = state.coins;
  // Masih telur -> ditolak
  sock.emit("walkReward", { coins: 10, hunger: 5 });
  assert.equal(state.coins, startCoins);

  // Tetaskan telur
  for (let i = 0; i < 8; i++) { sock.emit("petAction", { action: "feed" }); await wait(190); }
  assert.equal(state.stage, "baby");
  const coinsAfterHatch = state.coins;

  // Dibatasi maks 15 koin per panggilan
  sock.emit("walkReward", { coins: 999, hunger: 3, happiness: 3 });
  assert.equal(state.coins, coinsAfterHatch + 15);

  // Saat tidur -> ditolak
  sock.emit("petAction", { action: "sleep" });
  await wait(200);
  sock.emit("walkReward", { coins: 5 });
  assert.equal(state.coins, coinsAfterHatch + 15);

  // Bangun lalu titipkan -> ditolak
  sock.emit("petAction", { action: "sleep" });
  await wait(200);
  sock.emit("setDaycare", { active: true });
  await wait(200);
  sock.emit("walkReward", { coins: 5 });
  assert.equal(state.coins, coinsAfterHatch + 15);
});

test("Main Bareng Online (Peer-to-Peer): host + tamu sinkron, aksi & ping diteruskan, pengaturan tamu diblokir", async (t) => {
  // Mock PeerJS in-memory untuk menguji alur Host <-> Guest tanpa butuh internet
  const registry = new Map();
  class MockConn {
    constructor() { this.open = false; this.h = {}; this.other = null; }
    on(ev, fn) { (this.h[ev] ||= []).push(fn); }
    fire(ev, val) { (this.h[ev] || []).forEach((fn) => fn(val)); }
    send(msg) { if (this.open && this.other?.open) queueMicrotask(() => this.other.fire("data", msg)); }
    close() {
      if (!this.open) return;
      this.open = false;
      this.fire("close");
      if (this.other?.open) { this.other.open = false; this.other.fire("close"); }
    }
  }
  class MockPeer {
    constructor(id) {
      this.id = id || `g_${Math.random().toString(36).slice(2, 8)}`;
      this.h = {};
      registry.set(this.id, this);
      queueMicrotask(() => this.fire("open", this.id));
    }
    on(ev, fn) { (this.h[ev] ||= []).push(fn); }
    fire(ev, val) { (this.h[ev] || []).forEach((fn) => fn(val)); }
    connect(targetId) {
      const a = new MockConn();
      const b = new MockConn();
      a.other = b; b.other = a;
      const target = registry.get(targetId);
      queueMicrotask(() => {
        if (!target) return this.fire("error", { type: "peer-unavailable" });
        a.open = true; b.open = true;
        target.fire("connection", b);
        a.fire("open");
      });
      return a;
    }
    destroy() { registry.delete(this.id); }
  }

  const hostEng = createLocalSocket({ storage: memStorage() });
  const guestEng = createLocalSocket({ storage: memStorage() });
  const host = createMultiplayerSocket(hostEng, { Peer: MockPeer });
  const guest = createMultiplayerSocket(guestEng, { Peer: MockPeer });
  t.after(() => { host.destroy(); guest.destroy(); });

  let hostState = null;
  let guestState = null;
  const hostEvents = [];
  const guestPings = [];
  const hostChats = [];
  const guestChats = [];
  host.on("petState", (s) => { hostState = s; });
  host.on("petEvent", (e) => hostEvents.push(e));
  host.on("chatMessage", (m) => hostChats.push(m));
  guest.on("petState", (s) => { guestState = s; });
  guest.on("coopPing", (p) => guestPings.push(p));
  guest.on("chatMessage", (m) => guestChats.push(m));

  host.emit("registerHost");
  // Tetaskan Chippy milik host
  for (let i = 0; i < 8; i++) { host.emit("petAction", { action: "feed" }); await wait(190); }
  assert.equal(hostState.stage, "baby");

  // Host buat ruang, Raina gabung
  const { code } = await host.hostRoom("Mas Abyan");
  const joined = await guest.joinRoom(code, "Raina");
  assert.equal(joined.me.slot, 2);
  assert.equal(joined.me.color, "#f97316");
  assert.equal(guestState.stage, "baby");
  assert.equal(host.getRoomInfo().peers.length, 2);

  // Raina mengelus Chippy -> Host menerima event petted dengan warna Oranye (#f97316)
  guest.emit("petStroke");
  await wait(80);
  const petEv = hostEvents.find((e) => e.type === "petted" && e.byName === "Raina");
  assert.ok(petEv);
  assert.equal(petEv.byColor, "#f97316");

  // Raina mengirim Ping -> diterima kembali di kamar
  guest.emit("coopPing", { key: "hug" });
  await wait(80);
  assert.equal(guestPings.length, 1);
  assert.equal(guestPings[0].fromName, "Raina");

  // Chat dua arah antara Mas Abyan (Host) dan Raina (Guest)
  host.sendChat("👋 Halo Raina!");
  guest.sendChat("😆 Chippy lucu!");
  await wait(80);
  assert.equal(hostChats.length, 2);
  assert.equal(guestChats.length, 2);
  assert.equal(guestChats[0].fromName, "Mas Abyan");
  assert.equal(hostChats[1].fromName, "Raina");
  assert.equal(hostChats[1].fromColor, "#f97316");

  // Tamu ganti nama langsung di dalam ruang
  guest.renameMe("Raina Cantik");
  await wait(80);
  assert.equal(host.getRoomInfo().peers.find((p) => p.slot === 2).name, "Raina Cantik");

  // Tamu tidak bisa resetPet milik host
  guest.emit("resetPet");
  await wait(80);
  assert.equal(hostState.stage, "baby");

  // Raina keluar -> kembali ke Chippy lokalnya (masih telur)
  guest.leaveRoom();
  await wait(50);
  assert.equal(guestState.stage, "egg");
  assert.equal(host.getRoomInfo().peers.length, 1);

  // Uji Oper Ruang ke Teman (3 pemain: Ayah Wildan -> Raina jadi Pemilik Ruang, Sepupu pindah otomatis)
  const sepupuEng = createLocalSocket({ storage: memStorage() });
  const sepupu = createMultiplayerSocket(sepupuEng, { Peer: MockPeer });
  t.after(() => sepupu.destroy());
  let sepupuState = null;
  sepupu.on("petState", (s) => { sepupuState = s; });

  await guest.joinRoom(code, "Raina");
  await sepupu.joinRoom(code, "Sepupu");
  assert.equal(host.getRoomInfo().peers.length, 3);

  const handed = await host.transferHost();
  assert.equal(handed.to, "Raina");
  assert.equal(host.getRoomInfo().mode, "solo");

  await wait(600);
  assert.equal(guest.getRoomInfo().mode, "host");
  assert.equal(guest.getRoomInfo().code, handed.newCode);
  assert.equal(sepupu.getRoomInfo().mode, "guest");
  assert.equal(sepupu.getRoomInfo().code, handed.newCode);
  assert.equal(guest.getRoomInfo().peers.length, 2);
  assert.equal(sepupuState.stage, "baby");

  // Uji Mode Playdate Online: tiap pemain membawa hewan sendiri ke 1 kamar & bisa saling elus
  const pdHostEng = createLocalSocket({ storage: memStorage() });
  const pdGuestEng = createLocalSocket({ storage: memStorage() });
  const pdHost = createMultiplayerSocket(pdHostEng, { Peer: MockPeer });
  const pdGuest = createMultiplayerSocket(pdGuestEng, { Peer: MockPeer });
  t.after(() => { pdHost.destroy(); pdGuest.destroy(); });

  let pdHostPets = [];
  let pdGuestPets = [];
  const pdGuestEvents = [];
  pdHost.on("playdateUpdate", (u) => { pdHostPets = u.pets; });
  pdGuest.on("playdateUpdate", (u) => { pdGuestPets = u.pets; });
  pdGuest.on("petEvent", (e) => pdGuestEvents.push(e));

  pdHost.emit("registerHost");
  pdHost.emit("setSpecies", { species: "dino", name: "Rexy" });
  pdGuest.emit("registerHost");
  pdGuest.emit("setSpecies", { species: "cat", name: "Mochi" });
  for (let i = 0; i < 8; i++) { pdGuest.emit("petAction", { action: "feed" }); await wait(190); }

  const pdRoom = await pdHost.hostRoom("Mas Abyan", null, null, "playdate");
  const pdJoin = await pdGuest.joinRoom(pdRoom.code, "Raina");
  await wait(120);
  assert.equal(pdJoin.roomType, "playdate");
  assert.equal(pdHostPets.length, 2);
  assert.equal(pdGuestPets.length, 2);
  assert.deepEqual(pdHostPets.map((p) => p.species), ["dino", "cat"]);

  // Mas Abyan mengelus Mochi (hewan Raina) di kamar Playdate
  pdHost.petFriend(2);
  await wait(100);
  assert.ok(pdGuestEvents.some((e) => e.type === "petted" && e.byName === "Mas Abyan"));

  // Raina berjalan ke x=520 di Playdate -> posisi tersinkron ke layar Mas Abyan
  pdGuest.sendPlaydatePos(520);
  await wait(100);
  assert.equal(pdHostPets.find((p) => p.slot === 2).x, 520);

  // Mas Abyan melempar Pup Mainan ke Mochi -> Raina menerima event playdateReact 'poop'
  const pdGuestReacts = [];
  pdGuest.on("playdateReact", (r) => pdGuestReacts.push(r));
  pdHost.petFriend(2, "poop");
  await wait(100);
  assert.equal(pdGuestReacts.length, 1);
  assert.equal(pdGuestReacts[0].kind, "poop");
  assert.equal(pdGuestReacts[0].by.name, "Mas Abyan");

  // Pesta Bareng & Lomba Tangkap Camilan Playdate serentak
  const pdGuestParties = [];
  const pdGuestRaces = [];
  let hostBoard = [];
  pdGuest.on("pdParty", (p) => pdGuestParties.push(p));
  pdGuest.on("pdRaceStart", (r) => pdGuestRaces.push(r));
  pdHost.on("pdRaceBoard", (b) => { hostBoard = b.board; });
  pdHost.triggerParty();
  pdHost.startPlaydateRace();
  await wait(80);
  assert.equal(pdGuestParties.length, 1);
  assert.equal(pdGuestRaces.length, 1);
  pdHost.sendRaceScore({ score: 90, fruits: 6, poops: 0 });
  pdGuest.sendRaceScore({ score: 65, fruits: 4, poops: 2 });
  await wait(80);
  assert.equal(hostBoard.length, 2);
  assert.equal(hostBoard[0].name, "Mas Abyan");
  assert.equal(hostBoard[1].poops, 2);
});
