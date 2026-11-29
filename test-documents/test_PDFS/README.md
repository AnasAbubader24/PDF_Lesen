# Four five-item confirmation cases

All four PDFs are fictional one-page confirmations for the existing demo order
`B-2026-04711`, in the style of `Auftragsbestaetigung (1).pdf`.
Each has a unique confirmation number, so they are separate imports rather than
revised documents with the same identity.

1. **01-On-time-lower-prices — AB26/001001:** Full quantities, original delivery
   dates, and lower prices.
2. **02-Late-delivery-higher-prices — AB26/001002:** Full quantities, later dates
   and higher prices. Useful for checking shortage previews.
3. **03-Partial-quantities — AB26/001003:** Confirms only 20 bearings, 4 belts,
   2 oil containers, 200 screws, and 5 sensors. Remaining quantities are not
   confirmed by this document.
4. **04-Mixed-delivery-discount — AB26/001004:** Mixed early and late dates,
   a screw price of EUR 0.115, and a sensor price of EUR 24.66 that already
   includes the 10% discount from EUR 27.40. Do not discount it twice.

Upload each PDF and check its filename, confirmation number, five positions,
dates, prices, quantities, and PDF evidence. Select valid positions to enable
Update; importing does not approve anything automatically.

For directly comparable cases, use an isolated test database or intentionally
reset the demo between approvals. Approving one case changes the baseline and
can make previously imported proposals stale; revalidate before approval.
Do not reset a demo containing data you want to keep.

The generator is `scripts/generate-scenario-pdfs.mjs`:

```powershell
node scripts/generate-scenario-pdfs.mjs
```

It verifies one page, document references, all five item codes, and prices before
writing each PDF. It refuses to overwrite existing PDFs. This generation check
does not call AI or verify AI extraction.
