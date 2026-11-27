/**
 * Shared HTTP route handlers for GET /api/events and GET /api/health.
 * Imported directly by both:
 *  - Vercel serverless handlers (/api/events.js, /api/health.js)
 *  - Express AI Studio preview server (/server.ts)
 */

import { checkProvidersHealth, queryEvents } from './aggregator.js';

function extractQuery(req) {
  if (req.query && typeof req.query === 'object') {
    return req.query;
  }
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const obj = {};
    for (const [k, v] of url.searchParams.entries()) {
      obj[k] = v;
    }
    return obj;
  } catch {
    return {};
  }
}

function sendJson(res, statusCode, body, cacheControl = 'no-store') {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', cacheControl);
  if (typeof res.json === 'function') {
    return res.status(statusCode).json(body);
  }
  return res.end(JSON.stringify(body));
}

export async function handleEventsRequest(req, res) {
  if (req.method && req.method.toUpperCase() !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(
      res,
      405,
      { error: 'Method not allowed', message: 'Only GET requests are supported on /api/events.' },
      'no-store'
    );
  }

  try {
    const query = extractQuery(req);
    const result = await queryEvents(query);
    return sendJson(res, result.httpStatus, result.body, result.cacheControl);
  } catch {
    return sendJson(
      res,
      503,
      {
        error: 'Unable to retrieve event listings',
        code: 'INTERNAL_RETRIEVAL_ERROR',
        message: 'A temporary error occurred while collecting event listings. Please try again shortly.',
      },
      'no-store'
    );
  }
}

export async function handleHealthRequest(req, res) {
  if (req.method && req.method.toUpperCase() !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(
      res,
      405,
      { error: 'Method not allowed', message: 'Only GET requests are supported on /api/health.' },
      'no-store'
    );
  }

  try {
    const result = await checkProvidersHealth();
    return sendJson(res, result.httpStatus, result.body, 'public, s-maxage=60, stale-while-revalidate=120');
  } catch {
    return sendJson(
      res,
      503,
      {
        status: 'unavailable',
        message: 'Health check could not be completed.',
      },
      'no-store'
    );
  }
}
