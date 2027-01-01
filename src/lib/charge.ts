import type { PublicCharge } from '../../backend/src/payments';
import { backendUrl } from '../data/source';

/** The link leads nowhere: asking again will not help. */
export class NoChargeError extends Error {}

/** The token travels in the body, so it stays out of the addresses that servers write down. */
async function ask(path: string, body: object): Promise<PublicCharge> {
  let response: Response;
  try {
    // Sent as text to skip the CORS preflight.
    response = await fetch(`${backendUrl ?? ''}/api/${path}`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Sin conexión. Revisa tu internet e inténtalo de nuevo.');
  }
  const result = await response.json().catch(() => ({}));
  const message = result.error ?? 'Algo falló. Inténtalo de nuevo.';
  if (response.status === 404) throw new NoChargeError(message);
  if (!response.ok) throw new Error(message);
  return result;
}

export const fetchCharge = (token: string) => ask('pay', { token });
export const sendToPhone = (token: string, phone: string) => ask('pay/notify', { token, phone });
