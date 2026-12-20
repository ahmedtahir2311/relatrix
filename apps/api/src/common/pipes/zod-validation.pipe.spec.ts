import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';
import { createColumnSchema, updateColumnSchema } from '../../modules/schemas/dto/column.dto';
import { updateTableSchema } from '../../modules/schemas/dto/table.dto';
import { updateRelationshipSchema } from '../../modules/schemas/dto/relationship.dto';
import { updateConnectionSchema } from '../../modules/connections/dto/update-connection.dto';
import { updateSchemaSchema } from '../../modules/schemas/dto/schema.dto';
import { startGenerationSchema } from '../../modules/generation/dto/start-generation.dto';

function validationError(fn: () => unknown): { code: string; message: string; details: unknown } {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(BadRequestException);
    return (err as BadRequestException).getResponse() as never;
  }
  throw new Error('expected the pipe to throw');
}

describe('ZodValidationPipe', () => {
  it('returns the parsed value, with defaults applied', () => {
    const pipe = new ZodValidationPipe(createColumnSchema);
    const tableId = randomUUID();

    expect(pipe.transform({ tableId, name: 'email' })).toEqual({
      tableId,
      name: 'email',
      dataType: 'TEXT',
      isPrimaryKey: false,
      isNullable: true,
      isUnique: false,
      isForeignKey: false,
      position: 0,
    });
  });

  it('throws VALIDATION_ERROR with per-field messages (the shape the web app reads)', () => {
    const pipe = new ZodValidationPipe(createColumnSchema);

    const body = validationError(() => pipe.transform({ tableId: 'not-a-uuid', name: '1bad' }));

    expect(body.code).toBe('VALIDATION_ERROR');
    expect(body.message).toBe('Validation failed');
    expect(body.details).toEqual({
      tableId: ['Invalid table ID'],
      name: ['Must be a valid SQL identifier'],
    });
  });

  it('reports refine errors on the path they name', () => {
    const pipe = new ZodValidationPipe(startGenerationSchema);

    const body = validationError(() =>
      pipe.transform({ schemaId: randomUUID(), exportFormat: 'DIRECT_SEED' }),
    );

    expect(body.details).toEqual({
      connectionId: ['connectionId is required when exportFormat is DIRECT_SEED'],
    });
  });

  it('rejects an empty schema update', () => {
    const pipe = new ZodValidationPipe(updateSchemaSchema);

    expect(validationError(() => pipe.transform({})).code).toBe('VALIDATION_ERROR');
  });

  it('accepts UUIDs from Postgres gen_random_uuid() and crypto.randomUUID()', () => {
    const pipe = new ZodValidationPipe(z.uuid());

    for (const id of [randomUUID(), '564fb3cd-6708-48cf-a7f9-3a88159e2aa1']) {
      expect(pipe.transform(id)).toBe(id);
    }
  });

  // Zod 4 applies .default() even inside optional fields. Update schemas must
  // not use defaults, or a PATCH that sends one field would silently reset
  // every other field to its default.
  it.each([
    ['column', updateColumnSchema, { name: 'renamed' }],
    ['table', updateTableSchema, { name: 'renamed' }],
    ['relationship', updateRelationshipSchema, { onDelete: 'CASCADE' }],
    ['connection', updateConnectionSchema, { name: 'renamed' }],
  ] as const)('PATCH %s returns only the fields that were sent', (_name, schema, input) => {
    const pipe = new ZodValidationPipe<unknown>(schema);

    expect(pipe.transform(input)).toEqual(input);
  });
});
