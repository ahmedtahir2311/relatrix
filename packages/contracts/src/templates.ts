import { randomUuid, type NewId } from './ids';
import { layoutTables } from './layout';
import type { DataType, OnDeleteAction } from './common';
import type { ReplaceSchemaRequest } from './schemas';

// Ready-made designs a new schema can start from. The generator fills them
// with rows that agree, so names here (placed_at, unit_price, order_items)
// are ones it understands: see apps/api/src/modules/generation/faker/realism.ts.

export const SCHEMA_TEMPLATES = {
  shop: { name: 'Online shop', description: 'Customers, products, orders and payments' },
  saas: { name: 'SaaS', description: 'Workspaces, members, subscriptions and invoices' },
  clinic: { name: 'Clinic', description: 'Patients, doctors, appointments and prescriptions' },
  school: { name: 'School', description: 'Students, teachers, courses and grades' },
} as const;
export type SchemaTemplate = keyof typeof SCHEMA_TEMPLATES;

/**
 * One line per column: its type, then any of `pk`, `required`, `unique`,
 * `->table.column`, `1..5` (children per parent), `cascade`, `=default` and
 * `list:a,b` (the values to pick from).
 */
type Definition = Record<string, Record<string, string>>;

const DEFINITIONS: Record<SchemaTemplate, Definition> = {
  shop: {
    customers: {
      id: 'SERIAL pk',
      full_name: 'VARCHAR required',
      email: 'VARCHAR required unique',
      city: 'VARCHAR',
      created_at: 'TIMESTAMP required',
    },
    products: {
      id: 'SERIAL pk',
      product_name: 'VARCHAR required',
      sku: 'VARCHAR required unique',
      price: 'DECIMAL required',
      stock: 'INTEGER required =0',
    },
    orders: {
      id: 'SERIAL pk',
      customer_id: 'INTEGER required ->customers.id 0..40',
      status: 'VARCHAR required list:paid,shipped,delivered,delivered,returned',
      subtotal: 'DECIMAL required',
      tax: 'DECIMAL required',
      shipping: 'DECIMAL required',
      total: 'DECIMAL required',
      placed_at: 'TIMESTAMP required',
      shipped_at: 'TIMESTAMP',
      delivered_at: 'TIMESTAMP',
    },
    order_items: {
      id: 'SERIAL pk',
      order_id: 'INTEGER required ->orders.id 1..8 cascade',
      product_id: 'INTEGER required ->products.id 0..500',
      quantity: 'INTEGER required =1',
      unit_price: 'DECIMAL required',
      line_total: 'DECIMAL required',
    },
    payments: {
      id: 'SERIAL pk',
      order_id: 'INTEGER required ->orders.id 1..2 cascade',
      amount: 'DECIMAL required',
      method: 'VARCHAR required list:card,card,card,paypal,bank_transfer',
      paid_at: 'TIMESTAMP required',
    },
  },
  saas: {
    workspaces: {
      id: 'UUID pk',
      company_name: 'VARCHAR required',
      slug: 'VARCHAR required unique',
      created_at: 'TIMESTAMP required',
    },
    members: {
      id: 'UUID pk',
      workspace_id: 'UUID required ->workspaces.id 1..50 cascade',
      full_name: 'VARCHAR required',
      email: 'VARCHAR required unique',
      role: 'VARCHAR required list:owner,admin,member,member,member,member',
      joined_at: 'TIMESTAMP required',
    },
    plans: {
      id: 'SERIAL pk',
      code: 'VARCHAR required list:free,starter,team,business,enterprise',
      price: 'DECIMAL required',
      seats: 'INTEGER required',
    },
    subscriptions: {
      id: 'UUID pk',
      workspace_id: 'UUID required ->workspaces.id 0..3 cascade',
      plan_id: 'INTEGER required ->plans.id 0..1000',
      started_at: 'TIMESTAMP required',
      cancelled_at: 'TIMESTAMP',
    },
    invoices: {
      id: 'UUID pk',
      subscription_id: 'UUID required ->subscriptions.id 1..24 cascade',
      total: 'DECIMAL required',
      issued_at: 'TIMESTAMP required',
      due_date: 'DATE required',
      paid_at: 'TIMESTAMP',
    },
    invoice_lines: {
      id: 'UUID pk',
      invoice_id: 'UUID required ->invoices.id 1..5 cascade',
      description: 'VARCHAR required list:Seats,Extra storage,Priority support,API calls',
      quantity: 'INTEGER required =1',
      unit_price: 'DECIMAL required',
      line_total: 'DECIMAL required',
    },
  },
  clinic: {
    patients: {
      id: 'SERIAL pk',
      full_name: 'VARCHAR required',
      birth_date: 'DATE required',
      phone: 'VARCHAR',
      registered_at: 'TIMESTAMP required',
    },
    doctors: {
      id: 'SERIAL pk',
      full_name: 'VARCHAR required',
      specialty: 'VARCHAR required list:General practice,Cardiology,Dermatology,Paediatrics,Orthopaedics',
      email: 'VARCHAR required unique',
    },
    appointments: {
      id: 'SERIAL pk',
      patient_id: 'INTEGER required ->patients.id 0..30',
      doctor_id: 'INTEGER required ->doctors.id 0..500',
      reason: 'VARCHAR list:Check-up,Follow-up,Test results,New symptoms,Vaccination',
      booked_at: 'TIMESTAMP required',
      started_at: 'TIMESTAMP',
      ended_at: 'TIMESTAMP',
    },
    prescriptions: {
      id: 'SERIAL pk',
      appointment_id: 'INTEGER required ->appointments.id 0..3 cascade',
      medicine: 'VARCHAR required list:Amoxicillin,Ibuprofen,Paracetamol,Metformin,Salbutamol',
      dose: 'VARCHAR required list:Once a day,Twice a day,Three times a day,When needed',
      issued_at: 'TIMESTAMP required',
      expires_on: 'DATE required',
    },
  },
  school: {
    teachers: {
      id: 'SERIAL pk',
      full_name: 'VARCHAR required',
      email: 'VARCHAR required unique',
      hired_at: 'DATE required',
    },
    students: {
      id: 'SERIAL pk',
      full_name: 'VARCHAR required',
      email: 'VARCHAR unique',
      registered_at: 'DATE required',
    },
    courses: {
      id: 'SERIAL pk',
      teacher_id: 'INTEGER required ->teachers.id 1..6',
      subject: 'VARCHAR required list:Mathematics,Physics,Chemistry,Biology,History,Geography,Literature,Art',
      room: 'VARCHAR list:A101,A102,B201,B202,C301',
    },
    enrollments: {
      student_id: 'INTEGER pk ->students.id 1..8 cascade',
      course_id: 'INTEGER pk ->courses.id 5..60 cascade',
      enrolled_at: 'TIMESTAMP required',
    },
    grades: {
      id: 'SERIAL pk',
      student_id: 'INTEGER required ->students.id 0..40 cascade',
      course_id: 'INTEGER required ->courses.id 0..300 cascade',
      score: 'INTEGER required',
      graded_at: 'TIMESTAMP required',
    },
  },
};

export const TABLE_COLORS = ['#6366f1', '#22c55e', '#f59e0b', '#8b5cf6', '#06b6d4', '#ec4899'];

/** The tables and relationships of a template, with new IDs. */
export function buildTemplate(
  template: SchemaTemplate,
  newId: NewId = randomUuid,
): Pick<ReplaceSchemaRequest, 'tables' | 'relationships'> {
  const definition = DEFINITIONS[template];
  const columnIds = new Map<string, string>();
  const tableIds = new Map(Object.keys(definition).map((name) => [name, newId()]));
  for (const [table, columns] of Object.entries(definition)) {
    for (const column of Object.keys(columns)) columnIds.set(`${table}.${column}`, newId());
  }

  const relationships: ReplaceSchemaRequest['relationships'] = [];
  const tables = Object.entries(definition).map(([name, columns], index) => ({
    id: tableIds.get(name)!,
    name,
    displayName: tableLabel(name),
    color: TABLE_COLORS[index % TABLE_COLORS.length],
    columns: Object.entries(columns).map(([column, line], position) => {
      const id = columnIds.get(`${name}.${column}`)!;
      // `list:` comes last and is the only part that may hold spaces
      const [head, list] = line.split(' list:');
      const [dataType, ...flags] = head.split(' ');
      const has = (flag: string): boolean => flags.includes(flag);
      const target = flags.find((f) => f.startsWith('->'))?.slice(2);
      const range = flags.find((f) => /^\d+\.\.\d+$/.test(f))?.split('..').map(Number);
      if (target && range) {
        relationships.push({
          id: newId(),
          sourceTableId: tableIds.get(name)!,
          sourceColumnId: id,
          targetTableId: tableIds.get(target.split('.')[0])!,
          targetColumnId: columnIds.get(target)!,
          relationshipType: 'ONE_TO_MANY',
          minCardinality: range[0],
          maxCardinality: range[1],
          onDelete: (has('cascade') ? 'CASCADE' : 'RESTRICT') satisfies OnDeleteAction,
        });
      }
      return {
        id,
        name: column,
        dataType: dataType as DataType,
        isPrimaryKey: has('pk'),
        isNullable: !has('pk') && !has('required'),
        isUnique: has('unique'),
        isForeignKey: target !== undefined,
        defaultValue: flags.find((f) => f.startsWith('='))?.slice(1) ?? null,
        fakerProvider: list === undefined ? null : `list:${list}`,
        position,
      };
    }),
  }));
  return { tables: layoutTables(tables, relationships), relationships };
}

/** order_items → Order items */
export function tableLabel(name: string): string {
  const words = name.replace(/_/g, ' ');
  return words[0].toUpperCase() + words.slice(1);
}
