// Public API of the proposals feature. Code outside features/proposals/
// imports only from here (enforced by pnpm lint).
export { ProposalsDrawer } from "./components/proposals-drawer";
export { useProposals } from "./hooks/use-proposals";
