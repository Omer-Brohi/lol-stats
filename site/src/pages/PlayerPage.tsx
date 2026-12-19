import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { loadPlayer } from '../lib/data'
import { averages, lastGames } from '../lib/recent'
import type { Game, PlayerFile } from '../lib/types'

const ROLES: Record<string, string> = { top: 'Top', jng: 'Jungle', mid: 'Mid', bot: 'Bot', sup: 'Support' }

const num = (value: number | null, digits = 1) => (value === null ? '–' : value.toFixed(digits))
const stat = (value: number | null) => (value === null ? '–' : String(value))
const kdaText = (kda: number | null) => (kda === null ? '–' : kda === Infinity ? 'Perfect' : kda.toFixed(2))

function KdaCells({ k, d, a }: { k: number | null; d: number | null; a: number | null }) {
  return <>{k === null || d === null || a === null ? '–' : `${k} / ${d} / ${a}`}</>
}

function GameRow({ game }: { game: Game }) {
  const opp = game.opponent
  return (
    <tr>
      <td>{game.date.slice(0, 10)}</td>
      <td className={game.result === 1 ? 'win' : game.result === 0 ? 'loss' : ''}>
        {game.result === 1 ? 'W' : game.result === 0 ? 'L' : '–'}
      </td>
      <td>{game.champion || '–'}</td>
      <td><KdaCells k={game.kills} d={game.deaths} a={game.assists} /></td>
      <td>{stat(game.cs)}</td>
      <td>{game.opponentTeam ?? '–'}</td>
      <td>
        {opp?.name ? (
          <>
            {opp.name} <span className="muted">({opp.champion ?? '?'}, <KdaCells k={opp.kills} d={opp.deaths} a={opp.assists} />)</span>
          </>
        ) : (
          <span className="muted">no opposing laner</span>
        )}
      </td>
    </tr>
  )
}

// Keyed by file, so moving to another player starts with fresh "loading" state
export default function PlayerPage() {
  const { file = '' } = useParams()
  return <PlayerView key={file} file={file} />
}

function PlayerView({ file }: { file: string }) {
  const [player, setPlayer] = useState<PlayerFile | null | undefined>(undefined) // undefined = loading, null = not found
  const [error, setError] = useState<string | null>(null)
  const [count, setCount] = useState<5 | 10>(5)

  useEffect(() => {
    loadPlayer(file).then(setPlayer).catch((e: Error) => setError(e.message))
  }, [file])

  if (error) return <p className="error">Couldn't load this player: {error}</p>
  if (player === undefined) return <p className="muted">Loading…</p>
  if (player === null) {
    return <p>Player not found. <Link to="/">Search again</Link></p>
  }

  const shown = lastGames(player.games, count)
  const avg = averages(shown)
  const latest = player.games[0]

  return (
    <section>
      <Link to="/" className="back">← Search</Link>
      <h1>{player.name.trim()}</h1>
      <p className="muted">
        {player.team} · {ROLES[player.position] ?? player.position}
        {latest && ` · ${latest.league}`} · {player.games.length} games on record
      </p>

      <div className="toggle" role="group" aria-label="Number of games">
        {([5, 10] as const).map((n) => (
          <button key={n} className={count === n ? 'active' : ''} onClick={() => setCount(n)}>Last {n}</button>
        ))}
      </div>

      {shown.length < count && (
        <p className="note">Only {shown.length} {shown.length === 1 ? 'game' : 'games'} on record, so these numbers are a small sample.</p>
      )}
      {avg.gamesWithKda < shown.length && (
        <p className="note">{shown.length - avg.gamesWithKda} of these games have partial data (no K/D/A), so they're left out of the averages.</p>
      )}

      {shown.length === 0 ? (
        <p className="muted">No games found for this player.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Result</th><th>Champion</th><th>K / D / A</th><th>CS</th><th>Opponent team</th><th>Opposing laner</th></tr>
            </thead>
            <tbody>
              {shown.map((g) => <GameRow key={g.gameId} game={g} />)}
            </tbody>
            <tfoot>
              <tr>
                <td>Average</td>
                <td>{avg.wins}–{avg.losses}</td>
                <td />
                <td>{num(avg.kills)} / {num(avg.deaths)} / {num(avg.assists)} <span className="muted">(KDA {kdaText(avg.kda)})</span></td>
                <td>{num(avg.cs, 0)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  )
}
