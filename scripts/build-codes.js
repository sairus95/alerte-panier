/* Index des codes-barres des rappels européens et hors UE (Alerte Panier 1.25.0), pour la veille Android
   « application fermée » : quelques centaines de Ko au lieu des ~9 Mo des listes complètes.
   Lit <dossier>/eu/alertes.json et <dossier>/monde/alertes.json, écrit <dossier>/codes/alertes.json :
   { v, generated, sources, items: [[route, zone, pays, titre, [codes]]] } — route = adresse de la fiche dans
   l'application (« eu-… », « monde-… », mêmes règles que AP.euRoute / AP.mondeRoute), zone = « eu » ou « monde ».
   Usage : node scripts/build-codes.js <dossier> */
'use strict';
const fs = require('fs');
const path = require('path');

const PAYS = { CA: 'Canada', US: 'États-Unis', GB: 'Royaume-Uni', AU: 'Australie', NZ: 'Nouvelle-Zélande', CH: 'Suisse', BE: 'Belgique' };
const route = (zone, id) => zone + '-' + String(id).replace(/[^A-Za-z0-9]/g, '-');
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
function validGTIN(k) {
  if (!/^\d{8,14}$/.test(k)) return false;
  const d = k.padStart(14, '0').split('').map(Number);
  let s = 0; for (let i = 0; i < 13; i++) s += d[i] * (i % 2 ? 1 : 3);
  return (10 - (s % 10)) % 10 === d[13];
}
function codesOf(a) {
  const out = [];
  (a.g || []).forEach((g) => { const k = String(g).replace(/\D/g, '').replace(/^0+(?=\d{8})/, ''); if (validGTIN(k) && out.indexOf(k) < 0) out.push(k); });
  return out;
}
function build(eu, monde, now) {
  const items = [], sources = {};
  if (eu && Array.isArray(eu.alerts)) {
    eu.alerts.forEach((a) => {
      const c = codesOf(a); if (!c.length) return;
      items.push([route('eu', a.id), 'eu', clip(a.nc, 40), clip([a.p, a.b].filter(Boolean).join(' — ') || 'Produit signalé dangereux', 160), c]);
    });
    sources.eu = eu.generated || '';
  }
  if (monde && Array.isArray(monde.alerts)) {
    monde.alerts.forEach((a) => {
      const c = codesOf(a); if (!c.length) return;
      items.push([route('monde', a.id), 'monde', PAYS[a.pays] || a.pays || '', clip([a.p || a.t, a.b].filter(Boolean).join(' — ') || 'Produit rappelé', 160), c]);
    });
    sources.monde = monde.generated || '';
  }
  return { v: 1, generated: new Date(now || Date.now()).toISOString(), sources, count: items.length, items };
}
function main() {
  const dir = process.argv[2] || 'out';
  const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { return null; } };
  const res = build(read('eu/alertes.json'), read('monde/alertes.json'));
  if (!res.count) { console.log('::warning::Index des codes-barres vide : non publié.'); return; }
  fs.mkdirSync(path.join(dir, 'codes'), { recursive: true });
  const txt = JSON.stringify(res);
  fs.writeFileSync(path.join(dir, 'codes', 'alertes.json'), txt);
  console.log('::notice::Index des codes-barres (veille Android) : ' + res.count + ' rappels européens et hors UE avec code-barres, ' + Math.round(txt.length / 1024) + ' Ko');
}
if (require.main === module) main();
module.exports = { build, route, codesOf };
