// Just enough TypeScript to read tables written in Drizzle: constants whose
// values are calls, objects, lists and strings. Nothing is ever run. Anything
// else in the file is stepped over.

export type Expression =
  | { kind: "string" | "number" | "sql" | "other"; text: string }
  | { kind: "name"; text: string }
  | { kind: "member"; of: Expression; name: string }
  | { kind: "call"; of: Expression; args: Expression[] }
  | { kind: "object"; entries: Array<{ key: string; value: Expression } | { spread: Expression }> }
  | { kind: "list"; items: Expression[] }
  | { kind: "function"; returns: Expression };

interface Token {
  kind: "name" | "string" | "template" | "number" | "symbol";
  text: string;
  start: number;
  end: number;
}

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r" };
const unescape = (text: string): string => text.replace(/\\([\s\S])/g, (_, c: string) => ESCAPES[c] ?? c);

function tokenise(source: string): Token[] {
  const tokens: Token[] = [];
  const patterns: Array<[Token["kind"] | null, RegExp]> = [
    [null, /\s+|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y],
    ["string", /"(?:[^"\\\n]|\\[\s\S])*"|'(?:[^'\\\n]|\\[\s\S])*'/y],
    ["template", /`(?:[^`\\]|\\[\s\S])*`/y],
    ["name", /[\p{L}_$][\p{L}\p{N}_$]*/uy],
    ["number", /\d[\d_]*(?:\.\d+)?n?/y],
    ["symbol", /=>|\.\.\.|[\s\S]/uy],
  ];
  for (let at = 0; at < source.length; ) {
    for (const [kind, pattern] of patterns) {
      pattern.lastIndex = at;
      const found = pattern.exec(source)?.[0];
      if (!found) continue;
      if (kind) tokens.push({ kind, text: kind === "string" ? unescape(found.slice(1, -1)) : found, start: at, end: at + found.length });
      at += found.length;
      break;
    }
  }
  return tokens;
}

class Parser {
  at = 0;
  constructor(private readonly source: string, readonly tokens: Token[]) {}

  is(text: string, ahead = 0): boolean {
    const t = this.tokens[this.at + ahead];
    return t !== undefined && t.kind !== "string" && t.text === text;
  }

  take(text: string): boolean {
    if (!this.is(text)) return false;
    this.at++;
    return true;
  }

  /** Steps over a bracket and all that is in it. */
  skip(open: string, close: string): void {
    let depth = 0;
    do {
      if (this.is(open)) depth++;
      else if (this.is(close)) depth--;
      this.at++;
    } while (depth > 0 && this.at < this.tokens.length);
  }

  expression(): Expression {
    const start = this.at;
    let value = this.primary();
    for (;;) {
      if (this.is(".") || (this.is("?") && this.is(".", 1))) {
        this.at += this.is("?") ? 2 : 1;
        value = { kind: "member", of: value, name: this.tokens[this.at++]?.text ?? "" };
      } else if (this.is("(")) value = { kind: "call", of: value, args: this.items("(", ")") };
      else if (this.is("!")) this.at++;
      // .$type<...>() and the like
      else if (this.is("<") && (value.kind === "member" || value.kind === "name")) this.skip("<", ">");
      else break;
    }
    while (this.take("as") || this.take("satisfies")) this.toEnd();
    // Sums, conditions: nothing a table is described with
    if (!this.atEnd()) {
      this.toEnd();
      const from = this.tokens[start].start;
      return { kind: "other", text: this.source.slice(from, this.tokens[this.at - 1].end) };
    }
    return value;
  }

  private atEnd(): boolean {
    const t = this.tokens[this.at];
    if (!t || (t.kind === "symbol" && ",)]};".includes(t.text))) return true;
    // A statement can end with its line
    return t.kind === "name" && this.at > 0 && this.source.slice(this.tokens[this.at - 1].end, t.start).includes("\n") && !["as", "satisfies"].includes(t.text);
  }

  private toEnd(): void {
    while (!this.atEnd()) {
      if (this.is("(")) this.skip("(", ")");
      else if (this.is("[")) this.skip("[", "]");
      else if (this.is("{")) this.skip("{", "}");
      else this.at++;
    }
  }

  private items(open: string, close: string): Expression[] {
    const items: Expression[] = [];
    this.take(open);
    while (this.at < this.tokens.length && !this.take(close)) {
      const before = this.at;
      this.take("...");
      items.push(this.expression());
      this.take(",");
      if (this.at === before) this.at++;
    }
    return items;
  }

  /** Whether a function starts here, and the place of its arrow. */
  private arrow(): number | null {
    if (this.tokens[this.at]?.kind === "name" && this.is("=>", 1)) return this.at + 1;
    if (!this.is("(")) return null;
    const from = this.at;
    this.skip("(", ")");
    let at = this.at;
    this.at = from;
    // (): AnyPgColumn => ...
    if (this.tokens[at]?.text === ":") {
      for (at++; at < this.tokens.length && this.tokens[at].text !== "=>" && !",;{".includes(this.tokens[at].text); at++);
    }
    return this.tokens[at]?.text === "=>" ? at : null;
  }

  private primary(): Expression {
    const arrow = this.arrow();
    if (arrow !== null) {
      this.at = arrow + 1;
      if (!this.is("{")) return { kind: "function", returns: this.expression() };
      const from = this.at;
      this.skip("{", "}");
      const end = this.at;
      let returns: Expression = { kind: "other", text: "" };
      for (this.at = from; this.at < end; this.at++) {
        if (!this.take("return")) continue;
        returns = this.expression();
        break;
      }
      this.at = end;
      return { kind: "function", returns };
    }
    if (this.is("[")) return { kind: "list", items: this.items("[", "]") };
    if (this.is("{")) return this.object();
    if (this.take("(")) {
      const inner = this.expression();
      while (this.at < this.tokens.length && !this.take(")")) this.at++;
      return inner;
    }
    const t = this.tokens[this.at];
    if (!t || (t.kind === "symbol" && ",)]};".includes(t.text))) return { kind: "other", text: "" };
    this.at++;
    if (t.text === "-" && this.tokens[this.at]?.kind === "number") return { kind: "number", text: `-${numberText(this.tokens[this.at++].text)}` };
    if (t.kind === "string") return { kind: "string", text: t.text };
    if (t.kind === "number") return { kind: "number", text: numberText(t.text) };
    if (t.kind === "template") return { kind: t.text.includes("${") ? "other" : "string", text: unescape(t.text.slice(1, -1)) };
    if (t.kind === "name") {
      const next = this.tokens[this.at];
      // sql`...`, also as sql<string>`...`
      if (t.text === "sql") {
        const back = this.at;
        if (this.is("<")) this.skip("<", ">");
        const template = this.tokens[this.at];
        if (template?.kind === "template") {
          this.at++;
          return { kind: template.text.includes("${") ? "other" : "sql", text: unescape(template.text.slice(1, -1)) };
        }
        this.at = back;
      }
      if (t.text === "new" && next?.kind === "name") return this.primary();
      return { kind: "name", text: t.text };
    }
    return { kind: "other", text: t.text };
  }

  private object(): Expression {
    const entries: Array<{ key: string; value: Expression } | { spread: Expression }> = [];
    this.take("{");
    while (this.at < this.tokens.length && !this.take("}")) {
      const before = this.at;
      if (this.take("...")) entries.push({ spread: this.expression() });
      else {
        const key = this.tokens[this.at++].text;
        entries.push({ key, value: this.take(":") ? this.expression() : { kind: "name", text: key } });
      }
      this.take(",");
      if (this.at === before) this.at++;
    }
    return { kind: "object", entries };
  }
}

const numberText = (text: string): string => text.replace(/[_n]/g, "");

/** The constants at the top of a file, with their values. */
export function readConstants(source: string): Map<string, Expression> {
  const constants = new Map<string, Expression>();
  const parser = new Parser(source, tokenise(source));
  while (parser.at < parser.tokens.length) {
    if (!parser.take("const")) {
      if (parser.is("{")) parser.skip("{", "}");
      else parser.at++;
      continue;
    }
    const name = parser.tokens[parser.at++];
    if (parser.take(":")) while (parser.at < parser.tokens.length && !parser.is("=") && !parser.is(";")) parser.at++;
    if (name?.kind === "name" && parser.take("=")) constants.set(name.text, parser.expression());
  }
  return constants;
}
