import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

export function AppHeader({
  backTo,
  salonSlug,
  title,
  queueTokenNumber,
}: {
  backTo?: string;
  salonSlug?: string;
  title?: string;
  queueTokenNumber?: number;
}) {
  const navigate = useNavigate();
  return (
    <header className="app-header">
      <div className="header-main">
        <div className="header-identity">
          {backTo ? (
            <motion.button
              className="icon-button back-button"
              type="button"
              aria-label="Back"
              onClick={() => navigate(backTo)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              ←
            </motion.button>
          ) : null}
          <motion.div className="brand-mark" aria-label="Thryve" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
            <img src="/icons/icon.svg" alt="" />
          </motion.div>
          <motion.div className="brand-name" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>Thryve</motion.div>
        </div>
        {salonSlug ? (
          <motion.button
            className="text-button header-queue-link"
            type="button"
            onClick={() => navigate(`/s/${encodeURIComponent(salonSlug)}/queue`)}
            whileHover={{ color: "var(--color-secondary-hover)" }}
            whileTap={{ scale: 0.98 }}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
          >
            {queueTokenNumber === undefined
              ? "My Queue"
              : `My Queue · #T-${String(queueTokenNumber).padStart(3, "0")}`}
          </motion.button>
        ) : null}
      </div>
      {title ? (
        <motion.p className="header-page-title" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          {title}
        </motion.p>
      ) : null}
    </header>
  );
}