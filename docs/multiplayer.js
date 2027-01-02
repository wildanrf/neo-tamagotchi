// Jembatan Main Bareng Online antar HP (WebRTC Peer-to-Peer lewat PeerJS, tanpa server sendiri).
// Mendukung hingga 4 pemain bersamaan: Pemilik Ruang (Biru) + hingga 3 Tamu (Oranye, Ungu, Hijau).
(function (root) {
  const PEERJS_CDN = "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js";
  const ROOM_PREFIX = "neo-tama-";
  const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // tanpa 0/O/1/I/L agar mudah dibaca
  const SLOT_COLORS = { 1: "#0ea5e9", 2: "#f97316", 3: "#a855f7", 4: "#10b981" };
  const GUEST_ALLOWED = new Set([
    "petAction", "petStroke", "ballCatch", "motionTilt", "motionShake", "coopPing",
    "startMinigame", "stopMinigame", "dismissMgResult", "mgMove", "mgDash", "mgPump",
    "shopBuy", "shopWear", "setDaycare",
  ]);
  const RELAY_EVENTS = ["petState", "petEvent", "mgState", "mgFx", "petMotion", "coopPing"];

  let peerScriptPromise = null;
  function loadPeerJs() {
    if (typeof root.Peer === "function") return Promise.resolve(root.Peer);
    if (!peerScriptPromise) {
      peerScriptPromise = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = PEERJS_CDN;
        s.async = true;
        s.onload = () => (typeof root.Peer === "function" ? resolve(root.Peer) : reject(new Error("PeerJS gagal dimuat")));
        s.onerror = () => {
          peerScriptPromise = null;
          reject(new Error("Butuh koneksi internet untuk Main Bareng Online."));
        };
        document.head.appendChild(s);
      });
    }
    return peerScriptPromise;
  }

  function randomCode() {
    let out = "";
    for (let i = 0; i < 4; i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    return out;
  }

  function cleanCode(raw) {
    return String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  }

  function cleanName(raw, fallback = "Pemain") {
    return String(raw || "").trim().slice(0, 14) || fallback;
  }

  function createMultiplayerSocket(localEngine, opts = {}) {
    const PeerFactory = opts.Peer || null;
    const listeners = new Map();
    let mode = "solo"; // 'solo' | 'host' | 'guest'
    let roomType = "coop"; // 'coop' | 'playdate'
    let roomCode = "";
    let myInfo = { slot: 1, name: "Mas Abyan", color: SLOT_COLORS[1] };
    let peer = null;
    let hostConn = null;
    const guests = new Map(); // conn -> { slot, name, color }
    const playdateMap = new Map(); // slot -> petPresence
    const raceScores = new Map(); // slot -> { slot, name, color, score, fruits, poops }
    let peerList = [];
    let chatHistory = [];
    let playdateTheme = null;
    let myPlaydateX = null;
    let heartbeatTimer = null;
    let reconnectTimer = null;
    let intentionallyClosed = false;

    function fire(event, payload) {
      const fns = listeners.get(event);
      if (!fns) return;
      for (const fn of fns) fn(payload);
    }

    function broadcast(msg, { droppable = false } = {}) {
      for (const conn of guests.keys()) {
        if (!conn.open) continue;
        // Lewati snapshot frame jika antrean jaringan tamu sedang padat agar input tidak telat
        if (droppable && (conn.dataChannel?.bufferedAmount || 0) > 8192) continue;
        try { conn.send(msg); } catch {}
      }
    }

    function emitRoomStatus(extra = {}) {
      const status = {
        mode,
        roomType,
        code: roomCode,
        me: myInfo,
        peers: peerList,
        ...extra,
      };
      fire("roomStatus", status);
      if (mode === "host") broadcast({ t: "peers", peers: peerList, roomType });
    }

    function buildMyPresence(rx = null) {
      const s = localEngine.getSnapshot().petState;
      return {
        slot: myInfo.slot,
        ownerName: myInfo.name,
        ownerColor: myInfo.color,
        name: s.name,
        species: s.species || "bunny",
        stage: s.stage,
        evolutionPath: s.evolutionPath,
        eggProgress: s.eggProgress,
        isSleeping: s.isSleeping,
        isSick: s.isSick,
        daycare: Boolean(s.daycare?.active),
        x: myPlaydateX,
        stats: { hunger: s.stats.hunger, happiness: s.stats.happiness },
        shop: { color: s.shop?.color || "mint", equipped: s.shop?.equipped || {}, theme: s.shop?.theme || "sunny" },
        rx: rx || null,
        ts: Date.now(),
      };
    }

    function broadcastPlaydate() {
      if (roomType !== "playdate") return;
      const list = Array.from(playdateMap.values()).sort((a, b) => a.slot - b.slot);
      const hostPet = playdateMap.get(1);
      playdateTheme = hostPet?.shop?.theme || "sunny";
      fire("playdateUpdate", { pets: list, theme: playdateTheme });
      if (mode === "host") broadcast({ t: "pdPets", pets: list, theme: playdateTheme });
    }

    function sendMyPresence(rx = null) {
      if (roomType !== "playdate" || mode === "solo") return;
      const presence = buildMyPresence(rx);
      if (mode === "host") {
        playdateMap.set(1, presence);
        broadcastPlaydate();
      } else if (mode === "guest" && hostConn && hostConn.open) {
        try { hostConn.send({ t: "pdPresence", presence }); } catch {}
      }
    }

    function refreshHostPeers() {
      peerList = [
        { slot: 1, name: myInfo.name, color: myInfo.color, isHost: true },
        ...Array.from(guests.values()).map((g) => ({ slot: g.slot, name: g.name, color: g.color, isHost: false })),
      ].sort((a, b) => a.slot - b.slot);
      emitRoomStatus();
    }

    function freeSlot() {
      const used = new Set([1, ...Array.from(guests.values()).map((g) => g.slot)]);
      for (const s of [2, 3, 4]) if (!used.has(s)) return s;
      return null;
    }

    function pushChat(sender, rawText) {
      const text = String(rawText || "").trim().slice(0, 120);
      if (!text) return null;
      const entry = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ts: Date.now(),
        fromSlot: sender.slot,
        fromName: sender.name,
        fromColor: sender.color,
        text,
      };
      chatHistory = [...chatHistory, entry].slice(-40);
      fire("chatMessage", entry);
      if (mode === "host") broadcast({ t: "chat", entry });
      return entry;
    }

    // Teruskan semua event dari localEngine ke UI lokal (saat solo/host) dan ke semua tamu (saat host)
    let lastMgBroadcast = 0;
    let lastPdSync = 0;
    RELAY_EVENTS.forEach((evName) => {
      localEngine.on(evName, (payload) => {
        // Di mode Playdate, setiap HP selalu merender localEngine-nya sendiri + mengirim ringkasan hewan ke ruang
        if (roomType === "playdate" && mode !== "solo") {
          fire(evName, payload);
          if (evName === "petState") {
            const now = Date.now();
            if (now - lastPdSync >= 450) {
              lastPdSync = now;
              sendMyPresence();
            }
          } else if (evName === "petEvent") {
            if (payload?.type === "petted") sendMyPresence({ kind: payload.giggle ? "giggle" : "petted", byColor: payload.byColor, dur: payload.giggle ? 1450 : 950 });
            else if (payload?.type === "feed" && payload.reaction) sendMyPresence({ kind: payload.reaction, dur: 1700 });
            else if (payload?.type === "clean") sendMyPresence({ kind: "splash", dur: 1050 });
          } else if (evName === "coopPing") {
            if (mode === "host") broadcast({ t: "ev", name: "coopPing", payload });
            else if (mode === "guest" && hostConn && hostConn.open) {
              try { hostConn.send({ t: "pdPing", payload }); } catch {}
            }
          }
          return;
        }
        if (mode === "guest") return;
        fire(evName, payload);
        if (mode !== "host") return;
        if (evName === "mgState" && payload?.active && !payload?.result) {
          const now = Date.now();
          // Batasi siaran frame mini-game ke ~12 Hz (ekstrapolasi 60fps di klien membuatnya tetap mulus)
          if (now - lastMgBroadcast < 82) return;
          lastMgBroadcast = now;
          broadcast({ t: "ev", name: evName, payload }, { droppable: true });
          return;
        }
        broadcast({ t: "ev", name: evName, payload }, { droppable: evName === "petMotion" });
      });
    });
    localEngine.on("shopCatalog", (cat) => {
      if (mode !== "guest" || roomType === "playdate") fire("shopCatalog", cat);
    });

    function startHeartbeat() {
      clearInterval(heartbeatTimer);
      heartbeatTimer = setInterval(() => {
        if (mode === "host") broadcast({ t: "hb" }, { droppable: true });
        else if (mode === "guest" && hostConn && hostConn.open) {
          try { hostConn.send({ t: "hb" }); } catch {}
        }
      }, 8000);
    }

    function cleanupPeer() {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
      if (hostConn) {
        try { hostConn.close(); } catch {}
        hostConn = null;
      }
      for (const conn of guests.keys()) {
        try { conn.close(); } catch {}
      }
      guests.clear();
      if (peer) {
        try { peer.destroy(); } catch {}
        peer = null;
      }
    }

    function leaveRoom(reasonText = "") {
      const wasOnline = mode !== "solo";
      if (mode === "host") broadcast({ t: "roomClosed" });
      intentionallyClosed = true;
      cleanupPeer();
      mode = "solo";
      roomType = "coop";
      roomCode = "";
      peerList = [];
      chatHistory = [];
      playdateMap.clear();
      playdateTheme = null;
      myPlaydateX = null;
      myInfo = { ...myInfo, slot: 1, color: SLOT_COLORS[1] };
      fire("playdateUpdate", { pets: [], theme: null });
      emitRoomStatus({ message: reasonText });
      if (wasOnline) {
        const snap = localEngine.getSnapshot();
        fire("shopCatalog", snap.catalog);
        fire("petState", snap.petState);
        fire("mgState", snap.mgState);
        if (reasonText) fire("petEvent", { type: "notice", text: reasonText });
      }
    }

    async function getPeerCtor() {
      if (PeerFactory) return PeerFactory;
      return loadPeerJs();
    }

    async function hostRoom(name, forcedCode = null, initialChat = null, nextType = "coop") {
      cleanupPeer();
      roomType = nextType === "playdate" ? "playdate" : "coop";
      playdateMap.clear();
      myInfo = { slot: 1, name: cleanName(name, "Host"), color: SLOT_COLORS[1] };
      if (Array.isArray(initialChat)) chatHistory = initialChat.slice(-40);
      emitRoomStatus({ connecting: true, message: "Membuat ruang online..." });

      const PeerCtor = await getPeerCtor();
      const code = forcedCode ? cleanCode(forcedCode) : randomCode();

      return new Promise((resolve, reject) => {
        const p = new PeerCtor(ROOM_PREFIX + code, {
          config: {
            iceServers: [
              { urls: "stun:stun.l.google.com:19302" },
              { urls: "stun:stun1.l.google.com:19302" },
            ],
          },
        });
        peer = p;

        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          leaveRoom("Waktu koneksi habis. Coba lagi.");
          reject(new Error("Waktu koneksi habis."));
        }, 12000);

        p.on("open", () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          intentionallyClosed = false;
          mode = "host";
          roomCode = code;
          refreshHostPeers();
          startHeartbeat();
          if (roomType === "playdate") sendMyPresence();
          if (chatHistory.length > 0) fire("chatHistory", chatHistory);
          const label = roomType === "playdate" ? "Playdate" : "Rawat Bareng";
          fire("petEvent", { type: "notice", text: `Ruang ${label} ${code} aktif! Bagikan kode ke teman.` });
          resolve({ code, roomType });
        });

        p.on("disconnected", () => {
          if (peer === p && !p.destroyed && !intentionallyClosed) {
            try { p.reconnect(); } catch {}
          }
        });

        p.on("connection", (conn) => {
          conn.on("data", (msg) => {
            if (!msg || typeof msg !== "object") return;
            if (msg.t === "hello") {
              const slot = freeSlot();
              if (!slot) {
                try { conn.send({ t: "full", text: "Ruang sudah penuh (maksimal 4 pemain)." }); } catch {}
                setTimeout(() => { try { conn.close(); } catch {} }, 250);
                return;
              }
              const guest = { slot, name: cleanName(msg.name, `Teman ${slot}`), color: SLOT_COLORS[slot] };
              guests.set(conn, guest);
              refreshHostPeers();
              const snap = roomType === "coop" ? localEngine.getSnapshot() : null;
              try {
                conn.send({
                  t: "welcome",
                  roomType,
                  me: guest,
                  code: roomCode,
                  peers: peerList,
                  snap,
                  chat: chatHistory,
                  pdPets: roomType === "playdate" ? Array.from(playdateMap.values()) : [],
                  pdTheme: playdateTheme,
                });
              } catch {}
              const joinNotice = `👋 ${guest.name} bergabung ke kamar!`;
              fire("petEvent", { type: "notice", text: joinNotice });
              broadcast({ t: "ev", name: "petEvent", payload: { type: "notice", text: joinNotice } });
            } else if (msg.t === "pdPresence" && roomType === "playdate" && msg.presence) {
              const guest = guests.get(conn);
              if (!guest) return;
              playdateMap.set(guest.slot, { ...msg.presence, slot: guest.slot, ownerName: guest.name, ownerColor: guest.color });
              broadcastPlaydate();
            } else if (msg.t === "pdMove" && roomType === "playdate") {
              const guest = guests.get(conn);
              if (!guest) return;
              const cur = playdateMap.get(guest.slot);
              if (cur) {
                cur.x = Number(msg.x);
                broadcastPlaydate();
              }
            } else if (msg.t === "hb") {
              // keepalive heartbeat
            } else if (msg.t === "pdPetFriend" && roomType === "playdate") {
              const guest = guests.get(conn);
              if (!guest) return;
              const target = Number(msg.targetSlot);
              const kind = ["pet", "spicy", "cold", "poop"].includes(msg.kind) ? msg.kind : "pet";
              if (target === 1) {
                if (kind === "pet") localEngine.emit("petStroke", {}, guest);
                else {
                  fire("playdateReact", { kind, by: guest });
                  sendMyPresence({ kind: kind === "poop" ? "dizzy" : kind, byColor: guest.color, dur: 1700 });
                }
              } else {
                for (const [c, g] of guests.entries()) {
                  if (g.slot === target && c.open) {
                    try { c.send({ t: "pdPettedBy", by: guest, kind }); } catch {}
                  }
                }
              }
            } else if (msg.t === "pdPing" && roomType === "playdate" && msg.payload) {
              fire("coopPing", msg.payload);
              broadcast({ t: "ev", name: "coopPing", payload: msg.payload });
            } else if (msg.t === "pdParty" && roomType === "playdate") {
              const guest = guests.get(conn);
              if (!guest) return;
              const payload = { by: guest.name, color: guest.color, duration: 5500 };
              fire("pdParty", payload);
              broadcast({ t: "pdParty", ...payload });
            } else if (msg.t === "pdBall" && roomType === "playdate") {
              const guest = guests.get(conn);
              if (!guest) return;
              const payload = { by: guest.name, color: guest.color, vx: Number(msg.vx) || 180, vy: Number(msg.vy) || -380 };
              fire("pdBall", payload);
              for (const [c] of guests.entries()) {
                if (c !== conn && c.open) {
                  try { c.send({ t: "pdBall", ...payload }); } catch {}
                }
              }
            } else if (msg.t === "pdRaceScore" && roomType === "playdate") {
              const guest = guests.get(conn);
              if (!guest) return;
              raceScores.set(guest.slot, {
                slot: guest.slot,
                name: guest.name,
                color: guest.color,
                score: Math.max(0, Math.round(Number(msg.score) || 0)),
                fruits: Math.max(0, Math.round(Number(msg.fruits) || 0)),
                poops: Math.max(0, Math.round(Number(msg.poops) || 0)),
              });
              const board = Array.from(raceScores.values()).sort((a, b) => b.score - a.score);
              fire("pdRaceBoard", { board });
              broadcast({ t: "pdRaceBoard", board });
            } else if (msg.t === "chat") {
              const guest = guests.get(conn);
              if (!guest) return;
              pushChat(guest, msg.text);
            } else if (msg.t === "rename") {
              const guest = guests.get(conn);
              if (!guest) return;
              guest.name = cleanName(msg.name, guest.name);
              if (roomType === "playdate" && playdateMap.has(guest.slot)) {
                playdateMap.get(guest.slot).ownerName = guest.name;
                broadcastPlaydate();
              }
              refreshHostPeers();
            } else if (msg.t === "act") {
              if (roomType !== "coop") return;
              const guest = guests.get(conn);
              if (!guest || !GUEST_ALLOWED.has(msg.event)) return;
              localEngine.emit(msg.event, msg.payload, guest);
            }
          });

          const onGone = () => {
            const guest = guests.get(conn);
            if (!guest) return;
            guests.delete(conn);
            localEngine.clearActor(guest.slot);
            if (roomType === "playdate") {
              playdateMap.delete(guest.slot);
              broadcastPlaydate();
            }
            refreshHostPeers();
            const bye = `${guest.name} keluar dari ruang.`;
            fire("petEvent", { type: "notice", text: bye });
            broadcast({ t: "ev", name: "petEvent", payload: { type: "notice", text: bye } });
          };
          conn.on("close", onGone);
          conn.on("error", onGone);
        });

        p.on("error", (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            leaveRoom("Gagal membuat ruang online.");
            reject(err);
          } else {
            fire("petEvent", { type: "notice", text: "Koneksi ruang terganggu." });
          }
        });
      });
    }

    async function joinRoom(rawCode, name) {
      const code = cleanCode(rawCode);
      if (code.length < 4) throw new Error("Masukkan 4 huruf/angka kode ruang.");
      cleanupPeer();
      const guestName = cleanName(name, "Teman");
      emitRoomStatus({ connecting: true, message: `Menghubungkan ke ruang ${code}...` });

      const PeerCtor = await getPeerCtor();

      return new Promise((resolve, reject) => {
        const p = new PeerCtor(undefined, {
          config: {
            iceServers: [
              { urls: "stun:stun.l.google.com:19302" },
              { urls: "stun:stun1.l.google.com:19302" },
            ],
          },
        });
        peer = p;

        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          leaveRoom("Ruang tidak ditemukan atau sedang offline.");
          reject(new Error("Ruang tidak ditemukan. Pastikan kode benar dan pemilik ruang sedang membuka game."));
        }, 12000);

        p.on("open", () => {
          const conn = p.connect(ROOM_PREFIX + code, { reliable: true });
          hostConn = conn;

          conn.on("open", () => {
            conn.send({ t: "hello", name: guestName });
          });

          conn.on("data", (msg) => {
            if (!msg || typeof msg !== "object") return;
            if (msg.t === "full") {
              if (!settled) {
                settled = true;
                clearTimeout(timer);
                leaveRoom(msg.text);
                reject(new Error(msg.text));
              }
              return;
            }
            if (msg.t === "welcome") {
              settled = true;
              clearTimeout(timer);
              intentionallyClosed = false;
              mode = "guest";
              roomType = msg.roomType === "playdate" ? "playdate" : "coop";
              roomCode = msg.code || code;
              myInfo = msg.me;
              peerList = msg.peers || [];
              chatHistory = Array.isArray(msg.chat) ? msg.chat.slice(-40) : [];
              emitRoomStatus({ message: `Tersambung ke ruang ${roomCode}!` });
              fire("chatHistory", chatHistory);
              startHeartbeat();
              if (roomType === "playdate") {
                sendMyPresence();
                if (Array.isArray(msg.pdPets)) fire("playdateUpdate", { pets: msg.pdPets, theme: msg.pdTheme || "sunny" });
                fire("petEvent", { type: "notice", text: `🎉 Bergabung ke Playdate ${roomCode}! Hewanmu ikut masuk kamar!` });
              } else {
                if (msg.snap) {
                  fire("shopCatalog", msg.snap.catalog);
                  fire("petState", msg.snap.petState);
                  fire("mgState", msg.snap.mgState);
                }
                fire("petEvent", { type: "notice", text: `Berhasil bergabung ke ruang ${roomCode}!` });
              }
              resolve({ code: roomCode, me: myInfo, roomType });
            } else if (msg.t === "roomClosed") {
              intentionallyClosed = true;
              leaveRoom("Pemilik ruang menutup permainan bersama. Kembali ke peliharaanmu.");
            } else if (msg.t === "hb") {
              // keepalive heartbeat
            } else if (msg.t === "peers") {
              peerList = msg.peers || [];
              emitRoomStatus();
            } else if (msg.t === "pdPets" && roomType === "playdate") {
              fire("playdateUpdate", { pets: msg.pets || [], theme: msg.theme || "sunny" });
            } else if (msg.t === "pdPettedBy" && roomType === "playdate" && msg.by) {
              const kind = ["pet", "spicy", "cold", "poop"].includes(msg.kind) ? msg.kind : "pet";
              if (kind === "pet") localEngine.emit("petStroke", {}, msg.by);
              else {
                fire("playdateReact", { kind, by: msg.by });
                sendMyPresence({ kind: kind === "poop" ? "dizzy" : kind, byColor: msg.by.color, dur: 1700 });
              }
            } else if (msg.t === "pdParty" && roomType === "playdate") {
              fire("pdParty", { by: msg.by, color: msg.color, duration: msg.duration || 5500 });
            } else if (msg.t === "pdBall" && roomType === "playdate") {
              fire("pdBall", { by: msg.by, color: msg.color, vx: msg.vx, vy: msg.vy });
            } else if (msg.t === "pdRaceStart" && roomType === "playdate") {
              fire("pdRaceStart", { seed: msg.seed, duration: msg.duration || 20, startsAt: msg.startsAt });
            } else if (msg.t === "pdRaceBoard" && roomType === "playdate") {
              fire("pdRaceBoard", { board: msg.board || [] });
            } else if (msg.t === "chat" && msg.entry) {
              chatHistory = [...chatHistory, msg.entry].slice(-40);
              fire("chatMessage", msg.entry);
            } else if (msg.t === "promote" && msg.newCode) {
              // Pemilik ruang sebelumnya mengoper ruang ke kita
              const myName = myInfo.name;
              const prevChat = Array.isArray(msg.chat) ? msg.chat : chatHistory;
              try { if (msg.saveJson) localEngine.importSave(msg.saveJson); } catch {}
              try { conn.send({ t: "promoted", newCode: msg.newCode }); } catch {}
              mode = "solo"; // cegah event close lama menimpa sesi baru
              setTimeout(() => {
                hostRoom(myName, msg.newCode, prevChat)
                  .then(() => {
                    fire("petEvent", { type: "notice", text: `👑 Kamu sekarang Pemilik Ruang (${msg.newCode})!` });
                  })
                  .catch(() => leaveRoom("Gagal mengambil alih ruang."));
              }, 60);
            } else if (msg.t === "migrate" && msg.newCode) {
              // Pindah otomatis ke pemilik ruang baru
              const myName = myInfo.name;
              mode = "solo";
              fire("petEvent", { type: "notice", text: `🔄 Ruang dioper ke ${msg.newHostName || "teman"}! Menyambung ulang...` });
              setTimeout(() => {
                joinRoom(msg.newCode, myName).catch(() => {
                  leaveRoom("Gagal menyambung ke pemilik ruang baru.");
                });
              }, 350);
            } else if (msg.t === "ev") {
              fire(msg.name, msg.payload);
            }
          });

          conn.on("close", () => {
            if (mode !== "guest" || intentionallyClosed) return;
            // Coba sambung ulang otomatis jika putus sesaat karena sinyal HP
            const retryCode = roomCode;
            const retryName = myInfo.name;
            fire("petEvent", { type: "notice", text: "Koneksi sempat putus, menyambung ulang..." });
            clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(() => {
              if (intentionallyClosed || !retryCode) return;
              joinRoom(retryCode, retryName).catch(() => {
                leaveRoom("Koneksi ke ruang terputus. Kembali ke peliharaanmu.");
              });
            }, 1400);
          });
          conn.on("error", () => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              leaveRoom("Gagal terhubung ke ruang.");
              reject(new Error("Gagal terhubung ke ruang."));
            }
          });
        });

        p.on("disconnected", () => {
          if (peer === p && !p.destroyed && !intentionallyClosed) {
            try { p.reconnect(); } catch {}
          }
        });

        p.on("error", (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            const msg = err?.type === "peer-unavailable"
              ? `Ruang ${code} tidak ditemukan. Pastikan pemilik ruang sedang membuka game.`
              : "Gagal terhubung ke server Main Bareng.";
            leaveRoom(msg);
            reject(new Error(msg));
          }
        });
      });
    }

    function transferHost() {
      if (mode !== "host") return Promise.reject(new Error("Bukan pemilik ruang."));
      const openEntries = Array.from(guests.entries()).filter(([c]) => c.open);
      if (openEntries.length === 0) return Promise.reject(new Error("Belum ada teman di ruang untuk dioper."));

      const [nextConn, nextGuest] = openEntries[0];
      const others = openEntries.slice(1).map(([c]) => c);
      const newCode = randomCode();
      const saveJson = localEngine.exportSave();

      return new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          for (const c of others) {
            try { c.send({ t: "migrate", newCode, newHostName: nextGuest.name }); } catch {}
          }
          setTimeout(() => {
            leaveRoom(`🔄 Ruang dioper ke ${nextGuest.name}!`);
            resolve({ to: nextGuest.name, newCode });
          }, 120);
        };

        const timer = setTimeout(finish, 1800);
        nextConn.on("data", (m) => {
          if (m && m.t === "promoted") {
            clearTimeout(timer);
            finish();
          }
        });
        try {
          nextConn.send({ t: "promote", newCode, saveJson, chat: chatHistory, fromName: myInfo.name });
        } catch {
          clearTimeout(timer);
          finish();
        }
      });
    }

    return {
      on(event, fn) {
        if (!listeners.has(event)) listeners.set(event, []);
        listeners.get(event).push(fn);
      },
      emit(event, payload) {
        if (mode === "guest" && roomType === "coop") {
          if (!GUEST_ALLOWED.has(event)) {
            fire("petEvent", { type: "notice", text: "Pengaturan ini hanya bisa diubah oleh pemilik ruang." });
            return;
          }
          if (hostConn && hostConn.open) hostConn.send({ t: "act", event, payload });
          return;
        }
        localEngine.emit(event, payload, mode !== "solo" ? myInfo : null);
      },
      hostRoom,
      joinRoom,
      leaveRoom,
      transferHost,
      petFriend(targetSlot, kind = "pet") {
        if (roomType !== "playdate" || mode === "solo") return;
        const t = Number(targetSlot);
        if (!t || t === myInfo.slot) return;
        const safeKind = ["pet", "spicy", "cold", "poop"].includes(kind) ? kind : "pet";
        if (mode === "host") {
          for (const [c, g] of guests.entries()) {
            if (g.slot === t && c.open) {
              try { c.send({ t: "pdPettedBy", by: myInfo, kind: safeKind }); } catch {}
            }
          }
        } else if (hostConn && hostConn.open) {
          try { hostConn.send({ t: "pdPetFriend", targetSlot: t, kind: safeKind }); } catch {}
        }
      },
      sendPlaydatePos(x) {
        const clamped = Math.max(130, Math.min(630, Math.round(Number(x) || 380)));
        myPlaydateX = clamped;
        if (roomType !== "playdate" || mode === "solo") return;
        if (mode === "host") {
          const cur = playdateMap.get(1);
          if (cur) { cur.x = clamped; broadcastPlaydate(); }
        } else if (hostConn && hostConn.open) {
          try { hostConn.send({ t: "pdMove", x: clamped }); } catch {}
        }
      },
      triggerParty() {
        if (roomType !== "playdate" || mode === "solo") return false;
        const payload = { by: myInfo.name, color: myInfo.color, duration: 5500 };
        if (mode === "host") {
          fire("pdParty", payload);
          broadcast({ t: "pdParty", ...payload });
        } else if (hostConn && hostConn.open) {
          try { hostConn.send({ t: "pdParty" }); } catch {}
        }
        return true;
      },
      sendPlaydateBall(vx, vy) {
        if (roomType !== "playdate" || mode === "solo") return;
        const payload = { by: myInfo.name, color: myInfo.color, vx: Math.round(vx), vy: Math.round(vy) };
        if (mode === "host") {
          broadcast({ t: "pdBall", ...payload });
        } else if (hostConn && hostConn.open) {
          try { hostConn.send({ t: "pdBall", vx: payload.vx, vy: payload.vy }); } catch {}
        }
      },
      startPlaydateRace() {
        if (roomType !== "playdate" || mode !== "host") return false;
        raceScores.clear();
        const seed = Math.floor(Math.random() * 1e9) + 1;
        const payload = { seed, duration: 20, startsAt: Date.now() + 3000 };
        fire("pdRaceStart", payload);
        broadcast({ t: "pdRaceStart", ...payload });
        return true;
      },
      sendRaceScore({ score = 0, fruits = 0, poops = 0 } = {}) {
        if (roomType !== "playdate" || mode === "solo") return;
        const entry = {
          slot: myInfo.slot,
          name: myInfo.name,
          color: myInfo.color,
          score: Math.max(0, Math.round(Number(score) || 0)),
          fruits: Math.max(0, Math.round(Number(fruits) || 0)),
          poops: Math.max(0, Math.round(Number(poops) || 0)),
        };
        if (mode === "host") {
          raceScores.set(1, entry);
          const board = Array.from(raceScores.values()).sort((a, b) => b.score - a.score);
          fire("pdRaceBoard", { board });
          broadcast({ t: "pdRaceBoard", board });
        } else if (hostConn && hostConn.open) {
          try { hostConn.send({ t: "pdRaceScore", score: entry.score, fruits: entry.fruits, poops: entry.poops }); } catch {}
        }
      },
      renameMe(rawName) {
        const next = cleanName(rawName, myInfo.name);
        myInfo = { ...myInfo, name: next };
        if (mode === "host") {
          if (roomType === "playdate") sendMyPresence();
          refreshHostPeers();
        } else if (mode === "guest" && hostConn && hostConn.open) {
          hostConn.send({ t: "rename", name: next });
        } else {
          emitRoomStatus();
        }
        return next;
      },
      sendChat(rawText) {
        const text = String(rawText || "").trim().slice(0, 120);
        if (!text || mode === "solo") return false;
        if (mode === "host") {
          pushChat(myInfo, text);
          return true;
        }
        if (hostConn && hostConn.open) {
          hostConn.send({ t: "chat", text });
          return true;
        }
        return false;
      },
      getRoomInfo: () => ({ mode, roomType, code: roomCode, me: myInfo, peers: peerList }),
      exportSave: () => localEngine.exportSave(),
      importSave: (txt) => localEngine.importSave(txt),
      destroy: () => { cleanupPeer(); localEngine.destroy(); },
    };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { createMultiplayerSocket };
  } else {
    root.createMultiplayerSocket = createMultiplayerSocket;
  }
})(typeof window !== "undefined" ? window : globalThis);
