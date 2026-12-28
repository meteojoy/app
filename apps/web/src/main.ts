import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { registerWorker } from './app/core/pwa/pwa';

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
registerWorker();
