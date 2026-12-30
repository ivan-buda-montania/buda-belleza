import { useQuote } from '../../context/quote-store';
import { BottomBar } from '../ui/BottomBar';
import { Button } from '../ui/Button';
import { OrderLink } from './OrderLink';

/** Phone and tablet shortcut to the list. */
export function OrderBar() {
  const { itemCount, open } = useQuote();
  if (itemCount === 0) return null;

  return (
    <BottomBar label="Mi lista">
      <Button variant="outline" onClick={open} className="flex-1 px-2!">
        Ver mi lista ({itemCount})
      </Button>
      <OrderLink className="flex-[1.25] px-2!" />
    </BottomBar>
  );
}
