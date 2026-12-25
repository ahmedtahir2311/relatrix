import { act, waitFor } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { Schema } from "@relatrix/contracts";
import { queryKeys } from "@/lib/api-client";
import { shop } from "@/test/fixtures";
import { renderHookUi } from "@/test/render";
import { fail, ok, recordCalls, startServer } from "@/test/server";
import { useHistoryStore } from "../stores/history.store";
import { useSchemaHistory } from "./use-schema-history";
import {
  useCreateColumn, useCreateRelationship, useCreateSchema, useCreateTable, useDeleteColumn, useDeleteRelationship, useDeleteSchema,
  useDeleteTable, useReplaceSchema, useSchema, useSchemasList, useUpdateColumn, useUpdateRelationship, useUpdateSchema, useUpdateTable,
} from "./use-schemas";

const server = startServer();
const KEY = queryKeys.schema("s");
type Mutation = { mutateAsync: (variables: unknown) => Promise<unknown> };

describe("schema queries", () => {
  it("search the list and load one schema", async () => {
    const { calls, handler } = recordCalls((c) => ok(c.path === "/schemas/s" ? { ...shop() } : []));
    server.use(handler);
    const list = renderHookUi(() => useSchemasList("sho"));
    const one = renderHookUi(() => useSchema("s"));
    await waitFor(() => expect(one.result.current.data?.name).toBe("shop"));
    await waitFor(() => expect(list.result.current.data).toEqual([]));
    const listCall = calls.find((c) => c.path.startsWith("/schemas?"));
    expect(new URLSearchParams(listCall?.path.split("?")[1]).get("search")).toBe("sho");
  });

  it("wait until there is an ID", () => {
    expect(renderHookUi(() => useSchema(undefined)).result.current.fetchStatus).toBe("idle");
  });
});

describe("schema mutations", () => {
  const saved = shop({ version: 2 });

  it.each([
    ["useCreateTable", () => useCreateTable("s"), { name: "t" }],
    ["useDeleteTable", () => useDeleteTable("s"), "t"],
    ["useCreateColumn", () => useCreateColumn("s"), { tableId: "t", name: "c" }],
    ["useUpdateColumn", () => useUpdateColumn("s"), { id: "c" }],
    ["useDeleteColumn", () => useDeleteColumn("s"), "c"],
    ["useCreateRelationship", () => useCreateRelationship("s"), {}],
    ["useUpdateRelationship", () => useUpdateRelationship("s"), { id: "r" }],
    ["useDeleteRelationship", () => useDeleteRelationship("s"), "r"],
    ["useUpdateSchema", () => useUpdateSchema("s"), { name: "shop" }],
    ["useReplaceSchema", () => useReplaceSchema("s"), shop()],
  ])("%s shows the schema the API returns", async (_name, hook, variables) => {
    server.use(recordCalls(() => ok({ ...saved })).handler);
    const { result, queryClient } = renderHookUi(hook as () => Mutation);
    queryClient.setQueryData(KEY, shop());
    await act(() => result.current.mutateAsync(variables));
    expect(queryClient.getQueryData<Schema>(KEY)?.version).toBe(2);
  });

  it.each([["useCreateSchema", useCreateSchema, { name: "x" }], ["useDeleteSchema", useDeleteSchema, "s"]])(
    "%s refreshes the list", async (_name, hook, variables) => {
      server.use(recordCalls().handler);
      const { result, queryClient } = renderHookUi(hook as () => Mutation);
      queryClient.setQueryData([...queryKeys.schemas(), { search: undefined }], []);
      await act(() => result.current.mutateAsync(variables));
      expect(queryClient.getQueryState([...queryKeys.schemas(), { search: undefined }])?.isInvalidated).toBe(true);
    },
  );

  it("useUpdateTable shows a move at once and takes it back if the save fails", async () => {
    let answer!: (response: Response) => void;
    server.use(http.patch("/api/schemas/s/tables/users", () => new Promise<Response>((resolve) => { answer = resolve; }) as never));
    const { result, queryClient } = renderHookUi(() => useUpdateTable("s"));
    queryClient.setQueryData(KEY, shop());
    const x = () => queryClient.getQueryData<Schema>(KEY)?.tables.map((t) => t.positionX);
    act(() => result.current.mutate({ id: "users", positionX: 99 }));
    await waitFor(() => expect(x()).toEqual([99, 0]));
    await waitFor(() => expect(answer).toBeDefined());
    answer(fail(500, "INTERNAL_SERVER_ERROR", "boom"));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(x()).toEqual([0, 0]);
  });
});

describe("useSchemaHistory", () => {
  beforeEach(() => useHistoryStore.setState({ bySchemaId: {}, applyingFromHistory: false }));

  async function open() {
    let stored = v("one");
    const { calls, handler } = recordCalls((c) => {
      if (c.method === "PUT") stored = c.body as Schema;
      return ok({ ...stored });
    });
    server.use(handler);
    const view = renderHookUi(() => {
      const { data } = useSchema("s");
      return { ...useSchemaHistory(data), name: data?.name, version: data?.version };
    });
    const shows = (s: Schema) => waitFor(() => expect(view.result.current).toMatchObject({ name: s.name, version: s.version }));
    const show = async (s: Schema) => {
      act(() => view.queryClient.setQueryData(KEY, s));
      await shows(s);
    };
    const settle = () => waitFor(() => expect(useHistoryStore.getState().applyingFromHistory).toBe(false));
    await shows(v("one"));
    const puts = () => calls.filter((c) => c.method === "PUT");
    return { ...view, puts, show, settle };
  }
  const v = (name: string, version = 1) => shop({ name, version });

  it("undoes and redoes by saving the whole schema", async () => {
    const { result, puts, show, settle } = await open();
    expect(result.current).toMatchObject({ canUndo: false, canRedo: false });
    await show(v("two"));
    await waitFor(() => expect(result.current.canUndo).toBe(true));

    act(() => result.current.undo());
    await waitFor(() => expect(result.current).toMatchObject({ canUndo: false, canRedo: true }));
    await waitFor(() => expect(puts().at(-1)).toMatchObject({ path: "/schemas/s", body: { name: "one" } }));
    await settle();

    act(() => result.current.redo());
    await waitFor(() => expect(puts().at(-1)).toMatchObject({ body: { name: "two" } }));
    await waitFor(() => expect(result.current).toMatchObject({ canUndo: true, canRedo: false }));
  });

  it("ignores updates that only bump the version", async () => {
    const { result, show } = await open();
    await show(v("one", 2));
    expect(result.current.canUndo).toBe(false);
  });

  it("does nothing when there is nothing to undo", async () => {
    const { result, puts } = await open();
    act(() => { result.current.undo(); result.current.redo(); });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(puts()).toEqual([]);
  });
});
