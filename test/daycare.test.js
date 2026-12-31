const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, makeSave, wait } = require("./helper");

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
