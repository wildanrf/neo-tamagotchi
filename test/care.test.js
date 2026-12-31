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
