import Tooltip from 'bootstrap/js/dist/tooltip';
import type { Action } from '../input/InputManager.ts';
import type { ViewMode } from '../player/camera.ts';
import type { MoveMode } from '../player/Player.ts';
import { clockTime } from './controls.ts';
import { $ } from './dom.ts';
import { setIcon } from './icons.ts';

export interface Telemetry {
  altitude: number;
  time: number;
  build: string;
  fps: number;
  tier: string;
  speed: number;
}

export class Hud {
  private readonly root = $('#hud');
  private readonly fields = {
    altitude: $('#t-altitude'),
    time: $('#t-time'),
    build: $('#t-build'),
    perf: $('#t-perf'),
    speed: $('#t-speed'),
  };
  private readonly hint = $('#hint');

  constructor(onAction: (action: Action) => void) {
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-action]')) {
      button.addEventListener('click', (e) => {
        // Release focus after a mouse click so Space jumps rather than pressing the button again.
        if (e.detail > 0) button.blur();
        onAction(button.dataset.action as Action);
      });
      // Tooltips stick to the screen after a tap, so only offer them to pointers that can hover.
      if (button.title && window.matchMedia('(hover: hover)').matches) {
        new Tooltip(button, { placement: 'bottom', trigger: 'hover focus', delay: { show: 400, hide: 0 } });
      }
    }
    $('#now-playing').addEventListener('click', () => onAction('mixer'));
  }

  show(): void {
    this.root.classList.remove('d-none');
  }

  setHidden(hidden: boolean): void {
    this.root.classList.toggle('hud-hidden', hidden);
  }

  setCinematic(on: boolean): void {
    this.root.classList.toggle('hud-cinematic', on);
    $('#letterbox').classList.toggle('on', on);
    this.press('film', on);
  }

  setMusic(playing: boolean, title: string, subtitle: string): void {
    $('#track-title').textContent = title;
    $('#track-sub').textContent = subtitle;
    const button = $<HTMLButtonElement>('[data-action="music"]', this.root);
    setIcon(button, playing ? 'musicOn' : 'musicOff');
    this.press('music', playing);
  }

  setView(view: ViewMode): void {
    this.press('view', view === 'third');
  }

  setMode(mode: MoveMode): void {
    setIcon($('[data-action="mode"]', this.root), mode === 'walk' ? 'walk' : 'fly');
    this.press('mode', mode === 'walk');
    this.root.classList.toggle('walking', mode === 'walk');
  }

  setPanel(open: string | null): void {
    for (const name of ['mixer', 'world', 'journal', 'gallery']) this.press(name, name === open);
    this.root.classList.toggle('panel-open', open !== null);
  }

  telemetry(t: Telemetry): void {
    const { fields } = this;
    fields.altitude.textContent = `${Math.round(t.altitude)} m`;
    fields.time.textContent = clockTime(t.time);
    fields.build.textContent = t.build;
    fields.perf.textContent = `${t.fps} fps, ${t.tier}`;
    fields.speed.textContent = `×${t.speed.toFixed(1)}`;
  }

  setHint(text: string): void {
    if (this.hint.textContent !== text) this.hint.textContent = text;
  }

  private press(action: string, on: boolean): void {
    const button = this.root.querySelector(`[data-action="${action}"]`);
    button?.classList.toggle('active', on);
    button?.setAttribute('aria-pressed', String(on));
  }
}
