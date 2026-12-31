# 🥚 Neo Tamagotchi — Dokumentasi Pengembangan

**Neo Tamagotchi** adalah game *virtual pet* modern berbasis web dengan konsep **dual-screen** di jaringan Wi-Fi lokal. Layar laptop/TV berfungsi sebagai kamar hidup tempat **Chippy** tumbuh dan bermain, sementara HP berubah menjadi *pocket controller* ala Tamagotchi klasik (lengkap dengan 3 tombol A/B/C, area sentuh, dan sensor gerak).

---

## 1. Arsitektur & Tech Stack

* **Backend / Host Server:** Node.js + Express + Socket.io
* **Koneksi Lokal:** QR Code otomatis (`qrcode`) menuju alamat IP Wi-Fi lokal
* **Frontend:** HTML5, CSS3, JavaScript murni, dan grafis SVG vektor (tanpa CDN luar agar tetap ringan dan berjalan di jaringan lokal)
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
└── public/
    ├── index.html             # Layar Utama (Kamar Chippy, Dashboard Co-Parenting, Mini-Game)
    ├── controller.html        # Layar Pocket Controller di HP (Sentuh + Sensor Gerak)
    ├── shop.js                # Komponen toko bersama, gambar aksesori, dan warna tema
    ├── audio.js               # Musik latar dan efek suara (Web Audio, tanpa file audio)
    └── shop.css               # Gaya jendela toko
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
> * Di HP, tekan **Aktifkan Sensor → Lanjut**, lalu setujui peringatan sertifikat. Peringatan muncul karena sertifikatnya dibuat laptop sendiri. Nama dan slot ikut berpindah.
> * Sertifikat tersimpan di `data/` dan dipakai ulang; dibuat baru bila IP laptop berubah atau hampir kedaluwarsa. `key.pem` + `cert.pem` di folder proyek (misalnya dari `mkcert`) akan diutamakan.
> * Jika halaman HTTPS tidak terbuka di HP, izinkan Node.js di Windows Firewall untuk port 3443. Port bisa diganti lewat variabel `HTTPS_PORT`.
> * Tanpa sensor, semua mini-game tetap bisa dimainkan dengan tombol sentuh.

---

## 3. Ringkasan Tahapan Pengembangan

### Tahap 1 — Satu Peliharaan (Single Pet + Pocket Controller)
Fokus membangun fondasi simulasi *virtual pet* dan interaksi *dual-screen*.
* **Siklus Hidup & Evolusi:** `Telur` → `Bayi` → `Remaja` → `Dewasa` (bercabang menjadi **Chippy Bersayap** jika *Care Score* $\ge 60\%$, atau **Chippy Santai** jika $< 60\%$).
* **5 Statistik Utama:** Kenyang (*Hunger*), Bahagia (*Happiness*), Bersih (*Cleanliness*), Energi (*Energy*), dan Disiplin (*Discipline*).
* **Mekanik Perawatan:** Memberi makan, membersihkan kotoran (maks. 3), main bola pantul, mengobati saat sakit, menjawab panggilan perhatian, serta mode tidur siang/malam.
* **Mode Kecepatan:** **Demo Cepat** untuk pengujian evolusi dalam hitungan menit, dan **Santai (harian)** yang 100x lebih lambat: Kenyang penuh habis dalam ±4,5 jam dan Chippy dewasa ±5 jam setelah menetas.
* **Obat:** Menyembuhkan sakit sekaligus menaikkan Kenyang dan Bersih ke minimal 30 agar tidak langsung kambuh.
* **Telur Baru:** Mengulang dari telur, tetapi Koin, Rekor, dan pengaturan tetap tersimpan. Reset, ganti nama, dan ganti kecepatan hanya bisa dari layar laptop.
* **Kontrol HP:** 5 ikon menu atas, area sentuh (*ketuk, usap, swipe atas*), 3 tombol fisik virtual (`A` Pilih, `B` OK, `C` Batal), serta dukungan sensor gerak (goyang, miring, timang).

### Tahap 2 — Mode Co-Parenting (2 HP Merawat 1 Chippy)
Mengembangkan server agar dua HP bisa merawat satu peliharaan secara kolaboratif.
* **2 Slot Pengasuh:** **Pengasuh 1 (Biru)** dan **Pengasuh 2 (Coral)** dengan pilihan nama cepat (*Ayah / Bunda / Kakak*) dan tema warna casing telur yang berbeda di tiap HP.
* **Auto-Reconnect:** Menggunakan `clientId` di `localStorage` agar HP otomatis kembali ke slotnya saat *refresh*, disertai tombol **Lepas** dari layar laptop.
* **Interaksi Kolaboratif:**
  * **Kombo Kompak:** Aksi perawatan bergantian oleh 2 pengasuh dalam $\le 6$ detik (+Bahagia, +Disiplin, +Bond, +Koin).
  * **Peluk Bareng:** Keduanya mengelus layar HP dalam $\le 3$ detik.
  * **Operan Bola Kompak:** Keduanya melempar bola bergantian dalam $\le 5$ detik.
  * **Colek Pasangan (*Ping*):** Tombol pesan cepat (*Makan?*, *Bersih!*, *Main yuk*, *Tidurin*) yang memunculkan balon pesan di layar laptop dan getaran di HP pasangan.
* **Dashboard Co-Parenting:** Menampilkan Level **Bond**, porsi kontribusi aksi, log aktivitas berwarna, dan 3 **Misi Bersama** harian (berganti tengah malam waktu laptop; hadiah tiap misi sekali per hari walau misi di-reset).
* **Blended Tilt:** Jika kedua HP memiringkan perangkat bersamaan, server mengambil rata-rata lembut agar gerakan Chippy tetap stabil.

### Tahap 3 — Mini-Game Motion & Sistem Koin
Menambahkan aktivitas singkat berhadiah **Koin (`🪙`)** dan **Rekor Terbaik** yang tersimpan di `pet-state.json`.
* **Mini-Game 1: 🍎 Tangkap Camilan (25 detik)**
  * Apel, stroberi, bintang emas, dan kotoran jatuh dari atas kamar.
  * Gerakkan Chippy ke kiri/kanan dan gunakan **Dash** untuk lari 65% lebih cepat dengan jangkauan tangkap lebih lebar selama ±0,5 detik (isi ulang 1,4 detik).
* **Mini-Game 2: 🫧 Gelembung Raksasa (15 detik)**
  * Pompa gelembung sabun di tengah kamar hingga mencapai $100\%$ sebelum mengempis dan waktu habis.
  * Bergantian memompa dengan pasangan dalam $\le 1.2$ detik mengaktifkan **Kompak x1.4**.
* **Hasil & Keluar dari HP:** Saat bermain ada tombol **Keluar**; setelah selesai muncul **Main Lagi** (atau `B`) dan **Tutup** (atau `C`), sama seperti di laptop.
* **Layar Penuh:** Tombol `⛶ Layar Penuh` atau tombol `F` di laptop membesarkan kamar, dengan stat, koin, mini-game, dan Toko di bilah bawah.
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
* **Camilan (langsung dimakan):** Kue Kering (8), Jus Energi (15), Kue Stroberi (18). Dihitung sebagai aksi memberi makan untuk misi dan kombo. Pembelian ditolak tanpa memotong koin saat Chippy masih telur, tidur, dititipkan, atau stat terkait sudah penuh.
* **Aksesori:** Kepala (Topi Pesta 40, Kupluk 60, Mahkota 150), Wajah (Kacamata Bulat 45, Kacamata Hitam 70), Leher (Pita Merah 35, Syal Hangat 60). Satu per slot; bisa dilepas dan dipakai lagi. Halo dan bando bawaan disembunyikan saat memakai topi.
* **Tema Kamar:** Kamar Ceria (gratis), Bawah Laut (120), Taman Sakura (120), Luar Angkasa (180).
* **Kepemilikan:** Barang milik keluarga, jadi tetap ada setelah *Telur Baru*. Harga, saldo, dan kepemilikan selalu diperiksa server.
* **Menambah barang:** Tambahkan entri di `catalog.js`, lalu gambar (`ACCESSORY_ART`) atau warna (`ROOM_THEMES`) dengan `id` yang sama di `public/shop.js`.

### Musik & Efek Suara
* Lagu berganti sesuai keadaan: siang, tidur (kotak musik), Tangkap Camilan, dan Gelembung Raksasa. Musik siang berubah warna dan tempo mengikuti tema kamar, dan terdengar teredam saat Chippy di Penitipan.
* Tombol `🎵 Musik` dan `🔊 Efek` terpisah di laptop. Browser baru mengizinkan suara setelah halaman diklik sekali.
* Lagu ditulis sebagai not di `TRACKS` pada `public/audio.js`.

---

## 4. Pemetaan Kontrol

| Mode | Sentuh di HP (HTTP / HTTPS) | Sensor Gerak HP (HTTPS) | Keyboard Laptop |
| :--- | :--- | :--- | :--- |
| **Telur** | Ketuk area tengah | Goyang HP | Klik/usap layar kamar |
| **Normal (Sadar)** | Usap (elus), Ikon atas, Tombol `A/B/C` | Miringkan HP (jalan), Goyang (aksi aktif) | Tombol perawatan cepat |
| **Tidur** | Usap pelan di layar | Ayun pelan kiri-kanan (*menimang*) | Tombol `🌙 Tidur` |
| **🍎 Tangkap Camilan** | Tahan `◀ KIRI` / `KANAN ▶` + tap `⚡ DASH!` | Miringkan HP + Goyang untuk *Dash* | `A`/`D` (atau Panah) + `Spasi` |
| **🫧 Gelembung Raksasa** | Tap cepat `🫧 GOYANG / TAP CEPAT!` | Goyang HP secepatnya | Tekan cepat `Spasi` |

---

## 5. Rencana Pengembangan Berikutnya (Roadmap)

1. **Mode Playdate (2 Peliharaan di 1 Ruangan):** Memperluas struktur `pet` tunggal menjadi daftar `pets[]` agar dua HP bisa membawa peliharaan masing-masing ke satu ruang tamu untuk saling menyapa dan bermain.
2. **Opsi Deployment:** Mempertimbangkan *deployment* web/cloud jika kelak ingin dimainkan tanpa laptop.