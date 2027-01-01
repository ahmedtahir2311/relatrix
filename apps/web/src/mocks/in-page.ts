"use client";

import axios from "axios";
import { getResponse } from "msw";
import { apiClient } from "@/lib/api-client";
import { DEMO_STORAGE_KEY } from "@/lib/demo";
import { forgetMockDb, saveMockDb } from "./db";
import { handlers } from "./handlers";

/** Node, where the tests run, only takes full addresses. */
class PageRequest extends Request {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(typeof input === "string" ? new URL(input, window.location.href) : input, init);
  }
}

/** Answers an API call from the sample data. Nothing leaves the page, also not for a call the demo doesn't know. */
export async function answer(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = new PageRequest(input, init);
  const { method } = request;
  const response = await getResponse(handlers, request);
  if (method !== "GET") saveMockDb();
  return response ?? Response.json({ success: false, error: { code: "NOT_IN_DEMO", message: "The demo can’t do this" } }, { status: 501 });
}

/** From here on the app talks to the sample data instead of an API. */
export function answerInPage(): void {
  // The session is renewed with plain axios
  for (const client of [axios, apiClient]) {
    client.defaults.adapter = "fetch";
    client.defaults.env = { ...client.defaults.env, fetch: answer, Request: PageRequest };
  }
  void removeOldWorker();
  // Another tab changed the data
  window.addEventListener("storage", (e) => {
    if (e.key === DEMO_STORAGE_KEY) forgetMockDb();
  });
}

/** The demo used to answer from a service worker, which browsers keep until told otherwise. */
async function removeOldWorker(): Promise<void> {
  try {
    for (const found of (await navigator.serviceWorker?.getRegistrations()) ?? []) {
      if (found.active?.scriptURL.endsWith("/mockServiceWorker.js")) await found.unregister();
    }
  } catch {
    // Switched off, so there is none
  }
}
