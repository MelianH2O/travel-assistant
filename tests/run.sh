#!/usr/bin/env bash
# Esegue tutti i test: controllo anti-pubblicazione, regressione, sicurezza, service worker.
# Requisiti (solo per i test, non per l'app): Node 18+, Python 3, Playwright con Chromium (`npm i -D playwright && npx playwright install chromium`).
# Uso: bash tests/run.sh
set -u
REPO="$(cd "$(dirname "$0")/.." && pwd)"
export TA_WORK="${TA_WORK:-$(mktemp -d)}"
export TA_URL="http://localhost:${TA_PORT:-8766}/"
export TA_SW_URL="http://localhost:${TA_SW_PORT:-8767}/"
BASE_REF="${TA_BASE_REF:-9a107de}"   # 0.2.1, ultima versione pubblicata prima del consolidamento
cd "$REPO"

node tools/verifica-pubblicazione.mjs || exit 1
echo "== modello"; node tests/modello.mjs || FAIL_M=1

python3 -m http.server "${TA_PORT:-8766}" --directory "$REPO/docs" >/dev/null 2>&1 & S1=$!
rm -rf "$TA_WORK/v021" "$TA_WORK/v030" "$TA_WORK/site" "$TA_WORK/docs"; mkdir -p "$TA_WORK/site"
git archive "$BASE_REF" docs | tar -x -C "$TA_WORK" && mv "$TA_WORK/docs" "$TA_WORK/v021"
cp -r "$REPO/docs" "$TA_WORK/v030"
# 0.9.1, ultima versione pubblicata: base del test di aggiornamento alla 0.10.0
rm -rf "$TA_WORK/v091"; git archive "${TA_PUB_REF:-4d2f15c}" docs | tar -x -C "$TA_WORK" && mv "$TA_WORK/docs" "$TA_WORK/v091"
python3 -m http.server "${TA_SW_PORT:-8767}" --directory "$TA_WORK/site" >/dev/null 2>&1 & S2=$!
trap 'kill $S1 $S2 2>/dev/null' EXIT
sleep 1

FAIL=${FAIL_M:-0}
for t in regressione sicurezza ux preparazione novanta revisione famiglia sincronizzazione sos guide gastronomia revisione02 revisione03 convertitore service-worker aggiornamento; do
  echo "== $t"
  timeout 300 node "tests/$t.cjs" || FAIL=1
done
[ $FAIL -eq 0 ] && echo "TUTTI I TEST SUPERATI" || echo "CI SONO TEST FALLITI"
exit $FAIL
