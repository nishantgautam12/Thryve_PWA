import { AnimatePresence, motion } from "framer-motion";
import { useOnline } from "../../lib/useOnline";
import { EASE_CALM } from "../motion/MotionPrimitives";

export function OfflineBanner() {
  const online = useOnline();
  return (
    <AnimatePresence>
      {online ? null : (
        <motion.div
          className="offline-banner"
          role="status"
          initial={{ y: "-100%" }}
          animate={{ y: 0 }}
          exit={{ y: "-100%" }}
          transition={{ duration: 0.24, ease: EASE_CALM }}
        >
          You're offline. Waiting to reconnect.
        </motion.div>
      )}
    </AnimatePresence>
  );
}
