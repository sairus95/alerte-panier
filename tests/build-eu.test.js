// Tests du script de publication de la liste européenne (Safety Gate + RASFF), avec un faux serveur.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
function run(dir, env) {
  return spawnSync(process.execPath, ['-r', path.join(__dirname, 'fixtures', 'mock-fetch.js'), path.join(ROOT, 'scripts', 'build-eu.js'), dir, '2'],
    { env: Object.assign({}, process.env, env), encoding: 'utf8' });
}
const read = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'eu', 'alertes.json'), 'utf8'));

test('Safety Gate et RASFF réunis, plus récents d’abord', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eu-'));
  const r = run(dir, {});
  assert.strictEqual(r.status, 0, r.stderr);
  const d = read(dir);
  assert.strictEqual(d.sources.safetygate.count, 67);
  assert.strictEqual(d.sources.rasff.count, 1);
  assert.strictEqual(d.alerts[0].id, 'RASFF 2026.9001'); // il y a 2 jours : la plus récente
  assert.strictEqual(d.alerts[0].nc, 'France');
});

test('Commission injoignable : les données de la veille restent publiées', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eu-'));
  assert.strictEqual(run(dir, {}).status, 0);
  const r = run(dir, { MOCK_SG: 'ko', MOCK_RASFF: 'ko' });
  assert.strictEqual(r.status, 0, r.stderr);
  const d = read(dir);
  assert.strictEqual(d.sources.safetygate.count, 67);
  assert.strictEqual(d.sources.safetygate.fresh, false);
  assert.strictEqual(d.sources.rasff.count, 1);
  assert.match(r.stdout + r.stderr, /données de la veille conservées/);
});

test('aucune donnée nulle part : échec (rien n’est publié)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eu-'));
  const r = run(dir, { MOCK_SG: 'ko', MOCK_RASFF: 'ko' });
  assert.notStrictEqual(r.status, 0);
  assert.ok(!fs.existsSync(path.join(dir, 'eu', 'alertes.json')));
});
