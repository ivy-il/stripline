#!/usr/bin/env bash
# Deploys the WordPress plugin (wordpress-plugin/stripline-headless) from Git to cms.stripline.co.il over SSH.
# Only committed files go up (git archive of HEAD); the version on the server is kept as a backup first.
#   bash tools/deploy-plugin.sh
# Key and host can be overridden: SSH_KEY=... SSH_HOST=root@... bash tools/deploy-plugin.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

KEY="${SSH_KEY:-$HOME/.ssh/claude_ir_box21}"
HOST="${SSH_HOST:-root@box21.mediacast.co.il}"
SITE=/home/stripline/domains/cms.stripline.co.il/public_html
PLUGINS="$SITE/wp-content/plugins"
NAME=stripline-headless
SRC=wordpress-plugin/$NAME

if [ -n "$(git status --porcelain -- "$SRC")" ]; then
  echo "Uncommitted changes in $SRC; commit them first (only committed files are deployed)." >&2
  exit 1
fi
VER=$(git show "HEAD:$SRC/$NAME.php" | sed -n 's/^ \* Version: *//p')
echo "Deploying $NAME $VER ($(git rev-parse --short HEAD)) to $HOST"

ARCHIVE=/root/.$NAME-deploy.tar
git archive --format=tar HEAD "$SRC" | ssh -i "$KEY" -o BatchMode=yes "$HOST" "cat > $ARCHIVE"
ssh -i "$KEY" -o BatchMode=yes "$HOST" bash -s -- "$PLUGINS" "$NAME" "$VER" "$ARCHIVE" <<'REMOTE'
set -euo pipefail
PLUGINS=$1 NAME=$2 VER=$3 ARCHIVE=$4
STAMP=$(date +%Y%m%d-%H%M%S)
BACKUPS=/home/stripline/plugin-backups
TMP=$(mktemp -d)
trap 'rm -rf "$TMP" "$ARCHIVE"' EXIT
mkdir -p "$BACKUPS"
tar -x -C "$TMP" -f "$ARCHIVE"
[ -f "$TMP/wordpress-plugin/$NAME/$NAME.php" ] || { echo "archive is missing $NAME.php" >&2; exit 1; }
OLD=$(sed -n 's/^ \* Version: *//p' "$PLUGINS/$NAME/$NAME.php" 2>/dev/null || true)
[ -d "$PLUGINS/$NAME" ] && tar -czf "$BACKUPS/$NAME-${OLD:-unknown}-$STAMP.tgz" -C "$PLUGINS" "$NAME"
rm -rf "$PLUGINS/.$NAME-new"
mv "$TMP/wordpress-plugin/$NAME" "$PLUGINS/.$NAME-new"
chown -R stripline:stripline "$PLUGINS/.$NAME-new"
find "$PLUGINS/.$NAME-new" -type d -exec chmod 755 {} + ; find "$PLUGINS/.$NAME-new" -type f -exec chmod 644 {} +
rm -rf "$PLUGINS/.$NAME-old"
[ -d "$PLUGINS/$NAME" ] && mv "$PLUGINS/$NAME" "$PLUGINS/.$NAME-old"
mv "$PLUGINS/.$NAME-new" "$PLUGINS/$NAME"
rm -rf "$PLUGINS/.$NAME-old"
ls -1t "$BACKUPS"/$NAME-*.tgz 2>/dev/null | tail -n +11 | xargs -r rm -f   # keep the last 10
echo "server: ${OLD:-none} -> $VER (backup in $BACKUPS)"
# One-time setup of a new version (the top menu); the plugin's own code skips what is already done.
cd "$PLUGINS/../.."
sudo -u stripline wp eval 'if (function_exists("stripline_menu_seed")) stripline_menu_seed();' || echo "warning: the one-time setup did not run (it runs on the next admin page load)"
sudo -u stripline wp plugin is-active "$NAME" && echo "plugin active"
REMOTE
