import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from '@playwright/test';
import { Store } from '../server/src/store.js';
import { createApp } from '../server/src/app.js';
import { addTestOrders } from '../server/src/test-orders.js';
import { sampleConfirmation } from '../server/src/domain.js';

if (!process.env.OPPER_API_KEY) throw new Error('Configure the AI key in .env before running this real-extraction test.');
const dir = mkdtempSync(join(process.env.LOCALAPPDATA || process.env.TEMP, 'lieferklar-pdf-test-'));
const store = new Store(join(dir, 'erp.sqlite'));
store.transaction(s => addTestOrders(s));
const originalOrders = structuredClone(store.get().orders);
const server = createApp(store, { filesPath: join(dir, 'files'), webDist: resolve('web/dist') }).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  const folder = resolve('test-documents/different-orders');
  const files = readdirSync(folder).filter(f => f.endsWith('.pdf')).sort();
  assert.equal(files.length, 6);
  const ids = new Set();
  const sample = sampleConfirmation();
  for (const file of files) {
    const responsePromise = page.waitForResponse(r => r.url().endsWith('/api/confirmations') && r.request().method() === 'POST', { timeout: 300000 });
    await page.locator('input[type="file"]').setInputFiles(join(folder, file));
    const response = await responsePromise;
    const result = await response.json();
    assert.equal(response.status(), 200, `${file}: ${JSON.stringify(result)}`);
    assert.equal(result.duplicate, false, `${file} must be a separate document`);
    const p = result.proposal;
    const index = file.match(/0480([1-5])/);
    const expectedLines = index ? [sample.lines[Number(index[1]) - 1]] : sample.lines;
    assert.equal(p.extracted.orderReference, index ? `B-2026-0480${index[1]}` : sample.orderReference);
    assert.equal(p.extracted.confirmationNumber, index ? `AB26/00090${index[1]}` : sample.confirmationNumber);
    assert.equal(p.rows.length, expectedLines.length);
    assert.equal(p.status, 'pending');
    assert.ok(!ids.has(p.id)); ids.add(p.id);
    for (let i = 0; i < expectedLines.length; i++) {
      assert.equal(p.extracted.lines[i].itemCode, expectedLines[i].itemCode);
      assert.equal(p.extracted.lines[i].netUnitPrice, expectedLines[i].netUnitPrice);
      assert.equal(p.extracted.lines[i].deliveryDate, expectedLines[i].deliveryDate);
      assert.equal(p.extracted.lines[i].quantity, expectedLines[i].quantity);
      assert.deepEqual(p.rows[i].issues, [], `${file} must match its open order`);
    }
    await page.locator('.proposal-meta').getByText(file, { exact: true }).waitFor();
    assert.equal(await page.locator('.proposal-meta a').getAttribute('href'), `/api/files/${p.fileId}`);
    await page.getByText('Auswahl ablehnen', { exact: true }).waitFor();
    await page.locator('.review-table ui5-checkbox').first().click();
    await page.waitForFunction(() => [...document.querySelectorAll('.workspace-main ui5-button')].some(b => b.textContent === 'Aktualisieren' && !b.disabled));
    assert.deepEqual(store.get().orders, originalOrders, 'Uploading/selecting must not apply ERP changes');
    console.log(`PASS ${file}: ${p.extracted.confirmationNumber}, ${p.rows.length} lines, separate PDF and enabled review controls`);
  }
  assert.equal(store.get().proposals.length, 6);
  // Exact bytes still deduplicate rather than creating a seventh proposal.
  const duplicateResponse = page.waitForResponse(r => r.url().endsWith('/api/confirmations'));
  await page.locator('input[type="file"]').setInputFiles(join(folder, files[0]));
  const duplicate = await (await duplicateResponse).json();
  assert.equal(duplicate.duplicate, true);
  await page.locator('.proposal-meta').getByText(files[0], { exact: true }).waitFor();
  assert.equal(store.get().proposals.length, 6);
  console.log('PASS all six real PDF extractions, active-document switching, approval controls, and exact-file deduplication; saved ERP data untouched.');
} finally {
  if (browser) await browser.close();
  await new Promise(r => server.close(r));
  store.close();
  rmSync(dir, { recursive: true, force: true });
}
