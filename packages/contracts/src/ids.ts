export type NewId = () => string;

// The package has no DOM or Node types; both runtimes have this global
declare const crypto: { randomUUID(): string };

export const randomUuid: NewId = () => crypto.randomUUID();
