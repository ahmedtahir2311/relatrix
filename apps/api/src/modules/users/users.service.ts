import { Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, or, sql } from 'drizzle-orm';
import { DrizzleService, type DbTransaction } from '../../database/drizzle.service';
import { users, User, NewUser } from '../../database/schema';

@Injectable()
export class UsersService {
  constructor(private readonly db: DrizzleService) {}

  async findById(id: string): Promise<User | null> {
    const [user] = await this.db.db.select().from(users).where(eq(users.id, id)).limit(1);
    return user ?? null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const [user] = await this.db.db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);
    return user ?? null;
  }

  async create(data: NewUser): Promise<User> {
    const [user] = await this.db.db
      .insert(users)
      .values({ ...data, email: data.email.toLowerCase() })
      .returning();
    return user;
  }

  async update(id: string, data: Partial<Pick<User, 'name' | 'email' | 'avatarUrl' | 'emailVerifiedAt' | 'pendingEmail'>>): Promise<User> {
    const [updated] = await this.db.db
      .update(users)
      // Sign-in looks up the lowercase form
      .set({ ...data, ...(data.email && { email: data.email.toLowerCase() }), updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();

    if (!updated) throw new NotFoundException('User not found');
    return updated;
  }

  /** Makes an address the user's confirmed one. False when it is no longer theirs, or what they want to change to. */
  async confirmEmail(id: string, email: string): Promise<boolean> {
    const updated = await this.db.db
      .update(users)
      .set({ email, emailVerifiedAt: new Date(), pendingEmail: sql`NULLIF(${users.pendingEmail}, ${email})`, updatedAt: new Date() })
      .where(and(eq(users.id, id), or(eq(users.email, email), eq(users.pendingEmail, email))))
      .returning({ id: users.id });
    return updated.length > 0;
  }

  /** Until the transaction ends, nothing that belongs to the user can be added. */
  async lock(id: string, tx: DbTransaction): Promise<void> {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, id)).for('update');
  }

  /** Takes everything in the database that belongs to the user with it: each such table says ON DELETE CASCADE. */
  async remove(id: string, tx: DbTransaction): Promise<void> {
    await tx.delete(users).where(eq(users.id, id));
  }

  /**
   * Stores a new password hash and bumps tokenVersion in the same statement,
   * so every token issued before this moment stops working.
   */
  async setPassword(id: string, passwordHash: string): Promise<User> {
    const [updated] = await this.db.db
      .update(users)
      .set({ passwordHash, tokenVersion: sql`${users.tokenVersion} + 1`, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();

    if (!updated) throw new NotFoundException('User not found');
    return updated;
  }
}
