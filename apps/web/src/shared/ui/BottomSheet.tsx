import { useEffect, useId, useRef, type ReactNode } from 'react';
import { tr } from '@/shared/i18n';
import { Button } from './primitives';
import './bottomSheet.css';

/** Mount outside other forms while open; unmount in onClose. */
export function BottomSheet({
  title,
  children,
  footer,
  fill = false,
  onClose,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Keep a fixed height (30px below the top) whatever the content length. */
  fill?: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const backdropPress = useRef(false);
  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  // Phone keyboards cover the page without resizing it, so follow the part of
  // the screen that is still visible.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const { style } = ref.current!;
    const sync = () => {
      style.setProperty('--sheet-top', `${viewport.offsetTop}px`);
      style.setProperty('--sheet-viewport', `${viewport.height}px`);
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={fill ? 'bottom-sheet bottom-sheet--fill' : 'bottom-sheet'}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        backdropPress.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (backdropPress.current && event.target === event.currentTarget)
          onClose();
        backdropPress.current = false;
      }}
    >
      <div className="bottom-sheet-panel">
        <header className="bottom-sheet-header">
          <h2 id={titleId}>{title}</h2>
          <Button
            type="button"
            variant="link"
            aria-label={tr('common:bottomSheetClose')}
            onClick={onClose}
          >
            ✕
          </Button>
        </header>
        <div className="bottom-sheet-body">{children}</div>
        {footer && <footer className="bottom-sheet-footer">{footer}</footer>}
      </div>
    </dialog>
  );
}
