import type { Box, Player, Team } from "@blipit/league";
export type { Team, Player, Box };
export type Side = 0 | 1;
export type XY = { x: number; y: number };
export type Body = XY & { vx: number; vy: number };
export type Actor = Body & { i: number; side: Side; slot: number; action: string };
export type Puck = Body & { z: number; vz: number; owner: number };
export type Approach = {
  kind: "shootout" | "penaltyShot";
  shooter: number;
  goalie: number;
  round: number;
  started: number;
  stage: "setup" | "skate" | "release" | "goal" | "save";
};
/** Contact in rink feet before the puck is held, dropped or deflected. */
export type SaveContact = XY & {
  z: number;
  tick: number;
  goalie: number;
  response: "freeze" | "outlet" | "rebound";
};
export type Frame = {
  phase?: Game["phase"];
  wait?: number;
  approach?: Approach;
  attempts?: number[];
  shootout?: number[];
  shots?: number[];
  strength?: number[];
  fight?: Game["fight"];
  ejected?: number[];
  signal?: string;
  penalized?: number[];
  /** Newly assessed skater before the next lineup. */
  infraction?: number;
  tick: number;
  period: number;
  clock: number;
  score: number[];
  puck: Puck;
  saveContact?: SaveContact;
  players: Actor[];
  event: string;
};
export type Kind =
  | "start"
  | "faceoff"
  | "pass"
  | "carry"
  | "dump"
  | "takeaway"
  | "hit"
  | "shot"
  | "block"
  | "save"
  | "goal"
  | "post"
  | "tip"
  | "boards"
  | "whistle"
  | "penalty"
  | "delayed"
  | "release"
  | "change"
  | "coach"
  | "intermission"
  | "overtime"
  | "shootout"
  | "penaltyShot"
  | "final";
export type GameEvent = {
  tick: number;
  period: number;
  clock: number;
  kind: Kind;
  side: number;
  player: number;
  other: number;
  text: string;
  x: number;
  y: number;
  score: number[];
};
export type Penalty = {
  i: number;
  side: Side;
  kind: "Minor" | "Double" | "Major" | "Misconduct";
  remaining: number;
  queued: boolean;
  /** Clock has run out, but another skater's clock took this spot. Rule 26.2. */
  waiting?: boolean;
  /** Used only to order simultaneous assessments under Rule 26.3. */
  assessedAt?: number;
  offset: boolean;
  reason: string;
};
export type Coach = {
  strategy: "Balanced" | "Attack" | "Protect";
  forecheck: 1 | 2 | 3;
  pressure: number;
  breakout: "Carry" | "Stretch" | "Chip";
  special: "Umbrella" | "Crash";
  line: number;
  pair: number;
  match: boolean;
  goalie: number;
  pull: boolean;
  timeout: boolean;
  order: number[];
  risk: number;
};
export type Command = {
  tick: number;
  managed?: number;
  side: Side;
  patch: Partial<Coach>;
  source: "human" | "auto";
};
export type Brain = Actor & {
  replacement?: number;
  sight?: { vx: number; vy: number; side: number };
  target: XY;
  lastSeen: XY;
  energy: number;
  confidence: number;
  reaction: number;
  next: number;
  shift: number;
  memory: string;
  intent: string;
  trace: string;
  since: number;
};
export type Game = Omit<Box, "teams"> & {
  approach?: Approach;
  /** Pre-penalty-shot units retained through the stopped-clock attempt. */
  priorUnits?: [number[], number[]];
  pendingDiscipline?: {
    eject?: boolean;
    i: number;
    kind: Penalty["kind"];
    reason: string;
    offset: boolean;
  }[];
  ejected: number[];
  fight?: { a: number; b: number; until: number };
  alternate?: boolean[];
  key: number;
  version: 1 | 2;
  upgradedAt?: number;
  seedVersion: 1;
  rules: {
    version: 1;
    periodSeconds: number;
    otSeconds: number;
    playoff: boolean;
    reliefTiebreak?: boolean;
  };
  teams: [Team, Team];
  tick: number;
  clock: number;
  players: Brain[];
  puck: Puck;
  saveContact?: SaveContact;
  active: [number[], number[]];
  events: GameEvent[];
  coaches: [Coach, Coach];
  commands: Command[];
  penalties: Penalty[];
  delayed: Penalty | null;
  phase: "faceoff" | "play" | "intermission" | "shootout" | "final";
  wait: number;
  spot: XY;
  line: number[];
  pair: number[];
  changed: number[];
  strength: number[];
  offside: number;
  last: number;
  touches: number[];
  held: number;
  flight: string;
  intended: number;
  icing: number;
  loose: number;
  shotBy: number;
  shotQuality: number;
  attempts: number[];
  managed: number;
  prompt: string;
  asked: number;
  stoppage: string;
  hold: number[];
  penaltyFrom: number;
  lastPass: number;
  chances: number[];
  releaseAt: number;
  releasePoint?: XY;
  autoRisk: number;
};
