import { Component, input } from '@angular/core';

const paths: Record<string, string> = {
  camera:'M3 8a2 2 0 0 1 2-2h3l2-3h4l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M18 9h.1',
  gallery:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z M3 17l5-5 5 5 3-3 5 5 M16 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  temp:'M9 14V5a3 3 0 1 1 6 0v9a5 5 0 1 1-6 0M12 9v9m6-12h2m-2 4h2',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4M8 15h1m4 0h1',
  heart: 'M20.8 5.7a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.8-8.5a5.5 5.5 0 0 0 0-7.8Z',
  search: 'M19 10.7a8.3 8.3 0 1 1-16.6 0 8.3 8.3 0 0 1 16.6 0ZM17 17l5 5',
  down: 'M6 9l6 6 6-6',
  close: 'M5 5l14 14M19 5 5 19',
  install: 'M12 2v13m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  filters: 'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  Todos: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  Floral: 'M12 8C8-1 2 4 6 9c-7 0-5 8 1 6-2 7 6 8 5 1 2 7 10 4 6-1 7 1 7-7 0-6 4-6-4-9-6-1ZM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  Amaderado: 'M12 2 5 10h3l-5 6h4l-3 3h16l-3-3h4l-5-6h3zM12 19v3',
  Cítrico: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 5v14M5 12h14M7 7l10 10M17 7 7 17',
  Oriental: 'M12 3c1 6 3 8 9 9-6 1-8 3-9 9-1-6-3-8-9-9 6-1 8-3 9-9ZM19 2v5m-2.5-2.5h5M4 17v4m-2-2h4',
  Fresco: 'M2 7q2.5-3 5 0t5 0 5 0 5 0M2 12q2.5-3 5 0t5 0 5 0 5 0M2 17q2.5-3 5 0t5 0 5 0 5 0',
  Gourmand: 'M5 12a7 7 0 0 1 14 0m-15 0h16l-2 9H6ZM9 15l.5 3M15 15l-.5 3M12 5V3l3-1',
  menu: 'M3 6h18M3 12h18M3 18h18',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  external: 'M14 4h6v6M20 4l-9 9M9 5H4v15h15v-5',
  sort: 'M7 20V4L3 8m14-4v16l4-4'
};

@Component({
  selector: 's-icon',
  template: `<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor"
    stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path [attr.d]="paths[name()]"/></svg>`,
  styles: ':host{display:inline-flex;width:1.25em;flex:none}svg{width:100%;height:auto}'
})
export class Icon {
  readonly name = input.required<string>();
  readonly paths = paths;
}
