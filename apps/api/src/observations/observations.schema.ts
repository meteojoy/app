import type { Phenomenon } from '@meteojoy/contracts';
import { sql } from 'drizzle-orm';
import { check, index, pgTable, real, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from '../accounts/accounts.schema.js';

const at = () => timestamp({ withTimezone: true });

/**
 * Észlelés: milyen volt az idő egy tevékenységhez, egy helyen, egy idősávban. Az index akkori
 * értéke nincs mellette: a pipeline archívumából bármelyik indexverzióval kiszámolható.
 */
export const observation = pgTable(
  'observation',
  {
    id: uuid()
      .primaryKey()
      .default(sql`uuidv7()`),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    activity: text().notNull(),
    lat: real().notNull(),
    lon: real().notNull(),
    place: text().notNull(),
    startsAt: at().notNull(),
    endsAt: at().notNull(),
    rating: smallint().notNull(),
    phenomena: text().array().$type<Phenomenon[]>().notNull(),
    note: text().notNull(),
    createdAt: at().notNull().defaultNow(),
  },
  (t) => [
    index('observation_user').on(t.userId, t.startsAt),
    check('observation_rating', sql`${t.rating} BETWEEN 0 AND 100`),
    check('observation_window', sql`${t.endsAt} > ${t.startsAt}`),
  ],
);
