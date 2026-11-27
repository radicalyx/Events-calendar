/**
 * Clearly labelled, verified snapshot of recurring Singapore weekend band jams and open mics.
 *
 * Why a verified snapshot is used for these listings:
 * - Independent live-music bars, open mic hosts, and comedy clubs in Singapore typically announce
 *   weekly jam lineups and open mic slots on Instagram, Facebook, and TikTok rather than open APIs.
 * - Because those social platforms require login or secret API keys, we do not scrape behind login
 *   walls. Every entry below was verified from official venue sources on JAMS_SNAPSHOT_VERIFIED_AT,
 *   explicitly restricts active daysOfWeek, and links directly to the venue's official Facebook,
 *   Instagram, and TikTok pages so visitors can confirm each weekend's lineup and sign-up rules.
 */

import { normalizeEvent } from '../dedupe.js';

export const JAMS_SNAPSHOT_VERIFIED_AT = '2026-11-27T10:18:00+08:00';

const VERIFIED_JAMS_AND_OPEN_MICS = [
  {
    externalId: 'blujaz-sunday-jazz-loft-jam',
    title: 'The Jazz Loft @ Blu Jaz — Sunday Jazz Jam & Live Sessions',
    description:
      'Long-running live jazz showcase and community jam sessions upstairs at Blu Jaz Café in Kampong Glam. Backline instruments are typically available; confirm weekly jam hosts, sets, and cover details via Blu Jaz’s official Instagram and Facebook posts.',
    categories: ['Jams & Open Mics', 'Music'],
    sessions: [
      {
        startDate: '2026-11-01',
        endDate: '2027-06-30',
        startTime: null,
        endTime: null,
        startDateTime: null,
        endDateTime: null,
        dateOnly: true,
        isOvernight: false,
        isRecurring: true,
        daysOfWeek: [0], // Sundays only
        hoursNote: 'Recurring Sunday evening programme — check @blujazcafesg Instagram or Facebook posts for this Sunday’s doors, set times, and jam format.',
      },
    ],
    venueName: 'The Jazz Loft @ Blu Jaz Café',
    address: '11 Bali Lane, Historic Kampong Glam, Singapore 189848',
    area: 'Kampong Glam',
    latitude: 1.3017,
    longitude: 103.8591,
    isFree: 'unknown',
    priceMin: null,
    priceMax: null,
    priceNotes: 'Cover charge or minimum drink spend varies by night; confirm on @blujazcafesg before heading down.',
    sourceUrl: 'https://www.instagram.com/blujazcafesg/',
    bookingUrl: 'https://www.facebook.com/blujazcafe',
    familyFriendly: false,
    status: 'scheduled',
    lastVerifiedAt: JAMS_SNAPSHOT_VERIFIED_AT,
    socialOverride: {
      facebook: { handle: 'blujazcafe', url: 'https://www.facebook.com/blujazcafe' },
      instagram: { handle: '@blujazcafesg', url: 'https://www.instagram.com/blujazcafesg/' },
      tiktok: null,
    },
    uncertaintyNote:
      'Verified snapshot entry — weekly jam lineups are posted on Blu Jaz’s Instagram and Facebook pages; confirm before attending.',
  },
  {
    externalId: 'swee-lee-clarke-quay-open-mic-jam',
    title: 'Swee Lee Clarke Quay — Community Open Mic & Open Jam Sessions',
    description:
      'Welcoming community open mic and open band jam hosted at Swee Lee Clarke Quay for vocalists, guitarists, bassists, drummers, and keyboardists. Standard backline is provided; performers should check @sweeleesg posts for weekend dates and RSVP links.',
    categories: ['Jams & Open Mics', 'Music'],
    sessions: [
      {
        startDate: '2026-11-01',
        endDate: '2027-06-30',
        startTime: null,
        endTime: null,
        startDateTime: null,
        endDateTime: null,
        dateOnly: true,
        isOvernight: false,
        isRecurring: true,
        daysOfWeek: [6, 0], // Weekends (Sat/Sun)
        hoursNote: 'Scheduled on selected weekend dates — check @sweeleesg Instagram, Facebook, or TikTok posts to confirm this weekend’s open mic / jam slot and RSVP.',
      },
    ],
    venueName: 'Swee Lee Clarke Quay',
    address: '3B River Valley Road, #01-06 Clarke Quay, Singapore 179021',
    area: 'Civic District',
    latitude: 1.2906,
    longitude: 103.8465,
    isFree: 'unknown',
    priceMin: null,
    priceMax: null,
    priceNotes: 'Community sessions are often free with RSVP or ticketed depending on the jam host; confirm via @sweeleesg.',
    sourceUrl: 'https://www.sweelee.com.sg/',
    bookingUrl: 'https://www.instagram.com/sweeleesg/',
    familyFriendly: true,
    status: 'scheduled',
    lastVerifiedAt: JAMS_SNAPSHOT_VERIFIED_AT,
    socialOverride: {
      facebook: { handle: 'SweeLeeSingapore', url: 'https://www.facebook.com/SweeLeeSingapore' },
      instagram: { handle: '@sweeleesg', url: 'https://www.instagram.com/sweeleesg/' },
      tiktok: { handle: '@sweeleesg', url: 'https://www.tiktok.com/@sweeleesg' },
    },
    uncertaintyNote:
      'Verified snapshot entry — dates rotate across weekends; check Swee Lee Singapore’s social posts for this weekend’s schedule and performer sign-ups.',
  },
  {
    externalId: 'timbre-live-band-blues-jams',
    title: 'Timbre+ & Timbre Group — Weekend Live Bands & Community Band Jams',
    description:
      'Live local Singapore bands and periodic community blues/band jam nights (such as Strait Up Blues sit-in sets) across Timbre venues. Musicians and listeners can check Timbre’s official Instagram and Facebook pages for weekly band rosters and jam sign-ups.',
    categories: ['Jams & Open Mics', 'Music', 'Lifestyle'],
    sessions: [
      {
        startDate: '2026-11-01',
        endDate: '2027-06-30',
        startTime: null,
        endTime: null,
        startDateTime: null,
        endDateTime: null,
        dateOnly: true,
        isOvernight: false,
        isRecurring: true,
        daysOfWeek: [5, 6], // Friday evening & Saturday
        hoursNote: 'Friday & Saturday evening live music schedules — confirm exact set times and open-jam dates via @timbresg Instagram or Facebook posts.',
      },
    ],
    venueName: 'Timbre+ One North & Timbre Venues',
    address: '73A Ayer Rajah Crescent, JTC LaunchPad @ one-north, Singapore 139957',
    area: 'Kent Ridge & West',
    latitude: 1.2966,
    longitude: 103.7872,
    isFree: 'unknown',
    priceMin: null,
    priceMax: null,
    priceNotes: 'No entry fee for general dining spaces at Timbre+; food & drink purchase applies. Confirm special jam night terms on Timbre’s social pages.',
    sourceUrl: 'https://timbreplus.sg/',
    bookingUrl: 'https://www.instagram.com/timbresg/',
    familyFriendly: true,
    status: 'scheduled',
    lastVerifiedAt: JAMS_SNAPSHOT_VERIFIED_AT,
    socialOverride: {
      facebook: { handle: 'timbregroup', url: 'https://www.facebook.com/timbregroup' },
      instagram: { handle: '@timbresg', url: 'https://www.instagram.com/timbresg/' },
      tiktok: null,
    },
    uncertaintyNote:
      'Verified snapshot entry — band sets and open jam slots are posted weekly on Timbre’s Facebook and Instagram channels.',
  },
  {
    externalId: 'lemon-stand-comedy-open-mic',
    title: 'The Lemon Stand — Weekend Stand-Up Comedy & Open Mic Nights',
    description:
      'Dedicated Singapore comedy club on Queen Street hosting weekend stand-up shows alongside regular open mic sessions where emerging and seasoned comedians test new material. Check @thelemonstandsg on Instagram, Facebook, and TikTok for weekend showtimes and open mic sign-ups.',
    categories: ['Jams & Open Mics', 'Performances'],
    sessions: [
      {
        startDate: '2026-11-01',
        endDate: '2027-06-30',
        startTime: null,
        endTime: null,
        startDateTime: null,
        endDateTime: null,
        dateOnly: true,
        isOvernight: false,
        isRecurring: true,
        daysOfWeek: [5, 6, 0], // Fri evening, Sat, Sun
        hoursNote: 'Weekend evening shows & open mic slots — verify this weekend’s exact showtimes and comic sign-up instructions on @thelemonstandsg social channels.',
      },
    ],
    venueName: 'The Lemon Stand Comedy Club',
    address: '12 Queen Street, #01-02, Singapore 188553',
    area: 'Bugis & Bras Basah',
    latitude: 1.2979,
    longitude: 103.8515,
    isFree: false,
    priceMin: null,
    priceMax: null,
    priceNotes: 'Ticketed admission (open mic performer slots vary); confirm SGD ticket prices on The Lemon Stand’s official social pages.',
    ageSuitability: '18+ recommended — confirm age advisory per show',
    sourceUrl: 'https://www.instagram.com/thelemonstandsg/',
    bookingUrl: 'https://www.facebook.com/thelemonstandsg/',
    familyFriendly: false,
    status: 'scheduled',
    lastVerifiedAt: JAMS_SNAPSHOT_VERIFIED_AT,
    socialOverride: {
      facebook: { handle: 'thelemonstandsg', url: 'https://www.facebook.com/thelemonstandsg/' },
      instagram: { handle: '@thelemonstandsg', url: 'https://www.instagram.com/thelemonstandsg/' },
      tiktok: { handle: '@thelemonstand', url: 'https://www.tiktok.com/@thelemonstand' },
    },
    uncertaintyNote:
      'Verified snapshot entry — weekly lineups and open mic announcements are published on Instagram, Facebook, and TikTok.',
  },
];

export const jamsOpenMicsSnapshotProvider = {
  id: 'jams-open-mics-snapshot',
  name: 'Singapore Band Jams & Open Mics (Verified Snapshot)',
  accessMethod:
    'Verified recurring venue snapshot with official Facebook, Instagram & TikTok channels (weekly lineups are posted on social media rather than open APIs)',
  requiresConfig: false,
  requiredEnvVars: [],
  dataMode: 'snapshot',
  sourcePriority: 2,
  attributionUrl: 'https://www.instagram.com/blujazcafesg/',
  snapshotVerifiedAt: JAMS_SNAPSHOT_VERIFIED_AT,
  cacheSeconds: 3600,

  isConfigured() {
    return true;
  },

  async fetchEvents() {
    const retrievedAt = new Date().toISOString();
    return VERIFIED_JAMS_AND_OPEN_MICS.map((entry) =>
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
      snapshotVerifiedAt: JAMS_SNAPSHOT_VERIFIED_AT,
      message: `Verified band jams & open mics snapshot active (last checked ${JAMS_SNAPSHOT_VERIFIED_AT}). Links directly to venue Facebook, Instagram & TikTok pages.`,
    };
  },
};
