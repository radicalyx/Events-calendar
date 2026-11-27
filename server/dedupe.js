/**
 * Event schema normalisation, category classification, area normalisation,
 * and cross-source deduplication with official-source preference & provenance retention.
 */

import { SG_TIMEZONE } from './weekend.js';
import { sanitiseExternalUrl, sanitiseText } from './http.js';
import { buildEventSocialMedia } from './social.js';

export const VALID_CATEGORIES = [
  'Performances',
  'Lifestyle',
  'Cultural',
  'Sports',
  'Music',
  'Jams & Open Mics',
];

export const SINGAPORE_AREAS = [
  'Marina Bay',
  'Civic District',
  'Downtown Core',
  'Bugis & Bras Basah',
  'Kampong Glam',
  'Orchard',
  'HarbourFront & Sentosa',
  'East Coast & Katong',
  'Kent Ridge & West',
  'Tanjong Pagar',
  'Mountbatten & Kallang',
  'Islandwide & Parks',
];

/**
 * Infer normalised Singapore area from venue name or address.
 */
export function inferSingaporeArea(venueName = '', address = '') {
  const hay = `${venueName} ${address}`.toLowerCase();
  if (/gardens by the bay|marina bay|flower dome|cloud forest|supertree|floral fantasy|artscience|marina barrage|bayfront|f1 pit/.test(hay)) {
    return 'Marina Bay';
  }
  if (/arts house|old parliament|victoria theatre|victoria concert|esplanade|national gallery|funan|wild rice|asian civilisations|stamford arts|city hall|civic/.test(hay)) {
    return 'Civic District';
  }
  if (/tanjong pagar|distripark|keppel/.test(hay)) {
    return 'Tanjong Pagar';
  }
  if (/singapore chinese cultural centre|sccc|shenton|straits boulevard|raffles place|downtown/.test(hay)) {
    return 'Downtown Core';
  }
  if (/drama centre|national library|bugis|bras basah|middle road|waterloo|bencoolen|national museum|peranakan/.test(hay)) {
    return 'Bugis & Bras Basah';
  }
  if (/aliwal|kampong glam|arab street|sultan|malay heritage/.test(hay)) {
    return 'Kampong Glam';
  }
  if (/goodman|mountbatten|national stadium|sports hub|indoor stadium|kallang/.test(hay)) {
    return 'Mountbatten & Kallang';
  }
  if (/orchard|somerset|dhoby ghaut|scape/.test(hay)) {
    return 'Orchard';
  }
  if (/sentosa|harbourfront|vivo|mount faber/.test(hay)) {
    return 'HarbourFront & Sentosa';
  }
  if (/east coast|katong|joo chiat|bedok|changi|pasir ris/.test(hay)) {
    return 'East Coast & Katong';
  }
  if (/nus|kent ridge|jurong|buona vista|star vista|science centre|west coast|clementi/.test(hay)) {
    return 'Kent Ridge & West';
  }
  return 'Islandwide & Parks';
}

/**
 * Classify one or more categories from genres, titles, and descriptions.
 */
export function classifyCategories({ rawGenres = [], title = '', description = '', defaultCategory = 'Cultural' }) {
  const cats = new Set();
  const genreStr = rawGenres.join(' ').toLowerCase();
  const text = `${title} ${description}`.toLowerCase();

  // Explicit genre hints
  if (/theatre|theater|drama|comedy|dance|musical|opera|puppetry|pantomime|play|performance|ballet|cabaret/.test(genreStr)) {
    cats.add('Performances');
  }
  if (/music|concert|symphony|orchestra|jazz|recital|band|gig|choir|choral|candlelight|classical|vocal|live tour/.test(genreStr)) {
    cats.add('Music');
  }
  if (/visual arts|exhibition|museum|heritage|cultural|literary|festival|gallery|history|art|mid-autumn|chinese/.test(genreStr)) {
    cats.add('Cultural');
  }
  if (/sport|run|marathon|fitness|cycling|swim|match|football|badminton|tennis|walkathon|race|triathlon|yoga/.test(genreStr)) {
    cats.add('Sports');
  }
  if (/lifestyle|market|workshop|craft|food|fair|family|outdoor|garden|floral|christmas|santa|kids|community/.test(genreStr)) {
    cats.add('Lifestyle');
  }
  if (/open[\s-]?mic|jam|spoken word|acoustic night/.test(genreStr)) {
    cats.add('Jams & Open Mics');
  }

  // Keyword classification from title + description
  if (/\b(open[\s-]?mic|band jam|jam session|open jam|jam night|jazz jam|blues jam|acoustic jam|spoken word|improv jam|sit-in jam)\b/.test(text)) {
    cats.add('Jams & Open Mics');
  }
  if (/\b(concert|symphony|orchestra|jazz|recital|live tour|band|singer|acoustic|chamber music|candlelight|choir|violin|piano|guitar|dj set|music experience)\b/.test(text)) {
    cats.add('Music');
  }
  if (/\b(theatre|theater|play|musical|comedy|stand-up|dance|ballet|opera|puppet|pantomime|stage show|cabaret|monologue)\b/.test(text)) {
    cats.add('Performances');
  }
  if (/\b(marathon|half marathon|10km|5km|charity run|fun run|race|football|rugby|badminton|tennis|cycling|triathlon|fitness|athletics|tournament|championship)\b/.test(text)) {
    cats.add('Sports');
  }
  if (/\b(exhibition|museum|heritage|gallery|contemporary art|installation|cultural|photography|sculpture|peranakan|nanyang|tradition)\b/.test(text)) {
    cats.add('Cultural');
  }
  if (/\b(workshop|craft|market|fair|food|floral|christmas|train show|santa|family|kids|garden|sustainability|pop-up|picnic|guided walk)\b/.test(text)) {
    cats.add('Lifestyle');
  }

  if (cats.size === 0 && VALID_CATEGORIES.includes(defaultCategory)) {
    cats.add(defaultCategory);
  }

  // Order consistently according to VALID_CATEGORIES
  return VALID_CATEGORIES.filter((c) => cats.has(c));
}

export function inferFamilyFriendly({ title = '', description = '', ageSuitability = null, explicit = null }) {
  if (typeof explicit === 'boolean') return explicit;
  const hay = `${title} ${description} ${ageSuitability || ''}`.toLowerCase();
  if (/18\+|r21|m18|advisory 16|adults only|mature themes/.test(hay)) return false;
  if (/all ages|family|children|kids|preschool|primary school|young audiences|santa|disney|train show|learning gallery|pantomime|parent/.test(hay)) {
    return true;
  }
  return false;
}

/**
 * Normalise a raw event record from any provider into the canonical Singapore Weekend schema.
 */
export function normalizeEvent(raw, { providerId, sourceName, sourcePriority = 2, dataMode = 'live', retrievedAt }) {
  const title = sanitiseText(raw.title, 180);
  const description = sanitiseText(raw.description, 420);
  const venueName = sanitiseText(raw.venueName || 'Venue TBC (see official listing)', 140);
  const address = raw.address ? sanitiseText(raw.address, 220) : null;
  const area = raw.area && SINGAPORE_AREAS.includes(raw.area)
    ? raw.area
    : inferSingaporeArea(venueName, address || '');

  const categories = Array.isArray(raw.categories) && raw.categories.length > 0
    ? raw.categories.filter((c) => VALID_CATEGORIES.includes(c))
    : classifyCategories({
        rawGenres: raw.rawGenres || [],
        title,
        description,
        defaultCategory: raw.defaultCategory || 'Cultural',
      });

  const sessions = (raw.sessions || [])
    .filter((s) => s && s.startDate)
    .map((s) => ({
      startDate: s.startDate,
      endDate: s.endDate || s.startDate,
      startTime: s.startTime || null,
      endTime: s.endTime || null,
      startDateTime: s.startDateTime || null,
      endDateTime: s.endDateTime || null,
      timezone: SG_TIMEZONE,
      dateOnly: Boolean(s.dateOnly),
      isOvernight: Boolean(s.isOvernight),
      isRecurring: Boolean(s.isRecurring),
      hoursNote: s.hoursNote ? sanitiseText(s.hoursNote, 140) : null,
      daysOfWeek: Array.isArray(s.daysOfWeek) ? s.daysOfWeek : null,
    }));

  // Price validation: NEVER infer Free from missing price!
  let isFree = raw.isFree;
  if (isFree !== true && isFree !== false) {
    isFree = 'unknown';
  }
  const priceMin = typeof raw.priceMin === 'number' && Number.isFinite(raw.priceMin) && raw.priceMin >= 0
    ? raw.priceMin
    : null;
  const priceMax = typeof raw.priceMax === 'number' && Number.isFinite(raw.priceMax) && raw.priceMax >= 0
    ? raw.priceMax
    : null;
  if (priceMin === 0 && (priceMax === null || priceMax === 0)) {
    isFree = true;
  } else if (priceMin !== null && priceMin > 0) {
    isFree = false;
  }

  const sourceUrl = sanitiseExternalUrl(raw.sourceUrl);
  const bookingUrl = sanitiseExternalUrl(raw.bookingUrl) || sourceUrl;
  const imageUrl = raw.imagePermitted ? sanitiseExternalUrl(raw.imageUrl) : null;

  const validStatuses = new Set(['scheduled', 'cancelled', 'postponed', 'sold-out', 'unknown']);
  const status = validStatuses.has(raw.status) ? raw.status : 'unknown';

  const id = `${providerId}:${String(raw.externalId || slugify(title)).slice(0, 80)}`;
  const lastVerifiedAt = raw.lastVerifiedAt || retrievedAt;

  return {
    id,
    externalId: raw.externalId ? String(raw.externalId) : null,
    title,
    categories: categories.length > 0 ? categories : ['Cultural'],
    description: description || 'See the official event listing for programme details.',
    sessions,
    venueName,
    address,
    area,
    latitude: typeof raw.latitude === 'number' ? raw.latitude : null,
    longitude: typeof raw.longitude === 'number' ? raw.longitude : null,
    priceMin,
    priceMax,
    currency: 'SGD',
    isFree,
    priceNotes: raw.priceNotes ? sanitiseText(raw.priceNotes, 180) : null,
    imageUrl,
    sourceName,
    sourceUrl,
    bookingUrl,
    ageSuitability: raw.ageSuitability ? sanitiseText(raw.ageSuitability, 120) : null,
    accessibilityNotes: raw.accessibilityNotes ? sanitiseText(raw.accessibilityNotes, 200) : null,
    status,
    familyFriendly: inferFamilyFriendly({
      title,
      description,
      ageSuitability: raw.ageSuitability,
      explicit: raw.familyFriendly,
    }),
    lastVerifiedAt,
    retrievedAt,
    dataMode: dataMode === 'snapshot' ? 'snapshot' : 'live',
    sourcePriority,
    addedAt: raw.addedAt || lastVerifiedAt,
    provenance: [
      {
        providerId,
        sourceName,
        sourceUrl,
        dataMode: dataMode === 'snapshot' ? 'snapshot' : 'live',
        lastVerifiedAt,
      },
    ],
    socialMedia: buildEventSocialMedia({
      providerId,
      title,
      venueName,
      explicitSocial: raw.socialOverride || null,
    }),
    uncertaintyNote: raw.uncertaintyNote ? sanitiseText(raw.uncertaintyNote, 180) : null,
  };
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'event';
}

function canonicalUrlKey(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '').toLowerCase()}`;
  } catch {
    return null;
  }
}

function normalizeTitleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/['’"“”:,()[\]–—-]/g, ' ')
    .replace(/\b(singapore|2026|2027|live|in singapore|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeVenueKey(venue) {
  return String(venue || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(at|the|singapore|hall|theatre|theater)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

function sessionsShareAnyDate(sessionsA, sessionsB) {
  for (const a of sessionsA) {
    for (const b of sessionsB) {
      const aEnd = a.endDate || a.startDate;
      const bEnd = b.endDate || b.startDate;
      if (a.startDate <= bEnd && b.startDate <= aEnd) {
        return true;
      }
    }
  }
  return false;
}

function mergeSessions(primarySessions, secondarySessions) {
  const seen = new Set();
  const merged = [];
  const keyOf = (s) => `${s.startDate}|${s.endDate || ''}|${s.startTime || ''}|${s.endTime || ''}|${s.dateOnly}`;

  for (const s of [...primarySessions, ...secondarySessions]) {
    const k = keyOf(s);
    if (!seen.has(k)) {
      seen.add(k);
      merged.push(s);
    }
  }
  merged.sort((a, b) => {
    const aKey = `${a.startDate}T${a.startTime || '99:99'}`;
    const bKey = `${b.startDate}T${b.startTime || '99:99'}`;
    return aKey.localeCompare(bKey);
  });
  return merged;
}

/**
 * Deduplicate overlapping event listings across sources while preserving distinct sessions
 * and preferring official organiser data (lower sourcePriority number = higher authority).
 */
export function deduplicateEvents(events) {
  // Sort so highest authority (official venue/organiser, priority 1) comes first
  const sorted = [...events].sort((a, b) => {
    if (a.sourcePriority !== b.sourcePriority) return a.sourcePriority - b.sourcePriority;
    if (a.dataMode !== b.dataMode) return a.dataMode === 'live' ? -1 : 1;
    return 0;
  });

  const merged = [];
  const byUrl = new Map();
  const byExtId = new Map();

  for (const ev of sorted) {
    const urlKey = canonicalUrlKey(ev.sourceUrl);
    const titleKey = normalizeTitleKey(ev.title);
    const venueKey = normalizeVenueKey(ev.venueName);

    let match = null;

    if (urlKey && byUrl.has(urlKey)) {
      match = byUrl.get(urlKey);
    } else if (ev.externalId && byExtId.has(`${ev.sourceName}:${ev.externalId}`)) {
      match = byExtId.get(`${ev.sourceName}:${ev.externalId}`);
    } else if (titleKey.length >= 4) {
      match = merged.find((existing) => {
        const exTitle = normalizeTitleKey(existing.title);
        if (exTitle !== titleKey) return false;
        const exVenue = normalizeVenueKey(existing.venueName);
        const venueSimilar =
          !venueKey || !exVenue || exVenue.includes(venueKey) || venueKey.includes(exVenue);
        return venueSimilar && sessionsShareAnyDate(existing.sessions, ev.sessions);
      });
    }

    if (!match) {
      const copy = { ...ev, sessions: [...ev.sessions], provenance: [...ev.provenance] };
      merged.push(copy);
      if (urlKey) byUrl.set(urlKey, copy);
      if (ev.externalId) byExtId.set(`${ev.sourceName}:${ev.externalId}`, copy);
    } else {
      // Merge distinct sessions & categories without overwriting official organiser primary fields
      match.sessions = mergeSessions(match.sessions, ev.sessions);
      match.categories = VALID_CATEGORIES.filter(
        (c) => match.categories.includes(c) || ev.categories.includes(c)
      );

      // Fill missing fields from secondary source if primary lacked them
      if (!match.address && ev.address) match.address = ev.address;
      if (match.latitude === null && ev.latitude !== null) {
        match.latitude = ev.latitude;
        match.longitude = ev.longitude;
      }
      if (match.isFree === 'unknown' && ev.isFree !== 'unknown') {
        match.isFree = ev.isFree;
        match.priceMin = ev.priceMin;
        match.priceMax = ev.priceMax;
        if (!match.priceNotes && ev.priceNotes) match.priceNotes = ev.priceNotes;
      } else if (
        match.priceMin !== null &&
        ev.priceMin !== null &&
        Math.abs(match.priceMin - ev.priceMin) >= 1
      ) {
        match.uncertaintyNote =
          match.uncertaintyNote ||
          `Listed prices differ slightly between ${match.sourceName} and ${ev.sourceName}; confirm with organiser.`;
      }
      if (!match.ageSuitability && ev.ageSuitability) match.ageSuitability = ev.ageSuitability;
      if (!match.accessibilityNotes && ev.accessibilityNotes) match.accessibilityNotes = ev.accessibilityNotes;
      if (!match.imageUrl && ev.imageUrl) match.imageUrl = ev.imageUrl;

      // Retain provenance from all contributing sources
      const alreadyHasSource = match.provenance.some(
        (p) => p.sourceName === ev.sourceName && p.sourceUrl === ev.sourceUrl
      );
      if (!alreadyHasSource) {
        match.provenance.push(...ev.provenance);
      }
    }
  }

  return merged;
}
