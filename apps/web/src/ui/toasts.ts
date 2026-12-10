import Toast from 'bootstrap/js/dist/toast';
import { $, h } from './dom.ts';

const MAX_VISIBLE = 3;

export type ToastKind = 'info' | 'discovery' | 'error';

/** Short notices stacked at the top of the screen, announced politely to screen readers. */
export function toast(message: string, kind: ToastKind = 'info', delay = 2800): void {
  const stack = $('#toasts');
  const element = h(
    'div',
    // The stack is the live region, so a notice needs no role of its own; an error interrupts.
    { class: `toast toast-${kind}`, attrs: kind === 'error' ? { role: 'alert' } : {} },
    h('div', { class: 'toast-body' }, message),
  );
  stack.append(element);
  while (stack.children.length > MAX_VISIBLE) stack.firstElementChild!.remove();
  element.addEventListener('hidden.bs.toast', () => element.remove());
  new Toast(element, { delay: kind === 'info' ? delay : delay + 2200 }).show();
}
