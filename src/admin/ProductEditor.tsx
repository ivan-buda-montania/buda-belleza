import { Camera, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  MAX_DESCRIPTION,
  parseProduct,
  type AdminProduct,
  type Brand,
  type ProductInput,
} from '../../backend/src/catalog';
import { FormField } from '../components/forms/FormField';
import { Button } from '../components/ui/Button';
import { categoryDefinitions } from '../data/category-definitions';
import { mediaUrl } from '../data/source';
import { cn } from '../lib/cn';
import type { CategorySlug } from '../types/category';
import { createBrand, uploadPhoto } from './api';
import { Dialog, ErrorNote, errorMessage } from './Dialog';
import { toInput } from './model';
import { preparePhoto } from './photo';

const NEW_BRAND = '__new';

interface ProductEditorProps {
  /** Omit to create a product. */
  product?: AdminProduct;
  brands: Brand[];
  onBrandCreated: (brand: Brand) => void;
  /** Rejects with a readable message when it cannot be saved. */
  onSave: (input: ProductInput, message: string) => Promise<void>;
  onClose: () => void;
}

const emptyProduct: ProductInput = {
  id: '',
  name: '',
  categorySlug: 'tintes',
  visible: true,
  featured: false,
  deleted: false,
  rev: 0,
};

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="bg-ink-50 text-ink-900 flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl px-4 text-sm font-semibold">
      {label}
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="bg-ink-300 peer-checked:bg-brand-600 peer-focus-visible:outline-brand-600 relative h-7 w-12 shrink-0 rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 after:absolute after:top-1 after:left-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5"
      />
    </label>
  );
}

export function ProductEditor({
  product,
  brands,
  onBrandCreated,
  onSave,
  onClose,
}: ProductEditorProps) {
  const [draft, setDraft] = useState<ProductInput>(product ? toInput(product) : emptyProduct);
  const [price, setPrice] = useState(product?.price?.toString() ?? '');
  const [brandChoice, setBrandChoice] = useState(product?.brandId ?? '');
  const [newBrand, setNewBrand] = useState('');
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const update = (changes: Partial<ProductInput>) => setDraft((now) => ({ ...now, ...changes }));

  const choosePhoto = async (file?: File) => {
    if (!file) return;
    setError('');
    try {
      const blob = await preparePhoto(file);
      setPhoto({ blob, preview: URL.createObjectURL(blob) });
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const amount = price.trim().replace(/,/g, '');
      const input: ProductInput = {
        ...draft,
        id: draft.id.trim(),
        price: amount ? Number(amount) : undefined,
        brandId: undefined,
      };
      // Checked before creating the brand or uploading, so a typo leaves nothing behind.
      const problem = parseProduct(input, new Set());
      if (typeof problem === 'string') throw new Error(problem);

      if (brandChoice === NEW_BRAND) {
        const brand = await createBrand(newBrand);
        onBrandCreated(brand);
        setBrandChoice(brand.id);
        input.brandId = brand.id;
      } else if (brandChoice) {
        input.brandId = brandChoice;
      }
      if (photo) {
        input.image = await uploadPhoto(photo.blob);
        update({ image: input.image });
        setPhoto(undefined);
      }
      await onSave(input, product ? 'Producto guardado' : 'Producto agregado');
    });
  };

  const preview = photo?.preview ?? (draft.image && mediaUrl(draft.image));

  return (
    <Dialog title={product ? 'Editar producto' : 'Nuevo producto'} onClose={onClose} busy={busy}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <span className="ring-line text-ink-500 grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white ring-1">
            {preview ? (
              <img src={preview} alt="Foto del producto" className="h-full w-full object-contain" />
            ) : (
              <span className="text-xs">Sin foto</span>
            )}
          </span>
          <div className="flex flex-col items-start gap-1">
            <label className="border-ink-300 text-ink-800 hover:border-ink-900 has-focus-visible:outline-brand-600 inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border px-5 text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2">
              <Camera aria-hidden="true" className="h-4 w-4" />
              {preview ? 'Cambiar foto' : 'Tomar o subir foto'}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => {
                  void choosePhoto(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </label>
            {preview && (
              <button
                type="button"
                onClick={() => {
                  setPhoto(undefined);
                  update({ image: undefined });
                }}
                className="text-ink-600 hover:text-danger-700 h-11 cursor-pointer px-5 text-sm font-medium"
              >
                Quitar foto
              </button>
            )}
          </div>
        </div>

        <FormField
          id="producto-nombre"
          name="name"
          label="Nombre"
          required
          value={draft.name}
          onChange={(event) => update({ name: event.target.value })}
        />
        <div className="grid grid-cols-2 gap-3">
          {product ? (
            <div className="flex flex-col gap-2 text-sm">
              <span className="text-ink-800 font-semibold">Clave</span>
              <span className="text-ink-600 flex h-12 items-center wrap-anywhere tabular-nums">
                {product.id}
              </span>
            </div>
          ) : (
            <FormField
              id="producto-clave"
              name="id"
              label="Clave"
              required
              value={draft.id}
              onChange={(event) => update({ id: event.target.value })}
            />
          )}
          <FormField
            id="producto-precio"
            name="price"
            label="Precio (MXN)"
            inputMode="decimal"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
          <FormField
            id="producto-categoria"
            name="category"
            label="Categoría"
            value={draft.categorySlug}
            onChange={(event) => update({ categorySlug: event.target.value as CategorySlug })}
          >
            <select className="h-12 appearance-none pr-9">
              {categoryDefinitions.map((category) => (
                <option key={category.slug} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField
            id="producto-marca"
            name="brand"
            label="Marca"
            value={brandChoice}
            onChange={(event) => setBrandChoice(event.target.value)}
          >
            <select className="h-12 appearance-none pr-9">
              <option value="">Sin marca</option>
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
              <option value={NEW_BRAND}>+ Agregar marca</option>
            </select>
          </FormField>
        </div>
        {brandChoice === NEW_BRAND && (
          <FormField
            id="producto-marca-nueva"
            name="newBrand"
            label="Nombre de la marca nueva"
            required
            value={newBrand}
            onChange={(event) => setNewBrand(event.target.value)}
          />
        )}
        <FormField
          id="producto-descripcion"
          name="description"
          label="Descripción"
          hint={`Opcional. Qué es y para qué sirve, según el empaque. Hasta ${MAX_DESCRIPTION} letras.`}
          value={draft.description ?? ''}
          onChange={(event) => update({ description: event.target.value })}
        >
          <textarea rows={4} className="resize-y py-3" />
        </FormField>
        <div className="grid gap-2 sm:grid-cols-2">
          <Switch
            label="Visible en la tienda"
            checked={draft.visible}
            onChange={(visible) => update({ visible })}
          />
          <Switch
            label="Destacado"
            checked={draft.featured}
            onChange={(featured) => update({ featured })}
          />
          <Switch
            label="Agotado"
            checked={draft.soldOut ?? false}
            onChange={(soldOut) => update({ soldOut })}
          />
        </div>

        <ErrorNote>{error}</ErrorNote>
        <div className={cn('grid gap-2', product && 'grid-cols-[auto_1fr]')}>
          {product && (
            <Button
              variant="ghost"
              size="lg"
              disabled={busy}
              className="text-danger-700! px-5!"
              onClick={() =>
                void run(() => onSave({ ...toInput(product), deleted: true }, 'Producto eliminado'))
              }
            >
              <Trash2 aria-hidden="true" className="h-4 w-4" />
              Eliminar
            </Button>
          )}
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
