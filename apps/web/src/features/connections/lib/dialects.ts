import type { DbDialect } from "@relatrix/contracts";

export const DIALECTS: { value: DbDialect; label: string; defaultPort: number; future?: boolean }[] = [
  { value: "postgresql", label: "PostgreSQL", defaultPort: 5432 },
  { value: "mysql", label: "MySQL", defaultPort: 3306, future: true },
];

export function dialectLabel(dialect: DbDialect): string {
  return DIALECTS.find((d) => d.value === dialect)?.label ?? dialect;
}
