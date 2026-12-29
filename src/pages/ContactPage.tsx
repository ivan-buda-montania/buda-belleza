import { useEffect } from 'react';
import { FormField } from '../components/forms/FormField';
import { useWhatsappForm } from '../components/forms/useWhatsappForm';
import { WhatsappHandoff } from '../components/forms/WhatsappHandoff';
import { WhatsAppIcon } from '../components/icons/SocialIcons';
import { Button } from '../components/ui/Button';
import { contactWhatsappMessage, type ContactRequest } from '../lib/whatsapp';
import { BranchCard } from '../sections/BranchCard';

const motivos = ['Productos y precios', 'Precio de mayoreo', 'Mi pedido', 'Facturación', 'Otro'];

const initial: ContactRequest = { nombre: '', negocio: '', motivo: '', mensaje: '' };

function validate(values: ContactRequest) {
  const errors: Partial<Record<keyof ContactRequest, string>> = {};
  if (!values.nombre.trim()) errors.nombre = 'Escribe tu nombre.';
  if (!values.motivo) errors.motivo = 'Selecciona un motivo.';
  if (!values.mensaje.trim()) errors.mensaje = 'Escribe tu mensaje.';
  return errors;
}

export function ContactPage() {
  const { values, errors, href, formRef, handleChange, handleSubmit, edit } = useWhatsappForm({
    initial,
    validate,
    buildMessage: contactWhatsappMessage,
  });

  useEffect(() => {
    document.title = 'Contacto — Buda Belleza';
  }, []);

  return (
    <div className="flex flex-col gap-10 pt-6 pb-10 sm:gap-14 sm:pt-12">
      <section
        aria-labelledby="contacto-title"
        className="shell grid gap-6 lg:grid-cols-[1fr_1.4fr] lg:gap-14"
      >
        <div>
          <h1 id="contacto-title" className="font-display text-display-lg text-ink-900 font-medium">
            Escríbenos
          </h1>
          <p className="text-ink-600 mt-3 max-w-md leading-relaxed">
            Llena estos datos y abrimos WhatsApp con tu mensaje listo para enviar.
          </p>
        </div>

        {href ? (
          <WhatsappHandoff href={href} onEdit={edit} />
        ) : (
          <form
            ref={formRef}
            noValidate
            onSubmit={handleSubmit}
            aria-labelledby="contacto-title"
            className="bg-surface rounded-panel ring-ink-900/[0.06] grid gap-5 p-5 shadow-[var(--shadow-e1)] ring-1 sm:grid-cols-2 sm:p-8"
          >
            <FormField
              id="con-nombre"
              name="nombre"
              label="Nombre"
              autoComplete="name"
              required
              value={values.nombre}
              onChange={handleChange}
              error={errors.nombre}
            />
            <FormField
              id="con-negocio"
              name="negocio"
              label="Negocio (opcional)"
              autoComplete="organization"
              value={values.negocio}
              onChange={handleChange}
            />
            <FormField
              id="con-motivo"
              name="motivo"
              label="Motivo"
              required
              value={values.motivo}
              onChange={handleChange}
              error={errors.motivo}
              className="sm:col-span-2"
            >
              <select className="h-12 appearance-none pr-11">
                <option value="">Selecciona una opción</option>
                {motivos.map((motivo) => (
                  <option key={motivo} value={motivo}>
                    {motivo}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField
              id="con-mensaje"
              name="mensaje"
              label="Mensaje"
              required
              value={values.mensaje}
              onChange={handleChange}
              error={errors.mensaje}
              className="sm:col-span-2"
            >
              <textarea rows={4} className="resize-y py-3" />
            </FormField>
            <Button type="submit" size="lg" className="sm:col-span-2 sm:justify-self-start">
              <WhatsAppIcon className="h-5 w-5" aria-hidden="true" />
              Continuar en WhatsApp
            </Button>
          </form>
        )}
      </section>

      <BranchCard />
    </div>
  );
}
