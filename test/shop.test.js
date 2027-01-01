const test = require("node:test");
const assert = require("node:assert/strict");
const { boot, makeSave, wait } = require("./helper");

test("beli aksesori dan tema: koin terpotong, terpakai, dan bertahan setelah restart dan telur baru", async (t) => {
  const g = await boot(t, { save: makeSave({ coins: 200 }) });
  const hp = await g.client(1);
  const send = async (ev, id) => { hp.emit(ev, { id }); await wait(300); };
  await send("shopBuy", "bow");
  await send("shopBuy", "bow"); // sudah dimiliki: tidak terpotong lagi
  await send("shopBuy", "ocean");
  assert.equal(hp.state.coins, 45);
  await send("shopBuy", "crown"); // koin kurang
  assert.equal(hp.state.coins, 45);
  assert.deepEqual(hp.state.shop, {
    owned: ["sunny", "mint", "bow", "ocean"], equipped: { head: null, face: null, neck: "bow" }, theme: "ocean", color: "mint",
  });
  await send("shopWear", "bow");
  assert.equal(hp.state.shop.equipped.neck, null);
  await send("shopWear", "crown"); // belum dimiliki
  assert.equal(hp.state.shop.head, undefined);
  assert.equal(hp.state.shop.equipped.head, null);

  await g.stop("SIGINT");
  await g.start();
  const host = await g.client("host");
  host.emit("resetPet");
  await wait(200);
  assert.equal(host.state.stage, "egg");
  assert.equal(host.state.coins, 45);
  assert.deepEqual(host.state.shop.owned, ["sunny", "mint", "bow", "ocean"]);
});

test("camilan memulihkan stat, dan ditolak tanpa memotong koin saat tidak bisa dimakan", async (t) => {
  const g = await boot(t, { save: makeSave({ coins: 100 }) });
  const host = await g.client("host");
  const buy = async (id) => { host.emit("shopBuy", { id }); await wait(300); };
  await buy("cake");
  assert.equal(host.state.coins, 82);
  assert.equal(host.state.stats.hunger, 100);
  await buy("cookie"); // kenyang 100, bahagia 95: masih berguna
  assert.equal(host.state.coins, 74);
  await buy("cookie"); // keduanya penuh
  assert.equal(host.state.coins, 74);
  host.emit("petAction", { action: "sleep" });
  await wait(200);
  await buy("juice");
  assert.equal(host.state.coins, 74);
});

test("toko menolak klien tanpa slot dan id aneh, dan membersihkan save yang tidak valid", async (t) => {
  const g = await boot(t, {
    save: makeSave({ coins: 500, shop: { owned: ["crown", "hantu", "cookie"], equipped: { head: "crown", face: "crown", neck: "bow" }, theme: "space" } }),
  });
  const guest = await g.client();
  assert.deepEqual(guest.state.shop, { owned: ["sunny", "mint", "crown"], equipped: { head: "crown", face: null, neck: null }, theme: "sunny", color: "mint" });
  guest.emit("shopBuy", { id: "bow" });
  const host = await g.client("host");
  for (const id of ["__proto__", null, { a: 1 }]) { host.emit("shopBuy", { id }); await wait(280); }
  assert.equal(host.state.coins, 500);
});

test("camilan bereaksi lucu (pedas, asam, dingin) mengirim reaksi dan tetap bisa dimakan walau stat penuh", async (t) => {
  const g = await boot(t, { save: makeSave({ coins: 100, stats: { hunger: 100, happiness: 100, energy: 100 } }) });
  const host = await g.client("host");
  const buy = async (id) => { host.emit("shopBuy", { id }); await wait(300); };
  await buy("chili");
  await buy("lemon");
  await buy("icecream");
  assert.equal(host.state.coins, 68);
  const reactions = host.events.filter((e) => e.type === "feed").map((e) => e.reaction);
  assert.deepEqual(reactions, ["spicy", "sour", "cold"]);
});

test("beli dan ganti warna badan Chippy bertahan setelah restart", async (t) => {
  const g = await boot(t, { save: makeSave({ coins: 120 }) });
  const hp = await g.client(1);
  const send = async (ev, id) => { hp.emit(ev, { id }); await wait(300); };
  await send("shopBuy", "sky");
  assert.equal(hp.state.coins, 70);
  assert.equal(hp.state.shop.color, "sky");
  await send("shopWear", "mint");
  assert.equal(hp.state.shop.color, "mint");
  await send("shopWear", "sky");
  assert.equal(hp.state.shop.color, "sky");

  await g.stop("SIGINT");
  await g.start();
  const host = await g.client("host");
  assert.equal(host.state.shop.color, "sky");
  assert.ok(host.state.shop.owned.includes("sky"));
});
