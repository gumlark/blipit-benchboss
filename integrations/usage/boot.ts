import { mountReports, type Gates } from "./client";
declare const __BENCH_USAGE__: Gates;
try {
  mountReports(window, __BENCH_USAGE__);
} catch {
  // A blocked provider must never prevent the game from opening.
}
