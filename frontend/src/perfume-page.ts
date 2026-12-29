import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import type { PerfumeDetail, Phase } from '../../shared/profile';
import { App } from './app';
import { Photo } from './photo';
import { Icon } from './icon';
import { asset, perfumeUrl } from './paths';

@Component({
  selector:'s-perfume-page',
  imports:[RouterLink,Photo,Icon],
  templateUrl:'./perfume-page.html',
  styleUrl:'./perfume-page.css'
})
export class PerfumePage {
  readonly asset = asset;
  readonly app = inject(App);
  readonly id = input.required<string>();
  readonly perfume = signal<PerfumeDetail|null>(null);
  readonly error = signal('');
  readonly phase = signal<Phase|'all'>('all');
  readonly failed = signal(new Set<string>());
  readonly charts = [
    {key:'season',title:'Estación',icon:'calendar',labels:['Primavera','Verano','Otoño','Invierno']},
    {key:'time',title:'Momento del día',icon:'sun',labels:['Día','Noche']},
    {key:'weather',title:'Clima',icon:'temp',labels:['Frío','Templado','Cálido']}
  ] as const;
  readonly stages = {top:'Salida',heart:'Corazón',base:'Fondo'};
  readonly max = (values:number[]) => Math.max(...values);
  readonly notes = computed(()=>{
    const list = this.perfume()?.profile.ingredients ?? [];
    const key = this.phase();
    return list.filter(note=>key==='all'||note.phases.includes(key))
      .sort((a,b)=>(b.intensity ?? -1)-(a.intensity ?? -1));
  });
  readonly hasWeights = computed(()=>this.notes().some(note=>note.intensity!==null));
  readonly hasRepresentative = computed(()=>this.notes().some(note=>note.representative));

  constructor(){
    const title = inject(Title);
    const original = title.getTitle();
    inject(DestroyRef).onDestroy(()=>title.setTitle(original));
    effect(onCleanup=>{
      const id = this.id();
      const controller = new AbortController();
      onCleanup(()=>controller.abort());
      this.phase.set('all');
      this.perfume.set(null);
      this.error.set('');
      void fetch(perfumeUrl(id),{
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])
      }).then(async response=>{
        if(response.status===404){
          if(!controller.signal.aborted) this.error.set('No encontramos este perfume.');
          return;
        }
        if(!response.ok) throw Error();
        const p: PerfumeDetail = await response.json();
        if(!p.profile) throw Error();
        if(!controller.signal.aborted) {
          this.perfume.set(p);
          title.setTitle(p.name+' · '+p.brand+' | Sillage');
        }
      }).catch(()=>{
        if(!controller.signal.aborted) this.error.set('No se pudo cargar la ficha. Comprueba tu conexión.');
      });
    });
  }

  missing(name: string) {
    this.failed.update(old=>new Set(old).add(name));
  }
}
