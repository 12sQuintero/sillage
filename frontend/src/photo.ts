import { Component, computed, input, linkedSignal } from '@angular/core';
import type { Perfume } from '../../shared/perfume';
import { illustration } from '../../shared/images';

@Component({
  selector:'s-photo',
  host:{'[attr.data-family]':'perfume().families[0]'},
  template:`
    <img [src]="src()" [alt]="detail() ? perfume().name : ''" [class.product]="photo()"
      [attr.loading]="detail() ? 'eager' : 'lazy'" decoding="async" (error)="fallback()">
    @if (src().startsWith('/img/family-')) {
      <span class="illustration">Ilustración</span>
    }
  `
})
export class Photo {
  readonly perfume = input.required<Perfume>();
  readonly detail = input(false);
  readonly src = linkedSignal(() => this.perfume().image || illustration(this.perfume()));
  readonly photo = computed(() => this.src().startsWith('/api/photos/'));
  fallback() {
    this.src.set(illustration(this.perfume()));
  }
}
