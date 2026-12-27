import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { CODE_FORMATS, DB_DIALECTS, recipeSchema, type CodeFormat, type Recipe } from '@relatrix/contracts';
import { drizzleFiles, prismaFiles, recipeDesign, recipeRows, recipeTables, runRecipe } from '@relatrix/engine';
import { z } from 'zod';
import { connect as connectTo, dialectOf, type Database } from './database';

const HELP = `relatrix <command> <recipe.json> [options]

  seed    Create the tables that are missing, and fill them
          --url <address>     default: $DATABASE_URL
          --replace           drop the recipe's tables first, with everything in them
          --yes               allow --replace on another computer
  check   Run the recipe's answer key against a database that was filled from it
          --url <address>
  sql     Write the tables and rows as one SQL file
          --dialect <name>    postgresql (default) or mysql
          --out <file>        default: print it
  code    Write types and a seed file
          --format <name>     prisma or drizzle
          --dialect <name>
          --out <folder>      default: this one

Get a recipe from the Generate panel in Relatrix. The same recipe gives the
same rows on every computer.`;

export interface Io {
  env: Record<string, string | undefined>;
  out: (text: string) => void;
  err: (text: string) => void;
  connect: (url: URL) => Promise<Database>;
}

const DEFAULT_IO: Io = { env: process.env, out: (t) => console.log(t), err: (t) => console.error(t), connect: connectTo };

/** Runs a command and returns the exit code. */
export async function main(args: string[], io: Io = DEFAULT_IO): Promise<number> {
  try {
    return await run(args, io);
  } catch (err) {
    io.err((err as Error).message || String(err));
    return 1;
  }
}

async function run(args: string[], io: Io): Promise<number> {
  const { positionals: [command, file], values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      url: { type: 'string' },
      replace: { type: 'boolean', default: false },
      yes: { type: 'boolean', default: false },
      dialect: { type: 'string', default: 'postgresql' },
      format: { type: 'string' },
      out: { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help || !command) {
    io.out(HELP);
    return values.help ? 0 : 1;
  }
  if (!['seed', 'check', 'sql', 'code'].includes(command)) throw new Error(`There is no command "${command}". See relatrix --help.`);
  if (!file) throw new Error('Which recipe? Give the path of the file.');
  const recipe = readRecipe(file);

  switch (command) {
    case 'seed':
      return seed(recipe, addressOf(values.url, io), values, io);
    case 'check':
      return check(recipe, addressOf(values.url, io), io);
    case 'sql': {
      const dialect = oneOf(values.dialect, DB_DIALECTS, '--dialect');
      const sql = `${recipeTables(recipe, dialect, 'safe')}\n\n${recipeRows(runRecipe(recipe), dialect)}\n`;
      if (values.out) write(values.out, sql, io);
      else io.out(sql);
      return 0;
    }
    default: {
      const format: CodeFormat = oneOf(values.format, CODE_FORMATS, '--format');
      const dialect = oneOf(values.dialect, DB_DIALECTS, '--dialect');
      const files = (format === 'prisma' ? prismaFiles : drizzleFiles)(recipeDesign(recipe), dialect, runRecipe(recipe));
      for (const f of files) write(join(values.out ?? '.', f.name), f.content, io);
      return 0;
    }
  }
}

async function seed(recipe: Recipe, url: URL, options: { replace: boolean; yes: boolean }, io: Io): Promise<number> {
  if (options.replace && !options.yes && !isLocal(url)) {
    throw new Error(`--replace deletes tables on ${url.hostname}. Add --yes if that is what you want.`);
  }
  const rows = runRecipe(recipe);
  const db = await io.connect(url);
  try {
    await db.run(recipeTables(recipe, db.dialect, options.replace ? 'replace' : 'safe'));
    await db.run(recipeRows(rows, db.dialect)).catch((err: Error) => {
      throw new Error(`${err.message}\nNo rows were added. If the tables were filled before, --replace starts over.`);
    });
  } finally {
    await db.close();
  }
  for (const t of rows.tables) io.out(`${String(rows.data.get(t.id)!.length).padStart(7)}  ${t.name}`);
  return 0;
}

async function check(recipe: Recipe, url: URL, io: Io): Promise<number> {
  const { answers } = runRecipe(recipe).report(dialectOf(url));
  if (answers.length === 0) {
    io.out('This recipe has no facts to check.');
    return 0;
  }
  const db = await io.connect(url);
  let wrong = 0;
  try {
    for (const answer of answers) {
      const found = await db.query(answer.sql);
      const isRight = JSON.stringify(found) === JSON.stringify(answer.rows);
      if (!isRight) wrong++;
      io.out(`${isRight ? 'ok   ' : 'WRONG'}  ${answer.question}`);
      if (!isRight) io.out(`       expected ${JSON.stringify(answer.rows)}\n       found    ${JSON.stringify(found)}`);
    }
  } finally {
    await db.close();
  }
  return wrong > 0 ? 1 : 0;
}

function readRecipe(file: string): Recipe {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`Can't read ${file}: ${(err as Error).message}`);
  }
  const result = recipeSchema.safeParse(json);
  if (!result.success) throw new Error(`${file} is not a recipe:\n${z.prettifyError(result.error)}`);
  return result.data;
}

function addressOf(option: string | undefined, io: Io): URL {
  const address = option ?? io.env.DATABASE_URL;
  if (!address) throw new Error('Which database? Give --url, or set DATABASE_URL.');
  // Without the address in the message: it can hold a password
  if (!URL.canParse(address)) throw new Error('The database address is not valid. It looks like postgresql://user:password@host:5432/name');
  const url = new URL(address);
  dialectOf(url);
  return url;
}

function isLocal(url: URL): boolean {
  return ['localhost', '127.0.0.1', '[::1]', ''].includes(url.hostname);
}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], option: string): T {
  if (!allowed.includes(value as T)) throw new Error(`${option} has to be ${allowed.join(' or ')}.`);
  return value as T;
}

function write(path: string, content: string, io: Io): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  io.out(`Wrote ${path}`);
}

