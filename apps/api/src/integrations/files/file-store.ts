import { createReadStream } from 'fs';
import { copyFile, mkdir, open, rename, rm, stat } from 'fs/promises';
import { dirname, join, resolve } from 'path';
import type { Readable } from 'stream';
import { DeleteObjectCommand, GetObjectCommand, NoSuchKey, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { Env } from '../../config/env';

/**
 * Files that are too large for a database row. Keys are made by Relatrix, from
 * IDs, never from what a user typed.
 */
export abstract class FileStore {
  /** Keeps a copy of a file on this computer. */
  abstract put(key: string, path: string): Promise<void>;
  /** Null when there is no such file. */
  abstract read(key: string): Promise<Readable | null>;
  /** Does nothing when there is no such file. */
  abstract delete(key: string): Promise<void>;
}

export class FolderStore extends FileStore {
  private readonly folder: string;

  constructor(folder: string) {
    super();
    this.folder = resolve(folder);
  }

  async put(key: string, path: string): Promise<void> {
    const target = this.pathOf(key);
    await mkdir(dirname(target), { recursive: true });
    // Under another name first, so that a half-written file is never read
    await copyFile(path, `${target}.part`);
    await rename(`${target}.part`, target);
  }

  async read(key: string): Promise<Readable | null> {
    try {
      // Opened here, so that a missing file is known before the answer starts
      return (await open(this.pathOf(key))).createReadStream();
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.pathOf(key), { force: true });
  }

  private pathOf(key: string): string {
    return join(this.folder, key);
  }
}

/** Amazon S3, or a service that works the same way, such as Cloudflare R2 or MinIO. */
export class S3Store extends FileStore {
  constructor(
    private readonly bucket: string,
    private readonly client: S3Client,
  ) {
    super();
  }

  async put(key: string, path: string): Promise<void> {
    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: createReadStream(path),
      ContentLength: (await stat(path)).size,
    }));
  }

  async read(key: string): Promise<Readable | null> {
    try {
      return (await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }))).Body as Readable;
    } catch (err) {
      if (err instanceof NoSuchKey) return null;
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

export function createFileStore(env: Pick<Env, 'FILES_DIR' | 'S3_BUCKET' | 'S3_ENDPOINT' | 'S3_REGION' | 'S3_ACCESS_KEY_ID' | 'S3_SECRET_ACCESS_KEY'>): FileStore {
  if (!env.S3_BUCKET) return new FolderStore(env.FILES_DIR);
  return new S3Store(env.S3_BUCKET, new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    // Services other than Amazon's don't all have a host name for each bucket
    forcePathStyle: !!env.S3_ENDPOINT,
    // ... nor the checksums that the SDK adds by itself
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    // Without them, the SDK uses the role of the machine it runs on
    ...(env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY && {
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    }),
  }));
}
