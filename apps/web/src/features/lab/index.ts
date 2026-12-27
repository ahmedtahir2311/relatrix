// Public API of the lab feature. Code outside features/lab/
// imports only from here (enforced by pnpm lint).
export { LabView } from "./components/lab-view";
export { useSlowTables } from "./hooks/use-lab";
export { useLabStore } from "./stores/lab.store";
