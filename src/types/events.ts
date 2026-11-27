export type EventCategory =
  | 'Performances'
  | 'Lifestyle'
  | 'Cultural'
  | 'Sports'
  | 'Music'
  | 'Jams & Open Mics';

export type SocialPlatform = 'facebook' | 'instagram' | 'tiktok';

export interface SocialChannel {
  platform: SocialPlatform;
  handle: string;
  url: string;
  label: string;
}

export interface SocialPostSearch {
  platform: SocialPlatform;
  url: string;
  query: string;
  label: string;
}

export interface EventSocialMedia {
  channels: SocialChannel[];
  postSearches: SocialPostSearch[];
}

export type EventStatus = 'scheduled' | 'cancelled' | 'postponed' | 'sold-out' | 'unknown';
export type EventDataMode = 'live' | 'snapshot';

export interface EventSession {
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  startDateTime: string | null;
  endDateTime: string | null;
  timezone: string;
  dateOnly: boolean;
  isOvernight: boolean;
  isRecurring: boolean;
  hoursNote: string | null;
  daysOfWeek: number[] | null;
}

export interface EventProvenance {
  providerId: string;
  sourceName: string;
  sourceUrl: string | null;
  dataMode: EventDataMode;
  lastVerifiedAt: string;
}

export interface WeekendEvent {
  id: string;
  externalId: string | null;
  title: string;
  categories: EventCategory[];
  description: string;
  sessions: EventSession[];
  matchingSessions?: EventSession[];
  venueName: string;
  address: string | null;
  area: string;
  latitude: number | null;
  longitude: number | null;
  priceMin: number | null;
  priceMax: number | null;
  currency: string;
  isFree: boolean | 'unknown';
  priceNotes: string | null;
  imageUrl: string | null;
  sourceName: string;
  sourceUrl: string | null;
  bookingUrl: string | null;
  ageSuitability: string | null;
  accessibilityNotes: string | null;
  status: EventStatus;
  familyFriendly: boolean;
  lastVerifiedAt: string;
  retrievedAt: string;
  dataMode: EventDataMode;
  provenance: EventProvenance[];
  socialMedia?: EventSocialMedia;
  uncertaintyNote: string | null;
}

export interface SelectableWeekend {
  index: number;
  key: string;
  friday: string;
  saturday: string;
  sunday: string;
  label: string;
  labelWithFriday: string;
  shortBadge: string | null;
}

export interface DateRangeInfo {
  timezone: string;
  friday: string;
  saturday: string;
  sunday: string;
  includeFriday: boolean;
  startDate: string;
  endDate: string;
  startDateTime: string;
  endDateTime: string;
  label: string;
}

export interface SourceStatus {
  id: string;
  name: string;
  accessMethod: string;
  attributionUrl: string;
  dataMode: EventDataMode;
  status: string;
  configured: boolean;
  requiredEnvVars: string[];
  eventCount?: number;
  operational?: boolean;
  statusCode: number | null;
  latencyMs?: number | null;
  snapshotVerifiedAt?: string | null;
  message: string;
}

export interface EventsApiResponse {
  events: WeekendEvent[];
  totalCount: number;
  weekendTotalCount: number;
  categoryCounts: Record<string, number>;
  pagination: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
    hasMore: boolean;
  };
  dateRange: DateRangeInfo;
  selectableWeekends: SelectableWeekend[];
  availableAreas: string[];
  availableCategories: EventCategory[];
  retrievedAt: string;
  resultMode: 'live' | 'cached' | 'snapshot' | 'partial';
  servedFromCache: boolean;
  refreshThrottled: boolean;
  isPartial: boolean;
  hasLiveEvents: boolean;
  hasSnapshotEvents: boolean;
  snapshotVerifiedAt: string;
  sources: SourceStatus[];
  cachePolicy: string;
  storageNote: string;
}

export interface HealthApiResponse {
  status: 'ok' | 'degraded' | 'unavailable';
  checkedAt: string;
  timezone: string;
  summary: {
    totalProviders: number;
    configuredLive: number;
    operationalLive: number;
    verifiedSnapshots: number;
    secretsRequired: boolean;
  };
  providers: SourceStatus[];
}

export interface FilterState {
  weekend: string; // 'this' | 'next' | YYYY-MM-DD
  includeFriday: boolean;
  day: 'all' | 'friday' | 'saturday' | 'sunday';
  category: 'All' | EventCategory;
  q: string;
  free: 'all' | 'free' | 'paid';
  priceMax: string;
  area: string;
  familyFriendly: boolean;
  sort: 'date' | 'price' | 'recent';
}

export const HERO_ARTWORK_URL = '/src/assets/images/hero_singapore_weekend_1795513544092.jpg';

export const CATEGORY_META: Record<
  EventCategory,
  {
    label: string;
    shortDesc: string;
    textAccent: string;
    dotAccent: string;
    fallbackBg: string;
    artworkUrl: string;
  }
> = {
  Performances: {
    label: 'Performances',
    shortDesc: 'Theatre, comedy, dance, musicals & live shows',
    textAccent: 'text-[#9F1239]',
    dotAccent: 'bg-[#9F1239]',
    fallbackBg: 'from-[#3B1219] to-[#7F1D1D]',
    artworkUrl: '/src/assets/images/category_performances_1795513544713.jpg',
  },
  Lifestyle: {
    label: 'Lifestyle',
    shortDesc: 'Markets, workshops, food events, fairs & family outings',
    textAccent: 'text-[#B45309]',
    dotAccent: 'bg-[#B45309]',
    fallbackBg: 'from-[#78350F] to-[#B45309]',
    artworkUrl: '/src/assets/images/category_lifestyle_1795513544054.jpg',
  },
  Cultural: {
    label: 'Cultural',
    shortDesc: 'Exhibitions, museums, heritage tours & festivals',
    textAccent: 'text-[#1E40AF]',
    dotAccent: 'bg-[#1E40AF]',
    fallbackBg: 'from-[#1E3A8A] to-[#2563EB]',
    artworkUrl: '/src/assets/images/category_cultural_1795513543651.jpg',
  },
  Sports: {
    label: 'Sports',
    shortDesc: 'Spectator matches, runs, cycling & fitness events',
    textAccent: 'text-[#047857]',
    dotAccent: 'bg-[#047857]',
    fallbackBg: 'from-[#064E3B] to-[#059669]',
    artworkUrl: '/src/assets/images/category_sports_1795513544173.jpg',
  },
  Music: {
    label: 'Music',
    shortDesc: 'Concerts, gigs, live bands, jazz & classical music',
    textAccent: 'text-[#6D28D9]',
    dotAccent: 'bg-[#6D28D9]',
    fallbackBg: 'from-[#3B0764] to-[#6D28D9]',
    artworkUrl: '/src/assets/images/category_music_1795513543563.jpg',
  },
  'Jams & Open Mics': {
    label: 'Jams & Open Mics',
    shortDesc: 'Band jams, acoustic open mics, jazz jams & comedy open mics',
    textAccent: 'text-[#C2410C]',
    dotAccent: 'bg-[#C2410C]',
    fallbackBg: 'from-[#7C2D12] to-[#C2410C]',
    artworkUrl: '/src/assets/images/category_jams_open_mics_1795745891562.jpg',
  },
};

export const ALL_CATEGORIES: EventCategory[] = [
  'Performances',
  'Lifestyle',
  'Cultural',
  'Sports',
  'Music',
  'Jams & Open Mics',
];
