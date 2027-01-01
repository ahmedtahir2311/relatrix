import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { VERSION } from "@/lib/site";
import { EXAMPLES_IN_CODE, INSTALL, INSTALL_FROM_SOURCE, SEED_COMMAND } from "./package-data";

const root = path.resolve(__dirname, "../../../../../..");
const read = (file: string): string => readFileSync(path.join(root, file), "utf8");

describe("the examples of the package", () => {
  it.each(EXAMPLES_IN_CODE)("$name is in the written guide too, word for word", ({ text }) => {
    expect(read("docs/guides/using-the-package.md")).toContain(text);
  });

  it("is installed the same way everywhere", () => {
    const guide = read("docs/guides/using-the-package.md");
    for (const text of [INSTALL, INSTALL_FROM_SOURCE, SEED_COMMAND]) expect(guide).toContain(text);
    for (const text of [INSTALL, SEED_COMMAND]) expect(read("packages/cli/npm/README.md")).toContain(text);
    expect(INSTALL_FROM_SOURCE).toContain(`relatrix-${VERSION}.0.tgz`);
  });
});
