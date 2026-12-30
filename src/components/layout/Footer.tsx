import { Clock, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { branch, branchHoursShort, PHONE, SHOP_NAME, YEARS_IN_BUSINESS } from '../../data/business';
import { socialLinkHref } from '../../lib/whatsapp';
import type { Category } from '../../types/category';
import type { SocialLink } from '../../types/social';
import { socialIconMap } from '../icons/socialIconMap';
import { Logotype } from './Logotype';

interface FooterProps {
  categories: Category[];
  socialLinks: SocialLink[];
}

const companyLinks = [
  { label: 'Precio de mayoreo', to: '/mayoristas' },
  { label: 'Marcas', to: '/marcas' },
  { label: 'Contacto y sucursal', to: '/contacto' },
  { label: 'Aviso de privacidad', to: '/aviso-de-privacidad' },
  { label: 'Términos de venta', to: '/terminos-de-venta' },
  { label: 'Política de envíos', to: '/politica-de-envios' },
];

const linkClass =
  'text-ink-300 flex min-h-11 items-center text-sm transition-colors duration-200 hover:text-white';
const headingClass = 'eyebrow text-gold-300 mb-1.5';

export function Footer({ categories, socialLinks }: FooterProps) {
  return (
    <footer className="bg-ink-950 mt-6 rounded-t-[2rem]">
      <div className="shell grid grid-cols-2 gap-x-6 gap-y-9 py-10 sm:py-14 lg:grid-cols-4">
        <div className="col-span-2 flex flex-col gap-4 lg:col-span-1">
          <Logotype variant="light" />
          <p className="text-ink-300 max-w-sm text-sm leading-relaxed">
            Tienda en línea de {SHOP_NAME}. {YEARS_IN_BUSINESS} años vendiendo productos
            profesionales de belleza a salones, barberías y público en general.
          </p>
          <ul className="flex gap-2.5">
            {socialLinks.map((link) => {
              const Icon = socialIconMap[link.id];
              return (
                <li key={link.id}>
                  <a
                    href={socialLinkHref(link)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${link.label} de Buda Beauty`}
                    className="text-ink-200 grid h-11 w-11 place-items-center rounded-full border border-white/15 transition-colors hover:border-white/40 hover:text-white"
                  >
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </a>
                </li>
              );
            })}
          </ul>
        </div>

        <nav aria-labelledby="footer-categorias">
          <h2 id="footer-categorias" className={headingClass}>
            Categorías
          </h2>
          <ul>
            {categories.map((category) => (
              <li key={category.slug}>
                <Link to={`/categoria/${category.slug}`} className={linkClass}>
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-labelledby="footer-empresa">
          <h2 id="footer-empresa" className={headingClass}>
            Buda Beauty
          </h2>
          <ul>
            {companyLinks.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className={linkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="col-span-2 lg:col-span-1">
          <h2 className={headingClass}>Sucursal</h2>
          <ul className="text-ink-300 flex flex-col gap-3 text-sm">
            <li className="flex gap-2.5">
              <MapPin className="text-gold-400 mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {SHOP_NAME}
                <br />
                {branch.address}
              </span>
            </li>
            <li className="flex gap-2.5">
              <Clock className="text-gold-400 mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {branchHoursShort}
            </li>
            <li>
              <a
                href={PHONE.href}
                className="flex min-h-11 items-center gap-2.5 tabular-nums transition-colors hover:text-white"
              >
                <Phone className="text-gold-400 h-4 w-4 shrink-0" aria-hidden="true" />
                {PHONE.label}
              </a>
            </li>
          </ul>
        </div>
      </div>

      {/* On New Year's Eve the server's year may differ. */}
      <p
        suppressHydrationWarning
        className="text-ink-300 border-t border-white/10 px-5 py-5 text-center text-xs"
      >
        {`© ${new Date().getFullYear()} Buda Beauty · Hecho en México`}
      </p>
    </footer>
  );
}
