// Real output of the engine for two tables of the shop, saved so that the public
// pages don't load it. code-data.test.ts makes it again and compares.

import type { CodeFormat } from "@relatrix/contracts";

export const EXPORTS: Array<{ format: CodeFormat; name: string; file: string; text: string }> = [
  {
    format: "prisma",
    name: "Prisma",
    file: "prisma/schema.prisma",
    text: `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Customers {
  id Int @id @default(autoincrement())
  full_name String @db.VarChar(255)
  email String @unique @db.VarChar(255)

  orders Orders[] @relation("link1")

  @@map("customers")
}

model Orders {
  id Int @id @default(autoincrement())
  customer_id Int
  status String @db.VarChar(255)
  total Decimal @db.Decimal(10, 2)
  placed_at DateTime @default(now()) @db.Timestamptz(6)

  customer Customers @relation("link1", fields: [customer_id], references: [id], onDelete: Restrict)

  @@map("orders")
}`,
  },
  {
    format: "drizzle",
    name: "Drizzle",
    file: "schema.ts",
    text: `import { sql } from 'drizzle-orm';
import { type AnyPgColumn, integer, numeric, pgTable, serial, timestamp, varchar } from 'drizzle-orm/pg-core';

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  fullName: varchar('full_name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).notNull().unique(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  customerId: integer('customer_id').notNull().references((): AnyPgColumn => customers.id, { onDelete: 'restrict' }),
  status: varchar('status', { length: 255 }).notNull(),
  total: numeric('total', { precision: 10, scale: 2 }).notNull(),
  placedAt: timestamp('placed_at', { withTimezone: true }).notNull().default(sql\`now()\`),
});`,
  },
  {
    format: "typeorm",
    name: "TypeORM",
    file: "entities.ts",
    text: `import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, type Relation } from 'typeorm';

@Entity('customers')
export class Customers {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'full_name', type: 'varchar', length: 255 })
  fullName!: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email!: string;

  @OneToMany(() => Orders, (other) => other.customer)
  orders!: Relation<Orders[]>;
}

@Entity('orders')
export class Orders {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'customer_id', type: 'int' })
  customerId!: number;

  @Column({ type: 'varchar', length: 255 })
  status!: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  total!: string;

  @Column({ name: 'placed_at', type: 'timestamptz', default: () => "NOW()" })
  placedAt!: Date;

  @ManyToOne(() => Customers, (other) => other.orders, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'customer_id', referencedColumnName: 'id' })
  customer!: Relation<Customers>;
}`,
  },
  {
    format: "sqlalchemy",
    name: "SQLAlchemy",
    file: "models.py",
    text: `import datetime
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Customers(Base):
    __tablename__ = "customers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    full_name: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(255), unique=True)

    orders: Mapped[list["Orders"]] = relationship(foreign_keys="Orders.customer_id", back_populates="customer")


class Orders(Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    customer_id: Mapped[int] = mapped_column(Integer, ForeignKey("customers.id", ondelete="RESTRICT"))
    status: Mapped[str] = mapped_column(String(255))
    total: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    placed_at: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True), server_default=text("NOW()"))

    customer: Mapped["Customers"] = relationship(foreign_keys="Orders.customer_id", back_populates="orders")`,
  },
  {
    format: "django",
    name: "Django",
    file: "models.py",
    text: `from django.db import models
from django.utils import timezone


class Customers(models.Model):
    id = models.AutoField(primary_key=True)
    full_name = models.CharField(max_length=255)
    email = models.CharField(max_length=255, unique=True)

    class Meta:
        db_table = "customers"


class Orders(models.Model):
    id = models.AutoField(primary_key=True)
    customer = models.ForeignKey("Customers", on_delete=models.RESTRICT, related_name="orders")
    status = models.CharField(max_length=255)
    total = models.DecimalField(max_digits=10, decimal_places=2)
    placed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "orders"`,
  },
  {
    format: "laravel",
    name: "Laravel",
    file: "app/Models/Orders.php",
    text: `<?php

namespace App\\Models;

use Illuminate\\Database\\Eloquent\\Model;
use Illuminate\\Database\\Eloquent\\Relations\\BelongsTo;

class Orders extends Model
{
    protected $table = 'orders';
    public $timestamps = false;
    protected $fillable = [
        'customer_id',
        'status',
        'total',
        'placed_at',
    ];

    protected function casts(): array
    {
        return [
            'total' => 'decimal:2',
            'placed_at' => 'datetime',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customers::class, 'customer_id', 'id');
    }
}`,
  },
  {
    format: "dbml",
    name: "DBML",
    file: "schema.dbml",
    text: `Table "customers" {
  "id" integer [pk, increment]
  "full_name" varchar(255) [not null]
  "email" varchar(255) [not null, unique]
}

Table "orders" {
  "id" integer [pk, increment]
  "customer_id" integer [not null]
  "status" varchar(255) [not null]
  "total" decimal(10,2) [not null]
  "placed_at" timestamptz [not null]
}

Ref: "orders"."customer_id" > "customers"."id" [delete: restrict]`,
  },
  {
    format: "mermaid",
    name: "Mermaid",
    file: "schema.mmd",
    text: `erDiagram
    customers {
        serial id PK
        varchar full_name
        varchar email UK
    }
    orders {
        serial id PK
        integer customer_id FK
        varchar status
        decimal total
        timestamp placed_at
    }
    customers ||--o{ orders : customer_id`,
  },
];
