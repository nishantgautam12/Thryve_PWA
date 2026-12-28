import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { Mirror, MIRROR_BULBS } from "../../../components/brand/Mirror";
import { EASE_CALM } from "../../../components/motion/MotionPrimitives";
import { getInitials } from "../../../lib/media/salonMedia";
import { formatToken, formatWait } from "../../../lib/format";
import type { TrackingVisit } from "../../../types/api";
import { getVisitState, STATUS_LABEL } from "../visit-status";

type PassVisit = Pick<TrackingVisit, "tokenNumber" | "status"> &
  Partial<Pick<TrackingVisit, "queuePosition" | "customersAhead" | "estimatedWait" | "waitEstimateAvailable">>;

type Figure = { label: string; value: string };

function getFigures(visit: PassVisit) {
  const ahead = visit.customersAhead ?? null;
  const position = visit.queuePosition ?? null;
  const wait =
    visit.estimatedWait && visit.waitEstimateAvailable !== undefined
      ? formatWait({
          estimatedWait: visit.estimatedWait,
          waitEstimateAvailable: visit.waitEstimateAvailable,
        })
      : null;
  return {
    hasWait: wait !== null,
    position: { label: "Position", value: position !== null ? String(position) : "–" },
    ahead: {
      label: ahead === 1 ? "Customer ahead" : "Customers ahead",
      value: ahead !== null ? String(ahead) : "–",
    },
    wait: { label: "Estimated wait", value: wait ?? "Not yet known" },
  };
}

function RollingValue({ value }: { value: string }) {
  // "20–30 min" sets the number large and the unit small, but is still read out as one phrase.
  const range = /^([\d–]+) (min)$/.exec(value);
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.dd
        key={value}
        className={`tabular ${/\d|^–$/.test(value) ? "" : "is-words"}`}
        data-length={value.length > 9 ? "long" : undefined}
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -10, opacity: 0 }}
        transition={{ duration: 0.28, ease: EASE_CALM }}
      >
        {range ? (
          <>
            <span className="visually-hidden">{value}</span>
            <span aria-hidden="true">
              {range[1]}
              <small>{range[2]}</small>
            </span>
          </>
        ) : (
          value
        )}
      </motion.dd>
    </AnimatePresence>
  );
}

function FigureItem({ label, value }: Figure) {
  return (
    <div>
      <dt>{label}</dt>
      <RollingValue value={value} />
    </div>
  );
}

function StatusPill({ status }: { status: TrackingVisit["status"] }) {
  return <span className={`status-pill status-${status.toLowerCase()}`}>{STATUS_LABEL[status]}</span>;
}

/** The paper ticket: how a booking looks everywhere except the live My Queue screen. */
export function QueuePass({ visit, name }: { visit: PassVisit; name?: string }) {
  const figures = getFigures(visit);
  return (
    <div className="ticket">
      <div className="ticket-top">
        <div>
          <h2 className="ticket-token tabular">
            <small>Token</small> {formatToken(visit.tokenNumber)}
          </h2>
          {name ? <p className="ticket-name">{name}</p> : null}
        </div>
        <StatusPill status={visit.status} />
      </div>
      {visit.status === "WAITING" ? (
        <dl className="ticket-figures">
          <FigureItem {...figures.position} />
          <FigureItem {...figures.ahead} />
          <FigureItem {...figures.wait} />
        </dl>
      ) : null}
    </div>
  );
}

function BarberPortrait({ barber }: { barber: NonNullable<TrackingVisit["assignedBarber"]> }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="mirror-barber">
      {barber.profileImageUrl && !failed ? (
        <img src={barber.profileImageUrl} alt="" onError={() => setFailed(true)} />
      ) : (
        <span aria-hidden="true">{getInitials(barber.name, "B")}</span>
      )}
      <p>
        <small>Your barber</small>
        <strong>{barber.name || "Assigned"}</strong>
      </p>
    </div>
  );
}

/** While waiting, every bulb still off is a customer ahead. In the chair, they follow the service. */
function getLitBulbs(visit: TrackingVisit): number {
  if (visit.status === "WAITING") {
    return visit.customersAhead === null ? 1 : Math.max(1, MIRROR_BULBS - visit.customersAhead);
  }
  if (visit.status === "IN_PROGRESS" && visit.serviceStartedAt && visit.expectedCompletionAt) {
    const start = new Date(visit.serviceStartedAt).getTime();
    const progress = (Date.now() - start) / (new Date(visit.expectedCompletionAt).getTime() - start);
    if (Number.isFinite(progress)) {
      return Math.min(MIRROR_BULBS, Math.max(1, Math.round(progress * MIRROR_BULBS)));
    }
  }
  return MIRROR_BULBS;
}

export function LiveQueue({ visit, name }: { visit: TrackingVisit; name?: string }) {
  const figures = getFigures(visit);
  const state = getVisitState(visit);
  const inChair = state === "assigned" || state === "service";
  // Without an estimate the number of people ahead is the most useful thing to say.
  const lead = figures.hasWait ? figures.wait : figures.ahead;
  const rest = figures.hasWait ? [figures.position, figures.ahead] : [figures.position, figures.wait];

  return (
    <div className="live">
      {visit.status === "WAITING" ? (
        <Mirror lit={getLitBulbs(visit)}>
          <dl className="mirror-figures">
            <FigureItem {...lead} />
            {rest.map((figure) => (
              <FigureItem key={figure.label} {...figure} />
            ))}
          </dl>
        </Mirror>
      ) : inChair ? (
        <Mirror lit={getLitBulbs(visit)}>
          {visit.assignedBarber ? (
            <BarberPortrait barber={visit.assignedBarber} />
          ) : (
            <p className="mirror-words">
              {state === "assigned" ? "Your chair is ready" : "You're in the chair"}
            </p>
          )}
        </Mirror>
      ) : null}
      <div className="live-token">
        <h1 className="tabular">
          <small>Token</small> {formatToken(visit.tokenNumber)}
        </h1>
        {name ? <p>{name}</p> : null}
        <StatusPill status={visit.status} />
      </div>
    </div>
  );
}
