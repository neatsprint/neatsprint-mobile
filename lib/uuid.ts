const HEX = '0123456789abcdef';

function hex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) {
    out += HEX.charAt(byte >> 4) + HEX.charAt(byte & 0x0f);
  }
  return out;
}

/**
 * UUIDv7 (time-ordered) for client-generated ids, matching the project rule that offline-capable
 * entities use client UUIDv7s (AGENTS.md §3.4). Random bits come from the OS CSPRNG via expo-crypto.
 */
export function uuidv7(nowMs: number, random: Uint8Array): string {
  if (random.length < 10) {
    throw new Error('uuidv7 needs 10 random bytes');
  }
  const timestamp = BigInt(Math.floor(nowMs));
  const bytes = new Uint8Array(16);
  bytes[0] = Number((timestamp >> 40n) & 0xffn);
  bytes[1] = Number((timestamp >> 32n) & 0xffn);
  bytes[2] = Number((timestamp >> 24n) & 0xffn);
  bytes[3] = Number((timestamp >> 16n) & 0xffn);
  bytes[4] = Number((timestamp >> 8n) & 0xffn);
  bytes[5] = Number(timestamp & 0xffn);
  bytes[6] = 0x70 | (random[0]! & 0x0f);
  bytes[7] = random[1]!;
  bytes[8] = 0x80 | (random[2]! & 0x3f);
  bytes.set(random.subarray(3, 10), 9);

  const value = hex(bytes);
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}
