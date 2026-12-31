import type { IncomingHttpHeaders } from 'node:http';
import {
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { AccountExport, SignInMethod } from '@meteojoy/contracts';
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node';
import { eq, lt } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { account, session, user, verification } from './accounts.schema.js';
import { createAuth } from './auth.js';

const DAY_MS = 86_400_000;

@Injectable()
export class AccountsService implements OnModuleInit {
  private readonly logger = new Logger(AccountsService.name);
  private accounts: ReturnType<typeof createAuth> = null;

  constructor(@InjectDrizzle() private readonly db: Database) {}

  async onModuleInit(): Promise<void> {
    this.accounts = createAuth(this.db);
    await this.forgetExpired();
    setInterval(() => {
      this.forgetExpired().catch((e: unknown) => this.logger.error(`Cleanup failed: ${String(e)}`));
    }, DAY_MS).unref();
  }

  /**
   * A lejárt munkamenetek (IP, böngésző) és belépési kódok (e-mail-cím) törlése, naponta. A Better
   * Auth a lejárt sort csak akkor törli, ha valaki újra használja; tovább nem tartjuk meg.
   */
  async forgetExpired(): Promise<void> {
    await this.db.delete(session).where(lt(session.expiresAt, new Date()));
    await this.db.delete(verification).where(lt(verification.expiresAt, new Date()));
  }

  get methods(): SignInMethod[] {
    return this.accounts?.methods ?? [];
  }

  /** A Better Auth végpontjai (`/api/auth/*`) Node-kezelőként. */
  get handler(): ReturnType<typeof toNodeHandler> {
    if (!this.accounts) throw new NotFoundException();
    return toNodeHandler(this.accounts.auth);
  }

  /** A bejelentkezett felhasználó azonosítója; munkamenet nélkül `undefined`. */
  async findUserId(headers: IncomingHttpHeaders): Promise<string | undefined> {
    const found = await this.accounts?.auth.api.getSession({ headers: fromNodeHeaders(headers) });
    return found?.user.id;
  }

  /** A bejelentkezett felhasználó azonosítója; munkamenet nélkül 401. */
  async userId(headers: IncomingHttpHeaders): Promise<string> {
    const id = await this.findUserId(headers);
    if (!id) throw new UnauthorizedException();
    return id;
  }

  async export(userId: string): Promise<Omit<AccountExport, 'observations' | 'subscriptions'>> {
    const [[owner], accounts, sessions] = await Promise.all([
      this.db.select().from(user).where(eq(user.id, userId)),
      this.db.select().from(account).where(eq(account.userId, userId)),
      this.db.select().from(session).where(eq(session.userId, userId)),
    ]);
    if (!owner) throw new UnauthorizedException();
    return {
      user: {
        id: owner.id,
        name: owner.name,
        email: owner.email,
        createdAt: owner.createdAt.toISOString(),
      },
      accounts: accounts.map((a) => ({
        provider: a.providerId,
        createdAt: a.createdAt.toISOString(),
      })),
      sessions: sessions.map((s) => ({
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        ipAddress: s.ipAddress,
        userAgent: s.userAgent,
      })),
    };
  }
}
