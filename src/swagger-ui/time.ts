import {useEffect, useState} from "react";

/** Re-renders every `ms`, so a time shown relative to now stays current; null stops it. */
export function useTick(ms: number | null) {
    const [, setTick] = useState(0);
    useEffect(() => {
        if (ms === null) return;
        const id = setInterval(() => setTick((t) => t + 1), ms);
        return () => clearInterval(id);
    }, [ms]);
}

/** Seconds are counted in steps of this many: a figure that changes every second draws the eye. */
export const SECONDS_STEP = 5;

const UNITS: [label: string, seconds: number][] = [["d", 86_400], ["h", 3600], ["min", 60], ["sec", 1]];

/** "05 sec ago", "12 min ago": an age in ms in its largest unit, with two digits so counting up doesn't move what follows. */
export function timeAgo(ageMs: number): string {
    const seconds = Math.max(0, Math.floor(ageMs / 1000));
    const [label, size] = UNITS.find(([, unit]) => seconds >= unit) ?? UNITS[UNITS.length - 1];
    const count = size === 1 ? seconds - seconds % SECONDS_STEP : Math.floor(seconds / size);
    return `${String(count).padStart(2, "0")} ${label} ago`;
}
