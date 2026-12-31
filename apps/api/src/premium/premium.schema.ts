import { pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from '../accounts/accounts.schema.js';

const at = () => timestamp({ withTimezone: true });

/**
 * Premium-jogosultság: a felhasználónak a `validUntil` időpontig jár. Forrásonként egy sor, hogy
 * egy megújítás csak a sajátját írja át. A `gift` sort kézzel vesszük fel (docs/runbooks/premium.md).
 */
export const subscription = pgTable(
  'subscription',
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    provider: text().$type<'gift'>().notNull(),
    validUntil: at().notNull(),
    createdAt: at().notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.provider] })],
);
