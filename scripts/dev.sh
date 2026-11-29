#!/usr/bin/env bash
# Run all of Bolo Fit locally without Docker: three APIs + the web app (http://localhost:5173).
# Keys come from ./.env (all optional). Ctrl+C stops everything.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f .env ]; then set -a; . ./.env; set +a; fi

# One set of keys, mapped to the names each service expects.
export LLM_BASE_URL="${AI_BASE_URL:-}" LLM_MODEL="${AI_MODEL:-}" LLM_API_KEY="${AI_API_KEY:-}"
export AZURE_OPENAI_ENDPOINT="${AI_BASE_URL:-}" AZURE_OPENAI_DEPLOYMENT="${AI_MODEL:-}" AZURE_OPENAI_API_KEY="${AI_API_KEY:-}"

trap 'kill 0' EXIT
mkdir -p services/diary-api/data
(cd services/diary-api && [ -d node_modules ] || npm install) >/dev/null
(cd services/workout-api && [ -d node_modules ] || npm install) >/dev/null
if [ ! -d services/coach/.venv ]; then python3 -m venv services/coach/.venv && services/coach/.venv/bin/pip install -q -r services/coach/requirements.txt; fi
(cd web && [ -d node_modules ] || npm install) >/dev/null

(cd services/diary-api && PORT=8787 DATA_FILE=./data/db.json node src/server.js) &
(cd services/workout-api && PORT=8788 node server.mjs) &
(cd services/coach && DIARY_API_URL=http://127.0.0.1:8787 .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000) &
(cd web && npm run dev) &
wait
