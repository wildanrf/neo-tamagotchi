// Sertifikat HTTPS buatan sendiri untuk jaringan lokal, supaya sensor gerak HP diizinkan browser.
const fs = require("fs");
const path = require("path");
const { X509Certificate } = require("crypto");
const selfsigned = require("selfsigned");

const DAY = 86400000;

function readPair(keyFile, certFile) {
  if (!fs.existsSync(keyFile) || !fs.existsSync(certFile)) return null;
  return { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) };
}

// Dipakai ulang selama masih berlaku dan cocok dengan IP, agar HP tidak perlu menyetujui terus
function stillValid(pair, ip) {
  try {
    const cert = new X509Certificate(pair.cert);
    return Date.parse(cert.validTo) - Date.now() > 7 * DAY && (ip === "localhost" || Boolean(cert.checkIP(ip)));
  } catch {
    return false;
  }
}

async function loadCertificate({ rootDir, dataDir, ip }) {
  // key.pem + cert.pem di folder proyek (misalnya dari mkcert) selalu diutamakan
  const custom = readPair(path.join(rootDir, "key.pem"), path.join(rootDir, "cert.pem"));
  if (custom) return custom;

  const keyFile = path.join(dataDir, "https-key.pem");
  const certFile = path.join(dataDir, "https-cert.pem");
  const saved = readPair(keyFile, certFile);
  if (saved && stillValid(saved, ip)) return saved;

  const altNames = [{ type: 2, value: "localhost" }, { type: 7, ip: "127.0.0.1" }];
  if (ip !== "localhost") altNames.push({ type: 7, ip });
  const pems = await selfsigned.generate([{ name: "commonName", value: "Neo Tamagotchi (lokal)" }], {
    keySize: 2048,
    algorithm: "sha256",
    notBeforeDate: new Date(Date.now() - DAY),
    notAfterDate: new Date(Date.now() + 365 * DAY),
    extensions: [
      { name: "basicConstraints", cA: false },
      { name: "keyUsage", digitalSignature: true, keyEncipherment: true },
      { name: "extKeyUsage", serverAuth: true },
      { name: "subjectAltName", altNames },
    ],
  });
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(keyFile, pems.private, { mode: 0o600 });
  fs.writeFileSync(certFile, pems.cert);
  return { key: pems.private, cert: pems.cert };
}

module.exports = { loadCertificate };
