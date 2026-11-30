import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HybridCheckPage } from './ui/hybridCheck/HybridCheckPage';
import { AppFooter } from './ui/legal/AppFooter';
import './ui/hybridCheck/hybridCheck.css';

const rootElement = document.getElementById('root');
if (rootElement === null) {
  throw new Error('Missing #root element in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <HybridCheckPage />
    <AppFooter />
  </StrictMode>,
);
