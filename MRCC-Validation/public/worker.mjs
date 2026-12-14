import { ExerciseRun, configFor } from '/_source/lab/run.mjs';
import { procedures, scenarios, schedule } from '/_source/lab/scenarios.mjs';
import { compareRuns, resultsCsv } from '/_source/lab/scoring.mjs';
import { InputError } from '/_source/Polar-Dispatch/lib/changes.mjs';

const runRoute = /^\/api\/runs\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/(actions|polar|log))?$/;
const now = () => performance.timeOrigin + performance.now();

function send(body, type, { status = 200, download } = {}) {
  const headers = { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' };
  if (download) headers['Content-Disposition'] = `attachment; filename="${download}"`;
  return new Response(body, { status, headers });
}

function json(value, options) {
  return send(JSON.stringify(value, null, options?.download ? 2 : 0), 'application/json', options);
}

async function store(id, record) {
  const path = id ? `/_runs/${id}` : '/_runs';
  const headers = { 'X-MRCC-Run-Store': '1' };
  const response = await fetch(path, record ? {
    method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(record),
  } : { headers, cache: 'no-store' });
  if (response.status === 404) throw new InputError('Exercise run not found.', 404);
  if (!response.ok) throw Error('The launcher could not access the exercise records.');
  return record ? undefined : response.json();
}

async function save(run) {
  if (run.dirty) {
    await store(run.id, run.data);
    run.dirty = false;
  }
}

async function tick(run, time) {
  try {
    run.tick(time);
  } catch (error) {
    console.error('Exercise simulation failed', run.id, error);
    run.record(time, 'simulation_error', { reason: error.message });
    run.finish(time, 'interrupted', 'simulation_error');
  }
  await save(run);
}

async function body(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) {
    throw new InputError('Use a JSON request.', 415);
  }
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > 65_536) throw new InputError('Request is too large.', 413);
  try {
    const input = JSON.parse(new TextDecoder().decode(bytes));
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error();
    return input;
  } catch {
    throw new InputError('Expected a JSON object.');
  }
}

async function results() {
  const records = await store();
  const runs = records.map(data => new ExerciseRun(data.config, data));
  for (const run of runs) {
    if (run.data.status === 'running') await tick(run, now());
  }
  return compareRuns(runs.map(run => run.summary()));
}

async function handle(request, path) {
  const { method } = request;
  if (path === '/api/catalog' && method === 'GET') return json({ scenarios, procedures, schedule });
  if (path === '/api/runs' && method === 'POST') {
    const run = new ExerciseRun(configFor(await body(request)));
    await save(run);
    return json({ id: run.id }, { status: 201 });
  }
  if (method === 'GET') {
    if (path === '/api/results') return json(await results());
    if (path === '/api/results.json') return json(await results(), { download: 'mrcc-comparison.json' });
    if (path === '/api/results.csv') {
      return send(resultsCsv((await results()).runs), 'text/csv', { download: 'mrcc-results.csv' });
    }
  }

  const route = runRoute.exec(path);
  if (!route) throw new InputError('Exercise route not found.', 404);
  const [, id, action] = route;
  const data = await store(id);
  const run = new ExerciseRun(data.config, data);
  if (action === 'polar' && (!run.automatic || !run.data.state)) {
    throw new InputError('Start the assigned Polar Dispatch run first.', 409);
  }
  if (method === 'GET') {
    if (action === 'log') {
      if (['armed', 'running'].includes(run.data.status)) {
        throw new InputError('The assessment log becomes available after the run.', 409);
      }
      return json({ run: run.summary(), exercise: run.data }, { download: `mrcc-run-${id}.json` });
    }
    if (!action || action === 'polar') {
      const time = now();
      await tick(run, time);
      const view = run.view(time);
      return json(action === 'polar' ? { ...run.data.state, exerciseView: view } : view);
    }
  }
  if (method === 'POST' && ['actions', 'polar'].includes(action)) {
    const input = await body(request);
    const time = now();
    try {
      const response = run.act(action === 'polar' ? { kind: 'native', input } : input, time);
      return json(action === 'polar' ? { ...response, ok: true } : { ...response, run: run.view(time) });
    } finally {
      await save(run);
    }
  }
  throw new InputError('Exercise route not found.', 404);
}

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

// Serialize exercise requests from the operator tab and the integrated workspace.
let pending = Promise.resolve();
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/api/')) return;
  const response = pending.then(() => handle(event.request, url.pathname)).catch(error => {
    if (!(error instanceof InputError)) console.error(error);
    return json({ error: error instanceof InputError ? error.message : 'The exercise could not complete that action.' }, {
      status: error.status ?? 500,
    });
  });
  pending = response.then(() => undefined);
  event.respondWith(response);
});
