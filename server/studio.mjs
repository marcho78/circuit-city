/**
 * Circuit City — Omarchy Studio backend middleware for Vite dev & preview.
 *
 * Mount at root in Vite:
 *   server.middlewares.use(studioMiddleware);
 *   previewServer.middlewares.use(studioMiddleware);
 *
 * Routes:
 *   GET  /api/studio/status   — Non-secret capability, rate/cost limits, privacy notice
 *   POST /api/studio/palette  — Opt-in bounded JSON palette refinement (hex swatches + intent only)
 *
 * Environment variables (all optional; local deterministic mode works with none set):
 *   CC_STUDIO_API_KEY              Server-side bearer token for OpenAI-compatible chat completions
 *   CC_STUDIO_API_URL              Endpoint URL (default: https://api.openai.com/v1/chat/completions)
 *   CC_STUDIO_MODEL                Model identifier (default: gpt-4o-mini)
 *   CC_STUDIO_RATE_LIMIT_MAX       Max requests per client per window (default: 6)
 *   CC_STUDIO_RATE_LIMIT_WINDOW_MS Rate-limit window in ms (default: 60000)
 *   CC_STUDIO_DAILY_CAP            Global max AI requests per UTC day (default: 60)
 *   CC_STUDIO_MAX_TOKENS           Max completion tokens per call (default: 260)
 *   CC_STUDIO_TIMEOUT_MS           Upstream fetch timeout in ms (default: 12000)
 */

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_BODY_BYTES = 8 * 1024;
const FORBIDDEN_KEYS = new Set([
  'image',
  'images',
  'photo',
  'photos',
  'canvas',
  'pixels',
  'dataurl',
  'data_url',
  'screenshot',
  'file',
  'files',
  'desktop',
  'command',
  'shell',
]);

const PRIVACY_NOTICE =
  'Only sampled hex swatches, short intent text, and simulated departure labels are sent when AI Assist is opted in. No images, pixels, or host files are accepted.';

function parsePositiveInt(val, fallback, min = 1, max = 1000000) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function sendJson(res, statusCode, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(payload);
}

function getClientKey(req) {
  return String(req.socket?.remoteAddress || 'local').slice(0, 64);
}

function isJsonContentType(req) {
  const raw = req.headers?.['content-type'];
  if (typeof raw !== 'string' || !raw.trim()) return false;
  const mediaType = raw.split(';')[0].trim().toLowerCase();
  return mediaType === 'application/json';
}

function isAllowedPostOrigin(req) {
  const fetchSite = req.headers?.['sec-fetch-site'];
  if (typeof fetchSite === 'string' && fetchSite.trim().toLowerCase() === 'cross-site') {
    return false;
  }
  const origin = req.headers?.origin;
  if (origin === undefined) {
    return true;
  }
  if (typeof origin !== 'string') return false;
  const trimmed = origin.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null') {
    return false;
  }
  const hostHeader = typeof req.headers?.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
  if (!hostHeader) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return parsed.host.toLowerCase() === hostHeader;
  } catch {
    return false;
  }
}

function containsPrivateOrImageData(value, depth = 0) {
  if (depth > 5 || value == null) return false;
  if (typeof value === 'string') {
    return /data:image\//i.test(value) || value.length > 2048;
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsPrivateOrImageData(item, depth + 1));
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(k.toLowerCase())) return true;
      if (containsPrivateOrImageData(v, depth + 1)) return true;
    }
  }
  return false;
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    let settled = false;

    const fail = (code, message) => {
      if (settled) return;
      settled = true;
      const err = new Error(message);
      err.statusCode = code;
      reject(err);
    };

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        fail(413, `Request exceeds ${maxBytes}-byte limit (images and raw pixel payloads are disallowed).`);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Request body must be valid JSON.');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', () => {
      fail(400, 'Failed to read request body.');
    });
  });
}

function validatePaletteInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Payload must be a JSON object.' };
  }
  if (containsPrivateOrImageData(body)) {
    return { error: 'Privacy policy: images, raw pixels, and private host fields are never accepted.' };
  }
  if (body.optIn !== true) {
    return { error: 'Explicit optIn: true is required before invoking the AI palette route.' };
  }
  if (!Array.isArray(body.sampledSwatches) || body.sampledSwatches.length < 1 || body.sampledSwatches.length > 8) {
    return { error: 'sampledSwatches must contain 1 to 8 valid #rrggbb hex values.' };
  }
  const sampledSwatches = [];
  for (const hex of body.sampledSwatches) {
    if (typeof hex !== 'string' || !HEX_RE.test(hex.trim())) {
      return { error: `Invalid swatch hex: ${String(hex).slice(0, 24)}` };
    }
    sampledSwatches.push(hex.trim().toLowerCase());
  }

  const intent = typeof body.intent === 'string' ? body.intent.trim().slice(0, 200) : '';
  const location = typeof body.location === 'string' && body.location.trim()
    ? body.location.trim().slice(0, 80)
    : 'OMARCHY CENTRAL';
  const mode = body.mode === 'light' ? 'light' : 'dark';

  const departures = Array.isArray(body.departures)
    ? body.departures.slice(0, 4).map((d) => ({
        line: String(d?.line ?? '01').slice(0, 8),
        to: String(d?.to ?? 'Station').slice(0, 32),
        seconds: Number.isFinite(Number(d?.seconds)) ? Math.max(0, Math.round(Number(d.seconds))) : 0,
      }))
    : [];

  return {
    value: {
      intent: intent || 'Make a night theme from this view. Keep the departures easy to read.',
      location,
      mode,
      sampledSwatches,
      departures,
    },
  };
}

function parseBoundedModelJson(content) {
  if (typeof content !== 'string' || !content.trim()) return null;
  let text = content.trim();
  // Strip markdown code fence if model wrapped JSON
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) text = fenceMatch[1].trim();

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

  const slots = ['accent', 'background', 'foreground', 'secondary'];
  const out = {};
  for (const key of slots) {
    const val = parsed[key];
    if (typeof val !== 'string' || !HEX_RE.test(val.trim())) {
      return null;
    }
    out[key] = val.trim().toLowerCase();
  }

  out.mode = parsed.mode === 'light' ? 'light' : 'dark';
  out.name =
    typeof parsed.name === 'string' && parsed.name.trim()
      ? parsed.name.trim().replace(/[^\w\s-]/g, '').slice(0, 48)
      : 'Omarchy Station Theme';
  out.rationale =
    typeof parsed.rationale === 'string' && parsed.rationale.trim()
      ? parsed.rationale.trim().slice(0, 180)
      : 'Refined from sampled viewport swatches for departure readability.';

  return out;
}

function resolveStudioSubpath(req) {
  const rawUrl = String(req.url || '/');
  const pathname = rawUrl.split('?')[0];

  if (pathname === '/api/studio' || pathname.startsWith('/api/studio/')) {
    return pathname.slice('/api/studio'.length) || '/';
  }

  // Also support mounting directly at /api/studio in Connect/Vite
  const orig = String(req.originalUrl || '').split('?')[0];
  if (req.baseUrl === '/api/studio' || orig.startsWith('/api/studio/')) {
    return pathname || '/';
  }

  return null;
}

export function createStudioMiddleware({
  env = process.env,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
} = {}) {
  const perClientHits = new Map();
  let dailyDayKey = new Date(now()).toISOString().slice(0, 10);
  let dailyCount = 0;

  function readConfig() {
    const apiKey = typeof env.CC_STUDIO_API_KEY === 'string' ? env.CC_STUDIO_API_KEY.trim() : '';
    const apiUrl =
      typeof env.CC_STUDIO_API_URL === 'string' && env.CC_STUDIO_API_URL.trim()
        ? env.CC_STUDIO_API_URL.trim()
        : 'https://api.openai.com/v1/chat/completions';
    const model =
      typeof env.CC_STUDIO_MODEL === 'string' && env.CC_STUDIO_MODEL.trim()
        ? env.CC_STUDIO_MODEL.trim()
        : 'gpt-4o-mini';

    return {
      apiKey,
      aiConfigured: apiKey.length > 0,
      apiUrl,
      model,
      rateLimitMax: parsePositiveInt(env.CC_STUDIO_RATE_LIMIT_MAX, 6, 1, 120),
      rateLimitWindowMs: parsePositiveInt(env.CC_STUDIO_RATE_LIMIT_WINDOW_MS, 60000, 1000, 3600000),
      dailyCap: parsePositiveInt(env.CC_STUDIO_DAILY_CAP, 60, 1, 10000),
      maxTokens: parsePositiveInt(env.CC_STUDIO_MAX_TOKENS, 260, 64, 512),
      timeoutMs: parsePositiveInt(env.CC_STUDIO_TIMEOUT_MS, 12000, 1000, 30000),
    };
  }

  function syncDailyBucket() {
    const today = new Date(now()).toISOString().slice(0, 10);
    if (today !== dailyDayKey) {
      dailyDayKey = today;
      dailyCount = 0;
    }
  }

  function getClientWindow(clientKey, windowMs) {
    const t = now();
    const hits = (perClientHits.get(clientKey) || []).filter((ts) => t - ts < windowMs);
    perClientHits.set(clientKey, hits);
    return hits;
  }

  function buildLimitsSnapshot(cfg, clientKey) {
    syncDailyBucket();
    const hits = getClientWindow(clientKey, cfg.rateLimitWindowMs);
    return {
      windowMs: cfg.rateLimitWindowMs,
      maxRequestsPerWindow: cfg.rateLimitMax,
      dailyRequestCap: cfg.dailyCap,
      maxCompletionTokens: cfg.maxTokens,
      remainingInWindow: Math.max(0, cfg.rateLimitMax - hits.length),
      remainingDaily: Math.max(0, cfg.dailyCap - dailyCount),
    };
  }

  return async function studioMiddleware(req, res, next) {
    const subpath = resolveStudioSubpath(req);
    if (subpath === null) {
      if (typeof next === 'function') next();
      return;
    }

    const method = String(req.method || 'GET').toUpperCase();
    const cfg = readConfig();
    const clientKey = getClientKey(req);

    if (method === 'OPTIONS') {
      res.statusCode = 204;
      res.setHeader('Allow', 'GET, POST, OPTIONS');
      res.end();
      return;
    }

    if (subpath === '/status' || subpath === '/status.json' || subpath === '/') {
      if (method !== 'GET') {
        sendJson(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'GET, OPTIONS' });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        aiConfigured: cfg.aiConfigured,
        mode: cfg.aiConfigured ? 'ai-available' : 'local-only',
        provider: cfg.aiConfigured ? 'openai-compatible' : null,
        model: cfg.aiConfigured ? cfg.model : null,
        limits: buildLimitsSnapshot(cfg, clientKey),
        privacy: PRIVACY_NOTICE,
      });
      return;
    }

    if (subpath === '/palette') {
      if (method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST, OPTIONS' });
        return;
      }

      if (!isAllowedPostOrigin(req)) {
        sendJson(res, 403, {
          ok: false,
          fallback: true,
          reason: 'forbidden_origin',
          message: 'Cross-origin or null-origin POST requests are not allowed.',
        });
        return;
      }

      if (!isJsonContentType(req)) {
        sendJson(res, 415, {
          ok: false,
          fallback: true,
          reason: 'unsupported_media_type',
          message: 'POST requests must use Content-Type: application/json.',
        });
        return;
      }

      let rawBody;
      try {
        rawBody = await readJsonBody(req, MAX_BODY_BYTES);
      } catch (err) {
        sendJson(res, err.statusCode || 400, {
          ok: false,
          fallback: true,
          reason: err.statusCode === 413 ? 'payload_too_large' : 'invalid_json',
          message: err.message,
        });
        return;
      }

      const validated = validatePaletteInput(rawBody);
      if (validated.error) {
        sendJson(res, 400, {
          ok: false,
          fallback: true,
          reason: 'validation_failed',
          message: validated.error,
        });
        return;
      }

      const limits = buildLimitsSnapshot(cfg, clientKey);

      if (!cfg.aiConfigured) {
        sendJson(res, 503, {
          ok: false,
          fallback: true,
          reason: 'ai_unconfigured',
          message: 'Server AI key (CC_STUDIO_API_KEY) is not configured. Using local deterministic mode.',
          limits,
        });
        return;
      }

      if (limits.remainingInWindow <= 0) {
        const retrySec = Math.max(1, Math.ceil(cfg.rateLimitWindowMs / 1000));
        sendJson(
          res,
          429,
          {
            ok: false,
            fallback: true,
            reason: 'rate_limited',
            message: `Rate limit reached (${cfg.rateLimitMax} requests per ${retrySec}s). Using local deterministic mode.`,
            limits,
          },
          { 'Retry-After': String(retrySec) },
        );
        return;
      }

      if (limits.remainingDaily <= 0) {
        sendJson(res, 429, {
          ok: false,
          fallback: true,
          reason: 'daily_cap_reached',
          message: `Daily AI request budget (${cfg.dailyCap}/day) reached. Using local deterministic mode.`,
          limits,
        });
        return;
      }

      if (typeof fetchImpl !== 'function') {
        sendJson(res, 503, {
          ok: false,
          fallback: true,
          reason: 'fetch_unavailable',
          message: 'Node fetch is unavailable; using local deterministic mode.',
          limits,
        });
        return;
      }

      // Record quota consumption before upstream call to prevent burst bypass
      const hits = getClientWindow(clientKey, cfg.rateLimitWindowMs);
      hits.push(now());
      perClientHits.set(clientKey, hits);
      dailyCount += 1;
      const updatedLimits = buildLimitsSnapshot(cfg, clientKey);

      const input = validated.value;
      const systemPrompt = [
        'You design cohesive Omarchy Linux desktop themes for Circuit City.',
        'Return ONLY a single JSON object with keys: name, mode, background, foreground, accent, secondary, rationale.',
        'All four color values must be 6-digit #rrggbb hex strings.',
        'Ensure high readability: foreground vs background >= 7:1, accent and secondary readable on dark/light panels.',
        'Never include code, commands, URLs, or extra keys.',
      ].join(' ');

      const userPrompt = JSON.stringify({
        location: input.location,
        mode: input.mode,
        intent: input.intent,
        sampledSwatches: input.sampledSwatches,
        nextDepartures: input.departures,
      });

      try {
        const upstreamRes = await fetchImpl(cfg.apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cfg.apiKey}`,
          },
          signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(cfg.timeoutMs) : undefined,
          body: JSON.stringify({
            model: cfg.model,
            temperature: 0.4,
            max_tokens: cfg.maxTokens,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
        });

        if (!upstreamRes.ok) {
          sendJson(res, 502, {
            ok: false,
            fallback: true,
            reason: 'upstream_error',
            message: `Upstream model returned HTTP ${upstreamRes.status}; fell back to local deterministic mode.`,
            limits: updatedLimits,
          });
          return;
        }

        const upstreamJson = await upstreamRes.json();
        const content = upstreamJson?.choices?.[0]?.message?.content;
        const boundedPalette = parseBoundedModelJson(content);

        if (!boundedPalette) {
          sendJson(res, 502, {
            ok: false,
            fallback: true,
            reason: 'invalid_model_output',
            message: 'Model output failed bounded hex slot validation; fell back to local deterministic mode.',
            limits: updatedLimits,
          });
          return;
        }

        sendJson(res, 200, {
          ok: true,
          fallback: false,
          model: cfg.model,
          palette: boundedPalette,
          limits: updatedLimits,
        });
      } catch (err) {
        const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
        sendJson(res, 504, {
          ok: false,
          fallback: true,
          reason: isTimeout ? 'upstream_timeout' : 'upstream_network_error',
          message: isTimeout
            ? 'AI model request timed out; fell back to local deterministic mode.'
            : 'Unable to reach AI model endpoint; fell back to local deterministic mode.',
          limits: updatedLimits,
        });
      }
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Unknown /api/studio route' });
  };
}

export const studioMiddleware = createStudioMiddleware();
export default studioMiddleware;
