// (2026-12-12, ch.77) Random tokens and hashes for sign-in. WebCrypto only, so the same code runs in
// Cloudflare Pages Functions and in node --test.
const encoder = new TextEncoder();

export function base64Url(bytes) {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text) {
  const plain = atob(text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '='));
  return Uint8Array.from(plain, char => char.charCodeAt(0));
}

/** 32 random bytes as base64url (43 characters). */
export function newToken() {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

const digest = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)));

export async function sha256Hex(text) {
  return Array.from(await digest(text), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function sha256Base64Url(text) {
  return base64Url(await digest(text));
}
