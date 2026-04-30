import type { GenerationConfig, Relationship, TableModel } from "./types";

export const MOCK_TABLES: TableModel[] = [
  {
    id: "t_users",
    name: "users",
    position: { x: 80, y: 80 },
    rowCount: 100000,
    columns: [
      { id: "c_users_id", name: "id", type: "UUID", primaryKey: true, nullable: false, unique: true },
      { id: "c_users_email", name: "email", type: "VARCHAR", primaryKey: false, nullable: false, unique: true },
      { id: "c_users_name", name: "full_name", type: "VARCHAR", primaryKey: false, nullable: false, unique: false },
      { id: "c_users_created", name: "created_at", type: "TIMESTAMP", primaryKey: false, nullable: false, unique: false, defaultValue: "now()" },
    ],
  },
  {
    id: "t_orders",
    name: "orders",
    position: { x: 480, y: 60 },
    columns: [
      { id: "c_orders_id", name: "id", type: "UUID", primaryKey: true, nullable: false, unique: true },
      { id: "c_orders_user", name: "user_id", type: "UUID", primaryKey: false, nullable: false, unique: false },
      { id: "c_orders_total", name: "total_amount", type: "DECIMAL", primaryKey: false, nullable: false, unique: false },
      { id: "c_orders_status", name: "status", type: "VARCHAR", primaryKey: false, nullable: false, unique: false, defaultValue: "'pending'" },
      { id: "c_orders_created", name: "created_at", type: "TIMESTAMP", primaryKey: false, nullable: false, unique: false },
    ],
  },
  {
    id: "t_products",
    name: "products",
    position: { x: 80, y: 360 },
    columns: [
      { id: "c_products_id", name: "id", type: "SERIAL", primaryKey: true, nullable: false, unique: true },
      { id: "c_products_sku", name: "sku", type: "VARCHAR", primaryKey: false, nullable: false, unique: true },
      { id: "c_products_name", name: "name", type: "VARCHAR", primaryKey: false, nullable: false, unique: false },
      { id: "c_products_price", name: "price", type: "DECIMAL", primaryKey: false, nullable: false, unique: false },
      { id: "c_products_stock", name: "stock", type: "INTEGER", primaryKey: false, nullable: false, unique: false, defaultValue: "0" },
    ],
  },
  {
    id: "t_order_items",
    name: "order_items",
    position: { x: 880, y: 220 },
    columns: [
      { id: "c_oi_id", name: "id", type: "UUID", primaryKey: true, nullable: false, unique: true },
      { id: "c_oi_order", name: "order_id", type: "UUID", primaryKey: false, nullable: false, unique: false },
      { id: "c_oi_product", name: "product_id", type: "INTEGER", primaryKey: false, nullable: false, unique: false },
      { id: "c_oi_qty", name: "quantity", type: "INTEGER", primaryKey: false, nullable: false, unique: false },
    ],
  },
];

export const MOCK_RELATIONSHIPS: Relationship[] = [
  {
    id: "r_users_orders",
    sourceTableId: "t_users",
    sourceColumnId: "c_users_id",
    targetTableId: "t_orders",
    targetColumnId: "c_orders_user",
    type: "1:N",
    minChildren: 1,
    maxChildren: 8,
  },
  {
    id: "r_orders_items",
    sourceTableId: "t_orders",
    sourceColumnId: "c_orders_id",
    targetTableId: "t_order_items",
    targetColumnId: "c_oi_order",
    type: "1:N",
    minChildren: 1,
    maxChildren: 5,
  },
  {
    id: "r_products_items",
    sourceTableId: "t_products",
    sourceColumnId: "c_products_id",
    targetTableId: "t_order_items",
    targetColumnId: "c_oi_product",
    type: "1:N",
    minChildren: 0,
    maxChildren: 50,
  },
];

export const MOCK_GENERATION_CONFIG: GenerationConfig = {
  primaryRowCount: 100000,
  seed: 42,
  batchSize: 5000,
  locale: "en_US",
  dbHost: "localhost",
  dbPort: 5432,
  dbName: "relatrix_dev",
  dbUser: "postgres",
};

export const MOCK_PREVIEW_ROWS: Record<string, Array<Record<string, string | number>>> = {
  users: [
    { id: "f81d4fae-7dec-11d0-a765-00a0c91e6bf6", email: "ada.lovelace@example.com", full_name: "Ada Lovelace", created_at: "2024-08-12 14:22:01" },
    { id: "5a2e9b4c-1c2d-4e3f-9a8b-7c6d5e4f3a2b", email: "linus.torvalds@example.com", full_name: "Linus Torvalds", created_at: "2024-09-01 09:11:48" },
    { id: "3b4c5d6e-7f80-4a1b-9c2d-3e4f5a6b7c8d", email: "grace.hopper@example.com", full_name: "Grace Hopper", created_at: "2024-09-15 18:03:22" },
  ],
  orders: [
    { id: "ord_8f2", user_id: "f81d4fae-7dec-11d0-a765-00a0c91e6bf6", total_amount: 142.99, status: "completed", created_at: "2024-10-02 11:14:00" },
    { id: "ord_a91", user_id: "f81d4fae-7dec-11d0-a765-00a0c91e6bf6", total_amount: 79.5, status: "shipped", created_at: "2024-10-12 08:42:31" },
    { id: "ord_b03", user_id: "5a2e9b4c-1c2d-4e3f-9a8b-7c6d5e4f3a2b", total_amount: 215.0, status: "pending", created_at: "2024-10-18 22:00:11" },
  ],
  products: [
    { id: 1, sku: "SKU-0001", name: "Mechanical Keyboard", price: 129.0, stock: 421 },
    { id: 2, sku: "SKU-0002", name: "USB-C Hub", price: 39.99, stock: 1290 },
    { id: 3, sku: "SKU-0003", name: "Noise-Cancelling Headphones", price: 299.0, stock: 87 },
  ],
  order_items: [
    { id: "oi_1", order_id: "ord_8f2", product_id: 1, quantity: 1 },
    { id: "oi_2", order_id: "ord_8f2", product_id: 2, quantity: 2 },
    { id: "oi_3", order_id: "ord_a91", product_id: 3, quantity: 1 },
  ],
};
