'use client';

import { SidebarProvider, useSidebar } from '@/contexts/SidebarContext';
import { ToastProvider } from '@/contexts/ToastContext';
import Sidebar from '@/components/layout/Sidebar';

function MainContent({ children }) {
  const { isCollapsed } = useSidebar();

  return (
    <div className={`min-h-screen sidebar-transition ${isCollapsed ? 'lg:pl-[72px]' : 'lg:pl-[260px]'}`}>
      <main className="p-6 lg:p-8 max-w-[1400px] mx-auto">
        {children}
      </main>
    </div>
  );
}

export default function ClientLayout({ children }) {
  return (
    <ToastProvider>
      <SidebarProvider>
        <Sidebar />
        <MainContent>{children}</MainContent>
      </SidebarProvider>
    </ToastProvider>
  );
}
