import * as React from "react";
import { type Frame, type Team, side } from "@blipit/engine";
import { Crest, inkOn } from "@blipit/sports-core/ui";
export function Rink({ f, teams }: { f: Frame; teams: Team[] }) {
  return (
    <svg className="rink" viewBox="-103 -47 206 94" aria-label="Live rink" role="img">
      <defs>
        <linearGradient id="ice" x2=".3" y2="1">
          <stop stopColor="#c6e0ec" />
          <stop stopColor="#f9fdff" offset=".42" />
          <stop stopColor="#d8ecfb" offset="1" />
        </linearGradient>
      </defs>
      <rect
        x="-101"
        y="-43.5"
        width="202"
        height="87"
        rx="29"
        fill="url(#ice)"
        stroke="#8aabc1"
        strokeWidth="1.5"
      />
      <path d="M0-42V42" stroke="#ec6b78" strokeWidth="1" strokeDasharray="1.5 .4" />
      <circle r="15" fill="none" stroke="#4886ba" strokeWidth=".6" />
      <g opacity=".27" transform="translate(-10 -10)">
        <Crest {...teams[1]} name={teams[1].crest} size={20} />
      </g>
      {[-1, 1].map((d) => (
        <g key={d} transform={"scale(" + d + ",1)"}>
          <path d="M25-42V42" stroke="#558bc4" strokeWidth="1.4" />
          <path d="M89-37V37" stroke="#e56876" strokeWidth=".4" />
          <path d="M89-5a6 6 0 0 0 0 10" fill="#7cc7ea" stroke="#cd445d" strokeWidth=".4" />
          <path d="M89-3h4v6h-4z" fill="#fafafa" stroke="#d4364d" strokeWidth=".7" />
          {[-22, 22].map((y) => (
            <g key={y} fill="#df5064">
              <circle cx={69} cy={y} r={15} fill="none" stroke="#e56876" strokeWidth=".45" />
              <circle cx={69} cy={y} r={1} />
              <circle cx={20} cy={y} r={1} />
            </g>
          ))}
        </g>
      ))}
      {f.players.map((a) => (
        <g key={a.i} style={{ transform: "translate(" + a.x + "px," + a.y + "px)" }}>
          {a.i === f.puck.owner && <circle r="5" stroke="#e89016" fill="none" strokeWidth="1" />}
          <circle
            r={a.slot >= 18 ? 4 : 3.55}
            stroke="#142339"
            strokeWidth=".55"
            fill={a.side ? teams[1].home : teams[0].away}
          />
          <text
            textAnchor="middle"
            y="1.23"
            fontSize="3.3"
            fontWeight="800"
            fill={inkOn(a.side ? teams[1].home : teams[0].away)}
            stroke={inkOn(a.side ? teams[1].home : teams[0].away)}
            strokeWidth=".12"
          >
            {teams[side(a.i)].players[a.slot].number}
          </text>
        </g>
      ))}
      <circle
        cx={f.puck.x}
        cy={f.puck.y}
        r={1.35 + f.puck.z * 0.055}
        stroke="#fff"
        strokeWidth=".42"
        fill="#101828"
      />
    </svg>
  );
}
