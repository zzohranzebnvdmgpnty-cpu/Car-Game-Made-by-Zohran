// Tilt on a hosted page that must grant motion itself: allowed (page reloads, then tilt works) and unavailable (falls back).
const L = require('./lib.cjs');
const fake = (first) => `window.claude={use:async()=>({state:async()=>localStorage.mo||'${first}',request:async()=>{localStorage.mo='granted';setTimeout(()=>location.reload(),300)}})};DeviceMotionEvent.requestPermission=async()=>{return 'granted'};DeviceOrientationEvent.requestPermission=async()=>{window.asked=1;return 'granted'};`;
(async () => {
  let bad = 0; const ok = (c, m) => { console.log(c ? '  ok  ' : ' FAIL ', m); if (!c) bad++; };
  const feed = (p) => p.evaluate(() => { window.__a = 0; setInterval(() => { const f = 0.7, ux = Math.cos(f) * Math.cos(__a), uy = Math.cos(f) * Math.sin(__a); dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: Math.asin(uy) * 57.2958, gamma: Math.atan2(-ux, Math.sin(f)) * 57.2958 })); }, 16); });
  {
    const { p, b } = await L.open({ firstRun: true, init: fake('prompt') });
    await Promise.all([p.waitForNavigation(), p.tap('[data-act=steer][data-v=tilt]')]);
    await p.waitForFunction(() => window.__zr?.state === 'menu', null, { timeout: 30000 }); await feed(p);
    ok(await p.evaluate(() => JSON.parse(localStorage.getItem('zohran-racing-v1')).settings.steering === 'tilt' && document.querySelector('#overlay').hidden), 'choice survives the reload and is not asked again');
    await p.tap('[data-v=career]'); await p.tap('[data-act=play]'); await p.waitForFunction(() => __zr.state === 'race', null, { timeout: 40000 });
    ok(await p.evaluate(() => window.asked > 0 && document.body.dataset.steer === 'tilt' && __zr.controls.tiltSeen), 'tilt is live in the race');
    const t = []; for (const a of [0.4, -0.4]) { await p.evaluate((a) => { window.__a = a; }, a); await p.waitForTimeout(1500); t.push(await p.evaluate(() => __zr.controls.tilt - __zr.controls.tiltZero)); }
    ok(t[0] * t[1] < 0 && Math.min(...t.map(Math.abs)) > 0.2, 'turning the phone both ways reads both ways ' + t.map((x) => x.toFixed(2)));
    ok(await p.evaluate(() => document.querySelector('#wheel').getBoundingClientRect().width > 80), 'steering wheel is shown while tilting');
    await p.screenshot({ path: require('os').tmpdir() + '/hosted_tilt.png' }); await b.close();
  }
  {
    const { p, b } = await L.open({ firstRun: true, init: fake('unavailable') });
    await p.tap('[data-act=steer][data-v=tilt]'); await p.waitForTimeout(2500);
    ok(await p.evaluate(() => document.body.dataset.steer === 'buttons' && /Safari/.test(document.body.innerText)), 'blocked motion falls back to buttons and says why'); await b.close();
  }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('CRASH', e.message.slice(0, 500)); process.exit(1); });
