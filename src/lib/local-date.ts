// The app's users are in Brazil while the server runs in UTC. "Current month"
// must follow the user's calendar: between 21:00 and midnight on the last day
// of a month, UTC is already in the next one.
const APP_TIME_ZONE = 'America/Sao_Paulo';

/** Current month as YYYY-MM in the app's time zone. */
export function currentMonth(now: Date = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit' }).format(now);
}

/** Today as YYYY-MM-DD in the app's time zone (default dates in forms). */
export function currentDate(now: Date = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
