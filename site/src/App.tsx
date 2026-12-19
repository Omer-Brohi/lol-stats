import { Link, Route, Routes } from 'react-router-dom'
import HomePage from './pages/HomePage'
import PlayerPage from './pages/PlayerPage'

export default function App() {
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">LoL Pro Stats</Link>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/player/:file" element={<PlayerPage />} />
          <Route path="*" element={<p>Page not found. <Link to="/">Go home</Link></p>} />
        </Routes>
      </main>
    </>
  )
}
