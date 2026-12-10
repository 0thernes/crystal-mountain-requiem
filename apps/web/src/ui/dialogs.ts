import { LIMITS } from '@cmr/core';
import Modal from 'bootstrap/js/dist/modal';
import type { Capture } from '../engine/Engine.ts';
import { $, h } from './dom.ts';
import { toast } from './toasts.ts';

const CONTROLS: Array<[string, string, string, string]> = [
  ['Move', 'W A S D or arrows', 'On-screen stick', 'Left stick'],
  ['Look', 'Drag, R and F', 'Drag', 'Right stick'],
  ['Rise and descend', 'Q and E, or Space and Shift', 'Arrow buttons', 'A and B'],
  ['Walk or fly', 'G', 'Toolbar', 'Press right stick'],
  ['Jump and run (walking)', 'Space and Shift', 'Jump button', 'A and left trigger'],
  ['Flight speed', 'Mouse wheel', '', 'Right trigger boosts'],
  ['Ring a crystal, measure a shard', 'Click', 'Tap', ''],
  ['First or third person', 'V', 'Toolbar', 'Y'],
  ['Music, previous and next piece', 'M, [ and ]', 'Toolbar', 'LB and RB'],
  ['Photograph', 'P', 'Toolbar', 'X'],
  ['Cinematic flight', 'C', 'Toolbar', ''],
  ['Mixer, builds, journal, gallery', 'X, B, J, L', 'Toolbar', 'View button: journal'],
  ['Hide the interface', 'H', 'Toolbar', ''],
  ['This help', '? or F1', 'Toolbar', 'Menu'],
  ['Close or leave', 'Esc', '', 'B or Menu closes a dialog'],
];

export class Dialogs {
  private readonly help = new Modal($('#help-modal'));
  private readonly photo = new Modal($('#photo-modal'));
  private photoUrl: string | null = null;

  constructor(onModal: (open: boolean) => void) {
    $('#help-controls').replaceChildren(
      h(
        'thead',
        {},
        h('tr', {}, ...['Action', 'Keyboard and mouse', 'Touch', 'Gamepad'].map((t) => h('th', { scope: 'col' }, t))),
      ),
      h(
        'tbody',
        {},
        ...CONTROLS.map(([action, ...ways]) =>
          h('tr', {}, h('th', { scope: 'row' }, action), ...ways.map((w) => h('td', {}, w))),
        ),
      ),
    );
    for (const element of [$('#help-modal'), $('#photo-modal')]) {
      element.addEventListener('show.bs.modal', () => onModal(true));
      // `hide` fires as closing starts; waiting for `hidden` would swallow keys during the fade.
      element.addEventListener('hide.bs.modal', () => onModal(false));
    }
  }

  toggleHelp(): void {
    this.help.toggle();
  }

  close(): void {
    this.help.hide();
    this.photo.hide();
  }

  get open(): boolean {
    return document.querySelector('.modal.show') !== null;
  }

  showPhoto(capture: Capture, filename: string, keep: (caption: string) => Promise<void>): void {
    if (this.photoUrl) URL.revokeObjectURL(this.photoUrl);
    this.photoUrl = URL.createObjectURL(capture.blob);
    const image = $<HTMLImageElement>('#photo-image');
    image.src = this.photoUrl;
    const tooLarge = capture.blob.size > LIMITS.photoBytes;
    $('#photo-size').textContent =
      `${capture.width} × ${capture.height} PNG` + (tooLarge ? ', too large for the gallery: save it instead' : '');
    const save = $<HTMLAnchorElement>('#photo-save');
    save.href = this.photoUrl;
    save.download = filename;
    const caption = $<HTMLInputElement>('#photo-caption');
    caption.value = '';
    caption.maxLength = LIMITS.caption;
    const keepButton = $<HTMLButtonElement>('#photo-keep');
    keepButton.disabled = tooLarge;
    keepButton.onclick = async () => {
      keepButton.disabled = true;
      try {
        await keep(caption.value);
        toast('Kept in the gallery');
      } catch (error) {
        toast(error instanceof Error ? error.message : String(error), 'error');
        keepButton.disabled = false;
      }
    };
    this.photo.show();
  }
}
