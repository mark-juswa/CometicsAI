"use client";
import { useEffect, useRef, useState } from "react";
import { CalendarClock, ChevronDown } from "lucide-react";
import { businessRequest } from "@/lib/business/client";
type Hours = { day: number; start: string; end: string };
const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
function displayTime(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return value;
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}
export function WorkAvailability() {
  const [hours, setHours] = useState<Hours[]>([]),
    [available, setAvailable] = useState(false),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const locked = useRef(false);
  const scheduledDays = hours.length;
  useEffect(() => {
    let active = true;
    businessRequest("/api/stylist/availability")
      .then((d) => {
        if (active) {
          setHours(d.hours);
          setAvailable(d.available);
          setReady(true);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function save(nextAvailable = available) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const d = await businessRequest("/api/stylist/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ available: nextAvailable, hours }),
      });
      setHours(d.hours);
      setAvailable(d.available);
      setMessage(
        d.available
          ? "You are available for new bookings during your working hours."
          : "New bookings are paused. Your existing appointments remain on your schedule.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save availability.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <section
      className="work-availability-panel mb-6"
      aria-labelledby="work-availability-title"
    >
      <div className="availability-header">
        <div className="availability-intro">
          <p className="availability-eyebrow">Booking preferences</p>
          <h2 id="work-availability-title" className="font-serif">
            Work availability
          </h2>
          <p className="availability-description">
            Set when you can take appointments. Existing bookings are always
            kept on your schedule.
          </p>
        </div>
        <div className="availability-status">
          <span className="availability-status-label">Booking status</span>
          <button
            type="button"
            role="switch"
            aria-checked={available}
            disabled={!ready || busy}
            onClick={() => void save(!available)}
            className="availability-switch"
          >
            <span className="availability-switch-text">
              {!ready
                ? "Loading availability…"
                : busy
                  ? "Saving…"
                  : available
                    ? "Available to work"
                    : "Not available"}
            </span>
            <span className="availability-switch-track" aria-hidden="true">
              <span />
            </span>
          </button>
          <span className="availability-status-note">
            {!ready
              ? "Checking your booking status."
              : available
                ? "New bookings can be assigned to you."
                : "New bookings are paused."}
          </span>
        </div>
      </div>
      {ready && (
        <div className="availability-week">
          <div className="availability-week-heading">
            <div>
              <h3>Your working week</h3>
              <p>Times shown in Philippine time</p>
            </div>
            <span>
              {scheduledDays} {scheduledDays === 1 ? "day" : "days"} scheduled
            </span>
          </div>
          <div className="availability-week-grid">
            {days.map((name, day) => {
              const entry = hours.find((row) => row.day === day);
              return (
                <div
                  key={day}
                  className={`availability-day ${entry ? "is-scheduled" : "is-off"}`}
                >
                  <span className="availability-day-name">
                    <span aria-hidden="true">{name.slice(0, 3)}</span>
                    <span className="sr-only">{name}</span>
                  </span>
                  <span className="availability-day-time">
                    {entry
                      ? `${displayTime(entry.start)} – ${displayTime(entry.end)}`
                      : "Day off"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <fieldset className="availability-editor" disabled={!ready || busy}>
        <details>
          <summary>
            <span className="availability-editor-icon" aria-hidden="true">
              <CalendarClock size={20} />
            </span>
            <span className="availability-editor-label">
              <strong>Weekly working hours</strong>
              <small>Choose your days and set the time for each shift</small>
            </span>
            <ChevronDown
              className="availability-editor-chevron"
              size={18}
              aria-hidden="true"
            />
          </summary>
          <div className="availability-editor-content">
            <p className="availability-editor-help">
              Enable each working day and set its hours. Set a schedule before
              turning availability on.
            </p>
            <div className="availability-hours-grid">
              {days.map((name, day) => {
                const entry = hours.find((row) => row.day === day);
                return (
                  <div
                    key={day}
                    className={`availability-hours-row ${entry ? "is-scheduled" : "is-off"}`}
                  >
                    <label className="availability-hours-day">
                      <input
                        type="checkbox"
                        checked={!!entry}
                        onChange={(e) =>
                          setHours(
                            e.target.checked
                              ? [
                                  ...hours,
                                  { day, start: "09:00", end: "17:00" },
                                ]
                              : hours.filter((row) => row.day !== day),
                          )
                        }
                      />
                      {name}
                    </label>
                    {entry ? (
                      <>
                        <label className="availability-hours-time">
                          From
                          <input
                            aria-label={`${name} start`}
                            type="time"
                            required
                            value={entry.start}
                            onChange={(e) =>
                              setHours(
                                hours.map((row) =>
                                  row.day === day
                                    ? { ...row, start: e.target.value }
                                    : row,
                                ),
                              )
                            }
                          />
                        </label>
                        <label className="availability-hours-time">
                          Until
                          <input
                            aria-label={`${name} end`}
                            type="time"
                            required
                            value={entry.end}
                            onChange={(e) =>
                              setHours(
                                hours.map((row) =>
                                  row.day === day
                                    ? { ...row, end: e.target.value }
                                    : row,
                                ),
                              )
                            }
                          />
                        </label>
                      </>
                    ) : (
                      <span className="availability-hours-off">Day off</span>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              className="studio-primary-button availability-save"
              onClick={() => void save()}
            >
              Save working hours
            </button>
          </div>
        </details>
      </fieldset>
      {!ready && !error && (
        <p role="status" className="mt-3 text-sm text-muted">
          Loading your availability…
        </p>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm text-success">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-error">
          {error}
        </p>
      )}
    </section>
  );
}
