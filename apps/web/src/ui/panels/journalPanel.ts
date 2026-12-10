import { countFor, DISCOVERIES, type Discovery, type DiscoveryId, type JournalProgress } from '@cmr/core';
import { h } from '../dom.ts';

export class JournalPanel {
  private readonly body: HTMLElement;
  private readonly guide: (id: DiscoveryId | null) => void;

  constructor(body: HTMLElement, guide: (id: DiscoveryId | null) => void) {
    this.body = body;
    this.guide = guide;
  }

  render(progress: JournalProgress, waypoint: DiscoveryId | null, syncNote: string): void {
    // Re-rendering replaces the button a keyboard player is on, so focus moves to its successor.
    const active = document.activeElement;
    const keep =
      active instanceof HTMLElement && this.body.contains(active) && active.matches(':focus-visible')
        ? active.dataset.id
        : undefined;
    const found = DISCOVERIES.filter((d) => progress.unlocked[d.id] !== undefined).length;
    const percent = Math.round((found / DISCOVERIES.length) * 100);
    this.body.replaceChildren(
      h('p', { class: 'mb-1' }, `${found} of ${DISCOVERIES.length} discoveries`),
      h(
        'div',
        {
          class: 'progress mb-3',
          attrs: {
            role: 'progressbar',
            'aria-label': 'Journal',
            'aria-valuenow': String(percent),
            'aria-valuemin': '0',
            'aria-valuemax': '100',
          },
        },
        h('div', { class: 'progress-bar', attrs: { style: `width: ${percent}%` } }),
      ),
      h('ul', { class: 'list-group list-group-flush journal' }, ...DISCOVERIES.map((d) => this.entry(d, progress, waypoint))),
      h('p', { class: 'small text-secondary mt-3 mb-0' }, syncNote),
    );
    if (keep) this.body.querySelector<HTMLElement>(`[data-id="${keep}"]`)?.focus();
  }

  private entry(d: Discovery & { id: DiscoveryId }, progress: JournalProgress, waypoint: DiscoveryId | null): HTMLElement {
    const done = progress.unlocked[d.id] !== undefined;
    const count = countFor(progress, d.id);
    const guiding = waypoint === d.id;
    return h(
      'li',
      { class: `list-group-item d-flex gap-2 align-items-start${done ? ' found' : ''}` },
      h('span', { class: 'journal-mark', attrs: { 'aria-hidden': 'true' } }, done ? '◆' : '◇'),
      h(
        'div',
        { class: 'flex-grow-1' },
        h(
          'span',
          { class: 'journal-title d-block', id: `journal-${d.id}` },
          d.title,
          done ? h('span', { class: 'visually-hidden' }, ', found') : null,
        ),
        h('small', { class: 'text-secondary d-block' }, d.hint),
        d.goal > 1 && !done ? h('small', { class: 'text-info' }, `${count} of ${d.goal}`) : null,
      ),
      d.site && !done
        ? h(
            'button',
            {
              type: 'button',
              class: `btn btn-sm text-nowrap ${guiding ? 'btn-primary' : 'btn-outline-light'}`,
              // Every button says "Guide me", so each is described by the discovery it guides to.
              attrs: { 'aria-pressed': String(guiding), 'aria-describedby': `journal-${d.id}` },
              data: { id: d.id },
              on: { click: () => this.guide(guiding ? null : d.id) },
            },
            guiding ? 'Guiding' : 'Guide me',
          )
        : null,
    );
  }
}
