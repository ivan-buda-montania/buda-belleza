# Panel y servidor

Todo lo que necesita `/admin`, como código. Nada de esto corre en Vercel.

```
Cliente ──► CloudFront ─┬─ /            sitio (S3)
                        ├─ /products/*  fotos (S3)
                        ├─ /catalog/*   catálogo publicado (S3)
Personal ─► Cognito ────┴─ /api/*       API Gateway ► Lambda ► DynamoDB
```

La tienda solo lee `catalog/catalog.json`; nunca consulta la base. Guardar en el panel cambia
DynamoDB, y **Publicar** escribe ese archivo. Los precios se guardan, pero no se publican todavía.

## Probar en esta computadora (sin AWS)

```bash
npm --prefix backend install   # solo la primera vez
npm run admin                  # servidor local; datos en .local/ (no se sube)
npm run admin:site             # en otra terminal: http://localhost:5173/admin
```

Usuario `demo@local.test`, contraseña `demo-local`. Solo existen en el servidor local.

## Pruebas

```bash
npm --prefix backend run check   # tipos
npm --prefix backend test        # permisos, reglas del catálogo e infraestructura
docker run -d --rm --name bb-dynamo -p 127.0.0.1:8000:8000 amazon/dynamodb-local
npm --prefix backend run test:dynamo
docker stop bb-dynamo
npm test                         # incluye el panel completo en un teléfono
```

## Instalar en AWS

Requiere una cuenta con facturación y sesión iniciada (`aws sts get-caller-identity` debe responder).

```bash
cd backend
npx cdk bootstrap                # una vez por cuenta y región
npm run deploy -- -c budgetUsd=MONTO -c alertEmail=CORREO -c allowedOrigins=https://SITIO
npm run seed                     # carga los productos y fotos actuales y publica
```

Para instalar solo la tienda, sin panel: `npm run deploy:site`. Usa el catálogo incluido. Agregar el
panel después con `npm run deploy` conserva la misma dirección; desde entonces no vuelvas a usar
`deploy:site`, porque quitaría el panel.

`allowedOrigins` acepta varios sitios separados por comas. Los datos de la instalación quedan en
`backend/outputs.json`, que no se sube. AWS envía un correo para confirmar cada alerta de gasto.

Dar acceso a una persona (recibe una contraseña temporal por correo):

```bash
aws cognito-idp admin-create-user --user-pool-id POOL --username CORREO \
  --user-attributes Name=email,Value=CORREO Name=email_verified,Value=true
aws cognito-idp admin-add-user-to-group --user-pool-id POOL --username CORREO --group-name staff
```

Quitar el acceso: `aws cognito-idp admin-disable-user --user-pool-id POOL --username CORREO`. Una
sesión abierta puede seguir hasta una hora.

Conectar el sitio de Vercel: definir `VITE_BACKEND_URL` con la `Url` de CloudFront y volver a
desplegar. Sin esa variable, el sitio usa el catálogo incluido y `/admin` queda apagado.

## Respaldos

- **Productos:** DynamoDB guarda cada cambio de los últimos 35 días y permite restaurar a un minuto exacto.
- **Fotos y catálogo publicado:** S3 conserva las versiones anteriores 90 días.
- Borrar la instalación no borra la tabla, los archivos ni los usuarios.
