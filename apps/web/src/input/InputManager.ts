import { clamp } from '@cmr/core';
import type { MoveInput } from '../player/Player.ts';

export type Action =
  | 'view'
  | 'mode'
  | 'music'
  | 'next'
  | 'prev'
  | 'photo'
  | 'film'
  | 'hideUi'
  | 'escape'
  | 'help'
  | 'mixer'
  | 'world'
  | 'journal'
  | 'gallery'
  | 'fullscreen';

export interface InputHandlers {
  action: (action: Action) => void;
  /** A click or tap on the world that was not a drag. */
  tap: (clientX: number, clientY: number) => void;
  wheel: (direction: 1 | -1) => void;
  /** Any movement or look input; used to leave cinematic mode. */
  activity: () => void;
}

const HOLD_KEYS: Record<string, string> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyQ: 'rise',
  KeyE: 'sink',
  Space: 'space',
  ShiftLeft: 'shift',
  ShiftRight: 'shift',
  KeyR: 'lookUp',
  KeyF: 'lookDown',
};

const PRESS_KEYS: Record<string, Action> = {
  KeyV: 'view',
  KeyG: 'mode',
  KeyM: 'music',
  BracketRight: 'next',
  BracketLeft: 'prev',
  KeyP: 'photo',
  KeyC: 'film',
  KeyH: 'hideUi',
  Escape: 'escape',
  F1: 'help',
  KeyJ: 'journal',
  KeyX: 'mixer',
  KeyB: 'world',
  KeyL: 'gallery',
};

const GAMEPAD_BUTTONS: Record<number, Action> = {
  2: 'photo',
  3: 'view',
  4: 'prev',
  5: 'next',
  8: 'journal',
  9: 'help',
  11: 'mode',
};

/**
 * True when the focused control needs this key itself. Text fields and lists take every key;
 * sliders, switches and buttons take only theirs, so the game keeps responding after a click on one.
 */
function belongsToControl(target: EventTarget | null, code: string): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const activates = code === 'Space' || code === 'Enter';
  if (target instanceof HTMLButtonElement) return activates;
  if (target instanceof HTMLInputElement) {
    if (target.type === 'range') return /^(Arrow|Home|End|Page)/.test(code);
    if (target.type === 'checkbox' || target.type === 'radio') return activates;
    return true;
  }
  return target.isContentEditable || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA';
}

/** Turns keyboard, pointer, touch joystick and gamepad into one set of controls. */
export class InputManager {
  private readonly held = new Set<string>();
  private readonly touch = new Set<string>();
  private stick = { x: 0, y: 0 };
  private lookDelta = { yaw: 0, pitch: 0 };
  private jumpQueued = false;
  private padPrevious: boolean[] = [];
  /** A pad button that closed a dialog, ignored until it is let go. */
  private dismissedWith: number | null = null;
  private readonly handlers: InputHandlers;
  /** Set false while no world exists, so shortcuts cannot act on an empty scene. */
  enabled = false;

  constructor(canvas: HTMLCanvasElement, handlers: InputHandlers) {
    this.handlers = handlers;
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => this.held.delete(HOLD_KEYS[e.code] ?? ''));
    window.addEventListener('blur', () => this.release());
    this.bindPointer(canvas);
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        // A purely horizontal swipe has no vertical delta and must not change the speed.
        if (this.enabled && e.deltaY !== 0) this.handlers.wheel(e.deltaY > 0 ? -1 : 1);
      },
      { passive: false },
    );
  }

  release(): void {
    this.held.clear();
    this.touch.clear();
    this.stick = { x: 0, y: 0 };
  }

  /** Reads the controls for this frame and consumes one-shot input. */
  read(): { move: MoveInput; yaw: number; pitch: number } {
    const h = (k: string) => (this.held.has(k) || this.touch.has(k) ? 1 : 0);
    const pad = this.readGamepad();
    const move: MoveInput = {
      forward: clamp(h('forward') - h('back') - this.stick.y + pad.forward, -1, 1),
      strafe: clamp(h('right') - h('left') + this.stick.x + pad.strafe, -1, 1),
      turn: 0,
      pitch: clamp(h('lookUp') - h('lookDown'), -1, 1),
      ascend: clamp(h('rise') - h('sink') + h('space') - h('shift') + pad.ascend, -1, 1),
      sprint: !!h('shift') || pad.sprint,
      jump: this.jumpQueued || pad.jump,
    };
    const look = { yaw: this.lookDelta.yaw + pad.yaw, pitch: this.lookDelta.pitch + pad.pitch };
    this.lookDelta = { yaw: 0, pitch: 0 };
    this.jumpQueued = false;
    if (move.forward || move.strafe || move.ascend || move.pitch || Math.abs(pad.yaw) > 0) this.handlers.activity();
    return { move, yaw: look.yaw, pitch: look.pitch };
  }

  /** Virtual joystick for touch: drag the knob inside its base. */
  bindJoystick(base: HTMLElement, knob: HTMLElement): void {
    let id: number | null = null;
    const update = (e: PointerEvent) => {
      const rect = base.getBoundingClientRect();
      const radius = rect.width / 2;
      let x = (e.clientX - rect.left - radius) / radius;
      let y = (e.clientY - rect.top - radius) / radius;
      const length = Math.hypot(x, y);
      if (length > 1) {
        x /= length;
        y /= length;
      }
      this.stick = { x, y };
      knob.style.transform = `translate(${x * radius * 0.6}px, ${y * radius * 0.6}px)`;
    };
    base.addEventListener('pointerdown', (e) => {
      id = e.pointerId;
      base.setPointerCapture(id);
      this.handlers.activity();
      update(e);
    });
    base.addEventListener('pointermove', (e) => {
      if (e.pointerId === id) update(e);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      this.stick = { x: 0, y: 0 };
      knob.style.transform = '';
    };
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
  }

  /** Buttons that act while held, e.g. `data-hold="rise"`. */
  bindHoldButtons(root: HTMLElement): void {
    for (const button of root.querySelectorAll<HTMLElement>('[data-hold]')) {
      const key = button.dataset.hold!;
      const on = (e: PointerEvent) => {
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        this.touch.add(key);
        if (key === 'space') this.jumpQueued = true;
        button.classList.add('active');
        this.handlers.activity();
      };
      const off = () => {
        this.touch.delete(key);
        button.classList.remove('active');
      };
      button.addEventListener('pointerdown', on);
      button.addEventListener('pointerup', off);
      button.addEventListener('pointercancel', off);
      button.addEventListener('lostpointercapture', off);
      button.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  private keyDown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || !this.enabled) return;
    if (e.code !== 'Escape' && belongsToControl(e.target, e.code)) return;
    const help = e.key === '?';
    const hold = HOLD_KEYS[e.code];
    if (hold && !help) {
      e.preventDefault();
      this.held.add(hold);
      if (hold === 'space' && !e.repeat) this.jumpQueued = true;
      this.handlers.activity();
      return;
    }
    const action = help ? 'help' : PRESS_KEYS[e.code];
    if (action && !e.repeat) {
      e.preventDefault();
      this.handlers.action(action);
    }
  }

  private bindPointer(canvas: HTMLCanvasElement): void {
    const drag = { id: null as number | null, x: 0, y: 0, moved: 0, time: 0 };
    canvas.addEventListener('pointerdown', (e) => {
      if (drag.id !== null || !this.enabled) return;
      Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, time: performance.now() });
      canvas.setPointerCapture(e.pointerId);
      this.handlers.activity();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      const sensitivity = e.pointerType === 'touch' ? 0.0045 : 0.0032;
      this.lookDelta.yaw -= dx * sensitivity;
      this.lookDelta.pitch -= dy * sensitivity;
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== drag.id) return;
      drag.id = null;
      if (e.type === 'pointerup' && drag.moved < 8 && performance.now() - drag.time < 400)
        this.handlers.tap(e.clientX, e.clientY);
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  private readGamepad() {
    const none = { forward: 0, strafe: 0, yaw: 0, pitch: 0, ascend: 0, sprint: false, jump: false };
    const pad = navigator.getGamepads?.().find((g) => g?.connected);
    if (!pad) return none;
    const dead = (v = 0) => (Math.abs(v) < 0.15 ? 0 : v);
    const pressed = pad.buttons.map((b) => b.pressed);
    // The button that closed a dialog must not also act in the world (B would dive).
    if (this.dismissedWith !== null) {
      if (!pressed[this.dismissedWith]) this.dismissedWith = null;
      else pressed[this.dismissedWith] = false;
    }
    const edge = (i: number) => pressed[i] && !this.padPrevious[i];
    if (!this.enabled) {
      // A dialog is up: B or Menu closes it, so a pad player is never stuck behind one.
      const close = [1, 9].find(edge);
      if (close !== undefined) {
        this.dismissedWith = close;
        this.handlers.action('escape');
      }
      this.padPrevious = pressed;
      return none;
    }
    for (const [index, action] of Object.entries(GAMEPAD_BUTTONS)) if (edge(Number(index))) this.handlers.action(action);
    const jump = !!edge(0);
    // Held state is read fresh every frame, so a released button never sticks.
    const result = {
      forward: -dead(pad.axes[1]) + (pad.buttons[7]?.value ?? 0),
      strafe: dead(pad.axes[0]),
      yaw: -dead(pad.axes[2]) * 0.045,
      pitch: -dead(pad.axes[3]) * 0.03,
      ascend: (pressed[0] ? 1 : 0) - (pressed[1] ? 1 : 0),
      sprint: !!pressed[6] || !!pressed[10],
      jump,
    };
    this.padPrevious = pressed;
    return result;
  }
}
