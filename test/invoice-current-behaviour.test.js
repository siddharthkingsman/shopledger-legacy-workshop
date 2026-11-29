var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

test('invoice matches the checkout GST breakdown and total', function () {
  var items = [{ id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
  var checkout = pricing.computeTotals(items, '');
  var order = {
    id: 1000,
    items: items,
    coupon: '',
    subtotal: checkout.subtotal,
    discount: checkout.discount,
    tax: checkout.tax,
    total: checkout.total
  };
  var invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(invoiceFigures.tax, checkout.tax);
  assert.equal(invoiceFigures.cgst, checkout.cgst);
  assert.equal(invoiceFigures.sgst, checkout.sgst);
  assert.equal(invoiceFigures.total, checkout.total);
  assert.equal(invoiceFigures.rows[0].gstPercent, checkout.lines[0].gstPercent);
  assert.equal(invoiceFigures.rows[0].lineTax, checkout.lines[0].tax);
});

test('invoice uses the checkout HSN GST slab', function () {
  // This is the line shape built by routes/orders.js from a product with HSN 1006.
  // Keep the order entirely in memory; no store or db.json access is involved.
  var items = [{ id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
  var checkout = pricing.computeTotals(items, '');
  var order = {
    id: 1001,
    items: items,
    coupon: '',
    subtotal: checkout.subtotal,
    discount: checkout.discount,
    tax: checkout.tax,
    total: checkout.total
  };
  var billedFigures = invoice.computeInvoiceFigures(order);

  assert.deepEqual({ tax: checkout.tax, total: checkout.total }, { tax: 5, total: 105 });
  assert.deepEqual({ tax: billedFigures.tax, total: billedFigures.total }, { tax: 5, total: 105 });
  assert.equal(billedFigures.rows[0].gstPercent, 5);
});

test('invoice uses checkout coupon discount and post-discount taxable amount', function () {
  var items = [{ id: 1, sku: 'RICE-1', name: 'Rice', hsn: '1006', price: 100, qty: 1 }];
  var checkout = pricing.computeTotals(items, 'WELCOME');
  var order = {
    id: 1002,
    items: items,
    coupon: 'WELCOME',
    subtotal: checkout.subtotal,
    discount: checkout.discount,
    tax: checkout.tax,
    total: checkout.total
  };
  var billedFigures = invoice.computeInvoiceFigures(order);

  assert.deepEqual({ discount: checkout.discount, tax: checkout.tax, total: checkout.total }, {
    discount: 5,
    tax: 4.75,
    total: 99.75
  });
  assert.deepEqual({ discount: billedFigures.discount, tax: billedFigures.tax, total: billedFigures.total }, {
    discount: 5,
    tax: 4.75,
    total: 99.75
  });
});

test('invoice displays its total and omits the ledger mismatch notice when totals match', function () {
  var order = {
    id: 1003,
    date: '2026-11-29',
    status: 'completed',
    items: [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 }],
    coupon: '',
    total: 105
  };
  var html = invoice.render(order);

  assert.match(html, /Invoice Total<\/td><td class="r">₹105\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});
