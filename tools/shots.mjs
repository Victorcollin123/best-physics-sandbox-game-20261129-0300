// Tumbleworks — screenshot + play-test driver (Node 22+, no deps).
// Serves game/, drives headless Chromium over CDP, captures the four
// screenshot presets from shots.json at exactly 1280x720, then
// play-tests with real keys and mouse: title -> challenge -> place a
// part -> grab and fling -> pause -> gravity. Fails loudly on any
// console error. The play-test shot is a diagnostic at the repo root,
// never inside screenshots/ (the dossier caps that folder at 4 files).
// Usage: node tools/shots.mjs [--playtest-only]

import { spawn, execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const SHOTS = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));
const PORT = 8080;
const CDP_PORT = 9334;

const CHROME_CANDIDATES = [
  `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`,
  `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`,
  `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`,
  `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-linux/headless_shell`,
  `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1248/chrome-linux/headless_shell`,
];

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    try {
      execSync(`test -x "${candidate}"`);
      return candidate;
    } catch {
      // try the next one
    }
  }
  throw new Error('no Chromium binary found under ~/.cache/ms-playwright');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForHttp(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // not up yet
    }
    await sleep(250);
  }
  throw new Error(`never came up: ${url}`);
}

class CdpSession {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 0;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (msg) => {
      const data = JSON.parse(msg.data);
      if (data.id !== undefined && this.pending.has(data.id)) {
        const { resolve, reject } = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) reject(new Error(`${data.error.message} ${JSON.stringify(data.error.data || '')}`));
        else resolve(data.result);
      } else if (data.method) {
        this.events.push(data);
      }
    };
  }

  async call(method, params = {}) {
    await this.ready;
    const id = ++this.nextId;
    const p = new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
    this.ws.send(JSON.stringify({ id, method, params }));
    return p;
  }

  async evalJs(expression) {
    const r = await this.call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(`evaluate failed: ${JSON.stringify(r.exceptionDetails)}`);
    return r.result.value;
  }

  async press(code, key, vk) {
    await this.call('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: vk });
    await this.call('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk });
  }

  async click(x, y) {
    await this.call('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await this.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }

  async drag(x1, y1, x2, y2) {
    await this.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', clickCount: 1 });
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      await this.call('Input.dispatchMouseEvent', {
        type: 'mouseMoved', x: x1 + ((x2 - x1) * i) / steps, y: y1 + ((y2 - y1) * i) / steps, button: 'left',
      });
      await sleep(30);
    }
    await this.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', clickCount: 1 });
  }

  async capture(path, quality = 88) {
    const r = await this.call('Page.captureScreenshot', { format: 'jpeg', quality });
    writeFileSync(path, Buffer.from(r.data, 'base64'));
    const size = statSync(path).size;
    console.log(`shot: ${path} (${size} bytes)`);
    if (size > 262144) throw new Error(`screenshot over 256 KiB: ${path} (${size})`);
    return size;
  }

  consoleErrors() {
    return this.events.filter(
      (e) =>
        e.method === 'Runtime.exceptionThrown' ||
        (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'),
    );
  }
}

async function main() {
  const playtestOnly = process.argv.includes('--playtest-only');
  const chrome = findChrome();
  console.log('chrome:', chrome);

  const server = spawn(process.execPath, ['serve.ts', '--port', String(PORT)], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (d) => process.stdout.write(`[serve] ${d}`));
  server.stderr.on('data', (d) => process.stdout.write(`[serve:err] ${d}`));
  await waitForHttp(`http://127.0.0.1:${PORT}/`);

  const browser = spawn(
    chrome,
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      '--window-size=1280,720',
      '--no-sandbox',
      '--disable-gpu',
      '--hide-scrollbars',
      '--autoplay-policy=no-user-gesture-required',
      `--user-data-dir=/tmp/tumbleworks-cdp-${Date.now()}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/list`);

  const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
  const page = list.find((t) => t.type === 'page');
  if (!page) throw new Error('no page target');
  const cdp = new CdpSession(page.webSocketDebuggerUrl);
  await cdp.call('Page.enable');
  await cdp.call('Runtime.enable');
  // Force the viewport to exactly 1280x720: --window-size alone left
  // the viewport short in this environment, which shrinks screenshots.
  await cdp.call('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false,
  });

  async function go(path) {
    await cdp.call('Page.navigate', { url: `http://127.0.0.1:${PORT}${path}` });
    await sleep(1000);
  }

  let failures = 0;
  const fail = (msg) => {
    failures++;
    console.error(`FAIL: ${msg}`);
  };

  try {
    if (!playtestOnly) {
      mkdirSync(join(ROOT, 'screenshots'), { recursive: true });
      for (const shot of SHOTS.shots) {
        await go(shot.url);
        await sleep(shot.waitMs || 400);
        const out = join(ROOT, 'screenshots', `${shot.name}.jpg`);
        await cdp.capture(out);
        const dims = await cdp.evalJs('({w: document.querySelector("canvas").width, h: document.querySelector("canvas").height})');
        if (dims.w !== 1280 || dims.h !== 720) fail(`canvas is ${dims.w}x${dims.h} on ${shot.name}`);
      }
    }

    // --- Play-test with real keys and mouse. ---
    await go('/');
    const title = await cdp.evalJs('TUMBLEWORKS_DEBUG.screen');
    console.log('screen at load:', title);
    if (title !== 'title') fail(`expected title screen, got ${title}`);

    // Start Tower to the Star with key 1.
    await cdp.press('Digit1', '1', 49);
    await sleep(400);
    const started = await cdp.evalJs('TUMBLEWORKS_DEBUG.state()');
    console.log('after key 1:', JSON.stringify(started));
    if (started.screen !== 'playing' || started.challenge !== 'tower') fail('key 1 did not start Tower to the Star');

    // Place a plank with the mouse (default tool after start is plank).
    const before = started.partCount;
    await cdp.click(400, 500);
    await sleep(300);
    const afterPlace = await cdp.evalJs('TUMBLEWORKS_DEBUG.state()');
    console.log('after mouse place:', JSON.stringify(afterPlace));
    if (afterPlace.partCount !== before + 1) fail(`mouse place did not add a part (${before} -> ${afterPlace.partCount})`);
    if (afterPlace.partCount < 10) fail(`too few parts in world: ${afterPlace.partCount}`);

    // Grab a part and fling it: press 0, drag a loose ball at (980, 630).
    await cdp.press('Digit0', '0', 48);
    await sleep(200);
    await cdp.drag(980, 630, 850, 450);
    await sleep(600);
    const afterGrab = await cdp.evalJs('TUMBLEWORKS_DEBUG.state()');
    console.log('after grab+fling:', JSON.stringify(afterGrab));
    if (afterGrab.partCount < 10) fail('grab lost a part');

    // Pause and resume with Space.
    await cdp.press('Space', ' ', 32);
    await sleep(200);
    const paused = await cdp.evalJs('TUMBLEWORKS_DEBUG.paused');
    if (!paused) fail('Space did not pause');
    await cdp.press('Space', ' ', 32);
    await sleep(200);
    if (await cdp.evalJs('TUMBLEWORKS_DEBUG.paused')) fail('Space did not resume');

    // Gravity cycles Moon -> Earth -> Jupiter.
    const g0 = await cdp.evalJs('TUMBLEWORKS_DEBUG.gravity');
    await cdp.press('KeyG', 'g', 71);
    await sleep(200);
    const g1 = await cdp.evalJs('TUMBLEWORKS_DEBUG.gravity');
    console.log(`gravity: ${g0} -> ${g1}`);
    if (g0 === g1) fail('G did not change gravity');

    // Let physics run; the tower should still be standing and the
    // score should reflect the placed part.
    await sleep(2000);
    const final = await cdp.evalJs('TUMBLEWORKS_DEBUG.state()');
    console.log('final play-test state:', JSON.stringify(final));
    if (final.score < 10) fail(`score too low after play: ${final.score}`);

    await cdp.capture(join(ROOT, 'playtest.jpg'));
    console.log('shot: playtest.jpg (diagnostic, repo root only)');

    const errors = cdp.consoleErrors();
    if (errors.length > 0) {
      fail(`console errors: ${JSON.stringify(errors.slice(0, 3))}`);
    }
  } finally {
    browser.kill();
    server.kill();
  }

  if (failures > 0) {
    console.error(`${failures} play-test failure(s)`);
    process.exit(1);
  }
  console.log('play-test OK: no failures, no console errors');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
