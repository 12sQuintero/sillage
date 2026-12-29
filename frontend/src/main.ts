import { bootstrapApplication } from '@angular/platform-browser';
import { isDevMode } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { App } from './app';
import { provideRouter, withComponentInputBinding, withHashLocation, withInMemoryScrolling } from '@angular/router';
import { staticPages } from './paths';

bootstrapApplication(App, {
  providers: [
    provideRouter([
      {path:'perfume/:id',loadComponent:()=>import('./perfume-page').then(m=>m.PerfumePage)},
      {path:'',pathMatch:'full',children:[]},
      {path:'**',redirectTo:''}
    ],withComponentInputBinding(),withInMemoryScrolling({scrollPositionRestoration:'enabled'}),
      ...(staticPages ? [withHashLocation()] : [])),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerImmediately'
    })
  ]
}).catch(console.error);
