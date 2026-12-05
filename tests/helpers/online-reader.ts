import type { Page } from '@playwright/test';

// Stands in for Clarity Desk's reader online (the AI proxy in
// firebase-config.js) so photo-scan tests never reach the real one. Every
// request to it is recorded, so a test can prove nothing left the phone
// (`calls` stays empty) or feed a known reply (`reply`: the JSON the
// reader would read from the photo, e.g. { schedule: [...] }).
export const ONLINE_READER = 'https://clarity-desk-ai.sanghapal2006.workers.dev';

export async function stubOnlineReader(page: Page, reply: unknown = { schedule: [] }) {
  const calls: string[] = [];
  await page.route(`${ONLINE_READER}/**`, (route) => {
    const url = route.request().url();
    calls.push(url);
    const text = JSON.stringify(reply);
    // Gemini answers in its own shape; Groq, Workers AI and OpenRouter in the chat shape.
    const body = /\/v1\/gemini\//.test(url)
      ? { candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] }
      : { choices: [{ message: { content: text } }] };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return { calls };
}
