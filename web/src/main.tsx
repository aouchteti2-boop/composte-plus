import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/readex-pro';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ApiError } from './api';
import { App } from './App';
import './styles.css';
import './legal.css';
import './extras.css';
import { loadLang } from './i18n';
import { startWorker } from './push';
import { ToastProvider } from './ui';

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500), placeholderData: (p: unknown) => p } } });
loadLang().then(() => createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={client}><BrowserRouter><ToastProvider><App /></ToastProvider></BrowserRouter></QueryClientProvider></StrictMode>));
if (import.meta.env.PROD && 'serviceWorker' in navigator) startWorker();
