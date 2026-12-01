import type { Command } from '../core/types';

/**
 * Touch / mouse / keyboard input.
 *
 * A swipe fires the moment the finger has travelled far enough in one
 * direction (not on release), so the bike reacts instantly. The origin then
 * resets, so one long drag can chain several lane changes.
 */
export class SwipeInput {
  enabled = true;
  private start: { x: number; y: number; id: number; last: Command | null } | null = null;
  private threshold = 26;

  constructor(
    target: HTMLElement,
    private emit: (c: Command) => void,
  ) {
    target.style.touchAction = 'none';
    target.addEventListener('pointerdown', this.down, { passive: true });
    target.addEventListener('pointermove', this.move, { passive: true });
    target.addEventListener('pointerup', this.up, { passive: true });
    target.addEventListener('pointercancel', this.up, { passive: true });
    window.addEventListener('keydown', this.key);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  private resize(): void {
    // ~7% of the short screen side, clamped: comfortable on phones and desktops.
    this.threshold = Math.max(18, Math.min(44, Math.min(window.innerWidth, window.innerHeight) * 0.07));
  }

  private isUi(e: Event): boolean {
    return (e.target as HTMLElement | null)?.closest?.('button, .btn, [data-ui]') != null;
  }

  private down = (e: PointerEvent): void => {
    if (!this.enabled || this.isUi(e)) return;
    this.start = { x: e.clientX, y: e.clientY, id: e.pointerId, last: null };
  };

  private move = (e: PointerEvent): void => {
    const s = this.start;
    if (!s || !this.enabled || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (Math.max(ax, ay) < this.threshold) return;
    const cmd: Command = ax > ay ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'duck';
    // One swipe is one action: dragging on in the same direction must not skip lanes.
    // Reversing without lifting the finger (or switching axis) is a new gesture.
    if (cmd !== s.last) this.emit(cmd);
    s.last = cmd;
    s.x = e.clientX;
    s.y = e.clientY;
  };

  private up = (e: PointerEvent): void => {
    if (this.start && e.pointerId === this.start.id) this.start = null;
  };

  private key = (e: KeyboardEvent): void => {
    if (!this.enabled || e.repeat) return;
    const map: Record<string, Command> = {
      ArrowLeft: 'left',
      a: 'left',
      A: 'left',
      ArrowRight: 'right',
      d: 'right',
      D: 'right',
      ArrowUp: 'jump',
      w: 'jump',
      W: 'jump',
      ' ': 'jump',
      ArrowDown: 'duck',
      s: 'duck',
      S: 'duck',
    };
    const c = map[e.key];
    if (c) {
      e.preventDefault();
      this.emit(c);
    }
  };
}
