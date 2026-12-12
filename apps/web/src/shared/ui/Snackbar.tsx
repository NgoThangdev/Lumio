import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { tr } from '@/shared/i18n';
import './snackbar.css';

export type SnackbarNotification = {
  kind: 'success' | 'error';
  message: string;
  action?: { label: string; onClick: () => void };
};

const SnackbarContext = createContext<{
  notify: (notification: SnackbarNotification) => void;
} | null>(null);

export function useSnackbar() {
  const context = useContext(SnackbarContext);
  if (!context) {
    throw new Error('useSnackbar must be used within SnackbarProvider');
  }
  return context;
}

export function SnackbarProvider({ children }: { children: ReactNode }) {
  useTranslation();
  const [current, setCurrent] = useState<
    (SnackbarNotification & { id: number }) | null
  >(null);
  const nextId = useRef(0);
  const region = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const timer = useRef({ id: 0, remaining: 0 });
  const notify = useCallback((notification: SnackbarNotification) => {
    setHovered(region.current?.matches(':hover') ?? false);
    setFocused(region.current?.contains(document.activeElement) ?? false);
    setCurrent({ ...notification, id: ++nextId.current });
  }, []);
  const value = useMemo(() => ({ notify }), [notify]);
  const dismiss = useCallback((id: number) => {
    setCurrent((notification) =>
      notification?.id === id ? null : notification,
    );
  }, []);

  useEffect(() => {
    if (!current || current.kind === 'error') return;
    if (timer.current.id !== current.id) {
      timer.current = {
        id: current.id,
        remaining: current.action ? 9000 : 4500,
      };
    }
    if (hovered || focused) return;
    const started = performance.now();
    const timeout = window.setTimeout(
      () => dismiss(current.id),
      timer.current.remaining,
    );
    return () => {
      window.clearTimeout(timeout);
      timer.current.remaining = Math.max(
        0,
        timer.current.remaining - (performance.now() - started),
      );
    };
  }, [current, hovered, focused, dismiss]);

  return (
    <SnackbarContext.Provider value={value}>
      {children}
      <div
        ref={region}
        className={`snackbar${current ? ` snackbar--visible snackbar--${current.kind}` : ''}`}
        role={current?.kind === 'error' ? 'alert' : 'status'}
        aria-live={current?.kind === 'error' ? 'assertive' : 'polite'}
        aria-atomic="true"
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onPointerCancel={() => setHovered(false)}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setFocused(false);
        }}
      >
        {current && (
          <>
            <span className="snackbar__message" key={current.id}>
              {current.message}
            </span>
            {current.action && (
              <button
                type="button"
                className="snackbar__button"
                onClick={() => {
                  dismiss(current.id);
                  current.action?.onClick();
                }}
              >
                {current.action.label}
              </button>
            )}
            <button
              type="button"
              className="snackbar__button"
              onClick={() => dismiss(current.id)}
              aria-label={tr('common:snackbarClose')}
            >
              <span aria-hidden="true">×</span>
            </button>
          </>
        )}
      </div>
    </SnackbarContext.Provider>
  );
}
