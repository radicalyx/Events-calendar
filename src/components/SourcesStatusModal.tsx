import { useEffect, useRef } from 'react';
import { X, RefreshCw, ExternalLink } from 'lucide-react';
import type { HealthApiResponse } from '../types/events';
import { formatSgTimestamp, isSafeHttpUrl } from '../utils/formatters';

interface SourcesStatusModalProps {
  open: boolean;
  health: HealthApiResponse | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRefresh: () => void;
}

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  operational: { label: 'Live · Operational', className: 'text-[#047857]' },
  ok: { label: 'Live · Operational', className: 'text-[#047857]' },
  snapshot: { label: 'Verified snapshot', className: 'text-[#B45309]' },
  unconfigured: { label: 'Setup required', className: 'text-[#57534E]' },
  timeout: { label: 'Timed out', className: 'text-[#B91C1C]' },
  auth_error: { label: 'Auth error', className: 'text-[#B91C1C]' },
  outage: { label: 'Temporarily unavailable', className: 'text-[#B91C1C]' },
  degraded: { label: 'Degraded', className: 'text-[#B45309]' },
};

export function SourcesStatusModal({
  open,
  health,
  loading,
  error,
  onClose,
  onRefresh,
}: SourcesStatusModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sources-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E7E3DC] bg-[#FAF8F4] shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#E7E3DC] px-6 py-4">
          <div>
            <h2 id="sources-modal-title" className="font-display text-xl font-semibold text-[#171614]">
              Data sources & coverage
            </h2>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Live status from /api/health — runs entirely on public official Singapore calendars with no API keys or secrets required.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Re-check source status"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#D8D2C8] bg-white px-3 text-xs font-semibold text-[#171614] transition-colors hover:border-[#171614] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Re-check</span>
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close sources dialog"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D8D2C8] bg-white text-[#171614] transition-colors hover:border-[#171614]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div className="rounded-lg border border-[#F3C5C5] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          {loading && !health && (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-16 animate-pulse rounded-lg bg-[#EFECE6]" />
              ))}
            </div>
          )}

          {health && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#E7E3DC] bg-white p-3.5">
                  <p className="text-xs text-[#6B655D]">Live sources active</p>
                  <p className="mt-1 font-display text-2xl font-semibold text-[#047857] tabular-nums">
                    {health.summary.operationalLive}/{health.summary.configuredLive}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E7E3DC] bg-white p-3.5">
                  <p className="text-xs text-[#6B655D]">Verified snapshots</p>
                  <p className="mt-1 font-display text-2xl font-semibold text-[#B45309] tabular-nums">
                    {health.summary.verifiedSnapshots}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E7E3DC] bg-white p-3.5">
                  <p className="text-xs text-[#6B655D]">API keys required</p>
                  <p className="mt-1 font-display text-2xl font-semibold text-[#0F766E] tabular-nums">
                    None
                  </p>
                </div>
                <div className="rounded-lg border border-[#E7E3DC] bg-white p-3.5">
                  <p className="text-xs text-[#6B655D]">Checked (SGT)</p>
                  <p className="mt-1 text-xs font-semibold text-[#171614] tabular-nums">
                    {formatSgTimestamp(health.checkedAt)}
                  </p>
                </div>
              </div>

              <ul className="mt-5 divide-y divide-[#E7E3DC] border-y border-[#E7E3DC]">
                {health.providers.map((provider) => {
                  const statusMeta = STATUS_LABELS[provider.status] || {
                    label: provider.status,
                    className: 'text-[#57534E]',
                  };
                  return (
                    <li key={provider.id} className="py-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-[#171614]">
                            {provider.name}
                          </span>
                          {isSafeHttpUrl(provider.attributionUrl) && (
                            <a
                              href={provider.attributionUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${provider.name} website`}
                              className="text-[#6B655D] hover:text-[#0F766E]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                        <span className={`text-xs font-semibold ${statusMeta.className}`}>
                          {statusMeta.label}
                          {provider.statusCode ? ` (HTTP ${provider.statusCode})` : ''}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#57534E]">{provider.accessMethod}</p>
                      <p className="mt-1 text-xs text-[#6B655D]">{provider.message}</p>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-4 space-y-1.5 text-xs leading-relaxed text-[#57534E]">
                <p>
                  <strong className="text-[#171614]">Coverage note:</strong> Singapore Weekend aggregates selected official Singapore venues and calendars and does not claim to list every event in Singapore. Commercial ticketing platforms with anti-bot protections (such as Singapore Sports Hub, SISTIC, or Parkrun SG) are never scraped against access controls.
                </p>
                <p>
                  <strong className="text-[#171614]">Facebook, Instagram & TikTok posts:</strong> Because social platforms require user sign-in or secret API keys for automated feeds, each event links directly to verified organiser social accounts and live event-post searches on Facebook, Instagram, and TikTok.
                </p>
                <p>
                  <strong className="text-[#171614]">Caching & stateless storage:</strong> Responses use standard HTTP edge caching (s-maxage=1800, stale-while-revalidate=3600). Because this app runs without a database, previously fetched datasets are not durably persisted across server restarts.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
