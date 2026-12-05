// Records a gameplay short of Eyeball Chef (9:16 for Reels/Shorts, or 4:5 for the feed) with game
// audio, captions and an end card. Needs the dev server: npx vite --port 5173
// Usage: node scripts/record-short.cjs ko|en [9x16|4x5]   -> promo-out/eyeball-chef-short-*.mp4
// Edit the T captions and the scripted moves below to show off a new update.
const { chromium } = require('playwright');
const fs = require('fs');
const { execFileSync } = require('child_process');

const LANG = process.argv[2] || 'ko';
const RATIO = process.argv[3] || '9x16';
const VH = RATIO === '4x5' ? 675 : 960;
const SUFFIX = RATIO === '4x5' ? '-4x5' : '';
const OUT = require('path').resolve(__dirname, '..', 'promo-out') + '/';
fs.mkdirSync(OUT, { recursive: true });

const T = {
  ko: {
    hook: (t) => `눈대중으로 ${t}g 맞히기 🔪`,
    weigh: '과연…?',
    perfect: '완벽! 🎯',
    happy: '손님 대만족 😄',
    grumpy: '다음 손님은… 진상 😠',
    weigh2: '이번에도…?',
    oops: '앗…',
    fail: '…망했다 😱',
    endTitle: 'Eyeball Chef',
    endSub: '무료로 지금 플레이!',
    endNote: '설치 없이 브라우저에서 바로',
  },
  en: {
    hook: (t) => `Cut exactly ${t}g. By eye. 🔪`,
    weigh: 'Moment of truth…',
    perfect: 'PERFECT 🎯',
    happy: 'Happy customer 😄',
    grumpy: 'Next up: a grumpy one 😠',
    weigh2: 'Again…?',
    oops: 'Uh oh…',
    fail: '…oops 😱',
    endTitle: 'Eyeball Chef',
    endSub: 'Play free now!',
    endNote: 'In your browser, no install',
  },
}[LANG];

const SAVE = {
  v: 3, seed: 'short-374', day: 4, money: 86, owned: ['plants', 'cat', 'records', 'tipjar'],
  served: [], combo: 0, weekMoods: [82, 88], weekStars: [], over: null, started: false,
};

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const t0 = Date.now();
  const ctx = await browser.newContext({
    viewport: { width: 540, height: VH },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  // capture real device pixels (1080 wide) with the DevTools screencast; Playwright's own
  // recorder keeps CSS pixels and pads the rest of a bigger frame with gray
  const FR = `${OUT}frames-${LANG}${SUFFIX}/`;
  fs.rmSync(FR, { recursive: true, force: true });
  fs.mkdirSync(FR, { recursive: true });
  const frames = [];
  const cdp = await ctx.newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `${FR}${String(frames.length).padStart(5, '0')}.jpg`;
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, ts: (metadata.timestamp ?? Date.now() / 1000) * 1000 });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1080, maxHeight: VH * 2, everyNthFrame: 1 });
  page.on('pageerror', (e) => console.log('pageerror', e.message));

  await page.addInitScript(({ save, lang }) => {
    localStorage.clear();
    localStorage.setItem('eyeball-chef:help-seen', '1');
    localStorage.setItem('eyeball-chef:lang', lang);
    localStorage.setItem('eyeball-chef:save', JSON.stringify(save));

    // tee every sound the game plays into a recorder
    window.__audio = { chunks: [], start: 0 };
    const AC = window.AudioContext;
    window.AudioContext = class extends AC {
      constructor(...a) {
        super(...a);
        this.__tap = this.createMediaStreamDestination();
        const rec = new MediaRecorder(this.__tap.stream, { mimeType: 'audio/webm;codecs=opus' });
        rec.ondataavailable = (e) => e.data.size && window.__audio.chunks.push(e.data);
        rec.start(100);
        window.__audio.start = Date.now();
        window.__audio.rec = rec;
      }
    };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest, ...rest) {
      const r = connect.call(this, dest, ...rest);
      if (dest === this.context.destination && this.context.__tap) connect.call(this, this.context.__tap);
      return r;
    };

    // captions and end card
    window.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = `
        #cap{position:fixed;left:0;right:0;top:0;z-index:9999;display:flex;justify-content:center;padding:14px 14px 0;pointer-events:none}
        #cap span{font:700 30px Fredoka,Jua,sans-serif;color:#fff;background:#E05A3A;border:4px solid #3B2A20;border-radius:20px;padding:8px 18px 10px;box-shadow:0 5px 0 #3B2A20;text-align:center;transition:transform .18s cubic-bezier(.2,1.6,.4,1),opacity .15s}
        #cap.hide span{opacity:0;transform:scale(.6)}
        #end{position:fixed;inset:0;z-index:10000;background:#F4E4C7;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px;font-family:Fredoka,Jua,sans-serif;color:#3B2A20}
        #end img{width:200px;height:200px;border-radius:44px;border:5px solid #3B2A20;box-shadow:0 8px 0 #3B2A20}
        #end h1{margin:8px 0 0;font-size:58px;font-weight:700}
        #end .sub{font-size:32px;font-weight:700;color:#E05A3A}
        #end .link{font:800 24px Nunito,sans-serif;background:#FFF8EC;border:4px solid #3B2A20;border-radius:999px;padding:10px 22px}
        #end .note{font:700 20px Nunito,Jua,sans-serif;color:#7D6656}`;
      document.head.appendChild(style);
      const cap = document.createElement('div');
      cap.id = 'cap';
      cap.className = 'hide';
      cap.innerHTML = '<span></span>';
      document.body.appendChild(cap);
    });
    window.__cap = (text) => {
      const cap = document.getElementById('cap');
      if (!text) return cap.classList.add('hide');
      cap.classList.add('hide');
      setTimeout(() => {
        cap.querySelector('span').textContent = text;
        cap.classList.remove('hide');
      }, 60);
    };
    window.__end = (t) => {
      const el = document.createElement('div');
      el.id = 'end';
      el.innerHTML = `<img src="/icons/icon-512.png" alt=""><h1>${t.endTitle}</h1><div class="sub">${t.endSub}</div><div class="link">pstarline.itch.io/eyeball-chef</div><div class="note">${t.endNote}</div>`;
      document.body.appendChild(el);
      el.style.display = 'flex';
    };

    // where to drag so the left piece weighs `want` grams, using the game's own geometry
    window.__aim = async (want) => {
      const { cutBySegment, area } = await import('/src/geometry.ts');
      const c = window.__cutter;
      const outline = c.local.outline;
      const total = c.item.total;
      const A = area(outline);
      const xs = outline.map((p) => p.x);
      const ys = outline.map((p) => p.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const leftGrams = (x) => {
        const r = cutBySegment(outline, { x, y: minY - 10 }, { x, y: maxY + 10 });
        if (!r.ok) return x <= minX ? 0 : total;
        let g = 0;
        r.pieces.forEach((pc, i) => {
          const cx = pc.reduce((s, p) => s + p.x, 0) / pc.length;
          if (cx < x) g += (r.areas[i] / A) * total;
        });
        return g;
      };
      let lo = minX, hi = maxX;
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (leftGrams(mid) < want) lo = mid;
        else hi = mid;
      }
      const x = (lo + hi) / 2;
      const h = maxY - minY;
      const rect = document.getElementById('board').getBoundingClientRect();
      const toPage = (p) => {
        const s = c.toScreen(p);
        return { x: s.x + rect.left, y: Math.max(rect.top + 4, Math.min(rect.bottom - 4, s.y + rect.top)) };
      };
      return {
        a: toPage({ x, y: minY - 0.3 * h }),
        b: toPage({ x, y: maxY + 0.3 * h }),
        tap: toPage({ x: (minX + x) / 2, y: (minY + maxY) / 2 }),
        grams: leftGrams(x),
      };
    };
  }, { save: SAVE, lang: LANG });

  const wait = (ms) => page.waitForTimeout(ms);
  const cap = (t) => page.evaluate((x) => window.__cap(x), t);

  async function serveOne(visitIndex, want, weighCap, resultCap, beforeServeCap) {
    await page.click('#to-kitchen');
    await wait(650);
    const id = await page.evaluate(async ({ save, idx }) => {
      const g = await import('/src/game.ts');
      return g.todaysVisits(save)[idx].items[0].def.id;
    }, { save: SAVE, idx: visitIndex });
    const bin = page.locator(`.bin[data-id="${id}"]`);
    await bin.scrollIntoViewIfNeeded();
    await bin.click();
    await wait(650);
    const item = await page.evaluate(() => ({ target: window.__cutter.item.target, total: window.__cutter.item.total }));
    const aim = await page.evaluate((w) => window.__aim(w), want(item));
    // a slow, visible knife stroke
    await page.mouse.move(aim.a.x, aim.a.y);
    await page.mouse.down();
    for (let i = 1; i <= 22; i++) {
      await page.mouse.move(aim.a.x + ((aim.b.x - aim.a.x) * i) / 22, aim.a.y + ((aim.b.y - aim.a.y) * i) / 22);
      await wait(22);
    }
    await page.mouse.up();
    await wait(650);
    await cap(weighCap);
    await page.mouse.click(aim.tap.x, aim.tap.y);
    await wait(1650);
    await cap(beforeServeCap);
    await wait(800);
    await page.click('#serve-btn');
    await cap(resultCap);
    await wait(2500);
    return aim.grams;
  }

  await page.goto('http://localhost:5173/');
  await page.evaluate(() => document.fonts.ready);
  await wait(900);

  const tOpen = Date.now() - t0;
  await page.click('#open-btn');
  const target = await page.evaluate(async () => {
    const g = await import('/src/game.ts');
    return g.todaysVisits(JSON.parse(localStorage.getItem('eyeball-chef:save')))[0].items[0].target;
  });
  await wait(350);
  await cap(T.hook(target));
  await wait(2500);

  const g1 = await serveOne(0, ({ target }) => target, T.weigh, T.happy, T.perfect);

  await page.click('#next-customer');
  await cap(T.grumpy);
  await wait(2400);
  const g2 = await serveOne(1, ({ target, total }) => target + total * 0.15, T.weigh2, T.fail, T.oops);

  await cap('');
  await page.evaluate((t) => window.__end(t), { endTitle: T.endTitle, endSub: T.endSub, endNote: T.endNote });
  await wait(3400);
  const tEnd = Date.now() - t0;

  const audio = await page.evaluate(async () => {
    const a = window.__audio;
    if (!a.rec) return null;
    await new Promise((r) => { a.rec.onstop = r; a.rec.stop(); });
    const blob = new Blob(a.chunks, { type: 'audio/webm' });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { b64: btoa(s), start: a.start };
  });
  await cdp.send('Page.stopScreencast').catch(() => {});
  await ctx.close();
  await browser.close();

  const trim = Math.max(0, tOpen - 250) / 1000;
  const duration = (tEnd - tOpen + 250) / 1000;
  const out = `${OUT}eyeball-chef-short-${LANG}${SUFFIX}.mp4`;
  // turn the variable-rate frames into a concat list starting at the trim point
  const startAbs = t0 + trim * 1000;
  const endAbs = startAbs + duration * 1000;
  let first = 0;
  while (first + 1 < frames.length && frames[first + 1].ts <= startAbs) first++;
  const lines = [];
  for (let i = first; i < frames.length && frames[i].ts < endAbs; i++) {
    const from = Math.max(frames[i].ts, startAbs);
    const to = Math.min(i + 1 < frames.length ? frames[i + 1].ts : endAbs, endAbs);
    if (to <= from) continue;
    lines.push(`file '${frames[i].file}'`, `duration ${((to - from) / 1000).toFixed(4)}`);
  }
  lines.push(lines[lines.length - 2]);
  const listPath = `${FR}list.txt`;
  fs.writeFileSync(listPath, lines.join('\n') + '\n');
  const args = ['-y', '-f', 'concat', '-safe', '0', '-i', listPath];
  if (audio) {
    const audioPath = `${OUT}audio-${LANG}${SUFFIX}.webm`;
    fs.writeFileSync(audioPath, Buffer.from(audio.b64, 'base64'));
    const delay = Math.max(0, Math.round(audio.start - t0 - trim * 1000));
    args.push('-i', audioPath, '-filter_complex', `[1:a]adelay=${delay}|${delay},volume=2.5,apad[a]`, '-map', '0:v', '-map', '[a]', '-t', String(duration));
  }
  args.push('-vf', `scale=1080:${VH * 2}:flags=lanczos,fps=30`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out);
  execFileSync('ffmpeg', args, { stdio: 'ignore' });
  console.log(JSON.stringify({ out, target, firstCutGrams: Math.round(g1), secondCutGrams: Math.round(g2), audio: !!audio, seconds: duration, frames: frames.length }));
  fs.rmSync(FR, { recursive: true, force: true });
})();
