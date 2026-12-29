"""Catalogue France tiré d'Open Food Facts (Alerte Panier 1.25.0).

Lit l'export Parquet officiel d'Open Food Facts (Hugging Face, ~8 Go) par morceaux, colonnes utiles seulement,
et écrit dans <dossier>/off/ :
  - catalogue-fr.tsv.gz : produits vendus en France les plus scannés, une ligne « code<TAB>nom<TAB>marque<TAB>quantité » ;
  - catalogue-fr.json   : date, nombre de produits, source et licence.
Licence : Open Database License (ODbL) ; contenus sous Database Contents License ; « © les contributeurs d'Open Food
Facts ». Le fichier reste séparé des fichiers de rappels (pas de base combinée).
Usage : python3 -u scripts/build-off.py food.parquet out [scans_min] [max_produits]"""
import gzip, json, os, re, sys, time
import pyarrow.parquet as pq

SRC, OUT = sys.argv[1], sys.argv[2]
SCANS = int(sys.argv[3]) if len(sys.argv) > 3 else 5
MAX = int(sys.argv[4]) if len(sys.argv) > 4 else 80000
CODE = re.compile(r'^\d{8,14}$'); WS = re.compile(r'[\t\r\n]+')

def gtin_ok(c):
    d = [int(x) for x in c.zfill(14)]
    s = sum(v * (3 if i % 2 == 0 else 1) for i, v in enumerate(d[:13]))
    return (10 - s % 10) % 10 == d[13]

def nom(v):
    if v is None: return ''
    if isinstance(v, str): return v
    if isinstance(v, list):
        by = {x.get('lang'): x.get('text') for x in v if isinstance(x, dict)}
        return by.get('fr') or by.get('main') or next((t for t in by.values() if t), '') or ''
    return str(v)

f = pq.ParquetFile(SRC)
names = f.schema_arrow.names
cols = [c for c in ['code', 'product_name', 'brands', 'quantity', 'countries_tags', 'unique_scans_n'] if c in names]
missing = {'code', 'product_name', 'countries_tags', 'unique_scans_n'} - set(cols)
if missing: sys.exit('colonnes absentes : ' + ', '.join(sorted(missing)))
t0 = time.time(); rows = []; total = 0
for i, b in enumerate(f.iter_batches(batch_size=50000, columns=cols)):
    d = b.to_pydict(); total += b.num_rows
    for j in range(b.num_rows):
        sc = d['unique_scans_n'][j]
        if not sc or sc < SCANS: continue
        ct = d['countries_tags'][j]
        if not ct or 'en:france' not in ct: continue
        code = (d['code'][j] or '').strip()
        if not CODE.match(code) or not gtin_ok(code): continue
        name = WS.sub(' ', nom(d['product_name'][j])).strip()[:120]
        if not name: continue
        brand = WS.sub(' ', (d.get('brands') or [None] * b.num_rows)[j] or '').split(',')[0].strip()[:60]
        qty = WS.sub(' ', (d.get('quantity') or [None] * b.num_rows)[j] or '').strip()[:20]
        rows.append((sc, code, name, brand, qty))
    if i % 40 == 0: print(f"lu {total} produits, {len(rows)} retenus, {time.time()-t0:.0f} s", flush=True)
rows.sort(key=lambda r: (-r[0], r[1]))
seen, out = set(), []
for sc, code, name, brand, qty in rows:
    k = code.lstrip('0')
    if k in seen: continue
    seen.add(k); out.append(f"{code}\t{name}\t{brand}\t{qty}")
    if len(out) >= MAX: break
if len(out) < 1000: sys.exit(f'catalogue trop petit ({len(out)} produits) : non publié')
os.makedirs(os.path.join(OUT, 'off'), exist_ok=True)
data = ('\n'.join(out) + '\n').encode('utf8')
with open(os.path.join(OUT, 'off', 'catalogue-fr.tsv.gz'), 'wb') as fh:
    fh.write(gzip.compress(data, 9, mtime=0))
meta = {'v': 1, 'generated': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'count': len(out), 'scans_min': SCANS,
        'source': 'Open Food Facts — export Parquet (huggingface.co/datasets/openfoodfacts/product-database)',
        'licence': 'Open Database License (ODbL) — © les contributeurs d’Open Food Facts', 'pays': 'France',
        'colonnes': ['code', 'nom', 'marque', 'quantite']}
json.dump(meta, open(os.path.join(OUT, 'off', 'catalogue-fr.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
gz = os.path.getsize(os.path.join(OUT, 'off', 'catalogue-fr.tsv.gz'))
print(f"::notice::Catalogue Open Food Facts : {len(out)} produits vendus en France (scannés au moins {SCANS} fois, sur {total}) ; {len(data)/1e6:.1f} Mo, {gz/1e6:.2f} Mo compressé ; {time.time()-t0:.0f} s", flush=True)
print('::notice::Exemples : ' + ' | '.join(l.replace('\t', ' / ') for l in out[:5])[:500], flush=True)
