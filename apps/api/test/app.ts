import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';

/** Az app úgy, ahogy a main.ts indítja, a megadott adatbázissal. */
export async function createApp(databaseUrl: string): Promise<NestNodeApplication> {
  process.env.DATABASE_URL = databaseUrl;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
  app.setGlobalPrefix('api', { exclude: ['health'] });
  await app.init();
  return app;
}
