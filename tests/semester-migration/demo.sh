#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
demo_dir="$(node prepare.mjs)"
cd "$demo_dir"
printf 'Disposable demo directory %s\n' "$demo_dir"
for part in app auth firestore; do
  name="firebase-${part}-compat.js"
  curl -fsS --max-time 90 "https://www.gstatic.com/firebasejs/10.8.0/$name" -o "sdk/$name"
done
shasum -a 256 -c sdk-checksums.txt
node --check sdk/check.js
if [ -d "/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home" ]; then
  export JAVA_HOME="/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home"
  export PATH="$JAVA_HOME/bin:$PATH"
fi
export FIREBASE_CLI_DISABLE_UPDATE_CHECK=1
firebase emulators:exec --project demo-clarity-verification --only auth,firestore 'node sdk-host.mjs'
