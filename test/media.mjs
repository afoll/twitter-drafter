import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome' });
const errors = [], requests = [];
const click = (root, name) => root.getByRole('button', { name, exact: true }).click();
const title = page => page.getByRole('textbox', { name: 'Thread title' });
const alt = 'Threadline editor showing a draft about Kyoto';

async function openProfile() {
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('request', req => { if (/^https?:/.test(req.url())) requests.push(req.url()); });
  await page.goto(pathToFileURL('index.html').href);
  return page;
}

async function checkImage(root) {
  const image = root.locator('img');
  await image.waitFor({ state: 'visible' });
  await image.evaluate(img => img.decode());
  assert.equal(await image.getAttribute('alt'), alt);
}

try {
  const page = await openProfile();
  await click(page, 'New thread');
  await title(page).fill('Private pictures');
  const card = page.locator('article');
  const post = card.locator('textarea');
  const tile = card.locator('.media-tile');
  await post.fill('x'.repeat(280));
  const picker = page.waitForEvent('filechooser');
  await click(card, 'Attach media');
  await (await picker).setFiles('docs/threadline.png');
  await click(card, 'Add alt text');
  const modal = page.getByRole('dialog');
  await modal.locator('textarea').fill(alt);
  const original = page.waitForEvent('download');
  await click(modal, 'Download original');
  assert.deepEqual(await readFile(await (await original).path()), await readFile('docs/threadline.png'));
  await click(modal, 'Save');
  await checkImage(tile);
  assert.equal(await card.locator('.meter b').innerText(), '280');
  await page.reload();
  await checkImage(tile);
  assert.equal(await post.inputValue(), 'x'.repeat(280));

  await post.fill('');
  await click(page, 'Preview');
  await checkImage(modal);
  assert.doesNotMatch(await modal.innerText(), /empty post|add some text/i);
  await click(modal, 'Back to editor');
  await click(page, 'Thread options');
  await click(page, 'Duplicate thread');
  assert.equal(await title(page).inputValue(), 'Private pictures (copy)');
  await checkImage(tile);
  await click(card, 'Remove attachment 1');
  await tile.waitFor({ state: 'detached' });
  await click(page, 'Undo');
  await checkImage(tile);
  await click(page, 'Thread options');
  const downloading = page.waitForEvent('download');
  await click(page, 'Back up all drafts');
  const download = await downloading;
  assert.match(download.suggestedFilename(), /\.threadline$/);

  // A separate browser profile must only see these drafts after explicit import.
  const other = await openProfile();
  assert.doesNotMatch(await other.locator('nav').innerText(), /Private pictures/);
  const restored = other.locator('article .media-tile');
  assert.equal(await restored.count(), 0);
  await other.locator('header input[type=file]').setInputFiles({
    name: download.suggestedFilename(), mimeType: 'application/octet-stream',
    buffer: await readFile(await download.path()),
  });
  await checkImage(restored);
  await other.reload();
  await checkImage(restored);
  assert.equal(await title(other).inputValue(), 'Private pictures (copy)');
  await other.setViewportSize({ width: 320, height: 700 });
  await other.getByRole('button', { name: 'Show sidebar' }).waitFor();
  const overflow = await other.locator('main, header, article, .post-bar, .media-tile').evaluateAll(
    els => els.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className || el.nodeName));
  assert.deepEqual(overflow, []);
  // A GIF occupies a post on its own. Verify an invalid combination keeps
  // the prior photo, and that a separate GIF survives splitting and reload.
  const gif = {
    name: 'test.gif', mimeType: 'image/gif',
    buffer: Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64'),
  };
  await card.locator('input[type=file]').setInputFiles(gif);
  await page.getByText(/GIF needs its own post/).waitFor();
  await checkImage(tile);
  await click(page, 'New thread');
  await card.locator('input[type=file]').setInputFiles(gif);
  await tile.locator('img').waitFor();
  await post.fill('x'.repeat(285));
  await page.getByText('Split into posts', {exact:true}).click();
  await page.reload();
  await card.first().locator('img').evaluate(img => img.decode());
  assert.equal(await card.last().locator('img').count(), 0);
  await click(card.first(), 'Post 1 options');
  await click(page, 'Move down');
  await card.last().locator('img').evaluate(img => img.decode());
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log('Media checks passed for attachments, alt text, preview, undo, private profiles and offline restore.');
} finally {
  await browser.close();
}
