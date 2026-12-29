import { CreditCard, FileText, MessageCircle, Truck } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FormField } from '../components/forms/FormField';
import { useWhatsappForm } from '../components/forms/useWhatsappForm';
import { WhatsappHandoff } from '../components/forms/WhatsappHandoff';
import { WhatsAppIcon } from '../components/icons/SocialIcons';
import { Accordion } from '../components/ui/Accordion';
import { Button } from '../components/ui/Button';
import { CREDIT_DAYS, FREE_SHIPPING_MXN } from '../data/business';
import { faqs } from '../data/institutional';
import { formatPrice } from '../lib/format';
import { wholesaleWhatsappMessage, type WholesaleRequest } from '../lib/whatsapp';

const benefits = [
  { icon: MessageCircle, label: 'Precio acordado contigo por WhatsApp, según tu lista' },
  { icon: Truck, label: `Envío gratis en pedidos desde ${formatPrice(FREE_SHIPPING_MXN)}` },
  { icon: CreditCard, label: `Crédito a ${CREDIT_DAYS} días` },
  { icon: FileText, label: 'Factura CFDI si la necesitas' },
];

const giros = ['Salón', 'Barbería', 'Estudio de uñas', 'Spa', 'Tienda', 'Independiente', 'Otro'];

const initial: WholesaleRequest = { nombre: '', negocio: '', ciudad: '', giro: '', interes: '' };

function validate(values: WholesaleRequest) {
  const errors: Partial<Record<keyof WholesaleRequest, string>> = {};
  if (!values.nombre.trim()) errors.nombre = 'Escribe tu nombre.';
  if (!values.ciudad.trim()) errors.ciudad = 'Dinos en qué ciudad estás.';
  return errors;
}

export function ClientsPage() {
  const { values, errors, href, formRef, handleChange, handleSubmit, edit } = useWhatsappForm({
    initial,
    validate,
    buildMessage: wholesaleWhatsappMessage,
  });

  useEffect(() => {
    document.title = 'Precio de mayoreo — Buda Belleza';
  }, []);

  return (
    <div className="flex flex-col gap-12 pt-6 pb-10 sm:gap-16 sm:pt-12">
      <section
        aria-labelledby="mayoreo-title"
        className="shell grid gap-7 lg:grid-cols-[1fr_1.4fr] lg:gap-14"
      >
        <div>
          <h1 id="mayoreo-title" className="font-display text-display-lg text-ink-900 font-medium">
            Precio de mayoreo para tu negocio
          </h1>
          <p className="text-ink-600 mt-3 max-w-md leading-relaxed">
            Cuéntanos qué necesitas y seguimos en WhatsApp. No pedimos RFC ni documentos.
          </p>
          <ul className="mt-6 flex flex-col gap-3.5">
            {benefits.map((benefit) => (
              <li key={benefit.label} className="text-ink-800 flex items-center gap-3 text-sm">
                <benefit.icon aria-hidden="true" className="text-brand-600 h-5 w-5 shrink-0" />
                {benefit.label}
              </li>
            ))}
          </ul>
        </div>

        {href ? (
          <WhatsappHandoff href={href} onEdit={edit} />
        ) : (
          <form
            ref={formRef}
            noValidate
            onSubmit={handleSubmit}
            aria-labelledby="mayoreo-title"
            className="bg-surface rounded-panel ring-ink-900/[0.06] grid gap-5 p-5 shadow-[var(--shadow-e1)] ring-1 sm:grid-cols-2 sm:p-8"
          >
            <FormField
              id="may-nombre"
              name="nombre"
              label="Nombre"
              autoComplete="name"
              required
              value={values.nombre}
              onChange={handleChange}
              error={errors.nombre}
            />
            <FormField
              id="may-ciudad"
              name="ciudad"
              label="Ciudad"
              autoComplete="address-level2"
              required
              value={values.ciudad}
              onChange={handleChange}
              error={errors.ciudad}
            />
            <FormField
              id="may-negocio"
              name="negocio"
              label="Negocio (opcional)"
              autoComplete="organization"
              value={values.negocio}
              onChange={handleChange}
            />
            <FormField
              id="may-giro"
              name="giro"
              label="Giro (opcional)"
              value={values.giro}
              onChange={handleChange}
            >
              <select className="h-12 appearance-none pr-11">
                <option value="">Selecciona una opción</option>
                {giros.map((giro) => (
                  <option key={giro} value={giro}>
                    {giro}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField
              id="may-interes"
              name="interes"
              label="¿Qué productos te interesan? (opcional)"
              value={values.interes}
              onChange={handleChange}
              className="sm:col-span-2"
            >
              <textarea rows={3} className="resize-y py-3" />
            </FormField>
            <Button type="submit" size="lg" className="sm:col-span-2 sm:justify-self-start">
              <WhatsAppIcon className="h-5 w-5" aria-hidden="true" />
              Continuar en WhatsApp
            </Button>
            <p className="text-ink-500 text-xs leading-relaxed sm:col-span-2">
              Usamos tus datos solo para atender tu solicitud. Consulta el{' '}
              <Link to="/aviso-de-privacidad" className="text-brand-700 font-semibold underline">
                aviso de privacidad
              </Link>
              .
            </p>
          </form>
        )}
      </section>

      <section aria-labelledby="faq-title" className="shell">
        <h2 id="faq-title" className="font-display text-display-md text-ink-900 font-medium">
          Preguntas frecuentes
        </h2>
        <Accordion className="mt-5" items={faqs} />
      </section>
    </div>
  );
}
