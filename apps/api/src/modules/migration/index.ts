// Public API of the migration module. Other modules import only from here.
export { MigrationModule } from './migration.module';
export { compareDesign } from './compare/compare';
export { snapshotOf, toDesign } from './compare/design';
