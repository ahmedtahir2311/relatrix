import { strFromU8, unzipSync } from 'fflate';
import { csvZipPieces, exportFileName, zipCsv } from './csv-zip';

describe('zipCsv', () => {
  it('holds a file for each table, text intact, and is the same every time', () => {
    const tables = { users: 'id,name\n1,Zoë', orders: 'id\n1' };
    const files = unzipSync(zipCsv(tables));
    expect(Object.fromEntries(Object.entries(files).map(([name, data]) => [name, strFromU8(data)]))).toEqual({ 'users.csv': tables.users, 'orders.csv': tables.orders });
    expect(zipCsv(tables).equals(zipCsv(tables))).toBe(true);
  });

  it('packs the same in pieces', () => {
    const packed = Buffer.concat([...csvZipPieces([{ name: 'users', pieces: ['id,name', '\n1,Zoë', '\n2,Li'] }, { name: 'empty', pieces: ['id'] }])]);
    expect(Object.entries(unzipSync(packed)).map(([name, data]) => [name, strFromU8(data)])).toEqual([['users.csv', 'id,name\n1,Zoë\n2,Li'], ['empty.csv', 'id']]);
  });

  it('gives old jobs the name of what they download', () => {
    expect([exportFileName('shop.csv'), exportFileName('shop.sql')]).toEqual(['shop.zip', 'shop.sql']);
  });
});
