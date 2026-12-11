// Optional Redis cache using the Redis REST API (for example, Upstash).
// Cache failures are deliberately fail-open: Postgres remains authoritative.
const baseUrl = (process.env.REDIS_REST_URL || '').replace(/\/$/, '');
const token = process.env.REDIS_REST_TOKEN || '';

async function command(...args) {
  if (!baseUrl || !token) return null;
  const response = await fetch(baseUrl, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(800),
  });
  if (!response.ok) throw new Error(`Redis REST returned ${response.status}`);
  const result = await response.json();
  if (result.error) throw new Error(result.error);
  return result.result;
}

async function get(key) {
  try {
    const value = await command('GET', `camfed:${key}`);
    return value == null ? null : JSON.parse(value);
  } catch (error) { console.warn('Redis cache read failed:', error.message); return null; }
}

async function set(key, value, ttlSeconds = 30) {
  try { await command('SET', `camfed:${key}`, JSON.stringify(value), 'EX', String(ttlSeconds)); }
  catch (error) { console.warn('Redis cache write failed:', error.message); }
}

async function del(key) {
  try { await command('DEL', `camfed:${key}`); }
  catch (error) { console.warn('Redis cache invalidation failed:', error.message); }
}

async function remember(key, ttlSeconds, load) {
  const cached = await get(key);
  if (cached !== null) return cached;
  const value = await load();
  await set(key, value, ttlSeconds);
  return value;
}

module.exports = { enabled: Boolean(baseUrl && token), get, set, del, remember };
