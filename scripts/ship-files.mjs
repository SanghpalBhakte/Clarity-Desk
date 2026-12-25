// The id of every app file (its git blob id, 12 characters), kept in sw.js as FILE_IDS. An update
// copies a file with the same id from the version already on the phone and downloads the rest.
// ship.mjs writes the ids with the jsDelivr commit and checks them before deploying: a wrong one
// would leave students on an old file. Tested by tests/verify_update_reuse.mjs.
const BLOCK = /const FILE_IDS = \{\n([\s\S]*?)\n\};/;
const PIN = /(cdn\.jsdelivr\.net\/gh\/SanghpalBhakte\/Clarity-Desk@)[0-9a-f]{40}\//g;

export const readFileIds = (sw) => Object.fromEntries([...(sw.match(BLOCK) || [, ''])[1].matchAll(/'([^']+)': '([0-9a-f]*)'/g)].map((m) => [m[1], m[2]]));
export const withFileIds = (sw, ids) => sw.replace(BLOCK, () => `const FILE_IDS = {\n${Object.entries(ids).map(([f, id]) => `  '${f}': '${id}'`).join(',\n')}\n};`);
// The text without what ship itself moves (the commit, the ids), to see whether anything else changed.
export const withoutPins = (text) => withFileIds(text, {}).replace(PIN, '$1<sha>/');
// blobId(f) = the full git blob id of file f in the commit being shipped. Returns the files whose id is wrong or missing.
export const wrongIds = (sw, files, blobId) => { const ids = readFileIds(sw); return files.filter((f) => ids[f] !== blobId(f).slice(0, 12)); };
