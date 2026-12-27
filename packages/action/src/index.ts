import { run } from './run';

void run(process.env, (line) => console.log(line)).then((code) => {
  process.exitCode = code;
});
