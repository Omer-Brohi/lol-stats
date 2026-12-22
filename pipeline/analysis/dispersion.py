"""Dispersion check for the Line Checker: is Poisson good enough, or do we need a negative binomial?

    python pipeline/analysis/dispersion.py

A Poisson assumes variance == mean. If a player's games vary much more than that
("overdispersed"), a negative binomial (NB) fits better. Its extra number r ("size")
sets the spread: variance = mean + mean^2 / r, so a small r means a lot of spread.

For each stat this prints, over players with 10+ maps:
  - the typical variance / mean ratio (1.0 = Poisson is fine)
  - the share of players above 1.2
  - the best single r (maximum likelihood, using each player's own mean)
and the same for real series totals (maps 1+2, maps 1-3), to see whether a series behaves
like independent maps added up (then r_series ~= maps x r_map) or is more spread out.
"""
import math
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # so `import config` works

import clean
import config
import series

STATS = ["kills", "deaths", "assists", "cs"]
MIN_MAPS = 10
R_GRID = np.exp(np.linspace(math.log(0.5), math.log(500), 400))  # r values tried

_lgamma = np.frompyfunc(math.lgamma, 1, 1)


def nb_loglik(x: np.ndarray, mean: np.ndarray, r: float) -> float:
    """Total log-likelihood of counts x under NB(mean, r)."""
    p = r / (r + mean)  # chance of "success" in the r-parametrisation
    ll = _lgamma(x + r) - _lgamma(r) - _lgamma(x + 1) + r * np.log(p) + x * np.log1p(-p)
    return float(np.sum(ll.astype(float)))


def poisson_loglik(x: np.ndarray, mean: np.ndarray) -> float:
    ll = x * np.log(mean) - mean - _lgamma(x + 1).astype(float)
    return float(np.sum(ll))


def best_r(x: np.ndarray, mean: np.ndarray) -> tuple[float, float]:
    """The r with the highest likelihood (a coarse search, then a fine one), and that log-likelihood."""
    scores = [nb_loglik(x, mean, r) for r in R_GRID[::8]]
    i = int(np.argmax(scores)) * 8
    fine = R_GRID[max(0, i - 8): i + 9]
    scores = [nb_loglik(x, mean, r) for r in fine]
    j = int(np.argmax(scores))
    return float(fine[j]), scores[j]


def report(label: str, df: pd.DataFrame, value: str, group: str) -> float | None:
    """Print the dispersion summary of `value` per `group` (a player). Returns the best r."""
    d = df.dropna(subset=[value])
    stats = d.groupby(group)[value].agg(["count", "mean", "var"])
    keep = stats[(stats["count"] >= MIN_MAPS) & (stats["mean"] > 0)]
    if keep.empty:
        print(f"  {label:<22} not enough data")
        return None
    ratio = keep["var"] / keep["mean"]
    d = d[d[group].isin(keep.index)]
    x = d[value].to_numpy(dtype=float)
    mean = d[group].map(keep["mean"]).to_numpy(dtype=float)
    r, ll_nb = best_r(x, mean)
    ll_pois = poisson_loglik(x, mean)
    print(f"  {label:<22} players={len(keep):>5}  mean={keep['mean'].median():7.2f}  "
          f"var/mean median={ratio.median():5.2f} (IQR {ratio.quantile(.25):.2f}-{ratio.quantile(.75):.2f})  "
          f">1.2: {(ratio > 1.2).mean():4.0%}  best r={r:6.1f}  "
          f"log-lik per row NB={ll_nb / len(x):.3f} Poisson={ll_pois / len(x):.3f}")
    return r


def series_totals(players: pd.DataFrame, maps: int, formats: set[str]) -> pd.DataFrame:
    """One row per player and series: the stat added up over maps 1..`maps` (only if the player played all of them)."""
    d = players[players["series_format"].isin(formats) & (players["map_number"] <= maps)]
    d = d[d["series_maps"] >= maps]
    agg = d.groupby(["player_id", "series_id"]).agg(
        n=("map_number", "nunique"), kills=("kills", "sum"), deaths=("deaths", "sum"),
        assists=("assists", "sum"), cs=("cs", lambda s: s.sum() if s.notna().all() else np.nan))
    return agg[agg["n"] == maps].reset_index()


def main() -> None:
    paths = [config.RAW_DIR / config.csv_name(y) for y in (config.THIS_YEAR - 1, config.THIS_YEAR)]
    paths = [p for p in paths if p.exists()]  # early in January there is no file for the new year yet
    players = clean.clean_players(clean.load_raw(paths))
    players = series.add_series(players)
    players["cs"] = players["cs"].astype(float)
    print(f"{len(players)} player rows, {players['gameid'].nunique()} maps\n")

    map_r: dict[str, float] = {}
    for stat in STATS:
        print(f"{stat.upper()} per map")
        map_r[stat] = report("all roles", players, stat, "player_id")
        for pos in clean.PLAYER_POSITIONS:
            report(pos, players[players["position"] == pos], stat, "player_id")
        print()

    for maps, formats, label in [(2, {"Bo3", "Bo5"}, "maps 1+2 (Bo3+Bo5)"), (3, {"Bo5"}, "maps 1-3 (Bo5)")]:
        totals = series_totals(players, maps, formats)
        print(f"SERIES TOTALS, {label}: {len(totals)} player-series")
        for stat in STATS:
            r = report(stat, totals, stat, "player_id")
            if r is not None and map_r[stat]:
                print(f"  {'':<22} r / maps = {r / maps:.1f}  (per-map r = {map_r[stat]:.1f}; "
                      "close means the series behaves like independent maps added up)")
        print()


if __name__ == "__main__":
    main()
