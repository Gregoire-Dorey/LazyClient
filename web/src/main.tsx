import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { InstancesProvider } from './context/InstancesContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <InstancesProvider>
          <App />
        </InstancesProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
