import { Module } from '@nestjs/common';
import { env } from '../../config/env';
import { FileStore, createFileStore } from './file-store';

@Module({
  providers: [{ provide: FileStore, useFactory: () => createFileStore(env) }],
  exports: [FileStore],
})
export class FilesModule {}
