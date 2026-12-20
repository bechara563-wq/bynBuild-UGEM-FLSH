import React from 'react';
import { PWAProvider } from './PWAContext';

export function PWAContextProviderWrapper({ children }: { children: React.ReactNode }) {
  return <PWAProvider>{children}</PWAProvider>;
}
