import {
  clamp,
  decodeBuild,
  DEFAULT_PRESET,
  encodeBuild,
  findDiscovery,
  findPreset,
  mulberry32,
  passesGate,
  PRESETS,
  sampleNormal,
  SITES,
  TAU,
  type DiscoveryId,
  type Observation,
  type ParamKey,
  type WorldBuild,
} from '@cmr/core';
import Collapse from 'bootstrap/js/dist/collapse';
import Offcanvas from 'bootstrap/js/dist/offcanvas';
import { type LineSegments, Raycaster, Vector2, Vector3 } from 'three';
import { AudioEngine } from '../audio/AudioEngine.ts';
import { Engine } from '../engine/Engine.ts';
import { AdaptiveQuality, TIERS, type TierIndex } from '../engine/quality.ts';
import { JournalTracker } from '../game/JournalTracker.ts';
import { InputManager, type Action } from '../input/InputManager.ts';
import { LifeSystem } from '../life/LifeSystem.ts';
import { MysticSystem } from '../mystic/MysticSystem.ts';
import { api } from '../net/api.ts';
import { updateCamera } from '../player/camera.ts';
import { FilmDirector } from '../player/film.ts';
import { Player } from '../player/Player.ts';
import { Compass, type Waypoint } from '../ui/compass.ts';
import { Dialogs } from '../ui/dialogs.ts';
import { $ } from '../ui/dom.ts';
import { Hud } from '../ui/Hud.ts';
import { GalleryPanel } from '../ui/panels/galleryPanel.ts';
import { JournalPanel } from '../ui/panels/journalPanel.ts';
import { MixerPanel } from '../ui/panels/mixerPanel.ts';
import { WorldPanel } from '../ui/panels/worldPanel.ts';
import { toast } from '../ui/toasts.ts';
import type { BuildContext } from '../world/context.ts';
import { createRain } from '../world/rain.ts';
import { U } from '../world/uniforms.ts';
import { World } from '../world/World.ts';
import { createSaver, loadSettings, type Settings } from './settings.ts';

type PanelName = 'mixer' | 'world' | 'journal' | 'gallery';

const isTouch = () => matchMedia('(pointer: coarse)').matches;

/** Wires every system together and runs the game loop. */
export class App {
  private readonly settings: Settings = loadSettings();
  private readonly save = createSaver(() => this.settings);
  private readonly engine: Engine;
  private readonly world: World;
  private readonly life: LifeSystem;
  private readonly mystic: MysticSystem;
  private readonly rain: LineSegments;
  private readonly player = new Player();
  private readonly film = new FilmDirector();
  private readonly input: InputManager;
  private readonly audio = new AudioEngine(() => this.settings.mix);
  private readonly journal: JournalTracker;
  private readonly hud: Hud;
  private readonly dialogs: Dialogs;
  private readonly compass: Compass;
  private readonly mixerPanel: MixerPanel;
  private readonly worldPanel: WorldPanel;
  private readonly journalPanel: JournalPanel;
  private readonly galleryPanel: GalleryPanel;
  private readonly panels: Record<PanelName, Offcanvas>;
  private readonly raycaster = new Raycaster();
  private readonly viewDirection = new Vector3();
  private readonly right = new Vector3();

  private current: WorldBuild = { presetId: DEFAULT_PRESET.id, name: DEFAULT_PRESET.name, params: { ...DEFAULT_PRESET.params } };
  private builtTier: TierIndex = 1;
  private readonly adaptive = new AdaptiveQuality(1);
  private ready = false;
  private building = false;
  private uiHidden = false;
  private clock = 0;
  private last = performance.now();
  private frameTime = 1 / 60;
  private gateReadyAt = 0;
  private lastRung = -1;
  private appliedWater = 0;
  private errorReported = false;
  private syncTimer: number | undefined;
  private syncNote = 'Progress is saved in this browser.';
  private readonly timers = { sound: 0, chime: 0, jelly: 0, hud: 0, compass: 0, journal: 0, meters: 0, hint: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas);
    this.world = new World(this.engine.scene, this.engine.renderer);
    this.life = new LifeSystem(this.engine.scene);
    this.mystic = new MysticSystem(this.engine.scene, this.world.lighting.sites);
    this.rain = createRain(this.engine.scene);

    this.hud = new Hud((a) => this.act(a));
    this.dialogs = new Dialogs((open) => {
      this.input.enabled = this.ready && !open;
      if (open) this.input.release();
    });
    this.compass = new Compass($<HTMLCanvasElement>('#compass-canvas'), $('#waypoint-label'));
    this.input = new InputManager(canvas, {
      action: (a) => this.act(a),
      tap: (x, y) => this.tap(x, y),
      wheel: (direction) => {
        this.player.speed = clamp(this.player.speed * (direction > 0 ? 1.14 : 0.88), 0.25, 5);
        toast(`Speed ×${this.player.speed.toFixed(2)}`, 'info', 900);
      },
      activity: () => this.film.active && this.stopFilm(),
    });
    this.input.bindJoystick($('#joystick'), $('#joystick-knob'));
    this.input.bindHoldButtons($('#touch-buttons'));

    this.journal = new JournalTracker(
      () => this.settings.journal,
      (progress) => (this.settings.journal = progress),
      {
        unlocked: (d) => {
          toast(`Discovery: ${d.title}`, 'discovery');
          this.audio.ring(0, 0.8);
          if (this.settings.waypoint === d.id) this.settings.waypoint = null;
        },
        changed: () => {
          this.save();
          this.renderJournal();
          this.scheduleSync();
        },
      },
    );

    this.mixerPanel = new MixerPanel($('#mixer-body'), this.audio, () => this.settings, this.save);
    this.worldPanel = new WorldPanel($('#world-body'), {
      build: () => this.current,
      setParam: (key, value) => this.setParam(key, value),
      loadBuild: (build) => void this.loadBuild(build),
      rebuild: () => void this.loadBuild(this.current, { keepPosition: true }),
      settings: () => this.settings,
      save: this.save,
      setQuality: (q) => this.setQuality(q),
      applyLens: () => this.applyLens(),
      applyComfort: () => this.applyComfort(),
    });
    this.journalPanel = new JournalPanel($('#journal-body'), (id) => {
      this.settings.waypoint = id;
      this.save();
      this.renderJournal();
    });
    this.galleryPanel = new GalleryPanel($('#gallery-body'), () => this.settings, this.save);
    this.panels = this.createPanels();
    // Accordion sections are wired by Bootstrap's data API once the module is loaded.
    void Collapse;

    // Listening counts by the clock, not by frames: the music keeps playing while the tab is hidden.
    let heardAt = performance.now();
    window.setInterval(() => {
      const now = performance.now();
      const seconds = Math.min(5, (now - heardAt) / 1000);
      heardAt = now;
      if (this.ready && this.audio.playing) this.journal.listen(seconds, this.audio.song.id);
    }, 1000);

    this.audio.onChange = () => {
      this.mixerPanel.sync();
      if (this.audio.ready) this.hud.setMusic(this.audio.playing, this.audio.song.title, this.audio.song.subtitle);
    };

    window.addEventListener('blur', () => this.input.release());
    // A share link pasted into a running game changes only the #fragment, which does not reload the page.
    window.addEventListener('hashchange', () => {
      const shared = this.ready ? this.sharedBuild() : null;
      if (shared) void this.loadBuild(shared);
    });
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.ready = false;
      toast('The graphics system restarted. Reloading…', 'error');
    });
    canvas.addEventListener('webglcontextrestored', () => location.reload());

    this.hud.setView(this.settings.view);
    this.player.mode = this.settings.moveMode;
    this.hud.setMode(this.player.mode);
    this.applyComfort();
    this.renderJournal();
    requestAnimationFrame(this.loop);
  }

  /** Called from the Enter button, so the browser allows audio to start. */
  async enter(
    options: { quality: Settings['quality']; music: boolean; ambience: boolean },
    progress: (message: string, value: number) => void,
  ): Promise<void> {
    Object.assign(this.settings, options);
    this.settings.mix.ambienceLevel = options.ambience ? this.settings.mix.ambienceLevel || 1 : 0;
    this.save();
    if (options.music || options.ambience) {
      progress('Tuning the orchestra', 0.05);
      try {
        await this.audio.init();
      } catch (error) {
        console.warn('Audio could not start', error);
        toast('Audio is unavailable in this browser', 'error');
      }
    }
    this.builtTier = options.quality === 'auto' ? (isTouch() ? 3 : 1) : options.quality;
    this.adaptive.reset(this.builtTier);
    this.engine.applyQuality(this.builtTier);

    const shared = this.sharedBuild();
    let step = 0.1;
    await this.loadBuild(shared ?? this.current, {
      silent: true,
      progress: (message) => progress(message, (step = Math.min(0.95, step + 0.04))),
    });
    progress('Ready', 1);
    this.ready = true;
    this.input.enabled = true;
    this.hud.show();
    this.applyLens();
    this.setView(this.settings.view);
    if (options.music && this.audio.ready) await this.audio.playTrack(findPreset(this.current.presetId)?.track ?? 0);
    toast(shared ? `Welcome to ${shared.name}` : 'Press ? for controls, J for your journal', 'info', 4200);
    void this.syncJournal();
  }

  private sharedBuild(): WorldBuild | null {
    const code = location.hash.slice(1);
    if (!code) return null;
    try {
      return decodeBuild(decodeURIComponent(code));
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), 'error');
      return null;
    }
  }

  // ---------------------------------------------------------------- world

  async loadBuild(
    build: WorldBuild,
    options: { silent?: boolean; keepPosition?: boolean; progress?: (message: string) => void } = {},
  ): Promise<void> {
    if (this.building) return;
    this.building = true;
    const veil = $('#veil');
    const progress = options.progress ?? ((message: string) => (veil.dataset.status = message));
    try {
      if (this.film.active) this.stopFilm();
      if (!options.silent) {
        veil.dataset.status = `Travelling to ${build.name}`;
        veil.classList.add('on');
        await new Promise((r) => setTimeout(r, this.settings.reduceMotion ? 50 : 600));
      }
      this.current = { presetId: build.presetId, name: build.name, params: { ...build.params } };
      const tier = TIERS[this.engine.tier];
      this.builtTier = this.engine.tier;
      const params = this.current.params;
      this.life.dispose();
      this.mystic.dispose();
      U.uWindTravel.value = 0;
      await this.world.build(params, tier, progress);
      const ctx: BuildContext = {
        scene: this.engine.scene,
        hf: this.world.heightfield,
        params,
        tier,
        snowLine: this.world.snowLine,
        colliders: this.world.colliders,
        rnd: mulberry32(params.seed * 7 + 3),
        progress,
      };
      await this.mystic.build(ctx);
      await this.life.build({ ...ctx, rnd: mulberry32(params.seed * 3 + 11) });
      this.appliedWater = params.water;
      this.lastRung = -1;
      this.compass.setTerrain(this.world.heightfield, params.water, this.world.snowLine);
      if (!options.keepPosition) this.spawn();
      this.world.sky.refreshEnvironment(params.time, true);
      this.worldPanel.sync();
      if (findPreset(build.presetId)) this.journal.record('mountains', build.presetId);
      if (!options.silent) {
        const track = findPreset(build.presetId)?.track;
        if (this.audio.playing && track !== undefined && track !== this.audio.songIndex) await this.audio.playTrack(track);
        toast(build.name);
      }
      this.gateReadyAt = this.clock + 8;
      if (location.hash) history.replaceState(null, '', `#${encodeBuild(this.current)}`);
    } catch (error) {
      console.error(error);
      toast(`The mountain could not be built: ${error instanceof Error ? error.message : error}`, 'error');
      if (options.silent) throw error;
    } finally {
      this.building = false;
      requestAnimationFrame(() => veil.classList.remove('on'));
    }
  }

  /** A gently sloped spot south of the massif with an open view toward it. */
  private spawn(): void {
    const { colliders, heightfield } = this.world;
    const water = this.current.params.water;
    // Tree crowns reach far past their trunks, so require room around and ahead.
    const clearView = (x: number, z: number) => {
      const length = Math.hypot(x, z);
      if (colliders.near(x, z, 14).length > 0) return false;
      for (let d = 8; d <= 32; d += 8) {
        if (colliders.near(x - (x / length) * d, z - (z / length) * d, 7).length > 0) return false;
      }
      return sampleNormal(heightfield, x, z).y > 0.8;
    };
    let best = { x: -12, z: 128 };
    search: for (let ring = 0; ring < 30; ring++) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * TAU;
        const x = -12 + Math.cos(a) * ring * 3;
        const z = 128 + Math.sin(a) * ring * 3;
        if (clearView(x, z)) {
          best = { x, z };
          break search;
        }
      }
    }
    const ground = Math.max(this.world.heightAt(best.x, best.z), water);
    const height = this.player.mode === 'walk' ? 1.7 : 14;
    this.player.place(best.x, ground + height, best.z, Math.atan2(best.x, best.z));
    this.engine.camera.position.copy(this.player.position);
  }

  private setParam(key: ParamKey, value: number): void {
    this.current.params[key] = value;
  }

  // ---------------------------------------------------------------- actions

  private act(action: Action): void {
    if (!this.ready) return;
    if (this.film.active && action !== 'film' && action !== 'photo') this.stopFilm();
    switch (action) {
      case 'view':
        this.setView(this.settings.view === 'first' ? 'third' : 'first');
        break;
      case 'mode':
        this.toggleMode();
        break;
      case 'music':
        void this.audio.toggle(findPreset(this.current.presetId)?.track ?? 0).catch(() => toast('Audio is unavailable', 'error'));
        break;
      case 'next':
        void this.audio.playTrack(this.audio.songIndex + 1);
        break;
      case 'prev':
        void this.audio.playTrack(this.audio.songIndex - 1);
        break;
      case 'photo':
        void this.photograph();
        break;
      case 'film':
        if (this.film.active) this.stopFilm();
        // The flight path is laid over the terrain, so it waits until there is one.
        else if (!this.building) this.startFilm();
        break;
      case 'hideUi':
        this.setUiHidden(!this.uiHidden);
        break;
      case 'help':
        this.dialogs.toggleHelp();
        break;
      case 'mixer':
      case 'world':
      case 'journal':
      case 'gallery':
        this.togglePanel(action);
        break;
      case 'fullscreen':
        this.toggleFullscreen();
        break;
      case 'escape':
        this.escape();
        break;
    }
  }

  private escape(): void {
    if (this.dialogs.open) this.dialogs.close();
    else if (document.querySelector('.offcanvas.show')) for (const p of Object.values(this.panels)) p.hide();
    else if (this.uiHidden) this.setUiHidden(false);
  }

  private setView(view: Settings['view']): void {
    this.settings.view = view;
    this.mystic.wisp.setVisible(view === 'third' && !this.film.active);
    if (view === 'third') this.engine.camera.position.copy(this.player.position);
    this.hud.setView(view);
    this.save();
  }

  private toggleMode(): void {
    this.player.mode = this.player.mode === 'fly' ? 'walk' : 'fly';
    this.settings.moveMode = this.player.mode;
    this.hud.setMode(this.player.mode);
    this.save();
    toast(this.player.mode === 'walk' ? 'On foot: Space jumps, Shift runs' : 'Flying: Q and E change height');
  }

  private startFilm(): void {
    this.film.start(this.clock, (x, z) => this.world.heightAt(x, z), this.current.params.water);
    for (const p of Object.values(this.panels)) p.hide();
    this.mystic.wisp.setVisible(false);
    this.hud.setCinematic(true);
    this.input.release();
    toast('Cinematic flight. Any movement returns control.');
  }

  private stopFilm(): void {
    if (!this.film.active) return;
    this.film.stop();
    this.hud.setCinematic(false);
    const { position, rotation } = this.engine.camera;
    this.player.place(position.x, position.y, position.z, rotation.y, rotation.x);
    this.mystic.wisp.setVisible(this.settings.view === 'third');
  }

  private setUiHidden(hidden: boolean): void {
    const fromHud = document.activeElement?.closest('#hud') != null;
    this.uiHidden = hidden;
    this.hud.setHidden(hidden);
    if (hidden) for (const p of Object.values(this.panels)) p.hide();
    // The focused button just disappeared, so a keyboard player is handed to its counterpart.
    if (fromHud) $<HTMLElement>(hidden ? '#hud .show-ui' : '#hud .toolbar [data-action="hideUi"]').focus();
  }

  private togglePanel(name: PanelName): void {
    if (this.uiHidden) this.setUiHidden(false);
    for (const [other, panel] of Object.entries(this.panels)) if (other !== name) panel.hide();
    this.panels[name].toggle();
  }

  private createPanels(): Record<PanelName, Offcanvas> {
    const names: PanelName[] = ['mixer', 'world', 'journal', 'gallery'];
    const entries = names.map((name) => {
      const element = $(`#panel-${name}`);
      element.addEventListener('show.bs.offcanvas', () => {
        this.hud.setPanel(name);
        if (name === 'world') void this.worldPanel.refreshLibrary();
        if (name === 'gallery') void this.galleryPanel.refresh();
        if (name === 'journal') this.renderJournal();
        if (name === 'mixer') this.mixerPanel.sync();
      });
      element.addEventListener('hidden.bs.offcanvas', () => {
        if (!document.querySelector('.offcanvas.show, .offcanvas.showing')) this.hud.setPanel(null);
      });
      return [name, new Offcanvas(element)] as const;
    });
    return Object.fromEntries(entries) as Record<PanelName, Offcanvas>;
  }

  private toggleFullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => toast('Fullscreen is not available here', 'error'));
  }

  private async photograph(): Promise<void> {
    if (this.building) return;
    try {
      const capture = await this.engine.capture();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      this.journal.record('photo');
      this.dialogs.showPhoto(capture, `crystal-mountain-${this.current.presetId}-${stamp}.png`, async (caption) => {
        const saved = await api.uploadPhoto(capture.blob, caption);
        this.settings.tokens[saved.id] = saved.deleteToken;
        this.save();
      });
    } catch (error) {
      toast(error instanceof Error ? error.message : 'The photograph failed', 'error');
    }
  }

  /** Click or tap on the world: measure a shard or ring a crystal. */
  private tap(clientX: number, clientY: number): void {
    if (!this.ready || this.building) return;
    const ndc = new Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.engine.camera);
    const hit = this.mystic.pick(this.raycaster);
    if (!hit) return;
    if (hit.kind === 'shard') {
      const result = this.mystic.shards!.measureShard(hit.index, this.clock);
      const partner = result.outcome === 'up' ? 'down' : 'up';
      toast(`Measured ${result.outcome}. Its partner reads ${partner}, however far away.`);
      this.audio.ring(ndc.x, 0.6);
      this.journal.record('entangle');
    } else {
      U.uPing.value.set(hit.point.x, hit.point.y, hit.point.z, this.clock);
      this.audio.ring(ndc.x, 0.7);
      this.journal.record('resonance', `${this.current.params.seed}-${hit.index}`);
    }
  }

  // ---------------------------------------------------------------- settings

  private setQuality(quality: Settings['quality']): void {
    this.settings.quality = quality;
    this.save();
    const tier = quality === 'auto' ? (isTouch() ? 3 : 1) : quality;
    this.adaptive.reset(tier);
    this.applyTier(tier, 1);
    toast(quality === 'auto' ? 'Quality adjusts automatically' : `Quality: ${TIERS[tier].name}. Rebuild to change density.`);
  }

  private applyTier(tier: TierIndex, scale: number): void {
    this.engine.applyQuality(tier, scale);
    this.world.lighting.setShadows(TIERS[tier].shadows, TIERS[tier].shadowMap);
    this.life.setGrassFraction(TIERS[tier].grass / TIERS[this.builtTier].grass);
    this.applyLens();
  }

  private applyLens(): void {
    const lens = this.settings.lens;
    const post = this.engine.post;
    post.uniform('uRays').value = TIERS[this.engine.tier].rays ? lens.rays : 0;
    post.uniform('uGrain').value = lens.grain;
    post.uniform('uCA').value = lens.aberration;
    post.uniform('uVignette').value = lens.vignette;
    this.engine.camera.fov = lens.fov;
    this.engine.camera.updateProjectionMatrix();
  }

  private applyComfort(): void {
    document.body.classList.toggle('reduce-motion', this.settings.reduceMotion);
  }

  // ---------------------------------------------------------------- journal

  private renderJournal(): void {
    this.journalPanel.render(this.settings.journal, this.settings.waypoint, this.syncNote);
  }

  private scheduleSync(): void {
    window.clearTimeout(this.syncTimer);
    this.syncTimer = window.setTimeout(() => void this.syncJournal(), 3000);
  }

  private async syncJournal(): Promise<void> {
    try {
      const record = await api.syncJournal(this.settings.playerId, this.settings.journal);
      this.journal.merge(record.progress);
      this.syncNote = 'Synced with the server.';
      this.save();
    } catch {
      this.syncNote = 'Progress is saved in this browser. Run the server to sync it.';
    }
    this.renderJournal();
  }

  private waypoint(): Waypoint | null {
    const id = this.settings.waypoint;
    if (!id) return null;
    const discovery = findDiscovery(id as DiscoveryId);
    if (!discovery.site) return null;
    const site = SITES[discovery.site];
    const point =
      id === 'summit'
        ? this.world.summit
        : id === 'singularity'
          ? this.mystic.singularityCenter
          : id === 'ruins'
            ? (this.mystic.ruinCenters[0] ?? { x: site.x, y: 0, z: site.z })
            : { x: site.x, y: 0, z: site.z };
    return { label: discovery.title, position: point };
  }

  // ---------------------------------------------------------------- loop

  private readonly loop = (now: number): void => {
    requestAnimationFrame(this.loop);
    const real = Math.max(0, (now - this.last) / 1000);
    const dt = Math.min(0.05, real);
    this.last = now;
    if (!this.ready) return;
    try {
      this.step(dt);
      // Frame statistics use real time, but ignore long gaps such as a hidden tab.
      if (real < 0.5) {
        this.frameTime += (real - this.frameTime) * 0.05;
        if (this.settings.quality === 'auto' && !this.building && !document.hidden) {
          const change = this.adaptive.sample(real);
          if (change) this.applyTier(change.tier, change.scale);
        }
      }
    } catch (error) {
      if (!this.errorReported) {
        this.errorReported = true;
        console.error(error);
        toast('Something went wrong while drawing. Details are in the console.', 'error');
      }
    }
  };

  private step(dt: number): void {
    this.clock += dt;
    const t = this.clock;
    const params = this.current.params;
    const { camera } = this.engine;
    if (params.daySpeed > 0) params.time = (params.time + (dt * params.daySpeed) / 1440) % 1;
    if (this.building) {
      this.engine.render();
      return;
    }

    const controls = this.input.read();
    if (this.film.active) {
      this.film.update(dt, t, camera);
      this.player.position.copy(camera.position);
      this.player.velocity.set(0, 0, 0);
    } else {
      this.player.look(controls.yaw, controls.pitch);
      this.player.update(dt, controls.move, {
        heightAt: (x, z) => this.world.heightAt(x, z),
        water: params.water,
        colliders: this.world.colliders,
      });
      updateCamera(camera, this.player, this.settings.view, dt, (x, z) => this.world.heightAt(x, z), params.water);
    }
    camera.getWorldDirection(this.viewDirection);
    this.applyAtmosphere(dt, t);

    const position = this.player.position;
    this.life.update(dt, t, position, this.player.horizontalSpeed);
    for (const kind of this.mystic.update(dt, t, camera, this.viewDirection, position)) {
      this.journal.record('observer', kind);
      toast('The wavefunction collapsed where you looked');
    }
    this.checkGate();
    this.updateSound(dt, t);
    this.updateJournal(dt);
    this.updateInterface(dt);
    this.engine.render();
  }

  private applyAtmosphere(dt: number, t: number): void {
    const params = this.current.params;
    const { camera, post, renderer } = this.engine;
    const glitch = this.settings.reduceFlashing ? Math.min(params.glitch, 0.15) : params.glitch;
    U.uTime.value = t;
    U.uPlayer.value.copy(this.player.position);
    U.uCamPos.value.copy(camera.position);
    U.uCamDir.value.copy(this.viewDirection);
    U.uAurora.value = params.aurora;
    U.uGlitch.value = glitch;
    U.uWind.value = params.wind;
    U.uWindTravel.value += params.wind * dt;
    U.uRain.value = params.rain;
    U.uVein.value = params.vein;
    U.uLey.value = params.ley;
    U.uMist.value = params.mist;
    U.uRelief.value = params.relief;
    this.rain.visible = params.rain > 0.01;
    if (params.water !== this.appliedWater) {
      this.appliedWater = params.water;
      this.world.setWaterLevel(params.water);
      this.compass.setTerrain(this.world.heightfield, params.water, this.world.snowLine);
    }
    renderer.toneMappingExposure = this.world.lighting.update(params, this.player.position, this.settings.lens.exposure);
    this.world.sky.dome.position.copy(camera.position);
    // Reflections follow the day cycle. This only re-bakes once the hour has moved noticeably.
    this.world.sky.refreshEnvironment(params.time);

    const sun = new Vector3().copy(U.uSunDir.value).multiplyScalar(600).add(camera.position).project(camera);
    const visible = sun.z < 1 && U.uSunDir.value.y > -0.06 && Math.abs(sun.x) < 1.6 && Math.abs(sun.y) < 1.6;
    post.uniform<Vector2>('uSunScreen').value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5);
    const rays = post.uniform('uSunVis');
    rays.value += ((visible ? 1 : 0) - rays.value) * 0.05;
    post.uniform('uTime').value = t;
    post.uniform('uGlitch').value = glitch;
    const letterbox = post.uniform('uLetterbox');
    letterbox.value += ((this.film.active ? 0.11 : 0) - letterbox.value) * 0.04;
    post.bloom.strength = this.settings.lens.bloom * (0.9 + (1 - U.uDay.value) * 0.25);
  }

  private checkGate(): void {
    if (this.film.active || this.clock < this.gateReadyAt) return;
    if (!passesGate(this.player.position, this.mystic.gateCenter, this.mystic.gateYaw)) return;
    this.gateReadyAt = this.clock + 10;
    this.journal.record('gate');
    const index = PRESETS.findIndex((p) => p.id === this.current.presetId);
    const next = PRESETS[(index + 1) % PRESETS.length]!;
    void this.loadBuild({ presetId: next.id, name: next.name, params: { ...next.params } });
  }

  /** Stereo position of a world point relative to where the camera faces. */
  private panTo(point: Vector3): number {
    this.right.set(-this.viewDirection.z, 0, this.viewDirection.x).normalize();
    const dx = point.x - this.engine.camera.position.x;
    const dz = point.z - this.engine.camera.position.z;
    const length = Math.hypot(dx, dz) || 1;
    return clamp((dx * this.right.x + dz * this.right.z) / length, -1, 1);
  }

  private updateSound(dt: number, t: number): void {
    if (!this.audio.ready) return;
    const params = this.current.params;
    const p = this.player.position;
    if ((this.timers.sound += dt) > 0.1) {
      this.timers.sound = 0;
      this.audio.updateAmbience(t, {
        speed: this.player.velocity.length() / 12,
        altitude: p.y,
        waterLevel: params.water,
        lakeDistance: Math.hypot(p.x - SITES.lake.x, p.z - SITES.lake.z) - SITES.lake.r,
        gateDistance: this.mystic.gateCenter.distanceTo(p),
        wind: params.wind,
        rain: params.rain,
        aurora: params.aurora,
        night: 1 - U.uDay.value,
      });
    }
    if ((this.timers.chime += dt) > 0.4 && !this.film.active) {
      this.timers.chime = 0;
      const index = this.mystic.crystals?.touching(p) ?? -1;
      if (index >= 0 && index !== this.lastRung) {
        const center = this.mystic.crystals!.crystals[index]!.center;
        U.uPing.value.set(center.x, center.y, center.z, t);
        this.audio.ring(this.panTo(center), 0.45);
        this.journal.record('resonance', `${params.seed}-${index}`);
      }
      this.lastRung = index;
    }
    if ((this.timers.jelly += dt) > 0.35) {
      this.timers.jelly = 0;
      for (const jelly of this.life.jellies?.pulsesNear(t, this.engine.camera.position, 28) ?? []) {
        this.audio.plop(this.panTo(jelly), clamp(1 - jelly.distanceTo(this.engine.camera.position) / 28, 0.05, 0.5));
      }
    }
  }

  private updateJournal(dt: number): void {
    if ((this.timers.journal += dt) < 0.2 || this.film.active) return;
    const elapsed = this.timers.journal;
    this.timers.journal = 0;
    const observation: Observation = {
      position: this.player.position,
      walking: this.player.mode === 'walk',
      waterLevel: this.current.params.water,
      summit: this.world.summit,
      monolithGround: this.mystic.monolithGround,
      singularity: this.mystic.singularityCenter,
      ruins: this.mystic.ruinCenters,
      night: 1 - U.uDay.value,
      aurora: this.current.params.aurora,
      lookUp: this.viewDirection.y,
    };
    this.journal.observe(elapsed, observation);
    const gentle = this.player.mode === 'walk' && this.player.horizontalSpeed < 5;
    if (gentle && this.life.stags.some((s) => s.state !== 'flee' && s.position.distanceTo(this.player.position) < 7)) {
      this.journal.record('companion');
    }
  }

  private updateInterface(dt: number): void {
    const params = this.current.params;
    if ((this.timers.compass += dt) > 0.05) {
      this.timers.compass = 0;
      const yaw = Math.atan2(-this.viewDirection.x, -this.viewDirection.z);
      this.compass.draw(this.player.position, yaw, this.waypoint());
    }
    if ((this.timers.hud += dt) > 0.25) {
      this.timers.hud = 0;
      this.hud.telemetry({
        altitude: this.player.position.y,
        time: params.time,
        build: this.current.name,
        fps: Math.round(1 / Math.max(this.frameTime, 1e-3)),
        tier: TIERS[this.engine.tier].name,
        speed: this.player.speed,
      });
      if (document.querySelector('#panel-world.show')) this.worldPanel.syncTime(params);
    }
    if ((this.timers.hint += dt) > 1) {
      this.timers.hint = 0;
      this.hud.setHint(this.hint());
    }
    if ((this.timers.meters += dt) > 0.07 && document.querySelector('#panel-mixer.show')) {
      this.timers.meters = 0;
      this.mixerPanel.tick();
    }
  }

  private hint(): string {
    if (this.mystic.gateCenter.distanceTo(this.player.position) < 35) return 'Pass through the gate to reach the next mountain.';
    if (this.mystic.orbitals.some((o) => o.collapse > 0.1)) return 'Keep looking: the wavefunction is collapsing.';
    const movement =
      this.player.mode === 'walk'
        ? 'Space jumps, Shift runs. Walk gently to meet the stags.'
        : 'WASD to move, drag to look, Q and E for height.';
    const tips = [
      movement,
      'Click a crystal to ring it, or a floating shard to measure it.',
      'Press J for your journal, ? for every control.',
    ];
    return tips[Math.floor(this.clock / 14) % tips.length]!;
  }
}
