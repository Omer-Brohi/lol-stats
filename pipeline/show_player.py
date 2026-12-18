"""Print a player's most recent games from the built JSON, to check them by eye.

    python pipeline/show_player.py Faker 5
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import clean
import config


def main() -> None:
    name = sys.argv[1] if len(sys.argv) > 1 else "Faker"
    count = int(sys.argv[2]) if len(sys.argv) > 2 else 5
    index = json.loads((config.OUTPUT_DIR / "players" / "index.json").read_text(encoding="utf-8"))
    matches = [p for p in index if p["name"].lower() == name.lower()]
    if not matches:
        raise SystemExit(f"No player named {name!r}")
    for player in matches:
        safe = clean.make_safe_id(player["id"])
        data = json.loads((config.OUTPUT_DIR / "players" / f"{safe}.json").read_text(encoding="utf-8"))
        print(f"{data['name']} ({data['team']}, {data['position']}) - {len(data['games'])} games in the data")
        for g in data["games"][:count]:
            opp = g["opponent"] or {}
            print(f"  {g['date'][:10]}  {g['league']:<5} {'WIN ' if g['result'] else 'LOSS'} "
                  f"{g['champion']:<12} {g['kills']}/{g['deaths']}/{g['assists']}  CS {g['cs']}  "
                  f"vs {g['opponentTeam']}  lane: {opp.get('name')} ({opp.get('champion')}) "
                  f"{opp.get('kills')}/{opp.get('deaths')}/{opp.get('assists')}")


if __name__ == "__main__":
    main()
