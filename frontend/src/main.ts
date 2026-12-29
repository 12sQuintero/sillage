import { bootstrapApplication } from '@angular/platform-browser';
import { isDevMode } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { App } from './app';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';

bootstrapApplication(App, {
  providers: [
    provideRouter([
      {path:'perfume/:id',loadComponent:()=>import('./perfume-page').then(m=>m.PerfumePage)},
      {path:'',pathMatch:'full',children:[]},
      {path:'**',redirectTo:''}
    ],withComponentInputBinding(),withInMemoryScrolling({scrollPositionRestoration:'enabled'})),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerImmediately'
    })
  ]
}).catch(console.error);
