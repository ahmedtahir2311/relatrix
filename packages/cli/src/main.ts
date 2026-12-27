import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { CODE_FORMATS, DB_DIALECTS, type CodeFormat, type Recipe } from '@relatrix/contracts';
import { codeFiles, recipeDesign, recipeRows, recipeTables, runRecipe } from '@relatrix/engine';
import { connect as connectTo, dialectOf, type Database } from './database';
import { fill, isLocal, parseAddress, readRecipe } from './seed';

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
  code    Write the tables as models, or as a diagram in text
          --format <name>     prisma or drizzle, with every row in a seed file;
                              typeorm, sqlalchemy, django, laravel, dbml or mermaid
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
      const sql = `${recipeTables(recipe, dialect, 'safe')}\n\n${[...recipeRows(runRecipe(recipe), dialect)].join('')}\n`;
      if (values.out) write(values.out, sql, io);
      else io.out(sql);
      return 0;
    }
    default: {
      const format: CodeFormat = oneOf(values.format, CODE_FORMATS, '--format');
      const dialect = oneOf(values.dialect, DB_DIALECTS, '--dialect');
      const files = codeFiles(format, recipeDesign(recipe), dialect, format === 'prisma' || format === 'drizzle' ? runRecipe(recipe) : undefined);
      for (const f of files) write(join(values.out ?? '.', f.name), f.content, io);
      return 0;
    }
  }
}

async function seed(recipe: Recipe, url: URL, options: { replace: boolean; yes: boolean }, io: Io): Promise<number> {
  if (options.replace && !options.yes && !isLocal(url)) {
    throw new Error(`--replace deletes tables on ${url.hostname}. Add --yes if that is what you want.`);
  }
  const rows = await fill(recipe, url, options.replace, io.connect);
  for (const [table, made] of Object.entries(rows)) io.out(`${String(made.length).padStart(7)}  ${table}`);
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

function addressOf(option: string | undefined, io: Io): URL {
  const address = option ?? io.env.DATABASE_URL;
  if (!address) throw new Error('Which database? Give --url, or set DATABASE_URL.');
  return parseAddress(address);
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

