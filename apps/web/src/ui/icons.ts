/** Only the Bootstrap Icons the interface uses, bundled as inline SVG. */
import arrowRepeat from 'bootstrap-icons/icons/arrow-repeat.svg?raw';
import badge3d from 'bootstrap-icons/icons/badge-3d.svg?raw';
import book from 'bootstrap-icons/icons/book.svg?raw';
import camera from 'bootstrap-icons/icons/camera.svg?raw';
import clipboard from 'bootstrap-icons/icons/clipboard.svg?raw';
import compass from 'bootstrap-icons/icons/compass.svg?raw';
import download from 'bootstrap-icons/icons/download.svg?raw';
import eye from 'bootstrap-icons/icons/eye.svg?raw';
import eyeSlash from 'bootstrap-icons/icons/eye-slash.svg?raw';
import film from 'bootstrap-icons/icons/film.svg?raw';
import fullscreen from 'bootstrap-icons/icons/arrows-fullscreen.svg?raw';
import globe from 'bootstrap-icons/icons/globe2.svg?raw';
import images from 'bootstrap-icons/icons/images.svg?raw';
import musicOff from 'bootstrap-icons/icons/volume-mute.svg?raw';
import musicOn from 'bootstrap-icons/icons/music-note-beamed.svg?raw';
import pause from 'bootstrap-icons/icons/pause-fill.svg?raw';
import play from 'bootstrap-icons/icons/play-fill.svg?raw';
import question from 'bootstrap-icons/icons/question-lg.svg?raw';
import record from 'bootstrap-icons/icons/record-circle.svg?raw';
import skipEnd from 'bootstrap-icons/icons/skip-end-fill.svg?raw';
import skipStart from 'bootstrap-icons/icons/skip-start-fill.svg?raw';
import sliders from 'bootstrap-icons/icons/sliders.svg?raw';
import stop from 'bootstrap-icons/icons/stop-fill.svg?raw';
import trash from 'bootstrap-icons/icons/trash3.svg?raw';
import walk from 'bootstrap-icons/icons/person-walking.svg?raw';
import wind from 'bootstrap-icons/icons/send.svg?raw';

const ICONS = {
  arrowRepeat,
  badge3d,
  book,
  camera,
  clipboard,
  compass,
  download,
  eye,
  eyeSlash,
  film,
  fullscreen,
  globe,
  images,
  musicOff,
  musicOn,
  pause,
  play,
  question,
  record,
  skipEnd,
  skipStart,
  sliders,
  stop,
  trash,
  walk,
  fly: wind,
};

export type IconName = keyof typeof ICONS;

/** A decorative icon; the surrounding control carries the accessible name. */
export function icon(name: IconName): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  // Safe: build-time SVG files from the bootstrap-icons package, never user input.
  span.innerHTML = ICONS[name];
  return span;
}

export function setIcon(host: Element, name: IconName): void {
  host.querySelector('.icon')?.replaceWith(icon(name));
}

/** Fills every `[data-icon]` placeholder in static markup. */
export function hydrateIcons(root: ParentNode = document): void {
  for (const element of root.querySelectorAll<HTMLElement>('[data-icon]')) {
    element.prepend(icon(element.dataset.icon as IconName));
  }
}
