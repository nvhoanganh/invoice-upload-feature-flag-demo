import { bootstrapApplication } from '@angular/platform-browser';
import { provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { App } from './app/app';
import { routes } from './app/app.routes';
bootstrapApplication(App, { providers: [provideBrowserGlobalErrorListeners(), provideRouter(routes), provideHttpClient()] })
  .catch(error => console.error('Unable to start Invoice Desk', error));
