'use strict';
// Actualizare ușoară: o singură comandă (`utmai update`) pe orice tip de instalare, plus o notificare
// discretă la pornire când repo-ul public are o versiune mai nouă.
//
// Notificarea NU întârzie pornirea: citește ultima valoare din cache (~/.utmai/update-check.json) și
// reîmprospătează cache-ul în fundal, cel mult o dată la 24 h. Cererea duce doar un GET pe un fișier
// public (package.json) — nicio informație despre utilizator. Se oprește cu UTMAI_NO_UPDATE_CHECK=1.

const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');

const REPO = 'cybercordev/utmai-cli';
const BRANCH = 'main';
const RAW_PACKAGE_URL = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/package.json`;
// Tarball de pe GitHub: nu cere `git` instalat (spre deosebire de git+https) și merge la fel pe Windows.
const INSTALL_SPEC = `https://github.com/${REPO}/tarball/${BRANCH}`;
const CACHE_FILE = path.join(os.homedir(), '.utmai', 'update-check.json');
const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;

const installDir = path.resolve(__dirname, '..');
const currentVersion = () => require('../package.json').version;

/** Compară „1.10.0" cu „1.9.2" numeric pe părți. >0 dacă a e mai nou decât b. */
function compareVersions(a, b) {
  const pa = String(a).split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** npm = instalat global (în node_modules); git = clone de repo (folderul sau un părinte are .git). */
function installKind() {
  if (installDir.split(path.sep).includes('node_modules')) return 'npm';
  for (let d = installDir; ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.git'))) return 'git';
    if (path.dirname(d) === d) return 'unknown';
  }
}

function readCache() {
  try { return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch { return {}; }
}

function writeCache(obj) {
  try {
    fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(obj));
  } catch { /* cache-ul e un confort, nu o cerință */ }
}

function fetchLatestVersion(timeoutMs = 3000) {
  return new Promise((resolve) => {
    const req = https.get(RAW_PACKAGE_URL, { timeout: timeoutMs, headers: { 'User-Agent': 'utmai-cli' } }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return resolve(null); }
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => { try { resolve(JSON.parse(body).version || null); } catch { resolve(null); } });
    });
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
  });
}

/**
 * La pornire: întoarce textul notificării (sau null) din cache, fără rețea pe calea critică, și
 * pornește reîmprospătarea cache-ului în fundal dacă a trecut o zi.
 */
function checkInBackground() {
  if (process.env.UTMAI_NO_UPDATE_CHECK) return null;
  const cache = readCache();
  if (!cache.checkedAt || Date.now() - cache.checkedAt > CHECK_EVERY_MS) {
    fetchLatestVersion().then(v => { if (v) writeCache({ checkedAt: Date.now(), latest: v }); });
  }
  if (cache.latest && compareVersions(cache.latest, currentVersion()) > 0) {
    return `Versiune nouă: ${cache.latest} (ai ${currentVersion()}). Rulează: utmai update`;
  }
  return null;
}

module.exports = {
  REPO, BRANCH, INSTALL_SPEC, installDir, currentVersion, compareVersions, installKind,
  fetchLatestVersion, checkInBackground, readCache, writeCache,
};
