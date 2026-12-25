// Imported first in main.ts: Sentry has to start before the modules it watches load
import { initErrorTracking } from './common/error-tracking';
import { env } from './config/env';

initErrorTracking({ dsn: env.SENTRY_DSN, environment: env.NODE_ENV });
