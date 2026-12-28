import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';

import { createStudioMiddleware } from '../server/studio.mjs';

function startTestServer(middleware) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      middleware(req, res, () => {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain');
        res.end('fallthrough');
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

test('studioMiddleware passes unrelated routes to next() and reports local-only status when unconfigured', async () => {
  const mw = createStudioMiddleware({ env: {} });
  const srv = await startTestServer(mw);
  try {
    const other = await fetch(`${srv.baseUrl}/index.html`);
    assert.equal(other.status, 404);
    assert.equal(await other.text(), 'fallthrough');

    const statusRes = await fetch(`${srv.baseUrl}/api/studio/status`);
    assert.equal(statusRes.status, 200);
    const data = await statusRes.json();
    assert.equal(data.aiConfigured, false);
    assert.equal(data.mode, 'local-only');
    assert.equal(data.model, null);
    assert.ok(data.privacy.includes('No images'));
    const caps = await fetch(`${srv.baseUrl}/api/studio/status.json`);
    assert.equal(caps.status, 200);
    assert.deepEqual(await caps.json(), data);

    const postRes = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        optIn: true,
        intent: 'Night theme',
        sampledSwatches: ['#0c1b22', '#ffba58'],
      }),
    });
    assert.equal(postRes.status, 503);
    const postData = await postRes.json();
    assert.equal(postData.ok, false);
    assert.equal(postData.fallback, true);
    assert.equal(postData.reason, 'ai_unconfigured');
  } finally {
    await srv.close();
  }
});

test('studioMiddleware enforces opt-in, privacy rejection of image data, and payload size limit', async () => {
  const mw = createStudioMiddleware({
    env: { CC_STUDIO_API_KEY: 'test-secret-key' },
    fetchImpl: async () => {
      throw new Error('upstream fetch must not be called for invalid payloads');
    },
  });
  const srv = await startTestServer(mw);
  try {
    // Missing optIn
    const noOptIn = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        optIn: false,
        sampledSwatches: ['#ffba58'],
      }),
    });
    assert.equal(noOptIn.status, 400);

    // Forbidden image key
    const withPhoto = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        optIn: true,
        sampledSwatches: ['#ffba58'],
        image: 'data:image/png;base64,AAAA',
      }),
    });
    assert.equal(withPhoto.status, 400);
    const withPhotoJson = await withPhoto.json();
    assert.ok(withPhotoJson.message.toLowerCase().includes('privacy'));

    // Hidden data:image URL inside intent
    const hiddenImg = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        optIn: true,
        sampledSwatches: ['#ffba58'],
        intent: 'use data:image/jpeg;base64,1234',
      }),
    });
    assert.equal(hiddenImg.status, 400);

    // Oversized body (> 8 KB)
    const oversized = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        optIn: true,
        sampledSwatches: ['#ffba58'],
        intent: 'x'.repeat(10000),
      }),
    });
    assert.equal(oversized.status, 413);
  } finally {
    await srv.close();
  }
});

test('studioMiddleware validates bounded AI output, drops extra fields, and enforces rate + daily limits', async () => {
  let fakeTime = Date.UTC(2026, 11, 27, 16, 0, 0);
  let callCount = 0;

  const mockFetch = async (_url, init) => {
    callCount += 1;
    const reqJson = JSON.parse(init.body);
    assert.equal(reqJson.model, 'test-mini');
    assert.equal(reqJson.max_tokens, 200);
    assert.equal(init.headers.Authorization, 'Bearer test-key-123');

    if (callCount === 2) {
      // Simulate malformed/unbounded model response
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '{"accent":"not-hex","shell":"rm -rf /"}' } }],
        }),
      };
    }

    return {
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                name: 'Omarchy Dusk Amber',
                mode: 'dark',
                background: '#0a151c',
                foreground: '#efece4',
                accent: '#ffba58',
                secondary: '#63ffdc',
                rationale: 'Balanced copper highlights against teal mask.',
                unauthorizedAction: 'exec_shell',
              }),
            },
          },
        ],
      }),
    };
  };

  const mw = createStudioMiddleware({
    env: {
      CC_STUDIO_API_KEY: 'test-key-123',
      CC_STUDIO_MODEL: 'test-mini',
      CC_STUDIO_MAX_TOKENS: '200',
      CC_STUDIO_RATE_LIMIT_MAX: '2',
      CC_STUDIO_RATE_LIMIT_WINDOW_MS: '10000',
      CC_STUDIO_DAILY_CAP: '3',
    },
    fetchImpl: mockFetch,
    now: () => fakeTime,
  });

  const srv = await startTestServer(mw);
  const validPayload = JSON.stringify({
    optIn: true,
    intent: 'Warm amber night theme',
    location: 'OMARCHY CENTRAL',
    sampledSwatches: ['#0c1c24', '#ffba58', '#63ffdc'],
    departures: [{ line: '01', to: 'Windows', seconds: 12 }],
  });

  try {
    // Call 1: valid bounded palette response (extra fields stripped)
    const r1 = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: validPayload,
    });
    assert.equal(r1.status, 200);
    const j1 = await r1.json();
    assert.equal(j1.ok, true);
    assert.equal(j1.palette.accent, '#ffba58');
    assert.equal('unauthorizedAction' in j1.palette, false);
    assert.equal(j1.limits.remainingInWindow, 1);

    // Call 2: malformed upstream JSON triggers safe fallback
    const r2 = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: validPayload,
    });
    assert.equal(r2.status, 502);
    const j2 = await r2.json();
    assert.equal(j2.fallback, true);
    assert.equal(j2.reason, 'invalid_model_output');

    // Call 3: within 10s window -> hits per-client rate limit (429)
    const r3 = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: validPayload,
    });
    assert.equal(r3.status, 429);
    assert.ok(r3.headers.get('retry-after'));
    const j3 = await r3.json();
    assert.equal(j3.reason, 'rate_limited');

    // Advance past 10s window -> Call 4 succeeds (uses 3rd of 3 daily cap)
    fakeTime += 15000;
    const r4 = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: validPayload,
    });
    assert.equal(r4.status, 200);

    // Advance another 15s -> Call 5 hits global daily cap (429)
    fakeTime += 15000;
    const r5 = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: validPayload,
    });
    assert.equal(r5.status, 429);
    const j5 = await r5.json();
    assert.equal(j5.reason, 'daily_cap_reached');
  } finally {
    await srv.close();
  }
});

test('studioMiddleware ignores spoofed X-Forwarded-For, requires application/json, and blocks foreign/null origins', async () => {
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({
      choices: [
        {
          message: {
            content: JSON.stringify({
              name: 'Omarchy Dusk',
              mode: 'dark',
              background: '#0a151c',
              foreground: '#efece4',
              accent: '#ffba58',
              secondary: '#63ffdc',
              rationale: 'Mocked bounded palette.',
            }),
          },
        },
      ],
    }),
  });

  const mw = createStudioMiddleware({
    env: {
      CC_STUDIO_API_KEY: 'test-key-456',
      CC_STUDIO_RATE_LIMIT_MAX: '2',
      CC_STUDIO_RATE_LIMIT_WINDOW_MS: '60000',
      CC_STUDIO_DAILY_CAP: '20',
    },
    fetchImpl: mockFetch,
  });

  const srv = await startTestServer(mw);
  const validPayload = JSON.stringify({
    optIn: true,
    intent: 'Night theme',
    sampledSwatches: ['#0c1c24', '#ffba58'],
  });

  try {
    // Reject missing or non-JSON Content-Type (415)
    const textPost = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: validPayload,
    });
    assert.equal(textPost.status, 415);
    assert.equal((await textPost.json()).reason, 'unsupported_media_type');

    const formPost = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'optIn=true',
    });
    assert.equal(formPost.status, 415);

    // Refuse foreign browser Origin and Origin: null (403)
    const foreignOrigin = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
      },
      body: validPayload,
    });
    assert.equal(foreignOrigin.status, 403);
    assert.equal((await foreignOrigin.json()).reason, 'forbidden_origin');

    const nullOrigin = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'null',
      },
      body: validPayload,
    });
    assert.equal(nullOrigin.status, 403);
    assert.equal((await nullOrigin.json()).reason, 'forbidden_origin');

    const crossSiteFetch = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Sec-Fetch-Site': 'cross-site',
      },
      body: validPayload,
    });
    assert.equal(crossSiteFetch.status, 403);

    // Same-origin with application/json; charset=utf-8 succeeds
    const sameOrigin = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Origin: srv.baseUrl,
        'X-Forwarded-For': '203.0.113.10',
      },
      body: validPayload,
    });
    assert.equal(sameOrigin.status, 200);

    // Second request with a DIFFERENT spoofed X-Forwarded-For still counts against the actual socket peer
    const spoofed2 = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: srv.baseUrl,
        'X-Forwarded-For': '198.51.100.77',
      },
      body: validPayload,
    });
    assert.equal(spoofed2.status, 200);

    // Third request with yet another spoofed X-Forwarded-For must hit 429 on the real socket peer
    const spoofed3 = await fetch(`${srv.baseUrl}/api/studio/palette`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: srv.baseUrl,
        'X-Forwarded-For': '192.0.2.99',
      },
      body: validPayload,
    });
    assert.equal(spoofed3.status, 429);
    assert.equal((await spoofed3.json()).reason, 'rate_limited');
  } finally {
    await srv.close();
  }
});
