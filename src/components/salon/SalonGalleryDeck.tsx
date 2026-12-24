import { useEffect, useState } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { ChevronLeftIcon, ChevronRightIcon } from "../icons/Icons";
import { EASE_CALM, SPRING_SNAPPY } from "../motion/MotionPrimitives";
import { triggerHaptic } from "../../lib/haptics";

export function SalonGalleryDeck({
  images,
  salonName,
  initials,
  statusLabel,
  acceptingEntries,
}: {
  images: string[];
  salonName: string;
  initials: string;
  statusLabel: string;
  acceptingEntries: boolean;
}) {
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [exitDirection, setExitDirection] = useState<1 | -1>(1);

  const validImages = images.filter((url) => Boolean(url) && !failedUrls[url]);
  const total = validImages.length;

  useEffect(() => {
    if (total > 0 && activeIndex >= total) {
      setActiveIndex(0);
    }
  }, [activeIndex, total]);

  function step(delta: 1 | -1) {
    if (total <= 1) return;
    triggerHaptic(6);
    setExitDirection(delta);
    setActiveIndex((current) => (current + delta + total) % total);
  }

  function handleDragEnd(_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (total <= 1) return;
    if (info.offset.x < -45 || info.velocity.x < -280) {
      step(1);
    } else if (info.offset.x > 45 || info.velocity.x > 280) {
      step(-1);
    }
  }

  if (total === 0) {
    return (
      <div className="deck-stage is-single">
        <div className="deck-card is-monogram">
          <div className="studio-photo-fallback" aria-hidden="true">
            <div className="studio-fallback-pattern" />
            <span className="studio-fallback-monogram">{initials}</span>
            <span className="studio-fallback-caption">{salonName}</span>
          </div>
          <div className="studio-photo-overlay">
            <span className={`queue-badge ${acceptingEntries ? "is-open" : "is-closed"}`}>
              <i aria-hidden="true" />
              {statusLabel}
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (total === 1) {
    const src = validImages[0];
    return (
      <div className="deck-stage is-single">
        <div className="deck-card">
          <img
            src={src}
            alt={`${salonName} interior`}
            className="studio-photo"
            onError={() => setFailedUrls((prev) => ({ ...prev, [src]: true }))}
          />
          <div className="deck-card-scrim" aria-hidden="true" />
          <div className="studio-photo-overlay">
            <span className={`queue-badge ${acceptingEntries ? "is-open" : "is-closed"}`}>
              <i aria-hidden="true" />
              {statusLabel}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const visibleCount = Math.min(3, total);
  const layers = Array.from({ length: visibleCount }, (_, offset) => {
    const idx = (activeIndex + offset) % total;
    return { offset, idx, src: validImages[idx] };
  }).reverse();

  return (
    <div className="deck-stage is-stack" aria-roledescription="carousel" aria-label={`${salonName} photo gallery`}>
      <div className="deck-perspective">
        <AnimatePresence initial={false} mode="popLayout">
          {layers.map(({ offset, idx, src }) => {
            const isFront = offset === 0;
            const translateX = offset * 14;
            const translateY = offset * 6;
            const scale = 1 - offset * 0.055;
            const rotateZ = offset * 2.1;
            const rotateY = offset * -5;
            const opacity = offset === 0 ? 1 : offset === 1 ? 0.9 : 0.72;

            return (
              <motion.div
                key={`${src}-${idx}`}
                className={`deck-card ${isFront ? "is-front" : "is-stacked"}`}
                style={{
                  zIndex: visibleCount - offset,
                  transformOrigin: "center bottom",
                }}
                initial={{
                  scale: 0.92,
                  x: exitDirection * 36,
                  opacity: 0,
                  rotateY: exitDirection * -10,
                }}
                animate={{
                  scale,
                  x: translateX,
                  y: translateY,
                  rotateZ,
                  rotateY,
                  opacity,
                }}
                exit={{
                  x: exitDirection * -260,
                  opacity: 0,
                  rotateZ: exitDirection * -8,
                  rotateY: exitDirection * 14,
                  scale: 0.92,
                  transition: { duration: 0.24, ease: EASE_CALM },
                }}
                transition={SPRING_SNAPPY}
                drag={isFront ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.45}
                whileDrag={{ scale: 0.985, rotateZ: -2 }}
                onDragEnd={isFront ? handleDragEnd : undefined}
              >
                <img
                  src={src}
                  alt={`${salonName} photo ${idx + 1} of ${total}`}
                  className="studio-photo"
                  draggable={false}
                  onError={() => setFailedUrls((prev) => ({ ...prev, [src]: true }))}
                />
                <div className="deck-card-scrim" aria-hidden="true" />
                {isFront ? (
                  <>
                    <div className="studio-photo-overlay">
                      <span className={`queue-badge ${acceptingEntries ? "is-open" : "is-closed"}`}>
                        <i aria-hidden="true" />
                        {statusLabel}
                      </span>
                    </div>
                    <div className="deck-card-footer">
                      <span className="deck-counter tabular">
                        {activeIndex + 1} / {total}
                      </span>
                      <span className="deck-swipe-hint">Swipe gallery</span>
                    </div>
                  </>
                ) : null}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      <div className="deck-controls">
        <button
          type="button"
          className="deck-nav-btn"
          aria-label="Previous salon photo"
          onClick={() => step(-1)}
        >
          <ChevronLeftIcon size={15} />
        </button>

        <div className="deck-dots" role="tablist" aria-label="Salon photos">
          {validImages.map((_, idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={idx === activeIndex}
              aria-label={`Photo ${idx + 1}`}
              className={`deck-dot ${idx === activeIndex ? "is-active" : ""}`}
              onClick={() => {
                triggerHaptic(5);
                setExitDirection(idx >= activeIndex ? 1 : -1);
                setActiveIndex(idx);
              }}
            />
          ))}
        </div>

        <button
          type="button"
          className="deck-nav-btn"
          aria-label="Next salon photo"
          onClick={() => step(1)}
        >
          <ChevronRightIcon size={15} />
        </button>
      </div>
    </div>
  );
}
