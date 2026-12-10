# Pharmacy management system — design

**Status:** approved scope (user chose all four modules + full reports, 2026-11-28).

## Why
The pharmacy portal could only look up a prescription code and mark it dispensed, and kept a flat
"inventory" list (name, quantity, expiry). Nothing tied dispensing to stock, there were no prices,
no receipts, no purchases, and no way to see what is expiring or selling. The user asked for a
complete, smart pharmacy management system.

## Scope (in build order — each part depends on the one before)
1. **Medicine catalogue + batch stock.** A medicine is brand name, generic name, strength, form,
   manufacturer, barcode, MRP (sale price per unit), reorder level, OTC flag. Stock lives in
   **batches** (batch no., expiry, quantity on hand, unit cost, MRP). Stock always leaves
   **first-expiry-first-out (FEFO)**; expired batches are never sold.
2. **Smart dispensing + billing.** Looking up a prescription code also suggests, for each prescribed
   line, the matching catalogue medicines (by brand or generic), what is in stock, and a suggested
   quantity worked out from the dose and duration ("1+0+1" × "5 days" = 10). Dispensing records a
   **sale** against the prescription (items, batches, prices, discount, payment method), takes the
   stock out, and produces a **receipt PDF**. Lines the pharmacy cannot supply may be left out.
3. **POS (walk-in sales).** Search by name, generic or barcode, build a cart, discount, payment
   (Cash, bKash, Nagad, Card), receipt. Prescription-only medicines cannot be sold walk-in.
4. **Purchases, suppliers and the stock ledger.** Suppliers; purchases (stock in) create batches;
   stock adjustments (damaged, expired, count correction, returned to supplier). Every stock change
   writes a **ledger** row: who, when, why, quantity, balance after.
5. **Alerts and reports.** Dashboard: today's sales, awaiting dispensing, low stock, expiring in
   30/60/90 days, expired stock still on shelves, stock value. Reports: sales by day, revenue, cost,
   profit, top-selling medicines, stock valuation; CSV and PDF export.

## Decisions (builder's calls)
- **Money** is stored as `decimal(12,2)` in taka; arithmetic is done in paisa (integers) to avoid
  rounding drift. **The server prices every line** from the batch MRP; the client never sends prices.
- **Whole-prescription dispensing** stays (one dispense per prescription). Partial dispensing is out
  of scope; lines can be skipped (e.g. patient buys elsewhere).
- **The old `inventory_items` table is migrated** into medicines + one batch each, then dropped.
- Access: pharmacists and administrators (`pharmacy-desk` gate).
- Invoice numbers: `INV-YYMMDD-XXXXX` (date + random suffix, unique), like report numbers.
- Stock quantity columns are unsigned and allocation runs under row locks, so stock can never go
  negative even with two counters selling at once.

## Added later: sales returns and the sales summary (2026-11-28)
- **Returns.** Any line of a bill can be returned in part or in full. The refund is the unit price
  less that line's share of the bill discount, so returning everything refunds exactly what was
  paid. Goods returned because the customer changed their mind, or because the wrong item was
  given, go back into the batch they came from (ledger type `return`). Damaged, expired or
  adverse-reaction returns are refunded but not restocked. Every return gets a `RET-` number and
  appears on the receipt.
- **Net figures everywhere.** Sales, profit, units and top sellers on the dashboard, in the reports
  and in the sales list are all net of refunds.
- **Sales summary.** For any filter (Today, Yesterday, 7 days, month or a custom range), the list
  returns net sales, bills, average bill, profit and margin, discounts, refunds, the cash-in-drawer
  split by payment method, and a comparison with the previous period of the same length. It also
  has a CSV export.

## Non-goals
Multi-branch stock, VAT, purchase orders before delivery, supplier payments/credit.
