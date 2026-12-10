import '@fontsource/cinzel/latin-400.css';
import '@fontsource/cinzel/latin-600.css';
import '@fontsource/rajdhani/latin-500.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import '@fontsource/rajdhani/latin-ext-500.css';
import './styles/main.scss';
import { App } from './app/App.ts';
import { loadSettings, type Settings } from './app/settings.ts';
import { $ } from './ui/dom.ts';
import { hydrateIcons } from './ui/icons.ts';

const enter = $<HTMLButtonElement>('#enter');
const status = $('#load-status');
const bar = $('#load-bar');
const error = $('#load-error');
const quality = $<HTMLSelectElement>('#opt-quality');
const music = $<HTMLInputElement>('#opt-music');
const ambience = $<HTMLInputElement>('#opt-ambience');

function fail(message: string): void {
  error.textContent = message;
  error.classList.remove('d-none');
  enter.disabled = false;
}

function hasWebGl2(): boolean {
  return !!document.createElement('canvas').getContext('webgl2');
}

hydrateIcons();
const saved = loadSettings();
quality.value = String(saved.quality);
music.checked = saved.music;
ambience.checked = saved.ambience;

if (!hasWebGl2()) {
  fail(
    'This browser cannot draw the mountain: WebGL 2 is off or unsupported. Try a current Chrome, Edge, Firefox or Safari, with hardware acceleration on.',
  );
  enter.disabled = true;
} else {
  const app = new App($<HTMLCanvasElement>('#world-canvas'));
  // Opt-in handle for debugging and end-to-end tests: add ?debug to the address.
  if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { __cmr: app });
  enter.addEventListener('click', () => {
    enter.disabled = true;
    error.classList.add('d-none');
    bar.parentElement!.classList.add('active');
    const options = {
      quality: (quality.value === 'auto' ? 'auto' : Number(quality.value)) as Settings['quality'],
      music: music.checked,
      ambience: ambience.checked,
    };
    app
      .enter(options, (message, value) => {
        status.textContent = message;
        bar.style.width = `${Math.round(value * 100)}%`;
      })
      .then(() => {
        const loading = $('#loading');
        loading.classList.add('leaving');
        window.setTimeout(() => loading.remove(), 1200);
        $<HTMLCanvasElement>('#world-canvas').focus();
      })
      .catch((e: unknown) => {
        console.error(e);
        fail(`The mountain could not be built: ${e instanceof Error ? e.message : String(e)}`);
      });
  });
}
