'use strict';
// "Remember me": where the launcher keeps the signed-in session between runs (Roy 30.10).
// What is kept: the Supabase refresh token (and who it belongs to, for the greeting), nothing else; never the password.
// Where: one file in the launcher's state folder (<userData>/launcher/account.dat, e.g. %APPDATA%\SerpentsOath\launcher),
// its content encrypted with the operating system's own secure storage through Electron's safeStorage:
//   Windows: DPAPI (bound to the Windows user account)   macOS: a key in the Keychain   Linux: libsecret / KWallet.
// When the OS offers none (Linux without a keyring: safeStorage's 'basic_text' backend, or encryption unavailable), the
// file is still written, readable only by the user (mode 0600), and the launcher says so (mode() === 'file').
const fs = require('fs');
const path = require('path');

function createVault({ file, safeStorage = null, platform = process.platform }) {
  const backend = () => { try { return platform === 'linux' && safeStorage && safeStorage.getSelectedStorageBackend ? safeStorage.getSelectedStorageBackend() : null; } catch { return null; } };
  const osCrypt = () => { try { return !!(safeStorage && safeStorage.isEncryptionAvailable()); } catch { return false; } };
  // 'os' when the OS keeps the key, else 'file'
  const mode = () => (osCrypt() && !['basic_text', 'unknown'].includes(backend() || '') ? 'os' : 'file');

  function save(obj) {
    const json = JSON.stringify(obj);
    const enc = osCrypt();
    const rec = enc ? { v: 1, enc: 'os', mode: mode(), data: safeStorage.encryptString(json).toString('base64') } : { v: 1, enc: 'none', mode: 'file', data: json };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(rec), { mode: 0o600 });
    fs.renameSync(tmp, file);
    try { fs.chmodSync(file, 0o600); } catch { /* Windows: the user profile's own permissions */ }
    return rec.mode;
  }
  function load() {
    let rec;
    try { rec = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
    try {
      if (rec && rec.enc === 'os') return osCrypt() ? JSON.parse(safeStorage.decryptString(Buffer.from(rec.data, 'base64'))) : null;
      if (rec && rec.enc === 'none') return JSON.parse(rec.data);
    } catch { /* another user's or another machine's file, or damaged: forgotten */ }
    clear();
    return null;
  }
  function clear() { try { fs.rmSync(file, { force: true }); } catch { /* */ } try { fs.rmSync(file + '.tmp', { force: true }); } catch { /* */ } }
  return { save, load, clear, mode, file };
}

module.exports = { createVault };
