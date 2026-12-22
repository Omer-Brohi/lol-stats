"""Ask the Leaguepedia API (lol.fandom.com, content CC BY-SA 3.0) for data, politely.

The API is called "Cargo": you name tables and fields, a bit like a spreadsheet lookup.
It gives at most 500 rows per page and says "ratelimited" when asked too fast.
"""
import time

import requests

API = "https://lol.fandom.com/api.php"
USER_AGENT = "lol-stats-pipeline/1.0"
PAGE_SIZE = 500
PAUSE_SECONDS = 4        # between pages, so we rarely hit the speed limit
RATE_LIMIT_WAIT = 30     # first wait when told to slow down; each further wait is longer
MAX_TRIES = 5

# Leaguepedia's role names -> Oracle's Elixir's
ROLES = {"Top": "top", "Jungle": "jng", "Mid": "mid", "Bot": "bot", "Support": "sup"}
SIDES = {"1": "Blue", "2": "Red"}


class LeaguepediaError(RuntimeError):
    """Leaguepedia didn't give us usable data, even after waiting and retrying."""


def _get_page(params: dict) -> list[dict]:
    """One page of rows. Waits and retries on the speed limit and on network trouble."""
    problem = ""
    for attempt in range(1, MAX_TRIES + 1):
        try:
            response = requests.get(API, params=params, headers={"User-Agent": USER_AGENT}, timeout=60)
            response.raise_for_status()
            answer = response.json()
        except requests.RequestException as error:  # no connection, blocked, or a web page instead of data
            problem = str(error)[:200]
        else:
            if "cargoquery" in answer:
                return [row["title"] for row in answer["cargoquery"]]
            problem = str(answer.get("error", answer))[:200]
            if answer.get("error", {}).get("code") != "ratelimited":
                break  # a mistake in the question itself: asking again won't help
        if attempt < MAX_TRIES:
            print(f"  Leaguepedia: waiting {RATE_LIMIT_WAIT * attempt} s ({problem[:80]})", flush=True)
            time.sleep(RATE_LIMIT_WAIT * attempt)
    raise LeaguepediaError(f"Leaguepedia query failed: {problem}")


def query(tables: str, fields: str, where: str, order_by: str, join_on: str = "", group_by: str = "") -> list[dict]:
    """Every row of a query, page by page. `order_by` must give a fixed order, or pages could overlap."""
    params = {"action": "cargoquery", "format": "json", "limit": PAGE_SIZE,
              "tables": tables, "fields": fields, "where": where, "order_by": order_by}
    if join_on:
        params["join_on"] = join_on
    if group_by:
        params["group_by"] = group_by
    rows: list[dict] = []
    while True:
        page = _get_page({**params, "offset": len(rows)})
        rows += page
        if len(page) < PAGE_SIZE:
            return rows
        time.sleep(PAUSE_SECONDS)
