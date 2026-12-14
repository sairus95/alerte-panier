"""Essai (14/12/2026) : taille d'un catalogue France réduit tiré d'Open Food Facts (ODbL).
Lit l'export Parquet officiel par morceaux (pyarrow), seulement 4 colonnes, et écrit off/catalogue-fr.tsv
(code, nom, marque). Affiche l'avancement et les tailles en annotations GitHub. Ne publie rien."""
import gzip, os, re, subprocess, sys, time
import pyarrow.parquet as pq
SRC = sys.argv[1] if len(sys.argv) > 1 else 'food.parquet'
f = pq.ParquetFile(SRC)
sch = f.schema_arrow
print(f"::notice::Parquet {os.path.getsize(SRC)/1e9:.2f} Go, {f.metadata.num_rows} produits, {f.num_row_groups} groupes", flush=True)
for k in ['code', 'product_name', 'brands', 'countries_tags', 'last_modified_t', 'unique_scans_n']:
    print(f"::notice::colonne {k} : {sch.field(k).type if k in sch.names else 'absente'}"[:300], flush=True)
cols = [c for c in ['code', 'product_name', 'brands', 'countries_tags', 'last_modified_t', 'unique_scans_n'] if c in sch.names]
CODE = re.compile(r'^\d{8,14}$'); WS = re.compile(r'[\t\r\n]+')
def nom(v):
    if v is None: return ''
    if isinstance(v, str): return v
    if isinstance(v, list):  # [{lang, text}]
        by = {x.get('lang'): x.get('text') for x in v if isinstance(x, dict)}
        return by.get('fr') or by.get('main') or next((t for t in by.values() if t), '') or ''
    return str(v)
def marque(v):
    if v is None: return ''
    return ','.join(v) if isinstance(v, list) else str(v)
os.makedirs('off', exist_ok=True)
t0 = time.time(); n = recent = scanned = total = 0
with open('off/catalogue-fr.tsv', 'w', encoding='utf8') as out:
    for i, batch in enumerate(f.iter_batches(batch_size=50000, columns=cols)):
        d = batch.to_pydict(); total += batch.num_rows
        for j in range(batch.num_rows):
            ct = d['countries_tags'][j]
            if not ct or 'en:france' not in ct: continue
            code = d['code'][j]
            if not code or not CODE.match(code): continue
            name = WS.sub(' ', nom(d['product_name'][j])).strip()
            if not name: continue
            out.write(code + '\t' + name + '\t' + WS.sub(' ', marque(d['brands'][j])).strip() + '\n'); n += 1
            lm = d.get('last_modified_t', [None])[j] if 'last_modified_t' in d else None
            if lm and int(lm) >= 1672531200: recent += 1
            us = d.get('unique_scans_n', [None])[j] if 'unique_scans_n' in d else None
            if us and int(us) >= 5: scanned += 1
        if i % 20 == 0: print(f"lu {total} produits, {n} France, {time.time()-t0:.0f} s", flush=True)
raw = os.path.getsize('off/catalogue-fr.tsv')
data = open('off/catalogue-fr.tsv', 'rb').read()
gz = len(gzip.compress(data, 9))
subprocess.run(['brotli', '-q', '11', '-f', 'off/catalogue-fr.tsv', '-o', 'off/catalogue-fr.tsv.br'], check=False)
br = os.path.getsize('off/catalogue-fr.tsv.br') if os.path.exists('off/catalogue-fr.tsv.br') else 0
wb = sum(1 for l in data.decode('utf8').split('\n') if l.count('\t') == 2 and not l.endswith('\t'))
print(f"::notice::Catalogue France : {n} produits avec nom ({wb} avec marque) sur {total} ; brut {raw/1e6:.1f} Mo, gzip {gz/1e6:.1f} Mo, brotli {br/1e6:.1f} Mo ; lecture {time.time()-t0:.0f} s", flush=True)
print(f"::notice::Filtres possibles : modifiés depuis 2023 {recent} (≈ {recent/max(n,1)*gz/1e6:.1f} Mo gzip) ; scannés au moins 5 fois {scanned} (≈ {scanned/max(n,1)*gz/1e6:.1f} Mo gzip)", flush=True)
lines = data.decode('utf8').split('\n')
print('::notice::Exemples : ' + ' | '.join(l.replace('\t', ' / ') for l in lines[5000:5006])[:600], flush=True)
