const { chromium, devices } = require('playwright');
exports.open = async (opt = {}) => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const d = opt.desktop ? { viewport: { width: 1280, height: 720 } } : { ...devices['iPhone 14 Pro landscape'], deviceScaleFactor: opt.dsf || 1 };
  delete d.defaultBrowserType;
  const c = await b.newContext({ ...d, ...opt.ctx }), p = await c.newPage(); const errs = [];
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall/.test(m.text())) { errs.push(m.text().slice(0, 300)); } });
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.stack.slice(0, 500)));
  p.on('requestfailed', (r) => errs.push('REQFAIL ' + r.url())); p.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  if (opt.init) await p.addInitScript(opt.init);
  await p.goto(opt.url || 'http://localhost:8123/index.html');
  await p.waitForFunction(() => window.__zr && ['menu', 'error'].includes(__zr.state), null, { timeout: 50000 });
  // Skip the first-run steering question unless the test is about it.
  if (!opt.firstRun) await p.evaluate(() => { if (!document.querySelector('#overlay').hidden && document.querySelector('[data-act=steer]')) { document.querySelector('#overlay').hidden = true; } });
  return { b, c, p, errs };
};
// advance simulated time without drawing, then draw once
exports.adv = (p, sec, drive) => p.evaluate(([sec, drive]) => { window.__hold = true; const g = __zr.game; for (let t = 0; t < sec; t += 1 / 60) { if (drive) { const c = g.car; window.__ap ??= null; } g.step(1 / 60); if (__zr.state !== 'race' && __zr.state !== 'results') break; } g.world && g.draw(); }, [sec, drive]);
