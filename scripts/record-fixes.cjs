// Records the fixes reel: a perfect cut wins over a furious customer, and the weekly review names next week's bar. Same capture as record-short.cjs. Needs the dev server: npx vite --port 5173
// Usage: node scripts/record-fixes.cjs ko|en [9x16|4x5]   -> promo-out/eyeball-chef-fixes-*.mp4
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
    hook: '이번 주 마지막 손님. 기분 최악',
    order: '감자 50g. 실수하면 끝',
    perfect: '50g. 딱 맞음',
    calm: '딱 맞게 자르면 화난 손님도 풀림',
    review: '다음 주 기준도 미리 알려줌',
    endTitle: 'Eyeball Chef',
    endSub: '이번 업데이트, 해보세요',
    endNote: '무료 · 브라우저에서 바로',
  },
  en: {
    hook: 'last customer of the week. furious',
    order: '50g of potato. no pressure',
    perfect: '50g. Nailed it',
    calm: 'a perfect cut calms anyone down now',
    review: 'the review tells you next week\'s bar',
    endTitle: 'Eyeball Chef',
    endSub: 'New update is live',
    endNote: 'Free · plays in your browser',
  },
}[LANG];

const SEED = 'fx-344';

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
  const FR = `${OUT}frames-fix-${LANG}${SUFFIX}/`;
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

  await page.addInitScript(({ lang }) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.clear();
      localStorage.setItem('eyeball-chef:help-seen', '1');
      localStorage.setItem('eyeball-chef:lang', lang);
    }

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
  }, { lang: LANG });

  const wait = (ms) => page.waitForTimeout(ms);
  const cap = (t) => page.evaluate((x) => window.__cap(x), t);


  await page.goto('http://localhost:5173/');
  // the day so far: five customers served well, the furious one still to come
  await page.evaluate(async (seed) => {
    const g = await import('/src/game.ts');
    const s = g.newGame(seed);
    s.day = 7; s.money = 96; s.owned = ['fruit', 'plants']; s.started = true;
    s.weekMoods = [66, 70, 64, 72, 61, 68, 65, 70, 63, 69, 67, 71, 62, 66];
    const vs = g.todaysVisits(s);
    for (const v of vs.slice(0, -1)) g.serve(s, v.items.map((it) => g.scoreItem(s, it, it.def, it.total, it.target, v.happiness)), v, 0.3);
    localStorage.setItem('eyeball-chef:save', JSON.stringify(s));
    sessionStorage.setItem('seeded', '1');
  }, SEED);
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await wait(900);
  await page.evaluate(() => {
    window.__aimPiece = async (index, want) => {
      const { cutBySegment, area } = await import('/src/geometry.ts');
      const c = window.__cutter;
      const A = area(c.local.outline);
      const total = c.item.total;
      const poly = index < 0 ? c.local.outline : c.pieces.shapes[index];
      const off = index < 0 ? { x: 0, y: 0 } : c.pieceOffset(index);
      const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const left = (x) => {
        const r = cutBySegment(poly, { x, y: minY - 10 }, { x, y: maxY + 10 });
        if (!r.ok) return x <= minX ? 0 : (area(poly) / A) * total;
        let g = 0;
        r.pieces.forEach((pc, i) => { if (pc.reduce((s, p) => s + p.x, 0) / pc.length < x) g += (r.areas[i] / A) * total; });
        return g;
      };
      let lo = minX, hi = maxX;
      for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (left(m) < want) lo = m; else hi = m; }
      const x = (lo + hi) / 2, h = maxY - minY;
      const rect = document.getElementById('board').getBoundingClientRect();
      const toPage = (p) => { const s = c.toScreen(p); return { x: s.x + off.x + rect.left, y: Math.max(rect.top + 4, s.y + off.y + rect.top) }; };
      return { a: toPage({ x, y: minY - 0.25 * h }), b: toPage({ x, y: maxY + 0.25 * h }) };
    };
    window.__leftmost = () => {
      const c = window.__cutter;
      let best = 0, bx = Infinity;
      c.pieces.shapes.forEach((pc, i) => { const x = Math.min(...pc.map((p) => p.x)); if (x < bx) { bx = x; best = i; } });
      return best;
    };
    window.__tapNearest = (want) => {
      const c = window.__cutter;
      let best = 0;
      c.pieces.grams.forEach((g, i) => { if (Math.abs(g - want) < Math.abs(c.pieces.grams[best] - want)) best = i; });
      const pc = c.pieces.shapes[best];
      const cx = pc.reduce((s, p) => s + p.x, 0) / pc.length, cy = pc.reduce((s, p) => s + p.y, 0) / pc.length;
      const s = c.toScreen({ x: cx, y: cy }), off = c.pieceOffset(best);
      const rect = document.getElementById('board').getBoundingClientRect();
      return { x: s.x + off.x + rect.left, y: s.y + off.y + rect.top, grams: c.pieces.grams[best] };
    };
  });
  const slowDrag = async (a, b) => {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (let i = 1; i <= 18; i++) {
      await page.mouse.move(a.x + ((b.x - a.x) * i) / 18, a.y + ((b.y - a.y) * i) / 18);
      await wait(20);
    }
    await page.mouse.up();
  };

  const tOpen = Date.now() - t0;
  await page.click('#open-btn');
  await wait(500);
  await cap(T.hook);
  await wait(2600);
  await page.click('#to-kitchen');
  await wait(400);
  await cap(T.order);
  const id = await page.evaluate(async (seed) => {
    const g = await import('/src/game.ts');
    const s = g.newGame(seed); s.day = 7; s.owned = ['fruit', 'plants'];
    const vs = g.todaysVisits(s);
    return vs[vs.length - 1].items[0].def.id;
  }, SEED);
  await wait(900);
  await page.locator(`.bin[data-id="${id}"]`).click();
  await wait(700);
  const item = await page.evaluate(() => ({ target: window.__cutter.item.target, total: window.__cutter.item.total }));
  const aim = await page.evaluate((w) => window.__aimPiece(-1, w), item.target);
  await slowDrag(aim.a, aim.b);
  await wait(800);
  const tap = await page.evaluate((w) => window.__tapNearest(w), item.target);
  await page.mouse.click(tap.x, tap.y);
  await wait(1900);
  await cap(T.perfect);
  await wait(1300);
  await page.click('#serve-btn');
  await wait(300);
  await cap(T.calm);
  await wait(3200);
  const mood = await page.evaluate(() => document.querySelector('#bubble-gauge .gauge-fill')?.style.width);
  await cap('');
  await page.click('#next-customer');
  await wait(1300);
  await page.click('#next-day-btn');
  await wait(700);
  await cap(T.review);
  await wait(3400);
  const reviewLine = await page.evaluate(() => document.querySelector('#review-next li')?.textContent);
  const target = item.target;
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
  const out = `${OUT}eyeball-chef-fixes-${LANG}${SUFFIX}.mp4`;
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
    const audioPath = `${OUT}audio-fix-${LANG}${SUFFIX}.webm`;
    fs.writeFileSync(audioPath, Buffer.from(audio.b64, 'base64'));
    const delay = Math.max(0, Math.round(audio.start - t0 - trim * 1000));
    args.push('-i', audioPath, '-filter_complex', `[1:a]adelay=${delay}|${delay},volume=2.5,apad[a]`, '-map', '0:v', '-map', '[a]', '-t', String(duration));
  }
  args.push('-vf', `scale=1080:${VH * 2}:flags=lanczos,fps=30`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out);
  execFileSync('ffmpeg', args, { stdio: 'ignore' });
  console.log(JSON.stringify({ out, target, pieceGrams: Math.round(tap.grams), mood, reviewLine, audio: !!audio, seconds: duration, frames: frames.length }));
  fs.rmSync(FR, { recursive: true, force: true });
})();
