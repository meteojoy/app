import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { S3Disk } from '@nestjs/storage';
import type { AccountExport, PremiumUrlsResponse } from '@meteojoy/contracts';
import { and, desc, eq, gt } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { subscription } from './premium.schema.js';

/**
 * Ennyi ideig élnek az aláírt címek. Egy futás fájljai kb. egy napig vannak kint, így egy cím
 * legfeljebb a saját futásáig ér; a következő futáshoz már újra jogosultság kell.
 */
const URL_HOURS = 24;

@Injectable()
export class PremiumService {
  private readonly disk = premiumDisk();

  constructor(@InjectDrizzle() private readonly db: Database) {}

  /** Beállítás nélkül nincs Premium: a web zárva mutatja a napokat, és nem kérdez. */
  get enabled(): boolean {
    return this.disk !== null;
  }

  /** Meddig él a felhasználó Premiumja; `null`, ha nincs vagy lejárt. */
  async until(userId: string): Promise<Date | null> {
    const [row] = await this.db
      .select({ until: subscription.validUntil })
      .from(subscription)
      .where(and(eq(subscription.userId, userId), gt(subscription.validUntil, new Date())))
      .orderBy(desc(subscription.validUntil))
      .limit(1);
    return row?.until ?? null;
  }

  /** Aláírt címek; a jogosultságot a hívó ellenőrzi. Az aláírás helyben készül, kérés nélkül. */
  async sign(paths: readonly string[]): Promise<PremiumUrlsResponse> {
    const { disk } = this;
    if (!disk) throw new NotFoundException();
    const expires = new Date(Date.now() + URL_HOURS * 3_600_000).toISOString();
    const signed = paths.map(
      async (path) => [path, await disk.signedUrl(path, { expiresIn: `${URL_HOURS}h` })] as const,
    );
    return { urls: Object.fromEntries(await Promise.all(signed)), expires };
  }

  async export(userId: string): Promise<AccountExport['subscriptions']> {
    const rows = await this.db.select().from(subscription).where(eq(subscription.userId, userId));
    return rows.map((row) => ({
      provider: row.provider,
      validUntil: row.validUntil.toISOString(),
      createdAt: row.createdAt.toISOString(),
    }));
  }
}

/** A Premium-fájlok R2-bucketje, csak olvasó kulccsal; `null`, ha nincs beállítva. */
function premiumDisk(env: NodeJS.ProcessEnv = process.env): S3Disk | null {
  const {
    PREMIUM_BUCKET_URL: url,
    PREMIUM_ACCESS_KEY_ID: accessKeyId,
    PREMIUM_SECRET_ACCESS_KEY: secretAccessKey,
  } = env;
  if (!url || !accessKeyId || !secretAccessKey) return null;
  const { origin, pathname } = new URL(url);
  return new S3Disk({
    endpoint: origin,
    bucket: pathname.replaceAll('/', ''),
    forcePathStyle: true,
    region: 'auto',
    credentials: { accessKeyId, secretAccessKey },
  });
}
