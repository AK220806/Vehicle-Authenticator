import fs from 'fs';
import { DB_PATH, seedDatabase } from './seed.js';

let cache = null;

export function getDb() {
  if (cache) return cache;
  if (!fs.existsSync(DB_PATH)) {
    cache = seedDatabase();
    return cache;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  if (parsed.seed_version !== 'tcr-v3') {
    cache = seedDatabase();
    return cache;
  }
  cache = parsed;
  return cache;
}

export function saveDb(nextDb) {
  cache = nextDb;
  fs.writeFileSync(DB_PATH, JSON.stringify(cache, null, 2), 'utf8');
}

export function resetDb() {
  cache = seedDatabase();
  return cache;
}

export function sanitizeProfile(profile) {
  if (!profile) return null;
  const { password_hash, ...safe } = profile;
  return safe;
}
