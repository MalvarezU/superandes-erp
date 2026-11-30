'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { SidebarPanel } from './Sidebar';

export function MobileNavigation() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
  }, [pathname]);

  function showMenu() {
    dialogRef.current?.showModal();
    setOpen(true);
  }

  function closeMenu() {
    dialogRef.current?.close();
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={showMenu}
        aria-label="Abrir menú de navegación"
        aria-expanded={open}
        aria-controls="mobile-navigation-dialog"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-text md:hidden"
      >
        <Icon name="menu" size={22} />
      </button>

      <dialog
        ref={dialogRef}
        id="mobile-navigation-dialog"
        aria-labelledby="mobile-navigation-title"
        closedby="any"
        onClose={() => setOpen(false)}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(86vw,20rem)] border-0 bg-surface p-0 text-text shadow-2xl"
      >
        <div className="relative h-full">
          <form method="dialog" className="absolute right-3 top-3 z-10">
            <button
              type="submit"
              aria-label="Cerrar menú de navegación"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-text"
            >
              <Icon name="close" size={20} />
            </button>
          </form>
          <SidebarPanel onNavigate={closeMenu} titleId="mobile-navigation-title" headingLevel="h1" />
        </div>
      </dialog>
    </>
  );
}
