import { NestFactory } from '@nestjs/core';
import { type NestNodeApplication, NodeAdapter } from '@nestjs/platform-node';
import { AppModule } from './app.module.js';

const app = await NestFactory.create<NestNodeApplication>(AppModule, new NodeAdapter());
app.setGlobalPrefix('api', { exclude: ['health'] });
app.enableShutdownHooks();
await app.listen(process.env.PORT ?? 3000);
