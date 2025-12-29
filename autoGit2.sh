#!/usr/bin/env bash

# Auto Git Commit, Push, and Pull Script
# Works on macOS (with fswatch) or Linux (with inotifywait)
# Usage: ./auto-git-sync.sh

WATCH_DIR="."
BRANCH=$(git rev-parse --abbrev-ref HEAD)
INTERVAL=10  # seconds between automatic pulls

echo "Watching directory: $WATCH_DIR"
echo "Auto-committing and pushing changes to branch: $BRANCH"
echo "Will run git pull every $INTERVAL seconds (or when you press Enter)."
echo

# --- Function to perform a commit and push ---
commit_and_push() {
  # Check if there are staged or unstaged changes
  if [[ -n $(git status --porcelain) ]]; then
    TIMESTAMP=$(date +"%Y-%m-%d %H:%M:%S")
    echo "[AutoSync] Changes detected at $TIMESTAMP"
    git add -A
    git commit -m "Auto commit at $TIMESTAMP"
    git push origin "$BRANCH"
    echo "[AutoSync] Push complete."
  fi
}

# --- Function to pull changes ---
pull_changes() {
  echo "[AutoSync] Running git pull..."
  git pull --rebase origin "$BRANCH"
  echo "[AutoSync] Pull complete."
}

# --- Background loop for periodic pulls ---
(
  while true; do
    sleep "$INTERVAL"
    pull_changes
  done
) &

PULL_PID=$!

# --- Trap to clean up background job ---
cleanup() {
  echo "Stopping auto git sync..."
  kill "$PULL_PID" 2>/dev/null
  exit 0
}
trap cleanup SIGINT SIGTERM

# --- File watching loop ---
if command -v inotifywait >/dev/null 2>&1; then
  # Linux
  inotifywait -m -r -e modify,create,delete,move "$WATCH_DIR" --exclude '\.git/' |
  while read -r _; do
    commit_and_push
  done
elif command -v fswatch >/dev/null 2>&1; then
  # macOS
  fswatch -r --exclude '\.git' "$WATCH_DIR" |
  while read -r _; do
    commit_and_push
  done
else
  echo "Error: neither 'inotifywait' nor 'fswatch' found."
  echo "Install one of them:"
  echo "  brew install fswatch    # macOS"
  echo "  sudo apt install inotify-tools   # Linux"
  exit 1
fi &

WATCH_PID=$!

# --- Listen for Enter key to trigger manual pull ---
while true; do
  read -r -t "$INTERVAL" input
  if [[ $? -eq 0 ]]; then
    pull_changes
  fi
done

