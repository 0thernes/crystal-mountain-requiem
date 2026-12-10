import type { PhotoRecord } from '@cmr/core';
import type { Settings } from '../../app/settings.ts';
import { api } from '../../net/api.ts';
import { h } from '../dom.ts';
import { icon } from '../icons.ts';
import { toast } from '../toasts.ts';

export class GalleryPanel {
  private readonly body: HTMLElement;
  private readonly settings: () => Settings;
  private readonly save: () => void;

  constructor(body: HTMLElement, settings: () => Settings, save: () => void) {
    this.body = body;
    this.settings = settings;
    this.save = save;
  }

  async refresh(): Promise<void> {
    this.body.replaceChildren(h('p', { class: 'text-secondary' }, 'Loading…'));
    try {
      const photos = await api.listPhotos();
      this.body.replaceChildren(
        photos.length
          ? h('div', { class: 'row row-cols-1 row-cols-sm-2 g-2' }, ...photos.map((p) => this.card(p)))
          : h('p', { class: 'text-secondary' }, 'No photographs yet. Press P to take one, then keep it in the gallery.'),
      );
    } catch (error) {
      this.body.replaceChildren(h('p', { class: 'text-secondary' }, error instanceof Error ? error.message : String(error)));
    }
  }

  private card(photo: PhotoRecord): HTMLElement {
    const url = api.photoUrl(photo.id);
    const label = photo.caption || new Date(photo.createdAt).toLocaleString();
    const token = this.settings().tokens[photo.id];
    return h(
      'div',
      { class: 'col' },
      h(
        'figure',
        { class: 'photo-card mb-0' },
        h(
          'a',
          { href: url, target: '_blank', rel: 'noopener' },
          h('img', { src: url, alt: label, loading: 'lazy', class: 'img-fluid' }),
        ),
        h(
          'figcaption',
          { class: 'd-flex align-items-center gap-1 small' },
          h('span', { class: 'flex-grow-1 text-truncate' }, label),
          h(
            'a',
            {
              class: 'btn btn-sm btn-link',
              href: url,
              download: `crystal-mountain-${photo.id.slice(0, 8)}.png`,
              attrs: { 'aria-label': `Download ${label}` },
            },
            icon('download'),
          ),
          token
            ? h(
                'button',
                {
                  type: 'button',
                  class: 'btn btn-sm btn-link text-danger',
                  attrs: { 'aria-label': `Delete ${label}` },
                  on: {
                    click: async () => {
                      try {
                        await api.deletePhoto(photo.id, token);
                        delete this.settings().tokens[photo.id];
                        this.save();
                        await this.refresh();
                      } catch (error) {
                        toast(error instanceof Error ? error.message : String(error), 'error');
                      }
                    },
                  },
                },
                icon('trash'),
              )
            : null,
        ),
      ),
    );
  }
}
