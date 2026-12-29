import { StrictMode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { QuoteProvider } from './context/QuoteProvider';

export function Root() {
  return (
    <StrictMode>
      <BrowserRouter>
        <QuoteProvider>
          <App />
        </QuoteProvider>
      </BrowserRouter>
    </StrictMode>
  );
}
