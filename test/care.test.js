const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { boot, makeSave, wait } = require("./helper");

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

test("mengusap beruntun memicu ekspresi kegirangan (giggle) di usapan ke-5", async (t) => {
  const g = await boot(t, { save: makeSave({ stats: { happiness: 50 } }) });
  const hp = await g.client(1);
  for (let i = 0; i < 5; i++) {
    hp.emit("petStroke");
    await wait(240);
  }
  const petEvents = hp.events.filter((e) => e.type === "petted");
  assert.equal(petEvents.length, 5);
  assert.equal(petEvents[0].giggle, false);
  assert.equal(petEvents[4].streak, 5);
  assert.equal(petEvents[4].giggle, true);
});

test("mode Main Bebas (ramah sensorik) menjaga stat >= 50, tanpa sakit, dan hanya bisa diatur dari laptop", async (t) => {
  const g = await boot(t, { save: makeSave({ isSick: true, speedMode: "demo", stats: { hunger: 5, cleanliness: 5, happiness: 10, energy: 10 } }) });
  const hp = await g.client(1);
  hp.emit("setSandboxMode", { enabled: true });
  await wait(200);
  assert.equal(hp.state.sandboxMode, false);

  const host = await g.client("host");
  host.emit("setSandboxMode", { enabled: true });
  await wait(2300);
  assert.equal(host.state.sandboxMode, true);
  assert.equal(host.state.isSick, false);
  assert.ok(host.state.stats.hunger >= 50);
  assert.ok(host.state.stats.cleanliness >= 50);
  assert.ok(host.state.stats.happiness >= 50);
  assert.ok(host.state.stats.energy >= 50);

  host.emit("resetPet");
  await wait(200);
  assert.equal(host.state.sandboxMode, true);
});
