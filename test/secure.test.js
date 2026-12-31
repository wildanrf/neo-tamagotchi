const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const https = require("node:https");
const path = require("node:path");
const { boot, makeSave, wait } = require("./helper");

// Sertifikat buatan sendiri memang tidak dipercaya, jadi pemeriksaannya dilewati khusus di test ini
const request = (url, { method = "GET", body } = {}) => new Promise((ok, fail) => {
  const req = https.request(url, { method, rejectUnauthorized: false }, (res) => {
    let text = "";
    res.on("data", (d) => { text += d; });
    res.on("end", () => ok({ status: res.statusCode, text }));
  });
  req.on("error", fail);
  req.end(body);
});

test("HP lewat HTTPS dan laptop lewat HTTP berada di permainan yang sama", async (t) => {
  const g = await boot(t, { save: makeSave() });
  const host = await g.client("host");
  const info = JSON.parse((await request(`${g.secureUrl}/api/info`)).text);
  assert.ok(info.securePort > 0);

  // Socket.io lewat polling HTTPS: sambung, ambil slot, mulai game, lalu goyang
  const base = `${g.secureUrl}/socket.io/?EIO=4&transport=polling`;
  const { sid } = JSON.parse((await request(base)).text.slice(1));
  const send = (msg) => request(`${base}&sid=${sid}`, { method: "POST", body: msg });
  await send("40");
  await send(`42${JSON.stringify(["joinSlot", { slot: 1, name: "Goyang", clientId: "x" }])}`);
  await send(`42${JSON.stringify(["startMinigame", { type: "bubble" }])}`);
  let progress = 0;
  host.on("mgState", (s) => { progress = Math.max(progress, s.progress); });
  await wait(3300); // aba-aba 3-2-1
  for (let i = 0; i < 4; i++) {
    await send(`42${JSON.stringify(["motionShake", { intensity: 1.2 }])}`);
    await wait(130);
  }
  assert.ok(progress > 15, `gelembung hanya ${progress}%`);
});

test("sertifikat dipakai ulang setelah restart", async (t) => {
  const g = await boot(t, { save: makeSave() });
  const read = () => fs.readFileSync(path.join(g.dir, "https-cert.pem"), "utf8");
  const first = read();
  await g.stop("SIGINT");
  await g.start();
  assert.equal(read(), first);
});
