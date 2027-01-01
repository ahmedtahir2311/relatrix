import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { reportError } from '../error-tracking';
import { GlobalExceptionFilter } from './global-exception.filter';

jest.mock('../error-tracking', () => ({ reportError: jest.fn(), reportToUser: jest.fn() }));

function run(exception: unknown) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method: 'GET', url: '/api/x' }),
    }),
  } as unknown as ArgumentsHost;
  new GlobalExceptionFilter().catch(exception, host);
  return { status: status.mock.calls[0][0], body: json.mock.calls[0][0] };
}

describe('GlobalExceptionFilter', () => {
  let logged: jest.SpyInstance;
  beforeEach(() => {
    jest.mocked(reportError).mockClear();
    logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => logged.mockRestore());

  it.each([
    [new BadRequestException('m'), 400, 'BAD_REQUEST'],
    [new UnauthorizedException('m'), 401, 'UNAUTHORIZED'],
    [new ForbiddenException('m'), 403, 'FORBIDDEN'],
    [new NotFoundException('m'), 404, 'NOT_FOUND'],
    [new ConflictException('m'), 409, 'CONFLICT'],
    [new HttpException('m', 422), 422, 'VALIDATION_ERROR'],
    [new HttpException('m', 429), 429, 'TOO_MANY_REQUESTS'],
    [new HttpException('m', 500), 500, 'INTERNAL_SERVER_ERROR'],
    [new HttpException('m', 418), 418, 'HTTP_ERROR'],
  ])('%s → %i %s', (exception, status, code) => {
    const result = run(exception);
    expect(result.status).toBe(status);
    expect(result.body).toMatchObject({ success: false, error: { code, message: 'm' } });
  });

  it('keeps the code and details an exception carries', () => {
    const details = { email: ['Enter a valid email address'] };
    const { body } = run(new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Validation failed', details }));
    expect(body).toEqual({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Validation failed', details } });
  });

  it('joins a list of messages', () => {
    expect(run(new BadRequestException(['a', 'b'])).body.error.message).toBe('a; b');
  });

  it('falls back to the exception message when the response has none', () => {
    const { body } = run(new HttpException({ code: 'X' }, 400));
    expect(body.error).toMatchObject({ code: 'X', message: 'Http Exception' });
  });

  it.each([new Error('password=hunter2 at db.internal'), 'a thrown string', undefined, null])(
    'hides what an unexpected error says (%p) and logs it',
    (exception) => {
      const { status, body } = run(exception);
      expect(status).toBe(500);
      expect(body).toEqual({
        success: false,
        error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred' },
      });
      expect(logged).toHaveBeenCalledTimes(1);
      expect(reportError).toHaveBeenCalledWith(exception);
    },
  );

  it('does not log or report client errors', () => {
    run(new NotFoundException('m'));
    expect(logged).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
  });
});
