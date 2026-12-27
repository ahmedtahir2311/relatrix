import type { Column, Fact, FactType, Schema, Table } from "@relatrix/contracts";

/** A fact while it is being filled in: choices can still be missing. */
export type FactDraft = { type: FactType } & Partial<Record<"tableId" | "columnId" | "linkColumnId", string>> & {
  amountColumnId?: string | null;
  percent?: number;
  months?: number;
  count?: number;
};

export const FACT_LABELS: Record<FactType, { label: string; hint: string }> = {
  growth: { label: "Growth by month", hint: "An amount, or the number of rows, changes by the same share every month." },
  top: { label: "A best seller", hint: "One row has a set share of all its children." },
  share: { label: "Some leave", hint: "An exact share of the rows has a date that is otherwise empty, such as cancelled_at." },
  duplicate: { label: "Rows entered twice", hint: "Hidden: copies made seconds after the original." },
  burst: { label: "A suspicious burst", hint: "Hidden: many rows from one parent within an hour." },
  missing_day: { label: "A missing day", hint: "Hidden: one day without rows." },
};

const DEFAULTS: Record<FactType, Partial<FactDraft>> = {
  growth: { percent: 8, months: 12, amountColumnId: null },
  top: { percent: 25 },
  share: { percent: 5 },
  duplicate: { count: 1 },
  burst: { count: 12 },
  missing_day: {},
};

export const newFact = (type: FactType): FactDraft => ({ type, ...DEFAULTS[type] });

export function isComplete(fact: FactDraft): fact is Fact {
  // IDs only have to be there: the API checks that they fit
  const needs: Array<keyof FactDraft> = { growth: ["tableId"], top: ["linkColumnId"], share: ["tableId", "columnId"], duplicate: ["tableId"], burst: ["linkColumnId"], missing_day: ["tableId"] }[fact.type] as Array<keyof FactDraft>;
  return needs.every((key) => Boolean(fact[key]));
}

export interface Option {
  value: string;
  label: string;
}

const NUMBERS = ["DECIMAL", "INTEGER", "BIGINT"];
const DATES = ["TIMESTAMP", "DATE"];
const option = (value: string, label: string): Option => ({ value, label });
const isPlain = (c: Column): boolean => !c.isPrimaryKey && !c.isForeignKey && !c.isUnique && !c.fakerProvider;

/** Tables with a date that says when a row began. */
export const datedTables = (s: Schema): Option[] => s.tables.filter((t) => t.columns.some((c) => DATES.includes(c.dataType) && isPlain(c))).map((t) => option(t.id, t.name));
export const amountColumns = (t: Table | undefined): Option[] => (t?.columns ?? []).filter((c) => NUMBERS.includes(c.dataType) && isPlain(c)).map((c) => option(c.id, c.name));
/** Dates that may be empty, in all tables. The value holds both IDs. */
export const emptyDates = (s: Schema): Option[] =>
  s.tables.flatMap((t) => t.columns.filter((c) => DATES.includes(c.dataType) && c.isNullable && isPlain(c)).map((c) => option(`${t.id} ${c.id}`, `${t.name}.${c.name}`)));
export const links = (s: Schema): Option[] =>
  s.relationships.filter((r) => r.sourceTableId !== r.targetTableId && r.relationshipType !== "ONE_TO_ONE").flatMap((r) => {
    const child = s.tables.find((t) => t.id === r.sourceTableId);
    const parent = s.tables.find((t) => t.id === r.targetTableId);
    return child && parent ? [option(r.sourceColumnId, `${parent.name}, by its ${child.name}`)] : [];
  });
export const allTables = (s: Schema): Option[] => s.tables.map((t) => option(t.id, t.name));

