import { BrowserRouter } from 'react-router';
import { useTranslation } from 'react-i18next';
import { NetworkStatus } from './NetworkStatus';
import { SessionBoundary } from './SessionBoundary';
import { SnackbarProvider } from '@/shared/ui/Snackbar';

export function App() {
  useTranslation();
  return (
    <BrowserRouter>
      <SnackbarProvider>
        <NetworkStatus />
        <SessionBoundary />
      </SnackbarProvider>
    </BrowserRouter>
  );
}
