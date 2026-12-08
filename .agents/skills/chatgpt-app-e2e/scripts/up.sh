#!/usr/bin/env bash
# Idempotent bring-up of the persistent e2e stack for THIS template:
#   template server (FastAPI + /mcp mount), then the ChatGPT app's Codex config.
# Xvfb + the app are NOT started here - xvfb-run + pw_scenario.mjs own them per test.
# Safe to re-run: only starts what's down; recovers idle-reaped services.
set -u
source "$(dirname "$0")/lib.sh"

# 0) a dedicated Fernet key for the e2e DB, so a developer's .env (possibly unset
# or malformed) never decides whether webhook secrets / tokens can be encrypted.
# (32 random bytes, urlsafe-base64: exactly a Fernet key.)
E2E_ENC_KEY_FILE="$E2E_HOME/enc_key.txt"
if [ ! -s "$E2E_ENC_KEY_FILE" ]; then
  python3 -c "import base64,os;print(base64.urlsafe_b64encode(os.urandom(32)).decode())" > "$E2E_ENC_KEY_FILE" \
    || { log "FATAL enc key"; rm -f "$E2E_ENC_KEY_FILE"; exit 1; }
  [ -s "$E2E_ENC_KEY_FILE" ] || { log "FATAL: empty enc key"; exit 1; }
fi
E2E_ENC_KEY="$(cat "$E2E_ENC_KEY_FILE")"

# 1) seed the e2e DB + API key (once; key cached in $API_KEY_FILE)
if [ ! -s "$API_KEY_FILE" ]; then
  log "seeding e2e DB + API key (uv run python seed.py)"
  ( cd "$REPO" && DEV_ENV=dev BACKEND_DB_URI="$BACKEND_DB_URI" E2E_USER_ID="$E2E_USER_ID" \
      GOOGLE_TOKEN_ENC_KEY="$E2E_ENC_KEY" uv run python "$SCRIPT_DIR/seed.py" ) | tail -1 > "$API_KEY_FILE" \
    || { log "FATAL seed"; rm -f "$API_KEY_FILE"; exit 1; }
  [ -s "$API_KEY_FILE" ] || { log "FATAL: seed produced no key"; exit 1; }
else
  # The DB outlives the key cache: re-apply the fixture rows (idempotent) so a
  # stack seeded by an older harness still has every row the scenarios expect.
  ( cd "$REPO" && DEV_ENV=dev BACKEND_DB_URI="$BACKEND_DB_URI" E2E_USER_ID="$E2E_USER_ID" \
      GOOGLE_TOKEN_ENC_KEY="$E2E_ENC_KEY" E2E_SEED_FIXTURES_ONLY=1 uv run python "$SCRIPT_DIR/seed.py" ) >/dev/null \
    || { log "FATAL seed fixtures"; exit 1; }
fi
API_KEY="$(cat "$API_KEY_FILE")"; export API_KEY
log "API key: ${API_KEY:0:12}..."

# 2) template server (FastAPI + FastMCP /mcp mount). SQLite persists on disk.
# GMAIL_PUBSUB_TOPIC is a real config field (common/global_config.py) - setting it
# flips push_available true so the Settings app renders its "Add endpoint" control,
# which the settings_subscribe scenario clicks. No Pub/Sub is ever contacted (there
# is no connected Gmail account); it only ungates the webhook UI.
# GMAIL_FAKE_BACKEND=1 makes _get_gmail_client serve fixture threads instead of
# hitting Google, so the gmail_thread_render scenario can render the reader iframe
# with no linked account / OAuth / network. Hard-refused under DEV_ENV=prod; here
# DEV_ENV=dev so it's active. No Gmail tool ever reaches Google in this stack.
if ! is_up_http "$SRV_URL/health"; then
  log "template server down -> starting mymcp-serve"
  start_detached mcp-server \
    "cd $REPO && exec env DEV_ENV=dev BACKEND_DB_URI=$BACKEND_DB_URI GOOGLE_TOKEN_ENC_KEY=$E2E_ENC_KEY SENTRY_DSN= GMAIL_PUBSUB_TOPIC=projects/mcp-e2e/topics/gmail-e2e GMAIL_FAKE_BACKEND=1 uv run mymcp-serve"
  wait_http "$SRV_URL/health" 90 1 && log "server healthy" || { log "FATAL server"; tail -12 "$E2E_HOME/mcp-server.log"; exit 1; }
fi

# 3) point the ChatGPT app's Codex agent at OpenRouter (GPT Luna) + the /mcp mount
bash "$SCRIPT_DIR/configure_chatgpt.sh" || { log "FATAL configure_chatgpt"; exit 1; }

log "STACK READY"
printf 'server:%s mcp:%s\n' \
  "$(curl -s -o /dev/null -w '%{http_code}' --max-time 4 $SRV_URL/health)" \
  "$(curl -s -o /dev/null -w '%{http_code}' --max-time 4 $MCP_URL)"
