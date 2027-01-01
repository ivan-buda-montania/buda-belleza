import { useParams } from 'react-router-dom';
import { Breadcrumbs } from '../components/layout/Breadcrumbs';
import { ButtonLink } from '../components/ui/Button';
import { publishedGuides } from '../data/guide-pages';
import { guides } from '../data/guides';
import { NotFoundPage } from './NotFoundPage';

export function GuidePage() {
  const { slug } = useParams<{ slug: string }>();
  const guide = publishedGuides().find((published) => published.slug === slug);
  if (!guide) return <NotFoundPage />;
  const { sections, links } = guides[guide.slug];

  return (
    <article aria-labelledby="guia-title" className="shell pt-4 pb-10 sm:pt-8">
      <Breadcrumbs />
      <div className="max-w-prose">
        <h1 id="guia-title" className="font-display text-display-lg text-ink-900 mt-1 font-medium">
          {guide.title}
        </h1>
        <p className="text-ink-600 mt-2">{guide.summary}</p>
        <p className="text-ink-600 mt-2 text-sm">Revisada por {guide.reviewedBy}</p>
        {sections.map((section) => (
          <section key={section.heading}>
            <h2 className="font-display text-display-sm text-ink-900 mt-8 font-medium">
              {section.heading}
            </h2>
            {section.body.map((paragraph) => (
              <p key={paragraph} className="text-ink-700 mt-3 leading-relaxed">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
        <div className="mt-8 flex flex-wrap gap-2.5">
          {links.map((link) => (
            <ButtonLink key={link.to} to={link.to} variant="outline">
              {link.label}
            </ButtonLink>
          ))}
        </div>
      </div>
    </article>
  );
}
