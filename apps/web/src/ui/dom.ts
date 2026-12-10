type Child = Node | string | number | null | undefined | false;

type Props<E> = Partial<Omit<E, 'children' | 'style' | 'dataset'>> & {
  class?: string;
  attrs?: Record<string, string>;
  data?: Record<string, string>;
  on?: { [K in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[K]) => void };
};

/** Small typed element builder. Text children become text nodes, so user data is never parsed as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  const { class: className, attrs, data, on, ...rest } = props;
  if (className) element.className = className;
  // Attributes first: a range input clamps `value` to whatever min, max and step it has at that moment.
  for (const [name, value] of Object.entries(attrs ?? {})) element.setAttribute(name, value);
  Object.assign(element, rest);
  Object.assign(element.dataset, data);
  for (const [type, handler] of Object.entries(on ?? {})) element.addEventListener(type, handler as EventListener);
  element.append(
    ...children.filter((c): c is Node | string | number => c !== null && c !== undefined && c !== false).map(String_),
  );
  return element;
}

function String_(child: Node | string | number): Node | string {
  return child instanceof Node ? child : String(child);
}

export const $ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
};
