const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(existingCodes: Set<string> = new Set()): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      const idx = Math.floor(Math.random() * ROOM_ALPHABET.length);
      code += ROOM_ALPHABET[idx];
    }
    if (!existingCodes.has(code)) {
      return code;
    }
  }
  return `TG${Math.floor(100 + Math.random() * 899)}`;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9]{4,6}$/.test(code);
}
