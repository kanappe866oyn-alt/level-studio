// (2026-12-12, ch.77) Keeps the desktop sign-in token on disk, encrypted with the OS (safeStorage = DPAPI
// on Windows). Without OS encryption nothing is written and the sign-in lasts only for this run.
import fsDefault from 'node:fs/promises';

export function createAccountStore({ file, safeStorage, fs = fsDefault }) {
  return {
    async read() {
      try { return safeStorage.decryptString(await fs.readFile(file)) || null; } catch { return null; }
    },
    async write(token) {
      if (!safeStorage.isEncryptionAvailable()) return false;
      try { await fs.writeFile(file, safeStorage.encryptString(token)); return true; } catch { return false; }
    },
    async clear() {
      await fs.rm(file, { force: true });
    },
  };
}
