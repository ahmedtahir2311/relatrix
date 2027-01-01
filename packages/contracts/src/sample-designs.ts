import { buildDesign, type Design, type TableLines } from './design-text';
import { randomUuid, type NewId } from './ids';

// Small designs that tests, guides and the public pages use. They are not on
// offer in the app: see templates/ for those. The names here (placed_at,
// unit_price, order_items) are ones the generator understands.

export type SampleDesign = 'shop' | 'saas' | 'clinic' | 'school';

/** Column → its type and the rest, as in design-text.ts. */
type Definition = Record<string, Record<string, string>>;

const DEFINITIONS: Record<SampleDesign, Definition> = {
  shop: {
    customers: {
      id: 'SERIAL pk',
      full_name: 'VARCHAR!',
      email: 'VARCHAR! unique',
      city: 'VARCHAR',
      created_at: 'TIMESTAMP!',
    },
    products: {
      id: 'SERIAL pk',
      product_name: 'VARCHAR!',
      sku: 'VARCHAR! unique',
      price: 'DECIMAL!',
      stock: 'INTEGER! =0',
    },
    orders: {
      id: 'SERIAL pk',
      customer_id: 'INTEGER! ->customers.id 0..40',
      status: 'VARCHAR! list:paid,shipped,delivered,delivered,returned',
      subtotal: 'DECIMAL!',
      tax: 'DECIMAL!',
      shipping: 'DECIMAL!',
      total: 'DECIMAL!',
      placed_at: 'TIMESTAMP!',
      shipped_at: 'TIMESTAMP',
      delivered_at: 'TIMESTAMP',
    },
    order_items: {
      id: 'SERIAL pk',
      order_id: 'INTEGER! ->orders.id 1..8 cascade',
      product_id: 'INTEGER! ->products.id 0..500',
      quantity: 'INTEGER! =1',
      unit_price: 'DECIMAL!',
      line_total: 'DECIMAL!',
    },
    payments: {
      id: 'SERIAL pk',
      order_id: 'INTEGER! ->orders.id 1..2 cascade',
      amount: 'DECIMAL!',
      method: 'VARCHAR! list:card,card,card,paypal,bank_transfer',
      paid_at: 'TIMESTAMP!',
    },
  },
  saas: {
    workspaces: {
      id: 'UUID pk',
      company_name: 'VARCHAR!',
      slug: 'VARCHAR! unique',
      created_at: 'TIMESTAMP!',
    },
    members: {
      id: 'UUID pk',
      workspace_id: 'UUID! ->workspaces.id 1..50 cascade',
      full_name: 'VARCHAR!',
      email: 'VARCHAR! unique',
      role: 'VARCHAR! list:owner,admin,member,member,member,member',
      joined_at: 'TIMESTAMP!',
    },
    plans: {
      id: 'SERIAL pk',
      code: 'VARCHAR! list:free,starter,team,business,enterprise',
      price: 'DECIMAL!',
      seats: 'INTEGER!',
    },
    subscriptions: {
      id: 'UUID pk',
      workspace_id: 'UUID! ->workspaces.id 0..3 cascade',
      plan_id: 'INTEGER! ->plans.id 0..1000',
      started_at: 'TIMESTAMP!',
      cancelled_at: 'TIMESTAMP',
    },
    invoices: {
      id: 'UUID pk',
      subscription_id: 'UUID! ->subscriptions.id 1..24 cascade',
      total: 'DECIMAL!',
      issued_at: 'TIMESTAMP!',
      due_date: 'DATE!',
      paid_at: 'TIMESTAMP',
    },
    invoice_lines: {
      id: 'UUID pk',
      invoice_id: 'UUID! ->invoices.id 1..5 cascade',
      description: 'VARCHAR! list:Seats,Extra storage,Priority support,API calls',
      quantity: 'INTEGER! =1',
      unit_price: 'DECIMAL!',
      line_total: 'DECIMAL!',
    },
  },
  clinic: {
    patients: {
      id: 'SERIAL pk',
      full_name: 'VARCHAR!',
      birth_date: 'DATE!',
      phone: 'VARCHAR',
      registered_at: 'TIMESTAMP!',
    },
    doctors: {
      id: 'SERIAL pk',
      full_name: 'VARCHAR!',
      specialty: 'VARCHAR! list:General practice,Cardiology,Dermatology,Paediatrics,Orthopaedics',
      email: 'VARCHAR! unique',
    },
    appointments: {
      id: 'SERIAL pk',
      patient_id: 'INTEGER! ->patients.id 0..30',
      doctor_id: 'INTEGER! ->doctors.id 0..500',
      reason: 'VARCHAR list:Check-up,Follow-up,Test results,New symptoms,Vaccination',
      booked_at: 'TIMESTAMP!',
      started_at: 'TIMESTAMP',
      ended_at: 'TIMESTAMP',
    },
    prescriptions: {
      id: 'SERIAL pk',
      appointment_id: 'INTEGER! ->appointments.id 0..3 cascade',
      medicine: 'VARCHAR! list:Amoxicillin,Ibuprofen,Paracetamol,Metformin,Salbutamol',
      dose: 'VARCHAR! list:Once a day,Twice a day,Three times a day,When needed',
      issued_at: 'TIMESTAMP!',
      expires_on: 'DATE!',
    },
  },
  school: {
    teachers: {
      id: 'SERIAL pk',
      full_name: 'VARCHAR!',
      email: 'VARCHAR! unique',
      hired_at: 'DATE!',
    },
    students: {
      id: 'SERIAL pk',
      full_name: 'VARCHAR!',
      email: 'VARCHAR unique',
      registered_at: 'DATE!',
    },
    courses: {
      id: 'SERIAL pk',
      teacher_id: 'INTEGER! ->teachers.id 1..6',
      subject: 'VARCHAR! list:Mathematics,Physics,Chemistry,Biology,History,Geography,Literature,Art',
      room: 'VARCHAR list:A101,A102,B201,B202,C301',
    },
    enrollments: {
      student_id: 'INTEGER pk ->students.id 1..8 cascade',
      course_id: 'INTEGER pk ->courses.id 5..60 cascade',
      enrolled_at: 'TIMESTAMP!',
    },
    grades: {
      id: 'SERIAL pk',
      student_id: 'INTEGER! ->students.id 0..40 cascade',
      course_id: 'INTEGER! ->courses.id 0..300 cascade',
      score: 'INTEGER!',
      graded_at: 'TIMESTAMP!',
    },
  },
};

/** The tables and relationships of a sample, with new IDs. */
export function buildSample(sample: SampleDesign, newId: NewId = randomUuid): Design {
  const tables = Object.entries(DEFINITIONS[sample]).map(([name, columns]): [string, string] => [name, Object.entries(columns).map(([c, line]) => `${c} ${line}`).join('\n')]);
  return buildDesign([{ name: '', tables: Object.fromEntries(tables) satisfies TableLines }], newId);
}
