#!/usr/bin/env python3
"""Snapshot the 2026-27 NHL for Blipit Ice.

Sources, all public:
- NHL web API standings, club schedules, rosters, club stats, play-by-play
- MoneyPuck team season summary (per-situation rates)

Played regular-season games keep the league's own play-by-play.
Future games are not invented here; the sim projects them from these rates.
"""

from __future__ import annotations

import csv
import json
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "data"
TAPE_DIR = OUT / "tapes"
AS_OF = "2026-12-24"
SEASON = "20262027"
MONEYPUCK = "https://moneypuck.com/moneypuck/playerData/seasonSummary/2026/regular/teams.csv"

COLORS = {
    "ANA": ("#F47A38", "#000000", "#B9975B"),
    "BOS": ("#FFB81C", "#000000", "#FFFFFF"),
    "BUF": ("#003087", "#FFB81C", "#C8102E"),
    "CAR": ("#CC0000", "#000000", "#A2AAAD"),
    "CBJ": ("#002654", "#CE1126", "#A4A9AD"),
    "CGY": ("#C8102E", "#F1BE48", "#111111"),
    "CHI": ("#CF0A2C", "#000000", "#FFD100"),
    "COL": ("#6F263D", "#236192", "#A2AAAD"),
    "DAL": ("#006847", "#8F8F8C", "#111111"),
    "DET": ("#CE1126", "#FFFFFF", "#111111"),
    "EDM": ("#FF4C00", "#041E42", "#FFFFFF"),
    "FLA": ("#C8102E", "#041E42", "#B9975B"),
    "LAK": ("#111111", "#A2AAAD", "#FFFFFF"),
    "MIN": ("#A6192E", "#154734", "#EAAA00"),
    "MTL": ("#AF1E2D", "#192168", "#FFFFFF"),
    "NJD": ("#CE1126", "#000000", "#FFFFFF"),
    "NSH": ("#FFB81C", "#041E42", "#FFFFFF"),
    "NYI": ("#F47D30", "#00539B", "#FFFFFF"),
    "NYR": ("#0038A8", "#CE1126", "#FFFFFF"),
    "OTT": ("#C52032", "#C2912C", "#000000"),
    "PHI": ("#F74902", "#000000", "#FFFFFF"),
    "PIT": ("#FCB514", "#000000", "#FFFFFF"),
    "SEA": ("#99D9D9", "#001628", "#E9072B"),
    "SJS": ("#006D75", "#EA7200", "#000000"),
    "STL": ("#002F87", "#FCB514", "#FFFFFF"),
    "TBL": ("#002868", "#FFFFFF", "#000000"),
    "TOR": ("#00205B", "#FFFFFF", "#A0A0A0"),
    "UTA": ("#6CACE4", "#010101", "#FFFFFF"),
    "VAN": ("#00205B", "#00843D", "#041C2C"),
    "VGK": ("#B4975A", "#333F42", "#C8102E"),
    "WPG": ("#041E42", "#AC162C", "#004C97"),
    "WSH": ("#C8102E", "#041E42", "#FFFFFF"),
}

KEEP = {
    "goal",
    "shot-on-goal",
    "missed-shot",
    "blocked-shot",
    "hit",
    "penalty",
    "faceoff",
    "period-start",
    "period-end",
    "game-end",
}


def get_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": "blipit-ice/0.1"})
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.loads(res.read().decode())


def get_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "blipit-ice/0.1"})
    with urllib.request.urlopen(req, timeout=90) as res:
        return res.read()


def name_of(node) -> str:
    if isinstance(node, str):
        return node
    if isinstance(node, dict):
        return node.get("default") or next(iter(node.values()), "")
    return ""


def fnum(row: dict, key: str) -> float:
    try:
        return float(row.get(key) or 0)
    except ValueError:
        return 0.0


def per(total: float, games: float) -> float:
    return round(total / games, 4) if games else 0.0


def compact_play(play: dict, home_id: int) -> dict | None:
    kind = play.get("typeDescKey")
    if kind not in KEEP:
        return None
    period = play.get("periodDescriptor") or {}
    details = play.get("details") or {}
    owner = details.get("eventOwnerTeamId")
    side = None
    if owner is not None:
        side = "home" if owner == home_id else "away"
    item = {
        "p": period.get("number") or 1,
        "pt": period.get("periodType") or "REG",
        "tr": play.get("timeRemaining") or "20:00",
        "k": kind,
    }
    if side:
        item["side"] = side
    if play.get("situationCode"):
        item["sit"] = play["situationCode"]
    for src, dst in (
        ("scoringPlayerId", "pid"),
        ("assist1PlayerId", "a1"),
        ("assist2PlayerId", "a2"),
        ("committedByPlayerId", "pid"),
        ("drawnByPlayerId", "drawn"),
        ("shootingPlayerId", "pid"),
        ("hittingPlayerId", "pid"),
        ("hitteePlayerId", "hittee"),
        ("winningPlayerId", "pid"),
        ("losingPlayerId", "loser"),
        ("goalieInNetId", "goalie"),
        ("xCoord", "x"),
        ("yCoord", "y"),
    ):
        if details.get(src) is not None and dst not in item:
            item[dst] = details[src]
    if details.get("shotType"):
        item["shot"] = details["shotType"]
    if details.get("descKey"):
        item["pen"] = details["descKey"]
    if details.get("duration"):
        item["dur"] = details["duration"]
    if details.get("zoneCode"):
        item["z"] = details["zoneCode"]
    if "awayScore" in details:
        item["as"] = details["awayScore"]
        item["hs"] = details["homeScore"]
    return item


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    TAPE_DIR.mkdir(parents=True, exist_ok=True)

    standings = get_json(f"https://api-web.nhle.com/v1/standings/{AS_OF}")["standings"]
    by_abbrev = {row["teamAbbrev"]["default"]: row for row in standings}
    abbrevs = sorted(by_abbrev)

    raw_csv = get_bytes(MONEYPUCK).decode()
    mp_rows = list(csv.DictReader(raw_csv.splitlines()))
    mp: dict[str, dict[str, dict]] = defaultdict(dict)
    for row in mp_rows:
        mp[row["team"]][row["situation"]] = row

    print(f"standings {len(abbrevs)} moneypuck teams {len(mp)}")

    schedules: dict[str, dict] = {}
    rosters: dict[str, dict] = {}
    stats: dict[str, dict] = {}

    def load_club(abbrev: str):
        schedule = get_json(f"https://api-web.nhle.com/v1/club-schedule-season/{abbrev}/{SEASON}")
        roster = get_json(f"https://api-web.nhle.com/v1/roster/{abbrev}/current")
        club = get_json(f"https://api-web.nhle.com/v1/club-stats/{abbrev}/{SEASON}/2")
        return abbrev, schedule, roster, club

    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(load_club, abbrev) for abbrev in abbrevs]
        for fut in as_completed(futures):
            abbrev, schedule, roster, club = fut.result()
            schedules[abbrev] = schedule
            rosters[abbrev] = roster
            stats[abbrev] = club
            print("club", abbrev, flush=True)

    games: dict[int, dict] = {}
    for abbrev, schedule in schedules.items():
        for game in schedule.get("games") or []:
            if game.get("gameType") != 2:
                continue
            games[game["id"]] = game

    final_ids = [gid for gid, game in games.items() if game.get("gameState") == "OFF"]
    print("regular season", len(games), "played", len(final_ids))

    players: dict[str, dict] = {}

    def add_player(team: str, person: dict, stat: dict | None, group: str) -> None:
        pid = str(person.get("id") or person.get("playerId"))
        if not pid or pid == "None":
            return
        first = name_of(person.get("firstName"))
        last = name_of(person.get("lastName"))
        pos = person.get("positionCode") or (stat or {}).get("positionCode") or group[:1].upper()
        entry = players.get(pid, {})
        entry.update(
            {
                "id": int(pid),
                "first": first,
                "last": last,
                "team": team,
                "pos": pos,
                "num": person.get("sweaterNumber") or entry.get("num"),
                "shoots": person.get("shootsCatches") or entry.get("shoots") or "L",
            }
        )
        if stat:
            entry["gp"] = stat.get("gamesPlayed") or 0
            if group == "goalies":
                entry["ga"] = stat.get("goalsAgainst")
                entry["sa"] = stat.get("shotsAgainst")
                entry["sv"] = stat.get("saves")
                entry["svp"] = stat.get("savePctg") or stat.get("savePercentage")
                entry["wins"] = stat.get("wins")
                entry["toi"] = stat.get("timeOnIce") or stat.get("avgTimeOnIce")
            else:
                entry["g"] = stat.get("goals") or 0
                entry["a"] = stat.get("assists") or 0
                entry["pts"] = stat.get("points") or 0
                entry["sog"] = stat.get("shots") or 0
                entry["pim"] = stat.get("penaltyMinutes") or 0
                entry["toi"] = stat.get("avgTimeOnIcePerGame") or 0
                entry["fo"] = stat.get("faceoffWinPctg") or 0
                entry["ppg"] = stat.get("powerPlayGoals") or 0
                entry["shg"] = stat.get("shorthandedGoals") or 0
                entry["pm"] = stat.get("plusMinus") or 0
        players[pid] = entry

    teams = []
    home_gf = home_ga = home_gp = road_gf = road_gp = 0
    ot_games = so_games = reg_games = 0

    for abbrev in abbrevs:
        row = by_abbrev[abbrev]
        gp = row["gamesPlayed"] or 1
        home_gf += row["homeGoalsFor"]
        home_ga += row["homeGoalsAgainst"]
        home_gp += row["homeGamesPlayed"]
        road_gf += row["roadGoalsFor"]
        road_gp += row["roadGamesPlayed"]
        situations = mp.get(abbrev, {})
        all_row = situations.get("all", {})
        five = situations.get("5on5", {})
        pp = situations.get("5on4", {})
        pk = situations.get("4on5", {})
        games_mp = fnum(all_row, "games_played") or gp
        roster = rosters[abbrev]
        club = stats[abbrev]
        stat_by_id = {}
        for group in ("skaters", "goalies"):
            for stat in club.get(group) or []:
                stat_by_id[stat["playerId"]] = (group, stat)
        counts = {"F": 0, "D": 0, "G": 0}
        for group, key in (("forwards", "F"), ("defensemen", "D"), ("goalies", "G")):
            for person in roster.get(group) or []:
                counts[key] += 1
                pair = stat_by_id.get(person["id"])
                add_player(abbrev, person, pair[1] if pair else None, pair[0] if pair else group)
        # Stats for players who have played but are not on the current roster list.
        for pid, (group, stat) in stat_by_id.items():
            if str(pid) not in players or players[str(pid)].get("team") != abbrev:
                add_player(
                    abbrev,
                    {
                        "id": pid,
                        "firstName": stat.get("firstName"),
                        "lastName": stat.get("lastName"),
                        "positionCode": stat.get("positionCode") or ("G" if group == "goalies" else "C"),
                    },
                    stat,
                    group,
                )
        colors = COLORS.get(abbrev, ("#D7F1FF", "#07131C", "#E4C16A"))
        city = row["placeName"]["default"]
        nick = row["teamCommonName"]["default"]
        teams.append(
            {
                "abbrev": abbrev,
                "id": row.get("teamAbbrev") and None,
                "city": city,
                "nickname": nick,
                "name": f"{city} {nick}",
                "conference": row["conferenceName"],
                "division": row["divisionName"],
                "colors": {"primary": colors[0], "secondary": colors[1], "accent": colors[2]},
                "rosterSize": counts,
                "record": {
                    "gp": row["gamesPlayed"],
                    "w": row["wins"],
                    "l": row["losses"],
                    "otl": row["otLosses"],
                    "pts": row["points"],
                    "rw": row["regulationWins"],
                    "gf": row["goalFor"],
                    "ga": row["goalAgainst"],
                    "homeGf": row["homeGoalsFor"],
                    "homeGa": row["homeGoalsAgainst"],
                    "homeGp": row["homeGamesPlayed"],
                    "roadGf": row["roadGoalsFor"],
                    "roadGa": row["roadGoalsAgainst"],
                    "roadGp": row["roadGamesPlayed"],
                },
                "rates": {
                    "gf": round(row["goalFor"] / gp, 4),
                    "ga": round(row["goalAgainst"] / gp, 4),
                    "sf": per(fnum(all_row, "shotsOnGoalFor"), games_mp),
                    "sa": per(fnum(all_row, "shotsOnGoalAgainst"), games_mp),
                    "miss": per(fnum(all_row, "missedShotsFor"), games_mp),
                    "blocked": per(fnum(all_row, "blockedShotAttemptsFor"), games_mp),
                    "hits": per(fnum(all_row, "hitsFor"), games_mp),
                    "pen": per(fnum(all_row, "penaltiesFor"), games_mp),
                    "pim": per(fnum(all_row, "penalityMinutesFor"), games_mp),
                    "fo": round(
                        fnum(all_row, "faceOffsWonFor")
                        / max(1, fnum(all_row, "faceOffsWonFor") + fnum(all_row, "faceOffsWonAgainst")),
                        4,
                    ),
                    "ppg": per(fnum(pp, "goalsFor"), games_mp),
                    "shg": per(fnum(pk, "goalsFor"), games_mp),
                    "ppShots": per(fnum(pp, "shotsOnGoalFor"), games_mp),
                    "esGf": per(fnum(five, "goalsFor"), games_mp),
                    "xgf": per(fnum(all_row, "xGoalsFor"), games_mp),
                    "xga": per(fnum(all_row, "xGoalsAgainst"), games_mp),
                },
            }
        )

    # Team ids from a schedule payload (standings abbrev object has no numeric id).
    id_by_abbrev: dict[str, int] = {}
    for game in games.values():
        id_by_abbrev[game["homeTeam"]["abbrev"]] = game["homeTeam"]["id"]
        id_by_abbrev[game["awayTeam"]["abbrev"]] = game["awayTeam"]["id"]
    for team in teams:
        team["id"] = id_by_abbrev.get(team["abbrev"])

    schedule = []
    for gid, game in sorted(games.items(), key=lambda item: (item[1]["gameDate"], item[0])):
        outcome = (game.get("gameOutcome") or {}).get("lastPeriodType")
        state = game.get("gameState")
        if state == "OFF":
            if outcome == "SO":
                so_games += 1
            elif outcome == "OT":
                ot_games += 1
            else:
                reg_games += 1
        schedule.append(
            {
                "id": gid,
                "date": game["gameDate"],
                "state": state,
                "away": game["awayTeam"]["abbrev"],
                "home": game["homeTeam"]["abbrev"],
                "awayScore": game["awayTeam"].get("score") if state == "OFF" else None,
                "homeScore": game["homeTeam"].get("score") if state == "OFF" else None,
                "outcome": outcome if state == "OFF" else None,
                "venue": (game.get("venue") or {}).get("default") or "",
            }
        )

    def load_tape(gid: int):
        try:
            payload = get_json(f"https://api-web.nhle.com/v1/gamecenter/{gid}/play-by-play")
        except Exception as exc:  # noqa: BLE001
            return gid, None, str(exc)
        home_id = payload["homeTeam"]["id"]
        events = []
        for play in payload.get("plays") or []:
            item = compact_play(play, home_id)
            if item:
                events.append(item)
        for spot in payload.get("rosterSpots") or []:
            pid = str(spot["playerId"])
            if pid not in players:
                add_player(
                    payload["homeTeam"]["abbrev"]
                    if spot["teamId"] == home_id
                    else payload["awayTeam"]["abbrev"],
                    {
                        "id": spot["playerId"],
                        "firstName": spot.get("firstName"),
                        "lastName": spot.get("lastName"),
                        "positionCode": spot.get("positionCode"),
                        "sweaterNumber": spot.get("sweaterNumber"),
                    },
                    None,
                    "goalies" if spot.get("positionCode") == "G" else "skaters",
                )
            elif not players[pid].get("num"):
                players[pid]["num"] = spot.get("sweaterNumber")
        meta = {
            "awaySog": payload["awayTeam"].get("sog"),
            "homeSog": payload["homeTeam"].get("sog"),
        }
        return gid, {"events": events, **meta}, None

    failures = []
    done = 0
    with ThreadPoolExecutor(max_workers=10) as pool:
        futures = [pool.submit(load_tape, gid) for gid in final_ids]
        for fut in as_completed(futures):
            gid, tape, err = fut.result()
            done += 1
            if tape is None:
                failures.append({"id": gid, "error": err})
                print("tape fail", gid, err, flush=True)
                continue
            (TAPE_DIR / f"{gid}.json").write_text(json.dumps(tape, separators=(",", ":")))
            if done % 40 == 0:
                print(f"tapes {done}/{len(final_ids)}", flush=True)

    played = reg_games + ot_games + so_games
    league_gf = sum(team["rates"]["gf"] for team in teams) / len(teams)
    league_sf = sum(team["rates"]["sf"] for team in teams) / len(teams)
    league_pen = sum(team["rates"]["pen"] for team in teams) / len(teams)
    league_hits = sum(team["rates"]["hits"] for team in teams) / len(teams)
    league_miss = sum(team["rates"]["miss"] for team in teams) / len(teams)
    league_blocked = sum(team["rates"]["blocked"] for team in teams) / len(teams)
    league_pim = sum(team["rates"]["pim"] for team in teams) / len(teams)
    league_ppg = sum(team["rates"]["ppg"] for team in teams) / len(teams)
    league_shg = sum(team["rates"]["shg"] for team in teams) / len(teams)
    faceoffs = []
    for abbrev, situations in mp.items():
        all_row = situations.get("all")
        if not all_row:
            continue
        games_mp = fnum(all_row, "games_played") or 1
        faceoffs.append(
            (fnum(all_row, "faceOffsWonFor") + fnum(all_row, "faceOffsWonAgainst")) / games_mp
        )
    league = {
        "asOf": AS_OF,
        "season": SEASON,
        "teams": len(teams),
        "gf": round(league_gf, 4),
        "sf": round(league_sf, 4),
        "pen": round(league_pen, 4),
        "pim": round(league_pim, 4),
        "hits": round(league_hits, 4),
        "miss": round(league_miss, 4),
        "blocked": round(league_blocked, 4),
        "ppg": round(league_ppg, 4),
        "shg": round(league_shg, 4),
        "faceoffs": round(sum(faceoffs) / len(faceoffs), 3) if faceoffs else 58,
        "homeGf": round(home_gf / home_gp, 4) if home_gp else league_gf,
        "roadGf": round(road_gf / road_gp, 4) if road_gp else league_gf,
        "played": played,
        "otShare": round(ot_games / played, 4) if played else 0.2,
        "soShare": round(so_games / played, 4) if played else 0.08,
        "extraShare": round((ot_games + so_games) / played, 4) if played else 0.25,
        "otOfExtra": round(ot_games / (ot_games + so_games), 4) if (ot_games + so_games) else 0.55,
        "sources": [
            "https://api-web.nhle.com/",
            MONEYPUCK,
        ],
    }
    # One goal of home edge, split so the two teams still add up.
    league["homeEdge"] = round((league["homeGf"] - league["roadGf"]) / 2, 4)

    (OUT / "league.json").write_text(json.dumps(league, indent=2))
    (OUT / "teams.json").write_text(json.dumps(teams, indent=2))
    (OUT / "players.json").write_text(json.dumps(list(players.values()), separators=(",", ":")))
    (OUT / "schedule.json").write_text(json.dumps(schedule, separators=(",", ":")))
    (OUT / "tape-index.json").write_text(
        json.dumps([gid for gid in final_ids if (TAPE_DIR / f"{gid}.json").exists()])
    )
    roster_rows = []
    for abbrev in abbrevs:
        roster = rosters[abbrev]
        roster_rows.append(
            {
                "abbrev": abbrev,
                "forwards": len(roster.get("forwards") or []),
                "defense": len(roster.get("defensemen") or []),
                "goalies": len(roster.get("goalies") or []),
            }
        )
    (OUT / "roster-counts.json").write_text(json.dumps(roster_rows, indent=2))
    print(json.dumps({"league": league, "failures": len(failures), "players": len(players)}, indent=2))
    if failures:
        (OUT / "tape-failures.json").write_text(json.dumps(failures, indent=2))


if __name__ == "__main__":
    main()
