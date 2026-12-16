/*
 * Shared behaviour for everything that covers the page: native modal dialogs
 * (including BottomSheet) and the mobile Add Item panel. Installed once.
 *
 * modalGuard.css stops wheel and scrollbar scrolling. iOS ignores that for
 * touch, so a drag is also cancelled here unless something inside the modal can
 * still scroll that way.
 */
import './modalGuard.css';

const MODAL = 'dialog:modal, .inventory-add-panel.is-open';

function canScroll(from: Element, root: Element, dragY: number) {
  for (let node: Element | null = from; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if (
      (overflow === 'auto' || overflow === 'scroll') &&
      node.scrollHeight > node.clientHeight &&
      // A finger moving down reveals what is above, and the other way round.
      (dragY > 0
        ? node.scrollTop > 0
        : node.scrollTop + node.clientHeight < node.scrollHeight - 1)
    )
      return true;
    if (node === root) break;
  }
  return false;
}

// Phone keyboards cover the page without resizing it. Expose the part that is
// still visible so overlays can stay inside it.
function followVisualViewport() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const { style } = document.documentElement;
  const sync = () => {
    style.setProperty('--visual-top', `${viewport.offsetTop}px`);
    style.setProperty('--visual-height', `${viewport.height}px`);
  };
  sync();
  viewport.addEventListener('resize', sync);
  viewport.addEventListener('scroll', sync);
}

export function installModalGuard() {
  followVisualViewport();
  let startX = 0;
  let startY = 0;
  document.addEventListener(
    'touchstart',
    (event) => {
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchmove',
    (event) => {
      // Leave pinch zoom alone.
      if (!event.cancelable || event.touches.length !== 1) return;
      if (!document.querySelector(MODAL)) return;
      const dragX = event.touches[0].clientX - startX;
      const dragY = event.touches[0].clientY - startY;
      // Sideways drags move the caret or a horizontal list.
      if (Math.abs(dragX) > Math.abs(dragY)) return;
      const target = event.target as Element;
      const root = target.closest(MODAL);
      if (!root || !canScroll(target, root, dragY)) event.preventDefault();
    },
    { passive: false },
  );
  // With the phone keyboard open, pressing a button would blur the field, close
  // the keyboard and move the button before the click lands. Keep the focus.
  document.addEventListener('mousedown', (event) => {
    const focused = document.activeElement;
    if (!focused?.matches('input:not([type=checkbox]), textarea')) return;
    const button = (event.target as Element).closest('button');
    if (button?.closest(MODAL)) event.preventDefault();
  });
}
