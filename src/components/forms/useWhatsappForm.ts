import { useRef, useState, type FormEvent } from 'react';
import { buildWhatsappHref } from '../../lib/whatsapp';
import type { FieldChangeEvent } from './FormField';

type Errors<T> = Partial<Record<keyof T, string>>;

interface WhatsappFormOptions<T> {
  initial: T;
  /** Keys in DOM order, so focus lands on the first invalid field. */
  validate: (values: T) => Errors<T>;
  buildMessage: (values: T) => string;
}

/**
 * Form that ends in a WhatsApp chat. The site has no backend and never learns whether the
 * message was sent, so the UI must only say that WhatsApp was opened.
 */
export function useWhatsappForm<T extends Record<keyof T, string>>({
  initial,
  validate,
  buildMessage,
}: WhatsappFormOptions<T>) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors<T>>({});
  const [href, setHref] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const handleChange = (event: FieldChangeEvent) => {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validate(values);
    setErrors(nextErrors);
    const firstInvalid = Object.keys(nextErrors)[0];
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    const nextHref = buildWhatsappHref(buildMessage(values));
    window.open(nextHref, '_blank', 'noopener,noreferrer');
    setHref(nextHref);
  };

  return { values, errors, href, formRef, handleChange, handleSubmit, edit: () => setHref(null) };
}
