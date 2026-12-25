import type { DataType } from './common';

/**
 * The fake data providers a user can pick for a column, by its type. Each is
 * a `module.method` of Faker; the API's tests check that every one gives a
 * value its type can store.
 */
export const FAKER_PROVIDERS_BY_TYPE: Record<DataType, readonly string[]> = {
  VARCHAR: [
    'person.fullName',
    'person.firstName',
    'person.lastName',
    'internet.email',
    'internet.url',
    'location.streetAddress',
    'location.city',
    'company.name',
    'phone.number',
    'lorem.word',
  ],
  TEXT: ['lorem.paragraph', 'lorem.paragraphs', 'company.catchPhrase'],
  INTEGER: ['number.int'],
  BIGINT: ['number.int'],
  DECIMAL: ['finance.amount', 'number.float'],
  BOOLEAN: ['datatype.boolean'],
  TIMESTAMP: ['date.recent', 'date.past', 'date.future'],
  DATE: ['date.birthdate', 'date.recent'],
  UUID: ['string.uuid'],
  SERIAL: [],
  JSON: [],
};
