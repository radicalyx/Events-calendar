import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  RefreshCw,
  Share2,
  Check,
  AlertTriangle,
  SlidersHorizontal,
  Bookmark,
  ChevronDown,
  RotateCcw,
  ExternalLink,
} from 'lucide-react';
import {
  ALL_CATEGORIES,
  CATEGORY_META,
  HERO_ARTWORK_URL,
  type EventCategory,
  type EventsApiResponse,
  type FilterState,
  type HealthApiResponse,
  type WeekendEvent,
} from './types/events';
import {
  DEFAULT_FILTERS,
  formatSgTimestamp,
  loadSavedEvents,
  persistSavedEvents,
  readFiltersFromUrl,
  writeFiltersToSearchParams,
} from './utils/formatters';
import { EventCard } from './components/EventCard';
import { EventDetailDrawer } from './components/EventDetailDrawer';
import { SourcesStatusModal } from './components/SourcesStatusModal';

type ActiveView = 'discover' | 'saved';

export default function App() {
  const [filters, setFilters] = useState<FilterState>(() =>
    readFiltersFromUrl(window.location.search)
  );
  const [searchDraft, setSearchDraft] = useState<string>(filters.q);
  const [activeView, setActiveView] = useState<ActiveView>('discover');
  const [page, setPage] = useState<number>(1);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);

  const [data, setData] = useState<EventsApiResponse | null>(null);
  const [eventsList, setEventsList] = useState<WeekendEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<{ title: string; message: string } | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [selectedEvent, setSelectedEvent] = useState<WeekendEvent | null>(null);
  const [savedMap, setSavedMap] = useState<Record<string, WeekendEvent>>(() => loadSavedEvents());

  const [sourcesOpen, setSourcesOpen] = useState<boolean>(false);
  const [healthData, setHealthData] = useState<HealthApiResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState<boolean>(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const requestSeqRef = useRef<number>(0);

  // Persist saved events to localStorage (no login, no database)
  useEffect(() => {
    persistSavedEvents(savedMap);
  }, [savedMap]);

  // Sync filters -> shareable URL query string
  useEffect(() => {
    const nextSearch = writeFiltersToSearchParams(filters);
    const currentSearch = window.location.search;
    if (nextSearch !== currentSearch) {
      const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }, [filters]);

  // Support browser Back/Forward navigation on shareable URLs
  useEffect(() => {
    const handlePopState = () => {
      const next = readFiltersFromUrl(window.location.search);
      setFilters(next);
      setSearchDraft(next.q);
      setPage(1);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Debounce keyword search input into filter state
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((prev) => (prev.q === searchDraft ? prev : { ...prev, q: searchDraft }));
    }, 260);
    return () => window.clearTimeout(timer);
  }, [searchDraft]);

  const buildApiUrl = useCallback(
    (targetPage: number, forceRefresh = false) => {
      const params = new URLSearchParams();
      params.set('weekend', filters.weekend || 'this');
      if (filters.includeFriday) params.set('includeFriday', '1');
      if (filters.day !== 'all') params.set('day', filters.day);
      if (filters.category !== 'All') params.set('categories', filters.category);
      if (filters.q.trim()) params.set('q', filters.q.trim());
      if (filters.free !== 'all') params.set('free', filters.free);
      if (filters.priceMax.trim()) params.set('priceMax', filters.priceMax.trim());
      if (filters.area !== 'all') params.set('area', filters.area);
      if (filters.familyFriendly) params.set('familyFriendly', '1');
      params.set('sort', filters.sort);
      params.set('page', String(targetPage));
      params.set('pageSize', '12');
      if (forceRefresh) params.set('refresh', '1');
      return `/api/events?${params.toString()}`;
    },
    [filters]
  );

  const fetchEvents = useCallback(
    async ({ targetPage = 1, append = false, forceRefresh = false } = {}) => {
      const seq = ++requestSeqRef.current;
      if (append) {
        setLoadingMore(true);
      } else if (forceRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorState(null);

      try {
        const res = await fetch(buildApiUrl(targetPage, forceRefresh), {
          headers: { Accept: 'application/json' },
        });
        const contentType = res.headers.get('content-type') || '';
        const payload = contentType.includes('application/json') ? await res.json() : null;

        if (seq !== requestSeqRef.current) return;

        if (!res.ok) {
          setErrorState({
            title: payload?.error || 'Unable to retrieve event listings',
            message:
              payload?.message ||
              `The events service returned HTTP ${res.status}. Check source status or retry shortly.`,
          });
          if (!append) {
            setEventsList([]);
          }
          return;
        }

        const typed = payload as EventsApiResponse;
        setData(typed);
        setPage(typed.pagination.page);
        setEventsList((prev) => (append ? [...prev, ...typed.events] : typed.events));

        if (forceRefresh && typed.refreshThrottled) {
          setStatusNotice('Showing recently cached listings to respect source rate limits.');
        } else if (forceRefresh) {
          setStatusNotice('Listings refreshed from available Singapore sources.');
        } else {
          setStatusNotice(null);
        }
      } catch {
        if (seq !== requestSeqRef.current) return;
        setErrorState({
          title: 'Connection error',
          message:
            'Could not reach the Singapore Weekend API. Check your connection and try again.',
        });
        if (!append) {
          setEventsList([]);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [buildApiUrl]
  );

  // Re-fetch automatically when weekend or filters change
  useEffect(() => {
    void fetchEvents({ targetPage: 1, append: false, forceRefresh: false });
  }, [fetchEvents]);

  const fetchHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const res = await fetch('/api/health', { headers: { Accept: 'application/json' } });
      const payload = await res.json();
      setHealthData(payload as HealthApiResponse);
    } catch {
      setHealthError('Could not check connector health right now.');
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const openSourcesPanel = () => {
    setSourcesOpen(true);
    void fetchHealth();
  };

  const toggleSaveEvent = useCallback((event: WeekendEvent) => {
    setSavedMap((prev) => {
      const next = { ...prev };
      if (next[event.id]) {
        delete next[event.id];
      } else {
        next[event.id] = event;
      }
      return next;
    });
  }, []);

  const handleShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setStatusNotice('Copy the URL from your browser address bar to share this weekend view.');
    }
  };

  const updateFilters = (patch: Partial<FilterState>) => {
    setFilters((prev) => {
      const next = { ...prev, ...patch };
      // If Friday evening is turned off while filtering specifically by Friday, reset day to all
      if (patch.includeFriday === false && next.day === 'friday') {
        next.day = 'all';
      }
      return next;
    });
    setActiveView('discover');
  };

  const resetAllFilters = () => {
    setFilters((prev) => ({
      ...DEFAULT_FILTERS,
      weekend: prev.weekend,
      includeFriday: prev.includeFriday,
    }));
    setSearchDraft('');
  };

  const savedEvents = useMemo(() => Object.values(savedMap), [savedMap]);
  const savedCount = savedEvents.length;

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.day !== 'all') count++;
    if (filters.category !== 'All') count++;
    if (filters.q.trim()) count++;
    if (filters.free !== 'all') count++;
    if (filters.priceMax.trim()) count++;
    if (filters.area !== 'all') count++;
    if (filters.familyFriendly) count++;
    return count;
  }, [filters]);

  const failedSources = useMemo(
    () => (data?.sources || []).filter((s) => s.configured && s.status !== 'ok' && s.status !== 'snapshot'),
    [data]
  );

  const selectedWeekendKey = useMemo(() => {
    if (!data?.selectableWeekends?.length) return '';
    if (filters.weekend === 'this') return data.selectableWeekends[0]?.key || '';
    if (filters.weekend === 'next') return data.selectableWeekends[1]?.key || '';
    return data.dateRange.saturday;
  }, [data, filters.weekend]);

  const isThisWeekend = filters.weekend === 'this' || (data && selectedWeekendKey === data.selectableWeekends[0]?.key);
  const isNextWeekend = filters.weekend === 'next' || (data && selectedWeekendKey === data.selectableWeekends[1]?.key);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#171614]">
      {/* Skip link for keyboard navigation */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#171614] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to event listings
      </a>

      {/* Strict 3-zone Top Bar Contract (single row, <= 15% mobile height) */}
      <header className="sticky top-0 z-30 border-b border-[#E7E3DC] bg-[#FAF8F4]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-element brand wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('discover');
              setFilters(DEFAULT_FILTERS);
              setSearchDraft('');
            }}
            className="font-display text-xl font-semibold tracking-tight text-[#171614] whitespace-nowrap shrink-0"
          >
            Singapore Weekend
          </a>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]">
            <button
              type="button"
              onClick={() => setActiveView('discover')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'discover'
                  ? 'text-[#171614] underline decoration-[#0F766E] decoration-2 underline-offset-8'
                  : 'hover:text-[#171614]'
              }`}
            >
              Discover
            </button>
            <button
              type="button"
              onClick={() => setActiveView('saved')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                activeView === 'saved'
                  ? 'text-[#171614] underline decoration-[#0F766E] decoration-2 underline-offset-8'
                  : 'hover:text-[#171614]'
              }`}
            >
              Saved ({savedCount})
            </button>
            <button
              type="button"
              onClick={openSourcesPanel}
              className="py-1 transition-colors hover:text-[#171614] whitespace-nowrap shrink-0"
            >
              Sources
            </button>
            <a
              href="#attribution-footer"
              className="py-1 transition-colors hover:text-[#171614] whitespace-nowrap shrink-0"
            >
              About
            </a>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleShareUrl}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#171614] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E] whitespace-nowrap shrink-0"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Link copied</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Share weekend</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        {/* Editorial Hero & Weekend Picker Band (1440px balanced 2-column split) */}
        <section className="border-b border-[#E7E3DC] bg-white">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-11">
            {/* Left column: Selected weekend & weekend selector controls */}
            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <p className="text-xs font-semibold tracking-wide text-[#0F766E]">
                  Singapore time (Asia/Singapore · SGT)
                </p>

                <h1 className="mt-2.5 font-display text-3xl font-semibold leading-[1.12] tracking-tight text-[#171614] sm:text-4xl lg:text-[2.75rem]">
                  {data?.dateRange.label || 'Upcoming Weekend in Singapore'}
                </h1>

                <p className="mt-3.5 max-w-2xl text-[15px] leading-relaxed text-[#4B4640]">
                  Browse verified weekend performances, lifestyle markets, cultural exhibitions,
                  sports, live music, and band jams & open mics across Singapore — with direct links
                  to event posts on Facebook, Instagram, and TikTok.
                </p>
              </div>

              {/* Weekend Controls: This weekend, Next weekend, 8-week picker, Friday evening toggle */}
              <div className="mt-6 space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div
                    role="group"
                    aria-label="Quick weekend selection"
                    className="inline-flex rounded-lg bg-[#F2EFE9] p-1"
                  >
                    <button
                      type="button"
                      onClick={() => updateFilters({ weekend: 'this' })}
                      className={`h-9 rounded-md px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isThisWeekend
                          ? 'bg-white text-[#171614] shadow-xs'
                          : 'text-[#57534E] hover:text-[#171614]'
                      }`}
                    >
                      This weekend
                    </button>
                    <button
                      type="button"
                      onClick={() => updateFilters({ weekend: 'next' })}
                      className={`h-9 rounded-md px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isNextWeekend
                          ? 'bg-white text-[#171614] shadow-xs'
                          : 'text-[#57534E] hover:text-[#171614]'
                      }`}
                    >
                      Next weekend
                    </button>
                  </div>

                  {/* Date picker across next 8 weekends */}
                  <div className="relative min-w-[230px] flex-1 sm:flex-initial">
                    <label htmlFor="weekend-picker" className="sr-only">
                      Choose any weekend in the next eight weeks
                    </label>
                    <select
                      id="weekend-picker"
                      value={selectedWeekendKey}
                      onChange={(e) => updateFilters({ weekend: e.target.value })}
                      className="h-11 w-full appearance-none rounded-lg border border-[#D8D2C8] bg-white pl-3.5 pr-9 text-xs font-semibold text-[#171614] transition-colors hover:border-[#171614] tabular-nums"
                    >
                      {(data?.selectableWeekends || []).map((w) => (
                        <option key={w.key} value={w.key}>
                          {w.shortBadge ? `${w.shortBadge}: ${w.label}` : w.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#57534E]"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Friday evening toggle (from 6 pm SGT) + mobile Saved / Sources switch */}
                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-3 text-sm font-medium text-[#292524]">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={filters.includeFriday}
                      onClick={() => updateFilters({ includeFriday: !filters.includeFriday })}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        filters.includeFriday ? 'bg-[#0F766E]' : 'bg-[#D6D0C6]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          filters.includeFriday ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                    <span>Include Friday evening (from 6:00 pm SGT)</span>
                  </label>

                  {/* Mobile-only quick nav for Saved & Sources since primary nav collapses below md */}
                  <div className="flex items-center gap-4 text-xs font-semibold text-[#57534E] md:hidden">
                    <button
                      type="button"
                      onClick={() => setActiveView(activeView === 'saved' ? 'discover' : 'saved')}
                      className="underline decoration-[#D4CEC4] underline-offset-4 hover:text-[#171614]"
                    >
                      {activeView === 'saved' ? 'Back to Discover' : `Saved (${savedCount})`}
                    </button>
                    <button
                      type="button"
                      onClick={openSourcesPanel}
                      className="underline decoration-[#D4CEC4] underline-offset-4 hover:text-[#171614]"
                    >
                      Sources
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right column: Singapore Marina Bay editorial illustration */}
            <div className="lg:col-span-5">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-[#E7E3DC] bg-[#F2EFE9] lg:aspect-auto lg:h-full lg:min-h-[250px]">
                <img
                  src={HERO_ARTWORK_URL}
                  alt="Editorial illustration of Singapore Marina Bay waterfront promenade and Esplanade domes at golden dusk"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {activeView === 'saved' ? (
          /* SAVED EVENTS VIEW (localStorage, no login) */
          <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E7E3DC] pb-5">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#171614] sm:text-3xl">
                  Saved weekend picks
                </h2>
                <p className="mt-1 text-sm text-[#57534E]">
                  Stored locally in your browser with no account required. Verify timings with organisers before heading out.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveView('discover')}
                  className="rounded-lg border border-[#D8D2C8] bg-white px-4 py-2 text-xs font-semibold text-[#171614] transition-colors hover:border-[#171614] whitespace-nowrap"
                >
                  Browse all events
                </button>
                {savedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setSavedMap({})}
                    className="rounded-lg border border-[#E7E3DC] px-3.5 py-2 text-xs font-semibold text-[#991B1B] transition-colors hover:bg-[#FEF2F2] whitespace-nowrap"
                  >
                    Clear saved
                  </button>
                )}
              </div>
            </div>

            {savedCount === 0 ? (
              <div className="mt-10 rounded-xl border border-[#E7E3DC] bg-white px-6 py-14 text-center">
                <Bookmark className="mx-auto h-7 w-7 text-[#9E978D]" aria-hidden="true" />
                <h3 className="mt-3 font-display text-xl font-semibold text-[#171614]">
                  No saved events yet
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#57534E]">
                  Tap the bookmark icon on any event card to keep a shortlist for your weekend across Singapore.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveView('discover')}
                  className="mt-5 rounded-lg bg-[#171614] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E]"
                >
                  Explore this weekend
                </button>
              </div>
            ) : (
              <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {savedEvents.map((ev) => (
                  <EventCard
                    key={ev.id}
                    event={ev}
                    isSaved={Boolean(savedMap[ev.id])}
                    onToggleSave={toggleSaveEvent}
                    onOpenDetail={setSelectedEvent}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          /* DISCOVER EVENTS VIEW */
          <section className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
            {/* Category Filter Tabs (interactive buttons) */}
            <div
              role="tablist"
              aria-label="Event categories"
              className="flex items-center gap-1.5 overflow-x-auto pb-2"
            >
              {(['All', ...ALL_CATEGORIES] as const).map((cat) => {
                const active = filters.category === cat;
                const count = data?.categoryCounts?.[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => updateFilters({ category: cat as 'All' | EventCategory })}
                    className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#171614] text-white'
                        : 'border border-[#E2DDD4] bg-white text-[#3F3B36] hover:border-[#171614] hover:text-[#171614]'
                    }`}
                  >
                    <span>{cat}</span>
                    {typeof count === 'number' && (
                      <span
                        className={`tabular-nums ${
                          active ? 'text-white/75' : 'text-[#78716C]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Search & Primary Filter Bar */}
            <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center">
              {/* Search input */}
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                  aria-hidden="true"
                />
                <label htmlFor="event-search" className="sr-only">
                  Search by event name, venue, or keyword
                </label>
                <input
                  id="event-search"
                  type="search"
                  value={searchDraft}
                  onChange={(e) => setSearchDraft(e.target.value)}
                  placeholder="Search by event name, venue, or keyword..."
                  className="h-11 w-full rounded-lg border border-[#D8D2C8] bg-white pl-10 pr-4 text-sm text-[#171614] placeholder:text-[#8A8379] transition-colors focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              {/* Inline quick selects + Filters drawer toggle */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <label htmlFor="sort-select" className="sr-only">
                    Sort events
                  </label>
                  <select
                    id="sort-select"
                    value={filters.sort}
                    onChange={(e) =>
                      updateFilters({ sort: e.target.value as FilterState['sort'] })
                    }
                    className="h-11 appearance-none rounded-lg border border-[#D8D2C8] bg-white pl-3.5 pr-9 text-xs font-semibold text-[#171614] hover:border-[#171614]"
                  >
                    <option value="date">Sort: Date & time</option>
                    <option value="price">Sort: Price (low to high)</option>
                    <option value="recent">Sort: Recently added</option>
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#57534E]"
                    aria-hidden="true"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowAdvancedFilters((v) => !v)}
                  aria-expanded={showAdvancedFilters}
                  className={`inline-flex h-11 items-center gap-2 rounded-lg border px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    showAdvancedFilters || activeFilterCount > 0
                      ? 'border-[#0F766E] bg-[#0F766E]/8 text-[#0F766E]'
                      : 'border-[#D8D2C8] bg-white text-[#171614] hover:border-[#171614]'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                  </span>
                </button>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-[#57534E] transition-colors hover:text-[#171614] whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* Expandable Filter Panel (Day, Free/Paid, Max Price SGD, Area, Family-friendly) */}
            {showAdvancedFilters && (
              <div className="mt-3 grid grid-cols-1 gap-4 rounded-xl border border-[#E7E3DC] bg-white p-5 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label htmlFor="filter-day" className="block text-xs font-semibold text-[#57534E]">
                    Day in weekend
                  </label>
                  <select
                    id="filter-day"
                    value={filters.day}
                    onChange={(e) =>
                      updateFilters({ day: e.target.value as FilterState['day'] })
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#D8D2C8] bg-[#FAF8F4] px-3 text-xs font-medium text-[#171614]"
                  >
                    <option value="all">All selected days</option>
                    {filters.includeFriday && <option value="friday">Friday evening (6 pm+)</option>}
                    <option value="saturday">Saturday</option>
                    <option value="sunday">Sunday</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="filter-free" className="block text-xs font-semibold text-[#57534E]">
                    Admission
                  </label>
                  <select
                    id="filter-free"
                    value={filters.free}
                    onChange={(e) =>
                      updateFilters({ free: e.target.value as FilterState['free'] })
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#D8D2C8] bg-[#FAF8F4] px-3 text-xs font-medium text-[#171614]"
                  >
                    <option value="all">Free & paid</option>
                    <option value="free">Free admission only</option>
                    <option value="paid">Paid / ticketed only</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="filter-price-max" className="block text-xs font-semibold text-[#57534E]">
                    Max price (S$)
                  </label>
                  <input
                    id="filter-price-max"
                    type="number"
                    min="0"
                    step="5"
                    inputMode="numeric"
                    value={filters.priceMax}
                    onChange={(e) => updateFilters({ priceMax: e.target.value })}
                    placeholder="Any budget"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#D8D2C8] bg-[#FAF8F4] px-3 text-xs font-medium text-[#171614] tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="filter-area" className="block text-xs font-semibold text-[#57534E]">
                    Singapore area
                  </label>
                  <select
                    id="filter-area"
                    value={filters.area}
                    onChange={(e) => updateFilters({ area: e.target.value })}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#D8D2C8] bg-[#FAF8F4] px-3 text-xs font-medium text-[#171614]"
                  >
                    <option value="all">All areas</option>
                    {(data?.availableAreas || []).map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end pb-1">
                  <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#171614]">
                    <input
                      type="checkbox"
                      checked={filters.familyFriendly}
                      onChange={(e) => updateFilters({ familyFriendly: e.target.checked })}
                      className="h-4 w-4 rounded border-[#C7C1B7] accent-[#0F766E]"
                    />
                    <span>Family-friendly only</span>
                  </label>
                </div>
              </div>
            )}

            {/* Operational Utility Ribbon (Count, freshness, live/cached/snapshot status, Refresh) */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-[#E7E3DC] py-3 text-xs text-[#57534E]">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-semibold text-[#171614] tabular-nums">
                  {loading
                    ? 'Loading Singapore events...'
                    : `${data?.totalCount ?? 0} event${(data?.totalCount ?? 0) === 1 ? '' : 's'} found`}
                </span>
                {data && !loading && (
                  <>
                    <span aria-hidden="true" className="text-[#C7C1B7]">·</span>
                    <span>
                      {data.resultMode === 'cached'
                        ? 'Cached live listings'
                        : data.resultMode === 'partial'
                          ? 'Partial live results'
                          : data.resultMode === 'snapshot'
                            ? 'Verified snapshot only'
                            : 'Live listings'}
                    </span>
                    <span aria-hidden="true" className="text-[#C7C1B7]">·</span>
                    <span className="tabular-nums">
                      Retrieved {formatSgTimestamp(data.retrievedAt)}
                    </span>
                    {data.hasSnapshotEvents && (
                      <>
                        <span aria-hidden="true" className="text-[#C7C1B7]">·</span>
                        <span className="text-[#854D0E] tabular-nums">
                          Snapshots verified {formatSgTimestamp(data.snapshotVerifiedAt)}
                        </span>
                      </>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={openSourcesPanel}
                  className="font-semibold text-[#0F766E] underline decoration-[#0F766E]/35 underline-offset-2 hover:decoration-[#0F766E] whitespace-nowrap"
                >
                  Source status
                </button>
                <button
                  type="button"
                  onClick={() => void fetchEvents({ targetPage: 1, append: false, forceRefresh: true })}
                  disabled={refreshing || loading}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#D8D2C8] bg-white px-3 text-xs font-semibold text-[#171614] transition-colors hover:border-[#171614] disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
                </button>
              </div>
            </div>

            {statusNotice && (
              <p className="mt-3 text-xs font-medium text-[#0F766E]" role="status">
                {statusNotice}
              </p>
            )}

            {/* Non-blocking Partial Results Notice */}
            {data?.isPartial && failedSources.length > 0 && !errorState && (
              <div
                role="status"
                className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-lg border border-[#E6D5B8] bg-[#FDF7EC] px-4 py-3 text-xs text-[#6C4A15]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#5A3D10]">Showing partial results</p>
                    <p className="mt-0.5">
                      Could not reach {failedSources.map((s) => s.name).join(', ')} right now. Listings from remaining verified sources are shown below.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchEvents({ targetPage: 1, append: false, forceRefresh: true })}
                  className="font-semibold text-[#5A3D10] underline underline-offset-2 hover:text-[#171614]"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Main Grid / Loading Skeletons / Error State / Empty State */}
            {errorState ? (
              <div
                role="alert"
                className="mt-8 rounded-xl border border-[#F3C5C5] bg-white px-6 py-12 text-center"
              >
                <AlertTriangle className="mx-auto h-7 w-7 text-[#B91C1C]" aria-hidden="true" />
                <h2 className="mt-3 font-display text-xl font-semibold text-[#171614]">
                  {errorState.title}
                </h2>
                <p className="mx-auto mt-2 max-w-lg text-sm text-[#57534E]">
                  {errorState.message}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => void fetchEvents({ targetPage: 1, append: false, forceRefresh: true })}
                    className="rounded-lg bg-[#171614] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E]"
                  >
                    Retry retrieval
                  </button>
                  <button
                    type="button"
                    onClick={openSourcesPanel}
                    className="rounded-lg border border-[#D8D2C8] bg-[#FAF8F4] px-4 py-2.5 text-xs font-semibold text-[#171614] hover:border-[#171614]"
                  >
                    Inspect source status
                  </button>
                </div>
              </div>
            ) : loading ? (
              <div
                aria-label="Loading event cards"
                className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="overflow-hidden rounded-xl border border-[#E7E3DC] bg-white"
                  >
                    <div className="aspect-[4/3] animate-pulse bg-[#EFECE6]" />
                    <div className="space-y-3 p-5">
                      <div className="h-3 w-28 animate-pulse rounded bg-[#EFECE6]" />
                      <div className="h-6 w-4/5 animate-pulse rounded bg-[#EFECE6]" />
                      <div className="h-4 w-3/4 animate-pulse rounded bg-[#F5F2EC]" />
                      <div className="h-4 w-2/3 animate-pulse rounded bg-[#F5F2EC]" />
                      <div className="h-12 w-full animate-pulse rounded bg-[#F5F2EC]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : eventsList.length === 0 ? (
              <div className="mt-8 rounded-xl border border-[#E7E3DC] bg-white px-6 py-14 text-center">
                <h2 className="font-display text-xl font-semibold text-[#171614]">
                  No matching events for these filters
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#57534E]">
                  No verified listings from our connected sources matched your current search or filter settings for{' '}
                  <span className="font-medium text-[#171614]">{data?.dateRange.label}</span>.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="rounded-lg bg-[#171614] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E]"
                    >
                      Clear filters
                    </button>
                  )}
                  {!filters.includeFriday && (
                    <button
                      type="button"
                      onClick={() => updateFilters({ includeFriday: true })}
                      className="rounded-lg border border-[#D8D2C8] bg-[#FAF8F4] px-4 py-2.5 text-xs font-semibold text-[#171614] hover:border-[#171614]"
                    >
                      Include Friday evening
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => updateFilters({ weekend: 'next' })}
                    className="rounded-lg border border-[#D8D2C8] bg-[#FAF8F4] px-4 py-2.5 text-xs font-semibold text-[#171614] hover:border-[#171614]"
                  >
                    Try next weekend
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {eventsList.map((ev) => (
                    <EventCard
                      key={ev.id}
                      event={ev}
                      isSaved={Boolean(savedMap[ev.id])}
                      onToggleSave={toggleSaveEvent}
                      onOpenDetail={setSelectedEvent}
                    />
                  ))}
                </div>

                {/* Pagination / Load more */}
                {data && (
                  <div className="mt-10 flex flex-col items-center gap-3">
                    <p className="text-xs text-[#6B655D] tabular-nums">
                      Showing {eventsList.length} of {data.totalCount} verified event
                      {data.totalCount === 1 ? '' : 's'}
                    </p>
                    {data.pagination.hasMore && (
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={() =>
                          void fetchEvents({ targetPage: page + 1, append: true, forceRefresh: false })
                        }
                        className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#171614] bg-white px-6 text-xs font-semibold text-[#171614] transition-colors hover:bg-[#171614] hover:text-white disabled:opacity-50"
                      >
                        {loadingMore ? 'Loading more events...' : 'Load more events'}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </main>

      {/* Attribution & Coverage Footer */}
      <footer
        id="attribution-footer"
        className="mt-12 border-t border-[#E7E3DC] bg-white text-[#57534E]"
      >
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="font-display text-lg font-semibold text-[#171614]">
                Singapore Weekend
              </p>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#4B4640]">
                Event details are collected from external sources and may change. Please confirm
                timings, prices and availability with the organiser before attending.
              </p>
              <p className="mt-2.5 max-w-xl text-xs leading-relaxed text-[#6B655D]">
                Singapore Weekend is an independent discovery guide and is not affiliated with any
                event organiser, ticketing platform, venue, or government agency. Listings reflect
                supported public calendars and do not represent every event happening in Singapore.
              </p>
            </div>

            <div className="lg:col-span-6">
              <h2 className="text-xs font-semibold text-[#171614]">Connected external sources</h2>
              <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs">
                {(data?.sources || [])
                  .filter((s) => s.configured)
                  .map((s) => (
                    <li key={s.id}>
                      <a
                        href={s.attributionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 underline decoration-[#D4CEC4] underline-offset-2 hover:text-[#171614] hover:decoration-[#171614]"
                      >
                        <span>{s.name}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
              </ul>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#6B655D]">
                <button
                  type="button"
                  onClick={openSourcesPanel}
                  className="font-semibold text-[#0F766E] underline underline-offset-2"
                >
                  View live source status
                </button>
                <span aria-hidden="true" className="text-[#C7C1B7]">·</span>
                <span>All dates calculated in Asia/Singapore (SGT)</span>
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Event Detail Slide-Over Panel */}
      <EventDetailDrawer
        event={selectedEvent}
        isSaved={selectedEvent ? Boolean(savedMap[selectedEvent.id]) : false}
        onClose={() => setSelectedEvent(null)}
        onToggleSave={toggleSaveEvent}
      />

      {/* Live Sources & Health Modal */}
      <SourcesStatusModal
        open={sourcesOpen}
        health={healthData}
        loading={healthLoading}
        error={healthError}
        onClose={() => setSourcesOpen(false)}
        onRefresh={() => void fetchHealth()}
      />
    </div>
  );
}
