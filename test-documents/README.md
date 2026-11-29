# Separate PDF confirmation tests

`different-orders/` contains six fictional supplier confirmations: one five-line
confirmation for `B-2026-04711`, and five independent one-line confirmations for
`B-2026-04801` through `B-2026-04805`. Each has its own confirmation number.

## Automated real-extraction test

From the project root, with Node.js 24+, dependencies installed, a configured AI
key in `.env`, and Playwright Chromium installed:

```powershell
npm run build
npx playwright install chromium
npm run test:pdfs
```

This test incurs AI API usage. It uses a temporary database, adds matching demo
orders there, uploads every PDF through the browser and real extraction API,
checks extracted items/prices/quantities/dates, separate document IDs, active PDF
links, and review controls. It also checks exact-file deduplication. No proposals
are approved and your normal ERP database is not changed.

## Manual testing in Docker

The default ERP seed contains only `B-2026-04711`. The other PDFs cannot be
approved until their matching orders exist. To **explicitly add fictional test
orders** to your running Docker demo:

```powershell
docker compose exec app node src/setup-test-orders.js
```

This saves a JSON backup inside the data volume and adds missing test orders
without resetting existing records or approving anything. Refresh the browser,
then upload the PDFs one by one. The review should show each uploaded filename,
its confirmation number, and its own document link. Select valid lines to enable
Update; approval still requires confirmation in the dialog.

An identical file returns its previous proposal. A different file with the same
order reference and confirmation number reports a revision conflict rather than
silently showing the old document as a new import. Test with distinct confirmation
numbers; revised confirmations are not supported yet.
