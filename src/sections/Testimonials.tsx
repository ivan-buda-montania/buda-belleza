import { testimonials } from '../data/institutional';

/** Stays hidden until there are real quotes in `data/institutional`. */
export function Testimonials() {
  if (testimonials.length === 0) return null;

  return (
    <section aria-labelledby="clientes-title" className="shell">
      <h2 id="clientes-title" className="font-display text-display-md text-ink-900 font-medium">
        Lo que dicen nuestros clientes
      </h2>
      <ul className="mt-5 grid gap-4 md:grid-cols-2">
        {testimonials.map((testimonial) => (
          <li key={testimonial.id}>
            <figure className="bg-surface rounded-panel ring-ink-900/[0.06] h-full p-6 ring-1">
              <blockquote className="text-ink-800">«{testimonial.quote}»</blockquote>
              <figcaption className="text-ink-600 mt-4 text-sm">
                <span className="text-ink-900 font-semibold">{testimonial.author}</span> ·{' '}
                {testimonial.business}, {testimonial.city}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
}
