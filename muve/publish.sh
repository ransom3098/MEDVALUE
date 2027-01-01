#!/bin/sh
set -eu
cd "$(dirname "$0")"
node_ok() {
  command -v node >/dev/null && node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)'
}
if ! node_ok; then
  echo "Install Node.js 24 LTS from https://nodejs.org/ and reopen Terminal." >&2
  exit 1
fi
cf() {
  if command -v wrangler >/dev/null; then
    wrangler "$@"
  elif command -v npx >/dev/null; then
    npx --yes wrangler@4.177.0 "$@"
  else
    echo "Install Node.js 24 LTS including npm from https://nodejs.org/." >&2
    exit 1
  fi
}
build() {
  node --test agent.test.js calculator.test.js
  node build.mjs
  node build.mjs standalone
  node -e 'const a=require("node:fs").readdirSync("public");if(a.length!==1 || a[0]!=="index.html")throw Error("Only the compiled index.html belongs in public/. Check the folder before publishing.")'
}
case "$*" in
  --login) cf login && cf whoami ;;
  --account) cf whoami ;;
  --verify) node verify.mjs ;;
  ""|--check) build; cf deploy --dry-run --keep-vars ;;
  --publish)
    build
    echo "Publishing the website and API to medvalue-muve."
    cf deploy --keep-vars
    echo "When the release is live, run sh publish.sh --verify"
    ;;
  *) echo "Use sh publish.sh with --check, --account, --login, --publish or --verify"; exit 2 ;;
esac
