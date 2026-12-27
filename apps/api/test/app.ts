import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';

/** Az app úgy, ahogy a main.ts indítja, a megadott adatbázissal; fiókok csak a megadott `env`-vel. */
export async function createApp(
  databaseUrl: string,
  env: Record<string, string> = {},
): Promise<NestNodeApplication> {
  Object.assign(process.env, { DATABASE_URL: databaseUrl, AUTH_SECRET: '', WEB_URL: '' }, env);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestNodeApplication>(new NodeAdapter());
  app.setGlobalPrefix('api', { exclude: ['health'] });
  await app.init();
  return app;
}
