# Panel y servidor

Todo lo que necesita `/admin`, como código.

```
Cliente ──► CloudFront ─┬─ /, /categoria/… páginas (Lambda)
                        ├─ /assets/*, *.*   archivos del sitio (S3)
                        ├─ /products/*  fotos (S3)
                        ├─ /catalog/*   catálogo publicado (S3)
Personal ─► Cognito ────┴─ /api/*       API Gateway ► Lambda ► DynamoDB
```

La tienda solo lee `catalog/catalog.json`; nunca consulta la base. Guardar en el panel cambia
DynamoDB y, enseguida, vuelve a escribir ese archivo: no hay que publicar aparte. Si esa escritura falla, el
cambio queda guardado y el panel avisa y ofrece reintentar. El precio a mayoreo aplica desde 6 piezas del
mismo producto (`WHOLESALE_MIN`, en `../src/lib/wholesale.ts`).

Cada página sale del servidor ya escrita, con su título, descripción y dirección oficial, y lo que no
existe responde 404 (`src/pages.ts`; los textos, en `../src/lib/page-head.ts`). El contenido lo
escriben los mismos componentes del sitio (`../src/entry-server.tsx`), y la página lleva dentro el
catálogo con el que se escribió. Si algo falla al escribirla, sale vacía y la escribe el navegador.

CloudFront guarda cada página 5 minutos, así que lo guardado tarda hasta eso en verse. Si el servidor
falla, muestra la última copia hasta por un día. De la dirección solo cuentan los filtros y la búsqueda
(`PAGE_QUERY`): los códigos de campañas no crean copias.

## Probar en esta computadora (sin AWS)

```bash
npm --prefix backend install   # solo la primera vez
npm run admin                  # servidor local; datos en .local/ (no se sube)
npm run admin:site             # en otra terminal: http://localhost:5173/admin
```

Para ver la tienda como en producción, con las páginas escritas por el servidor:

```bash
npm run build:aws && npm run admin -- --site   # http://localhost:5190
```

Usuario `demo@local.test`, contraseña `demo-local`. Solo existen en el servidor local.

## Pruebas

```bash
npm --prefix backend run check   # tipos
npm --prefix backend test        # permisos, catálogo, infraestructura y el paquete de Lambda
docker run -d --rm --name bb-dynamo -p 127.0.0.1:8000:8000 amazon/dynamodb-local
npm --prefix backend run test:dynamo
docker stop bb-dynamo
npm test                         # incluye el panel completo en un teléfono
```

## Instalar en AWS

Requiere una cuenta con facturación y sesión iniciada (`aws sts get-caller-identity` debe responder).

```bash
cd backend
npm run diff -- -c budgetUsd=MONTO -c alertEmail=CORREO     # muestra los cambios sin aplicarlos
npm run deploy -- -c budgetUsd=MONTO -c alertEmail=CORREO   # publica en https://buda.beauty
npm run seed     # solo la primera vez: carga los productos y los publica
npm run photos   # tras instalar fotos nuevas del proyecto: muestra a qué productos llegan; con `-- --apply` las guarda
```

`npm run deploy` actualiza la tienda que ya está en producción (`BudaBellezaSite`, con el CloudFront de
buda.beauty): el sitio y el panel van juntos. Usa siempre el mismo monto y correo. Las direcciones
del dominio dependen de otra instalación, `BudaBellezaDns`.

El aviso de gasto solo cuenta lo marcado con `Project=buda-belleza`. Los datos de la instalación
quedan en `backend/outputs.json`, que no se sube.

Dar acceso a una persona (recibe una contraseña temporal por correo):

```bash
aws cognito-idp admin-create-user --user-pool-id POOL --username CORREO \
  --user-attributes Name=email,Value=CORREO Name=email_verified,Value=true
aws cognito-idp admin-add-user-to-group --user-pool-id POOL --username CORREO --group-name staff
```

Quitar el acceso: `aws cognito-idp admin-disable-user --user-pool-id POOL --username CORREO`. Una
sesión abierta puede seguir hasta una hora.

La copia del sitio en Vercel ya no muestra la tienda: `vercel.json` manda cada dirección a la misma en
`https://buda.beauty` (301), para que haya una sola.

## Respaldos

- **Productos:** DynamoDB guarda cada cambio de los últimos 35 días y permite restaurar a un minuto exacto.
- **Fotos y catálogo publicado:** S3 conserva las versiones anteriores 90 días.
- Borrar la instalación no borra la tabla, los archivos ni los usuarios.
