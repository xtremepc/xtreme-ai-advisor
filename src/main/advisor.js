const { memoryBudget } = require('../shared/budget');
const { buildCandidates, recommend } = require('../shared/recommend');

// Collega profilo + catalogo + classifica + statistiche HF → consigli. Non lancia mai verso la pagina:
// ogni sorgente è protetta; senza catalogo → {error: 'catalog'} col profilo.
// loaders = {catalog(), leaderboard(), hfStats(repos)}; detect() legge l'hardware.
function createAdvisor({ detect, loaders }) {
  let profilePromise = null;
  // L'hardware si legge una volta per sessione; un errore non resta in cache (il prossimo giro riprova).
  const getProfile = () => {
    if (!profilePromise) {
      const p = Promise.resolve().then(detect);
      profilePromise = p;
      p.catch(() => { if (profilePromise === p) profilePromise = null; });
    }
    return profilePromise;
  };

  const attempt = async (fn, fallback) => {
    try { return await fn(); } catch { return fallback; }
  };

  async function getData() {
    const profile = await attempt(getProfile, null);
    if (!profile) return { error: 'profile' };
    const budget = memoryBudget(profile);
    let loaded;
    try {
      loaded = await loaders.catalog();
    } catch {
      return { error: 'catalog', profile, budget };
    }
    const { catalog } = loaded;
    const lb = await attempt(() => loaders.leaderboard(), null);
    const repos = catalog.models.map((m) => m.hfRepo);
    const hfStats = await attempt(() => loaders.hfStats(repos), new Map());
    const candidates = buildCandidates(catalog, lb ? lb.rows : [], hfStats);
    const recommendations = recommend(candidates, budget, { diskFreeGb: profile.diskFreeGb, categories: catalog.categories });
    return {
      profile,
      budget,
      categories: catalog.categories,
      recommendations,
      status: {
        catalogSource: loaded.source,
        catalogUpdated: loaded.updated,
        lbFetchedAt: lb ? lb.fetchedAt : null,
        lbStale: !!(lb && lb.stale),
      },
    };
  }

  return { getProfile, getData, refresh: getData };
}

module.exports = { createAdvisor };
