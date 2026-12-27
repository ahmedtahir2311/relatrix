import type { SchemaDraft, SchemaSuggestions } from '@relatrix/contracts';

export function toSchemaDraft({ provider, name, description, design, notes }: SchemaDraft): SchemaDraft {
  return { provider, name, description, design: { tables: design.tables, relationships: design.relationships }, notes };
}

export function toSchemaSuggestions({ provider, suggestions }: SchemaSuggestions): SchemaSuggestions {
  return { provider, suggestions: suggestions.map(({ id, title, reason, change }) => ({ id, title, reason, change })) };
}
