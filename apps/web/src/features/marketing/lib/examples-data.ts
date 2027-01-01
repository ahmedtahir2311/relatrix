// Real output of the engine (packages/engine), saved so that the public pages
// need no API: a few tables of each ready-made design with 60 rows a table, seed 42, made
// for 27 December 2026, and a stretch of a live shop.

import type { SchemaTemplate } from "@relatrix/contracts";

export interface ExampleTable {
  name: string;
  /** Its place in the drawing: column and row. */
  x: number;
  y: number;
  /** Some of its columns, and four rows from the middle. */
  columns: string[];
  rows: string[][];
}

export interface Example {
  tables: ExampleTable[];
  /** [child, parent] */
  links: Array<[string, string]>;
}

export const EXAMPLES: Record<SchemaTemplate, Example> = {
  erp: {
    tables: [
      {
        name: "vendors", x: 0, y: 0, columns: ["id","company_name","country","rating"],
        rows: [
          ["37","Dickens, Schmitt and Padberg","Czechia","2"],
          ["38","Franecki and Sons","Ethiopia","4"],
          ["39","Lesch and Sons","Burkina Faso","2"],
          ["40","Towne-Mills, Franecki and Lynch","Greenland","5"],
        ],
      },
      {
        name: "products", x: 0, y: 1, columns: ["id","product_name","list_price","standard_cost"],
        rows: [
          ["37","Sleek Ceramic Gloves","79.00","11.00"],
          ["38","Licensed Cotton Towels","29.00","4.20"],
          ["39","Fresh Bronze Salad","129.00","4.20"],
          ["40","Fresh Aluminum Chicken","79.00","13.40"],
        ],
      },
      {
        name: "vendor_products", x: 1, y: 1, columns: ["id","vendor_id","product_id","price","lead_time_days"],
        rows: [
          ["37","42","29","8.90","7"],
          ["38","17","46","8.90","7"],
          ["39","43","9","6.50","30"],
          ["40","44","50","6.50","3"],
        ],
      },
      {
        name: "purchase_orders", x: 1, y: 0, columns: ["id","vendor_id","status","total","placed_at"],
        rows: [
          ["37","29","placed","18.48","26 Dec, 17:49"],
          ["38","6","placed","24.20","26 Dec, 18:42"],
          ["39","6","placed","24.20","26 Dec, 18:57"],
          ["40","29","placed","4.62","26 Dec, 19:05"],
        ],
      },
      {
        name: "vendor_bills", x: 2, y: 0, columns: ["id","purchase_order_id","vendor_id","total","amount_paid","status"],
        rows: [
          ["37","31","6","24.20","0.00","open"],
          ["38","36","29","4.62","0.00","open"],
          ["39","28","6","48.40","48.40","paid"],
          ["40","31","6","121.00","121.00","paid"],
        ],
      },
      {
        name: "purchase_order_lines", x: 2, y: 1, columns: ["purchase_order_id","vendor_product_id","quantity","unit_price","line_total"],
        rows: [
          ["37","19","4","4.20","16.80"],
          ["38","10","2","11.00","22.00"],
          ["39","10","2","11.00","22.00"],
          ["40","19","1","4.20","4.20"],
        ],
      },
    ],
    links: [["vendor_products","vendors"],["vendor_products","products"],["purchase_orders","vendors"],["purchase_order_lines","purchase_orders"],["purchase_order_lines","vendor_products"],["vendor_bills","purchase_orders"]],
  },
  crm: {
    tables: [
      {
        name: "customers", x: 0, y: 0, columns: ["id","full_name","order_count","lifetime_value","average_order_value"],
        rows: [
          ["13","Bailey Towne","17","1532.82","90.17"],
          ["20","Grayson Schaden","3","120.76","40.25"],
          ["27","Dr. Avis Morar","2","119.91","59.96"],
          ["35","Bertram Hudson","9","1495.22","166.14"],
        ],
      },
      {
        name: "product_variants", x: 0, y: 1, columns: ["id","sku","size","price"],
        rows: [
          ["37","O0GBN86V","XL","119.00"],
          ["38","MZ4ATBWZ","M","119.00"],
          ["39","YAJTGZLW","S","14.90"],
          ["40","UZZPBK76","XL","29.00"],
        ],
      },
      {
        name: "orders", x: 1, y: 0, columns: ["id","customer_id","status","total","placed_at"],
        rows: [
          ["37","24","packed","433.99","26 Dec, 13:05"],
          ["38","6","paid","163.90","26 Dec, 15:01"],
          ["39","35","pending","67.41","26 Dec, 15:14"],
          ["40","13","pending","58.41","26 Dec, 15:30"],
        ],
      },
      {
        name: "loyalty_accounts", x: 1, y: 1, columns: ["id","customer_id","points_balance","joined_at"],
        rows: [
          ["37","40","320","20 Sep, 18:02"],
          ["38","49","130","27 Sep, 06:26"],
          ["39","14","200","2 Oct, 13:08"],
          ["40","47","60","9 Oct, 19:46"],
        ],
      },
      {
        name: "payments", x: 2, y: 0, columns: ["order_id","gateway","amount","paid_at"],
        rows: [
          ["39","cash_on_delivery","67.41","26 Dec, 17:51"],
          ["23","stripe","127.80","26 Dec, 17:55"],
          ["43","jazzcash","73.79","26 Dec, 18:05"],
          ["31","paypal","193.05","26 Dec, 18:13"],
        ],
      },
      {
        name: "order_items", x: 2, y: 1, columns: ["order_id","variant_id","quantity","unit_price","line_total"],
        rows: [
          ["37","32","10","39.00","390.00"],
          ["38","42","10","14.90","149.00"],
          ["39","22","2","29.00","58.00"],
          ["40","34","1","59.00","59.00"],
        ],
      },
    ],
    links: [["orders","customers"],["loyalty_accounts","customers"],["payments","orders"],["order_items","orders"],["order_items","product_variants"]],
  },
  wms: {
    tables: [
      {
        name: "locations", x: 0, y: 0, columns: ["id","warehouse_id","barcode","kind"],
        rows: [
          ["37","47","RDSQPTWR","pallet"],
          ["38","52","7SYD1I1Y","shelf"],
          ["39","53","KMZ5TXCH","dock"],
          ["40","54","WW1H3TIZ","shelf"],
        ],
      },
      {
        name: "products", x: 0, y: 1, columns: ["id","product_name","sku","price"],
        rows: [
          ["37","Gorgeous Cotton Pizza","7PFMXHAS","39.00"],
          ["38","Frozen Bamboo Soap","XZTETQTR","59.00"],
          ["39","Recycled Plastic Bike","FTNBII5O","39.00"],
          ["40","Gorgeous Metal Car","H3HO4R5P","39.00"],
        ],
      },
      {
        name: "lots_batches", x: 1, y: 1, columns: ["id","product_id","lot_number","expires_on"],
        rows: [
          ["37","45","84258789","17 Nov 2026"],
          ["38","44","07374070","19 Nov 2026"],
          ["39","57","85772842","11 Nov 2026"],
          ["40","55","85236800","28 Dec 2026"],
        ],
      },
      {
        name: "inventory_balances", x: 2, y: 0, columns: ["id","location_id","product_id","lot_id","on_hand"],
        rows: [
          ["37","13","30","48","70"],
          ["38","5","56","53","64"],
          ["39","28","56","53","219"],
          ["40","35","56","53","99"],
        ],
      },
      {
        name: "inventory_transactions", x: 3, y: 0, columns: ["balance_id","product_id","change","reason","recorded_at"],
        rows: [
          ["14","33","200","receipt","21 Nov, 11:19"],
          ["14","33","48","receipt","29 Nov, 00:25"],
          ["11","40","80","receipt","29 Nov, 18:26"],
          ["2","33","200","receipt","2 Dec, 02:22"],
        ],
      },
    ],
    links: [["lots_batches","products"],["inventory_balances","locations"],["inventory_balances","lots_batches"],["inventory_transactions","inventory_balances"]],
  },
  saas: {
    tables: [
      {
        name: "tenants", x: 0, y: 0, columns: ["id","name","status","created_at"],
        rows: [
          ["66151cf1…","Towne LLC","active","2 Apr, 06:34"],
          ["0a0409a1…","Jones Inc","active","9 Apr, 15:43"],
          ["badb6a44…","Hahn LLC","suspended","18 May, 15:15"],
          ["e1eb14b1…","Parisian, Wiegand and Welch","active","26 May, 03:32"],
        ],
      },
      {
        name: "plans", x: 0, y: 1, columns: ["id","name","price_cents","billing_interval"],
        rows: [
          ["37","Enterprise","49900","month"],
          ["38","Business","14900","month"],
          ["39","Business","14900","month"],
          ["40","Pro","4900","year"],
        ],
      },
      {
        name: "subscriptions", x: 1, y: 0, columns: ["id","tenant_id","plan_id","status","started_at"],
        rows: [
          ["efbee4f4…","232ea279…","58","active","9 Dec, 02:06"],
          ["72162ec9…","e4c7dbca…","21","active","9 Dec, 08:42"],
          ["eec525b5…","521f5c4a…","58","active","10 Dec, 06:23"],
          ["b1646a38…","e4c7dbca…","52","cancelled","13 Dec, 17:17"],
        ],
      },
      {
        name: "invoices", x: 2, y: 0, columns: ["id","tenant_id","subscription_id","total","amount_paid","status"],
        rows: [
          ["8ca41a35…","e4c7dbca…","f35dca80…","29.70","29.70","paid"],
          ["896a38b5…","e4c7dbca…","10b4e87c…","11.00","0.00","open"],
          ["9c59e69c…","372276e5…","d02f74ee…","9.90","9.90","paid"],
          ["459cb0ce…","e4c7dbca…","e8cca3b1…","26.40","26.40","paid"],
        ],
      },
      {
        name: "invoice_lines", x: 3, y: 0, columns: ["invoice_id","description","quantity","unit_price","line_total"],
        rows: [
          ["8ca41a35…","API calls","3","9.00","27.00"],
          ["896a38b5…","Seats","2","5.00","10.00"],
          ["9c59e69c…","Seats","1","9.00","9.00"],
          ["459cb0ce…","Extra storage","2","12.00","24.00"],
        ],
      },
      {
        name: "payments", x: 3, y: 1, columns: ["invoice_id","amount","paid_at"],
        rows: [
          ["96fb3688…","4.95","24 Dec, 06:40"],
          ["96fb3688…","4.95","24 Dec, 16:32"],
          ["c02980ec…","10.45","24 Dec, 17:16"],
          ["f5fcfe34…","53.90","24 Dec, 23:22"],
        ],
      },
    ],
    links: [["subscriptions","tenants"],["subscriptions","plans"],["invoices","subscriptions"],["invoice_lines","invoices"],["payments","invoices"]],
  },
};

/** A Friday in a live shop: minutes after 07:00, and what changed. */
export const LIVE: Array<[minute: number, text: string]> = [
  [46,"New payments 12"],
  [55,"orders 21: shipped"],
  [82,"New customers 27"],
  [123,"orders 19: delivered"],
  [123,"New orders 32"],
  [146,"New customers 28"],
  [151,"New orders 33"],
  [158,"New orders 34"],
  [193,"New customers 29"],
  [197,"New customers 30"],
  [277,"New orders 35"],
  [305,"New orders 36"],
  [308,"New orders 37"],
  [341,"orders 6: shipped"],
  [341,"New payments 13"],
  [349,"New payments 14"],
  [365,"New payments 15"],
  [376,"New orders 38"],
  [378,"New orders 39"],
  [380,"New orders 40"],
  [388,"orders 31: shipped"],
  [391,"New orders 41"],
  [406,"orders 25: shipped"],
  [408,"New orders 42"],
  [419,"New payments 16"],
  [476,"New payments 17"],
  [477,"orders 10: shipped"],
  [477,"New orders 43"],
  [477,"New payments 18"],
  [480,"orders 7: shipped"],
  [481,"New customers 31"],
  [481,"orders 26: shipped"],
  [483,"New payments 19"],
  [517,"orders 5: shipped"],
  [534,"New orders 44"],
  [562,"New orders 45"],
  [568,"orders 8: delivered"],
  [583,"New payments 20"],
  [631,"New payments 21"],
  [636,"New payments 22"],
  [641,"New orders 46"],
  [652,"New customers 32"],
  [661,"New payments 23"],
  [674,"orders 11: delivered"],
  [677,"New payments 24"],
  [727,"orders 35: shipped"],
  [727,"New orders 47"],
  [729,"orders 14: shipped"],
];
