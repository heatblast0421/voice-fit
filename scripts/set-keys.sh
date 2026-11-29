#!/bin/sh
# Usage: sh scripts/set-keys.sh
# Asks for the AI and Sarvam settings and saves them to .env (git-ignored). API keys are typed hidden.
# Press Enter on a question to keep the value already in .env. Nothing is printed back.
set -eu
cd "$(dirname "$0")/.."
touch .env
trap 'stty echo 2>/dev/null || true' EXIT

current() { grep "^$1=" .env | tail -1 | cut -d= -f2- || true; }
save() {
  grep -v "^$1=" .env > .env.tmp || true
  { cat .env.tmp; printf '%s=%s\n' "$1" "$2"; } > .env
  rm -f .env.tmp
}
ask() { # name, label, secret(0/1)
  have=$(current "$1"); hint=""
  [ -n "$have" ] && hint=" [Enter keeps current]"
  printf '%s%s: ' "$2" "$hint"
  [ "$3" = 1 ] && stty -echo
  IFS= read -r v
  [ "$3" = 1 ] && { stty echo; echo; }
  [ -n "$v" ] && save "$1" "$v"
  return 0
}

ask AI_BASE_URL "AI base URL (OpenAI-compatible, e.g. https://RESOURCE.cognitiveservices.azure.com/openai/v1/)" 0
ask AI_MODEL "AI model / deployment name" 0
ask AI_API_KEY "AI API key (hidden)" 1
ask SARVAM_API_KEY "Sarvam API key (hidden)" 1
chmod 600 .env
echo "Saved to .env. Tell Claude you are done."
