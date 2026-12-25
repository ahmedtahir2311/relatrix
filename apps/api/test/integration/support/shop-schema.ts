import { randomUUID } from 'crypto';
import { DATA_TYPES, type Schema } from '@relatrix/contracts';
import type { TestUser } from './app';

/** users ← orders, plus one table with a column of every type. */
export function shopDesign() {
  const id = {
    users: randomUUID(), userId: randomUUID(), email: randomUUID(),
    orders: randomUUID(), orderId: randomUUID(), orderUser: randomUUID(),
    everything: randomUUID(), relationship: randomUUID(),
  };
  const table = (tableId: string, name: string, columns: object[]) => ({
    id: tableId, name, displayName: name, columns: columns.map((c, position) => ({ ...c, position })),
  });
  const pk = (columnId: string) => ({ id: columnId, name: 'id', dataType: 'UUID', isPrimaryKey: true, isNullable: false });
  return {
    id,
    body: {
      name: 'shop',
      description: 'A shop',
      tables: [
        table(id.orders, 'orders', [
          pk(id.orderId),
          { id: id.orderUser, name: 'user_id', dataType: 'UUID', isNullable: false, isForeignKey: true },
        ]),
        table(id.users, 'users', [pk(id.userId), { id: id.email, name: 'email', dataType: 'VARCHAR', isUnique: true }]),
        table(id.everything, 'everything', [
          pk(randomUUID()),
          ...DATA_TYPES.map((dataType) => ({ id: randomUUID(), name: `col_${dataType.toLowerCase()}`, dataType })),
        ]),
      ],
      relationships: [
        {
          id: id.relationship, sourceTableId: id.orders, sourceColumnId: id.orderUser,
          targetTableId: id.users, targetColumnId: id.userId, onDelete: 'CASCADE',
        },
      ],
    },
  };
}

export async function createShop(user: TestUser) {
  const { id, body } = shopDesign();
  const created = await user.post('/schemas', { name: 'shop' }).expect(201);
  const saved = await user.put(`/schemas/${created.body.data.id}`, body).expect(200);
  return { id, body, schema: saved.body.data as Schema };
}
