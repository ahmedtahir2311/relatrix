import { Pool } from 'pg';

jest.mock('pg', () => ({ Pool: jest.fn() }));
jest.mock('../config/env', () => ({ env: { NODE_ENV: 'production', DATABASE_URL: 'postgres://localhost/x' } }));

it('never touches the database of a production server', async () => {
  const exit = jest.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
  const printed = jest.spyOn(console, 'error').mockImplementation();
  await import('./seed');
  await new Promise(setImmediate);
  expect(exit).toHaveBeenCalledWith(1);
  expect(String(printed.mock.calls[0][1])).toContain('deletes every account');
  expect(Pool).not.toHaveBeenCalled();
});
