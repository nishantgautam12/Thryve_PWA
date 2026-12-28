import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion, useDragControls, type PanInfo } from "framer-motion";
import { CloseIcon } from "../icons/Icons";
import { SPRING_SHEET } from "../motion/MotionPrimitives";

const FOCUSABLE = "button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled)";

type SheetProps = {
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
};

function SheetDialog({ onClose, title, subtitle, children }: SheetProps) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const dragControls = useDragControls();
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const returnFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // The panel, not the first input: focusing an input would open the phone keyboard.
    panel.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
      if (event.key !== "Tab" || !panel.current) return;
      const items = panel.current.querySelectorAll<HTMLElement>(FOCUSABLE);
      const first = items[0];
      const last = items[items.length - 1];
      const focused = document.activeElement;
      if (event.shiftKey && (focused === first || focused === panel.current)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && focused === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      if (returnFocus instanceof HTMLElement) returnFocus.focus({ preventScroll: true });
    };
  }, []);

  function handleDragEnd(_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (info.offset.y > 90 || info.velocity.y > 420) onClose();
  }

  return (
    <div className="sheet-portal" role="dialog" aria-modal="true" aria-label={title}>
      <motion.div
        className="sheet-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
      />
      <motion.div
        ref={panel}
        tabIndex={-1}
        className="sheet-panel"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={SPRING_SHEET}
        drag="y"
        dragControls={dragControls}
        // Only the header drags, so the content below it scrolls normally.
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={handleDragEnd}
      >
        <div className="sheet-header" onPointerDown={(event) => dragControls.start(event)}>
          <span className="sheet-handle" aria-hidden="true" />
          <div className="sheet-title-group">
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-button" aria-label="Close panel" onClick={onClose}>
            <CloseIcon size={19} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </motion.div>
    </div>
  );
}

export function BottomSheet({ open, ...sheet }: SheetProps & { open: boolean }) {
  return <AnimatePresence>{open ? <SheetDialog {...sheet} /> : null}</AnimatePresence>;
}
