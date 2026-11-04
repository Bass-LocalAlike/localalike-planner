function keyBytes() {
  const encoded = process.env.META_ENCRYPTION_KEY;
  if (!encoded) throw new Error("Secure connection storage is not configured");
  const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  if (bytes.length !== 32) throw new Error("Secure connection storage is invalid");
  return bytes;
}

export async function encryptValue(value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey("raw", keyBytes(), "AES-GCM", false, ["encrypt"]);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value)));
  return `${toBase64(iv)}.${toBase64(encrypted)}`;
}

export async function decryptValue(value: string) {
  const [ivText, encryptedText] = value.split(".");
  if (!ivText || !encryptedText) throw new Error("Stored connection value is invalid");
  const key = await crypto.subtle.importKey("raw", keyBytes(), "AES-GCM", false, ["decrypt"]);
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(ivText) }, key, fromBase64(encryptedText));
  return new TextDecoder().decode(decrypted);
}

function toBase64(value: Uint8Array) {
  // Avoid exceeding the engine argument limit on encrypted Page snapshots.
  let binary = "";
  for (let offset = 0; offset < value.length; offset += 8192) {
    binary += String.fromCharCode(...value.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}
function fromBase64(value: string) { return Uint8Array.from(atob(value), (character) => character.charCodeAt(0)); }
