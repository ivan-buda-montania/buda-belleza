# Cobros CoDi

El personal confirma un pedido, genera un cobro y le manda al cliente un enlace con el monto exacto.
El cliente lo paga con una notificación de su banco o con un código QR.

**Está en prueba.** En AWS está apagado y sus rutas públicas no existen. Solo funciona en esta
computadora.

## Cómo funciona

1. **Confirmar** (`/admin` → Pedidos): existencias, precios y envío. El servidor suma el total. El
   pedido original no cambia; la confirmación y los cobros se guardan aparte, con el mismo folio.
2. **Generar cobro**: crea un QR por ese total, vigente 30 minutos, y un enlace `/pagar/…` al azar.
3. El cliente paga. pey avisa con un webhook firmado. El servidor comprueba la firma y le pregunta a
   pey por ese pago antes de marcar **Pagado**.
4. Si el aviso no llega, la página del cliente y el panel le preguntan a pey cada 30 segundos.

| Estado    | Qué significa                                                                   |
| --------- | ------------------------------------------------------------------------------- |
| Pendiente | Se puede pagar. No se puede cancelar ni cambiar el pedido.                      |
| Pagado    | Llegó un solo pago, a tiempo, en pesos y por el monto exacto.                   |
| Vencido   | Pasaron los 30 minutos sin pago. Un minuto después se puede generar otro cobro. |
| Revisar   | Llegó dinero que no coincide. El panel dice por qué. Lo resuelve una persona.   |

El teléfono del cliente solo se usa para enviar la notificación: no se guarda ni se registra. Tampoco
la CLABE de quien paga, que pey incluye en sus avisos.

## Probar sin dinero

```bash
npm run admin        # cobros simulados
npm run admin:site   # en otra terminal: http://localhost:5173/admin
```

En <http://localhost:5190/simulador> se «paga» cada cobro, con el monto exacto o con uno equivocado.
Los productos sin precio reciben uno inventado, de menos de $10, que nunca se publica. Un teléfono que
empieza con `00` simula uno sin CoDi. Las pruebas automáticas también usan el simulador y nunca leen
`.env.local`.

## Configuración

Va en `.env.local`, en la raíz del proyecto, que git ignora (`git check-ignore .env.local`). **Nunca
con el prefijo `VITE_`:** eso la publicaría en el sitio.

| Variable             | Para qué                                                           |
| -------------------- | ------------------------------------------------------------------ |
| `CODI_ENABLED`       | `true` permite cobros reales. Con cualquier otro valor no hay.     |
| `CODI_MAX_AMOUNT`    | Máximo por cobro, en pesos. Si falta, $1.                          |
| `PEY_API_KEY`        | Llave de pey. Solo en el servidor.                                 |
| `PEY_WEBHOOK_SECRET` | Secreto del webhook. Si falta, los pagos se detectan al consultar. |

## Probar con dinero

Requiere la cuenta CoDi en estado `ACTIVE` en el portal de pey (hasta 5 días hábiles) y la llave en
`.env.local`, con `CODI_ENABLED=true`.

```bash
npm run admin:codi   # avisa «COBROS REALES» y el límite por cobro
npm run admin:site
```

Los pedidos y cobros quedan en `.local/codi.json`, que no se sube. **No lo borres con un cobro
pendiente.** Los precios inventados también aparecen aquí: cámbialos a $0.01 al confirmar.

Para recibir webhooks, abre un túnel HTTPS temporal hacia el puerto **5191**, que solo atiende
`POST /api/webhooks/pey`; el panel, en el 5190, no queda expuesto. Registra
`https://DIRECCION-DEL-TUNEL/api/webhooks/pey` en Desarrollador → engrane de la llave, y copia el secreto
a `.env.local`. Al terminar, borra el webhook del portal y cierra el túnel. Cada llave acepta un solo
webhook.

## Fallas comunes

- **«Los cobros están apagados».** Falta `CODI_ENABLED=true` en `.env.local`.
- **«El proveedor rechazó el cobro (INVALID_STATE)».** La llave no tiene una cuenta CoDi vinculada o la
  cuenta no está activa. Revísala en el portal.
- **«El proveedor de cobros no responde».** pey o Banxico fallaron. No quedó ningún cobro; se puede
  repetir.
- **«No pudimos saber si el cobro anterior se pagó».** No se genera otro hasta saberlo, para no cobrar
  dos veces.
- **La notificación no llega.** El número debe ser el registrado en el banco y tener CoDi activado. Se
  puede enviar otra a los 6 minutos, hasta 3 por cobro. El QR sigue sirviendo.
- **Sigue en Pendiente después de pagar.** Espera 30 segundos y toca Actualizar. En el portal, «Webhook
  Logs» muestra qué respondió el servidor: 401 es un secreto equivocado; 503, que pey todavía no
  confirmaba el pago.
- **«Revisar».** No generes otro cobro. Compara el pago en el portal de pey y en el banco, y acuerda con
  el cliente la devolución o la diferencia.

En el registro del servidor, todas las líneas de cobros empiezan con `CoDi:` y llevan solo un código.

## Cambiar a la cuenta del negocio

1. Con la cuenta del negocio, no la personal, entra al portal de pey y da de alta la CLABE a nombre de
   la razón social, con su RFC. Espera a que esté `ACTIVE`.
2. Crea una API key nueva, vinculada solo a esa cuenta.
3. Espera a que no haya cobros pendientes: los que ya existen se consultan con la llave que los creó.
4. Cambia `PEY_API_KEY`, registra el webhook de la llave nueva y cambia `PEY_WEBHOOK_SECRET`.
5. Haz un cobro de $0.01 y confirma que el dinero llegó a la cuenta del negocio.
6. Borra la llave y el webhook de la cuenta personal.

Para usar otro proveedor, como BBVA CoDi Plus, basta escribir otra implementación de `PaymentProvider`
(`backend/src/payment-provider.ts`) y elegirla en `codiFromEnv`.

## Pendiente para producción

- **Secretos:** guardar la llave y el secreto en AWS Secrets Manager y leerlos al arrancar. Hoy
  `codiFromEnv` solo lee variables de entorno.
- **Rutas:** agregar `PAYMENT_ROUTES` a `backend/infra/stack.ts` como públicas, con un límite propio
  cada una, y ampliar la prueba que exige sesión en todas las demás.
- **Tiempo de la función:** generar un cobro puede hacer dos consultas de hasta 10 segundos y Lambda
  tiene 15. Subirlo a 25.
- **Dirección del cliente:** comprobar en AWS que llega `CloudFront-Viewer-Address`; sin él, el límite
  por IP contaría a todos juntos. También cerrar el acceso directo a API Gateway, que lo evita.
- **Aviso de privacidad:** decir que el teléfono se envía a pey y a Banxico, y que pey recibe los datos
  bancarios de quien paga. Actualizar también «Pago» en los términos de venta.
- **Límites:** decidir `CODI_MAX_AMOUNT`, la vigencia del cobro y qué pasa con pedidos mayores.
  Preguntar a pey su límite de llamadas y si reintenta los webhooks.
- **Alertas:** avisar cuando un cobro quede en Revisar, cuando falle la firma de un webhook y cuando pey
  no responda.
- **Conciliación:** una tarea diaria que compare los pagos de pey con los cobros. Hoy un pago avisado a
  medias solo se busca mientras alguien mira el cobro o hasta dos minutos después de vencer.
- **Resolver «Revisar»:** un botón para que el personal anote cómo se resolvió. Hoy el pedido queda
  bloqueado para nuevos cobros.
- **Conservación:** los cobros se borran a los 12 meses, como los pedidos. Confirmar con el contador.
