import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { createServer, type Server } from 'http';
import type { AddressInfo } from 'net';
import { tmpdir } from 'os';
import { join } from 'path';
import { buffer, text } from 'stream/consumers';
import { FolderStore, S3Store, createFileStore, type FileStore } from './file-store';

const settings = { FILES_DIR: '', S3_REGION: 'auto', S3_BUCKET: undefined, S3_ENDPOINT: undefined, S3_ACCESS_KEY_ID: undefined, S3_SECRET_ACCESS_KEY: undefined };

/** As much of S3 as is used here. */
function fakeS3(files: Map<string, Buffer>, seen: string[]): Server {
  return createServer(async (req, res) => {
    const key = req.url!.split('?')[0];
    seen.push(`${req.method} ${key} ${req.headers.authorization?.includes('Credential=id/') ? 'signed' : 'unsigned'}`);
    if (req.method === 'PUT') files.set(key, await buffer(req));
    if (req.method === 'DELETE') files.delete(key);
    if (req.method !== 'GET') return void res.writeHead(req.method === 'PUT' ? 200 : 204).end();
    const file = files.get(key);
    if (file) return void res.end(file);
    res.writeHead(404, { 'Content-Type': 'application/xml' }).end('<Error><Code>NoSuchKey</Code><Message>gone</Message></Error>');
  });
}

describe('file stores', () => {
  let folder: string;
  let server: Server;
  const [files, seen] = [new Map<string, Buffer>(), [] as string[]];
  const stores: Record<string, () => FileStore> = {
    folder: () => createFileStore({ ...settings, FILES_DIR: join(folder, 'kept') }),
    bucket: () => createFileStore({
      ...settings, S3_BUCKET: 'exports', S3_ENDPOINT: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, S3_ACCESS_KEY_ID: 'id', S3_SECRET_ACCESS_KEY: 'secret',
    }),
  };
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), 'files-'));
    server = fakeS3(files, seen);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  });
  afterAll(async () => {
    rmSync(folder, { recursive: true });
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  it('uses the bucket when there is one', () => {
    expect(stores.folder()).toBeInstanceOf(FolderStore);
    expect(stores.bucket()).toBeInstanceOf(S3Store);
  });

  it.each(Object.keys(stores))('%s: keeps, replaces and deletes a file', async (kind) => {
    const store = stores[kind]();
    const source = join(folder, 'source');
    for (const content of ['Zoë', 'x'.repeat(300_000)]) {
      writeFileSync(source, content);
      await store.put('exports/a', source);
      expect(await text((await store.read('exports/a'))!)).toBe(content);
    }
    await store.delete('exports/a');
    expect(await store.read('exports/a')).toBeNull();
    await expect(store.delete('exports/a')).resolves.toBeUndefined();
  });

  it('folder: leaves no half-written files', () => expect(readdirSync(join(folder, 'kept/exports'))).toEqual([]));
  it('bucket: signs requests, with the bucket in the path', () => expect(seen[0]).toBe('PUT /exports/exports/a signed'));
});
