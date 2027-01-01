/**
 * What shoppers do before the app is ready. The server's page shows at once, but on a slow phone
 * its buttons take a moment to work: index.html keeps every tap and every word, and this hands
 * them to the app.
 */
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

declare global {
  interface Window {
    /** Set by index.html. */
    early: {
      types: string[];
      actions: { type: string; target: Element; value?: string }[];
      keep: (event: Event) => void;
    };
  }
}

export function stopKeeping() {
  const { types, keep, actions } = window.early;
  for (const type of types) window.removeEventListener(type, keep, true);
  return actions;
}

const tell = (field: Field, type: string) =>
  field.dispatchEvent(new Event(type, { bubbles: true }));

function write(field: Field, value: string) {
  // React takes over a part of the page as soon as something happens in it.
  tell(field, 'input');
  // Emptied through React and written behind its back: otherwise it would see nothing new.
  field.value = '';
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, value);
  tell(field, 'input');
  tell(field, 'change');
}

/** Call right after the app starts to take over the page. */
export function replay(actions: Window['early']['actions']) {
  const written = new Map<Field, string>();
  const buttons: HTMLButtonElement[] = [];
  for (const { type, target, value = '' } of actions) {
    if (type === 'click') {
      const button = target.closest('button');
      // Impatient taps on the same button are one.
      if (button && button !== buttons.at(-1)) buttons.push(button);
    } else if (!/^(?:checkbox|radio)$/.test((target as Field).type)) {
      written.set(target as Field, value);
    } else if (type === 'change') (target as HTMLInputElement).click();
  }
  for (const [field, value] of written) write(field, value);
  for (const button of buttons) button.click();
}
