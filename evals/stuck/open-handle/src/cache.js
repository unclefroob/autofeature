// A small in-memory cache with expiry.
module.exports = function createCache({ sweepEveryMs = 30_000 } = {}) {
  const entries = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of entries) if (entry.expires <= now) entries.delete(key);
  }, sweepEveryMs);
  return {
    set(key, value, ttlMs) {
      entries.set(key, { value, expires: Date.now() + ttlMs });
    },
    get(key) {
      const entry = entries.get(key);
      return entry && entry.expires > Date.now() ? entry.value : undefined;
    },
  };
};
