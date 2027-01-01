import { buildDesign, type Design, type ModuleText } from '../design-text';
import { randomUuid, type NewId } from '../ids';
import { CRM } from './crm';
import { ERP } from './erp';
import { SAAS } from './saas';
import { WMS } from './wms';

/** Ready-made designs a new schema can start from. `schemaName` is what one is called unless the user says otherwise. */
export const SCHEMA_TEMPLATES = {
  erp: { name: 'ERP', schemaName: 'erp', description: 'Finance, people, purchasing, stock, manufacturing and projects in one database' },
  crm: { name: 'Global retail CRM', schemaName: 'retail_crm', description: 'Customers, orders, campaigns, loyalty and support across channels' },
  wms: { name: 'Warehouse management', schemaName: 'warehouse', description: 'Locations, lots, receiving, picking, shipping and returns' },
  saas: { name: 'Multi-tenant SaaS', schemaName: 'saas_platform', description: 'Tenants, roles, billing, feature flags, audit logs and webhooks' },
} as const;
export type SchemaTemplate = keyof typeof SCHEMA_TEMPLATES;

const MODULES: Record<SchemaTemplate, ModuleText[]> = { erp: ERP, crm: CRM, wms: WMS, saas: SAAS };

/** The parts of a template, and the tables in each. */
export function templateModules(template: SchemaTemplate): Array<{ name: string; tables: string[] }> {
  return MODULES[template].map(({ name, tables }) => ({ name, tables: Object.keys(tables) }));
}

/** The tables and relationships of a template, with new IDs. */
export function buildTemplate(template: SchemaTemplate, newId: NewId = randomUuid): Design {
  return buildDesign(MODULES[template], newId);
}
