import { useEffect, useState } from 'react'
import { loadMeta } from '../lib/data'
import { CREDIT_LINKS, formatUpdated } from '../lib/footer'

export default function Footer() {
  const [updated, setUpdated] = useState<string | null>(null)

  useEffect(() => {
    // If meta.json can't be loaded, only the date is left out. The credits must always show.
    loadMeta().then((meta) => setUpdated(meta && formatUpdated(meta.updatedAt))).catch(() => setUpdated(null))
  }, [])

  return (
    <footer className="footer">
      {updated && <p>Last updated: {updated}</p>}
      <p>
        Data from <a href={CREDIT_LINKS.oraclesElixir}>Oracle's Elixir</a> (oracleselixir.com). Newer games
        from <a href={CREDIT_LINKS.leaguepedia}>Leaguepedia</a>, adapted for this site and used
        under <a href={CREDIT_LINKS.ccBySa}>CC BY-SA 3.0</a>.
      </p>
      <p>Game data © Riot Games.</p>
      {/* Riot's required wording: keep it word for word */}
      <p>
        LoL Pro Stats isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone
        officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties
        are trademarks or registered trademarks of Riot Games, Inc.
      </p>
    </footer>
  )
}
