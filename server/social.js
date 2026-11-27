/**
 * Verified official social media channels and keyless post-discovery links
 * for Facebook, Instagram, and TikTok.
 *
 * Security & platform-policy note:
 * Facebook, Instagram, and TikTok require authenticated OAuth tokens/app secrets
 * or enforce login walls against scraping. To remain 100% keyless and respectful
 * of platform terms, we pair verified official organiser profiles with direct
 * deep-linked post/video search URLs on each platform (strictly allowlisted HTTPS hosts).
 */

const ALLOWED_SOCIAL_HOSTS = new Set([
  'www.facebook.com',
  'facebook.com',
  'www.instagram.com',
  'instagram.com',
  'www.tiktok.com',
  'tiktok.com',
]);

/**
 * Verified official social handles for connected Singapore venues and organisers.
 */
export const PROVIDER_SOCIAL_PROFILES = {
  'gardens-by-the-bay': {
    facebook: { handle: 'gardensbythebay', url: 'https://www.facebook.com/gardensbythebay' },
    instagram: { handle: '@gardensbythebay', url: 'https://www.instagram.com/gardensbythebay/' },
    tiktok: { handle: '@gardensbythebay', url: 'https://www.tiktok.com/@gardensbythebay' },
  },
  'arts-house-group': {
    facebook: { handle: 'artshousegroup', url: 'https://www.facebook.com/artshousegroup' },
    instagram: { handle: '@artshousegroup', url: 'https://www.instagram.com/artshousegroup/' },
    tiktok: null,
  },
  'singapore-ccc': {
    facebook: {
      handle: 'singaporechineseculturalcentre',
      url: 'https://www.facebook.com/singaporechineseculturalcentre',
    },
    instagram: {
      handle: '@singaporechineseculturalcentre',
      url: 'https://www.instagram.com/singaporechineseculturalcentre/',
    },
    tiktok: { handle: '@SingaporeCCC', url: 'https://www.tiktok.com/@SingaporeCCC' },
  },
  'singapore-art-museum': {
    facebook: { handle: 'singaporeartmuseum', url: 'https://www.facebook.com/singaporeartmuseum' },
    instagram: { handle: '@singaporeartmuseum', url: 'https://www.instagram.com/singaporeartmuseum/' },
    tiktok: { handle: '@singaporeartmuseum', url: 'https://www.tiktok.com/@singaporeartmuseum' },
  },
  'wild-rice': {
    facebook: { handle: 'WildRiceSG', url: 'https://www.facebook.com/WildRiceSG' },
    instagram: { handle: '@wildricesg', url: 'https://www.instagram.com/wildricesg/' },
    tiktok: { handle: '@wildricesg', url: 'https://www.tiktok.com/@wildricesg' },
  },
};

function validateSocialUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_SOCIAL_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function buildSearchTerm(title, venueName) {
  const cleanTitle = String(title || '')
    .replace(/[–—|:()[\]"'“”‘’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Keep query focused so Facebook/TikTok return relevant Singapore posts
  const trimmedTitle = cleanTitle.length > 56 ? cleanTitle.slice(0, 56).trim() : cleanTitle;
  const hasSg = /\bsingapore\b|\bsg\b/i.test(trimmedTitle);
  if (hasSg) return trimmedTitle;
  const shortVenue = String(venueName || '').split(',')[0].trim();
  if (trimmedTitle.length < 28 && shortVenue && shortVenue.length < 30) {
    return `${trimmedTitle} ${shortVenue} Singapore`;
  }
  return `${trimmedTitle} Singapore`;
}

function buildHashtagSlug(title) {
  const words = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['the', 'and', 'for', 'with', 'featuring', 'singapore'].includes(w))
    .slice(0, 3);
  if (words.length === 0) return 'singaporeevents';
  return `${words.join('')}sg`.slice(0, 32);
}

/**
 * Build structured, safe social media channels & post-search links for Facebook, Instagram, and TikTok.
 */
export function buildEventSocialMedia({ providerId, title, venueName, explicitSocial = null }) {
  const baseProfile = PROVIDER_SOCIAL_PROFILES[providerId] || {};
  const merged = {
    facebook: explicitSocial?.facebook ?? baseProfile.facebook ?? null,
    instagram: explicitSocial?.instagram ?? baseProfile.instagram ?? null,
    tiktok: explicitSocial?.tiktok ?? baseProfile.tiktok ?? null,
  };

  const searchQuery = buildSearchTerm(title, venueName);
  const hashtagSlug = buildHashtagSlug(title);

  const channels = [];
  for (const platform of ['facebook', 'instagram', 'tiktok']) {
    const entry = merged[platform];
    if (!entry) continue;
    const safeUrl = validateSocialUrl(entry.url);
    if (!safeUrl) continue;
    channels.push({
      platform,
      handle: String(entry.handle || '').slice(0, 64),
      url: safeUrl,
      label:
        platform === 'facebook'
          ? 'Facebook page'
          : platform === 'instagram'
            ? 'Instagram profile'
            : 'TikTok profile',
    });
  }

  const fbSearchUrl = validateSocialUrl(
    `https://www.facebook.com/search/posts/?q=${encodeURIComponent(searchQuery)}`
  );
  const igExploreUrl = validateSocialUrl(
    `https://www.instagram.com/explore/tags/${encodeURIComponent(hashtagSlug)}/`
  );
  const ttSearchUrl = validateSocialUrl(
    `https://www.tiktok.com/search?q=${encodeURIComponent(searchQuery)}`
  );

  const postSearches = [
    fbSearchUrl && {
      platform: 'facebook',
      url: fbSearchUrl,
      query: searchQuery,
      label: 'Search Facebook posts',
    },
    igExploreUrl && {
      platform: 'instagram',
      url: igExploreUrl,
      query: `#${hashtagSlug}`,
      label: 'Browse Instagram posts',
    },
    ttSearchUrl && {
      platform: 'tiktok',
      url: ttSearchUrl,
      query: searchQuery,
      label: 'Search TikTok videos',
    },
  ].filter(Boolean);

  return {
    channels,
    postSearches,
  };
}
