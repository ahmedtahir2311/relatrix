import type { PlateColumn } from "../components/table-plate";

export const CUSTOMERS: PlateColumn[] = [
  { name: "id", type: "SERIAL", key: "primary" },
  { name: "full_name", type: "VARCHAR" },
  { name: "city", type: "VARCHAR" },
  { name: "email", type: "VARCHAR" },
];

export const ORDERS: PlateColumn[] = [
  { name: "id", type: "SERIAL", key: "primary" },
  { name: "customer_id", type: "INTEGER", key: "foreign" },
  { name: "total", type: "DECIMAL" },
  { name: "placed_at", type: "TIMESTAMP" },
];

export const money = (value: number): string => value.toFixed(2);
