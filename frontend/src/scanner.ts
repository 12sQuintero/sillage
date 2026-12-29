import { Component, ElementRef, HostListener, input, OnDestroy, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Perfume } from '../../shared/perfume';
import { Icon } from './icon';
import { Photo } from './photo';
import type { Match } from './recognition';

@Component({
  selector:'s-scanner',
  imports:[RouterLink, Photo, Icon],
  templateUrl:'./scanner.html',
  styleUrl:'./scanner.css'
})
export class Scanner implements OnDestroy {
  readonly catalog = input.required<Perfume[]>();
  readonly chosen = output<void>();
  readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  readonly preview = viewChild.required<ElementRef<HTMLCanvasElement>>('preview');
  readonly state = signal<'idle'|'opening'|'live'|'processing'|'results'>('idle');
  readonly error = signal('');
  readonly matches = signal<Match[]>([]);
  readonly mode = signal('');
  readonly percent = (score:number)=>Math.round(score*100);
  private stream?: MediaStream;
  private job = new AbortController();

  private stopCamera() {
    this.stream?.getTracks().forEach(track=>track.stop());
    this.stream = undefined;
    this.video().nativeElement.srcObject = null;
  }

  ngOnDestroy() {
    this.job.abort();
    this.stream?.getTracks().forEach(track=>track.stop());
  }

  @HostListener('document:visibilitychange')
  pauseCamera() {
    if (document.hidden && (this.state()==='live' || this.state()==='opening')) this.reset();
  }

  reset() {
    this.job.abort();
    this.job = new AbortController();
    this.stopCamera();
    this.preview().nativeElement.width = 1;
    this.state.set('idle');
    this.error.set('');
    this.matches.set([]);
  }

  async camera(native: HTMLInputElement) {
    this.reset();
    if (!navigator.mediaDevices?.getUserMedia) return native.click();
    const signal = this.job.signal;
    this.state.set('opening');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video:{facingMode:{ideal:'environment'}, width:{ideal:1600}, height:{ideal:1600}},audio:false
      });
      if (signal.aborted) {
        stream.getTracks().forEach(track=>track.stop());
        return;
      }
      this.stream = stream;
      const video = this.video().nativeElement;
      video.srcObject = stream;
      await video.play();
      if (!signal.aborted) this.state.set('live');
    } catch {
      if (signal.aborted) return;
      this.reset();
      this.error.set('No se pudo abrir la cámara. Revisa los permisos o elige una foto de la galería.');
    }
  }

  async upload(input:HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.reset();
    const signal = this.job.signal;
    try {
      if (file.size>25*1024*1024 || !/^image\/(jpeg|png|webp|avif|heic|heif)$/i.test(file.type)) throw Error();
      const image = await createImageBitmap(file);
      try {
        if (!signal.aborted) this.scan(image,image.width,image.height);
      } finally { image.close(); }
    } catch {
      if (!signal.aborted) this.error.set('No se pudo leer la foto. Prueba con una imagen JPG, PNG o WebP de hasta 25 MB.');
    }
  }

  capture() {
    const video = this.video().nativeElement;
    this.scan(video,video.videoWidth,video.videoHeight,video.clientWidth/video.clientHeight);
  }

  private scan(source:CanvasImageSource,width:number,height:number,aspect=width/height) {
    if (!width || !height) return;
    const canvas = this.preview().nativeElement;
    const w = Math.min(width,height*aspect), h = Math.min(height,width/aspect);
    const scale = Math.min(1400/Math.max(w,h),2);
    canvas.width = Math.max(1,Math.round(w*scale));
    canvas.height = Math.max(1,Math.round(h*scale));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(source,(width-w)/2,(height-h)/2,w,h,0,0,canvas.width,canvas.height);
    this.stopCamera();
    this.state.set('processing');
    void this.analyze(canvas);
  }

  private async analyze(canvas:HTMLCanvasElement) {
    const signal = this.job.signal;
    const timeout = window.setTimeout(()=>{
      if (!signal.aborted) {
        this.reset();
        this.error.set('La descarga está tardando demasiado. Comprueba tu conexión e inténtalo de nuevo.');
      }
    },90000);
    try {
      const {recognize} = await import('./recognition');
      if (signal.aborted) return;
      const result = await recognize(canvas,this.catalog(),signal);
      if (signal.aborted) return;
      this.matches.set(result.matches);
      this.mode.set(result.mode);
      this.state.set('results');
    } catch {
      if (signal.aborted) return;
      this.reset();
      this.error.set('No se pudo iniciar el escáner. La primera búsqueda necesita conexión y un navegador compatible.');
    } finally { window.clearTimeout(timeout); }
  }
}
