#!/bin/bash
# (Re)start the Messi public-site preview. Usage: ./serve.sh [public|local|stop]   (default public)
#   public: 0.0.0.0:$PORT, token shared with webapp/.token (open /?token=<token> once)
#   local : 127.0.0.1:$PORT, no token
#   stop  : stop the running instance (only the PID in app.pid)
set -eu
APP=$(cd "$(dirname "$0")" && pwd); PORT=${MESSI_SITE_PORT:-8794}
cd "$APP"
if [ -f app.pid ] && kill -0 "$(cat app.pid)" 2>/dev/null; then kill "$(cat app.pid)"; sleep 1; fi
MODE=${1:-public}
if [ "$MODE" = stop ]; then rm -f app.pid; echo stopped; exit 0; fi
if [ "$MODE" = public ]; then
  TOK=../webapp/.token
  [ -s "$TOK" ] || { umask 077; head -c 18 /dev/urandom | base64 | tr -d '/+=' > "$TOK"; }
  HOST=0.0.0.0; export MESSI_TOKEN=$(cat "$TOK")
else
  HOST=127.0.0.1; unset MESSI_TOKEN
fi
setsid nohup ../.venv/bin/python -m uvicorn app:app --host $HOST --port $PORT --log-level warning \
    --timeout-graceful-shutdown 5 > app.log 2>&1 < /dev/null &
echo $! > app.pid
sleep 3
ss -ltn | grep -q ":$PORT " || { echo "not listening; see $APP/app.log"; exit 1; }
echo "Messi site pid $(cat app.pid) on $HOST:$PORT ($MODE)"
