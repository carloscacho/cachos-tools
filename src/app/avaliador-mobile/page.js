'use client';

import { AppProvider } from '@/contexts/AppContext';
import { PrintProvider } from '@/contexts/PrintContext';
import { MobileProvider } from '@/contexts/MobileContext';
import { GradingProvider } from '@/contexts/GradingContext';
import AvaliadorContent from '@/components/avaliador/AvaliadorContent';

export default function AvaliadorMobilePage() {
  return (
    <AppProvider>
      <PrintProvider>
        <MobileProvider>
          <GradingProvider>
            <AvaliadorContent mode="mobile" />
          </GradingProvider>
        </MobileProvider>
      </PrintProvider>
    </AppProvider>
  );
}
