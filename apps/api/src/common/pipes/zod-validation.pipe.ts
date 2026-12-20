import { BadRequestException, PipeTransform } from '@nestjs/common';
import { z, type ZodType } from 'zod';

/**
 * Usage:
 *   @Body(new ZodValidationPipe(myZodSchema)) body: MyDto
 *   @Param('id', new ZodValidationPipe(z.uuid())) id: string
 */
export class ZodValidationPipe<T> implements PipeTransform {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: z.flattenError(result.error).fieldErrors,
      });
    }

    return result.data;
  }
}
