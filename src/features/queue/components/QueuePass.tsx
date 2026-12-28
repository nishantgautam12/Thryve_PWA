import { AnimatePresence, motion } from "framer-motion";
import { ClockIcon, UsersIcon } from "../../../components/icons/Icons";
import { EASE_CALM } from "../../../components/motion/MotionPrimitives";
import { formatToken, formatWait } from "../../../lib/format";
import type { TrackingVisit } from "../../../types/api";
import { STATUS_LABEL } from "../visit-status";

type PassVisit = Pick<TrackingVisit, "tokenNumber" | "status"> &
  Partial<Pick<TrackingVisit, "queuePosition" | "customersAhead" | "estimatedWait" | "waitEstimateAvailable">>;

function getWaitText(visit: PassVisit) {
  if (!visit.estimatedWait || visit.waitEstimateAvailable === undefined) return null;
  const wait = formatWait({
    estimatedWait: visit.estimatedWait,
    waitEstimateAvailable: visit.waitEstimateAvailable,
  });
  return wait && /^\d/.test(wait) ? `~ ${wait}` : wait;
}

function RollingValue({ value }: { value: string }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.dd
        key={value}
        className="tabular"
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -8, opacity: 0 }}
        transition={{ duration: 0.28, ease: EASE_CALM }}
      >
        {value}
      </motion.dd>
    </AnimatePresence>
  );
}

/** Position and wait side by side, on the ticket and over the photo on My Queue. */
export function QueueFigures({
  visit,
  positionLabel,
  waitLabel,
}: {
  visit: PassVisit;
  positionLabel: string;
  waitLabel: string;
}) {
  const position = visit.queuePosition ?? null;
  const ahead = visit.customersAhead ?? null;
  return (
    <dl className="queue-figures">
      <div>
        <dt>
          <UsersIcon size={30} strokeWidth={1.5} />
          {positionLabel}
        </dt>
        <RollingValue value={position !== null ? String(position) : "–"} />
        {ahead !== null ? (
          <dd className="figure-note tabular">
            {ahead} {ahead === 1 ? "customer" : "customers"} ahead
          </dd>
        ) : null}
      </div>
      <div>
        <dt>
          <ClockIcon size={30} strokeWidth={1.5} />
          {waitLabel}
        </dt>
        <RollingValue value={getWaitText(visit) ?? "Not yet known"} />
      </div>
    </dl>
  );
}

/** The lilac token card: how a booking looks everywhere except the live My Queue screen. */
export function QueuePass({ visit, name }: { visit: PassVisit; name?: string }) {
  return (
    <div className="ticket">
      <div className="ticket-top">
        <h2 className="ticket-token tabular">
          <small>Your Token</small> {formatToken(visit.tokenNumber)}
        </h2>
        {name ? <p className="ticket-name">{name}</p> : null}
        {visit.status === "WAITING" ? null : (
          <span className="status-pill">{STATUS_LABEL[visit.status]}</span>
        )}
      </div>
      {visit.status === "WAITING" ? (
        <QueueFigures visit={visit} positionLabel="Position" waitLabel="Est. Wait" />
      ) : null}
    </div>
  );
}
