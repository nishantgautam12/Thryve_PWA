import { TicketIcon } from "../icons/Icons";

const CONFETTI = [
  { x: 14, y: 40, turn: 30, color: "#5cb8a0" },
  { x: 4, y: 62, turn: -32, color: "#f59a3c" },
  { x: 14, y: 80, turn: -40, color: "#5f3c95" },
  { x: 160, y: 38, turn: -52, color: "#5f3c95" },
  { x: 172, y: 56, turn: 12, color: "#d9cbf5" },
  { x: 164, y: 74, turn: 28, color: "#f59a3c" },
];

/** The ticket in its lilac disc. Confetti is kept for a booking that has just gone through. */
export function TicketBadge({ celebrate = false }: { celebrate?: boolean }) {
  return (
    <span className="ticket-badge" aria-hidden="true">
      {celebrate ? (
        <svg className="confetti" viewBox="0 0 184 112">
          {CONFETTI.map(({ x, y, turn, color }) => (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="10"
              height="4"
              rx="1.5"
              fill={color}
              transform={`rotate(${turn} ${x + 5} ${y + 2})`}
            />
          ))}
        </svg>
      ) : null}
      <i>
        <TicketIcon size={46} />
      </i>
    </span>
  );
}
