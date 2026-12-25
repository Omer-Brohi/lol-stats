import { Link, NavLink, Route, Routes } from 'react-router-dom'
import Footer from './components/Footer'
import HomePage from './pages/HomePage'
import PlayerPage from './pages/PlayerPage'
import TournamentsPage from './pages/TournamentsPage'
import TournamentPage from './pages/TournamentPage'

export default function App() {
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">LoL Pro Stats</Link>
        <nav className="topnav">
          <NavLink to="/" end>Players</NavLink>
          <NavLink to="/tournaments">Tournaments</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/player/:file" element={<PlayerPage />} />
          <Route path="/tournaments" element={<TournamentsPage />} />
          <Route path="/tournament/:key" element={<TournamentPage />} />
          <Route path="*" element={<p>Page not found. <Link to="/">Go home</Link></p>} />
        </Routes>
      </main>
      <Footer />
    </>
  )
}
