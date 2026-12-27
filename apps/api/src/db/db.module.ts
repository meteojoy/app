import { Module } from '@nestjs/common';
import { DrizzleModule } from '@nestjs/drizzle';
import { connect, databaseUrl } from './database.js';

/** A Drizzle-példány (globális, `@InjectDrizzle()`); leálláskor a modul zárja a poolt. */
@Module({
  imports: [
    DrizzleModule.forRootAsync({ useFactory: async () => ({ db: await connect(databaseUrl()) }) }),
  ],
})
export class DbModule {}
