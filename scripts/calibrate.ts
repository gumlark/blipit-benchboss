import { makeLeague } from "@blipit/league";
import { start, simulate, eventHash } from "@blipit/engine";
const [a, b] = makeLeague();
const data: Record<string, number>[] = [];
const begin = performance.now();
for (let i = 0; i < Number(process.argv[2] || 5); i++) {
  const g = simulate(start(i % 2 ? a : b, i % 2 ? b : a, "winter" + i));
  const count = (k: string) => g.events.filter((e) => e.kind === k).length;
  const row = {
    i,
    away: g.score[0],
    home: g.score[1],
    goals: g.goals.length,
    shots: g.shots[0] + g.shots[1],
    attempts: count("shot"),
    penalties: count("penalty"),
    save: count("save") / Math.max(1, count("save") + g.goals.length),
    shifts: g.stats.reduce((n, p) => n + p.shifts, 0),
    ot: +(g.period > 3),
    so: +!!g.attempts[0],
    homeWin: +(g.score[1] > g.score[0]),
    hits: count("hit"),
    whistles: count("whistle"),
    passes: count("pass"),
    boards: count("boards"),
    stuck: g.events.filter((e) => e.text.startsWith("Puck tied")).length,
  };
  if (i === 0)
    console.log(
      "hash",
      eventHash(g),
      g.events.length,
      Object.entries(
        Object.groupBy(
          g.events.filter((e) => e.kind === "whistle"),
          (e) => e.text.split(" ")[0],
        ),
      ).map(([k, v]) => [k, v?.length]),
    );
  data.push(row);
}
console.log("ms/game", (performance.now() - begin) / data.length);
console.table(
  Object.keys(data[0]).map((key) => {
    const a = data.map((r) => r[key as keyof typeof r]).sort((x, y) => x - y);
    return {
      key,
      min: a[0],
      median: a[Math.floor(a.length / 2)],
      mean: +(a.reduce((a, b) => a + b, 0) / a.length).toFixed(4),
      max: a.at(-1),
    };
  }),
);
