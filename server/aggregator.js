/**
 * Shared provider registry, bounded-concurrency event aggregator,
 * in-request caching hint coordinator, filtering, sorting, and pagination.
 */

import { gardensByTheBayProvider } from './providers/gardensByTheBay.js';
import { artsHouseGroupProvider } from './providers/artsHouseGroup.js';
import { singaporeCccProvider } from './providers/singaporeCcc.js';
import { wildRiceProvider } from './providers/wildRice.js';
import { singaporeArtMuseumProvider } from './providers/singaporeArtMuseum.js';
import { verifiedSportsSnapshotProvider, SNAPSHOT_VERIFIED_AT } from './providers/verifiedSportsSnapshot.js';
import { jamsOpenMicsSnapshotProvider, JAMS_SNAPSHOT_VERIFIED_AT } from './providers/jamsOpenMicsSnapshot.js';
import { deduplicateEvents, SINGAPORE_AREAS, VALID_CATEGORIES } from './dedupe.js';
import { runWithConcurrency, UpstreamFetchError } from './http.js';
import {
  getEventSortTimestamp,
  getSelectableWeekends,
  resolveWeekendWindow,
  sessionOverlapsWindow,
} from './weekend.js';

export const PROVIDERS = [
  gardensByTheBayProvider,
  artsHouseGroupProvider,
  singaporeCccProvider,
  wildRiceProvider,
  singaporeArtMuseumProvider,
  verifiedSportsSnapshotProvider,
  jamsOpenMicsSnapshotProvider,
];

// Lightweight ephemeral cache strictly to avoid redundant upstream bursts within a warm runtime
// (NOT relied upon for durable persistence across serverless cold starts).
const EPHEMERAL_CACHE_TTL_MS = 10 * 60 * 1000; // 10 min warm-instance reuse
const REFRESH_COOLDOWN_MS = 30 * 1000; // 30 sec refresh rate limit
let ephemeralCache = null;
let lastForcedRefreshMs = 0;

function safeErrorSummary(err) {
  if (err instanceof UpstreamFetchError) {
    return {
      code: err.code,
      statusCode: err.statusCode,
      message: err.message,
    };
  }
  return {
    code: 'UPSTREAM_ERROR',
    statusCode: null,
    message: 'Unable to retrieve listings from this source right now.',
  };
}

/**
 * Retrieve raw normalised events from all configured providers with bounded concurrency.
 */
async function collectAllProviderEvents({ window, forceRefresh = false, now = new Date() }) {
  const nowMs = Date.now();
  const canHonorRefresh = forceRefresh && nowMs - lastForcedRefreshMs >= REFRESH_COOLDOWN_MS;
  const refreshThrottled = forceRefresh && !canHonorRefresh;

  if (!canHonorRefresh && ephemeralCache && nowMs - ephemeralCache.cachedAtMs < EPHEMERAL_CACHE_TTL_MS) {
    return {
      ...ephemeralCache,
      servedFromCache: true,
      refreshThrottled,
    };
  }

  if (canHonorRefresh) {
    lastForcedRefreshMs = nowMs;
  }

  const retrievedAt = new Date().toISOString();
  const providerStatuses = [];
  const allEvents = [];

  await runWithConcurrency(PROVIDERS, 4, async (provider) => {
    if (!provider.isConfigured()) {
      providerStatuses.push({
        id: provider.id,
        name: provider.name,
        accessMethod: provider.accessMethod,
        attributionUrl: provider.attributionUrl,
        dataMode: provider.dataMode,
        status: 'unconfigured',
        configured: false,
        requiredEnvVars: provider.requiredEnvVars,
        eventCount: 0,
        statusCode: null,
        message: `Requires ${provider.requiredEnvVars.join(', ')} environment variable(s).`,
      });
      return;
    }

    const startMs = Date.now();
    try {
      const events = await provider.fetchEvents({ window, now });
      allEvents.push(...events);
      providerStatuses.push({
        id: provider.id,
        name: provider.name,
        accessMethod: provider.accessMethod,
        attributionUrl: provider.attributionUrl,
        dataMode: provider.dataMode,
        status: provider.dataMode === 'snapshot' ? 'snapshot' : 'ok',
        configured: true,
        requiredEnvVars: provider.requiredEnvVars,
        eventCount: events.length,
        statusCode: 200,
        latencyMs: Date.now() - startMs,
        snapshotVerifiedAt: provider.snapshotVerifiedAt || null,
        message:
          provider.dataMode === 'snapshot'
            ? `Verified snapshot (last checked ${provider.snapshotVerifiedAt})`
            : `Retrieved ${events.length} listing(s)`,
      });
    } catch (err) {
      const summary = safeErrorSummary(err);
      providerStatuses.push({
        id: provider.id,
        name: provider.name,
        accessMethod: provider.accessMethod,
        attributionUrl: provider.attributionUrl,
        dataMode: provider.dataMode,
        status: summary.code === 'TIMEOUT' ? 'timeout' : summary.code === 'AUTH_OR_ACCESS_DENIED' ? 'auth_error' : 'error',
        configured: true,
        requiredEnvVars: provider.requiredEnvVars,
        eventCount: 0,
        statusCode: summary.statusCode,
        latencyMs: Date.now() - startMs,
        message: summary.message,
      });
    }
  });

  const deduplicated = deduplicateEvents(allEvents);
  const liveProviders = providerStatuses.filter((s) => s.configured && s.dataMode === 'live');
  const liveOkCount = liveProviders.filter((s) => s.status === 'ok').length;
  const liveFailCount = liveProviders.filter((s) => s.status !== 'ok').length;
  const snapshotOkCount = providerStatuses.filter((s) => s.status === 'snapshot').length;

  const payload = {
    events: deduplicated,
    providerStatuses,
    retrievedAt,
    cachedAtMs: Date.now(),
    liveOkCount,
    liveFailCount,
    snapshotOkCount,
  };

  // Only warm-cache if at least one live provider succeeded
  if (liveOkCount > 0) {
    ephemeralCache = payload;
  }

  return {
    ...payload,
    servedFromCache: false,
    refreshThrottled,
  };
}

/**
 * Parse and validate query parameters for GET /api/events.
 */
export function parseEventsQuery(rawQuery = {}) {
  const getOne = (k) => {
    const v = rawQuery[k];
    if (Array.isArray(v)) return v[0];
    return typeof v === 'string' ? v.trim() : '';
  };

  const weekend = getOne('weekend') || 'this';
  const includeFridayRaw = getOne('includeFriday').toLowerCase();
  const includeFriday = includeFridayRaw === 'true' || includeFridayRaw === '1';

  const dayRaw = getOne('day').toLowerCase();
  const day = ['all', 'friday', 'saturday', 'sunday'].includes(dayRaw) ? dayRaw : 'all';

  const categoriesRaw = getOne('categories') || getOne('category');
  const categories = categoriesRaw
    ? categoriesRaw
        .split(',')
        .map((c) => c.trim())
        .filter((c) => VALID_CATEGORIES.includes(c))
    : [];

  const q = getOne('q').slice(0, 120);

  const freeRaw = getOne('free').toLowerCase();
  const freeFilter = ['all', 'free', 'paid'].includes(freeRaw) ? freeRaw : 'all';

  const priceMinNum = getOne('priceMin') !== '' ? Number(getOne('priceMin')) : null;
  const priceMaxNum = getOne('priceMax') !== '' ? Number(getOne('priceMax')) : null;
  const priceMin = priceMinNum !== null && Number.isFinite(priceMinNum) && priceMinNum >= 0 ? priceMinNum : null;
  const priceMax = priceMaxNum !== null && Number.isFinite(priceMaxNum) && priceMaxNum >= 0 ? priceMaxNum : null;

  const areaRaw = getOne('area');
  const area = SINGAPORE_AREAS.includes(areaRaw) ? areaRaw : 'all';

  const familyRaw = getOne('familyFriendly').toLowerCase();
  const familyFriendly = familyRaw === 'true' || familyRaw === '1';

  const sortRaw = getOne('sort').toLowerCase();
  const sort = ['date', 'price', 'recent'].includes(sortRaw) ? sortRaw : 'date';

  const pageNum = Math.max(1, parseInt(getOne('page') || '1', 10) || 1);
  const pageSizeNum = Math.min(36, Math.max(6, parseInt(getOne('pageSize') || '12', 10) || 12));

  const refreshRaw = getOne('refresh').toLowerCase();
  const forceRefresh = refreshRaw === 'true' || refreshRaw === '1';

  return {
    weekend,
    includeFriday,
    day,
    categories,
    q,
    freeFilter,
    priceMin,
    priceMax,
    area,
    familyFriendly,
    sort,
    page: pageNum,
    pageSize: pageSizeNum,
    forceRefresh,
  };
}

/**
 * Full query pipeline: retrieve -> window match -> filter -> sort -> paginate.
 */
export async function queryEvents(rawQuery = {}, now = new Date()) {
  const params = parseEventsQuery(rawQuery);
  const window = resolveWeekendWindow({
    weekendParam: params.weekend,
    includeFriday: params.includeFriday,
    now,
  });

  const collected = await collectAllProviderEvents({
    window,
    forceRefresh: params.forceRefresh,
    now,
  });

  const totalUsableSources = collected.liveOkCount + collected.snapshotOkCount;
  if (totalUsableSources === 0) {
    return {
      httpStatus: 503,
      cacheControl: 'no-store',
      body: {
        error: 'Unable to retrieve event listings',
        code: 'ALL_SOURCES_UNAVAILABLE',
        message:
          'All public event sources failed or timed out right now. Please retry shortly.',
        dateRange: window,
        retrievedAt: collected.retrievedAt,
        sources: collected.providerStatuses,
      },
    };
  }

  // 1. Apply weekend/session overlap matching BEFORE filtering & pagination
  const weekendMatched = collected.events
    .map((ev) => {
      const matchingSessions = (ev.sessions || []).filter((s) =>
        sessionOverlapsWindow(s, window, params.day)
      );
      if (matchingSessions.length === 0) return null;
      return {
        ...ev,
        matchingSessions,
        sortTimestamp: getEventSortTimestamp(ev, window),
      };
    })
    .filter(Boolean);

  // Compute category counts for the selected weekend (before category filter, for tabs)
  const categoryCounts = { All: weekendMatched.length };
  for (const cat of VALID_CATEGORIES) {
    categoryCounts[cat] = weekendMatched.filter((ev) => ev.categories.includes(cat)).length;
  }

  // 2. Apply user filters
  const qLower = params.q.toLowerCase();
  const filtered = weekendMatched.filter((ev) => {
    if (params.categories.length > 0) {
      if (!params.categories.some((c) => ev.categories.includes(c))) return false;
    }

    if (qLower) {
      const haystack = `${ev.title} ${ev.venueName} ${ev.area} ${ev.description} ${ev.sourceName} ${ev.categories.join(' ')}`.toLowerCase();
      if (!haystack.includes(qLower)) return false;
    }

    if (params.freeFilter === 'free' && ev.isFree !== true) return false;
    if (params.freeFilter === 'paid' && ev.isFree !== false) return false;

    if (params.priceMin !== null) {
      if (ev.isFree === true && params.priceMin > 0) return false;
      if (ev.priceMin !== null && ev.priceMax !== null && ev.priceMax < params.priceMin) return false;
      if (ev.priceMin === null && ev.isFree !== true) return false;
    }

    if (params.priceMax !== null) {
      if (ev.isFree === true) {
        // Free (S$0) always satisfies <= priceMax
      } else if (ev.priceMin !== null) {
        if (ev.priceMin > params.priceMax) return false;
      } else {
        // Unknown price cannot be confirmed under a max price filter
        return false;
      }
    }

    if (params.area !== 'all' && ev.area !== params.area) return false;
    if (params.familyFriendly && !ev.familyFriendly) return false;

    return true;
  });

  // 3. Apply sorting
  const isOngoingMultiWeek = (ev) => {
    const list = ev.matchingSessions?.length ? ev.matchingSessions : ev.sessions || [];
    return list.length > 0 && list.every((s) => {
      if (!s.startDate || !s.endDate || s.startDate === s.endDate) return false;
      const spanDays = (Date.parse(s.endDate) - Date.parse(s.startDate)) / (24 * 60 * 60 * 1000);
      return spanDays > 5;
    });
  };

  filtered.sort((a, b) => {
    if (params.sort === 'price') {
      const priceKey = (ev) => {
        if (ev.isFree === true) return 0;
        if (ev.priceMin !== null) return ev.priceMin;
        return Number.MAX_SAFE_INTEGER;
      };
      const diff = priceKey(a) - priceKey(b);
      if (diff !== 0) return diff;
    } else if (params.sort === 'recent') {
      const aTime = Date.parse(a.addedAt || a.lastVerifiedAt || '') || 0;
      const bTime = Date.parse(b.addedAt || b.lastVerifiedAt || '') || 0;
      if (bTime !== aTime) return bTime - aTime;
    } else {
      // For default date/time sort, surface specific weekend sessions ahead of multi-week ongoing exhibitions
      const aOngoing = isOngoingMultiWeek(a) ? 1 : 0;
      const bOngoing = isOngoingMultiWeek(b) ? 1 : 0;
      if (aOngoing !== bOngoing) return aOngoing - bOngoing;
    }
    if (a.sortTimestamp !== b.sortTimestamp) return a.sortTimestamp - b.sortTimestamp;
    return a.title.localeCompare(b.title);
  });

  // 4. Paginate
  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / params.pageSize));
  const safePage = Math.min(params.page, totalPages);
  const startIdx = (safePage - 1) * params.pageSize;
  const pageItems = filtered.slice(startIdx, startIdx + params.pageSize).map(({ sortTimestamp, ...rest }) => rest);

  // Determine overall result freshness / mode
  const hasLiveEvents = filtered.some((e) => e.dataMode === 'live');
  const hasSnapshotEvents = filtered.some((e) => e.dataMode === 'snapshot');
  const isPartial = collected.liveFailCount > 0;
  let resultMode = 'live';
  if (collected.liveOkCount === 0 && collected.snapshotOkCount > 0) {
    resultMode = 'snapshot';
  } else if (isPartial) {
    resultMode = 'partial';
  } else if (collected.servedFromCache) {
    resultMode = 'cached';
  }

  const cacheControl = isPartial
    ? 'public, s-maxage=300, stale-while-revalidate=600'
    : 'public, s-maxage=1800, stale-while-revalidate=3600';

  return {
    httpStatus: 200,
    cacheControl,
    body: {
      events: pageItems,
      totalCount,
      weekendTotalCount: weekendMatched.length,
      categoryCounts,
      pagination: {
        page: safePage,
        pageSize: params.pageSize,
        totalCount,
        totalPages,
        hasMore: safePage < totalPages,
      },
      dateRange: {
        timezone: window.timezone,
        friday: window.friday,
        saturday: window.saturday,
        sunday: window.sunday,
        includeFriday: window.includeFriday,
        startDate: window.startDate,
        endDate: window.endDate,
        startDateTime: window.startDateTime,
        endDateTime: window.endDateTime,
        label: window.label,
      },
      selectableWeekends: getSelectableWeekends(now, 8),
      availableAreas: SINGAPORE_AREAS,
      availableCategories: VALID_CATEGORIES,
      retrievedAt: collected.retrievedAt,
      resultMode,
      servedFromCache: collected.servedFromCache,
      refreshThrottled: collected.refreshThrottled,
      isPartial,
      hasLiveEvents,
      hasSnapshotEvents,
      snapshotVerifiedAt: JAMS_SNAPSHOT_VERIFIED_AT > SNAPSHOT_VERIFIED_AT ? JAMS_SNAPSHOT_VERIFIED_AT : SNAPSHOT_VERIFIED_AT,
      sources: collected.providerStatuses,
      cachePolicy: cacheControl,
      storageNote:
        'This app uses stateless HTTP caching (s-maxage=1800, stale-while-revalidate=3600) without a database; previous successful datasets are not persisted across cold starts.',
    },
  };
}

/**
 * Lightweight health check across all registered connectors.
 * Never exposes secrets, private headers, upstream raw bodies, or stack traces.
 */
export async function checkProvidersHealth() {
  const checkedAt = new Date().toISOString();
  const checks = await runWithConcurrency(PROVIDERS, 5, async (provider) => {
    if (!provider.isConfigured()) {
      return {
        id: provider.id,
        name: provider.name,
        accessMethod: provider.accessMethod,
        attributionUrl: provider.attributionUrl,
        dataMode: provider.dataMode,
        configured: false,
        operational: false,
        status: 'unconfigured',
        requiredEnvVars: provider.requiredEnvVars,
        statusCode: null,
        message: `Unconfigured — set ${provider.requiredEnvVars.join(', ')} on the server to enable.`,
      };
    }

    try {
      const result = await provider.checkHealth();
      return {
        id: provider.id,
        name: provider.name,
        accessMethod: provider.accessMethod,
        attributionUrl: provider.attributionUrl,
        dataMode: provider.dataMode,
        configured: true,
        operational: Boolean(result.ok),
        status: result.status || (result.ok ? 'operational' : 'degraded'),
        requiredEnvVars: provider.requiredEnvVars,
        statusCode: result.statusCode ?? null,
        latencyMs: result.latencyMs ?? null,
        snapshotVerifiedAt: result.snapshotVerifiedAt || null,
        message: result.message || (result.ok ? 'Operational' : 'Unexpected response from source'),
      };
    } catch (err) {
      const summary = safeErrorSummary(err);
      const status =
        summary.code === 'TIMEOUT'
          ? 'timeout'
          : summary.code === 'AUTH_OR_ACCESS_DENIED'
            ? 'auth_error'
            : 'outage';
      return {
        id: provider.id,
        name: provider.name,
        accessMethod: provider.accessMethod,
        attributionUrl: provider.attributionUrl,
        dataMode: provider.dataMode,
        configured: true,
        operational: false,
        status,
        requiredEnvVars: provider.requiredEnvVars,
        statusCode: summary.statusCode,
        message: summary.message,
      };
    }
  });

  const liveConfigured = checks.filter((c) => c.configured && c.dataMode === 'live');
  const liveOperational = liveConfigured.filter((c) => c.operational);
  const snapshotOperational = checks.filter((c) => c.dataMode === 'snapshot' && c.operational);

  let overallStatus = 'ok';
  if (liveOperational.length === 0 && snapshotOperational.length === 0) {
    overallStatus = 'unavailable';
  } else if (liveOperational.length < liveConfigured.length) {
    overallStatus = 'degraded';
  }

  return {
    httpStatus: overallStatus === 'unavailable' ? 503 : 200,
    body: {
      status: overallStatus,
      checkedAt,
      timezone: 'Asia/Singapore',
      summary: {
        totalProviders: checks.length,
        configuredLive: liveConfigured.length,
        operationalLive: liveOperational.length,
        verifiedSnapshots: snapshotOperational.length,
        secretsRequired: false,
      },
      providers: checks,
    },
  };
}
