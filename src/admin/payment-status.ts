import type { ChargeStatus, ReceiptProblem } from '../../backend/src/payments';
import type { BadgeTone } from '../components/ui/Badge';

export const STATUS: Record<ChargeStatus, { label: string; tone: BadgeTone }> = {
  pendiente: { label: 'Pendiente', tone: 'gold' },
  pagado: { label: 'Pagado', tone: 'success' },
  vencido: { label: 'Vencido', tone: 'outline' },
  revisar: { label: 'Revisar', tone: 'brand' },
};

export const PROBLEMS: Record<ReceiptProblem, string> = {
  cobro: 'no corresponde a este cobro',
  monto: 'el monto no es el que se pidió',
  moneda: 'no está en pesos mexicanos',
  tarde: 'llegó después del vencimiento',
  repetido: 'es un pago de más',
};
