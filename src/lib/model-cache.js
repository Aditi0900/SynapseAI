import { checkOllamaHealth } from '@/engine/ollama';

let cachedResult = null;
let cacheTimestamp = 0;
const CACHE_TTL = 30000;

export async function getModelHealth() {
  const now = Date.now();
  if (cachedResult !== null && now - cacheTimestamp < CACHE_TTL) {
    return cachedResult;
  }
  cachedResult = await checkOllamaHealth();
  cacheTimestamp = now;
  return cachedResult;
}

export function clearModelCache() {
  cachedResult = null;
  cacheTimestamp = 0;
}
