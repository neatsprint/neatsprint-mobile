import { getRandomBytes } from 'expo-crypto';

import { uuidv7 } from '@/lib/uuid';

export function newUuidv7(): string {
  return uuidv7(Date.now(), getRandomBytes(10));
}
