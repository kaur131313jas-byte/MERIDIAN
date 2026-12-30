import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

async function isServerReachable(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

describe('Meridian HTTP API smoke checks', () => {
  it('returns health, catalog, bootstrap, and security headers when server is running', async (t) => {
    if (!(await isServerReachable())) {
      t.skip(`Server not reachable at ${BASE_URL}`);
      return;
    }

    const healthRes = await fetch(`${BASE_URL}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    const health = (await healthRes.json()) as { status: string };
    assert.equal(health.status, 'ok');

    const catalogRes = await fetch(`${BASE_URL}/api/discovery/catalog`);
    assert.equal(catalogRes.status, 200);
    const catalog = (await catalogRes.json()) as { profiles: unknown[]; posts: unknown[] };
    assert.ok(Array.isArray(catalog.profiles));
    assert.ok(Array.isArray(catalog.posts));

    const bootRes = await fetch(`${BASE_URL}/api/bootstrap`);
    assert.equal(bootRes.status, 200);
    const boot = (await bootRes.json()) as { profiles: unknown[]; viewerData: unknown };
    assert.ok(Array.isArray(boot.profiles));
    assert.equal(boot.viewerData, null);
  });

  it('rejects unauthenticated requests to protected mutations and private endpoints', async (t) => {
    if (!(await isServerReachable())) {
      t.skip(`Server not reachable at ${BASE_URL}`);
      return;
    }

    const checks: Array<[string, string]> = [
      ['POST', '/api/posts'],
      ['GET', '/api/conversations'],
      ['GET', '/api/account/export'],
      ['DELETE', '/api/account'],
      ['GET', '/api/analytics/me'],
    ];

    for (const [method, endpoint] of checks) {
      const res = await fetch(`${BASE_URL}${endpoint}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? JSON.stringify({ caption: 'test' }) : undefined,
      });
      assert.equal(res.status, 401, `${method} ${endpoint} should require auth`);
    }
  });

  it('validates malformed AI creator payloads with 400 or 401', async (t) => {
    if (!(await isServerReachable())) {
      t.skip(`Server not reachable at ${BASE_URL}`);
      return;
    }

    const res = await fetch(`${BASE_URL}/api/ai/creator-caption`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.ok([400, 401].includes(res.status), `Expected 400 or 401, got ${res.status}`);
  });

  it('exposes 12 distinct AI agents, global search, and public Ventures Hub reads', async (t) => {
    if (!(await isServerReachable())) {
      t.skip(`Server not reachable at ${BASE_URL}`);
      return;
    }

    const agentsRes = await fetch(`${BASE_URL}/api/ai/agents`);
    assert.equal(agentsRes.status, 200);
    const { agents } = (await agentsRes.json()) as { agents: Array<{ id: string }> };
    assert.equal(agents.length, 12);
    assert.equal(new Set(agents.map((a) => a.id)).size, 12);

    const searchRes = await fetch(`${BASE_URL}/api/search?q=climate`);
    assert.equal(searchRes.status, 200);
    const searchData = (await searchRes.json()) as Record<string, unknown[]>;
    assert.ok(Array.isArray(searchData.people));
    assert.ok(Array.isArray(searchData.launches));

    for (const ep of ['/api/launches', '/api/investors', '/api/opportunities', '/api/marketplace/services', '/api/learning']) {
      const r = await fetch(`${BASE_URL}${ep}`);
      assert.equal(r.status, 200, `${ep} should return 200`);
    }
  });

  it('enforces 401 on workspaces, AI memory, startup builder, preferences, and admin endpoints without auth', async (t) => {
    if (!(await isServerReachable())) {
      t.skip(`Server not reachable at ${BASE_URL}`);
      return;
    }

    for (const ep of [
      '/api/workspaces',
      '/api/ai/memory',
      '/api/startup-builder/projects',
      '/api/admin/overview',
      '/api/preferences/me',
      '/api/marketplace/orders',
      '/api/profiles/me/contact',
      '/api/connections',
      '/api/mentorships',
      '/api/collections',
    ]) {
      const r = await fetch(`${BASE_URL}${ep}`);
      assert.equal(r.status, 401, `GET ${ep} should require auth`);
    }
  });

  it('enforces 401 on newly added social, workspace, and Ventures write/delete routes without auth', async (t) => {
    if (!(await isServerReachable())) {
      t.skip(`Server not reachable at ${BASE_URL}`);
      return;
    }

    const protectedMutations: Array<[string, string, unknown?]> = [
      ['POST', '/api/posts/post-1/repost'],
      ['POST', '/api/posts/post-1/pin'],
      ['POST', '/api/notifications/read-all'],
      ['PUT', '/api/profiles/me/contact', { email: 'test@example.com' }],
      ['POST', '/api/notes', { text: 'Hello' }],
      ['DELETE', '/api/notes/note-1'],
      ['POST', '/api/workspaces/ws-1/members', { memberIdentifier: '@demo' }],
      ['PATCH', '/api/workspaces/ws-1/docs/doc-1', { title: 'Updated' }],
      ['DELETE', '/api/workspaces/ws-1/docs/doc-1'],
      ['DELETE', '/api/launches/launch-1'],
      ['DELETE', '/api/investors/inv-1'],
      ['DELETE', '/api/opportunities/opp-1'],
      ['DELETE', '/api/marketplace/services/svc-1'],
      ['DELETE', '/api/learning/lr-1'],
    ];

    for (const [method, endpoint, body] of protectedMutations) {
      const r = await fetch(`${BASE_URL}${endpoint}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(r.status, 401, `${method} ${endpoint} should require auth`);
    }
  });
});
