import { Injectable } from '@nestjs/common';
import { CryptoService } from '../../common/security/crypto.service';
import { resolvePublicAddress } from './ssrf-guard';
import { PostgresDriver } from './postgres.driver';
import { MysqlDriver } from './mysql.driver';
import type { IDbDriver, DriverConfig } from './db-driver.interface';
import type { DbConnection } from '../../database/schema/connections';

@Injectable()
export class DbDriverFactory {
  constructor(private readonly crypto: CryptoService) {}

  async createFromConnection(connection: DbConnection): Promise<IDbDriver> {
    const password = this.crypto.decrypt(connection.passwordEncrypted);
    return this.createFromConfig(connection.dialect, {
      host: connection.host,
      port: connection.port,
      database: connection.database,
      username: connection.username,
      password,
      ssl: connection.ssl,
      sslAllowSelfSigned: connection.sslAllowSelfSigned,
    });
  }

  async createFromConfig(
    dialect: 'postgresql' | 'mysql',
    config: Omit<DriverConfig, 'address'>,
  ): Promise<IDbDriver> {
    // Resolve once, check, and pin: the driver dials this address
    const address = await resolvePublicAddress(config.host);
    const pinned: DriverConfig = { ...config, address };

    switch (dialect) {
      case 'postgresql':
        return new PostgresDriver(pinned);
      case 'mysql':
        return new MysqlDriver(pinned);
    }
  }
}
