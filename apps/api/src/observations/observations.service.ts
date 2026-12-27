import { HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { NewObservation, Observation } from '@meteojoy/contracts';
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { observation } from './observations.schema.js';

/** Egy felhasználó napi kerete; kézzel nem érhető el, a szkriptelt elárasztást megállítja. */
const MAX_PER_DAY = 50;

@Injectable()
export class ObservationsService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async list(userId: string): Promise<Observation[]> {
    const rows = await this.db
      .select()
      .from(observation)
      .where(eq(observation.userId, userId))
      .orderBy(desc(observation.startsAt), desc(observation.id));
    return rows.map(toObservation);
  }

  async create(userId: string, input: NewObservation): Promise<Observation> {
    const today = await this.db.$count(
      observation,
      and(eq(observation.userId, userId), gt(observation.createdAt, sql`now() - interval '1 day'`)),
    );
    if (today >= MAX_PER_DAY) {
      throw new HttpException('Too many observations today', HttpStatus.TOO_MANY_REQUESTS);
    }
    const { start, end, ...rest } = input;
    const [row] = await this.db
      .insert(observation)
      .values({ ...rest, userId, startsAt: new Date(start), endsAt: new Date(end) })
      .returning();
    return toObservation(row!);
  }

  /** Csak a sajátját törölheti; a másé ugyanúgy 404, mint a nem létező. */
  async remove(userId: string, id: string): Promise<void> {
    const { rowCount } = await this.db
      .delete(observation)
      .where(and(eq(observation.id, id), eq(observation.userId, userId)));
    if (!rowCount) throw new NotFoundException();
  }
}

function toObservation(row: typeof observation.$inferSelect): Observation {
  const { userId: _, startsAt, endsAt, createdAt, ...rest } = row;
  return {
    ...rest,
    start: startsAt.toISOString(),
    end: endsAt.toISOString(),
    createdAt: createdAt.toISOString(),
  };
}
