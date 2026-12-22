// Keeps DEV_UPDATES in data.js from growing for ever: every first visit
// downloads it. Works on the source text, so kept entries stay byte for byte.

export const KEEP_DAYS = 31;
export const KEEP_AT_LEAST = 20;

const LIST = /(export const DEV_UPDATES = \[)([\s\S]*?)(\n\];)/;
const ENTRY = /\n {2}\{\n[\s\S]*?\n {2}\}/g;

function daysBefore(today, days) {
  return new Date(Date.parse(`${today}T00:00:00Z`) - days * 864e5).toISOString().slice(0, 10);
}

// `today` is 'YYYY-MM-DD'. The list is newest first. An entry stays if it is
// among the newest 20, or dated within the last 31 days (or has no date).
export function pruneDevUpdates(src, today) {
  const cutoff = daysBefore(today, KEEP_DAYS);
  return src.replace(LIST, (whole, open, body, close) => {
    const entries = body.match(ENTRY) || [];
    // Anything between entries that is not one (a comment, another layout) would
    // be lost by rebuilding the list, so then nothing is pruned.
    if (body.replace(ENTRY, '').replace(/[\s,]/g, '')) {
      console.warn('Dev Notes: the list has text that is not an entry, so old notes were not removed.');
      return whole;
    }
    const kept = entries.filter((entry, i) => {
      const date = entry.match(/^ {4}date: ['"](\d{4}-\d\d-\d\d)['"]/m);
      return i < KEEP_AT_LEAST || !date || date[1] >= cutoff;
    });
    return kept.length === entries.length ? whole : `${open}${kept.join(',')}${close}`;
  });
}
