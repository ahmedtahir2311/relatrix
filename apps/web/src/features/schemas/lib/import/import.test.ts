import { describe, expect, it } from "vitest";
import { codeFiles, type Design } from "@relatrix/engine";
import { SCHEMA_TEMPLATES, applyDdl, buildTemplate, createSchemaSchema, type SchemaTemplate } from "@relatrix/contracts";
import { schema } from "@/test/fixtures";
import { designFromFiles } from ".";

/** The design as one line for each table, column and link. */
function outline({ design }: ReturnType<typeof designFromFiles>): string[] {
  const { tables, relationships } = createSchemaSchema.parse({ name: "x", design }).design!;
  const nameOf = (tableId: string, columnId: string): string => {
    const t = tables.find((x) => x.id === tableId)!;
    return `${t.name}.${t.columns.find((c) => c.id === columnId)!.name}`;
  };
  return [
    ...tables.flatMap((t) => [t.name, ...t.columns.map((c) => ["", c.name, c.dataType, c.isPrimaryKey && "PK", c.isNullable && "null", c.isUnique && "unique", c.defaultValue && `= ${c.defaultValue}`, c.fakerProvider].filter((x) => x !== false && x !== null && x !== undefined).join(" "))]),
    ...relationships.map((r) => `${nameOf(r.sourceTableId, r.sourceColumnId)} > ${nameOf(r.targetTableId, r.targetColumnId)} ${r.onDelete}`),
  ];
}

const awkward = applyDdl(schema(), `
  CREATE TABLE customers (id SERIAL PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE, best_product UUID, note TEXT DEFAULT 'it''s // "new"', born DATE, seen TIMESTAMP DEFAULT now());
  CREATE TABLE products (id UUID PRIMARY KEY, price DECIMAL(10,2) NOT NULL DEFAULT 9.99, extra JSON, views BIGINT DEFAULT 0, on_sale BOOLEAN NOT NULL DEFAULT false, code TEXT DEFAULT upper('a,b'));
  CREATE TABLE orders (id SERIAL PRIMARY KEY, buyer INTEGER NOT NULL REFERENCES customers ON DELETE RESTRICT, gift_to INTEGER REFERENCES customers ON DELETE SET NULL);
  CREATE TABLE order_items (order_id INTEGER REFERENCES orders ON DELETE CASCADE, product_id UUID REFERENCES products, amount INTEGER NOT NULL DEFAULT -1, PRIMARY KEY (order_id, product_id));
  CREATE TABLE categories (id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES categories);
  CREATE TABLE profiles (customer_id INTEGER PRIMARY KEY REFERENCES customers ON DELETE CASCADE);
  ALTER TABLE customers ADD FOREIGN KEY (best_product) REFERENCES products (id);
`).schema;

/** The same whatever order the links are in, and with or without MySQL's brackets around an expression. */
const sorted = (read: { design: ReturnType<typeof designFromFiles>["design"] }): string[] => outline({ ...read, name: "", notes: [] }).map((l) => l.replace("(upper('a,b'))", "upper('a,b')")).sort();

/** Each link as its two columns, in order of name. */
const linksIn = ({ tables, relationships }: Design): string[] => {
  const columns = new Map(tables.flatMap((t) => t.columns.map((c) => [c.id, `${t.name}.${c.name}`])));
  return relationships.map((r) => `${columns.get(r.sourceColumnId)} > ${columns.get(r.targetColumnId)} ${r.onDelete}`).sort();
};

const designs: Array<[string, Design]> = [
  ...(Object.keys(SCHEMA_TEMPLATES) as SchemaTemplate[]).map((id): [string, Design] => [id, buildTemplate(id) as Design]),
];

describe.each(["prisma", "drizzle"] as const)("what Relatrix writes for %s", (format) => {
  it.each(designs)("reads back the same: %s", (_, design) => {
    for (const dialect of ["postgresql", "mysql"] as const) {
      const [file] = codeFiles(format, design, dialect);
      const read = designFromFiles([{ name: file.name, text: file.content }]);
      expect(read.notes).toEqual([]);
      expect(read.design.relationships).toHaveLength(design.relationships.length);
      // A link to a table further down is read later, which changes its number and its place in the list
      const plain = (text: string): string[] => text.replace(/"link\d+"/g, '"link"').split("\n").sort();
      expect(plain(codeFiles(format, read.design as Design, dialect)[0].content)).toEqual(plain(file.content));
      expect(linksIn(read.design as Design)).toEqual(linksIn(design));
    }
  });

  it("reads back an awkward design", () => {
    for (const dialect of ["postgresql", "mysql"] as const) {
      const [file] = codeFiles(format, awkward, dialect);
      const read = designFromFiles([{ name: file.name, text: file.content }]);
      expect(read.notes).toEqual([]);
      expect(sorted(read)).toEqual(sorted({ design: awkward }));
    }
  });
});

describe("a Prisma schema as people write them", () => {
  const text = `
    // This is your Prisma schema file { not a block }
    generator client { provider = "prisma-client-js" }
    datasource db {
      provider = "postgresql"
      url      = env("DATABASE_URL") // postgresql://...
    }

    enum Role {
      USER
      ADMIN @map("admin")
      @@map("roles")
    }

    /// A person
    model User {
      id        String   @id @default(cuid())
      email     String   @unique
      role      Role     @default(ADMIN)
      tags      String[]
      createdAt DateTime @default(now()) @map("created_at")
      updatedAt DateTime @updatedAt
      posts     Post[]   @relation("author")
      reviewed  Post[]   @relation("reviewer")
      @@map("users")
    }

    model Post {
      id         Int     @id @default(autoincrement())
      title      String  @default("a // b") @db.VarChar(200)
      author     User    @relation("author", fields: [authorId], references: [id], onDelete: Cascade)
      authorId   String
      reviewer   User?   @relation("reviewer", fields: [reviewerId], references: [id])
      reviewerId String?
      tags       Tag[]
      rating     Float?
      file       Bytes?
      @@index([authorId, title(sort: Desc)])
      @@unique([authorId, title])
    }
    model Tag { 
      id    Int @id
      posts Post[]
    }
    view Stats {
      id Int @unique
    }`;

  it("becomes tables, links and values to pick from", () => {
    expect(outline(designFromFiles([{ name: "schema.prisma", text }]))).toEqual([
      "users", " id TEXT PK", " email TEXT unique", " role VARCHAR = 'admin' list:USER,admin", " tags TEXT", " created_at TIMESTAMP = now()", " updatedAt TIMESTAMP",
      "Post", " id SERIAL PK", " title VARCHAR = 'a // b'", " authorId TEXT", " reviewerId TEXT null", " rating DECIMAL null", " file TEXT null",
      "Tag", " id INTEGER PK",
      "_PostToTag", " A INTEGER PK", " B INTEGER PK",
      "Post.authorId > users.id CASCADE", "Post.reviewerId > users.id SET_NULL", "_PostToTag.A > Post.id CASCADE", "_PostToTag.B > Tag.id CASCADE",
    ]);
  });

  it("says what is different", () => {
    expect(designFromFiles([{ name: "schema.prisma", text }]).notes).toEqual([
      "Left out: users.tags: the type String[], so the column became TEXT",
      "Left out: Post.file: the type Bytes, so the column became TEXT",
      "Left out: Post: the index on authorId, title",
      "Left out: Post: @@unique([authorId, title]), as only one column on its own can be unique",
      "A view is not a table, skipped: view Stats",
    ]);
  });
});

describe("Drizzle tables as people write them", () => {
  const users = `
    import { sql, relations } from "drizzle-orm";
    import { pgTable, pgEnum, uuid, text, timestamp, index } from "drizzle-orm/pg-core";
    export const roleEnum = pgEnum("role", ["user", "admin"]);
    const timestamps = {
      createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
      updatedAt: timestamp({ mode: "date" }).$onUpdate(() => new Date()),
    };
    export const users = pgTable("users", {
      id: uuid("id").defaultRandom().primaryKey(),
      role: roleEnum("role").default("user").notNull(),
      settings: jsonb("settings").$type<{ theme: "dark" | "light"; sizes: Array<number> }>().default({ theme: "dark" }),
      plan: text("plan", { enum: ["free", "pro"] }),
      ...timestamps,
    }, (table) => [index("role_idx").on(table.role)]);
    export const usersRelations = relations(users, ({ many }) => ({ posts: many(posts) }));
    export type User = typeof users.$inferSelect;
    export function helper(a: number) { const x = pgTable("not_this", {}); return a > 1 ? x : null }`;
  const posts = `
    export const posts = pgTable(
      'posts',
      (t) => ({
        id: t.integer().primaryKey().generatedAlwaysAsIdentity(),
        slug: t.varchar({ length: 256 }).notNull(),
        authorId: t.uuid("author_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
        score: t.integer().default(-5),
        total: t.numeric().default(sql\`round(1.5)\`),
        labels: t.text().array(),
      }),
      (t) => ({ slugIdx: uniqueIndex("slug_idx").on(t.slug), both: unique().on(t.slug, t.score) }),
    );
    export const views = pgTable("views", { post: integer().notNull(), user: uuid().notNull() }, (t) => [
      primaryKey({ columns: [t.post, t.user] }),
      foreignKey({ columns: [t.post], foreignColumns: [posts.id] }).onDelete("cascade"),
    ]);`;

  it("becomes tables, over several files in any order", () => {
    const read = designFromFiles([{ name: "posts.ts", text: posts }, { name: "users.ts", text: users }]);
    expect(outline(read)).toEqual([
      "posts", " id SERIAL PK", " slug VARCHAR unique", " author_id UUID null", " score INTEGER null = -5", " total DECIMAL null = round(1.5)", " labels TEXT null",
      "views", " post INTEGER PK", " user UUID PK",
      "users", " id UUID PK", " role VARCHAR = 'user' list:user,admin", " settings JSON null", " plan TEXT null list:free,pro", " created_at TIMESTAMP = now()", " updatedAt TIMESTAMP null",
      "views.post > posts.id CASCADE", "posts.author_id > users.id SET_NULL",
    ]);
    expect(read.notes).toEqual([
      "Left out: posts.labels: the type text[], so the column became TEXT",
      "Left out: posts: unique on slug, score, as only one column on its own can be unique",
      "Left out: users.settings: its default",
      "Left out: users: the index on role",
    ]);
  });
});

describe("a SQL file", () => {
  it("leaves the rows and settings of a dump out, and counts them", () => {
    const text = "SET statement_timeout = 0;\nCREATE TABLE public.a (id integer NOT NULL);\nCOPY public.a (id) FROM stdin;\n1\tit's (broken\n\\.\nALTER TABLE ONLY public.a ADD CONSTRAINT a_pkey PRIMARY KEY (id);\nCREATE INDEX i ON a (id);";
    const read = designFromFiles([{ name: "my shop-2.sql", text }]);
    expect(outline(read)).toEqual(["a", " id INTEGER PK"]);
    expect(read.notes).toEqual(["Left out: 2 SQL statements that no table is made with"]);
    expect(read.name).toBe("my_shop_2");
  });
});

describe("any other file", () => {
  it.each([["empty.ts", ""], ["photo.png", "\u0000\u0001{{((["], ["a.prisma", 'model A { id Int @id @default("'], ["b.ts", "const a = pgTable('a', { id: uuid('id'"], ["c.sql", "CREATE TABLE ("], ["d.ts", "const x = ".repeat(3000)]])("%s neither fails nor hangs", (name, text) => {
    expect(() => designFromFiles([{ name, text }])).not.toThrow();
  });
});
