// Public API of the migration feature. Code outside features/migration/
// imports only from here (enforced by pnpm lint).
export { MigrationDrawer } from "./components/migration-drawer";
export { ComparisonView } from "./components/comparison-view";
export { useCompareSchema } from "./hooks/use-migrations";
