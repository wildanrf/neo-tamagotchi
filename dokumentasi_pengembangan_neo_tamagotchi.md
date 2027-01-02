# 🥚 Neo Tamagotchi — Dokumentasi Pengembangan

**Neo Tamagotchi** adalah game *virtual pet* modern berbasis web dengan konsep **dual-screen** di jaringan Wi-Fi lokal. Layar laptop/TV berfungsi sebagai kamar hidup tempat **Chippy** tumbuh dan bermain, sementara HP berubah menjadi *pocket controller* dengan tombol besar yang ramah anak, area sentuh, dan sensor gerak. Tombol klasik A/B/C tersedia sebagai pilihan.

---

## 1. Arsitektur & Tech Stack

* **Backend / Host Server:** Node.js + Express + Socket.io
* **Koneksi Lokal:** QR Code otomatis (`qrcode`) menuju alamat IP Wi-Fi lokal
* **Frontend:** HTML5, CSS3, JavaScript murni, dan grafis SVG vektor (tanpa CDN luar agar tetap ringan dan berjalan di jaringan lokal). Font Baloo 2 (lisensi OFL) disimpan di `public/fonts/`
* **Penyimpanan Progres:** File JSON lokal di `data/pet-state.json` (otomatis tersimpan berkala dan saat server ditutup), dengan cadangan `pet-state.bak.json` yang dipakai otomatis bila save utama rusak

### Struktur Folder
```text
neo-tamagotchi/
├── server.js                  # Server utama, simulasi kehidupan, Co-Parenting, & Mini-Game
├── certificate.js             # Sertifikat HTTPS lokal otomatis untuk sensor gerak
├── catalog.js                 # Daftar barang toko: harga, slot, dan efek
├── data/
│   ├── pet-state.json         # File penyimpanan progres otomatis (tidak masuk git)
│   └── pet-state.bak.json     # Cadangan save sebelumnya
├── test/
│   └── *.test.js              # Test otomatis per fitur, berjalan paralel (npm test)
├── docs/                      # Versi PWA mandiri untuk GitHub Pages (tanpa server Node.js)
│   ├── index.html, host.css   # Antarmuka responsif HP/tablet/laptop + kontrol sentuh & sensor
│   ├── local-engine.js        # Mesin simulasi mandiri di browser (localStorage + export/import)
│   ├── walk.js                # Mode eksplorasi 🌳 Jalan-Jalan ke Taman (3 zona side-scrolling)
│   ├── manifest.json, sw.js   # Konfigurasi PWA installable & mode offline
│   └── icon-192.png, 512.png  # Ikon aplikasi untuk Home Screen HP
└── public/
    ├── index.html, host.css   # Layar laptop: kamar, permainan, misi, dan pengaturan
    ├── controller.html, .css  # Layar HP: tombol perawatan, mini-game, dan sensor gerak
    ├── chippy.js              # Bersama: gambar Chippy, kebutuhannya, dan tombol-meter perawatan
    ├── ui.css                 # Bersama: font dan gaya tombol perawatan
    ├── shop.js, shop.css      # Bersama: toko, gambar aksesori, dan warna tema
    ├── audio.js               # Musik latar dan efek suara (Web Audio, tanpa file audio)
    └── fonts/                 # Baloo 2 beserta lisensinya
```

---

## 2. Cara Instalasi & Menjalankan

1. **Instalasi dependency:**
   ```bash
   npm install
   ```
2. **Jalankan server di laptop:**
   ```bash
   npm start
   ```
   Tutup dengan `Ctrl+C` agar progres terakhir tersimpan. Jalankan `npm test` untuk menguji server; test memakai folder data sementara, jadi save asli aman.
3. **Buka game:**
   * **Layar Utama (Laptop):** `http://localhost:3000`
   * **Controller (HP di Wi-Fi yang sama):** Scan **QR Code** yang tampil di layar laptop, atau buka `http://<IP-WiFi-Laptop>:3000/controller.html`.

> **Sensor gerak HP (HTTPS bawaan):**
> * Browser HP hanya mengizinkan sensor gerak di alamat HTTPS. Server otomatis menyediakannya di port **3443** (HTTP tetap di 3000), tanpa `mkcert` atau tunnel.
> * Di HP, tekan **Main dengan goyang HP → Lanjut**, lalu setujui peringatan sertifikat. Peringatan muncul karena sertifikatnya dibuat laptop sendiri. Nama dan slot ikut berpindah. Di halaman yang baru, tekan tombolnya sekali lagi bila browser meminta izin sensor. Tombol itu hilang setelah data gerak benar-benar diterima.
> * Sertifikat tersimpan di `data/` dan dipakai ulang; dibuat baru bila IP laptop berubah atau hampir kedaluwarsa. `key.pem` + `cert.pem` di folder proyek (misalnya dari `mkcert`) akan diutamakan.
> * Jika halaman HTTPS tidak terbuka di HP, izinkan Node.js di Windows Firewall untuk port 3443. Port bisa diganti lewat variabel `HTTPS_PORT`.
> * Tanpa sensor, semua mini-game tetap bisa dimainkan dengan tombol sentuh.

---

## 3. Ringkasan Tahapan Pengembangan

### Tahap 1 — Satu Peliharaan (Single Pet + Pocket Controller)
Fokus membangun fondasi simulasi *virtual pet* dan interaksi *dual-screen*.
* **Siklus Hidup & Evolusi:** `Telur` → `Bayi` → `Remaja` → `Dewasa` (bercabang menjadi **Chippy Bersayap** jika *Care Score* $\ge 60\%$, atau **Chippy Santai** jika $< 60\%$). Badannya membesar di tiap tahap: Bayi 0,72, Remaja 0,92, Dewasa 1,3 (`BODY_SIZE` di `public/chippy.js`). Ukuran ini hanya gambar; jangkauan tangkap di mini-game tetap sama.
* **5 Statistik Utama:** Kenyang (*Hunger*), Bahagia (*Happiness*), Bersih (*Cleanliness*), Energi (*Energy*), dan Disiplin (*Discipline*).
* **Mekanik Perawatan:** Memberi makan, membersihkan kotoran (maks. 3), main bola pantul, mengobati saat sakit, menjawab panggilan perhatian, serta mode tidur siang/malam.
* **Mode Kecepatan:** **Demo Cepat** untuk pengujian evolusi dalam hitungan menit, dan **Santai (harian)** yang 100x lebih lambat: Kenyang penuh habis dalam ±4,5 jam dan Chippy dewasa ±5 jam setelah menetas.
* **Obat:** Menyembuhkan sakit sekaligus menaikkan Kenyang dan Bersih ke minimal 30 agar tidak langsung kambuh.
* **Telur Baru:** Mengulang dari telur, tetapi Koin, Rekor, dan pengaturan tetap tersimpan. Reset, ganti nama, dan ganti kecepatan hanya bisa dari layar laptop.
* **Kontrol HP:** Area sentuh (*ketuk, usap, swipe atas*), tombol perawatan, dan sensor gerak (goyang, miring, timang). Tombol klasik `A` Pilih, `B` OK, `C` Batal bisa dimunculkan dari menu *Lainnya*.

### Tahap 2 — Mode Co-Parenting (2 HP Merawat 1 Chippy)
Mengembangkan server agar dua HP bisa merawat satu peliharaan secara kolaboratif.
* **2 Slot Pengasuh:** **Biru** dan **Oranye**, dengan pilihan nama cepat (*Kakak / Adik / Ayah / Bunda*) dan warna controller yang mengikuti pilihan.
* **Auto-Reconnect:** Menggunakan `clientId` di `localStorage` agar HP otomatis kembali ke slotnya saat *refresh*, disertai tombol **Lepas** di *Catatan untuk orang tua* pada layar laptop.
* **Interaksi Kolaboratif:**
  * **Kombo Kompak:** Aksi perawatan bergantian oleh 2 pengasuh dalam $\le 6$ detik (+Bahagia, +Disiplin, +Bond, +Koin).
  * **Peluk Bareng:** Keduanya mengelus layar HP dalam $\le 3$ detik.
  * **Operan Bola Kompak:** Keduanya melempar bola bergantian dalam $\le 5$ detik.
  * **Panggil Teman (*Ping*):** Tombol pesan cepat di menu *Lainnya* (*Kasih makan*, *Bersihkan*, *Main yuk*, *Tidurkan*) yang memunculkan balon pesan di layar laptop dan getaran di HP pasangan.
* **Kerja Sama di Layar Laptop:** Panel samping menampilkan **Kekompakan** (*Bond*) dan 3 **Misi** harian; porsi kontribusi dan log aktivitas ada di *Catatan untuk orang tua*. Misi berganti tengah malam waktu laptop; hadiah tiap misi sekali per hari walau misi diulang.
* **Blended Tilt:** Jika kedua HP memiringkan perangkat bersamaan, server mengambil rata-rata lembut agar gerakan Chippy tetap stabil.

### Tahap 3 — Mini-Game Motion & Sistem Koin
Menambahkan aktivitas singkat berhadiah **Koin (`🪙`)** dan **Rekor Terbaik** yang tersimpan di `pet-state.json`.
* **Aba-aba 3-2-1:** Setiap permainan diawali hitungan 3 detik beserta petunjuk singkat, termasuk tombol keyboard di layar laptop. Waktu dan input baru dihitung setelahnya.
* **Mini-Game 1: 🍎 Tangkap Camilan (25 detik)**
  * Apel, stroberi, bintang emas, dan kotoran jatuh dari atas kamar.
  * Gerakkan Chippy ke kiri/kanan dan gunakan **Dash** untuk lari 65% lebih cepat dengan jangkauan tangkap lebih lebar selama ±0,5 detik (isi ulang 1,4 detik).
* **Mini-Game 2: 🫧 Gelembung Raksasa (15 detik)**
  * Pompa gelembung sabun di tengah kamar hingga mencapai $100\%$ sebelum mengempis dan waktu habis.
  * Bisa dimainkan tanpa HP: klik gelembung atau tekan `Spasi` cepat-cepat di laptop. Tombol hasil terkunci 0,9 detik agar tidak ikut terklik.
  * Bergantian memompa dengan pasangan dalam $\le 1.2$ detik mengaktifkan **Kompak x1.4**.
* **Hasil & Keluar dari HP:** Saat bermain ada tombol **Keluar**; setelah selesai muncul **Main Lagi** (atau `B`) dan **Tutup** (atau `C`), sama seperti di laptop.
* **Layar Penuh:** Tombol `⛶ Layar Penuh` atau tombol `F` di laptop membesarkan kamar, dengan tombol perawatan di bawah serta koin, mini-game, dan Toko di kanan atas.
* **Adaptasi UI Otomatis:** Layar HP otomatis beralih ke antarmuka kontrol mini-game saat dimulai, lengkap dengan tombol sentuh cadangan dan dukungan keyboard di laptop.

### Tahap 4 — Mode Penitipan (*Daycare*) & `lastSavedAt`
Menambahkan perlindungan agar pemakaian harian di laptop lebih aman dan bebas stres.
* **Penitipan Manual:** Tombol `🏠 Titipkan` / `👋 Jemput` di laptop maupun HP untuk menjeda seluruh simulasi (stat, umur, kotoran, panggilan) kapan saja. Selama dititipkan, aksi perawatan dan mini-game dinonaktifkan. Hanya keluar bila dijemput, termasuk setelah server dimulai ulang.
* **Auto-Idle (5 Menit):** Jika tidak ada layar laptop maupun HP yang terhubung selama 5 menit, Chippy otomatis masuk Penitipan dan keluar lagi saat layar dibuka.
* **Pemulihan Saat Laptop Mati (`lastSavedAt`):** Menyimpan *timestamp* terakhir saat server ditutup (`SIGINT`/`SIGTERM`/`SIGHUP`) maupun saat simpan berkala. Tersedia dua kebijakan saat laptop kembali menyala setelah $\ge 2$ menit:
  * **Penitipan Aman (Default):** Stat Chippy utuh 100%.
  * **Simulasi Ringan:** Stat turun perlahan (per jam: Kenyang 5, Bahagia 4, Bersih 4, Energi 2) dengan batas aman minimal $35\%$ dan tidak jatuh sakit. Jika Chippy sudah dititipkan sebelum laptop mati, stat tetap utuh.

### Tahap 5 — Toko, Aksesori & Dekorasi Kamar
Koin dari mini-game dan misi kini bisa dibelanjakan lewat tombol `🛍️ Toko` di laptop maupun HP.
* **Camilan (langsung dimakan):** Kue Kering (8), Jus Energi (15), Kue Stroberi (18), serta 3 camilan bereaksi lucu: **Cabai Pedas** (10), **Lemon Asam** (10), dan **Es Krim Dingin** (12). Dihitung sebagai aksi memberi makan untuk misi dan kombo. Pembelian camilan biasa ditolak tanpa memotong koin saat stat terkait sudah penuh, sedangkan camilan bereaksi lucu tetap bisa dimakan kapan saja selama Chippy bangun.
* **Warna Badan Chippy:** 6 pilihan warna tubuh — Mint Ceria (gratis), Biru Langit (50), Kuning Lemon (50), Persik Hangat (60), Ungu Lavender (60), dan Pink Stroberi (75). Berubah otomatis di layar laptop, HP, dan saat mengintip dari rumah Penitipan.
* **Aksesori:** Kepala (Topi Pesta 40, Kupluk 60, Mahkota 150), Wajah (Kacamata Bulat 45, Kacamata Hitam 70), Leher (Pita Merah 35, Syal Hangat 60). Satu per slot; bisa dilepas dan dipakai lagi. Halo dan bando bawaan disembunyikan saat memakai topi.
* **Tema Kamar:** Kamar Ceria (gratis), Bawah Laut (120), Taman Sakura (120), Luar Angkasa (180).
* **Kepemilikan:** Barang milik keluarga, jadi tetap ada setelah *Telur Baru*. Harga, saldo, dan kepemilikan selalu diperiksa server.
* **Menambah barang:** Tambahkan entri di `catalog.js`, lalu gambar (`ACCESSORY_ART`), warna tubuh (`BODY_COLORS`), atau tema (`ROOM_THEMES`) dengan `id` yang sama di `public/shop.js`.

### Tahap 6 — Interaksi Ekspresif, Reaksi Lucu, Benda Interaktif & Opsi Ramah Sensorik
Dirancang agar umpan balik sebab-akibat lebih kaya, lucu, dan nyaman untuk eksplorasi santai (ramah sensorik).
* **Mengusap dengan Tangan & Kegirangan (*Giggle*):** Saat diusap, muncul tangan SVG yang mengayun lembut di atas kepala Chippy (manset mengikuti warna pengasuh), badan memipih hangat (*squish*), mulut tertawa terbuka, dan pipi makin merona disertai suara `purr`. Usapan ke-5 beruntun memicu reaksi **kegirangan (`giggle`)** dengan mata `> <`, lompat goyang, partikel `💖 ✨ 🎵 😆`, dan suara cekikikan.
* **Reaksi Lucu Camilan, Mandi & Mini-Game:**
  * 🌶️ **Cabai Pedas:** Muka memerah (`🥵`), mata melotot, mulut `O`, melompat kepedasan + suara `spicy`.
  * 🍋 **Lemon Asam:** Mata menyipit `> <` (`😖`), mulut keriting, badan mengkerut bergetar + suara `sour`.
  * 🍦 **Es Krim Dingin:** Semu biru es (`🥶`), menggigil cepat, salju `❄️` + suara `cold`.
  * 🫧 **Mandi Busa:** Chippy mengibaskan badan cepat kiri-kanan + suara cipratan `splash`.
  * Di *Tangkap Camilan*, selain Pup (`💩`), kini ikut jatuh juga 🌶️ Cabai dan 🍦 Es Krim (+20 poin) yang langsung memicu reaksi lucu di tengah permainan.
* **5 Benda Kamar Interaktif:** Bebek karet (`quack`), lampu dinding (nyala/mati `click`), jendela kamar (burung/kupu-kupu/ikan/bintang jatuh sesuai tema), tanaman pot (mekar bunga), dan rak mainan (melodi kotak musik `twinkle`).
* **Opsi Ramah Sensorik (`⚙️ Pengaturan`):**
  * **Slider Volume Terpisah:** Volume musik dan volume efek suara (`0%–100%`) tersimpan di browser dengan pratinjau nada lembut.
  * **Mode Main Bebas (tanpa sakit):** Menjaga seluruh stat minimal `50%`, menyembuhkan dan mencegah Chippy jatuh sakit, serta tidak mengurangi disiplin saat panggilan terlewat.

### Tahap 7 — Versi PWA Mandiri (`docs/`) & Main Bareng Online Antar HP
Memungkinkan game di-install sebagai aplikasi (PWA) di HP, tablet, maupun laptop dan dimainkan **offline** maupun **online bareng teman jarak jauh** tanpa server sendiri.
* Seluruh simulasi, mini-game (dengan *real delta time*), toko, misi harian solo (*Beri makan 2x*, *Elus sampai tertawa*, *Main 1 mini-game*), dan opsi ramah sensorik berjalan di `docs/local-engine.js` dengan penyimpanan `localStorage`.
* **5 Pilihan Jenis Hewan (`species`) & Fondasi Multi-Pet SVG (`docs/chippy.js`):** Pemain baru (atau lewat `⚙️ Pengaturan → 🐾 Ganti Hewan`) dapat memilih 1 dari 5 jenis hewan: **🐰 Kelinci**, **🐱 Kucing**, **🐶 Anjing**, **🐻 Beruang**, atau **🦕 Dino** — seluruhnya mendukung 6 warna badan, semua aksesori, tangan mengusap, dan reaksi lucu. Rendering SVG kini berbasis `data-part` (tanpa bentrok ID) sebagai fondasi Mode Playdate multi-hewan.
* **🌳 Jalan-Jalan ke Taman (`docs/walk.js`):** Mode eksplorasi santai *side-scrolling* 3 zona (**Halaman Rumah**, **Taman Bermain**, **Tepi Kolam**) tanpa batas waktu dan tanpa kalah. Pemain dapat berjalan (ketuk tanah, tombol sentuh `◀`/`▶`, panah `←`/`→`, atau miringkan HP) dan melompat (`⬆️ LOMPAT` / `Spasi`) untuk mengumpulkan **🪙 Koin**, **🍎 Apel**, **🍓 Stroberi**, dan **⭐ Bintang**; berinteraksi dengan **kotak surat**, **pohon apel** (menjatuhkan buah & koin), **trampolin** (lompatan tinggi), dan **3 semak kejutan** yang memicu bonus bintang, kupu-kupu (*giggle*), camilan pedas/dingin (`🥵`/`🥶`), atau prank pup mainan (`💩` + *splat* tanpa penalti). Dilengkapi musik latar santai (`walk` di `docs/audio.js`).
* Dilengkapi `manifest.json`, `sw.js`, ikon `192px` & `512px`, kontrol sentuh mini-game di layar (termasuk di mode Layar Penuh HP), sensor gerak HTTPS otomatis, tombol `📲 Pasang`, serta tombol **Simpan / Muat File Progres (JSON)** di `⚙️ Pengaturan`.
* **Main Bareng Online (`docs/multiplayer.js`):** Menggunakan koneksi langsung WebRTC (*PeerJS*) lewat tombol **`👥 Main Bareng`** (maks. 4 pemain: Biru, Oranye, Ungu, Hijau) dengan **2 pilihan mode** saat membuat ruang:
  1. **🤝 Rawat Bareng (1 Hewan Bersama):** Semua pemain merawat 1 peliharaan milik pemilik ruang secara kolaboratif, lengkap dengan *Chat*, *Ping*, ganti nama di dalam ruang, mini-game bersama (dengan prioritas tombol sentuh anti-lag), dan **Oper Ruang ke Teman**.
  2. **🎉 Playdate (Bawa Hewan Sendiri):** Setiap pemain membawa peliharaan masing-masing (beda jenis, warna, dan aksesori) ke 1 kamar bersama yang mengikuti tema pemilik ruang. Progres & koin tetap tersimpan di HP masing-masing, hewan teman tampil lengkap dengan papan nama, reaksi lucu teman terlihat langsung, bisa **jalan-jalan bebas di kamar** (ketuk lantai, panah `←`/`→` di laptop, atau miringkan HP) dan posisi jalan tersinkron ke semua teman, **auto-sapa `👋 💕` saat dua hewan berdekatan**, **menu mini saat ketuk hewan teman** (`❤️ Elus`, `🌶️ Cabai`, `🍦 Es Krim`, `💩 Pup Mainan`), **💃 Pesta Bareng** (lampu disko + joget bersama), **bola pantul bersama**, **stiker chat melayang di atas kepala hewan**, **🏁 Lomba Tangkap Camilan Serentak** (tiap pemain menggerakkan hewannya sendiri 60fps tanpa lag + papan juara lucu *Raja Buah* / *Kena Pup!*), dan ngobrol lewat `💬 Chat`. Dilengkapi *heartbeat* 8 detik dan sambung ulang otomatis agar tidak mudah keluar sendiri saat sinyal HP sempat putus.
* **Tamu otomatis mengikuti mode ruang** saat bergabung menggunakan Kode Ruang 4 huruf atau link WhatsApp `?room=XXXX`.

### Musik & Efek Suara
* Lagu berganti sesuai keadaan: siang, tidur (kotak musik), Tangkap Camilan, dan Gelembung Raksasa. Musik siang berubah warna dan tempo mengikuti tema kamar, dan terdengar teredam saat Chippy di Penitipan.
* Tombol `🎵 Musik` dan `🔊 Efek` terpisah di laptop. Browser baru mengizinkan suara setelah halaman diklik sekali.
* Lagu ditulis sebagai not di `TRACKS` pada `public/audio.js`.

### Tampilan Ramah Anak
Dirancang agar anak yang belum lancar membaca tetap tahu harus menekan apa.
* **Chippy menyampaikan kebutuhannya:** Balon gambar di laptop dan kalimat pendek di HP ("Aku lapar!"). Hanya satu kebutuhan yang tampil, dengan urutan: telur → tidur/bangun → sakit → lapar → kotoran → mandi → mengantuk → bosan → minta dielus. Aturannya ada di `chippyNeed()` pada `public/chippy.js`.
* **Tombol sekaligus meter:** Makan, Mandi, Main, Tidur, dan Obat menampilkan isinya masing-masing. Tombol yang dibutuhkan melompat dan berbingkai kuning; meter di bawah 40% menjadi merah; tombol yang belum bisa dipakai menjadi abu-abu.
* **Chippy di HP:** Digambar sama seperti di laptop, termasuk aksesorinya, dan melompat senang setelah dirawat.
* **Pengaturan terpisah:** Nama, kecepatan, kebijakan saat laptop mati, ulangi misi, dan telur baru ada di `⚙️ Pengaturan`. Telur baru harus **ditahan 1,5 detik** agar tidak terpencet.
* **Catatan untuk orang tua:** Bagian lipat di bawah layar laptop berisi pengasuh, porsi kontribusi, umur, disiplin, rata-rata perawatan, dan aktivitas terakhir.
* **QR otomatis terlipat** setelah dua HP terhubung. Pesan di HP melayang di atas sehingga tombol tidak bergeser.
* Animasi berulang dimatikan bila perangkat memakai setelan *kurangi gerakan*.

---

## 4. Pemetaan Kontrol

| Mode | Sentuh di HP (HTTP / HTTPS) | Sensor Gerak HP (HTTPS) | Keyboard Laptop |
| :--- | :--- | :--- | :--- |
| **Telur** | Ketuk telur atau `Hangatkan telur` | Goyang HP | Klik telur atau `Hangatkan telur` |
| **Normal (Sadar)** | Usap (elus), tombol perawatan, usap ke atas (lempar bola) | Miringkan HP (jalan), Goyang (aksi aktif) | Klik tombol perawatan, klik Chippy (elus) |
| **Tidur** | Usap pelan di layar | Ayun pelan kiri-kanan (*menimang*) | Klik `☀️ Bangun` |
| **🍎 Tangkap Camilan** | Tahan `◀ KIRI` / `▶ KANAN` + tap `⚡ DASH` | Miringkan HP + Goyang untuk *Dash* | `A`/`D` (atau Panah) + `Spasi` |
| **🫧 Gelembung Raksasa** | Ketuk cepat tombol besar `🫧` | Goyang HP secepatnya | Klik cepat gelembung/kamar, atau tekan cepat `Spasi` |

Tombol `F` di laptop membuka dan menutup layar penuh.

**Catatan teknis:** Mini-game dihitung per langkah 50 ms. Di Windows langkah itu berjalan sekitar 62 ms, sehingga permainan 25 detik berlangsung kira-kira 31 detik menurut jam.

---

## 5. Rencana Pengembangan Berikutnya (Roadmap)

1. **Mode Playdate (2 Peliharaan di 1 Ruangan):** Memperluas struktur `pet` tunggal menjadi daftar `pets[]` agar dua HP bisa membawa peliharaan masing-masing ke satu ruang tamu untuk saling menyapa dan bermain.
2. **Opsi Deployment:** Mempertimbangkan *deployment* web/cloud jika kelak ingin dimainkan tanpa laptop.