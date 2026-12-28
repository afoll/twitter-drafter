import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const errors = [], requests = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('request', req => { if (req.url().startsWith('http')) requests.push(req.url()); });
  await page.addInitScript(() => {
    // Capture clipboard output without changing the system clipboard.
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copied = text; } },
    });
  });
  const button = (name, root = page) => root.getByRole('button', { name, exact: true });
  const click = name => button(name).click();
  const post = n => page.getByRole('textbox', { name: 'Post ' + n, exact: true });
  const count = async n => Number(await page.locator('.meter b').nth(n - 1).innerText());
  const threadOptions = async name => { await click('Thread options'); await click(name); };
  const copied = async () => page.evaluate(() => window.copied);
  const auto = page.getByRole('switch', { name: 'Auto-number' });
  const title = page.getByRole('textbox', { name: 'Thread title' });
  const cards = page.locator('article');

  await page.goto(pathToFileURL('index.html').href);
  assert.equal(await cards.count(), 3);
  await click('New thread');
  assert.equal(await post(1).inputValue(), '');
  await title.fill('A saved thread');
  const url = 'https://example.com/' + 'b'.repeat(190);
  const text = 'a'.repeat(256) + ' ' + url;
  await post(1).fill(text);
  assert.equal(await count(1), 280);
  assert.equal(await page.locator('.mirror .url').innerText(), url);
  await post(1).press('End');
  await post(1).press('Space');
  assert.equal(await count(1), 281);
  assert.equal(await page.locator('mark').textContent(), ' ');
  await page.reload();
  assert.equal(await title.inputValue(), 'A saved thread');
  assert.equal(await post(1).inputValue(), text + ' ');
  assert.equal(await count(1), 281);
  await post(1).fill(text);
  await auto.click();
  assert.equal(await count(1), 285);
  assert.equal(await page.locator('mark').textContent(), url);
  await page.getByText('Split into posts', { exact: true }).click();
  assert.equal(await cards.count(), 2);
  assert.equal(await count(1), 261);
  assert.equal(await count(2), 28);
  assert.equal(await post(2).inputValue(), url);
  await click('Undo');
  assert.equal(await post(1).inputValue(), text);
  await auto.click();
  await post(1).fill('Hello 👨‍👩‍👧‍👦');
  assert.equal(await count(1), 8);
  await post(1).press('Control+Enter');
  await page.waitForFunction(() => document.activeElement.getAttribute('aria-label') === 'Post 2');
  await post(2).fill('cafe\u0301');
  assert.equal(await count(2), 4);
  await auto.click();
  await click('Copy post 2');
  assert.equal(await copied(), 'cafe\u0301\n\n2/2');
  await click('Preview');
  const modal = page.getByRole('dialog');
  assert.equal(await modal.locator('.preview-text').first().textContent(), 'Hello 👨‍👩‍👧‍👦\n\n1/2');
  await button('Copy thread', modal).click();
  assert.equal(await copied(), 'Hello 👨‍👩‍👧‍👦\n\n1/2\n\ncafe\u0301\n\n2/2');
  await click('Back to editor');
  await click('Post 2 options');
  await click('Move up');
  assert.equal(await post(1).inputValue(), 'cafe\u0301');
  await click('Post 2 options');
  await click('Remove post');
  assert.equal(await cards.count(), 1);
  await click('Undo');
  assert.equal(await cards.count(), 2);
  await click('Add post');
  await post(3).fill('See');
  await button('Insert link', cards.last()).click();
  await modal.getByRole('textbox').fill('https://x.com');
  await button('Insert link', modal).click();
  assert.equal(await post(3).inputValue(), 'See https://x.com');
  assert.equal(await count(3), 32);
  await button('Insert emoji', cards.last()).click();
  await click('🙌');
  assert.equal(await post(3).inputValue(), 'See https://x.com🙌');
  await click('Search drafts');
  await page.getByRole('textbox', { name: 'Search drafts' }).fill('see https://x.com');
  assert.equal(await page.locator('nav .draft').count(), 1);
  await page.locator('nav .draft').click();
  const download = page.waitForEvent('download');
  await threadOptions('Back up all drafts');
  const backup = await readFile(await (await download).path());
  const originalCount = JSON.parse(backup).drafts.length;
  await threadOptions('Duplicate thread');
  assert.equal(await title.inputValue(), 'A saved thread (copy)');
  await threadOptions('Delete thread');
  await button('Delete thread', modal).click();
  assert.equal(await title.inputValue(), 'A saved thread');
  await page.locator('header input[type=file]').setInputFiles({ name: 'drafts.json', mimeType: 'application/json', buffer: backup });
  await page.waitForFunction(n => document.querySelectorAll('nav .draft').length === n, originalCount * 2);
  await click('Dark mode');
  await page.reload();
  await click('Light mode');
  await click('Character guide');
  await page.keyboard.press('Escape');
  await click('Hide sidebar');
  await click('Show sidebar');

  // Separate tabs may work on different drafts in the same library.
  const second = await page.context().newPage();
  second.setDefaultTimeout(3500);
  await second.goto(page.url());
  await button('New thread', second).click();
  await second.getByRole('textbox', { name: 'Thread title' }).fill('Other tab');
  await page.getByText('Other tab', { exact: true }).waitFor({timeout: 3500});
  assert.equal(await title.inputValue(), 'A saved thread');
  await title.fill('First tab');
  await second.getByText('First tab', { exact: true }).waitFor({timeout: 3500});
  assert.equal(await second.getByRole('textbox', { name: 'Thread title' }).inputValue(), 'Other tab');
  await second.close();

  await page.setViewportSize({width: 375, height: 700});
  await click('Show sidebar');
  await click('New thread');
  await post(1).fill('One two three');
  await post(1).press('Home');
  for (let i = 0; i < 3; i++) await post(1).press('ArrowRight');
  await click('Split at cursor');
  assert.equal(await post(1).inputValue(), 'One');
  assert.equal(await post(2).inputValue(), 'two three');
  await post(2).fill('漢'.repeat(141));
  assert.equal(await count(2), 282);
  await page.reload();
  assert.equal(await count(2), 282);
  await page.getByText('Split into posts', { exact: true }).click();
  assert.equal(await count(2), 280);
  assert.equal(await count(3), 2);
  for (const width of [320, 375, 768, 850, 1024, 1600]) {
    await page.setViewportSize({width, height: 700});
    await page.waitForTimeout(80);
    const overflow = await page.evaluate(() => [...document.querySelectorAll('main,header,article,.post-bar,textarea')]
      .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.nodeName));
    assert.deepEqual(overflow, [], 'Content exceeds ' + width + 'px viewport: ' + overflow);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log('Browser checks passed for local saving, editing, counting, copying, backups and responsive layouts.');
} finally {
  await browser.close();
}
