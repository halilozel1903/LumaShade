// Opens pages with LumaShade and reads the colors that the browser shows.
// In Chromium, the real extension is installed. In WebKit, the engine of Safari, the same scripts
// run in the page, because Playwright cannot install Safari extensions.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, webkit } from 'playwright';

const C = createRequire(import.meta.url)('../Extension/colors.js');
const root = resolve(import.meta.dirname, '..');
const extension = join(root, 'Extension');
const isWebKit = process.env.LUMASHADE_BROWSER === 'webkit';
const types = { html: 'text/html; charset=utf-8', svg: 'image/svg+xml' };
const host = 'reading-atlas.example';
let server, origin, context, browser, profile;

before(async () => {
  server = createServer(async (request, response) => {
    const name = request.url.split(/[/?]/)[1];
    try {
      const body = await readFile(join(root, 'Tests', name));
      response.writeHead(200, { 'Content-Type': types[name.split('.').pop()] }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const { port } = server.address();
  const viewport = { width: 1200, height: 900 };
  if (isWebKit) {
    origin = `http://127.0.0.1:${port}`;
    browser = await webkit.launch();
    context = await browser.newContext({ viewport });
  } else {
    origin = `http://${host}:${port}`;
    profile = await mkdtemp(join(tmpdir(), 'lumashade-'));
    context = await chromium.launchPersistentContext(profile, {
      ...(process.env.LUMASHADE_CHROMIUM ? { executablePath: process.env.LUMASHADE_CHROMIUM } : { channel: 'chromium' }), headless: true, viewport,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, `--host-resolver-rules=MAP ${host} 127.0.0.1`],
    });
  }
});

after(async () => {
  await context?.close();
  await browser?.close();
  server?.close();
  if (profile) await rm(profile, { recursive: true, force: true });
});

async function open(name, { inject = true } = {}) {
  const page = await context.newPage();
  await page.goto(`${origin}/${name}`);
  if (isWebKit && inject) {
    await page.evaluate(() => {
      window.browser = {
        storage: { local: { get: async defaults => defaults }, onChanged: { addListener(listener) { window.changeSettings = listener; } } },
        runtime: { onMessage: { addListener() {} } },
      };
    });
    await page.addStyleTag({ path: join(extension, 'content.css') });
    for (const script of ['colors.js', 'content.js']) await page.addScriptTag({ path: join(extension, script) });
  }
  if (inject) await page.waitForSelector(':root[data-lumashade-ready]', { state: 'attached' });
  return page;
}

const style = (page, selector, property, pseudo) => page.evaluate(
  ([selector, property, pseudo]) => getComputedStyle(document.querySelector(selector), pseudo).getPropertyValue(property),
  [selector, property, pseudo]);

/** Waits until no color is on its way to another one. A busy machine needs longer than the transition. */
async function settled(page) {
  for (let quiet = 0; quiet < 3;) {
    await page.waitForTimeout(150);
    quiet = await page.evaluate(() => document.getAnimations().length) ? 0 : quiet + 1;
  }
}

async function assertReadable(page, selector, background) {
  const [fore, back] = [C.parse(await style(page, selector, 'color')), C.parse(await style(page, background, 'background-color'))];
  assert.ok(C.luminance(back) < .1, `${background} is bright: ${C.css(back)}`);
  assert.ok(C.contrast(fore, back) >= 4.5, `${selector} is hard to read: ${C.css(fore)} on ${C.css(back)}`);
}

async function shot(page, name) {
  if (!process.env.SCREENSHOTS) return;
  await mkdir(process.env.SCREENSHOTS, { recursive: true });
  await page.screenshot({ path: join(process.env.SCREENSHOTS, `${name}.png`) });
}

describe(isWebKit ? 'Pages in WebKit' : 'Pages with the extension in Chromium', () => {
  let page;
  before(async () => { page = await open('cases.html'); });
  after(() => page.close());

  it('makes text and links readable on dark surfaces', async () => {
    await assertReadable(page, '#text', 'body');
    await assertReadable(page, '#link', 'body');
    assert.equal(await style(page, '#search', 'color', '::placeholder'), 'rgb(178, 186, 201)');
  });

  it('reads modern color functions', () => assertReadable(page, '#modern', '#modern'));

  it('replaces a bright gradient behind text, but not a picture', async () => {
    assert.equal(await style(page, '#gradient', 'background-image'), 'none');
    await assertReadable(page, '#on-gradient', '#gradient');
    assert.match(await style(page, '#art', 'background-image'), /gradient/);
  });

  it('keeps the text on a photo', async () => {
    assert.equal(await style(page, '#photo', 'color'), 'rgb(16, 32, 48)');
    assert.equal(await style(page, '#on-photo', 'color'), 'rgb(16, 32, 48)');
  });

  it('darkens bright lines on every side', async () => {
    assert.equal(await style(page, '#header', 'border-bottom-color'), 'rgb(100, 112, 132)');
  });

  it('recolors marks of one color and keeps artwork', async () => {
    const mark = C.parse(await style(page, '#wordmark path', 'fill'));
    assert.ok(C.luminance(mark) > .5);
    assert.equal(await style(page, '#multicolor circle', 'fill'), 'rgb(37, 125, 225)');
    const marker = C.parse(await style(page, '#marker', 'background-color'));
    assert.ok(C.contrast(marker, C.parse(await style(page, 'body', 'background-color'))) >= 6);
  });

  it('follows a page that changes its colors, also with transitions', async () => {
    await settled(page); // the first change has a transition as well
    const first = await style(page, '#theme', 'background-color');
    for (const theme of ['warm', 'night', '']) {
      await page.evaluate(theme => { document.querySelector('#theme').className = `theme ${theme}`; }, theme);
      await settled(page);
      await assertReadable(page, '#theme', '#theme');
      const color = await style(page, '#theme', 'background-color');
      if (theme === 'night') assert.equal(color, 'rgb(0, 0, 0)');
      if (theme === '') assert.equal(color, first);
    }
  });

  it('paints content that is added later', async () => {
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div id="late" style="background: #fff"><p id="late-text" style="color: #333">Late</p></div>'));
    await page.waitForTimeout(100);
    await assertReadable(page, '#late-text', '#late');
  });

  it('changes a page without moving it', async () => {
    const bright = await open('sample.html', { inject: false });
    const layout = page => page.evaluate(() => [...document.querySelectorAll('header, h1, p, .card, button, .note')]
      .map(element => Object.values(element.getBoundingClientRect().toJSON())));
    const dark = await open('sample.html');
    assert.deepEqual(await layout(dark), await layout(bright));
    if (isWebKit) await shot(bright, 'before');
    await shot(dark, 'after');
    await bright.close();
    await dark.close();
  });
});

describe('Popup', { skip: isWebKit && 'needs the extension' }, () => {
  it('turns one site off and on again', async () => {
    const page = await open('sample.html');
    const id = [...createHash('sha256').update(extension).digest('hex').slice(0, 32)]
      .map(digit => String.fromCharCode(97 + Number.parseInt(digit, 16))).join('');
    const popup = await context.newPage();
    // In this test the popup is a tab of its own, so it asks for the tab of the page and not for the active one.
    await popup.addInitScript(host => {
      const query = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = async () => (await query({})).filter(tab => !tab.url?.startsWith('chrome')).slice(-1).map(tab => ({ ...tab, url: `http://${host}/` }));
    }, host);
    await popup.setViewportSize({ width: 320, height: 330 });
    await popup.goto(`chrome-extension://${id}/popup.html`);
    await popup.getByText('Active on this site.').waitFor();
    await popup.waitForTimeout(400); // the switches move
    await shot(popup, 'popup');

    await popup.locator('#site').click();
    await popup.getByText('Turned off for this site.').waitFor();
    await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === 'rgb(255, 255, 255)');
    await popup.locator('#site').click();
    await popup.getByText('Active on this site.').waitFor();
    await page.waitForFunction(() => getComputedStyle(document.body).backgroundColor === 'rgb(20, 25, 34)');
  });
});
