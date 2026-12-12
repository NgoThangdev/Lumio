import { useEffect, useId, useRef, type ReactNode } from 'react';
import { tr } from '@/shared/i18n';
import { Button } from './primitives';
import './bottomSheet.css';

/** Mount outside other forms while open; unmount in onClose. */
export function BottomSheet({
  title,
  children,
  footer,
  onClose,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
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
  return (
    <dialog
      ref={ref}
      className="bottom-sheet"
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
