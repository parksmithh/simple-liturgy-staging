/**
 * Load scripture-pack-v1 JSON from versioned URLs (SW-cached).
 */

export function createScripturePackLoader({ urls, fetchImpl = globalThis.fetch, timeoutMs = 45000 }) {
  const packs = new Map();
  const inflight = new Map();

  async function loadEdition(editionId, { priority = "auto", reload = false } = {}) {
    if (packs.has(editionId)) return packs.get(editionId);
    if (inflight.has(editionId)) return inflight.get(editionId);
    const url = urls[editionId];
    if (!url) {
      const err = new Error(`No scripture pack URL for ${editionId}`);
      return Promise.reject(err);
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const promise = (async () => {
      const response = await fetchImpl(url, {
        signal: controller.signal,
        priority,
        cache: reload ? "reload" : "default",
      });
      if (!response.ok) throw new Error(`Scripture pack ${editionId} failed (${response.status})`);
      const pack = await response.json();
      if (pack?.schema !== "scripture-pack-v1" || pack.edition !== editionId || !pack.books || !Object.keys(pack.books).length) {
        throw new Error(`Unsupported scripture pack ${editionId}`);
      }
      packs.set(editionId, pack);
      return pack;
    })().finally(() => {
      clearTimeout(timeout);
      inflight.delete(editionId);
    });
    inflight.set(editionId, promise);
    return promise;
  }

  return {
    loadEdition,
    getCached(editionId) {
      return packs.get(editionId) || null;
    },
    async prefetchAll() {
      const ids = Object.keys(urls);
      await Promise.all(ids.map(id => loadEdition(id, { priority: "low" }).catch(() => null)));
    },
    clear() {
      packs.clear();
      inflight.clear();
    },
  };
}
