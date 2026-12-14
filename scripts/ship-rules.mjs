// Ship deploys Hosting (and the Workers), never firestore.rules. These say when the rules in the
// repo may be ahead of the ones Firebase runs. Used by ship.mjs, tested by tests/verify_ship_rules.mjs.

// The commit a page loads the app files from: for the live index.html, what was last deployed.
export function livePin(html) {
  return (html.match(/cdn\.jsdelivr\.net\/gh\/SanghpalBhakte\/Clarity-Desk@([0-9a-f]{40})\//) || [])[1] || null;
}

// changed: true / false = firestore.rules differs from commit `sha` or not; null = git could not tell.
export function rulesWarning(sha, changed) {
  if (changed === false) return null;
  const what = changed ? `firestore.rules changed since ${sha.slice(0, 7)}, the last shipped app files`
    : `Could not check whether firestore.rules changed since ${sha.slice(0, 7)}`;
  return `${what}. Ship does not deploy rules: run \`firebase deploy --only firestore:rules\` if Firebase is not already running them.`;
}
