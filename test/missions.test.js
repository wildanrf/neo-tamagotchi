const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, makeSave, wait } = require("./helper");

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
