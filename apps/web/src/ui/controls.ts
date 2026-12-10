import { h } from './dom.ts';

export interface SliderOptions {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  format?: (value: number) => string;
  /** Fires continuously while dragging. */
  onInput?: (value: number) => void;
  /** Fires once when released. */
  onChange?: (value: number) => void;
}

export interface Slider {
  root: HTMLElement;
  input: HTMLInputElement;
  /** Updates both the thumb and the readout. */
  set: (value: number) => void;
}

export function slider(o: SliderOptions): Slider {
  const format = o.format ?? ((v: number) => String(v));
  const output = h('output', { class: 'control-value', attrs: { for: o.id } }, format(o.value));
  const input = h('input', {
    class: 'form-range',
    attrs: { type: 'range', min: String(o.min), max: String(o.max), step: String(o.step) },
    id: o.id,
    value: String(o.value),
  });
  // Screen readers say the readout ("38%"), not the raw number.
  const show = (v: number) => {
    output.textContent = format(v);
    input.setAttribute('aria-valuetext', format(v));
  };
  show(o.value);
  input.addEventListener('input', () => {
    const v = Number(input.value);
    show(v);
    o.onInput?.(v);
  });
  input.addEventListener('change', () => o.onChange?.(Number(input.value)));
  const root = h('div', { class: 'control' }, h('label', { class: 'control-label', htmlFor: o.id }, o.label), input, output);
  return {
    root,
    input,
    set: (value) => {
      input.value = String(value);
      show(value);
    },
  };
}

export function toggle(id: string, label: string, checked: boolean, onChange: (on: boolean) => void) {
  const input = h('input', {
    class: 'form-check-input',
    type: 'checkbox',
    id,
    checked,
    attrs: { role: 'switch' },
    on: { change: () => onChange(input.checked) },
  });
  return {
    root: h('div', { class: 'form-check form-switch' }, input, h('label', { class: 'form-check-label', htmlFor: id }, label)),
    input,
  };
}

export function select(
  id: string,
  label: string,
  options: ReadonlyArray<readonly [string, string]>,
  value: string,
  onChange: (v: string) => void,
) {
  const element = h(
    'select',
    { class: 'form-select form-select-sm', id, on: { change: () => onChange(element.value) } },
    ...options.map(([v, text]) => h('option', { value: v }, text)),
  );
  element.value = value;
  return {
    root: h('div', { class: 'control control-select' }, h('label', { class: 'control-label', htmlFor: id }, label), element),
    element,
  };
}

export function button(label: string, onClick: () => void, variant = 'outline-light'): HTMLButtonElement {
  return h('button', { type: 'button', class: `btn btn-sm btn-${variant}`, on: { click: onClick } }, label);
}

/** A Bootstrap accordion whose sections open independently. */
export function accordion(id: string, sections: Array<{ title: string; body: Node[]; open?: boolean }>): HTMLElement {
  return h(
    'div',
    { class: 'accordion accordion-flush', id },
    ...sections.map(({ title, body, open }, i) => {
      const collapseId = `${id}-${i}`;
      return h(
        'section',
        { class: 'accordion-item' },
        h(
          'h3',
          { class: 'accordion-header' },
          h(
            'button',
            {
              type: 'button',
              class: `accordion-button${open ? '' : ' collapsed'}`,
              attrs: {
                'data-bs-toggle': 'collapse',
                'data-bs-target': `#${collapseId}`,
                'aria-expanded': String(!!open),
                'aria-controls': collapseId,
              },
            },
            title,
          ),
        ),
        h(
          'div',
          { id: collapseId, class: `accordion-collapse collapse${open ? ' show' : ''}` },
          h('div', { class: 'accordion-body' }, ...body),
        ),
      );
    }),
  );
}

export const percent = (v: number) => `${Math.round(v * 100)}%`;
export const decibels = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)} dB`;
export function clockTime(t: number): string {
  const minutes = Math.floor(t * 24 * 60) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
