import { strFromU8, unzipSync } from 'fflate';
import { exportFileName, zipCsv } from './csv-zip';

describe('zipCsv', () => {
  it('holds a file for each table, text intact, and is the same every time', () => {
    const tables = { users: 'id,name\n1,Zoë', orders: 'id\n1' };
    const files = unzipSync(zipCsv(tables));
    expect(Object.fromEntries(Object.entries(files).map(([name, data]) => [name, strFromU8(data)]))).toEqual({ 'users.csv': tables.users, 'orders.csv': tables.orders });
    expect(zipCsv(tables).equals(zipCsv(tables))).toBe(true);
  });

  it('gives old jobs the name of what they download', () => {
    expect([exportFileName('shop.csv'), exportFileName('shop.sql')]).toEqual(['shop.zip', 'shop.sql']);
  });
});
