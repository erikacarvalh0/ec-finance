type Snapshot = { recordedAt: Date; amountInCents: bigint };
type Investment = {
    createdAt: Date;
    appliedAt?: Date | null;
    type?: string | null;
    institution?: string | null;
    snapshots: Snapshot[];
};
export function portfolioCharts(investments: Investment[], now: Date) {
    const items = investments.map((i) => ({
        ...i,
        snapshots: i.snapshots
            .filter((s) => s.recordedAt <= now)
            .sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime()),
    }));
    const month = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth();
    const end = month(now);
    const first = items.reduce(
        (n, i) => Math.min(n, month(i.appliedAt ?? i.createdAt), ...i.snapshots.map((s) => month(s.recordedAt))),
        end,
    );
    const history = Array.from({ length: end - first + 1 }, (_, index) => {
        const m = first + index;
        const start = new Date(Date.UTC(Math.floor(m / 12), m % 12, 1));
        const next = new Date(Date.UTC(Math.floor(m / 12), (m % 12) + 1, 1));
        let total = BigInt(0),
            known = 0,
            carried = 0,
            eligible = 0;
        for (const i of items) {
            const latest = i.snapshots.filter((s) => s.recordedAt < next).at(-1);
            if (!latest && (i.appliedAt ?? i.createdAt) >= next) continue;
            eligible++;
            if (latest) {
                known++;
                total += latest.amountInCents;
                if (latest.recordedAt < start) carried++;
            }
        }
        return { period: start.toISOString().slice(0, 7), total: total.toString(), known, carried, eligible };
    });
    const distribution = (key: 'type' | 'institution') => {
        const groups = new Map<string, bigint>();
        let known = 0,
            total = BigInt(0);
        for (const i of items) {
            const s = i.snapshots.at(-1);
            if (!s) continue;
            known++;
            total += s.amountInCents;
            const name = i[key]?.trim() || 'Não informado';
            groups.set(name, (groups.get(name) ?? BigInt(0)) + s.amountInCents);
        }
        const sorted = [...groups].sort((a, b) =>
            a[1] === b[1] ? a[0].localeCompare(b[0], 'pt-BR') : a[1] > b[1] ? -1 : 1,
        );
        const rows =
            sorted.length > 6
                ? [
                      ...sorted.slice(0, 5),
                      ['Outros (agrupados)', sorted.slice(5).reduce((n, r) => n + r[1], BigInt(0))] as [string, bigint],
                  ]
                : sorted;
        return {
            known,
            total: total.toString(),
            count: items.length,
            rows: rows.map(([name, value]) => ({
                name,
                value: value.toString(),
                percent: total > BigInt(0) ? (Number(value) * 100) / Number(total) : 0,
            })),
        };
    };
    return { history, types: distribution('type'), institutions: distribution('institution') };
}
