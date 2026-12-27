"use client";

import { useMutation } from "@tanstack/react-query";
import { draftSchema, suggestChanges } from "../api/assistant.api";

export const useDraftSchema = () => useMutation({ mutationFn: (description: string) => draftSchema({ description }).then((r) => r.data) });

export const useSuggestions = (schemaId: string) => useMutation({ mutationFn: () => suggestChanges({ schemaId }).then((r) => r.data) });
