"""Essai (14/12/2026) : taille d'un catalogue France réduit tiré d'Open Food Facts (ODbL).
Lit l'export Parquet officiel (Hugging Face) avec DuckDB, seulement les colonnes utiles, sans tout télécharger.
Écrit off/catalogue-fr.tsv (code, nom, marque) et affiche les tailles en annotations GitHub."""
import duckdb, gzip, os, subprocess, sys, time
URL = sys.argv[1] if len(sys.argv) > 1 else 'food.parquet'  # téléchargé avant par le workflow (curl -L)
print(f"::notice::Fichier Parquet : {os.path.getsize(URL)/1e9:.2f} Go")
con = duckdb.connect()
t0 = time.time()
schema = con.execute(f"DESCRIBE SELECT * FROM read_parquet('{URL}')").fetchall()
cols = {r[0]: r[1] for r in schema}
for k in ['code', 'product_name', 'brands', 'countries_tags', 'lang', 'last_modified_t', 'completeness', 'unique_scans_n', 'popularity_key']:
    print(f"::notice::colonne {k} : {cols.get(k, 'absente')}"[:400])
pn = cols.get('product_name', '')
if pn.startswith('STRUCT') or pn.endswith('[]'):
    name = "coalesce(list_filter(product_name, x -> x.lang = 'fr')[1].text, list_filter(product_name, x -> x.lang = 'main')[1].text, product_name[1].text)"
else:
    name = "product_name"
brands = "array_to_string(brands_tags, ',')" if cols.get('brands', '').endswith('[]') else "brands"
q = f"""COPY (
  SELECT code, regexp_replace(trim({name}), '[\\t\\n\\r]+', ' ', 'g') AS nom, regexp_replace(trim(coalesce({brands}, '')), '[\\t\\n\\r]+', ' ', 'g') AS marque
  FROM read_parquet('{URL}')
  WHERE list_contains(countries_tags, 'en:france') AND regexp_matches(code, '^[0-9]{{8,14}}$') AND coalesce(trim({name}), '') <> ''
  ORDER BY code
) TO 'off/catalogue-fr.tsv' (DELIMITER '\t', HEADER false, QUOTE '')"""
os.makedirs('off', exist_ok=True)
con.execute(q)
t1 = time.time()
n = sum(1 for _ in open('off/catalogue-fr.tsv', encoding='utf8'))
raw = os.path.getsize('off/catalogue-fr.tsv')
gz = len(gzip.compress(open('off/catalogue-fr.tsv', 'rb').read(), 9))
br = None
try:
    subprocess.run(['brotli', '-q', '11', '-f', 'off/catalogue-fr.tsv', '-o', 'off/catalogue-fr.tsv.br'], check=True)
    br = os.path.getsize('off/catalogue-fr.tsv.br')
except Exception as e:
    print('brotli indisponible', e)
with_brand = sum(1 for l in open('off/catalogue-fr.tsv', encoding='utf8') if l.rstrip('\n').split('\t')[2:3] != [''])
print(f"::notice::Catalogue France : {n} produits avec nom ({with_brand} avec marque) ; brut {raw/1e6:.1f} Mo, gzip {gz/1e6:.1f} Mo" + (f", brotli {br/1e6:.1f} Mo" if br else '') + f" ; lecture {t1-t0:.0f} s")
# Variante : produits récents / complets seulement, pour voir l'effet d'un filtre
for label, cond in [('modifiés depuis 2023', "last_modified_t >= 1672531200"), ('scannés au moins 5 fois', "coalesce(unique_scans_n, 0) >= 5")]:
    col = cond.split()[0].replace('coalesce(', '').rstrip(',')
    if col not in cols:
        print(f"::notice::filtre « {label} » : colonne {col} absente"); continue
    c = con.execute(f"SELECT count(*) FROM read_parquet('{URL}') WHERE list_contains(countries_tags, 'en:france') AND regexp_matches(code, '^[0-9]{{8,14}}$') AND coalesce(trim({name}), '') <> '' AND {cond}").fetchone()[0]
    print(f"::notice::Catalogue France {label} : {c} produits (≈ {c / max(n,1) * gz / 1e6:.1f} Mo en gzip)")
head = open('off/catalogue-fr.tsv', encoding='utf8').readlines()[1000:1006]
print('::notice::Exemples : ' + ' | '.join(l.strip().replace('\t', ' / ') for l in head)[:600])
