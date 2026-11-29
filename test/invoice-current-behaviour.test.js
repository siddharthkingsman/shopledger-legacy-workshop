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

test('invoice matches reported SAVE10 orders, HSN slabs, and all-18% order', function () {
  var orders = [
    {
      id: 1001,
      coupon: '',
      items: [
        { id: 8, name: 'Assam CTC Masala Chai 250g', sku: 'BEV-001', hsn: '0902', price: 140, qty: 2 },
        { id: 9, name: 'Unpolished Toor Dal 1kg', sku: 'GRN-002', hsn: '0713', price: 165, qty: 2 }
      ],
      expected: { subtotal: 610, discount: 0, tax: 66.9, total: 676.9 },
      expectedRates: [18, 5]
    },
    {
      id: 1002,
      coupon: 'SAVE10',
      items: [
        { id: 1, name: 'Indrayani Basmati Rice 5kg', sku: 'GRN-001', hsn: '1006', price: 640, qty: 1 },
        { id: 2, name: 'Cold-Pressed Sunflower Oil 1L', sku: 'OIL-001', hsn: '1512', price: 190, qty: 2 }
      ],
      expected: { subtotal: 1020, discount: 102, tax: 45.9, total: 963.9 },
      expectedRates: [5, 5]
    },
    {
      id: 1004,
      coupon: 'SAVE10',
      items: [{ id: 3, name: 'Cold-Pressed Groundnut Oil 5L', sku: 'OIL-002', hsn: '1508', price: 1120, qty: 2 }],
      expected: { subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5 },
      expectedRates: [5]
    },
    {
      id: 1007,
      coupon: '',
      items: [
        { id: 4, name: 'A2 Gir Cow Ghee 500ml', sku: 'DRY-001', hsn: '0405', price: 450, qty: 2 },
        { id: 5, name: 'Cold-Pressed Sunflower Oil 1L', sku: 'OIL-001', hsn: '1512', price: 190, qty: 2 }
      ],
      expected: { subtotal: 1280, discount: 0, tax: 127, total: 1407 },
      expectedRates: [12, 5]
    },
    {
      id: 1008,
      coupon: '',
      items: [
        { id: 6, name: 'Assam CTC Masala Chai 250g', sku: 'BEV-001', hsn: '0902', price: 140, qty: 1 },
        { id: 7, name: 'Kokum Sherbet Concentrate 750ml', sku: 'BEV-003', hsn: '2106', price: 180, qty: 2 }
      ],
      expected: { subtotal: 500, discount: 0, tax: 90, total: 590 },
      expectedRates: [18, 18]
    }
  ];

  orders.forEach(function (order) {
    var checkout = pricing.computeTotals(order.items, order.coupon);
    var billed = invoice.computeInvoiceFigures(order);

    assert.deepEqual({ subtotal: billed.subtotal, discount: billed.discount, tax: billed.tax, total: billed.total }, order.expected);
    assert.deepEqual(billed.rows.map(function (row) { return row.gstPercent; }), order.expectedRates);
    assert.equal(billed.tax, checkout.tax);
    assert.equal(billed.total, checkout.total);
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
