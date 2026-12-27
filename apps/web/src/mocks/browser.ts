"use client";

import { setupWorker } from "msw/browser";
import { DEMO_STORAGE_KEY } from "@/lib/demo";
import { forgetMockDb, saveMockDb } from "./db";
import { handlers } from "./handlers";

export const worker = setupWorker(...handlers);

worker.events.on("response:mocked", ({ request }) => {
  if (request.method !== "GET") saveMockDb();
});

window.addEventListener("storage", (e) => {
  if (e.key === DEMO_STORAGE_KEY) forgetMockDb();
});
