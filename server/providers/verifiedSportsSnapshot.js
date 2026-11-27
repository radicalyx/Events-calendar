/**
 * Clearly labelled, verified snapshot of major upcoming Singapore sports & running events.
 *
 * Why a verified snapshot is used for these specific sports listings:
 * - Major Singapore sports portals (e.g., Singapore Sports Hub, Parkrun Singapore) currently return
 *   HTTP 403/405 anti-bot challenges or do not expose an open public event API.
 * - We strictly respect source access controls and do not bypass bot protections.
 * - Every entry below was verified from official public listings on SNAPSHOT_VERIFIED_AT and is
 *   explicitly labelled dataMode: "snapshot" with its lastVerifiedAt timestamp in the API & UI.
 */

import { normalizeEvent } from '../dedupe.js';

export const SNAPSHOT_VERIFIED_AT = '2026-11-24T17:50:00+08:00';

const VERIFIED_SPORTS_ENTRIES = [
  {
    externalId: 'run-for-hope-2026',
    title: 'Run for Hope 2026',
    description:
      'Annual charity run at Marina Barrage raising funds and awareness for cancer research at the National Cancer Centre Singapore, featuring 5km and 10km categories.',
    categories: ['Sports', 'Lifestyle'],
    sessions: [
      {
        startDate: '2026-11-29',
        endDate: '2026-11-29',
        startTime: null,
        endTime: null,
        startDateTime: null,
        endDateTime: null,
        dateOnly: true,
        isOvernight: false,
        isRecurring: false,
        hoursNote: 'Morning flag-off timings vary by distance category; confirm exact wave time on the official Run for Hope site.',
      },
    ],
    venueName: 'Marina Barrage',
    address: '8 Marina Gardens Drive, Singapore 018951',
    area: 'Marina Bay',
    latitude: 1.2805,
    longitude: 103.8711,
    isFree: false,
    priceMin: null,
    priceMax: null,
    priceNotes: 'Paid charity run registration; confirm current SGD entry fees and slot availability on the official website.',
    sourceUrl: 'https://www.runforhope.sg/',
    bookingUrl: 'https://www.runforhope.sg/',
    familyFriendly: true,
    status: 'scheduled',
    lastVerifiedAt: SNAPSHOT_VERIFIED_AT,
    uncertaintyNote: 'Verified snapshot entry — confirm exact flag-off times and registration status on runforhope.sg.',
  },
  {
    externalId: 'singapore-international-marathon-2026',
    title: 'BYD Singapore International Marathon 2026',
    description:
      'Singapore’s marquee year-end marathon weekend spanning Friday to Sunday across F1 Pit Building and National Stadium, with Full Marathon (42.195km), Half Marathon (21.1km), 10km, 5km, Kids Dash, and Crew Challenge.',
    categories: ['Sports'],
    sessions: [
      {
        startDate: '2026-12-04',
        endDate: '2026-12-06',
        startTime: null,
        endTime: null,
        startDateTime: null,
        endDateTime: null,
        dateOnly: true,
        isOvernight: false,
        isRecurring: false,
        hoursNote: 'Multi-day race weekend (Fri 4 Dec – Sun 6 Dec 2026); early-morning flag-offs and evening Kids Dash schedules vary by race category.',
      },
    ],
    venueName: 'F1 Pit Building & National Stadium',
    address: '1 Republic Boulevard / 1 Stadium Drive, Singapore',
    area: 'Marina Bay',
    latitude: 1.2914,
    longitude: 103.864,
    isFree: false,
    priceMin: null,
    priceMax: null,
    priceNotes: 'Paid race entry across distance categories; spectators can cheer along public route zones. Check official site for SGD tiers.',
    sourceUrl: 'https://www.singaporemarathon.com/',
    bookingUrl: 'https://www.singaporemarathon.com/',
    familyFriendly: true,
    status: 'scheduled',
    lastVerifiedAt: SNAPSHOT_VERIFIED_AT,
    uncertaintyNote: 'Verified snapshot entry — confirm category flag-off waves and road closures on singaporemarathon.com.',
  },
  {
    externalId: 'nus-bizad-charity-run-2027',
    title: 'NUS Bizad Charity Run 2027',
    description:
      'Annual student-organised 5km and 10km charity run hosted at NUS Business School in Kent Ridge, open to public runners and alumni in support of community beneficiaries.',
    categories: ['Sports', 'Lifestyle'],
    sessions: [
      {
        startDate: '2027-01-16',
        endDate: '2027-01-16',
        startTime: null,
        endTime: null,
        startDateTime: null,
        endDateTime: null,
        dateOnly: true,
        isOvernight: false,
        isRecurring: false,
        hoursNote: 'Morning charity run; confirm exact reporting and flag-off times on the official NUS Bizad Charity Run website.',
      },
    ],
    venueName: 'NUS Business School (Mochtar Riady Building)',
    address: '15 Kent Ridge Drive, Singapore 119245',
    area: 'Kent Ridge & West',
    latitude: 1.2925,
    longitude: 103.7745,
    isFree: false,
    priceMin: null,
    priceMax: null,
    priceNotes: 'Paid charity run registration; check organiser website for current SGD fees.',
    sourceUrl: 'https://bizadcharityrun.nus.edu.sg/',
    bookingUrl: 'https://bizadcharityrun.nus.edu.sg/',
    familyFriendly: true,
    status: 'scheduled',
    lastVerifiedAt: SNAPSHOT_VERIFIED_AT,
    uncertaintyNote: 'Verified snapshot entry — confirm registration deadlines and flag-off timings on bizadcharityrun.nus.edu.sg.',
  },
];

export const verifiedSportsSnapshotProvider = {
  id: 'verified-sports-snapshot',
  name: 'Singapore Running & Sports (Verified Snapshot)',
  accessMethod: 'Verified curated snapshot (last checked 24 Nov 2026; official sports portals lack open APIs or restrict automated access)',
  requiresConfig: false,
  requiredEnvVars: [],
  dataMode: 'snapshot',
  sourcePriority: 2,
  attributionUrl: 'https://www.singaporemarathon.com/',
  snapshotVerifiedAt: SNAPSHOT_VERIFIED_AT,
  cacheSeconds: 3600,

  isConfigured() {
    return true;
  },

  async fetchEvents() {
    const retrievedAt = new Date().toISOString();
    return VERIFIED_SPORTS_ENTRIES.map((entry) =>
      normalizeEvent(entry, {
        providerId: this.id,
        sourceName: this.name,
        sourcePriority: this.sourcePriority,
        dataMode: 'snapshot',
        retrievedAt,
      })
    );
  },

  async checkHealth() {
    return {
      ok: true,
      configured: true,
      status: 'snapshot',
      statusCode: 200,
      snapshotVerifiedAt: SNAPSHOT_VERIFIED_AT,
      message: `Verified snapshot active (last checked ${SNAPSHOT_VERIFIED_AT}). Not a live API feed.`,
    };
  },
};
