const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, makeSave } = require("./helper");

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
