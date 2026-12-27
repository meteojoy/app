import { boolean, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

// A Better Auth táblái (`getAuthTables`); a mezőnevek az övéi, ezért a kulcsok nem változhatnak.
// A felhasználó törlése mindent visz, ami hozzá tartozik (`onDelete: 'cascade'`).

const at = () => timestamp({ withTimezone: true });
const stamps = { createdAt: at().notNull().defaultNow(), updatedAt: at().notNull().defaultNow() };

export const user = pgTable('user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  ...stamps,
});

const userId = () =>
  text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' });

export const session = pgTable(
  'session',
  {
    id: text().primaryKey(),
    userId: userId(),
    token: text().notNull().unique(),
    expiresAt: at().notNull(),
    ipAddress: text(),
    userAgent: text(),
    ...stamps,
  },
  (t) => [index('session_user').on(t.userId)],
);

/** Külső belépés (Google). A tokeneket nem mentjük (accounts.ts), mert nincs rájuk szükség. */
export const account = pgTable(
  'account',
  {
    id: text().primaryKey(),
    userId: userId(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: at(),
    refreshTokenExpiresAt: at(),
    scope: text(),
    password: text(),
    ...stamps,
  },
  (t) => [index('account_user').on(t.userId)],
);

/** A kiküldött belépési kódok (hash) és az OAuth-állapot, lejárattal. */
export const verification = pgTable(
  'verification',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: at().notNull(),
    ...stamps,
  },
  (t) => [index('verification_identifier').on(t.identifier)],
);
