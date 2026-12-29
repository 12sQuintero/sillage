import { ChangeDetectorRef, Component, computed, ElementRef, HostListener, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { families, Family, searchText, normalize, Perfume } from '../../shared/perfume';
import { Icon } from './icon';
import { Photo } from './photo';
import { catalogCache, read, save } from './storage';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { perfumeUrl, staticPages } from './paths';
import { Scanner } from './scanner';

type Panel = 'Notas olfativas' | 'Marcas' | 'Filtros' | 'Ficha' | 'Instalar' | 'Menú' | 'Buscar por foto';
type InstallEvent = Event & { prompt(): Promise<void> };
const defaults = { gender: '', type: '', brand: '', note: '' };
const alphabetical = (a: string, b: string) => a.localeCompare(b, 'es');

@Component({
  selector: 'app-root',
  imports: [Icon, Photo, Scanner, RouterOutlet, RouterLink],
  templateUrl: './app.html'
})
export class App {
  readonly detailActive = signal((staticPages ? location.hash.slice(1) : location.pathname).startsWith('/perfume/'));
  private readonly router = inject(Router);
  readonly families = ['Todos', ...families];
  readonly stages = [
    { key: 'top', title: 'Salida' },
    { key: 'heart', title: 'Corazón' },
    { key: 'base', title: 'Fondo' }
  ] as const;
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly changes = inject(ChangeDetectorRef);
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private transition?: ViewTransition;
  readonly catalog = signal<Perfume[]>([]);
  readonly types = computed(() => [...new Set(this.catalog().map(p=>p.type).filter(Boolean))].sort(alphabetical));
  readonly index = computed(() => this.catalog().map(searchText));
  readonly counts = computed(() => {
    const brands = new Map<string,number>(), notes = new Map<string,number>();
    for (const p of this.catalog()) {
      brands.set(p.brand, (brands.get(p.brand) ?? 0) + 1);
      for (const n of new Set(Object.values(p.notes).flat())) notes.set(n, (notes.get(n) ?? 0) + 1);
    }
    return {brands, notes};
  });
  readonly loading = signal(true);
  readonly offline = signal(false);
  readonly storageError = signal(false);
  readonly favorites = signal(read<string[]>('favorites', []));
  readonly memos = signal(read<Record<string, string>>('memos', {}));
  readonly onlyFavorites = signal(false);
  readonly query = signal('');
  readonly family = signal('Todos');
  readonly filters = signal(defaults);
  readonly draft = signal(defaults);
  readonly sort = signal('Destacados');
  readonly panel = signal<Panel>('Menú');
  readonly scanning = signal(false);
  readonly selected = signal<Perfume | null>(null);
  readonly findEntry = signal('');
  readonly installEvent = signal<InstallEvent | null>(null);
  readonly installed = signal(matchMedia('(display-mode: standalone)').matches);
  readonly brands = computed(() => [...this.counts().brands.keys()].sort(alphabetical));
  readonly notes = computed(() => [...this.counts().notes.keys()].sort(alphabetical));
  readonly entries = computed(() => {
    const brands = this.panel() === 'Marcas';
    const list = brands ? this.brands() : this.notes();
    const counts = brands ? this.counts().brands : this.counts().notes;
    const term = normalize(this.findEntry());
    return list.filter(item => normalize(item).includes(term)).map(item => ({ item, count:counts.get(item) }));
  });
  readonly active = computed(() => Object.values(this.filters()).filter(Boolean));
  readonly filtered = computed(() => this.family() !== 'Todos' || this.query().trim() || this.active().length);
  readonly results = computed(() => {
    const f = this.filters();
    const terms = normalize(this.query()).split(' ').filter(Boolean);
    const list = this.catalog().filter((p,i) =>
      (!this.onlyFavorites() || this.favorites().includes(p.id)) &&
      (this.family() === 'Todos' || p.families.includes(this.family() as Family)) &&
      (!f.brand || p.brand === f.brand) && (!f.type || p.type === f.type) &&
      (!f.gender || p.gender === f.gender) && (!f.note || this.hasNote(p, f.note)) &&
      terms.every(term=>this.index()[i].includes(term))
    );
    switch (this.sort()) {
      case 'Nombre A–Z': return list.sort((a,b) => alphabetical(a.name,b.name));
      case 'Más recientes': return list.sort((a,b) => (b.year ?? 0)-(a.year ?? 0));
      case 'Marca A–Z': return list.sort((a,b) => alphabetical(a.brand,b.brand));
      default: return list;
    }
  });
  readonly visibleCount = linkedSignal({source:this.results, computation:()=>24});
  readonly visible = computed(()=>this.results().slice(0,this.visibleCount()));

  constructor() { void this.load(); }

  @HostListener('window:offline')
  disconnected() { this.offline.set(true); }

  @HostListener('window:online')
  async load() {
    this.loading.set(true);
    try {
      const response = await fetch(perfumeUrl(), { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error();
      const data: Perfume[] = await response.json();
      if (!Array.isArray(data) || !data.length) throw new Error();
      this.catalog.set(data);
      // Pages puede responder desde la caché HTTP incluso sin conexión.
      this.offline.set(!navigator.onLine);
      try { await catalogCache(data); } catch { this.storageError.set(true); }
    } catch {
      if (!this.catalog().length) {
        try { this.catalog.set(await catalogCache()); } catch { this.storageError.set(true); }
      }
      this.offline.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  private hasNote(p: Perfume, note: string) {
    return Object.values(p.notes).some(notes => notes.includes(note));
  }

  toggle(id: string) {
    this.favorites.update(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]);
    if (!save('favorites', this.favorites())) this.storageError.set(true);
  }

  writeMemo(id: string, value: string) {
    this.memos.update(all => ({ ...all, [id]: value }));
    if (!save('memos', this.memos())) this.storageError.set(true);
  }

  open(panel: Panel, selected?: Perfume) {
    this.scanning.set(panel === 'Buscar por foto');
    this.panel.set(panel);
    this.selected.set(selected ?? null);
    this.draft.set(this.filters());
    this.findEntry.set('');
    const dialog = this.dialog().nativeElement;
    // La tarjeta y la ficha deben tener la misma imagen antes de la captura.
    this.changes.detectChanges();
    if (!dialog.open) {
      this.toggleDialog(true);
    } else {
      dialog.querySelector<HTMLButtonElement>('.close')?.focus({preventScroll:true});
      dialog.scrollTop = 0;
    }
    dialog.querySelector('.entries')?.scrollTo(0,0);
  }

  close() { this.toggleDialog(false); }

  leavePreview() {
    this.toggleDialog(false,false);
  }

  private toggleDialog(open: boolean, returnToCard = true) {
    if (!open) this.scanning.set(false);
    const dialog = this.dialog().nativeElement;
    const change = () => {
      if (!open) return dialog.close();
      dialog.showModal();
      dialog.scrollTop = 0;
    };
    this.transition?.skipTransition();
    this.transition = undefined;
    dialog.classList.remove('sharing');
    if (dialog.open === open) return;
    // Al cambiar filtros la tarjeta de origen puede desaparecer de la cuadrícula.
    const card = this.selected() && document.querySelector('.card.origin s-photo');
    const rect = card?.getBoundingClientRect();
    if (!returnToCard || this.reducedMotion.matches || !document.startViewTransition ||
        !rect || rect.bottom < 0 || rect.top > innerHeight || (!open && dialog.scrollTop > 0)) {
      change();
      return;
    }
    dialog.classList.add('sharing');
    const transition = document.startViewTransition(() => {
      if (this.transition === transition) change();
    });
    this.transition = transition;
    // Una pulsación rápida puede cancelar la captura antes de que esté lista.
    void transition.ready.catch(() => {});
    void transition.finished.finally(() => {
      if (this.transition === transition) {
        this.transition = undefined;
        dialog.classList.remove('sharing');
      }
    });
  }

  edit(key: keyof typeof defaults, value: string) {
    this.draft.update(f => ({ ...f, [key]: value }));
  }

  reset() {
    this.filters.set(defaults);
    this.family.set('Todos');
    this.query.set('');
  }

  navigate(favorites = false) {
    this.toggleDialog(false, false);
    if (this.detailActive()) void this.router.navigateByUrl('/');
    this.reset();
    this.onlyFavorites.set(favorites);
    this.sort.set('Destacados');
    window.scrollTo(0, 0);
  }

  apply(filters = this.draft()) {
    this.filters.set(filters);
    this.toggleDialog(false, false);
    this.showResults();
  }

  async choose(value: string, key: 'note'|'brand' = this.panel() === 'Marcas' ? 'brand' : 'note') {
    this.reset();
    this.onlyFavorites.set(false);
    this.sort.set('Destacados');
    this.leavePreview();
    if (this.detailActive()) await this.router.navigateByUrl('/');
    this.apply({ ...defaults, [key]: value });
  }

  showResults() {
    requestAnimationFrame(() => document.getElementById('results')?.scrollIntoView({
      block:'start', behavior:this.reducedMotion.matches ? 'instant' : 'smooth'
    }));
  }

  @HostListener('window:beforeinstallprompt', ['$event'])
  prepareInstall(event: Event) {
    event.preventDefault();
    this.installEvent.set(event as InstallEvent);
  }

  @HostListener('window:appinstalled')
  onInstall() { this.installed.set(true); this.close(); }

  async install() {
    const event = this.installEvent();
    if (!event) return this.open('Instalar');
    this.installEvent.set(null);
    try { await event.prompt(); } catch { this.open('Instalar'); }
  }
}
