import { main } from '@relatrix/cli/main';

type Main = (args: string[]) => Promise<number>;

/** Runs the action. GitHub gives each input as INPUT_<NAME>. */
export async function run(env: Record<string, string | undefined>, log: (line: string) => void, command: Main = main): Promise<number> {
  const input = (name: string): string => (env[`INPUT_${name.toUpperCase()}`] ?? '').trim();
  const isOn = (name: string): boolean => {
    const value = input(name).toLowerCase();
    if (!['', 'true', 'false'].includes(value)) throw new Error(`${name} has to be true or false.`);
    return value === 'true';
  };
  const url = input('url') || env.DATABASE_URL;
  // It can hold a password, and a database may repeat it in an error
  if (url) for (const secret of [url, passwordOf(url)]) if (secret) log(`::add-mask::${escape(secret)}`);
  try {
    const recipe = input('recipe');
    if (!recipe) throw new Error('Set recipe to the path of your recipe file.');
    if (!url) throw new Error('Set url to the address of the database, or set DATABASE_URL.');
    const target = [recipe, '--url', url];
    const code = await command(['seed', ...target, ...(isOn('replace') ? ['--replace'] : []), ...(isOn('allow-remote') ? ['--yes'] : [])]);
    if (code !== 0) throw new Error('The database was not filled. The reason is above.');
    if (isOn('check') && (await command(['check', ...target])) !== 0) throw new Error("The recipe's answers do not match the database. See above.");
    return 0;
  } catch (err) {
    log(`::error title=Relatrix seed::${escape((err as Error).message)}`);
    return 1;
  }
}

function passwordOf(url: string): string {
  return URL.canParse(url) ? decodeURIComponent(new URL(url).password) : '';
}

/** A line break would end GitHub's command early. */
function escape(text: string): string {
  return text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}
