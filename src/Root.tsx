import { StrictMode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import App, { pageAt } from './App';
import { QuoteProvider } from './context/QuoteProvider';
import { AdminApp, pages } from './pages/on-demand';

/** Brings the code of the page at this address. */
export const loadPage = (pathname: string) => pages[pageAt(pathname)].load();

export function Root() {
  return (
    <StrictMode>
      <BrowserRouter>
        <QuoteProvider>
          <App pages={pages} admin={<AdminApp />} />
        </QuoteProvider>
      </BrowserRouter>
    </StrictMode>
  );
}
