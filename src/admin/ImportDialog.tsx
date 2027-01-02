import { Download, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import type { AdminProduct, Brand, ProductInput } from '../../backend/src/catalog';
import { Button } from '../components/ui/Button';
import type { CustomCategory } from '../types/category';
import { Dialog, ErrorNote, errorMessage } from './Dialog';
import { planImport, type ImportPlan } from './excel-plan';

const PREVIEW_LIMIT = 100;

interface ImportDialogProps {
  products: AdminProduct[];
  brands: Brand[];
  categories: CustomCategory[];
  onSave: (inputs: ProductInput[], message: string) => Promise<void>;
  onClose: () => void;
}

export function ImportDialog({ products, brands, categories, onSave, onClose }: ImportDialogProps) {
  const [plan, setPlan] = useState<ImportPlan>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const readFile = (file?: File) => {
    if (!file) return;
    setPlan(undefined);
    void run(async () => {
      const { readRows } = await import('./excel');
      setPlan(planImport(await readRows(file), products, brands, categories));
    });
  };

  const added = plan?.rows.filter((row) => row.isNew).length ?? 0;
  const changed = (plan?.rows.length ?? 0) - added;

  return (
    <Dialog title="Cambios con Excel" onClose={onClose} busy={busy}>
      <div className="flex flex-col gap-4">
        <ol className="text-ink-700 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
          <li>Descarga el catálogo actual.</li>
          <li>Cambia precios u otros datos. No cambies la clave. Una celda vacía no borra nada.</li>
          <li>Sube el archivo y revisa los cambios antes de guardar.</li>
        </ol>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const { downloadCatalog } = await import('./excel');
                await downloadCatalog(products, brands, categories);
              })
            }
          >
            <Download aria-hidden="true" className="h-4 w-4" />
            Descargar catálogo
          </Button>
          <label className="bg-ink-900 hover:bg-ink-800 has-focus-visible:outline-brand-600 inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2">
            <FileSpreadsheet aria-hidden="true" className="h-4 w-4" />
            Subir archivo
            <input
              type="file"
              accept=".xlsx"
              disabled={busy}
              className="sr-only"
              onChange={(event) => {
                readFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </label>
        </div>

        <ErrorNote>{error}</ErrorNote>

        {plan && (
          <section aria-label="Vista previa" className="flex flex-col gap-3">
            <p className="text-ink-900 font-semibold">
              Nuevos: {added} · Con cambios: {changed} · Sin cambios: {plan.unchanged}
            </p>
            {plan.errors.length > 0 && (
              <div className="bg-warn-100 text-ink-900 rounded-xl p-4 text-sm">
                <p className="font-semibold">Estas filas no se guardarán:</p>
                <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                  {plan.errors.map((item) => (
                    <li key={`${item.row}-${item.message}`}>
                      Fila {item.row}: {item.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {plan.rows.length > 0 && (
              <>
                <ul className="divide-line border-line max-h-72 divide-y overflow-y-auto rounded-xl border text-sm">
                  {plan.rows.slice(0, PREVIEW_LIMIT).map((row) => (
                    <li key={row.input.id} className="px-4 py-2.5">
                      <span className="text-ink-900 font-medium">{row.input.name}</span>
                      <span className="text-ink-600 block">
                        {row.isNew ? 'Producto nuevo' : row.changes.join(' · ')}
                      </span>
                    </li>
                  ))}
                  {plan.rows.length > PREVIEW_LIMIT && (
                    <li className="text-ink-600 px-4 py-2.5">
                      y {plan.rows.length - PREVIEW_LIMIT} más
                    </li>
                  )}
                </ul>
                <Button
                  size="lg"
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      onSave(
                        plan.rows.map((row) => row.input),
                        `${plan.rows.length} productos guardados`,
                      ),
                    )
                  }
                >
                  {busy ? 'Guardando…' : `Guardar ${plan.rows.length} cambios`}
                </Button>
              </>
            )}
          </section>
        )}
      </div>
    </Dialog>
  );
}
