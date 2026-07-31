'use client';

import { AppProvider } from '@/contexts/AppContext';
import { PrintProvider } from '@/contexts/PrintContext';
import { MobileProvider } from '@/contexts/MobileContext';
import { GradingProvider } from '@/contexts/GradingContext';
import AvaliadorContent from '@/components/avaliador/AvaliadorContent';

export default function AvaliadorPrintsPage() {
  return (
    <AppProvider>
      <PrintProvider>
        <MobileProvider>
          <GradingProvider>
            <AvaliadorContent mode="print" />
          </GradingProvider>
        </MobileProvider>
      </PrintProvider>
    </AppProvider>
  );
}
