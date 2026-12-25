import type { DataType } from '@relatrix/contracts';
import type { DrizzleService } from '../../database/drizzle.service';
import { SchemasService } from './schemas.service';

/** Validates orders.user_id → users.id with the given column types, without a database. */
async function validate(foreignKey: DataType, key: DataType) {
  const service = new SchemasService({} as DrizzleService);
  const table = (name: string, columns: object[]) => ({ id: name, name, displayName: name, columns });
  jest.spyOn(service as any, 'assertOwnership').mockResolvedValue(undefined);
  jest.spyOn(service as any, 'buildFullSchema').mockResolvedValue({
    tables: [
      table('users', [{ id: 'u', name: 'id', dataType: key, isPrimaryKey: true }]),
      table('orders', [
        { id: 'o', name: 'id', dataType: 'UUID', isPrimaryKey: true },
        { id: 'fk', name: 'user_id', dataType: foreignKey, isPrimaryKey: false },
      ]),
    ],
    relationships: [{
      id: 'r', sourceTableId: 'orders', sourceColumnId: 'fk', targetTableId: 'users', targetColumnId: 'u',
      relationshipType: 'ONE_TO_MANY', minCardinality: 0, maxCardinality: 5,
    }],
  });
  return service.validate('schema', 'user');
}

describe('SchemasService.validate, foreign key types', () => {
  it('accepts an INTEGER that references a SERIAL key', async () => {
    await expect(validate('INTEGER', 'SERIAL')).resolves.toEqual({ valid: true, issues: [] });
  });

  it.each<[DataType, DataType]>([['SERIAL', 'INTEGER'], ['UUID', 'SERIAL']])('rejects %s → %s', async (foreignKey, key) => {
    const { valid, issues } = await validate(foreignKey, key);
    expect(valid).toBe(false);
    expect(issues.map((i) => i.code)).toEqual(['FK_TYPE_MISMATCH']);
  });
});
