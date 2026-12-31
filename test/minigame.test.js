const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, makeSave, wait } = require("./helper");

test("HP bisa menutup hasil mini-game dan keluar di tengah permainan", async (t) => {
  const g = await boot(t, { save: makeSave() });
  const host = await g.client("host");
  let mg;
  host.on("mgState", (s) => { mg = s; });
  const hp = await g.client(1);
  hp.emit("startMinigame", { type: "bubble" });
  await wait(200);
  assert.equal(mg.countdown, 3);
  hp.emit("mgPump", { intensity: 1.5 }); // selama aba-aba belum dihitung
  await wait(200);
  assert.equal(mg.progress, 0);
  await wait(3000);
  for (let i = 0; i < 30 && !mg.result; i++) { hp.emit("mgPump", { intensity: 1.5 }); await wait(110); }
  assert.equal(mg.result.type, "bubble");
  hp.emit("dismissMgResult");
  await wait(200);
  assert.equal(mg.result, null);

  hp.emit("startMinigame", { type: "catch" });
  await wait(500);
  assert.equal(mg.active, true);
  hp.emit("stopMinigame");
  await wait(200);
  assert.equal(mg.active, false);
  assert.equal(mg.result, null);
});
