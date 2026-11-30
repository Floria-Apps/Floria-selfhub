import { StrictMode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/roboto-flex';
import './style.css';
import { M3eProvider } from '@/components/ui/providers/m3e-provider';
import { queryClient } from '@/lib/query';
import App from '@/App';

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <M3eProvider
        colorMode={{ defaultMode: 'system', toggleKey: false }}
        theme={{ defaultTheme: { variant: 'tonalSpot' } }}
      >
        <App />
      </M3eProvider>
    </QueryClientProvider>
  </StrictMode>
);
