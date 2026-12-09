"use client";

import { useRef, useState, type Dispatch, type SetStateAction, type KeyboardEvent } from "react";

/** Draft controls and applied results are deliberately separate, including during refreshes. */
export function useAppliedFilters<T extends Record<string, string | boolean>>(initial: T, onApply?: () => void) {
  const defaults = useRef(initial);
  const [draft, setDraft] = useState(initial);
  const [applied, setApplied] = useState(initial);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  function apply(values = draft) {
    const pairs = [["from", "to"], ["dateFrom", "dateTo"], ["dateFilter", "dateThrough"], ["joinedFrom", "joinedTo"], ["receivedFrom", "receivedTo"], ["expirationFrom", "expirationTo"], ["expiresFrom", "expiresTo"]];
    for (const [start, end] of pairs) {
      if (values[start] && values[end] && values[start] > values[end]) {
        setError("The start date must be on or before the end date.");
        return false;
      }
    }
    setError("");
    setApplied({ ...values });
    setRevision(n => n + 1);
    onApply?.();
    return true;
  }
  function reset() {
    setDraft({ ...defaults.current });
    apply(defaults.current);
  }
  function select(patch: Partial<T>) {
    const values = { ...applied, ...patch };
    setDraft(values);
    apply(values);
  }
  function field<K extends keyof T>(key: K): [T[K], Dispatch<SetStateAction<T[K]>>] {
    return [applied[key], value => setDraft(old => ({ ...old, [key]: typeof value === "function" ? value(old[key]) : value }))];
  }
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Enter" && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      apply();
    }
  }
  return { draft, applied, field, apply, reset, select, error, revision, pending: JSON.stringify(draft) !== JSON.stringify(applied), onKeyDown };
}

export function FilterActions({ filters }: { filters: { apply: () => unknown; reset: () => void; pending: boolean; error: string } }) {
  return <div className="flex flex-wrap items-center gap-3" style={{ gridColumn: "1 / -1" }}>
    <button type="button" className="portal-button" onClick={() => filters.apply()}>Apply filters</button>
    <button type="button" className="portal-button" onClick={filters.reset}>Reset filters</button>
    {filters.pending && <span className="text-sm text-muted" role="status">Changes not applied yet.</span>}
    {filters.error && <span role="alert">{filters.error}</span>}
  </div>;
}
