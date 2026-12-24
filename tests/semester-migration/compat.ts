// Opt-in real compat bundles, synthetic data, no Firebase backend. The SDK
// downloads are verified before execution. Browser traffic stays on loopback.
import { test, expect, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const pinned = readFileSync('index.html', 'utf8').match(/firebasejs\/(\d+\.\d+\.\d+)\//)![1];
const candidate = '13.5.1';
const sdk = new Map<string, Buffer>();
let version = pinned;
let cors = false;

// Only the disposable update-test server calls this. Expose the actual app
// initializers so the test doesn't reimplement the production settings.
export function probeResponse(path: string, body: Buffer | string) {
  if (path === '/app.js') return body + `
    getFirebaseConfig = () => ({ projectId:'demo-clarity-verification', apiKey:'demo-local', appId:'1:123:web:456' });
    window.__probe = {initFirebase, enableSemesterCache};
  `;
  if (path === '/' || path === '/index.html') {
    const html = body.toString().replace('/firebasejs/' + pinned + '/', '/firebasejs/' + version + '/');
    return cors ? html.replace('s.async = false;', "s.crossOrigin = 'anonymous'; s.async = false;") : html;
  }
  return body;
}

async function readCache(page: Page, explicit: boolean, write: boolean) {
  return page.evaluate(async ({explicit, write}) => {
    const w = window as any;
    await w.cdLoadFirebaseSdk();
    const f = w.firebase;
    const app = f.initializeApp({ projectId: 'demo-clarity-verification', apiKey: 'demo-local', appId: '1:123:web:456' });
    app.auth().useEmulator('http://127.0.0.1:19099', {disableWarnings:true});
    const db = app.firestore();
    db.useEmulator('127.0.0.1', 18080);
    if (explicit) {
      let reason = '';
      const enabled = await w.__probe.enableSemesterCache({
        enablePersistence: (opts:object) => db.enablePersistence(opts).catch((e:Error) => {
          reason = e.message;
          throw e;
        })
      });
      if (!enabled) throw Error('Explicit persistence unavailable: ' + reason);
    } else w.__probe.initFirebase();
    await db.disableNetwork();
    const ref = db.doc('users/synthetic');
    if (write) {
      await new Promise<void>((resolve,reject) => {
        const stop = ref.onSnapshot((snap:any) => {
          if (snap.metadata.hasPendingWrites) { stop(); resolve(); }
        },reject);
        ref.set({subject:'Synthetic'}).catch(reject);
      });
    }
    const hit = await ref.get({source:'cache'}).then((snap:any) =>
      snap.data()?.subject === 'Synthetic' && snap.metadata.hasPendingWrites, (err:any) => {
      if (err.code !== 'unavailable') throw err;
      return false;
    });
    const schema = (await indexedDB.databases()).find(d => d.name?.startsWith('firestore/'))?.version;
    return {version:f.SDK_VERSION, api:typeof f.firestore.persistentLocalCache, hit, schema};
  }, {explicit, write});
}

export function compatTests(origin: () => string, update: (next: boolean) => string) {
  test.describe('Firebase compat probe', () => {
    test.beforeAll(async () => {
      for (const [v,file] of [[pinned,'sdk'],[candidate,'candidate']]) {
        const list = readFileSync('tests/semester-migration/' + file + '-checksums.txt','utf8');
        for (const row of list.trim().split('\n')) {
          const [hash,name] = row.split('  sdk/');
          const url = 'https://www.gstatic.com/firebasejs/' + v + '/' + name;
          const res = await fetch(url, {signal:AbortSignal.timeout(15000)});
          expect(res.ok, url).toBeTruthy();
          const bytes = Buffer.from(await res.arrayBuffer());
          expect(createHash('sha256').update(bytes).digest('hex'), url).toBe(hash);
          sdk.set(url,bytes);
        }
      }
    });
    test.beforeEach(async ({context}) => {
      update(false);
      version = pinned;
      cors = false;
      await context.route('**/*', route => {
        const url = route.request().url();
        if (new URL(url).origin === origin()) return route.continue();
        const body = sdk.get(url);
        if (!body) return route.abort();
        return route.fulfill({body, contentType:'text/javascript', headers:{'Access-Control-Allow-Origin':'*'}});
      });
      await context.addInitScript(() => {
        localStorage.setItem('cos_onboarding_done','1');
        localStorage.setItem('cos_onboarding_dismissed','true');
        if (!localStorage.getItem('cos_cloud_signed_in')) localStorage.setItem('cos_cloud_signed_in','false');
      });
    });

    for (const v of [pinned,candidate]) for (const explicit of [false,true]) {
      test(v + (explicit ? ' explicit persistence' : ' app settings'), async ({page,context}) => {
        version = v;
        await page.goto(origin());
        const before = await readCache(page,explicit,true);
        expect(before.version).toBe(v);
        expect(before.hit).toBe(true);
        await page.close();
        const reopened = await context.newPage();
        await reopened.goto(origin());
        const after = await readCache(reopened,explicit,false);
        console.log({before,after});
        expect(after.version).toBe(v);
        expect(after.hit).toBe(explicit);
      });
    }

    for (const mode of ['current loader','CORS control','changed SDK URL','warmed candidate']) {
      test('offline update: ' + mode, async ({page,context}) => {
        cors = mode !== 'current loader';
        await page.goto(origin());
        await page.waitForFunction(() => navigator.serviceWorker.controller);
        await page.evaluate(async () => {
          await (window as any).cdLoadFirebaseSdk();
          (window as any).setAttendance('2026-11-02','AUD_0900','attended');
        });
        const cached = () => page.evaluate(async () => {
          const cache = await caches.open((await caches.keys())[0]);
          return (await cache.keys()).filter(r=>r.url.includes('/firebasejs/')).map(r=>r.url);
        });
        if (cors) await expect.poll(cached).toHaveLength(3);
        const before = await cached();
        expect(before).toHaveLength(cors ? 3 : 0);
        if (mode === 'changed SDK URL' || mode === 'warmed candidate') version = candidate;
        const key = update(true);
        await page.evaluate(async () => (await navigator.serviceWorker.ready).update().then(()=>true));
        await expect.poll(()=>page.evaluate(()=>caches.keys())).toEqual([key]);
        const after = await cached();
        expect(after.sort()).toEqual(before.sort());
        if (mode === 'warmed candidate') {
          const warm = await context.newPage();
          await warm.goto(origin());
          await warm.evaluate(async () => { await (window as any).cdLoadFirebaseSdk(); });
          await expect.poll(cached).toHaveLength(6);
          await warm.close();
        }
        // Ask the real loader to start automatically on the offline visit.
        await page.evaluate(() => localStorage.setItem('cos_cloud_signed_in','true'));
        await page.close();
        await context.setOffline(true);
        await context.route('**/*', r => r.abort());
        const reopened = await context.newPage();
        await reopened.goto(origin());
        await reopened.waitForFunction(()=>typeof (window as any).navigate === 'function');
        expect(await reopened.evaluate(() => (window as any).cdFirebaseWanted)).toBe(true);
        const result = await reopened.evaluate(async () => ({
          mark:JSON.parse(localStorage.getItem('cos_attendance') || '{}')['2026-11-02']?.AUD_0900,
          url:(window as any).cdFirebaseFile.toString().match(/firebasejs\/([\d.]+)\//)[1],
          sdk:await (window as any).cdLoadFirebaseSdk().then(()=>(window as any).firebase.SDK_VERSION,()=>null)
        }));
        console.log({mode,carried:after.length,...result});
        expect(result.mark).toBe('attended');
        expect(result.url).toBe(version);
        expect(result.sdk).toBe(cors && mode !== 'changed SDK URL' ? version : null);
      });
    }

    // Keep the rollback requirement strict even when a candidate fails it.
    test('explicit IndexedDB upgrade and rollback', async ({context}) => {
      const results = [];
      for (const v of [pinned, candidate, pinned]) {
        version = v;
        const tab = await context.newPage();
        await tab.goto(origin());
        const result = await readCache(tab,true,!results.length);
        console.log('IndexedDB',result);
        expect(result.version).toBe(v);
        results.push(result.hit);
        await tab.close();
      }
      expect(results).toEqual([true,true,true]);
    });
  });
}
