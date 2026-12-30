// Order 28 of the ready-made shop with 12 customers, 10 products, 48 orders,
// 120 order lines and 50 payments: seed 42, made for 27 December 2026.
// lib.test.ts makes it again and compares.

/** [product, quantity, price, line total] */
type Line = [string, number, number, number];

export const RECEIPT = {
  id: 28,
  customer: "Reggie Hamill",
  lines: [
    ["Small Rubber Shoes", 2, 341.4, 682.8],
    ["Frozen Wooden Sausages", 1, 46.9, 46.9],
    ["Luxurious Metal Gloves", 1, 58.59, 58.59],
  ] satisfies Line[] as Line[],
  subtotal: 788.29,
  tax: 78.83,
  shipping: 4.99,
  total: 872.11,
  method: "card",
  dates: [
    ["Signed up", "17 Sep"],
    ["Ordered", "13 Nov"],
    ["Shipped", "15 Nov"],
    ["Delivered", "17 Nov"],
  ],
};
