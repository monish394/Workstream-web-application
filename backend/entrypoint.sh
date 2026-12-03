#!/bin/sh
set -e

echo "=================================================="
echo " [STARTUP] Running database migrations (Alembic)..."
echo "=================================================="
uv run alembic upgrade head

echo "=================================================="
echo " [STARTUP] Initializing Super Admin & Default Statuses... "
echo "=================================================="
uv run python -m app.core.seed

echo "=================================================="
echo " [STARTUP] Starting FastAPI backend server...      "
echo "=================================================="
RELOAD_FLAG=""
if [ "$RELOAD" = "true" ] || [ "$RELOAD" = "1" ] || [ "$APP_ENV" = "development" ]; then
    echo " [HOT RELOAD] Enabled for live development."
    RELOAD_FLAG="--reload"
fi
exec uv run uvicorn app.main:app --host 0.0.0.0 --port 4000 $RELOAD_FLAG
