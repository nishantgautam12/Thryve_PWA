import { AnimatePresence, motion } from "framer-motion";
import { EASE_CALM } from "../../../components/motion/MotionPrimitives";
import { formatToken, formatWait } from "../../../lib/format";
import type { TrackingVisit } from "../../../types/api";
import { getVisitState, STATUS_LABEL } from "../visit-status";

type PassVisit = Pick<TrackingVisit, "tokenNumber" | "status"> &
  Partial<Pick<TrackingVisit, "queuePosition" | "customersAhead" | "estimatedWait" | "waitEstimateAvailable">>;

const MAX_AHEAD_SHOWN = 6;

function RollingValue({ value }: { value: string }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.dd
        key={value}
        className="tabular"
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -10, opacity: 0 }}
        transition={{ duration: 0.24, ease: EASE_CALM }}
      >
        {value}
      </motion.dd>
    </AnimatePresence>
  );
}

/** The line in front of the chair: one mark per customer ahead, then this customer. */
function QueueLine({ ahead }: { ahead: number }) {
  const shown = Math.min(ahead, MAX_AHEAD_SHOWN);
  return (
    <div className="queue-line" aria-hidden="true">
      {ahead > shown ? <span className="queue-line-more tabular">+{ahead - shown}</span> : null}
      <AnimatePresence initial={false}>
        {Array.from({ length: shown }, (_, index) => (
          <motion.i
            // Counted from the customer backwards, so the front of the line is what leaves.
            key={shown - index}
            exit={{ opacity: 0, scale: 0.4 }}
            transition={{ duration: 0.24, ease: EASE_CALM }}
          />
        ))}
      </AnimatePresence>
      <b>You</b>
    </div>
  );
}

export function QueuePass({
  visit,
  name,
  as: Heading = "h2",
}: {
  visit: PassVisit;
  name?: string;
  as?: "h1" | "h2";
}) {
  const ahead = visit.customersAhead ?? null;
  const position = visit.queuePosition ?? null;
  const waiting = visit.status === "WAITING";
  const wait =
    visit.estimatedWait && visit.waitEstimateAvailable !== undefined
      ? formatWait({
          estimatedWait: visit.estimatedWait,
          waitEstimateAvailable: visit.waitEstimateAvailable,
        })
      : null;

  return (
    <div className="pass" data-state={getVisitState({ status: visit.status, customersAhead: ahead })}>
      <div className="pass-top">
        <div className="pass-identity">
          <Heading className="pass-token tabular">
            <small>Token</small> {formatToken(visit.tokenNumber)}
          </Heading>
          {name ? <p className="pass-name">{name}</p> : null}
        </div>
        <span className={`status-pill status-${visit.status.toLowerCase()}`}>
          {STATUS_LABEL[visit.status]}
        </span>
      </div>

      {waiting ? (
        <>
          {ahead !== null ? <QueueLine ahead={ahead} /> : null}
          <dl className="pass-figures">
            <div>
              <dt>Position</dt>
              <RollingValue value={position !== null ? String(position) : "–"} />
            </div>
            <div>
              <dt>{ahead === 1 ? "Customer ahead" : "Customers ahead"}</dt>
              <RollingValue value={ahead !== null ? String(ahead) : "–"} />
            </div>
            <div>
              <dt>Estimated wait</dt>
              <RollingValue value={wait ?? "Not yet known"} />
            </div>
          </dl>
        </>
      ) : null}
    </div>
  );
}
