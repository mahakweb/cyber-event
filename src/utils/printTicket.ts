import { useEffect, RefObject } from 'react';

const PORTAL_ID = 'ticket-print-portal';
const ACTIVE_CLASS = 'ticket-print-active';

function clearPrintPortal() {
  const existing = document.getElementById(PORTAL_ID);
  if (existing) {
    existing.remove();
  }
  document.body.classList.remove(ACTIVE_CLASS);
}

function mountPrintPortal(el: HTMLElement): boolean {
  if (!el) return false;
  clearPrintPortal();

  const portal = document.createElement('div');
  portal.id = PORTAL_ID;
  portal.setAttribute('dir', 'rtl');

  const clone = el.cloneNode(true) as HTMLElement;
  clone.classList.add('ticket-print-clone');
  portal.appendChild(clone);

  document.body.appendChild(portal);
  document.body.classList.add(ACTIVE_CLASS);
  return true;
}

export function printTicketElement(el: HTMLElement | null) {
  if (!el) return;
  if (!mountPrintPortal(el)) return;

  const handleAfterPrint = () => {
    clearPrintPortal();
    window.removeEventListener('afterprint', handleAfterPrint);
  };
  window.addEventListener('afterprint', handleAfterPrint);

  // Give browser one frame to settle cloned images & layout before opening print preview
  window.requestAnimationFrame(() => {
    window.print();
    // Fallback cleanup for browsers that delay or skip afterprint inside iframes
    window.setTimeout(() => {
      if (document.getElementById(PORTAL_ID)) {
        handleAfterPrint();
      }
    }, 1500);
  });
}

/**
 * Ensures direct Ctrl+P / Cmd+P also isolates only the active ticket element on a single page.
 */
export function usePrintableTicket(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    if (!active) return;

    const handleBeforePrint = () => {
      if (ref.current && !document.getElementById(PORTAL_ID)) {
        mountPrintPortal(ref.current);
      }
    };

    const handleAfterPrint = () => {
      clearPrintPortal();
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);

    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      clearPrintPortal();
    };
  }, [ref, active]);
}
