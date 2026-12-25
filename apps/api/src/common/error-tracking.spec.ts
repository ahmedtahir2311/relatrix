import * as Sentry from '@sentry/nestjs';
import type { ErrorEvent } from '@sentry/nestjs';
import { COLLECT_NOTHING, ExpectedError, initErrorTracking, reportError, scrubEvent } from './error-tracking';

jest.mock('@sentry/nestjs', () => ({ init: jest.fn(), captureException: jest.fn() }));
beforeEach(() => jest.clearAllMocks());

describe('error tracking', () => {
  it('stays off without a DSN', () => {
    initErrorTracking({ environment: 'development' });
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('starts with nothing private collected', () => {
    initErrorTracking({ dsn: 'https://k@o1.ingest.sentry.io/1', environment: 'production' });
    expect(Sentry.init).toHaveBeenCalledWith(expect.objectContaining({
      environment: 'production', dataCollection: COLLECT_NOTHING, beforeSend: scrubEvent,
    }));
    expect(COLLECT_NOTHING).toMatchObject({ httpBodies: [], stackFrameVariables: false, databaseQueryData: false, userInfo: false });
  });

  it('removes request data, the user and breadcrumbs', () => {
    const event = scrubEvent({
      type: undefined,
      request: { method: 'POST', url: '/api/x?token=s3cret', data: { password: 's3cret' }, headers: { authorization: 's3cret' }, cookies: { a: 's3cret' }, query_string: 's3cret' },
      user: { email: 's3cret' },
      breadcrumbs: [{ message: 's3cret' }],
      exception: { values: [{ type: 'Error', value: 'boom' }] },
    } as ErrorEvent);
    expect(JSON.stringify(event)).not.toContain('s3cret');
    expect(event).toMatchObject({ request: { method: 'POST', url: '/api/x' }, exception: { values: [{ value: 'boom' }] } });
  });

  it('reports errors, but not those of a user’s own database', () => {
    const bug = new Error('bug');
    reportError(bug);
    reportError(new ExpectedError('duplicate key "ada@example.com"'));
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
    expect(Sentry.captureException).toHaveBeenCalledWith(bug);
  });
});
