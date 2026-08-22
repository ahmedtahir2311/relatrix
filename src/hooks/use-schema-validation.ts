"use client";

import { useMemo } from "react";
import { validateSchema } from "@/lib/schema-validation";
import type { Schema, ValidationResult } from "@/types/schema.types";

export function useSchemaValidation(schema: Schema | null | undefined): ValidationResult {
  return useMemo(() => (schema ? validateSchema(schema) : { valid: true, issues: [] }), [schema]);
}
