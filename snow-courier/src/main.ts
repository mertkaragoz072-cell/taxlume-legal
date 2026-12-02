import './style.css';
import { App } from './app';
import { Autopilot } from './core/bot';
import { runReplay } from './core/replay';
import { preloadModels } from './render/models/glb';

// The Tripo models are loaded first: the first rider is built while the App is constructed.
function boot(): void {
  const canvas = document.getElementById('stage') as HTMLCanvasElement;
  const uiRoot = document.getElementById('ui') as HTMLElement;
  const app = new App(canvas, uiRoot);
  // Handy for automated tests and the browser console (`app.game`, `app.advance(2)`, ...).
  (window as unknown as { app: App; Autopilot: typeof Autopilot }).app = app;
  (window as unknown as { Autopilot: typeof Autopilot; runReplay: typeof runReplay }).Autopilot = Autopilot;
  (window as unknown as { runReplay: typeof runReplay }).runReplay = runReplay;

  app.resize();
  window.addEventListener('resize', () => app.resize());
  // Keep iOS from zooming / selecting; let three.js restore the GL context after a loss (phone call, memory pressure).
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu']) {
    document.addEventListener(ev, (e) => e.preventDefault());
  }
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  window.addEventListener('orientationchange', () => setTimeout(() => app.resize(), 250));

  const params = new URLSearchParams(location.search);
  const q = params.get('q');
  if (q !== null && /^[0-3]$/.test(q)) app.setQualityLock(Number(q));

  app.start();
  void app.load().then(() => {
    if (params.has('autoplay')) {
      app.autopilot = new Autopilot();
      app.startRun();
    } else if (params.has('play')) {
      app.startRun();
    }
    (window as unknown as { ready: boolean }).ready = true;
  });
}

preloadModels().then(boot, boot);
