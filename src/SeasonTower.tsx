import React from 'react'
import { css } from './css'
import { polyChart, type PolyApi } from './poly'

// ---------------------------------------------------------------------------
// Serie A Season Tower — football sibling of the NFL Season Tower.
//
// Same idea: every club is a column of cells on a shared baseline. But football
// isn't the NFL, so three things differ:
//   • three outcomes — WIN builds a full cell UP, DRAW a short cell up (it is
//     only one point), LOSS hangs a full cell below the line.
//   • the live re-sort is by POINTS (3/1/0), then goal difference, then goals for
//     — so tower height reads as the real Serie A table.
//   • one single table (no divisions); an optional "Zones" view bands the columns
//     into Champions League / Europa / Conference / relegation.
//
// 2026/27 hasn't kicked off, so scores are deterministically simulated from a seed
// (fixtures are the real Lega Serie A calendar). Real results drop into
// data/results-2026-27.js keyed `home:matchday` and override the simulation.
//
// The tower geometry + FLIP re-sort are ported from the NFL sibling; inline styles
// are kept as CSS strings and parsed by css() at render time.
// ---------------------------------------------------------------------------

type Orientation = 'auto' | 'towers' | 'rows'
type Dict = Record<string, any>

type SeasonId = '2025-26' | '2026-27'

interface Props {
  season: SeasonId
  colorMode: 'result' | 'opponent'
  pendingMode: 'ceiling' | 'stack'
  lossReverse: boolean
  orientation: Orientation
  scoreLabels: boolean
  seed: number
}

interface State {
  seasons: Record<SeasonId, { TEAMS: Dict | null; REAL: Dict; md: number; HL: Dict }> | null
  league: LeagueId
  leagueOpen: boolean
  season: SeasonId
  seasonOpen: boolean
  results: Dict         // computed results through the current matchday
  cw: number
  ch: number
  pop: Dict | null      // match-detail modal
  teamPop: string | null
  throughWeek: number | null
  playing: boolean
  groupBy: 'table' | 'zones'
  rankBy: 'points' | 'gd'
  layout: 'towers' | 'rows' | 'barcode' | 'poly'   // vertical towers (portrait) vs horizontal rows (landscape) vs the season barcode vs everyone-vs-everyone
  polySel: string | null     // everyone-vs-everyone: the club whose matches fill the side columns (null = none: every match lit)
  helpOpen: boolean
  creditsOpen: boolean
  moreOpen: boolean          // "+" — the other AGWAS sport experiences
  overview: boolean          // points-board overview view (either set)
  ovKind: 'domestic' | 'uefa'  // which overview: the 5 domestic leagues or the 3 UEFA cups
  ovMode: 'bars' | 'barcode'   // top-5 overview chart: points bars, or each club's results stacked bottom-up
  statsOpen: boolean           // league-comparison modal (top-5 overview)
  ovData: any[] | null       // per-league standings summary for the overview
  chartBox: { w: number; h: number } | null   // measured px size of the club-modal rank-chart panel
}

// order shown in the switcher; `real` gates the simulation + the "simulated" wording.
const SEASONS: { id: SeasonId; label: string; real: boolean }[] = [
  { id: '2025-26', label: '2025/26', real: true },
  { id: '2026-27', label: '2026/27', real: false },
]

type LeagueId = 'ITA' | 'ENG' | 'ESP' | 'FRA' | 'GER' | 'CL' | 'EL' | 'ECL'
// `ig` = official Instagram handle, `tag` = hashtag — both feed the AGWAS social-capture meta tags.
const LEAGUES: { id: LeagueId; name: string; country: string; uefa?: boolean; ig: string; tag: string }[] = [
  { id: 'ITA', name: 'Serie A', country: 'Italy', ig: 'seriea', tag: 'seriea' },
  { id: 'ENG', name: 'Premier League', country: 'England', ig: 'premierleague', tag: 'premierleague' },
  { id: 'ESP', name: 'La Liga', country: 'Spain', ig: 'laliga', tag: 'laliga' },
  { id: 'FRA', name: 'Ligue 1', country: 'France', ig: 'ligue1', tag: 'ligue1' },
  { id: 'GER', name: 'Bundesliga', country: 'Germany', ig: 'bundesliga', tag: 'bundesliga' },
  { id: 'CL', name: 'Champions League', country: 'UEFA · Europe', uefa: true, ig: 'championsleague', tag: 'championsleague' },
  { id: 'EL', name: 'Europa League', country: 'UEFA · Europe', uefa: true, ig: 'europaleague', tag: 'europaleague' },
  { id: 'ECL', name: 'Conference League', country: 'UEFA · Europe', uefa: true, ig: 'europaconferenceleague', tag: 'conferenceleague' },
]
// The other AGWAS sport experiences, as listed on dataviz.aguywithascarf.com (same accents/kickers).
// This app (Football Interactive / top5) is deliberately left out — you're already in it.
const OTHER_APPS: { name: string; kicker: string; url: string; acc: string }[] = [
  { name: 'Formula 1', kicker: 'A season read lap by lap', url: 'https://f1.aguywithascarf.com/', acc: '#00d7b6' },
  { name: 'Tennis', kicker: 'The season, one player at a time', url: 'https://tennis.aguywithascarf.com/', acc: '#f2c14e' },
  { name: 'NFL', kicker: 'Wins up, losses down', url: 'https://nfl.aguywithascarf.com/', acc: '#4d94e0' },
  { name: 'NBA', kicker: 'Season film and towers', url: 'https://nba.aguywithascarf.com/', acc: '#e0453f' },
  { name: 'NHL', kicker: 'Season film and towers', url: 'https://nhl.aguywithascarf.com/', acc: '#2a9fd8' },
  { name: 'World Cup', kicker: 'Road to the Final', url: 'https://worldcupbracket.aguywithascarf.com/', acc: '#3fbe72' },
  { name: 'PGA TOUR', kicker: 'Season Film', url: 'https://golf.aguywithascarf.com/', acc: '#57a34a' },
  { name: 'Athletics', kicker: 'World Record Film', url: 'https://athletics.aguywithascarf.com/', acc: '#d98a3d' }
]
// UEFA clubs carry a 3-letter country code (`cc` in the schedule); map it to a flag for the team box.
// ENG/SCO are subdivision tag sequences, not regional-indicator pairs.
const CC_FLAG: Record<string, string> = {
  ALB: '🇦🇱', AND: '🇦🇩', ARM: '🇦🇲', AUT: '🇦🇹', AZE: '🇦🇿', BEL: '🇧🇪', BIH: '🇧🇦', BUL: '🇧🇬',
  CRO: '🇭🇷', CYP: '🇨🇾', CZE: '🇨🇿', DEN: '🇩🇰', ENG: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', ESP: '🇪🇸', FIN: '🇫🇮', FRA: '🇫🇷',
  GEO: '🇬🇪', GER: '🇩🇪', GIB: '🇬🇮', GRE: '🇬🇷', HUN: '🇭🇺', IRL: '🇮🇪', ISL: '🇮🇸', ISR: '🇮🇱',
  ITA: '🇮🇹', KAZ: '🇰🇿', KOS: '🇽🇰', LTU: '🇱🇹', LVA: '🇱🇻', MKD: '🇲🇰', MLT: '🇲🇹', NED: '🇳🇱',
  NOR: '🇳🇴', POL: '🇵🇱', POR: '🇵🇹', ROU: '🇷🇴', SCO: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', SRB: '🇷🇸', SUI: '🇨🇭', SVK: '🇸🇰',
  SVN: '🇸🇮', SWE: '🇸🇪', TUR: '🇹🇷', UKR: '🇺🇦',
}
const DOMESTIC = LEAGUES.filter(l => !l.uefa)   // the five domestic leagues (used by the "All 5" overview)
const UEFACOMPS = LEAGUES.filter(l => l.uefa)   // the three UEFA cups (used by the "UEFA cups" overview)
const isUefa = (id: LeagueId) => LEAGUES.some(l => l.id === id && l.uefa)
// crest filename for a club: UEFA competitions namespace their crests (CL_/EL_/ECL_) to avoid code
// clashes with the domestic sets (e.g. AJA = Auxerre in Ligue 1 but Ajax in the Champions League).
const logoFile = (league: LeagueId, code: string) => isUefa(league) ? `${league}_${code}` : (league === 'FRA' && code === 'BRE' ? 'FRA_BRE' : code)
// URL state (#league/season/week/layout) so a reload restores exactly where the user was.
function parseHash(): { league?: LeagueId; season?: SeasonId; week?: number; layout?: 'towers' | 'rows' | 'barcode' | 'poly'; overview?: boolean } {
  const h = (typeof location !== 'undefined' ? location.hash : '').replace(/^#/, '')
  if (!h) return {}
  const [lg, se, wk, ly] = h.split('/')
  const out: any = {}
  if (lg === 'ALL') { out.overview = true; out.ovKind = 'domestic'; const flags = [wk, ly]; if (flags.includes('barcode')) out.ovMode = 'barcode'; if (flags.includes('stats')) out.stats = true }
  if (lg === 'UEFA') { out.overview = true; out.ovKind = 'uefa' }
  if (LEAGUES.some(l => l.id === lg)) out.league = lg
  if (SEASONS.some(s => s.id === se)) out.season = se
  if (wk != null && /^\d+$/.test(wk)) out.week = parseInt(wk, 10)
  if (ly === 'towers' || ly === 'rows' || ly === 'barcode' || ly === 'poly') out.layout = ly
  return out
}

// The 2026/27 SIMULATION (filling unplayed fixtures with projected scores) is private:
// only enabled with the secret ?sim=1 query param. Public sees unplayed matches as "to be played".
const SIM = typeof location !== 'undefined' && new URLSearchParams(location.search).get('sim') === '1'

const escHtml = (s: string) => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Dict)[ch])
const ordSuffix = (n: number) => (n % 100 >= 11 && n % 100 <= 13) ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'
// Overview results view: six shades by margin. Each pair brackets the app's single win / loss colour
// (#1f8a4c / #d0454a) so the headline stays green-amber-red and the margin reads as texture.
const RES6: Record<string, [string, string, string]> = {   // key → [fill, text ink, legend label]
  // text ink: white on every shade (one look across the app, by choice — the light pair reads at ~3.5:1)
  bigW: ['#177a41', '#fff', 'Won 2+'], W1: ['#3a9e62', '#fff', 'Won 1'], D: ['#EAB308', '#fff', 'Draw'],
  nil: ['#9aa0a8', '#fff', '0-0'], L1: ['#dc5c5e', '#fff', 'Lost 1'], bigL: ['#b3323a', '#fff', 'Lost 2+'],
}
const res6 = (gf: number, ga: number) => { const d = gf - ga; return d >= 2 ? 'bigW' : d === 1 ? 'W1' : d === 0 ? (gf === 0 ? 'nil' : 'D') : d === -1 ? 'L1' : 'bigL' }
// Vite statically globs every league/season data file that exists on disk.
const SCHED_MODS = import.meta.glob('./data/schedule-*.js') as Record<string, () => Promise<any>>
const RES_MODS = import.meta.glob('./data/results-*.js') as Record<string, () => Promise<any>>
const HL_MODS = import.meta.glob('./data/highlights-*.js') as Record<string, () => Promise<any>>
// OFFICIAL league order per matchday (football-data) — positions come from here, never re-derived
const STAND_MODS = import.meta.glob('./data/standings-*.js') as Record<string, () => Promise<any>>

// Every deploy renames the hashed data chunks, so a tab left open across one (we redeploy whenever
// results land) 404s on its NEXT lazy import: the promise rejects and the view sits on "Loading…"
// forever. Reload once to pull a fresh index.html, and with it the current chunk names. The session
// flag stops a reload loop if the failure turns out not to be staleness.
const STALE_KEY = 'st:staleReload'
const staleTried = () => { try { return sessionStorage.getItem(STALE_KEY) === '1' } catch { return false } }
const markStale = (on: boolean) => { try { on ? sessionStorage.setItem(STALE_KEY, '1') : sessionStorage.removeItem(STALE_KEY) } catch {} }
function onChunkError(err: any) {
  console.error('data chunk failed to load', err)
  if (staleTried()) return          // already reloaded once this session — don't loop
  markStale(true)
  location.reload()
}

// European / relegation bands by finishing position (1-based rank). `total` = teams in the league so
// the relegation band tracks the bottom 3 whether it's a 20- or 18-team league.
function zoneOf(rank: number, total = 20): { key: string; label: string; color: string } {
  if (rank <= 4) return { key: 'ucl', label: 'Champions L.', color: '#0B4DA2' }
  if (rank === 5) return { key: 'uel', label: 'Europa L.', color: '#E8820B' }
  if (rank === 6) return { key: 'uecl', label: 'Conference L.', color: '#0B8A3D' }
  if (rank > total - 3) return { key: 'rel', label: 'Relegation', color: '#C23A2E' }
  return { key: 'mid', label: '', color: '#B0B4BC' }
}
// hex → rgba string (for the faint qualification-zone bands behind the overview bar charts)
const hexA = (h: string, a: number) => { const n = parseInt(h.slice(1), 16); return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})` }
// UEFA league-phase bands (36 teams): top-8 → Round of 16 (seeded); 9–16 → play-off (seeded);
// 17–24 → play-off (unseeded); 25–36 → eliminated. Four tiers, mirroring the official bracket.
function zoneUefa(rank: number): { key: string; label: string; color: string } {
  if (rank <= 8) return { key: 'r16', label: 'Round of 16', color: '#17924D' }
  if (rank <= 16) return { key: 'poS', label: 'Play-off · seeded', color: '#0B4DA2' }
  if (rank <= 24) return { key: 'poU', label: 'Play-off · unseeded', color: '#4C86CE' }
  return { key: 'out', label: 'Eliminated', color: '#C23A2E' }
}
const zoneFor = (league: LeagueId, total = 20) => isUefa(league) ? zoneUefa : (rank: number) => zoneOf(rank, total)

// leagues whose match cards exist (matches.html) — the tower's Matches button shows for these
const MATCH_LEAGUES: string[] = ['ITA', 'ENG', 'ESP', 'FRA', 'GER']

export class SeasonTower extends React.Component<Props, State> {
  chartRef = React.createRef<HTMLDivElement>()
  ovTipRef = React.createRef<HTMLDivElement>()   // the overview's hover card, updated directly (no re-render per mouse move)
  _towerLayout: 'towers' | 'rows' = 'rows'       // last non-barcode layout — where a points-bars card click lands
  sliderRef = React.createRef<HTMLInputElement>()
  _measure!: () => void
  _ro?: ResizeObserver
  _mt: any = null
  _timer: any = null
  _pinBottom = true   // one-shot: scroll so the team row sits near the bottom (towers) / labels to the left (rows)
  _pinTimer: any = null   // keeps re-applying the pin for a short window so it lands on the FINAL _droppedW
  _droppedW = 0       // reserved width left of the team column in rows mode (for the pin scroll)

  _init: ReturnType<typeof parseHash> | null = parseHash()   // URL state to restore on first load
  _wantWeek: number | null = parseHash().week ?? null        // scrub week from the URL; honored on mount, cleared on a user league/season change

  state: State = {
    seasons: null, league: this._init!.league || 'ITA', leagueOpen: false, season: this._init!.season || this.props.season, seasonOpen: false, results: {}, cw: 1280, ch: 600,
    pop: null, teamPop: null, throughWeek: null, playing: false, groupBy: 'table', rankBy: 'points',
    layout: this._init!.layout || 'barcode',   // open on the season barcode (the UEFA cups, which have none, fall back to rows)
    polySel: null,
    helpOpen: false,
    statsOpen: !!(this._init as any).stats,
    creditsOpen: false,
    moreOpen: false,
    overview: !!this._init!.overview,
    ovKind: (this._init as any).ovKind || 'domestic',
    ovMode: (this._init as any).ovMode || 'bars',
    ovData: null,
    chartBox: null,
  }

  // measure the club-modal rank-chart panel so the SVG can fill the whole vertical space (round dots kept)
  _rco?: ResizeObserver
  setRankChartRef = (el: HTMLDivElement | null) => {
    if (this._rco) { this._rco.disconnect(); this._rco = undefined }
    if (!el) { return }
    const measure = () => {
      const w = Math.round(el.clientWidth), h = Math.round(el.clientHeight)
      if (w > 40 && h > 40) this.setState(s => (s.chartBox && Math.abs(s.chartBox.w - w) < 2 && Math.abs(s.chartBox.h - h) < 2) ? null : { chartBox: { w, h } } as any)
    }
    if (window.ResizeObserver) { this._rco = new ResizeObserver(measure); this._rco.observe(el) }
    requestAnimationFrame(measure)
  }

  componentDidMount() {
    this.loadLeague(this.state.league)
    if (this.state.overview) this.loadOverview(this.state.season)

    this._measure = () => {
      const c = this.chartRef.current; if (!c) return
      const w = Math.round(c.clientWidth - 16), h = Math.round(c.clientHeight - 20)
      if (w > 40 && h > 40) this.setState(s => (w === s.cw && h === s.ch) ? null : { cw: w, ch: h } as any)
    }
    const el = this.chartRef.current
    if (el && window.ResizeObserver) { this._ro = new ResizeObserver(() => this._measure()); this._ro.observe(el) }
    let tries = 0
    this._mt = setInterval(() => {
      this._measure()
      if (this.chartRef.current || ++tries > 20) {
        if (this.chartRef.current && !this._ro && window.ResizeObserver) { this._ro = new ResizeObserver(() => this._measure()); this._ro.observe(this.chartRef.current) }
        clearInterval(this._mt); this._mt = null
      }
    }, 60)
    requestAnimationFrame(() => this._measure())
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('hashchange', this.applyHash)
    this.updateSocialMeta()
  }
  componentWillUnmount() { if (this._ro) this._ro.disconnect(); if (this._rco) this._rco.disconnect(); if (this._mt) clearInterval(this._mt); if (this._timer) clearInterval(this._timer); if (this._pinTimer != null) clearTimeout(this._pinTimer); window.removeEventListener('keydown', this.onKey); window.removeEventListener('hashchange', this.applyHash) }

  // ---- league / season accessors --------------------------------------------
  // Load a league's two seasons via the file globs (missing files → empty season, "no data").
  loadLeague(id: LeagueId) {
    const one = (kind: 'schedule' | 'results' | 'highlights' | 'standings', s: SeasonId) => {
      const key = `./data/${kind}-${id}-${s}.js`
      const mod = (kind === 'schedule' ? SCHED_MODS : kind === 'results' ? RES_MODS : kind === 'standings' ? STAND_MODS : HL_MODS)[key]
      return mod ? mod() : Promise.resolve(null)
    }
    Promise.all([one('schedule', '2025-26'), one('results', '2025-26'), one('schedule', '2026-27'), one('results', '2026-27'), one('highlights', '2025-26'), one('highlights', '2026-27'), one('standings', '2025-26'), one('standings', '2026-27')])
      .then(([s25, r25, s26, r26, h25, h26, o25, o26]: any[]) => {
        const seasons = {
          '2025-26': { TEAMS: s25?.TEAMS || null, REAL: (r25 && r25.RESULTS) || {}, md: s25?.MATCHDAYS || 38, HL: (h25 && h25.HIGHLIGHTS) || {}, OFF: (o25 && o25.STANDINGS) || {} },
          '2026-27': { TEAMS: s26?.TEAMS || null, REAL: (r26 && r26.RESULTS) || {}, md: s26?.MATCHDAYS || 38, HL: (h26 && h26.HIGHLIGHTS) || {}, OFF: (o26 && o26.STANDINGS) || {} },
        } as State['seasons']
        // open on a season that actually has data (prefer the current one)
        let season = this.state.season
        if (!seasons![season].TEAMS) season = (SEASONS.find(x => seasons![x.id].TEAMS)?.id) || season
        markStale(false)
        this.startPin()
        this.setState({ league: id, seasons, season }, () => {
          // honor the URL scrub week on mount (survives StrictMode's double loadLeague); cleared on user nav
          const w = this._wantWeek != null ? Math.min(this._wantWeek, this.maxW()) : this.defaultWeek()
          this.buildThrough(w)
        })
      }).catch(onChunkError)
  }
  pickLeague(id: LeagueId) {
    this.setState({ leagueOpen: false, overview: false, statsOpen: false })
    if (id === this.state.league && !this.state.overview) return
    if (this._timer) { clearInterval(this._timer); this._timer = null }
    this._wantWeek = null   // user navigation → drop the initial URL week
    // drilling from overview into the already-loaded league: sync the URL only once overview:false has applied —
    // calling syncUrl() here directly read the stale state and rewrote the overview hash
    if (id === this.state.league) { this.setState({}, () => this.syncUrl()); return }
    this.setState({ playing: false, pop: null, teamPop: null, seasons: null })
    this.loadLeague(id)
  }

  // Re-route on back/forward or an edited address-bar hash (our own syncUrl uses replaceState, which
  // does NOT fire hashchange, so this only runs on genuine user navigation — no feedback loop).
  applyHash = () => {
    const p = parseHash()
    const season = (p.season || this.state.season) as SeasonId
    const seasonChanged = season !== this.state.season
    if (p.overview) {   // ALL / UEFA overview
      const kind = (((p as any).ovKind) || 'domestic') as 'domestic' | 'uefa'
      const mode = (((p as any).ovMode) || 'bars') as 'bars' | 'barcode'
      if (mode !== this.state.ovMode) this.setState({ ovMode: mode })
      if (!!(p as any).stats !== this.state.statsOpen) this.setState({ statsOpen: !!(p as any).stats })
      if (this.state.overview && this.state.ovKind === kind && !seasonChanged) return
      const enter = () => this.enterOverview(kind)
      if (seasonChanged) this.setState({ season, ovData: null }, enter); else enter()
      return
    }
    const lg = (p.league || this.state.league) as LeagueId
    const leagueChanged = this.state.overview || lg !== this.state.league
    this._wantWeek = p.week ?? null
    if (!leagueChanged && !seasonChanged) {   // same league+season → apply layout / scrub week in place
      this.startPin()
      if (p.layout && p.layout !== this.state.layout) this.setState({ layout: p.layout })
      const w = this._wantWeek != null ? Math.min(this._wantWeek, this.maxW()) : this.state.throughWeek
      if (w != null) this.buildThrough(w)
      this._wantWeek = null; this.syncUrl(); return
    }
    if (this._timer) { clearInterval(this._timer); this._timer = null }
    const patch: any = { overview: false, leagueOpen: false, playing: false, pop: null, teamPop: null, seasons: null }
    if (p.layout) patch.layout = p.layout
    if (seasonChanged) patch.season = season
    this.setState(patch, () => this.loadLeague(lg))   // loadLeague honours _wantWeek from the hash
  }

  // ---- overview (the 5 domestic leagues, or the 3 UEFA cups) -----------------
  enterOverview(kind: 'domestic' | 'uefa' = 'domestic') {
    this.setState({ leagueOpen: false, overview: true, ovKind: kind, ovData: null, pop: null, teamPop: null, playing: false }, () => this.syncUrl())
    this.loadOverview(this.state.season, kind)
  }
  // Load every competition's schedule + results for one season and reduce to a standings summary each.
  loadOverview(season: SeasonId, kind: 'domestic' | 'uefa' = this.state.ovKind) {
    const set = kind === 'uefa' ? UEFACOMPS : DOMESTIC
    const jobs = set.map(lg => {
      const sm = SCHED_MODS[`./data/schedule-${lg.id}-${season}.js`]
      const rm = RES_MODS[`./data/results-${lg.id}-${season}.js`]
      return Promise.all([sm ? sm() : Promise.resolve(null), rm ? rm() : Promise.resolve(null)])
        .then(([s, r]: any[]) => this.summarizeLeague(lg, s?.TEAMS || null, (r && r.RESULTS) || {}, s?.MATCHDAYS || (kind === 'uefa' ? 8 : 38)))
    })
    Promise.all(jobs).then(ovData => { markStale(false); if (this.state.overview && this.state.ovKind === kind) this.setState({ ovData }) }).catch(onChunkError)
  }
  summarizeLeague(lg: { id: LeagueId; name: string }, TEAMS: Dict | null, REAL: Dict, totalMd: number) {
    if (!TEAMS) return { id: lg.id, name: lg.name, empty: true, clubs: [], leader: null, mw: 0, totalMd, played: 0, goals: 0, wSum: 0, dSum: 0, lSum: 0, nilNil: 0 }
    const rows: Dict = {}
    for (const code of Object.keys(TEAMS)) { const t = TEAMS[code]; rows[code] = { code, abbr: t.abbr || code, name: t.name || code, primary: t.primary || '#8A8F98', W: 0, D: 0, L: 0, GF: 0, GA: 0, seq: new Array(totalMd).fill(null) } }
    // every fixture first (so an unplayed slot still knows its opponent), results filled in below
    for (const code of Object.keys(TEAMS)) for (const g of TEAMS[code].games) if (g.w >= 1 && g.w <= totalMd) rows[code].seq[g.w - 1] = { w: g.w, opp: g.opp, ha: g.ha, res: '', gf: 0, ga: 0 }
    let matches = 0, goals = 0, mw = 0, nilNil = 0
    for (const code of Object.keys(TEAMS)) for (const g of TEAMS[code].games) {
      if (g.ha !== 'H') continue
      const real = REAL[g.id]; if (!real) continue
      const hg = real.hg, ag = real.ag, H = rows[code], A = rows[g.opp]; if (!H || !A) continue
      matches++; goals += hg + ag; if (g.w > mw) mw = g.w
      if (hg === 0 && ag === 0) nilNil++
      H.GF += hg; H.GA += ag; A.GF += ag; A.GA += hg
      if (hg > ag) { H.W++; A.L++ } else if (hg < ag) { H.L++; A.W++ } else { H.D++; A.D++ }
      // results by matchday for the overview's barcode mode (one game per club per matchday)
      const hr = hg > ag ? 'W' : hg < ag ? 'L' : 'D', ar = hg > ag ? 'L' : hg < ag ? 'W' : 'D'
      H.seq[g.w - 1] = { w: g.w, opp: g.opp, ha: 'H', res: hr, gf: hg, ga: ag }
      A.seq[g.w - 1] = { w: g.w, opp: code, ha: 'A', res: ar, gf: ag, ga: hg }
    }
    const clubs = Object.keys(rows).map(k => rows[k]).map((r: any) => ({ ...r, Pts: r.W * 3 + r.D, GD: r.GF - r.GA, played: r.W + r.D + r.L }))
    clubs.sort((x: any, y: any) => (y.Pts - x.Pts) || (y.GD - x.GD) || (y.GF - x.GF) || (x.code < y.code ? -1 : 1))
    const wSum = clubs.reduce((a: number, c: any) => a + c.W, 0)
    // a drawn match credits a draw to BOTH clubs, so the raw sum double-counts it. Halve it to get
    // drawn MATCHES — then wSum (one win per decisive match) + dSum === matches played.
    const dSum = clubs.reduce((a: number, c: any) => a + c.D, 0) / 2
    const lSum = clubs.reduce((a: number, c: any) => a + c.L, 0)
    return { id: lg.id, name: lg.name, empty: matches === 0, clubs, leader: clubs[0], mw, totalMd, played: matches, goals, wSum, dSum, lSum, nilNil }
  }
  activeTeams(): Dict | null { const s = this.state.seasons; return s ? s[this.state.season].TEAMS : null }
  activeReal(): Dict { const s = this.state.seasons; return s ? s[this.state.season].REAL : {} }
  // OFFICIAL finishing order (club codes) after matchday `w`, straight from football-data — we never
  // re-derive positions, because per-country tiebreaks are subtle (Serie A applies head-to-head only
  // once the meetings are complete, so a live table sorts on goal difference). null → fall back.
  officialOrder(w: number): string[] | null {
    const s = this.state.seasons; if (!s || !w) return null
    const off = (s[this.state.season] as any).OFF as Dict | undefined
    const row = off && off[String(w)]
    return Array.isArray(row) && row.length ? row as string[] : null
  }
  maxW(): number { const s = this.state.seasons; return (s && s[this.state.season].md) || 38 }
  seasonHasData(id: SeasonId): boolean { const s = this.state.seasons; return !!(s && s[id].TEAMS) }
  seasonIsReal() { return (SEASONS.find(x => x.id === this.state.season) || SEASONS[0]).real }
  latestPlayedWeek() { const R = this.activeReal(), T = this.activeTeams(); if (!T) return 0; let mx = 0; for (const c of Object.keys(T)) for (const g of T[c].games) if (R[g.id] && g.w > mx) mx = g.w; return mx }
  scrubMax() { return (this.seasonIsReal() || SIM) ? this.maxW() : this.latestPlayedWeek() } // scrubber ceiling: full for completed/sim; live season stops at the last matchday with a game played
  defaultWeek() { return this.scrubMax() } // open at the ceiling (full season, or the current matchday on the live one)
  // AGWAS social capture: cta / tags / mentions track the competition on screen (title + bg stay put).
  updateSocialMeta() {
    try {
      const S = this.state
      const setM = (n: string, v: string) => {
        let el = document.head.querySelector(`meta[name="${n}"]`)
        if (!el) { el = document.createElement('meta'); el.setAttribute('name', n); document.head.appendChild(el) }
        el.setAttribute('content', v)
      }
      const lg = LEAGUES.find(l => l.id === S.league)
      const subject = S.overview ? (S.ovKind === 'uefa' ? 'UEFA club competitions' : 'The top 5 European leagues') : (lg ? lg.name : 'Football')
      const tag = S.overview ? (S.ovKind === 'uefa' ? 'uefa' : 'top5leagues') : (lg ? lg.tag : '')
      const ment = S.overview
        ? (S.ovKind === 'uefa' ? UEFACOMPS.map(l => l.ig).join(',') : DOMESTIC.map(l => l.ig).join(','))
        : (lg ? lg.ig : '')
      setM('agwas:cta', `${subject} — Full interactive football experience below`)
      setM('agwas:tags', `football dataviz ${tag}`.trim())
      setM('agwas:mentions', ment)
    } catch { /* meta is cosmetic — never break navigation over it */ }
  }
  syncUrl() { const s = this.state; try { const hash = s.overview ? `#${s.ovKind === 'uefa' ? 'UEFA' : 'ALL'}/${s.season}${s.ovKind !== 'uefa' && s.ovMode === 'barcode' ? '/barcode' : ''}${s.ovKind !== 'uefa' && s.statsOpen ? '/stats' : ''}` : `#${s.league}/${s.season}/${s.throughWeek == null ? 0 : s.throughWeek}/${s.layout}`; history.replaceState(null, '', hash) } catch { /* ignore */ }
    this.updateSocialMeta() }
  // begin a scroll-pin window (towers → bottom / rows → labels flush-left); resets any pending release
  startPin() { this._pinBottom = true; if (this._pinTimer != null) { clearTimeout(this._pinTimer); this._pinTimer = null } }
  setOvMode(m: 'bars' | 'barcode') { if (m !== this.state.ovMode) this.setState({ ovMode: m }, () => this.syncUrl()) }
  // Overview card → that league, in the view matching the overview's mode: points bars open the tower chart
  // (whichever of towers / rows was used last), the results view opens the season barcode.
  openFromOverview(id: LeagueId) {
    this.ovHide()
    const layout = this.state.ovMode === 'barcode' && this.state.ovKind !== 'uefa' ? 'barcode' : this._towerLayout   // no barcode for the UEFA cups
    if (layout !== this.state.layout) this.startPin()
    this.setState({ layout, pop: null, teamPop: null }, () => this.pickLeague(id))
  }

  // ---- overview hover card ----------------------------------------------------
  // Points bars: the club's whole run of results. Results view: the one match under the pointer.
  ovHover = (e: React.MouseEvent) => {
    const tip = this.ovTipRef.current; if (!tip) return
    const el = e.target as HTMLElement
    const col = el.closest('[data-ovc]') as HTMLElement | null
    if (!col) { this.ovHide(); return }
    const box = el.closest('[data-ovm]') as HTMLElement | null
    const barcode = this.state.ovMode === 'barcode'
    if (barcode && !box) return   // in the 1px gap between two boxes — keep the card that's showing
    const [lgId, code] = (col.dataset.ovc || '').split(':')
    const lg = (this.state.ovData || []).find((d: any) => d.id === lgId); if (!lg) return
    const ci = lg.clubs.findIndex((x: any) => x.code === code); if (ci < 0) return
    const key = `${lgId}:${code}:${box ? box.dataset.ovm : 'club'}`
    if (tip.dataset.key !== key) {
      tip.innerHTML = box ? this.ovMatchTip(lg, lg.clubs[ci], lg.clubs[ci].seq[+(box.dataset.ovm || 0)]) : this.ovClubTip(lg, lg.clubs[ci], ci + 1)
      tip.dataset.key = key
    }
    tip.style.display = 'block'
    const pad = 14, r = tip.getBoundingClientRect()
    let x = e.clientX + pad, y = e.clientY + pad
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - pad
    if (y + r.height > window.innerHeight - 8) y = Math.max(8, window.innerHeight - r.height - 8)
    tip.style.left = `${Math.max(8, x)}px`; tip.style.top = `${y}px`
  }
  ovHide = () => { const tip = this.ovTipRef.current; if (tip) { tip.style.display = 'none'; tip.dataset.key = '' } }
  ovChip(k6: string, text: string) {
    const [bg, ink] = RES6[k6]
    return `<span style="background:${bg};color:${ink};border-radius:3px;padding:2px 4px;font-weight:800;font-size:9.5px;white-space:nowrap;font-variant-numeric:tabular-nums">${text}</span>`
  }
  ovClubTip(lg: Dict, c: Dict, rank: number) {
    const played = (c.seq as any[]).filter(r => r && r.res)
    const gd = c.GD > 0 ? `+${c.GD}` : String(c.GD)
    const chips = played.map(r => this.ovChip(res6(r.gf, r.ga), `${r.ha === 'A' ? '<span style="opacity:.75">→</span>' : ''}${escHtml(r.opp)} ${r.gf}-${r.ga}`)).join('')
    return `<div style="font-size:13px;font-weight:900">${escHtml(c.name)}</div>
      <div style="color:#727781;margin:2px 0 8px;font-variant-numeric:tabular-nums">${rank}${ordSuffix(rank)} · <b style="color:#15181d">${c.Pts} pts</b> · ${c.W}-${c.D}-${c.L} · GD ${gd}</div>
      ${played.length ? `<div style="display:grid;grid-template-columns:repeat(4,auto);justify-content:start;gap:3px">${chips}</div>` : '<div style="color:#8b909a">No games yet</div>'}`
  }
  ovMatchTip(lg: Dict, c: Dict, r: Dict | null) {
    if (!r) return ''
    const byCode = (x: string) => (lg.clubs as any[]).find(k => k.code === x) || { abbr: x, name: x }
    const me = c, opp = byCode(r.opp)
    const home = r.ha === 'H' ? me : opp, away = r.ha === 'H' ? opp : me
    const hs = r.ha === 'H' ? r.gf : r.ga, as = r.ha === 'H' ? r.ga : r.gf
    const line = r.res ? `${escHtml(home.abbr)} ${hs}–${as} ${escHtml(away.abbr)}` : `${escHtml(home.abbr)} v ${escHtml(away.abbr)}`
    const k6 = r.res ? res6(r.gf, r.ga) : ''
    const verdict = r.res
      ? `<span style="background:${RES6[k6][0]};color:${RES6[k6][1]};border-radius:3px;padding:2px 4px;font-weight:800;font-size:9.5px;white-space:nowrap">${({ bigW: 'Win by 2+', W1: 'Win by 1', D: 'Draw', nil: '0-0 draw', L1: 'Loss by 1', bigL: 'Loss by 2+' } as Dict)[k6]}</span>`
      : '<span style="color:#8b909a;font-weight:700">To play</span>'
    return `<div style="font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:#8b909a;font-weight:700">Matchday ${r.w}</div>
      <div style="font-size:14px;font-weight:900;margin:3px 0 5px;font-variant-numeric:tabular-nums">${line}</div>
      <div style="display:flex;align-items:center;gap:6px">${verdict}<span style="color:#727781">${escHtml(me.name)}, ${r.ha === 'H' ? 'at home' : 'away'}</span></div>`
  }
  setLayout(l: 'towers' | 'rows' | 'barcode' | 'poly') { if (l === this.state.layout) return; this.startPin(); this.setState({ layout: l, pop: null, teamPop: null }, () => this.syncUrl()) }
  pickSeason(id: SeasonId) {
    if (id === this.state.season) { this.setState({ seasonOpen: false }); return }
    if (this._timer) { clearInterval(this._timer); this._timer = null }
    this.startPin(); this._wantWeek = null
    if (this.state.overview) { this.setState({ season: id, seasonOpen: false, ovData: null }, () => { this.syncUrl(); this.loadOverview(id) }); return }
    this.setState({ season: id, seasonOpen: false, playing: false, pop: null, teamPop: null },
      () => this.buildThrough(this.defaultWeek()))
  }

  // ---- deterministic score simulation ---------------------------------------
  hashStr(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
  mulberry32(a: number) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
  poisson(rng: () => number, lambda: number) { const L = Math.exp(-lambda); let k = 0, p = 1; do { k++; p *= rng() } while (p > L); return Math.min(7, k - 1) }
  // Rough club-strength ratings (1.00 = league average). Purely a *simulation* input so the
  // generated 2026/27 table is plausible — favourites cluster near the top. Delete this and the
  // ratio below to get a strength-blind sim; real results (results-2026-27.js) ignore it entirely.
  static STR: Record<string, number> = {
    INT: 1.30, NAP: 1.26, ATA: 1.20, JUV: 1.19, MIL: 1.17, ROM: 1.11, LAZ: 1.07, BOL: 1.06,
    FIO: 1.04, TOR: 0.98, COM: 0.95, GEN: 0.94, UDI: 0.93, CAG: 0.90, MON: 0.88, LEC: 0.86,
    SAS: 0.86, PAR: 0.85, VEN: 0.84, FRO: 0.82,
  }
  simulate(home: string, away: string, w: number): { hg: number; ag: number } {
    const rng = this.mulberry32(this.hashStr(w + '|' + home + '|' + away + ':' + this.props.seed))
    const S = SeasonTower.STR, sh = S[home] || 1, sa = S[away] || 1
    const hg = this.poisson(rng, Math.max(0.25, 1.35 * (sh / sa)))   // home advantage + relative strength
    const ag = this.poisson(rng, Math.max(0.20, 1.02 * (sa / sh)))
    return { hg, ag }
  }

  keyOf(a: string, w: number) { return a + ':' + w }
  getRes(a: string, w: number) { return this.state.results[this.keyOf(a, w)] || null }
  outcome(gf: number, ga: number) { return gf > ga ? 'W' : gf < ga ? 'L' : 'D' }

  // Reveal results through matchday n (real where available, else simulated).
  buildThrough(n: number) {
    const T = this.activeTeams(); if (!T) return
    n = Math.max(0, Math.min(this.scrubMax(), n))
    const REAL = this.activeReal()
    const r: Dict = {}
    for (const code of Object.keys(T)) {
      for (const g of T[code].games) {
        if (g.ha !== 'H' || g.w > n) continue
        const home = code, away = g.opp
        const real = REAL[g.id]   // real results are keyed by unique matchId
        if (!real && !SIM) continue   // simulation is private (?sim=1); public sees unplayed games as "to be played"
        const hg = real ? real.hg : this.simulate(home, away, g.w).hg
        const ag = real ? real.ag : this.simulate(home, away, g.w).ag
        r[this.keyOf(home, g.id)] = { gf: hg, ga: ag, res: this.outcome(hg, ag) }
        r[this.keyOf(away, g.id)] = { gf: ag, ga: hg, res: this.outcome(ag, hg) }
      }
    }
    this.setState({ results: r, throughWeek: n, pop: null }, () => this.syncUrl())
  }

  playAvailable() { return SIM || this.seasonIsReal() }  // no auto-play on the live current season (2026/27)
  toggleFullscreen() { const d: any = document; if (d.fullscreenElement) { d.exitFullscreen && d.exitFullscreen() } else { d.documentElement.requestFullscreen && d.documentElement.requestFullscreen() } }
  togglePlay() {
    if (!this.playAvailable()) return
    if (this._timer) { clearInterval(this._timer); this._timer = null; this.setState({ playing: false }); return }
    const mx = this.maxW()
    if ((this.state.throughWeek || 0) >= mx) this.buildThrough(0)
    this.setState({ playing: true })
    this._timer = setInterval(() => {
      const n = Math.min(mx, (this.state.throughWeek || 0) + 1); this.buildThrough(n)
      if (n >= mx) { clearInterval(this._timer); this._timer = null; this.setState({ playing: false }) }
    }, 800)
  }
  stepWeek(delta: number) {
    if (this._timer) { clearInterval(this._timer); this._timer = null; this.setState({ playing: false }) }
    const cur = this.state.throughWeek == null ? 0 : this.state.throughWeek
    this.buildThrough(cur + delta)
  }
  reset() { if (this._timer) { clearInterval(this._timer); this._timer = null } this.buildThrough(0); this.setState({ playing: false, pop: null, teamPop: null }) }
  // cycle through the overview + the leagues (wraps around), following the dropdown order
  stepLeague(delta: number) {
    const seq = ['ALL', 'UEFA', ...LEAGUES.map(l => l.id)]
    const cur = this.state.overview ? (this.state.ovKind === 'uefa' ? 'UEFA' : 'ALL') : this.state.league
    const next = seq[(seq.indexOf(cur) + delta + seq.length) % seq.length]
    if (next === 'ALL') { if (!(this.state.overview && this.state.ovKind === 'domestic')) this.enterOverview('domestic') }
    else if (next === 'UEFA') { if (!(this.state.overview && this.state.ovKind === 'uefa')) this.enterOverview('uefa') }
    else this.pickLeague(next as LeagueId)
  }
  // ← / → change league · ↑ / ↓ step the matchweek (↑ forward)
  onKey = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    const t = e.target as HTMLElement | null; const tag = t && t.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return
    // club modal open → ←/→ move to the previous/next club in league-table order
    if (this.state.teamPop) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault(); this.stepTeam(e.key === 'ArrowRight' ? 1 : -1)
      return
    }
    if (this.state.pop) return
    e.preventDefault()
    if (e.key === 'ArrowLeft') this.stepLeague(-1)
    else if (e.key === 'ArrowRight') this.stepLeague(1)
    else if (this.state.overview) return              // no single matchweek in the overview
    else this.stepWeek(e.key === 'ArrowUp' ? 1 : -1)
  }

  // ---- FLIP re-sort (unchanged from the NFL sibling) ------------------------
  getSnapshotBeforeUpdate() {
    const root = this.chartRef.current; if (!root) return null
    const m: Dict = {}; root.querySelectorAll('[data-team]').forEach(el => { const r = (el as HTMLElement).getBoundingClientRect(); m[el.getAttribute('data-team')!] = { x: r.left, y: r.top } })
    return m
  }
  componentDidUpdate(_pp: Props, ps: State, snap: Dict | null) {
    if (this.state.layout !== 'barcode' && this.state.layout !== 'poly') this._towerLayout = this.state.layout
    this.drawPoly()
    // keep the range thumb pinned to the (clamped) matchday even when React skips the controlled update
    if (this.sliderRef.current) this.sliderRef.current.value = String(this.state.throughWeek ?? 0)
    // a full reshuffle (layout / season / league / overview switch) should NOT FLIP-animate — every row
    // would fly across the screen; only smooth-animate reorderings within the same table (matchday steps).
    const bigChange = ps.layout !== this.state.layout || ps.season !== this.state.season || ps.league !== this.state.league || ps.overview !== this.state.overview
    // one-shot after load / season / layout change: towers → team row near the bottom;
    // rows → team column flush left (dropped games hidden off to the left).
    if (this._pinBottom) {
      const c = this.chartRef.current
      if (c) {
        // Re-apply the pin on EVERY render during the window (not a one-shot): a load/season switch renders
        // across several frames (loading → data → measure), and _droppedW is only final on the last one.
        // Only start the release countdown once real content is actually pinned, so a slow data load can't
        // expire the window before the rows exist (which would leave the labels stuck on the wrong side).
        let pinned = false
        // rows → team column flush-left (losses hidden off to the left, wins fill to the right).
        // towers → team labels anchored at the BOTTOM with the wins tower rising above, the losses block
        // (height = _droppedW = belowH in towers mode) scrolled off below the fold. Mirrors the rows framing.
        if (this.state.layout === 'barcode' && !isUefa(this.state.league)) { if (c.querySelector('[data-team]')) { c.scrollTop = 0; c.scrollLeft = 0; pinned = true } }
        else if (this.state.layout === 'rows') { if (c.querySelector('[data-team]')) { c.scrollLeft = this._droppedW; pinned = true } }
        else if (c.scrollHeight > c.clientHeight + 20) { c.scrollTop = Math.max(0, c.scrollHeight - this._droppedW - c.clientHeight); pinned = true }
        if (pinned && this._pinTimer == null) this._pinTimer = window.setTimeout(() => { this._pinBottom = false; this._pinTimer = null }, 500)
      }
    }
    if (bigChange) return   // no FLIP across a whole-layout/season/league/overview switch
    if (!snap) return; const root = this.chartRef.current; if (!root) return
    root.querySelectorAll('[data-team]').forEach(el => {
      const ab = el.getAttribute('data-team')!; const prev = snap[ab]; if (!prev) return
      const node = el as HTMLElement
      const r = node.getBoundingClientRect(); const dx = prev.x - r.left, dy = prev.y - r.top
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
      node.style.transition = 'none'; node.style.transform = `translate(${dx}px,${dy}px)`
      requestAnimationFrame(() => { node.style.transition = 'transform .55s cubic-bezier(.22,1,.36,1)'; node.style.transform = '' })
    })
  }

  // ---- small colour helpers -------------------------------------------------
  mix(hex: string, to: string, t: number) { const p = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; const a = p(hex), b = p(to); const c = a.map((v, i) => Math.round(v + (b[i] - v) * t)); return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('') }
  contrast(hex: string) { const h = hex.replace('#', ''); const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16); return ((r * 299 + g * 587 + b * 114) / 1000) > 150 ? '#16181d' : '#ffffff' }
  // readable version of a club colour for text on a white box (darken pale colours like yellow / sky-blue)
  ink(hex: string) { const h = hex.replace('#', ''); const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16); const lum = (r * 299 + g * 587 + b * 114) / 1000; return lum > 150 ? this.mix(hex, '#000000', 0.45) : hex }
  fmtKick(et: string) {
    if (!et) return ''
    const m = et.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?$/); if (!m) return et
    const [, Y, Mo, D, H, Mi] = m; const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const date = `${+D} ${MON[(+Mo) - 1]} ${Y}`
    return H ? `${date} · ${H}:${Mi} CET` : date
  }

  openPop(code: string, id: string) {
    const t = this.activeTeams()![code]; const g = t.games.find((x: any) => x.id === id); if (!g) return
    this.setState({ pop: { code, id, w: g.w, opp: g.opp, oppFull: g.oppFull, ha: g.ha, venue: g.venue, city: g.city, net: g.net, et: g.et } })
  }
  closePop() { this.setState({ pop: null }) }
  openTeam(code: string) { this.setState({ teamPop: code }) }
  closeTeam() { this.setState({ teamPop: null }) }

  // Aggregate one club's table line through the current matchday.
  tableLine(code: string) {
    const t = this.activeTeams()![code]; let W = 0, D = 0, L = 0, GF = 0, GA = 0
    for (const g of t.games) { const r = this.getRes(code, g.id); if (!r) continue; GF += r.gf; GA += r.ga; if (r.res === 'W') W++; else if (r.res === 'D') D++; else L++ }
    const played = W + D + L, pts = W * 3 + D, gd = GF - GA
    return { W, D, L, GF, GA, GD: gd, Pts: pts, played }
  }

  // move the open club modal to the previous/next club in league-table order (wraps)
  stepTeam(delta: number) {
    if (!this.state.teamPop) return
    const codes = this.rankedCodes(); const i = codes.indexOf(this.state.teamPop)
    if (i >= 0) this.openTeam(codes[(i + delta + codes.length) % codes.length])
  }
  // all clubs in current league-table order (points → GD → GF)
  rankedCodes(): string[] {
    const T = this.activeTeams(); if (!T) return []
    return Object.keys(T).map(c => ({ c, ...this.tableLine(c) }))
      .sort((x, y) => (y.Pts - x.Pts) || (y.GD - x.GD) || (y.GF - x.GF) || (x.c < y.c ? -1 : 1))
      .map(a => a.c)
  }
  // a club's league position counting only matches up to and including matchday `w`
  rankAfterWeek(code: string, w: number): number {
    const off = this.officialOrder(w)              // official table wins — no tiebreak guessing
    if (off) { const i = off.indexOf(code); if (i >= 0) return i + 1 }
    const T = this.activeTeams(); if (!T) return 0
    const lines = Object.keys(T).map(c => {
      let W = 0, D = 0, L = 0, GF = 0, GA = 0
      for (const g of T[c].games) { if (g.w > w) continue; const r = this.getRes(c, g.id); if (!r) continue; GF += r.gf; GA += r.ga; if (r.res === 'W') W++; else if (r.res === 'D') D++; else L++ }
      return { c, Pts: W * 3 + D, GD: GF - GA, GF }
    })
    lines.sort((x, y) => (y.Pts - x.Pts) || (y.GD - x.GD) || (y.GF - x.GF) || (x.c < y.c ? -1 : 1))
    return lines.findIndex(l => l.c === code) + 1
  }

  // Normalize a highlights entry (legacy string OR { lang: videoId }) into an ordered link list;
  // the viewer's browser language floats to the front, but every available language is kept.
  normHighlights(raw: any): { lang: string; id: string; label: string; flag: string }[] {
    const META: Record<string, { label: string; flag: string }> = { en: { label: 'English', flag: '🇬🇧' }, it: { label: 'Italiano', flag: '🇮🇹' }, es: { label: 'Español', flag: '🇪🇸' }, fr: { label: 'Français', flag: '🇫🇷' } }
    if (typeof raw === 'string' && raw) return [{ lang: '', id: raw, label: 'Watch highlights', flag: '▶' }]
    if (raw && typeof raw === 'object') {
      const vlang = (typeof navigator !== 'undefined' ? (navigator.language || '') : '').slice(0, 2).toLowerCase()
      const order = ['en', 'it', 'es', 'fr']
      const rk = (k: string) => order.indexOf(k) < 0 ? 99 : order.indexOf(k)
      return Object.keys(raw).filter(k => raw[k])
        .sort((a, b) => a === vlang ? -1 : b === vlang ? 1 : rk(a) - rk(b))
        .map(k => ({ lang: k, id: raw[k], label: (META[k] || { label: k.toUpperCase() }).label, flag: (META[k] || { flag: '▶' }).flag }))
    }
    return []
  }

  // points board — one comparable column per competition (5 domestic leagues, or the 3 UEFA cups).
  // The domestic team box body — rank strip | [pts · code] / [W-D-L · GD]. One definition shared by the
  // rows view and the barcode, so a change to the box lands in both.
  domBoxBody(t: any) {
    return (
      <>
        <div style={css(t.rankStripStyle)}><span style={css(t.rankNumStyle)}>{t.rank}</span></div>
        <div style={css(t.lblColStyle)}>
          <div style={css(t.lblRowStyle)}>
            <span style={css(t.ptsBigStyle)}>{t.ptsNum}</span>
            <span style={{ ...css(t.teamStyle), marginLeft: 'auto', textAlign: 'right' }}>{t.abbr}</span>
          </div>
          <div style={css(t.lblRowStyle)}>
            <span style={{ ...css(t.wdlStyle), fontSize: '8px', fontWeight: 900, opacity: 1 }}>{t.wdlStr}</span>
            <span style={{ ...css(t.gdStyle), marginLeft: 'auto', textAlign: 'right', fontSize: '8px', fontWeight: 900, opacity: 1 }}><span style={{ opacity: .6, fontWeight: 800 }}>GD </span>{t.gdStr}</span>
          </div>
        </div>
      </>
    )
  }

  // ---- league comparison (Stats modal) ------------------------------------------
  // Three full-width charts of stacked horizontal bars, one bar per league, every match counted once:
  //   1. Results share — won by 2+ · won by 1 · draw with goals · 0-0 (legend colours, no losses: at league
  //      level a loss is only the other side of a win).
  //   2. Goals per match — home + away stacked, on one scale across leagues.
  //   3. Matches by total goals share — 0 … 5+, 0 in the 0-0 grey.
  // Every segment keeps its label: inside when it fits, otherwise just above the segment (CSS container query
  // on .st-seg in index.html), so nothing is ever hidden.
  renderStats(v: Dict) {
    const close = () => this.setState({ statsOpen: false }, () => this.syncUrl())
    const RKEYS = ['bigW', 'W1', 'D', 'nil']
    const RLABEL: Dict = { bigW: 'Won 2+', W1: 'Won 1', D: 'Draw with goals', nil: '0-0' }
    const TG: [string, string][] = [['#9aa0a8', '#22262d'], ['#c7d7ee', '#1d2b44'], ['#93b3de', '#1d2b44'], ['#5f8ccb', '#fff'], ['#3565a8', '#fff'], ['#1d4178', '#fff']]   // 0 … 5+ goals
    const GH = '#3565a8', GA = '#93b3de'
    const data: any[] = (v.ovData || []).map((lg: any) => {
      const n: Dict = { bigW: 0, W1: 0, D: 0, nil: 0 }, tg = [0, 0, 0, 0, 0, 0]
      let played = 0, hg = 0, ag = 0
      for (const c of lg.clubs) for (const r of c.seq) if (r && r.res && r.ha === 'H') {
        const m = Math.abs(r.gf - r.ga)
        n[m >= 2 ? 'bigW' : m === 1 ? 'W1' : r.gf === 0 ? 'nil' : 'D']++
        played++; hg += r.gf; ag += r.ga; tg[Math.min(5, r.gf + r.ga)]++
      }
      return { id: lg.id, name: lg.name, n, played, hg, ag, tg }
    })
    const pctTxt = (x: number, of: number) => { const p = of ? 100 * x / of : 0; return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%` }
    const maxGpm = Math.max(0.01, ...data.map(d => d.played ? (d.hg + d.ag) / d.played : 0))
    const loading = !v.ovData

    type Seg = { k: string; val: number; fill: string; ink: string; text: string; title: string }
    const bar = (d: any, segs: Seg[], scale: number, right: string) => {
      const live = segs.filter(s => s.val > 0)
      return (
        <div key={d.id} style={{ display: 'grid', gridTemplateColumns: '104px minmax(0,1fr) 40px', columnGap: '10px', alignItems: 'center' }}>
          <span style={{ fontSize: '11.5px', fontWeight: 800, color: '#15181d', whiteSpace: 'nowrap' }}>{d.name}</span>
          <div style={{ height: '16px', display: 'flex', width: `${100 * scale}%`, background: d.played ? 'transparent' : '#F1F2F4', borderRadius: '3px' }}>
            {live.map((s, i) => (
              <div key={s.k} className="st-seg" title={s.title} style={{ flex: `${s.val} 1 0`, minWidth: 0, background: s.fill, color: s.ink, fontSize: '10px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', borderRadius: `${i === 0 ? 3 : 0}px ${i === live.length - 1 ? 3 : 0}px ${i === live.length - 1 ? 3 : 0}px ${i === 0 ? 3 : 0}px` }}>
                <span className="in">{s.text}</span><span className="up">{s.text}</span>
              </div>
            ))}
          </div>
          <span style={{ fontSize: '11px', fontWeight: 800, color: '#5c616b', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{d.played ? right : '—'}</span>
        </div>
      )
    }
    const section = (title: string, items: [string, string][], rows: React.ReactNode) => (
      <div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 12px', marginBottom: '10px' }}>
          <span style={{ fontSize: '12.5px', fontWeight: 900, color: '#15181d', marginRight: '4px' }}>{title}</span>
          {items.map(([fill, label]) => <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', fontWeight: 700, color: '#5c616b', whiteSpace: 'nowrap' }}><i style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '2px', background: fill }} />{label}</span>)}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>{rows}</div>
      </div>
    )
    return (
      <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(16,18,22,.42)', zIndex: 95, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '12px' }}>
        <div onClick={e => e.stopPropagation()} style={{ width: 'min(1000px,96vw)', maxHeight: '96vh', overflow: 'auto', background: '#fff', borderRadius: '16px', boxShadow: '0 24px 60px rgba(16,18,22,.32)', padding: '14px 20px 12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '8px' }}>
            <span style={{ fontSize: '16px', fontWeight: 900, color: '#15181d', whiteSpace: 'nowrap' }}>League comparison · {v.seasonLabel}</span>
            <button onClick={close} style={{ marginLeft: 'auto', flex: '0 0 auto', border: 'none', background: '#F1F2F4', borderRadius: '8px', width: '28px', height: '28px', fontSize: '15px', cursor: 'pointer', color: '#5c616b' }} aria-label="Close">✕</button>
          </div>
          {loading && <div style={{ padding: '40px 0', textAlign: 'center', color: '#9298a1', fontSize: '13px' }}>Loading all five leagues…</div>}
          <div style={{ display: loading ? 'none' : 'flex', flexDirection: 'column', gap: '12px' }}>
            {section('Results', RKEYS.map(k => [RES6[k][0], RLABEL[k]] as [string, string]),
              data.map(d => bar(d, RKEYS.map(k => ({ k, val: d.n[k], fill: RES6[k][0], ink: RES6[k][1], text: pctTxt(d.n[k], d.played), title: `${d.name} · ${RLABEL[k]} · ${d.n[k]} of ${d.played} matches` })), 1, String(d.played))))}
            {section('Goals per match', [[GH, 'Home side'], [GA, 'Away side']],
              data.map(d => {
                const h = d.played ? d.hg / d.played : 0, a = d.played ? d.ag / d.played : 0
                return bar(d, [
                  { k: 'h', val: h, fill: GH, ink: '#fff', text: h.toFixed(2), title: `${d.name} · home sides scored ${d.hg} (${h.toFixed(2)} a match)` },
                  { k: 'a', val: a, fill: GA, ink: '#1d2b44', text: a.toFixed(2), title: `${d.name} · away sides scored ${d.ag} (${a.toFixed(2)} a match)` },
                ], (h + a) / maxGpm, (h + a).toFixed(2))
              }))}
            {section('Matches by total goals', TG.map(([fill], i) => [fill, i === 5 ? '5+ goals' : `${i} goal${i === 1 ? '' : 's'}`] as [string, string]),
              data.map(d => bar(d, d.tg.map((x: number, i: number) => ({ k: String(i), val: x, fill: TG[i][0], ink: TG[i][1], text: pctTxt(x, d.played), title: `${d.name} · ${i === 5 ? '5+' : i} goals · ${x} of ${d.played} matches` })), 1, String(d.hg + d.ag))))}
          </div>
        </div>
      </div>
    )
  }

  // ---- everyone vs everyone ------------------------------------------------
  // The league as a polygon (src/poly.ts) between two columns with one club's season: first half on the left,
  // second half on the right. The club is the one clicked on the polygon (the leader to start), or the one under
  // the pointer while hovered; a row lights only that pairing's lines and opens the match on click.
  polyRef = React.createRef<HTMLDivElement>()
  _poly: { key: string; teams: Dict[]; ms: Dict[] } | null = null
  _polyApi: PolyApi | null = null
  _polyKey = ''
  polyCode(v: Dict): string | null { return v.polyTeams.some((t: Dict) => t.code === this.state.polySel) ? this.state.polySel : null }
  drawPoly() {
    const box = this.polyRef.current, d = this._poly
    if (!box || !d) { this._polyKey = ''; return }
    const key = d.key + '|' + box.clientWidth
    if (key !== this._polyKey) {
      this._polyKey = key
      this._polyApi = polyChart(box, { teams: d.teams as any, ms: d.ms as any }, {
        // the club under the pointer becomes the one shown, and stays when the pointer leaves (the leader to start)
        enter: i => this.setState({ polySel: d.teams[i].code }),
        click: i => this.setState({ polySel: d.teams[i].code }),
      }, {   // this app's six result shades (won 2+ · won 1 · draw · 0-0 · lost 1 · lost 2+), as everywhere else in it
        shade: (gf, ga) => RES6[res6(gf, ga)][0],
        pie: { w: RES6.W1[0], d: RES6.D[0], l: RES6.L1[0] },
        legend: Object.values(RES6).map(([fill, , label]) => `<span><i style="background:${fill}"></i>${label}</span>`).join(''),
      })
    }
    const code = d.teams.some(t => t.code === this.state.polySel) ? this.state.polySel : null
    this._polyApi?.focus(code ? d.teams.findIndex(t => t.code === code) : null)
  }
  renderPoly(v: Dict) {
    const teams = v.polyTeams as Dict[], T = v.polyT as Dict, N = this.maxW(), half = Math.floor(N / 2)
    this._poly = { key: `${this.state.league}|${this.state.season}|${v.tw}|${v.polyMs.filter((m: Dict) => m.gi != null).length}|${teams.map(t => t.code).join(',')}`, teams, ms: v.polyMs }
    const code = this.polyCode(v), t = code ? T[code] : null, ix = (c: string) => teams.findIndex(x => x.code === c)
    const col = (from: number, to: number, side: string) => {
      const games = (t?.games || []).filter((g: Dict) => g.w >= from && g.w <= to).sort((a: Dict, b: Dict) => a.w - b.w)
      return (
        <div style={{ flex: '0 1 270px', minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '3px', alignSelf: 'center' }}>
          <div style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: '#8b909a', margin: '0 0 6px 2px' }}>{side} · MD {from}–{to}</div>
          {!t && <div style={{ fontSize: '12px', color: '#9aa0a8', lineHeight: 1.5, padding: '10px 4px', borderTop: '1px dashed #E4E7EB' }}>Point at a club on the polygon to see its {side.toLowerCase()} here.</div>}
          {games.map((g: Dict) => {
            const r = g.w <= v.tw ? this.getRes(code!, g.id) : null, k6 = r ? res6(r.gf, r.ga) : ''
            return (
              <div key={g.id} onMouseEnter={() => this._polyApi?.pair(ix(code!), ix(g.opp))} onMouseLeave={() => this._polyApi?.focus(ix(code!))} onClick={() => this.openPop(code!, g.id)} title={`MD${g.w} · ${t!.name} ${g.ha === 'H' ? 'v' : '@'} ${T[g.opp]?.name || g.opp}${r ? ` · ${r.gf}-${r.ga}` : ' · to play'}`}
                style={{ display: 'grid', gridTemplateColumns: '32px 14px 20px minmax(0,1fr) 42px', alignItems: 'center', gap: '6px', padding: '0 7px', height: `clamp(26px, calc((100vh - 250px) / ${to - from + 1} - 3px), 46px)`, boxSizing: 'border-box', borderRadius: '6px', cursor: 'pointer', fontSize: '12.5px', background: '#fff', border: '1px solid #ECEEF1' }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#9aa0a8', fontVariantNumeric: 'tabular-nums' }}>MD{g.w}</span>
                <span style={{ fontSize: '9px', fontWeight: 800, color: '#8b909a' }}>{g.ha === 'H' ? 'H' : 'A'}</span>
                <img src={`logos/${logoFile(this.state.league, g.opp)}.png`} alt="" style={{ width: '18px', height: '18px', objectFit: 'contain' }} />
                <span style={{ fontWeight: 700, color: '#15181d', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{T[g.opp]?.name || g.opp}</span>
                <span style={{ justifySelf: 'end', minWidth: '34px', textAlign: 'center', borderRadius: '5px', padding: '2px 5px', fontSize: '11px', fontWeight: 800, fontVariantNumeric: 'tabular-nums', background: r ? RES6[k6][0] : '#EEF0F2', color: r ? RES6[k6][1] : '#9aa0a8' }}>{r ? `${r.gf}–${r.ga}` : '–'}</span>
              </div>
            )
          })}
        </div>
      )
    }
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px', justifyContent: 'space-between', alignItems: 'center', padding: '4px 12px 10px', minHeight: '100%' }}>
        <style>{`.poly{width:100%}
          .poly-leg{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 14px;font-size:12px;color:#727781;margin-top:6px}.poly-leg span{display:inline-flex;align-items:center;gap:5px}
          .poly-leg i{width:10px;height:10px;border-radius:2px;display:inline-block}.poly-leg i.dash{width:14px;height:0;border-top:1.5px dashed #9aa0a8;border-radius:0}
          .poly-wrap{position:relative}.poly-wrap svg{display:block}.poly-team{cursor:pointer}.poly-team.on .ring{stroke-width:2.5}.poly-team.on text{font-weight:800}
          .poly-tip{position:absolute;pointer-events:none;background:#fff;color:#15181d;border:1px solid #E4E7EB;border-radius:6px;padding:5px 9px;font-size:12px;white-space:nowrap;z-index:5;box-shadow:0 4px 12px rgba(0,0,0,.15)}.poly-tip[hidden]{display:none}`}</style>
        {col(1, half, 'First half')}
        <div style={{ flex: '1 1 520px', maxWidth: 'calc((100vh - 175px) * 1.19)', minWidth: '300px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ fontSize: '13px', fontWeight: 800, color: '#15181d', marginBottom: '2px', display: 'flex', alignItems: 'center', gap: '8px', minHeight: '24px' }}>
            {t ? <><img src={`logos/${logoFile(this.state.league, code!)}.png`} alt="" style={{ width: '22px', height: '22px', objectFit: 'contain' }} />{t.name}
              <button onClick={() => this.setState({ polySel: null })} style={{ border: 'none', background: 'none', padding: 0, fontFamily: 'inherit', fontSize: '11.5px', fontWeight: 700, color: '#2563eb', cursor: 'pointer' }}>· show all matches</button></>
              : <>All matches <span style={{ fontWeight: 600, color: '#8b909a', fontSize: '11.5px' }}>· point at a club on the polygon to follow it</span></>}
          </div>
          <div ref={this.polyRef} className="poly" style={{ width: '100%' }} />
        </div>
        {col(half + 1, N, 'Second half')}
      </div>
    )
  }

  // ---- the season barcode --------------------------------------------------
  // Every club's season as a strip of cells, one per matchday, rows in standings order, each cell carrying
  // the opponent's code. The team box is the rows view's own (a hair shorter, to leave room for the matchday
  // axis) and stays pinned left when the strip scrolls sideways. Cell colours use the
  // same W / D / L palette as the team modal's rank chart. Rows carry data-team so the FLIP pass in
  // componentDidUpdate slides them into their new place as the matchday scrubber moves.
  renderBarcode(v: Dict, crestWatermark: React.CSSProperties) {
    const N = v.bcN as number, tw = v.throughWeek as number, boxW = v.rowLabelW as number
    // the six result shades (RES6), plus a pale slot for a match still to play
    const RES: Dict = { P: '#E7E9ED', none: 'transparent' }, INK: Dict = { P: '#8b909a', none: 'transparent' }
    for (const [k, [fill, ink]] of Object.entries(RES6)) { RES[k] = fill; INK[k] = ink }
    const CELL_MIN = 26   // three letters at 9px/800 need ~21px
    const ticks = Array.from(new Set([1, 5, 10, 15, 20, 25, 30, 35, N].concat(tw > 0 && tw < N ? [tw] : []).filter(n => n <= N))).sort((a, b) => a - b)
    const dim = '#8b909a'
    const byAbbr: Dict = {}; for (const t of v.teamsSorted) byAbbr[t.abbr] = t
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: `${v.rowGap}px`, minWidth: `${boxW + 8 + N * (CELL_MIN + 2)}px` }}>
        <div style={{ display: 'flex', gap: '8px', fontSize: '9px', color: dim }}>
          <span style={{ flex: `0 0 ${boxW}px` }} />
          <span style={{ position: 'relative', flex: '1 1 0', height: '11px' }}>
            {ticks.map(n => <span key={n} style={{ position: 'absolute', left: `${((n - .5) / N * 100).toFixed(2)}%`, transform: 'translateX(-50%)', fontWeight: n === tw ? 900 : 600, color: n === tw ? '#15181d' : dim, fontVariantNumeric: 'tabular-nums' }}>{n}</span>)}
          </span>
        </div>
        {v.bcRows.map((r: any) => {
          const t = byAbbr[r.abbr]; if (!t) return null
          return (
            <div key={r.abbr} data-team={r.abbr} style={{ display: 'flex', alignItems: 'stretch', gap: '8px', height: `${v.bcRowH}px` }}>
              <div style={{ ...css(t.labelStyle), height: `${v.bcRowH}px` }} onClick={t.onLabel} title={t.labelTitle}>
                <img src={`logos/${t.crest}.png`} alt="" aria-hidden onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} style={crestWatermark} />
                {this.domBoxBody(t)}
              </div>
              <span style={{ display: 'flex', gap: '2px', flex: '1 1 0', minWidth: 0 }}>
                {r.cells.map((c: any) => (
                  <i key={c.key} className="bc-cell" title={c.title} onClick={c.onClick} style={{ flex: '1 1 0', minWidth: `${CELL_MIN}px`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1px', borderRadius: '2px', background: RES[c.cls], color: INK[c.cls], fontStyle: 'normal', fontSize: '9px', fontWeight: 800, letterSpacing: '.1px', lineHeight: 1, overflow: 'hidden', whiteSpace: 'nowrap', cursor: c.onClick ? 'pointer' : 'default' }}>
                    {/* three fixed slots so every code sits at the same height: away arrow (the app's → marker —
                        above the code, since "→MON" inline is ~30px, wider than the 28px a 38-matchday cell gets at
                        1280px) · opponent · score. Empty slots hold a no-break space. */}
                    <span style={{ fontSize: '7px', fontWeight: 700, opacity: .8 }}>{c.away ? '→' : '\u00a0'}</span>
                    <span>{c.opp}</span>
                    <span style={{ fontSize: '7.5px', fontWeight: 700, opacity: .85, fontVariantNumeric: 'tabular-nums' }}>{c.score || '\u00a0'}</span>
                  </i>
                ))}
              </span>
            </div>
          )
        })}
      </div>
    )
  }

  renderOverview(v: Dict) {
    const data: any[] = v.ovData
    const uefa = v.ovKind === 'uefa'
    if (!data) return <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9298a1', fontSize: '14px', minHeight: '200px' }}>{uefa ? 'Loading the three UEFA cups…' : 'Loading all five leagues…'}</div>
    const maxP = Math.max(10, ...data.map(d => (d.leader ? d.leader.Pts : 0)))
    const barcode = !uefa && v.ovMode === 'barcode'
    // barcode: every box the same size in all five cards. Columns are sized for the biggest league
    // (20 clubs) and towers for the longest season (38 matchdays), so an 18-club / 34-matchday league
    // is narrower and shorter instead of stretched, and its empty slots are exactly its games to play.
    const live = data.filter(d => !d.empty)
    const maxN = Math.max(1, ...live.map(d => d.clubs.length)), maxMd = Math.max(1, ...live.map(d => d.totalMd))
    const colW = (n = 1) => `calc((100% + 2px) * ${n} / ${maxN} - 2px)`
    // qualification zones by finishing position (indicative). Domestic: top-4 CL, 5 EL, 6 Conference, bottom-3 relegation.
    // UEFA league phase (36 teams): top-8 → Round of 16, 9–24 → knockout play-off, 25–36 → eliminated.
    const zoneCol = uefa
      ? (rank: number) => zoneUefa(rank).color
      : (rank: number, n: number) => rank <= 4 ? '#0B4DA2' : rank === 5 ? '#E8820B' : rank === 6 ? '#0B8A3D' : rank > n - 3 ? '#C23A2E' : '#8b9098'
    return (
      <div style={{ display: 'flex', gap: '10px', height: '100%', minHeight: '420px', alignItems: 'stretch' }}>
        <div ref={this.ovTipRef} style={{ position: 'fixed', zIndex: 60, pointerEvents: 'none', display: 'none', background: '#fff', border: '1px solid #E1E4E8', borderRadius: '10px', boxShadow: '0 8px 24px rgba(20,22,28,.16)', padding: '9px 10px', fontSize: '11px', color: '#15181d', maxWidth: '320px' }} />
        {data.map(lg => {
          const dimFrom = uefa ? 24 : lg.clubs.length - 3   // dim the non-qualifying tail (UEFA: 25–36 out · domestic: bottom-3 relegation)
          const leaderCrest = lg.leader ? logoFile(lg.id, lg.leader.code) : ''
          const chip: React.CSSProperties = { fontSize: '9.5px', fontWeight: 800, color: '#9298a1', background: '#F1F2F4', borderRadius: '6px', padding: '3px 5px', whiteSpace: 'nowrap' }
          return (
            <div key={lg.id} onClick={() => this.openFromOverview(lg.id)} style={{ flex: '1 1 0', minWidth: '176px', display: 'flex', flexDirection: 'column', background: '#fff', border: '1px solid #E7E9EC', borderRadius: '14px', padding: '12px 12px 10px', cursor: 'pointer' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '8px' }}>
                <span title={`Open ${lg.name}`} style={{ fontSize: '14px', fontWeight: 900, letterSpacing: '-.2px', color: '#15181d' }}>{lg.name}</span>
                <span style={{ marginLeft: 'auto', fontSize: '10px', fontWeight: 800, color: '#9298a1', background: '#F1F2F4', borderRadius: '6px', padding: '3px 6px', whiteSpace: 'nowrap' }}>{lg.empty ? 'not started' : `MD ${lg.mw}/${lg.totalMd}`}</span>
              </div>
              {lg.empty ? (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#B0B4BC', fontSize: '12px', fontWeight: 700, textAlign: 'center', minHeight: '160px' }}>Season not started yet</div>
              ) : (
                <>
                  {/* line 2: leader (left) · matches played (right) */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '7px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', fontWeight: 800, flex: '0 0 auto' }}>
                      <span style={{ flex: '0 0 auto', width: '22px', height: '22px', borderRadius: '50%', background: '#DEE3E8', border: '1px solid #CBD1D8', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                        <img src={`logos/${leaderCrest}.png`} alt="" aria-hidden onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} style={{ width: '16px', height: '16px', objectFit: 'contain' }} />
                      </span>
                      <span style={{ color: '#15181d' }}>{lg.leader.code}</span>
                      <span style={{ color: '#0B8A3D' }}>{lg.leader.Pts} pts</span>
                    </div>
                    <span style={{ ...chip, marginLeft: 'auto' }}>Played <b style={{ color: '#15181d' }}>{lg.played}/{Math.round(lg.totalMd * lg.clubs.length / 2)}</b></span>
                  </div>
                  {/* line 3: goals · avg · W-D */}
                  <div style={{ display: 'flex', gap: '3px', flexWrap: 'nowrap', overflow: 'hidden', marginBottom: '11px' }}>
                    <span style={chip}>Goals <b style={{ color: '#15181d' }}>{lg.goals}</b></span>
                    <span style={chip}>Avg <b style={{ color: '#15181d' }}>{lg.played ? (lg.goals / lg.played).toFixed(2) : '—'}</b></span>
                    <span style={chip}>W‑D <b style={{ color: '#15181d' }}>{lg.wSum}·{lg.dSum}</b> {lg.played ? `${Math.round(100 * lg.wSum / lg.played)}%` : ''}</span>
                    <span style={chip}><b style={{ color: '#15181d' }}>{lg.nilNil}</b> (0‑0)</span>
                  </div>
                  <div onMouseMove={this.ovHover} onMouseLeave={this.ovHide} style={{ position: 'relative', flex: '1 1 0', minHeight: '120px', display: 'flex', alignItems: 'flex-end', gap: '2px', borderBottom: '1px solid #E7E9EC' }}>
                    {/* unified qualification-zone bands behind the bars — one continuous block per zone run (not per team) */}
                    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: barcode ? `calc((100% + 1px) * ${lg.totalMd} / ${maxMd} - 1px)` : '100%', display: 'flex', zIndex: 0 }}>
                      {(() => { const runs: { zc: string; n: number }[] = []; lg.clubs.forEach((_: any, i: number) => { const zc = zoneCol(i + 1, lg.clubs.length); const last = runs[runs.length - 1]; if (last && last.zc === zc) last.n++; else runs.push({ zc, n: 1 }) }); return runs.map((r, ri) => <div key={ri} style={{ ...(barcode ? { flex: '0 0 auto', width: ri === runs.length - 1 ? colW(r.n) : `calc((100% + 2px) * ${r.n} / ${maxN})` } : { flex: r.n }), background: r.zc === '#8b9098' ? 'transparent' : hexA(r.zc, 0.13) }} />) })()}
                    </div>
                    {lg.clubs.map((c: any, i: number) => barcode ? (
                      /* barcode mode: one slot per matchday, matchday 1 at the bottom, so a row of boxes is the same
                         matchday for every club; a game not yet played (or postponed) is a faint slot, as in the barcode,
                         translucent so the zone bands still read through */
                      <div key={c.code} data-ovc={`${lg.id}:${c.code}`} style={{ position: 'relative', zIndex: 1, flex: '0 0 auto', width: colW(), minWidth: 0, height: `calc((100% + 1px) * ${lg.totalMd} / ${maxMd} - 1px)`, display: 'flex', flexDirection: 'column-reverse', gap: '1px' }}>
                        {c.seq.map((r: any, k: number) => <div key={k} data-ovm={k} style={{ flex: '1 1 0', minHeight: 0, borderRadius: '1.5px', background: r && r.res ? RES6[res6(r.gf, r.ga)][0] : 'rgba(21,24,29,.06)' }} />)}
                      </div>
                    ) : (
                      <div key={c.code} data-ovc={`${lg.id}:${c.code}`} style={{ position: 'relative', zIndex: 1, flex: '1 1 0', minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                        <div style={{ width: '100%', height: `${100 * c.Pts / maxP}%`, minHeight: '2px', borderRadius: '3px 3px 0 0', background: c.primary, opacity: i >= dimFrom ? 0.4 : 1, outline: i === 0 ? '2px solid #0B8A3D' : 'none', outlineOffset: '1px' }} />
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '2px', marginTop: '3px' }}>
                    {lg.clubs.map((c: any, i: number) => (
                      <div key={c.code} style={{ ...(barcode ? { flex: '0 0 auto', width: colW() } : { flex: '1 1 0' }), minWidth: 0, height: '26px', display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}>
                        <span style={{ fontSize: '8.5px', fontWeight: 900, letterSpacing: '.3px', color: zoneCol(i + 1, lg.clubs.length), writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>{c.abbr}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  // rank-trajectory chart for the club modal: Y = league position (1 top → N bottom), X = matchday,
  // team-coloured line, qualification zones as light horizontal bands.
  renderRankChart(tm: Dict) {
    const { nTeams, totalMd, color, rankPath, chartBands } = tm
    // viewBox = the panel's real pixel box so the plot fills the whole vertical space; 1 unit = 1px keeps dots round.
    const box = this.state.chartBox
    const W = box ? box.w : 440, H = box ? box.h : 560
    const padL = 22, padR = 10, padT = 8, padB = 18
    const pw = W - padL - padR, ph = H - padT - padB
    const gap = totalMd > 1 ? pw / (totalMd - 1) : pw   // horizontal spacing between matchdays
    const dotR = Math.max(2.6, Math.min(6, gap * 0.34))
    const fs = Math.max(8, Math.min(12, H / 44))        // axis label size scaled to height
    const x = (md: number) => padL + (totalMd > 1 ? (md - 1) / (totalMd - 1) : 0.5) * pw
    const y = (rank: number) => padT + ((rank - 0.5) / nTeams) * ph
    const bandY = (from: number) => padT + ((from - 1) / nTeams) * ph
    const pts = rankPath.map((p: any) => `${x(p.md).toFixed(1)},${y(p.rank).toFixed(1)}`).join(' ')
    const yticks = Array.from(new Set([1, ...chartBands.map((b: any) => b.to)])) as number[]
    const mds = Array.from({ length: totalMd }, (_, i) => i + 1)
    return (
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} role="img">
        {chartBands.map((b: any, i: number) => (
          <rect key={'b' + i} x={padL} y={bandY(b.from)} width={pw} height={((b.to - b.from + 1) / nTeams) * ph} fill={b.bg} />
        ))}
        {chartBands.filter((b: any) => b.to < nTeams).map((b: any, i: number) => (
          <line key={'s' + i} x1={padL} x2={padL + pw} y1={bandY(b.to + 1)} y2={bandY(b.to + 1)} stroke="#DADEE3" strokeWidth="0.7" />
        ))}
        {mds.filter(md => totalMd <= 12 || md === 1 || md === totalMd || md % Math.ceil(totalMd / 9) === 0).map(md => <text key={'x' + md} x={x(md)} y={H - 5} textAnchor="middle" fontSize={fs} fontWeight="700" fill="#9298a1">{md}</text>)}
        {yticks.map(rk => <text key={'y' + rk} x={padL - 4} y={y(rk) + fs * 0.35} textAnchor="end" fontSize={fs} fontWeight="700" fill="#9298a1">{rk}</text>)}
        {/* domestic double round-robin → divider between the first and second half of the season */}
        {totalMd > 12 && totalMd % 2 === 0 && (() => { const xm = x(totalMd / 2 + 0.5); return (
          <line x1={xm} x2={xm} y1={padT} y2={H - padB} stroke="#8b9098" strokeWidth="0.9" strokeDasharray="4 3" />
        ) })()}
        <polyline points={pts} fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        {rankPath.map((p: any, i: number) => (
          <g key={'p' + i}>
            <circle cx={x(p.md)} cy={y(p.rank)} r={dotR} data-mddot={p.md} data-r={dotR} fill={p.k6 ? RES6[p.k6][0] : '#EAB308'} stroke="#fff" strokeWidth={dotR > 3.4 ? 1.5 : 1.1} style={{ transition: 'r .08s' }} />
            {/* larger invisible hit target so the dot is easy to hover */}
            <circle cx={x(p.md)} cy={y(p.rank)} r={Math.max(dotR + 4, 8)} fill="transparent" style={{ cursor: 'pointer' }} onMouseEnter={() => this.hoverMatch(p.md, true)} onMouseLeave={() => this.hoverMatch(p.md, false)} />
          </g>
        ))}
      </svg>
    )
  }

  // cross-highlight a fixture row and its chart dot (keyed by matchday) — done via direct DOM toggling
  // so hovering doesn't trigger a full re-render of the heavy standings computation.
  hoverMatch(w: number, on: boolean) {
    const row = document.querySelector(`[data-mdrow="${w}"]`) as HTMLElement | null
    if (row) row.style.backgroundColor = on ? '#EDF1F6' : ''
    const dot = document.querySelector(`[data-mddot="${w}"]`) as SVGCircleElement | null
    if (dot) {
      const base = parseFloat(dot.getAttribute('data-r') || '3')
      dot.setAttribute('r', String(on ? Math.max(base * 1.9, base + 3) : base))
      ;(dot as any).style.strokeWidth = on ? '2.6' : ''
      ;(dot as any).style.stroke = on ? '#15181d' : ''
    }
  }

  // one fixture row in the club modal (used single- or two-column). `dense` tightens padding so a
  // full 19-match half-season column fits vertically without scrolling.
  renderFixtureRow(row: any, dense: boolean, hlSlotW: number) {
    // shrink the font for very long club names ("Brighton and Hove Albion") so they don't get an ellipsis
    const nm = String(row.opp || '')
    const nameFs = nm.length > 22 ? 9.5 : nm.length > 18 ? 10.5 : nm.length > 15 ? 11.5 : 13
    const pillSz = dense ? 20 : 23
    return (
      <div key={row.id} data-mdrow={row.w} onMouseEnter={() => this.hoverMatch(row.w, true)} onMouseLeave={() => this.hoverMatch(row.w, false)} style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', padding: dense ? '3px 6px' : '6px 10px', borderRadius: '8px', transition: 'background-color .08s' }}>
        <button onClick={row.onClick} style={{ display: 'flex', alignItems: 'center', gap: dense ? '6px' : '10px', flex: 1, minWidth: 0, padding: 0, border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
          <span style={{ fontSize: '10px', fontWeight: 700, color: '#B0B4BC', width: '18px', flex: '0 0 18px', fontVariantNumeric: 'tabular-nums' }}>{row.w}</span>
          <span style={{ fontSize: '11px', fontWeight: 700, color: '#9298a1', width: '15px', flex: '0 0 15px' }}>{row.ha}</span>
          <span style={{ flex: '0 0 auto', width: '22px', height: '22px', borderRadius: '50%', background: '#DEE3E8', border: '1px solid #CBD1D8', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            <img src={`logos/${row.oppCrest}.png`} alt="" aria-hidden onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} style={{ width: '17px', height: '17px', objectFit: 'contain' }} />
          </span>
          <span style={{ fontSize: `${nameFs}px`, fontWeight: 700, color: '#15181d', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.opp}</span>
          {row.rank != null ? (
            /* played → 3 aligned columns: score (right) · rank (left) · result (right) — kept compact so the name gets room */
            <>
              <span style={{ flex: '0 0 36px', fontSize: '12px', fontWeight: 700, color: '#3a3f47', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{row.score}</span>
              <span style={{ flex: '0 0 32px', textAlign: 'left' }}>{<span title="League position after this match (coloured by qualification zone)" style={{ fontSize: '10px', fontWeight: 800, color: row.rankFg, background: row.rankBg, borderRadius: '6px', padding: '3px 5px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>R{row.rank}</span>}</span>
              <span style={{ ...row.badgeStyleObj, flex: '0 0 20px', textAlign: 'center', fontSize: '10px', fontWeight: 800, borderRadius: '6px', padding: '3px 0' }}>{row.badge}</span>
            </>
          ) : (
            /* upcoming → kickoff date, and the time when the league has confirmed it */
            <span style={{ flex: '0 0 auto', display: 'flex', alignItems: 'baseline', justifyContent: 'flex-end', gap: '5px', whiteSpace: 'nowrap' }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: '#7c828b', fontVariantNumeric: 'tabular-nums' }}>{row.dateShort || '—'}</span>
              {row.timeShort && <span style={{ fontSize: '10px', fontWeight: 700, color: '#aeb3ba', fontVariantNumeric: 'tabular-nums' }}>{row.timeShort}</span>}
            </span>
          )}
        </button>
        {/* fixed-width highlights slot so score/rank/result stay aligned whether or not a row has clips */}
        {hlSlotW > 0 && (
          <span style={{ display: 'flex', gap: '4px', flex: `0 0 ${hlSlotW}px`, justifyContent: 'flex-start' }}>
            {row.highlights.map((h: any, i: number) => (
              <a key={h.lang || i} href={`https://www.youtube.com/watch?v=${h.id}`} target="_blank" rel="noopener noreferrer" title={`Watch highlights — ${h.label}`} style={{ display: 'inline-flex', width: `${pillSz}px`, height: `${pillSz}px`, borderRadius: '6px', alignItems: 'center', justifyContent: 'center', fontSize: '12px', textDecoration: 'none', background: i === 0 ? '#FFEAED' : '#F1F2F4', border: `1px solid ${i === 0 ? '#FFC4CD' : '#E3E6EA'}` }}>{h.flag}</a>
            ))}
          </span>
        )}
      </div>
    )
  }

  render() {
    const v = this.renderVals()
    const mStop = (e: React.MouseEvent) => e.stopPropagation()
    const stepBtn = (disabled: boolean): React.CSSProperties => ({ width: '20px', height: '26px', borderRadius: '6px', border: 'none', background: 'transparent', color: '#22262d', fontSize: '16px', fontWeight: 700, lineHeight: 1, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.28 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, fontFamily: 'inherit' })
    const seg = (on: boolean): React.CSSProperties => ({ padding: '7px 11px', border: 'none', background: on ? '#15181d' : '#fff', color: on ? '#fff' : '#727781', fontSize: '12px', fontWeight: 700, cursor: 'pointer' })
    const iconBtn: React.CSSProperties = { width: '32px', height: '32px', borderRadius: '8px', border: '1px solid #D7DAE0', background: '#fff', color: '#22262d', fontSize: '15px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, fontFamily: 'inherit', lineHeight: 1 }
    const showPlay = this.playAvailable()   // hide auto-play on the live current season
    // faded club crest bleeding off the right edge of each team box — identity without stealing space
    const crestWatermark: React.CSSProperties = { position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', height: '128%', width: 'auto', opacity: 0.26, objectFit: 'contain', pointerEvents: 'none', zIndex: 0, userSelect: 'none' }
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#F5F6F4' }}>

        {/* ---------- minimized top bar: league · season · controls · match count ---------- */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '9px', padding: '9px 14px', flexWrap: 'nowrap', borderBottom: '1px solid #E7E9EC' }}>
          {/* league + season selector */}
          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '19px', fontWeight: 900, letterSpacing: '-.3px', color: '#15181d' }}>
            {/* league dropdown */}
            <button onClick={v.onToggleLeague} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '19px', fontWeight: 900, letterSpacing: '-.3px', color: '#15181d', background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' }}>
              <span>{v.leagueName}</span><span style={{ fontSize: '17px', color: '#15181d', lineHeight: 1, display: 'inline-block', transform: `rotate(${v.leagueOpen ? 180 : 0}deg)` }}>▾</span>
            </button>
            {v.leagueOpen && (
              <>
                <div onClick={v.onToggleLeague} style={{ position: 'fixed', inset: 0, zIndex: 70 }} />
                <div style={{ position: 'absolute', top: 'calc(100% + 7px)', left: '0', zIndex: 80, minWidth: '210px', background: '#fff', border: '1px solid #E4E7EB', borderRadius: '12px', boxShadow: '0 14px 36px rgba(20,22,28,.17)', padding: '5px' }}>
                  <div style={{ fontSize: '9px', fontWeight: 800, letterSpacing: '.6px', textTransform: 'uppercase', color: '#9298a1', padding: '5px 10px 7px' }}>League</div>
                  <button onClick={v.onOverview} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', padding: '9px 12px', border: 'none', borderRadius: '8px', background: v.overviewDomActive ? '#F1F3F5' : '#fff', color: '#15181d', cursor: 'pointer', textAlign: 'left', width: '100%', fontFamily: 'inherit' }}>
                    <span style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                      <span style={{ fontSize: '13.5px', fontWeight: v.overviewDomActive ? 800 : 700 }}>🏆 All 5 leagues</span>
                      <span style={{ fontSize: '10px', color: '#9298a1', fontWeight: 600 }}>Season progress · points board</span>
                    </span>
                    <span style={{ color: '#0B8A3D', fontWeight: 900, fontSize: '13px' }}>{v.overviewDomActive ? '✓' : ''}</span>
                  </button>
                  <div style={{ height: '1px', background: '#EDEFF2', margin: '5px 8px' }} />
                  {v.leagueList.map((l: any, i: number) => (
                    <React.Fragment key={l.id}>
                      {l.uefa && !v.leagueList[i - 1]?.uefa && <>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', padding: '8px 12px 4px' }}><span style={{ fontSize: '9px', fontWeight: 800, letterSpacing: '.6px', textTransform: 'uppercase', color: '#9298a1' }}>UEFA clubs</span><span style={{ flex: 1, height: '1px', background: '#EDEFF2' }} /></div>
                        <button onClick={v.onOverviewUefa} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', padding: '9px 12px', border: 'none', borderRadius: '8px', background: v.overviewUefaActive ? '#F1F3F5' : '#fff', color: '#15181d', cursor: 'pointer', textAlign: 'left', width: '100%', fontFamily: 'inherit' }}>
                          <span style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                            <span style={{ fontSize: '13.5px', fontWeight: v.overviewUefaActive ? 800 : 700 }}>🏆 3 UEFA cups</span>
                            <span style={{ fontSize: '10px', color: '#9298a1', fontWeight: 600 }}>Champions · Europa · Conference · league phase</span>
                          </span>
                          <span style={{ color: '#0B8A3D', fontWeight: 900, fontSize: '13px' }}>{v.overviewUefaActive ? '✓' : ''}</span>
                        </button>
                      </>}
                      <button onClick={l.onClick} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', padding: '9px 12px', border: 'none', borderRadius: '8px', background: l.active ? '#F1F3F5' : '#fff', color: '#15181d', cursor: 'pointer', textAlign: 'left', width: '100%', fontFamily: 'inherit' }}>
                        <span style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                          <span style={{ fontSize: '13.5px', fontWeight: l.active ? 800 : 600 }}>{l.name}{!l.has && <span style={{ marginLeft: '8px', fontSize: '10px', fontWeight: 700, color: '#C0A020' }}>soon</span>}</span>
                          <span style={{ fontSize: '10px', color: '#9298a1', fontWeight: 600 }}>{l.country}</span>
                        </span>
                        <span style={{ color: '#0B8A3D', fontWeight: 900, fontSize: '13px' }}>{l.active ? '✓' : ''}</span>
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              </>
            )}
            {/* season dropdown */}
            <button onClick={v.onToggleSeason} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '13px', fontWeight: 800, color: '#fff', background: '#0B8A3D', border: 'none', borderRadius: '7px', padding: '3px 9px', cursor: 'pointer', fontFamily: 'inherit' }}>
              <span>{v.seasonLabel}</span><span style={{ fontSize: '14px', opacity: 1, lineHeight: 1, display: 'inline-block', transform: `rotate(${v.seasonOpen ? 180 : 0}deg)` }}>▾</span>
            </button>
            {v.seasonOpen && (
              <>
                <div onClick={v.onToggleSeason} style={{ position: 'fixed', inset: 0, zIndex: 70 }} />
                <div style={{ position: 'absolute', top: 'calc(100% + 7px)', left: '78px', zIndex: 80, minWidth: '188px', background: '#fff', border: '1px solid #E4E7EB', borderRadius: '12px', boxShadow: '0 14px 36px rgba(20,22,28,.17)', padding: '5px' }}>
                  <div style={{ fontSize: '9px', fontWeight: 800, letterSpacing: '.6px', textTransform: 'uppercase', color: '#9298a1', padding: '5px 10px 7px' }}>Season</div>
                  {v.seasonList.map((s: any) => (
                    <button key={s.id} onClick={s.onClick} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', padding: '9px 12px', border: 'none', borderRadius: '8px', background: s.active ? '#F1F3F5' : '#fff', color: '#15181d', fontSize: '13.5px', fontWeight: s.active ? 800 : 600, cursor: 'pointer', textAlign: 'left', width: '100%', fontFamily: 'inherit' }}>
                      <span>{s.label}<span style={{ marginLeft: '8px', fontSize: '10px', fontWeight: 700, color: !s.has ? '#9298a1' : s.tag === 'Completed' ? '#0B8A3D' : '#C0A020' }}>{s.has ? s.tag : 'soon'}</span></span>
                      <span style={{ color: '#0B8A3D', fontWeight: 900, fontSize: '13px' }}>{s.active ? '✓' : ''}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* control bar: restart · prev · play · next · scrubber (matchday number in the dot) */}
          {!v.overview && <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 12px', border: '1px solid #D7DAE0', borderRadius: '10px', background: '#fff' }}>
            <button onClick={() => this.reset()} title="Restart" aria-label="Restart" style={{ ...stepBtn(false), fontSize: '15px' }}>↺</button>
            <button onClick={() => this.stepWeek(-1)} disabled={v.stepBackDisabled} title="Previous matchday (↓)" style={stepBtn(v.stepBackDisabled)}>‹</button>
            {showPlay && <button onClick={() => this.togglePlay()} title="Play / pause" style={{ width: '26px', height: '26px', borderRadius: '6px', border: '1px solid #15181d', background: '#15181d', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>{v.playLabel}</button>}
            <button onClick={() => this.stepWeek(1)} disabled={v.stepFwdDisabled} title="Next matchday (↑)" style={stepBtn(v.stepFwdDisabled)}>›</button>
            <div style={{ position: 'relative', width: '170px', height: '24px', display: 'flex', alignItems: 'center' }}>
              <input ref={this.sliderRef} className="mdslider" type="range" min={0} max={v.sliderMax} step={1} value={v.throughWeek} onChange={(e: any) => { const n = Math.min(this.scrubMax(), parseInt(e.target.value, 10) || 0); e.target.value = String(n); this.buildThrough(n) }} />
              <span style={{ position: 'absolute', left: `${12 + (v.throughWeek / (v.sliderMax || 1)) * (170 - 24)}px`, top: '50%', transform: 'translate(-50%,-50%)', pointerEvents: 'none', fontSize: '10px', fontWeight: 800, color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{v.throughWeek}</span>
            </div>
          </div>}
          {/* match count */}
          {!v.overview && <span style={{ fontSize: '13px', fontWeight: 700, color: '#22262d', fontVariantNumeric: 'tabular-nums', flex: '0 0 auto' }}>{v.playedStr}</span>}
          {/* top-5 overview: matches played across the five leagues / the five seasons' total (a match per pair of clubs per matchday) */}
          {v.overview && v.ovKind !== 'uefa' && v.ovData && <span style={{ fontSize: '13px', fontWeight: 700, color: '#22262d', fontVariantNumeric: 'tabular-nums', flex: '0 0 auto' }}>
            {(v.ovData as any[]).reduce((a, lg) => a + lg.played, 0)} / {(v.ovData as any[]).reduce((a, lg) => a + lg.totalMd * Math.floor(lg.clubs.length / 2), 0)}
          </span>}

          {/* help + fullscreen */}
          {v.overview && v.ovKind !== 'uefa' && v.ovMode === 'barcode' && this.state.cw >= 900 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginLeft: '14px', fontSize: '11px', fontWeight: 700, color: '#5c616b', whiteSpace: 'nowrap' }}>
              {Object.entries(RES6).map(([k, [fill, , label]]) => (
                <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><i style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '2px', background: fill }} />{label}</span>
              ))}
            </div>
          )}
          {v.overview && v.ovKind !== 'uefa' && <button onClick={() => this.setState({ statsOpen: true }, () => this.syncUrl())} title="League comparison" style={{ padding: '6px 11px', border: '1px solid #D7DAE0', borderRadius: '8px', background: '#fff', color: '#15181d', fontSize: '12px', fontWeight: 800, cursor: 'pointer', lineHeight: 1, fontFamily: 'inherit' }}>Stats</button>}
          {/* top-5 overview: points bars ↔ results stacked bottom-up */}
          {v.overview && v.ovKind !== 'uefa' && <div style={{ display: 'flex', border: '1px solid #D7DAE0', borderRadius: '8px', overflow: 'hidden' }}>
            <button onClick={() => this.setOvMode('bars')} title="Points" aria-label="Points bars" style={{ padding: '6px 10px', border: 'none', background: v.ovMode !== 'barcode' ? '#15181d' : '#fff', color: v.ovMode !== 'barcode' ? '#fff' : '#727781', cursor: 'pointer', lineHeight: 1, display: 'flex', alignItems: 'center' }}>
              <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden><rect x="0.5" y="1" width="3" height="12" fill="currentColor" /><rect x="5" y="4" width="3" height="9" fill="currentColor" /><rect x="9.5" y="8" width="3" height="5" fill="currentColor" /></svg>
            </button>
            <button onClick={() => this.setOvMode('barcode')} title="Results — every match, W / D / L, from the bottom up" aria-label="Results barcode" style={{ padding: '6px 10px', border: 'none', background: v.ovMode === 'barcode' ? '#15181d' : '#fff', color: v.ovMode === 'barcode' ? '#fff' : '#727781', fontSize: '13px', fontWeight: 800, cursor: 'pointer', lineHeight: 1 }}>▥</button>
          </div>}

          {/* layout toggle: vertical towers ↔ landscape rows ↔ season barcode (domestic only) */}
          {!v.overview && <div style={{ display: 'flex', border: '1px solid #D7DAE0', borderRadius: '8px', overflow: 'hidden' }}>
            <button onClick={() => this.setLayout('towers')} title="Vertical towers" style={{ padding: '6px 10px', border: 'none', background: (v.viewMode || v.layout) === 'towers' ? '#15181d' : '#fff', color: (v.viewMode || v.layout) === 'towers' ? '#fff' : '#727781', fontSize: '13px', fontWeight: 800, cursor: 'pointer', lineHeight: 1 }}>⊤</button>
            <button onClick={() => this.setLayout('rows')} title="Landscape rows" style={{ padding: '6px 10px', border: 'none', background: (v.viewMode || v.layout) === 'rows' ? '#15181d' : '#fff', color: (v.viewMode || v.layout) === 'rows' ? '#fff' : '#727781', fontSize: '13px', fontWeight: 800, cursor: 'pointer', lineHeight: 1 }}>⊢</button>
            {!isUefa(this.state.league) && <button onClick={() => this.setLayout('barcode')} title="Season barcode — every game, W / D / L" style={{ padding: '6px 10px', border: 'none', background: v.viewMode === 'barcode' ? '#15181d' : '#fff', color: v.viewMode === 'barcode' ? '#fff' : '#727781', fontSize: '13px', fontWeight: 800, cursor: 'pointer', lineHeight: 1 }}>▥</button>}
            {!isUefa(this.state.league) && <button onClick={() => this.setLayout('poly')} title="Everyone vs everyone — every match as a line between two clubs" aria-label="Everyone vs everyone" style={{ padding: '6px 10px', border: 'none', background: v.viewMode === 'poly' ? '#15181d' : '#fff', color: v.viewMode === 'poly' ? '#fff' : '#727781', cursor: 'pointer', lineHeight: 1, display: 'flex', alignItems: 'center' }}>
              <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M8 8V1.5A6.5 6.5 0 0 1 14.2 10Z" fill="currentColor" /></svg></button>}
          </div>}

          <button onClick={() => this.setState({ moreOpen: true })} title="More sports experiences" aria-label="More sports experiences" style={{ ...iconBtn, fontSize: '19px', fontWeight: 700 }}>+</button>
          <button onClick={() => this.setState({ helpOpen: true })} title="How to read this" aria-label="Help" style={{ ...iconBtn, fontSize: '17px', fontWeight: 800 }}>?</button>
          <button onClick={() => this.toggleFullscreen()} title="Fullscreen" aria-label="Fullscreen" style={iconBtn}>⛶</button>

          {/* the card films, at the right end: Matches · Teams · Scorers · Keepers · Coaches */}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '9px' }}>
            {/* the match-card film: one card per match (leagues with match cards so far: MATCH_LEAGUES) */}
            {((v.overview && v.ovKind !== 'uefa') || (!v.overview && MATCH_LEAGUES.includes(this.state.league))) && <a href={`matches.html?lg=${v.overview ? 'ALL' : this.state.league}#1`} title={v.overview ? 'Match cards — every match of the five leagues from the last 7 days, latest first' : `${(LEAGUES.find(l => l.id === this.state.league) || { name: 'League' }).name} match cards — one card per match, line-ups to shots`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 11px 5px 8px', border: '1px solid #15181d', borderRadius: '8px', background: 'linear-gradient(180deg,#2a2f37,#15181d)', color: '#fff', fontSize: '12px', fontWeight: 800, cursor: 'pointer', lineHeight: 1, textDecoration: 'none', whiteSpace: 'nowrap', boxShadow: '0 1px 3px rgba(21,24,29,.35)' }}>
              <svg width="11" height="14" viewBox="0 0 18 24" aria-hidden><rect x="1" y="1" width="16" height="22" rx="1.5" fill="none" stroke="#fff" strokeWidth="1.8" /><path d="M1 12h16" stroke="#fff" strokeWidth="1.6" /><circle cx="9" cy="12" r="2.6" fill="none" stroke="#fff" strokeWidth="1.6" /></svg>
              Matches</a>}
            {/* the team-card film: one card per club, in table order (domestic leagues only) */}
            {((v.overview && v.ovKind !== 'uefa') || (!v.overview && !isUefa(this.state.league))) && <a href={v.overview ? 'teams.html?lg=ALL#1' : `teams.html?lg=${this.state.league}#1`} title={v.overview ? 'Team cards — all five leagues in one film, ranked by points per game' : `${(LEAGUES.find(l => l.id === this.state.league) || { name: 'League' }).name} team cards — one card per club`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 11px 5px 8px', border: '1px solid #0a7a35', borderRadius: '8px', background: 'linear-gradient(180deg,#14a04c,#0B8A3D)', color: '#fff', fontSize: '12px', fontWeight: 800, cursor: 'pointer', lineHeight: 1, textDecoration: 'none', whiteSpace: 'nowrap', boxShadow: '0 1px 3px rgba(11,138,61,.35)' }}>
              <svg width="13" height="14" viewBox="0 0 24 26" aria-hidden><path d="M12 1.5l9 3.2v7.1c0 6-3.9 10.5-9 12.7C6.9 22.3 3 17.8 3 11.8V4.7z" fill="#fff" /><path d="M12 5.2l5.6 2v4.6c0 3.9-2.4 6.9-5.6 8.4z" fill="#0B8A3D" /></svg>
              Teams</a>}
            {/* the top-scorers card film (top-5 domestic leagues only) */}
            {((v.overview && v.ovKind !== 'uefa') || (!v.overview && !isUefa(this.state.league))) && <a href={v.overview ? 'scorers.html#1' : `scorers.html?lg=${this.state.league}#1`} title={v.overview ? 'Top scorers across the five leagues — one card per player' : `${(LEAGUES.find(l => l.id === this.state.league) || { name: 'League' }).name} top scorers — one card per player`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 11px 5px 8px', border: '1px solid #D9A900', borderRadius: '8px', background: 'linear-gradient(180deg,#FFD84D,#F4C400)', color: '#2b2200', fontSize: '12px', fontWeight: 800, cursor: 'pointer', lineHeight: 1, textDecoration: 'none', whiteSpace: 'nowrap', boxShadow: '0 1px 3px rgba(180,130,0,.35)' }}>
              {/* a football: the gold Scorers button (Golden Boot colour) leads into the card film */}
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="10" fill="#fff" stroke="currentColor" strokeWidth="2" /><path d="M12 7.5l4.3 3.1-1.6 5h-5.4l-1.6-5z" fill="currentColor" /><path d="M12 7.5V2.5M16.3 10.6l4.6-1.6M14.7 15.6l2.9 4M9.3 15.6l-2.9 4M7.7 10.6L3.1 9" stroke="currentColor" strokeWidth="1.6" /></svg>
              Scorers</a>}
            {/* the goalkeeper card film (top-5 domestic leagues only) */}
            {((v.overview && v.ovKind !== 'uefa') || (!v.overview && !isUefa(this.state.league))) && <a href={v.overview ? 'keepers.html#1' : `keepers.html?lg=${this.state.league}#1`} title={v.overview ? 'Goalkeepers across the five leagues — one card per keeper, ranked by saves' : `${(LEAGUES.find(l => l.id === this.state.league) || { name: 'League' }).name} goalkeepers — one card per keeper`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 11px 5px 8px', border: '1px solid #1d4fd8', borderRadius: '8px', background: 'linear-gradient(180deg,#3b82f6,#2563eb)', color: '#fff', fontSize: '12px', fontWeight: 800, cursor: 'pointer', lineHeight: 1, textDecoration: 'none', whiteSpace: 'nowrap', boxShadow: '0 1px 3px rgba(37,99,235,.35)' }}>
              <svg width="15" height="12" viewBox="0 0 26 20" aria-hidden><path d="M2 19V2h22v17" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" /><circle cx="9" cy="11" r="3" fill="#fff" /></svg>
              Keepers</a>}
            {((v.overview && v.ovKind !== 'uefa') || (!v.overview && !isUefa(this.state.league))) && <a href={v.overview ? 'coaches.html#1' : `coaches.html?lg=${this.state.league}#1`} title={v.overview ? 'Coaches across the five leagues — one card per coach, ranked by points per game' : `${(LEAGUES.find(l => l.id === this.state.league) || { name: 'League' }).name} coaches — one card per coach, ranked by points per game`} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 11px 5px 8px', border: '1px solid #6d28d9', borderRadius: '8px', background: 'linear-gradient(180deg,#8b5cf6,#7c3aed)', color: '#fff', fontSize: '12px', fontWeight: 800, cursor: 'pointer', lineHeight: 1, textDecoration: 'none', whiteSpace: 'nowrap', boxShadow: '0 1px 3px rgba(124,58,237,.35)' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden><circle cx="9" cy="14" r="6.2" fill="none" stroke="#fff" strokeWidth="2.4" /><path d="M9 7.8h12.5v5.2H14" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" /><circle cx="9" cy="14" r="2" fill="#fff" /></svg>
              Coaches</a>}
          </div>
        </div>

        {!v.overview && v.loading && <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'center', justifyContent: 'center', color: '#9298a1', fontSize: '14px' }}>
          {v.noData
            ? <><div style={{ fontSize: '15px', fontWeight: 700, color: '#5c616b' }}>No data yet for {v.leagueName} · {v.seasonLabel}</div><div>Drop the JSON in ~/Downloads and re-run the generator.</div></>
            : <div>Loading {v.leagueName}…</div>}
        </div>}

        {/* ---------- chart ---------- */}
        <div ref={this.chartRef} style={{ position: 'relative', flex: '1 1 0', minHeight: 0, overflow: 'auto', padding: '6px 8px 14px' }}>
          {v.overview ? this.renderOverview(v) : v.poly ? this.renderPoly(v) : v.barcode ? this.renderBarcode(v, crestWatermark) : v.layout === 'rows' ? (
            <div style={css(v.rowsWrapStyle)}>
              {/* qualification bands — light zone backdrop BEHIND the rank rows (matches the towers view) */}
              {(v.zoneBands || []).map((b: any, i: number) => (
                <div key={'rb' + i} style={{ position: 'absolute', left: 0, right: 0, zIndex: 0, pointerEvents: 'none', top: `${b.start * (v.rowH + v.rowGap)}px`, height: `${b.count * (v.rowH + v.rowGap) - v.rowGap}px`, background: b.bg }} />
              ))}
              {v.teamsSorted.map((t: any) => (
                <div key={t.abbr} data-team={t.abbr} style={css(t.rowStyle)}>
                  <div style={css(t.droppedStyle)}>{t.dropped.map((c: any) => <Cell key={c.key} c={c} />)}</div>
                  <div style={css(t.labelStyle)} onClick={t.onLabel} title={t.labelTitle}>
                    <img src={`logos/${t.crest}.png`} alt="" aria-hidden onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} style={crestWatermark} />
                    {v.uefa ? (
                      /* UEFA: one line — rank · team · points · W-D-L (compact so 36 rows fit) */
                      <>
                        <span style={{ ...css(t.rankStyle), position: 'relative', zIndex: 1, fontSize: '11px' }}>{t.rank}</span>
                        {t.flag && <span style={{ ...css(t.flagStyle), position: 'relative', zIndex: 1 }}>{t.flag}</span>}
                        <span style={{ ...css(t.teamStyle), position: 'relative', zIndex: 1, fontSize: '11.5px' }}>{t.abbr}</span>
                        <span style={{ ...css(t.ptsStyle), position: 'relative', zIndex: 1, marginLeft: 'auto', fontSize: '10px' }}>{String(t.ptsStr).replace(' pts', '')}<span style={{ opacity: .7, fontSize: '.8em' }}>p</span></span>
                        <span style={{ ...css(t.wdlStyle), position: 'relative', zIndex: 1, fontSize: '9px' }}>{t.wdlStr}</span>
                        <span style={{ ...css(t.gdStyle), position: 'relative', zIndex: 1 }}>{t.gdStr}</span>
                      </>
                    ) : (
                      /* DOMESTIC: rank strip | [pts · team] / [W-D-L · GD] */
                      this.domBoxBody(t)
                    )}
                  </div>
                  <div style={css(t.wonStyle)}>{t.won.map((c: any) => <Cell key={c.key} c={c} />)}</div>
                </div>
              ))}
            </div>
          ) : (
            <>
            {/* zone labels — sticky strip pinned to the top of the viewport, aligned to each band */}
            <div style={{ position: 'sticky', top: 0, height: 0, zIndex: 6, pointerEvents: 'none' }}>
              {(v.zoneBands || []).filter((b: any) => b.label).map((b: any, i: number) => (
                <div key={'lb' + i} style={{ position: 'absolute', top: '4px', left: `${b.start * (v.colW + v.colGap)}px`, width: `${b.count * (v.colW + v.colGap) - v.colGap}px`, textAlign: 'center', fontSize: '9.5px', fontWeight: 800, letterSpacing: '.4px', textTransform: 'uppercase', color: b.color, lineHeight: 1.1, textShadow: '0 0 3px #F5F6F4, 0 0 3px #F5F6F4, 0 1px 2px #F5F6F4' }}>{b.label}</div>
              ))}
            </div>
            <div style={css(v.colsWrapStyle)}>
              {/* qualification bands — light zone backdrop BEHIND the columns */}
              {(v.zoneBands || []).map((b: any, i: number) => (
                <div key={'bg' + i} style={{ position: 'absolute', top: 0, bottom: 0, zIndex: 0, pointerEvents: 'none', left: `${b.start * (v.colW + v.colGap)}px`, width: `${b.count * (v.colW + v.colGap) - v.colGap}px`, background: b.bg }} />
              ))}
              {v.teamsSorted.map((t: any) => (
                <div key={t.abbr} data-team={t.abbr} style={css(t.colStyle)}>
                  <div style={css(t.aboveStyle)}>{t.above.map((c: any) => <Cell key={c.key} c={c} />)}</div>
                  <div style={css(t.labelStyle)} onClick={t.onLabel} title={t.labelTitle}>
                    <img src={`logos/${t.crest}.png`} alt="" aria-hidden onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} style={crestWatermark} />
                    {v.uefa ? (
                      /* UEFA: 4 stacked lines: rank · team · points · W-D-L */
                      <>
                        <span style={{ ...css(t.rankStyle), position: 'relative', zIndex: 1, textAlign: 'center', width: '100%' }}>{t.rank}</span>
                        {t.flag && <span style={{ ...css(t.flagStyle), position: 'relative', zIndex: 1, textAlign: 'center', width: '100%' }}>{t.flag}</span>}
                        <span style={{ ...css(t.teamStyle), position: 'relative', zIndex: 1, textAlign: 'center', width: '100%' }}>{t.abbr}</span>
                        <span style={{ ...css(t.ptsStyle), position: 'relative', zIndex: 1, textAlign: 'center', width: '100%' }}>{t.ptsStr}</span>
                        <span style={{ ...css(t.wdlStyle), position: 'relative', zIndex: 1, textAlign: 'center', width: '100%' }}>{t.wdlStr}</span>
                      </>
                    ) : (
                      /* DOMESTIC (original): 2 rows — [rank · team] / [W-D-L · pts] */
                      <>
                        <div style={css(t.lblRowStyle)}>
                          <span style={css(t.rankStyle)}>{t.rank}</span>
                          <span style={css(t.teamStyle)}>{t.abbr}</span>
                        </div>
                        <div style={css(t.lblRowStyle)}>
                          <span style={css(t.wdlStyle)}>{t.wdlStr}</span>
                          <span style={css(t.gdStyle)}>{t.gdStr}</span>
                          <span style={css(t.ptsStyle)}>{t.ptsStr}</span>
                        </div>
                      </>
                    )}
                  </div>
                  <div style={css(t.belowStyle)}>{t.below.map((c: any) => <Cell key={c.key} c={c} />)}</div>
                </div>
              ))}
            </div>
            </>
          )}

          {/* ---------- match-detail modal ---------- */}
          {v.pop && (
            <div onClick={() => this.closePop()} style={{ position: 'fixed', inset: 0, background: 'rgba(16,18,22,.42)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
              <div onClick={mStop} style={{ width: 'min(440px,94vw)', background: '#fff', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 24px 60px rgba(16,18,22,.32)' }}>
                <div style={css(v.popAccentStyle)} />
                <div style={{ padding: '16px 18px 18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '.5px', textTransform: 'uppercase', color: '#9298a1' }}>{v.popWeek}</span>
                    <span style={{ ...v.popResStyleObj, fontSize: '11px', fontWeight: 800, borderRadius: '6px', padding: '3px 9px' }}>{v.popResBadge}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                    <div style={{ flex: 1, textAlign: 'center' }}>
                      <div style={{ height: '42px', margin: '0 auto 6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <img src={`logos/${v.popHomeCode}.png`} alt="" onError={(e: any) => { e.currentTarget.style.display = 'none'; const s = e.currentTarget.nextElementSibling; if (s) s.style.display = 'block' }} style={{ maxWidth: '42px', maxHeight: '42px', objectFit: 'contain' }} />
                        <div style={{ display: 'none', width: '34px', height: '34px', borderRadius: '9px', background: v.popHomeColor }} />
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 800, color: '#15181d' }}>{v.popHomeName}</div>
                      <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#9298a1', textTransform: 'uppercase', letterSpacing: '.4px' }}>Home</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '30px', fontWeight: 900, color: '#15181d', fontVariantNumeric: 'tabular-nums' }}>
                      <span style={v.popHomeDim}>{v.popScoreA}</span><span style={{ color: '#C7CBD1', fontSize: '20px' }}>–</span><span style={v.popAwayDim}>{v.popScoreB}</span>
                    </div>
                    <div style={{ flex: 1, textAlign: 'center' }}>
                      <div style={{ height: '42px', margin: '0 auto 6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <img src={`logos/${v.popAwayCode}.png`} alt="" onError={(e: any) => { e.currentTarget.style.display = 'none'; const s = e.currentTarget.nextElementSibling; if (s) s.style.display = 'block' }} style={{ maxWidth: '42px', maxHeight: '42px', objectFit: 'contain' }} />
                        <div style={{ display: 'none', width: '34px', height: '34px', borderRadius: '9px', background: v.popAwayColor }} />
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: 800, color: '#15181d' }}>{v.popAwayName}</div>
                      <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#9298a1', textTransform: 'uppercase', letterSpacing: '.4px' }}>Away</div>
                    </div>
                  </div>
                  {v.popChips.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'center', marginTop: '16px' }}>
                      {v.popChips.map((c: any, i: number) => <span key={i} style={{ fontSize: '11px', fontWeight: 600, color: '#5c616b', background: '#F1F2F4', borderRadius: '7px', padding: '5px 10px' }}>{c.v}</span>)}
                    </div>
                  )}
                  {v.popHighlights.length > 0 && (
                    <div style={{ marginTop: '16px' }}>
                      {/* one clickable thumbnail per available language — both cuts shown side by side */}
                      <div style={{ display: 'flex', gap: '8px' }}>
                        {v.popHighlights.map((h: any, i: number) => (
                          <a key={h.lang || i} href={`https://www.youtube.com/watch?v=${h.id}`} target="_blank" rel="noopener noreferrer" title={`Watch highlights — ${h.label}`} style={{ flex: '1 1 0', minWidth: 0, display: 'block', textDecoration: 'none', borderRadius: '12px', overflow: 'hidden', border: `1px solid ${i === 0 ? '#FF0033' : '#E7E9EC'}` }}>
                            <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', background: '#000' }}>
                              <img src={`https://i.ytimg.com/vi/${h.id}/hqdefault.jpg`} alt={`${h.label} highlights`} onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.background = '#15181d' }} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                              <span style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: '48px', height: '34px', borderRadius: '9px', background: 'rgba(0,0,0,.62)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <span style={{ width: 0, height: 0, borderStyle: 'solid', borderWidth: '7px 0 7px 13px', borderColor: 'transparent transparent transparent #fff', marginLeft: '3px' }} />
                              </span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', padding: '6px 8px', fontSize: '11px', fontWeight: 800, background: '#fff', color: i === 0 ? '#FF0033' : '#3a3f47' }}>
                              <span>{h.flag}</span>{h.label}
                            </div>
                          </a>
                        ))}
                      </div>
                      {v.popHighlights.length > 1 && <div style={{ marginTop: '6px', fontSize: '10px', color: '#9298a1', textAlign: 'center' }}>Versions are region‑locked — open the one available where you are.</div>}
                    </div>
                  )}
                  {v.popCard && (
                    <a href={v.popCard} title="The full match card: line-ups, goals, every shot, the flow of the match" style={{ marginTop: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '11px 14px', borderRadius: '10px', background: '#15181d', color: '#fff', fontSize: '13px', fontWeight: 800, textDecoration: 'none', letterSpacing: '.01em' }}>
                      Find out more · open the match card <span aria-hidden style={{ fontSize: '15px', lineHeight: 1 }}>→</span>
                    </a>
                  )}
                  {v.popIsSim && <div style={{ marginTop: '12px', fontSize: '10.5px', color: '#B0B4BC', textAlign: 'center' }}>Simulated scoreline — 2026/27 not yet played.</div>}
                </div>
              </div>
            </div>
          )}

          {/* ---------- club modal ---------- */}
          {v.tm && (
            <div onClick={() => this.closeTeam()} style={{ position: 'fixed', inset: 0, background: 'rgba(16,18,22,.42)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
              <div onClick={mStop} style={{ position: 'relative', width: `min(${(v.tm.rows.length > 20 ? 736 : 430) + Math.max(300, Math.min(560, v.tm.totalMd * 13))}px, 96vw)`, maxHeight: '86vh', display: 'flex', flexDirection: 'column', background: '#fff', borderRadius: '16px', overflow: 'visible', boxShadow: '0 24px 60px rgba(16,18,22,.32)' }}>
                {/* prev / next club (league-table order) */}
                <button onClick={() => this.stepTeam(-1)} title="Previous club (←)" aria-label="Previous club" style={{ position: 'absolute', left: '-19px', top: '50%', transform: 'translateY(-50%)', zIndex: 10, width: '38px', height: '38px', borderRadius: '50%', border: '1px solid #E4E7EB', background: '#fff', color: '#15181d', fontSize: '18px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 14px rgba(16,18,22,.22)', lineHeight: 1, paddingBottom: '2px' }}>‹</button>
                <button onClick={() => this.stepTeam(1)} title="Next club (→)" aria-label="Next club" style={{ position: 'absolute', right: '-19px', top: '50%', transform: 'translateY(-50%)', zIndex: 10, width: '38px', height: '38px', borderRadius: '50%', border: '1px solid #E4E7EB', background: '#fff', color: '#15181d', fontSize: '18px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 14px rgba(16,18,22,.22)', lineHeight: 1, paddingBottom: '2px' }}>›</button>
                <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '86vh', borderRadius: '16px', overflow: 'hidden' }}>
                <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: '14px', ...v.tm.headStyleObj }}>
                  <a href={v.tm.cardHref || undefined} title={v.tm.cardHref ? `${v.tm.name} · team card` : undefined} style={{ flex: '0 0 auto', display: 'flex', cursor: v.tm.cardHref ? 'pointer' : 'default' }}><img src={`logos/${v.tm.crest}.png`} alt="" aria-hidden onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} style={{ width: '46px', height: '46px', objectFit: 'contain', filter: 'drop-shadow(0 1px 3px rgba(0,0,0,.35))' }} /></a>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '9px' }}>
                      {v.tm.cardHref ? <a className="tmname" href={v.tm.cardHref} title={`${v.tm.name} · team card`} style={{ fontSize: '19px', fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'inherit', textDecoration: 'none' }}>{v.tm.name}</a>
                        : <span style={{ fontSize: '19px', fontWeight: 900, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.tm.name}</span>}
                      <span style={{ fontSize: '12px', fontWeight: 700, opacity: .82, whiteSpace: 'nowrap' }}>{v.tm.zoneName}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '12px', marginTop: '8px', fontSize: '12px', fontWeight: 700, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span style={{ opacity: .85 }}>{v.tm.rec}</span>
                      <span style={{ opacity: .85 }}>{v.tm.goals}</span>
                      {/* longest W / D / L runs of the season */}
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ opacity: .6, fontWeight: 800, fontSize: '10px', textTransform: 'uppercase', letterSpacing: '.4px' }}>Max streaks</span>
                        <span>{v.tm.streak.W}<span style={{ opacity: .6 }}>W</span></span><span style={{ opacity: .4 }}>·</span>
                        <span>{v.tm.streak.D}<span style={{ opacity: .6 }}>D</span></span><span style={{ opacity: .4 }}>·</span>
                        <span>{v.tm.streak.L}<span style={{ opacity: .6 }}>L</span></span>
                      </span>
                    </div>
                  </div>
                  {/* prominent rank + points on the right, then the way to the club's team card */}
                  <div style={{ flex: '0 0 auto', display: 'flex', alignItems: 'center', gap: '16px', paddingLeft: '8px' }}>
                    <div style={{ textAlign: 'right', lineHeight: 1 }}>
                      <div style={{ fontSize: '32px', fontWeight: 900, letterSpacing: '-.5px' }}>{v.tm.rankOrd}</div>
                      <div style={{ fontSize: '9.5px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.6px', opacity: .68, marginTop: '4px' }}>Position</div>
                    </div>
                    <div style={{ width: '1px', height: '40px', background: 'currentColor', opacity: .22 }} />
                    <div style={{ textAlign: 'right', lineHeight: 1 }}>
                      <div style={{ fontSize: '32px', fontWeight: 900, letterSpacing: '-.5px' }}>{v.tm.Pts}</div>
                      <div style={{ fontSize: '9.5px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.6px', opacity: .68, marginTop: '4px' }}>Points</div>
                    </div>
                    {v.tm.cardHref && <a href={v.tm.cardHref} title={`${v.tm.name} · the team card: squad, tactics, goals, rivals`} style={{ marginLeft: '6px', display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '9px 13px', borderRadius: '10px', background: 'rgba(255,255,255,.96)', color: '#15181d', fontSize: '12.5px', fontWeight: 800, textDecoration: 'none', whiteSpace: 'nowrap', boxShadow: '0 2px 8px rgba(0,0,0,.18)' }}>Team card <span aria-hidden style={{ fontSize: '15px', lineHeight: 1 }}>→</span></a>}
                  </div>
                </div>
                <div style={{ display: 'flex', minHeight: 0, overflow: 'hidden' }}>
                {(() => {
                  // 34/38-match seasons → split the fixture list into two half-season columns
                  // (1st half | 2nd half) so all rows fit vertically without scrolling.
                  const rows = v.tm.rows
                  const twoCol = rows.length > 20
                  const half = Math.ceil(rows.length / 2)
                  const cols = twoCol ? [rows.slice(0, half), rows.slice(half)] : [rows]
                  // reserve a fixed highlights column (sized to the most languages any row has) only when
                  // this team actually has clips, so score/rank/result align and no-clip rows leave it empty
                  const maxHL = Math.max(0, ...rows.map((r: any) => r.highlights.length))
                  const pillSz = twoCol ? 20 : 23
                  const hlSlotW = maxHL > 0 ? maxHL * pillSz + (maxHL - 1) * 4 : 0
                  return (
                    <div style={{ flex: '0 0 auto', display: 'flex', minWidth: 0 }}>
                      {cols.map((colRows: any[], ci: number) => (
                        <div key={ci} style={{ flex: `0 0 ${twoCol ? 360 : 430}px`, maxWidth: twoCol ? '36vw' : '54vw', minWidth: 0, padding: twoCol ? (ci > 0 ? '4px 8px 10px 18px' : '4px 18px 10px 8px') : '4px 8px 10px', overflowY: 'auto', borderLeft: (twoCol && ci > 0) ? '2px solid #C4CAD2' : 'none' }}>
                          {colRows.map((row: any) => this.renderFixtureRow(row, twoCol, hlSlotW))}
                        </div>
                      ))}
                    </div>
                  )
                })()}
                {/* always show the chart — empty (season not started) still shows the zone bands + axes */}
                <div style={{ flex: '1 1 auto', borderLeft: '1px solid #EDEFF2', padding: '12px 12px 14px', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <div style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '.5px', textTransform: 'uppercase', color: '#9298a1', marginBottom: '8px' }}>Position by matchday</div>
                  <div ref={this.setRankChartRef} style={{ flex: 1, minHeight: 0, position: 'relative' }}>
                    {this.renderRankChart(v.tm)}
                  </div>
                </div>
                </div>
                </div>
              </div>
            </div>
          )}

          {/* ---------- help ---------- */}
          {this.state.statsOpen && v.overview && v.ovKind !== 'uefa' && this.renderStats(v)}
          {v.helpOpen && (
            <div onClick={() => this.setState({ helpOpen: false })} style={{ position: 'fixed', inset: 0, background: 'rgba(16,18,22,.42)', zIndex: 95, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
              <div onClick={mStop} style={{ width: 'min(440px,94vw)', maxHeight: '86vh', overflow: 'auto', background: '#fff', borderRadius: '16px', boxShadow: '0 24px 60px rgba(16,18,22,.32)', padding: '20px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <span style={{ fontSize: '17px', fontWeight: 900, color: '#15181d' }}>How to read the tower</span>
                  <button onClick={() => this.setState({ helpOpen: false })} aria-label="Close" style={{ border: 'none', background: '#F1F2F4', borderRadius: '8px', width: '28px', height: '28px', fontSize: '15px', cursor: 'pointer', color: '#5c616b' }}>✕</button>
                </div>
                <div style={{ fontSize: '13px', lineHeight: 1.55, color: '#3a3f47', display: 'flex', flexDirection: 'column', gap: '9px' }}>
                  <div>Each team is a <b>bar sized by its points</b>. From the team's baseline, <b>points won</b> grow one way (wins, then draws) and <b>points dropped</b> the other (losses, plus the draws again).</div>
                  <div>Every cell is <b>one match, coloured by the opponent</b>. Wins &amp; won‑side ties sit on a <b>light opponent tint</b>; losses are <b>outlined on white</b> (the reverse side).</div>
                  <div>A <b>draw is deliberately shown twice</b> — once above the baseline and once below. It's the honest picture of a tie: <b>+1 point earned</b> (better than a loss), but also <b>2 points dropped</b> versus the win it could have been. Showing both sides is the whole idea — the tower isn't just where you stand, it's <b>the points you gathered and the points you let slip</b>. That's why the negatives are drawn at all: a team can sit on the same total from very different seasons, and only the down‑side reveals how many wins turned into draws or losses along the way.</div>
                  <div>Drag the <b>matchday slider</b> (or <kbd style={{ background: '#F1F2F4', borderRadius: '4px', padding: '1px 5px', fontFamily: 'inherit', fontWeight: 700 }}>‹</kbd> <kbd style={{ background: '#F1F2F4', borderRadius: '4px', padding: '1px 5px', fontFamily: 'inherit', fontWeight: 700 }}>›</kbd>) to move through the season — it stops at the <b>last played matchday</b>.</div>
                  <div>Switch <b>league &amp; season</b> with the dropdowns, flip <b>vertical towers / landscape rows</b> with ⊤ / ⊢, and go <b>fullscreen</b> with ⛶.</div>
                  <div><b>▥ Season barcode</b> (the five leagues): every club's season as a strip of cells, one per matchday — <b style={{ color: '#177a41' }}>won</b> (darker by 2+ goals), <b style={{ color: '#b58a06' }}>draw</b>, <b style={{ color: '#7d838c' }}>0-0</b>, <b style={{ color: '#b3323a' }}>lost</b> (darker by 2+), pale grey still to play — rows in standings order. Columns line up, so a postponed game shows as a hole. Click a cell for the match.</div>
                  <div><b>◔ Everyone vs everyone</b> (the five leagues): the league as a polygon — clubs on the corners in standings order, each a win / draw / loss pie sized by its points; every match is a line between the two clubs, each half coloured by the result for the club it starts from, thicker for a bigger margin; first and second legs are two parallel lines, matches still to play a faint dashed one. Beside it, one club's season: first half on the left, second half on the right. Point at a club on the polygon to show its season (it stays when you move away; the leader to start); hover a match in a column to keep only that pairing, click it for the match.</div>
                  <div><b>Keyboard:</b> <kbd style={{ background: '#F1F2F4', borderRadius: '4px', padding: '1px 5px', fontFamily: 'inherit', fontWeight: 700 }}>←</kbd> <kbd style={{ background: '#F1F2F4', borderRadius: '4px', padding: '1px 5px', fontFamily: 'inherit', fontWeight: 700 }}>→</kbd> change league, <kbd style={{ background: '#F1F2F4', borderRadius: '4px', padding: '1px 5px', fontFamily: 'inherit', fontWeight: 700 }}>↑</kbd> <kbd style={{ background: '#F1F2F4', borderRadius: '4px', padding: '1px 5px', fontFamily: 'inherit', fontWeight: 700 }}>↓</kbd> step the matchday.</div>
                  <div><b>Click a match</b> for the scoreline &amp; details, or a <b>team's label</b> for its full record.</div>
                  <p className="agwas-rel"><a href="https://dataviz.aguywithascarf.com/releases/#football" target="_blank" rel="noopener">Release notes</a> <a className="agwas-ver" data-agwas-ver="football" href="https://dataviz.aguywithascarf.com/releases/#football" target="_blank" rel="noopener"></a></p>
                </div>
              </div>
            </div>
          )}

          {/* ---------- credits modal ---------- */}
          {v.moreOpen && (
            <div onClick={() => this.setState({ moreOpen: false })} style={{ position: 'fixed', inset: 0, background: 'rgba(16,18,22,.42)', zIndex: 96, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
              <div onClick={mStop} style={{ width: 'min(360px,94vw)', maxHeight: '86vh', overflow: 'auto', background: '#fff', borderRadius: '16px', boxShadow: '0 24px 60px rgba(16,18,22,.32)', padding: '18px 20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <span style={{ fontSize: '15px', fontWeight: 900, color: '#15181d' }}>More sports experiences</span>
                  <button onClick={() => this.setState({ moreOpen: false })} aria-label="Close" style={{ border: 'none', background: '#F1F2F4', borderRadius: '8px', width: '28px', height: '28px', fontSize: '15px', cursor: 'pointer', color: '#5c616b' }}>✕</button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {OTHER_APPS.map(a => (
                    <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 8px', borderRadius: '9px', textDecoration: 'none', color: 'inherit' }}>
                      <span style={{ flex: '0 0 auto', width: '9px', height: '9px', borderRadius: '50%', background: a.acc }} />
                      <span style={{ display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 }}>
                        <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#15181d' }}>{a.name}</span>
                        <span style={{ fontSize: '11px', color: '#9298a1', fontWeight: 600 }}>{a.kicker}</span>
                      </span>
                      <span style={{ marginLeft: 'auto', color: '#B0B4BC', fontSize: '14px', fontWeight: 700 }}>↗</span>
                    </a>
                  ))}
                </div>
                <div style={{ marginTop: '12px', paddingTop: '11px', borderTop: '1px solid #EDEFF2', fontSize: '12px', color: '#9298a1', fontWeight: 600 }}>
                  <a href="https://dataviz.aguywithascarf.com/" target="_blank" rel="noopener noreferrer" style={{ color: '#0B8A3D', fontWeight: 700, textDecoration: 'none' }}>See them all →</a>
                </div>
              </div>
            </div>
          )}
          {v.creditsOpen && (
            <div onClick={() => this.setState({ creditsOpen: false })} style={{ position: 'fixed', inset: 0, background: 'rgba(16,18,22,.42)', zIndex: 96, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
              <div onClick={mStop} style={{ width: 'min(460px,94vw)', maxHeight: '86vh', overflow: 'auto', background: '#fff', borderRadius: '16px', boxShadow: '0 24px 60px rgba(16,18,22,.32)', padding: '20px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <span style={{ fontSize: '17px', fontWeight: 900, color: '#15181d' }}>Credits &amp; how it's built</span>
                  <button onClick={() => this.setState({ creditsOpen: false })} aria-label="Close" style={{ border: 'none', background: '#F1F2F4', borderRadius: '8px', width: '28px', height: '28px', fontSize: '15px', cursor: 'pointer', color: '#5c616b' }}>✕</button>
                </div>
                <div style={{ fontSize: '13px', lineHeight: 1.6, color: '#3a3f47', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div>Made with passion by <a href="https://aguywithascarf.com/" style={{ color: '#0B8A3D', fontWeight: 700, textDecoration: 'none' }}>A Guy With A Scarf</a> — <a href="https://www.linkedin.com/in/carlodemarchis" target="_blank" rel="noopener noreferrer" style={{ color: '#0B8A3D', fontWeight: 700, textDecoration: 'none' }}>Carlo De Marchis</a>.</div>
                  <div><b>The idea.</b> A league table tells you <i>where</i> a team stands. This tower tells you <i>how it got there</i>. It gives the <b>W‑D‑L shape of a season more prominence than the usual views</b> — every match is a coloured block, wins and won‑side draws stacking up, losses and dropped draws pulling down — so two teams on the same points can look completely different.</div>
                  <div><b>Why draws sit on both sides.</b> A tie is <b>+1 point earned</b> yet <b>2 points let slip</b>, so it's drawn above <i>and</i> below the baseline — the honest cost of a result that's neither win nor loss.</div>
                  <div><b>Data.</b> Final scores for all five leagues come from{' '}
                    <a href="https://www.football-data.org" target="_blank" rel="noopener noreferrer" style={{ color: '#0B8A3D', fontWeight: 700, textDecoration: 'none' }}>football-data.org</a>, refreshed automatically as matches finish. Club crests via TheSportsDB. The 2026/27 season shows only matches already played.</div>
                  <div><b>Built with</b> React, TypeScript &amp; Vite — a single hand‑drawn view, no charting library.</div>
                </div>
              </div>
            </div>
          )}

          {/* ---------- credit ---------- */}
          <div style={{ position: 'fixed', ...(v.layout === 'towers' && !v.overview ? { left: '14px' } : { right: '14px' }), bottom: '9px', zIndex: 30, fontSize: '10px', fontWeight: 600, color: '#9298a1', letterSpacing: '.2px' }}>
            Produced with passion by{' '}
            <a href="https://aguywithascarf.com/" style={{ color: '#0B8A3D', fontWeight: 700, textDecoration: 'none' }}>A Guy With A Scarf</a>
            {' · '}
            <a href="https://www.linkedin.com/in/carlodemarchis" target="_blank" rel="noopener noreferrer" style={{ color: '#0B8A3D', fontWeight: 700, textDecoration: 'none' }}>Carlo De Marchis</a>
            {' · '}
            <button onClick={() => this.setState({ creditsOpen: true })} style={{ border: 'none', background: 'none', padding: 0, font: 'inherit', color: '#9298a1', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '2px', cursor: 'pointer' }}>Credits</button>
            <a className="agwas-ver" data-agwas-ver="football" href="https://dataviz.aguywithascarf.com/releases/#football" target="_blank" rel="noopener"></a>
          </div>
        </div>
      </div>
    )
  }

  // ---- the big layout computation -------------------------------------------
  renderVals(): Dict {
    const S = this.state, T = this.activeTeams()
    const isReal = this.seasonIsReal()
    const colorMode = this.props.colorMode === 'opponent' ? 'opponent' : 'result'
    const lossReverse = this.props.lossReverse !== false
    const pendCeiling = this.props.pendingMode !== 'stack'
    const orientProp = this.props.orientation || 'auto'
    const showScore = this.props.scoreLabels !== false
    const zonesOn = S.groupBy === 'zones'
    // The barcode is domestic-only (a UEFA league phase is 8 games — nothing to read in a strip); on a
    // UEFA comp it falls back to rows. Geometry below is computed as for rows either way.
    const barcode = S.layout === 'barcode' && !isUefa(S.league)
    const layout = S.layout === 'barcode' ? 'rows' : S.layout
    const tw = S.throughWeek == null ? 0 : S.throughWeek
    const orient = orientProp === 'towers' ? 'v' : orientProp === 'rows' ? 'h' : ((S.cw || 1280) < 820 ? 'h' : 'v')

    const mx = this.maxW()
    const smax = this.scrubMax()   // scrubber ceiling — stops at the last played matchday on the live season
    const leagueName = S.overview ? (S.ovKind === 'uefa' ? '3 UEFA cups' : 'All 5 leagues') : (LEAGUES.find(x => x.id === S.league) || LEAGUES[0]).name
    const base: Dict = {
      helpOpen: S.helpOpen,
      creditsOpen: S.creditsOpen,
      moreOpen: S.moreOpen,
      overview: S.overview, ovKind: S.ovKind, ovData: S.ovData, ovMode: S.ovMode,
      playLabel: S.playing ? '❘❘' : '▶',
      stepBackDisabled: tw <= 0, stepFwdDisabled: tw >= smax, sliderMax: mx, scrubMax: smax,   // bar spans the FULL season; navigation is capped at the last played matchday
      throughWeek: tw, weekLabel: tw === 0 ? 'Pre-season' : (tw >= mx ? 'Full season' : ('Through MD ' + tw)),
      resultMode: colorMode !== 'opponent', oppMode: colorMode === 'opponent', zonesOn,
      leagueName, leagueOpen: S.leagueOpen,
      onToggleLeague: () => this.setState(s => ({ leagueOpen: !s.leagueOpen, seasonOpen: false })),
      overviewDomActive: S.overview && S.ovKind === 'domestic', onOverview: () => this.enterOverview('domestic'),
      overviewUefaActive: S.overview && S.ovKind === 'uefa', onOverviewUefa: () => this.enterOverview('uefa'),
      leagueList: LEAGUES.map(x => ({ id: x.id, name: x.name, country: x.country, uefa: !!x.uefa, active: !S.overview && x.id === S.league, has: SEASONS.some(s => !!SCHED_MODS[`./data/schedule-${x.id}-${s.id}.js`]), onClick: () => this.pickLeague(x.id) })),
      seasonLabel: (SEASONS.find(x => x.id === S.season) || SEASONS[0]).label,
      seasonTag: isReal ? 'Real' : 'Simulated', seasonOpen: S.seasonOpen,
      onToggleSeason: () => this.setState(s => ({ seasonOpen: !s.seasonOpen, leagueOpen: false })),
      seasonList: SEASONS.map(x => ({ id: x.id, label: x.label, tag: x.real ? 'Completed' : 'In progress', active: x.id === S.season, has: Object.keys(SCHED_MODS).some(k => k.endsWith(`-${x.id}.js`)), onClick: () => this.pickSeason(x.id) })),
    }
    if (!T) return { ...base, loading: true, teamsSorted: [], layout, colsWrapStyle: '', rowsWrapStyle: '', playedStr: '', leaderAbbr: '', leaderPts: '', pop: null, tm: null, noData: !!S.seasons }

    // per-club aggregation
    const list = Object.keys(T).map(code => {
      const t = T[code]
      const wins: any[] = [], draws: any[] = [], losses: any[] = [], pend: any[] = []
      let GF = 0, GA = 0
      for (const g of t.games) {
        if (g.w > tw) { pend.push(g); continue }
        const r = this.getRes(code, g.id); if (!r) { pend.push(g); continue }
        GF += r.gf; GA += r.ga
        if (r.res === 'W') wins.push(g); else if (r.res === 'D') draws.push(g); else losses.push(g)
      }
      const W = wins.length, D = draws.length, L = losses.length, played = W + D + L
      return { t, code, wins, draws, losses, pend, W, D, L, GF, GA, GD: GF - GA, Pts: W * 3 + D, played }
    })
    const rankBy = S.rankBy
    list.sort((x, y) => {
      if (rankBy === 'gd') { if (y.GD !== x.GD) return y.GD - x.GD; if (y.Pts !== x.Pts) return y.Pts - x.Pts }
      else { if (y.Pts !== x.Pts) return y.Pts - x.Pts; if (y.GD !== x.GD) return y.GD - x.GD }
      if (y.GF !== x.GF) return y.GF - x.GF
      return x.code < y.code ? -1 : 1
    })
    // Prefer the OFFICIAL table for this matchday — positions are the API's answer, not ours.
    const offOrder = rankBy !== 'gd' ? this.officialOrder(S.throughWeek || 0) : null
    if (offOrder) {
      const ix = (c: string) => { const i = offOrder.indexOf(c); return i < 0 ? 999 : i }
      list.sort((x, y) => ix(x.code) - ix(y.code))
    }
    // Fallback only (no official table for this matchday, e.g. pre-season or the UEFA cups):
    // Serie A & La Liga break ties by HEAD-TO-HEAD first (mini-league among the tied teams:
    // h2h points → h2h GD → h2h GF), then overall GD/GF. (PL/Bundesliga/Ligue 1 use overall GD — done above.)
    else if ((S.league === 'ITA' || S.league === 'ESP') && rankBy !== 'gd') {
      for (let i = 0; i < list.length;) {
        let j = i; while (j < list.length && list[j].Pts === list[i].Pts) j++
        if (j - i > 1) {
          const group = list.slice(i, j), codes = new Set(group.map(e => e.code))
          const h: Dict = {}
          for (const e of group) {
            const s = { pts: 0, gd: 0, gf: 0 }
            for (const g of e.t.games) {
              if (!codes.has(g.opp)) continue
              const r = this.getRes(e.code, g.id); if (!r) continue
              s.pts += r.gf > r.ga ? 3 : r.gf === r.ga ? 1 : 0; s.gd += r.gf - r.ga; s.gf += r.gf
            }
            h[e.code] = s
          }
          group.sort((x, y) => (h[y.code].pts - h[x.code].pts) || (h[y.code].gd - h[x.code].gd) || (h[y.code].gf - h[x.code].gf) || (y.GD - x.GD) || (y.GF - x.GF) || (x.code < y.code ? -1 : 1))
          for (let k = 0; k < group.length; k++) list[i + k] = group[k]
        }
        i = j
      }
    }

    // SEASON BARCODE — one row per club in standings order, one cell per MATCHDAY. Every club plays
    // exactly once per matchday in all five leagues, so column N is matchday N for everyone: the grid
    // reads down a column as well as along a row, and a postponed game is a visible hole. Ordered by
    // matchday rather than kick-off date on purpose — the schedule's kick-off times are placeholders
    // for matchdays not yet confirmed, but the matchday a fixture belongs to never moves.
    const bcN = barcode ? this.maxW() : 0
    const bcRows = !barcode ? [] : list.map(e => {
      const byW: Dict = {}; for (const g of e.t.games) byW[g.w] = g
      const cells = []
      for (let w = 1; w <= bcN; w++) {
        const g = byW[w]; if (!g) { cells.push({ key: e.code + '-w' + w, cls: 'none', title: `MD${w}` }); continue }
        const r = this.getRes(e.code, g.id)
        const opp = g.opp, where = g.ha === 'H' ? 'v' : '@'
        cells.push({
          key: e.code + '-' + g.id, cls: r ? res6(r.gf, r.ga) : 'P', opp, away: g.ha === 'A', score: r ? `${r.gf}-${r.ga}` : '',
          title: r ? `MD${w} · ${e.code} ${where} ${opp} · ${r.gf}-${r.ga}` : `MD${w} · ${e.code} ${where} ${opp} · to play`,
          onClick: () => this.openPop(e.code, g.id),
        })
      }
      return { abbr: e.code, cells }
    })

    // EVERYONE VS EVERYONE — clubs in standings order, every fixture once (home side), played up to the matchday
    const poly = S.layout === 'poly' && !isUefa(S.league)
    const polyTeams = poly ? list.map(e => ({ n: e.t.name, pts: e.Pts, code: e.code, logo: `logos/${logoFile(S.league, e.code)}.png` })) : []
    const polyMs: Dict[] = []
    if (poly) {
      const ix: Dict = {}; list.forEach((e, i) => { ix[e.code] = i })
      for (const e of list) for (const g of e.t.games) if (g.ha === 'H' && ix[g.opp] != null) {
        const r = g.w <= tw ? this.getRes(e.code, g.id) : null
        polyMs.push(r ? { i: ix[e.code], j: ix[g.opp], md: g.w, gi: r.gf, gj: r.ga } : { i: ix[e.code], j: ix[g.opp], md: g.w })
      }
    }

    // Fixed cell sizes — the tower no longer squeezes to fit; it grows as tall as the games
    // need and the canvas scrolls. Win and loss are 3× the height of a draw (per request).
    const chartW = S.cw || 1200
    const liveH = this.chartRef.current ? Math.round(this.chartRef.current.clientHeight - 20) : 0
    const chartH = liveH > 40 ? liveH : (S.ch || 600)
    const nTeams = T ? Object.keys(T).length : 20   // 20/18 domestic, 36 for the UEFA league phase
    const uefa = isUefa(S.league)   // UEFA league phase (36 clubs) uses the compact fit-format; domestic keeps the original
    const labelH = uefa ? 54 : 46   // UEFA: 4 stacked lines; domestic: 2 rows
    const colW = uefa
      ? Math.max(28, Math.min(82, (chartW - 2) / nTeams - 1))   // 36 teams fit the width (tight 1px gap)
      : Math.max(46, Math.min(82, (chartW - 6) / nTeams - 2))   // domestic — original wider columns
    // HORIZONTAL view (teams ranked left→right): fixed, legible cell sizes — 1× tie box at a
    // minimum legible height, 2× and 3× scaled from it. The canvas scrolls vertically if needed.
    const DRAWH = uefa ? 15 : 10    // 1× tie; UEFA 15 → 45px win box fits 3 stacked lines, domestic 10 (original)
    const DECH = DRAWH * 3          // 3× win / loss / pending
    const PENDH = DECH
    const DLOSTH = DRAWH * 2        // 2× tie shown in the loss tower
    let maxBelow = DECH; for (const e of list) { const px = e.L * DECH + e.D * DLOSTH; if (px > maxBelow) maxBelow = px }
    const belowH = maxBelow + 2
    this._droppedW = belowH   // rows mode overwrites this below
    const rowH = uefa
      ? Math.max(14, Math.min(50, (chartH - 6 - (nTeams - 1) * 2) / nTeams))   // 36 rows fit the height (2px inter-row gap accounted for)
      : Math.max(22, Math.min(50, (chartH - 40) / nTeams))                     // domestic — original taller rows
    const rowLabelW = uefa ? 154 : 104   // UEFA one-line box: worst case measured at a full league phase is 2-digit rank + flag + FOUR-letter code (PAOK/FCSB) + 2-digit pts + W-D-L + signed GD = 141px. Domestic 2-row box: 15px rank strip + [2-digit pts + 3-letter code] over [2-digit W-D-L + signed GD], measured on a completed season
    // Landscape px-per-point — widen the boxes to use the horizontal space (win/loss = 3u, drawn-won
    // = 1u, drawn-lost = 2u stays intact). Sized so the widest WON side fills the room right of the box.
    const wonUnits = Math.max(24, ...list.map((e: any) => e.W * 3 + e.D))
    const ROW_U = uefa ? Math.max(16, Math.min(30, (chartW - rowLabelW - 12) / wonUnits)) : 16   // domestic: fixed 16px/point (original)
    const WLW = 3 * ROW_U                             // win / loss box (3×)
    const TIE1 = ROW_U                                // tie box = 16 (1×), stacked into 4 rows
    const TIE2 = 2 * ROW_U                            // tie shown below (points dropped) = 32 (2×)
    // "to play" boxes carry no points → size them so a full fixture row (pre-season) fits the width.
    const pendW = Math.max(20, Math.min(WLW, (chartW - rowLabelW - 24) / mx))
    let maxDropPx = WLW; for (const e of list) { const px = e.L * WLW + e.D * TIE2; if (px > maxDropPx) maxDropPx = px }
    const rowsDroppedW = maxDropPx + 2
    if (layout === 'rows') this._droppedW = rowsDroppedW

    // Upcoming games line up by MATCHDAY across clubs: each matchday gets a fixed slot, and the slots start where the
    // longest points bar ends (points bar = Pts units long in both views). A game in hand (an earlier matchday the rest
    // have already played) sits straight after the club's own points, before the aligned slots.
    const PU = layout === 'rows' ? ROW_U : DRAWH, PS = layout === 'rows' ? pendW : PENDH
    // The first aligned slot = the matchday in progress: the latest one with at least half its games played (its
    // missing games stay in the aligned slots), or the next one with a game still to play. Older postponed games are in hand.
    const mdTot: Record<number, number> = {}, mdPl: Record<number, number> = {}
    for (const e of list) {
      for (const g of [...e.wins, ...e.draws, ...e.losses]) { mdPl[g.w] = (mdPl[g.w] || 0) + 1; mdTot[g.w] = (mdTot[g.w] || 0) + 1 }
      for (const g of e.pend) mdTot[g.w] = (mdTot[g.w] || 0) + 1
    }
    const curW = Math.max(0, ...Object.keys(mdPl).map(Number).filter(w => mdPl[w] * 2 >= mdTot[w]))
    const pendWs = list.flatMap((e: any) => e.pend.map((g: any) => g.w)).filter((w: number) => w >= curW)
    const anchorW = pendWs.length ? Math.min(...pendWs) : 0
    const leadPx = (e: any) => e.Pts * PU + e.pend.filter((g: any) => g.w < anchorW).length * PS
    const slot0 = Math.max(0, ...list.map(leadPx))
    // a club's upcoming games in matchday order, with spacers ({ gap: px }) so matchday N lands in the same slot for everyone
    const pendSeq = (e: any): any[] => {
      const ps = [...e.pend].sort((a: any, b: any) => a.w - b.w), out: any[] = ps.filter((g: any) => g.w < anchorW)
      let next = anchorW, gap = slot0 - leadPx(e)
      for (const g of ps) { if (g.w < anchorW) continue; gap += (g.w - next) * PS; if (gap > 0.5) out.push({ gap }); gap = 0; out.push(g); next = g.w + 1 }
      return out
    }

    // today's local date (YYYY-MM-DD) — an unplayed fixture kicking off today gets a gentle pulsing inner ring
    const now = new Date()
    const TODAY = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const mkCell = (e: any, g: any, type: string): Dict => {
      const t = e.t
      const r = this.getRes(t.abbr, g.id); const arrow = g.ha === 'A' ? '→' : ''   // away = small right arrow (was @)
      // an upcoming match happening TODAY (any league) → subtle blink so it stands out
      const todayCss = (type === 'pend' && typeof g.et === 'string' && g.et.slice(0, 10) === TODAY) ? 'animation:todayPulse 1.4s ease-in-out infinite;' : ''
      const oppPrim = (T[g.opp] && T[g.opp].primary) || '#8A8F98'
      // Every box carries the OPPONENT's colour. Wins fill it; losses (below the line) use the
      // reverse — white with the opponent colour as outline + text. A green/red/amber left stripe
      // marks win/loss/draw; upcoming games are a faint outline.
      let bg: string, color: string, border: string, chipBg = '', chipText = ''
      if (type === 'pend') { bg = '#ffffff'; color = this.mix(oppPrim, '#ffffff', 0.15); border = '1px solid ' + this.mix(oppPrim, '#ffffff', 0.6) }
      // the points side (wins and the won-side tie) filled with the CLUB's own colour, so each club's points read as
      // one solid bar in its colour (a tie too — its smaller box tells it apart); the opponent stays on its colour chip
      else if (type === 'draw') { const own = t.primary || '#8A8F98'; bg = own; color = this.contrast(own); border = '1.5px solid ' + own; chipBg = oppPrim; chipText = this.contrast(oppPrim) }
      else if (type === 'loss' || type === 'drawlost') { bg = '#ffffff'; color = this.ink(oppPrim); border = '1.5px solid ' + oppPrim }   // reverse (below the line) — stays white
      else { const own = t.primary || '#8A8F98'; bg = own; color = this.contrast(own); border = '1.5px solid ' + own; chipBg = oppPrim; chipText = this.contrast(oppPrim) }   // win — solid club colour, the opponent on its colour chip

      const h = type === 'draw' ? DRAWH : type === 'drawlost' ? DLOSTH : type === 'pend' ? PENDH : DECH
      const fs = uefa ? (type === 'draw' ? 8 : Math.max(9, Math.min(12, h * 0.30))) : (type === 'draw' ? 7 : Math.max(8.5, Math.min(11, h * 0.42)))
      // one line: "TOR: 2-1" (home) / "@JUV: 3-1" (away); pending shows the opponent only.
      let sA = '', sMid = '', sB = '', sAStyle = '', sBStyle = ''
      if (r && type !== 'pend') {
        sA = String(r.gf); sB = String(r.ga); sMid = '-'
        const win = r.gf > r.ga, lose = r.gf < r.ga
        sAStyle = win ? 'font-weight:800;' : ''; sBStyle = lose ? 'font-weight:800;' : ''
      }
      const hasScore = sA !== ''
      const oppLab = arrow + g.opp + (hasScore ? ':' : '')   // opponent shown on every box, draws included
      // No margin between boxes: with box-sizing:border-box and win=3×draw, the stack height is
      // then exactly proportional to points (5W and 4W+3D — both 15 pts — reach the same height).
      const fade = type === 'drawlost' ? 'opacity:.55;' : ''   // tied-as-dropped boxes sit back a bit
      const resTxt = r ? (` · ${r.res} ${r.gf}-${r.ga}`) : ' · to play'
      const title = `MD ${g.w} · ${g.ha === 'A' ? '@ ' : 'vs '}${g.oppFull}${resTxt}`
      if (layout === 'rows') {
        const w = type === 'draw' ? TIE1 : type === 'drawlost' ? TIE2 : type === 'pend' ? pendW : WLW
        if (!uefa) {
          // DOMESTIC (original): two stacked lines — opponent on top, score below ("TOR" / "2-0")
          const oppTxt = arrow + g.opp
          const scoreTxt = (r && type !== 'pend') ? `${r.gf}-${r.ga}` : ''
          const vTie = type === 'draw' && !!r          // won-side tie → arrow / 3 letters stacked / score
          const tieRows = type === 'drawlost' && !!r   // dropped tie → 4 stacked rows
          const pendRows = type === 'pend'             // unplayed → matchday / opponent / arrow
          const fs2 = vTie ? Math.max(6, Math.min(w * 0.62, (rowH - 2) / 5.4))
            : tieRows ? Math.max(5, Math.min(w / 3.2, (rowH - 3) / 4.2))
            : Math.max(5, Math.min(11, w / 3.2))
          const align = pendRows ? 'flex-start' : 'center'
          const rstyle = `flex:0 0 ${w}px;width:${w}px;min-width:${w}px;height:${rowH}px;background:${bg};color:${color};border:${border};${fade}${todayCss}display:flex;flex-direction:column;align-items:center;justify-content:${align};overflow:hidden;cursor:pointer;font-size:${fs2}px;font-weight:700;line-height:1.05;letter-spacing:-.3px;padding:1px 0;`
          return { key: t.abbr + '-' + g.id, twoLine: true, vTie, tieRows, pendRows, chip: !!chipBg, chipBg, chipText, mdNum: String(g.w), arrowTxt: arrow, oppCode: g.opp, oppLetters: g.opp.split(''), oppTxt, scoreTxt, gf: r ? String(r.gf) : '', ga: r ? String(r.ga) : '', style: rstyle, title, onClick: () => this.openPop(t.abbr, g.id) }
        }
        // UEFA (36 clubs): ALL content on ONE horizontal line so all rows fit vertically without clipping.
        // drawn-won box is only 1 unit wide → shrink the font so the 3-letter code fits inside it
        const fs2 = type === 'draw'
          ? Math.max(5, Math.min(8, Math.min((rowH - 2) * 0.72, w * 0.30)))
          : Math.max(6, Math.min(11, Math.min((rowH - 2) * 0.72, w * 0.44)))
        const rstyle = `flex:0 0 ${w}px;width:${w}px;min-width:${w}px;height:${rowH}px;background:${bg};color:${color};border:${border};${fade}${todayCss}display:flex;flex-direction:row;align-items:center;justify-content:center;gap:2px;overflow:hidden;cursor:pointer;font-size:${fs2}px;font-weight:700;line-height:1;letter-spacing:-.2px;padding:0 2px;`
        return { key: t.abbr + '-' + g.id, oppLab, arrowTxt: (type === 'draw' ? '' : arrow), oppCode: g.opp, sA, sMid, sB, sAStyle, sBStyle, chip: !!chipBg, chipBg, chipText, hideScore: type === 'draw' || type === 'pend', style: rstyle, title, onClick: () => this.openPop(t.abbr, g.id) }
      }
      if (type === 'pend') {
        if (!uefa) {
          // DOMESTIC (original): two lines — matchday number (dim) over the opponent
          const pfs = Math.max(6.5, Math.min(9, h * 0.4))
          const pstyle = `width:100%;height:${h}px;min-height:${h}px;margin:0;background:${bg};color:${color};border:${border};${todayCss}display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.02;overflow:hidden;cursor:pointer;font-size:${pfs}px;font-weight:700;padding:0 2px;`
          return { key: t.abbr + '-' + g.id, towerPend: true, domPend: true, mdNum: String(g.w), oppCode: arrow + g.opp, style: pstyle, title, onClick: () => this.openPop(t.abbr, g.id) }
        }
        // UEFA towers upcoming game → 3 lines: opponent · matchday · home/away (mirrors a played box)
        const pfs = Math.max(8, Math.min(11, h * 0.24))
        const pstyle = `width:100%;height:${h}px;min-height:${h}px;margin:0;background:${bg};color:${color};border:${border};${todayCss}display:flex;flex-direction:column;align-items:center;justify-content:flex-start;line-height:1.05;overflow:hidden;cursor:pointer;font-size:${pfs}px;font-weight:700;padding:1px 2px 0;`
        return { key: t.abbr + '-' + g.id, towerPend: true, mdNum: 'MD' + g.w, oppCode: g.opp, arrowTxt: arrow, style: pstyle, title, onClick: () => this.openPop(t.abbr, g.id) }
      }
      if (!uefa) {
        // DOMESTIC towers (original): one horizontal line — "TOR: 2-1" (home) / "→JUV: 3-1" (away)
        const style = `width:100%;height:${h}px;min-height:${h}px;margin:0;border-radius:0;background:${bg};color:${color};border:${border};${fade}display:flex;flex-direction:row;align-items:center;justify-content:center;gap:2px;overflow:hidden;cursor:pointer;font-size:${fs}px;line-height:1;padding:0 3px;`
        return { key: t.abbr + '-' + g.id, oppLab, arrowTxt: arrow, oppCode: g.opp, sA, sMid, sB, sAStyle, sBStyle, chip: !!chipBg, chipBg, chipText, style, title, onClick: () => this.openPop(t.abbr, g.id) }
      }
      // UEFA towers (columns): tall boxes stack 3 lines — opponent · score · home/away — so columns can be
      // narrow enough to fit all 36 teams; the short 1× draw box stays one line.
      const tall = h >= 28
      const style = `width:100%;height:${h}px;min-height:${h}px;margin:0;border-radius:0;background:${bg};color:${color};border:${border};${fade}display:flex;flex-direction:${tall ? 'column' : 'row'};align-items:center;justify-content:${tall ? 'flex-start' : 'center'};gap:0;overflow:hidden;cursor:pointer;font-size:${fs}px;line-height:1.05;padding:1px 2px 0;`
      return { key: t.abbr + '-' + g.id, tower3: tall, hideScore: type === 'draw', oppLab, arrowTxt: arrow, oppCode: g.opp, sA, sMid, sB, sAStyle, sBStyle, chip: !!chipBg, chipBg, chipText, style, title, onClick: () => this.openPop(t.abbr, g.id) }
    }

    const teamsSorted = list.map((e, i) => {
      const t = e.t, prim = t.primary
      const rank = i + 1
      const zf = zoneFor(S.league, nTeams)
      const z = zf(rank)
      const isZoneStart = zonesOn && i > 0 && zf(i).key !== z.key
      const wdlStr = `${e.W}-${e.D}-${e.L}`
      const ptsStr = `${e.Pts} pts`
      const gdStr = e.GD > 0 ? `+${e.GD}` : String(e.GD)   // goal difference, sign only — no label
      const labelTitle = `${t.name} · ${rank}${rank === 1 ? 'st' : rank === 2 ? 'nd' : rank === 3 ? 'rd' : 'th'} · ${e.Pts} pts · ${e.W}W-${e.D}D-${e.L}L · GD ${e.GD >= 0 ? '+' : ''}${e.GD}`
      const zoneBar = zonesOn ? z.color : prim
      // team box = SOLID club colour, 2×2: [rank · team] / [W-D-L smaller · pts], all in contrast ink
      const ink = this.contrast(prim)
      const narrowLbl = layout === 'towers' && colW < 60
      const rankStyle = `font-size:${narrowLbl ? 12 : 14}px;font-weight:900;color:${ink};line-height:1;font-variant-numeric:tabular-nums;`
      const teamStyle = `font-size:${narrowLbl ? 10 : 12}px;font-weight:900;color:${ink};letter-spacing:.2px;line-height:1;white-space:nowrap;`
      const wdlStyle = `font-size:${narrowLbl ? 6.5 : 7.5}px;font-weight:800;color:${ink};opacity:.78;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap;`
      const ptsStyle = `font-size:${narrowLbl ? 8 : 9}px;font-weight:800;color:${ink};line-height:1;white-space:nowrap;`
      // GD sits between W-D-L and points — smaller and dimmer so it reads as the secondary figure
      const gdStyle = `font-size:${narrowLbl ? 6 : 7}px;font-weight:700;color:${ink};opacity:.6;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap;`
      const lblRowStyle = `position:relative;z-index:1;display:flex;flex-direction:row;align-items:baseline;justify-content:space-between;width:100%;gap:3px;overflow:hidden;`
      // Domestic rows box: rank lives in a slim full-height strip on the left (mirroring the zone bar on
      // the right), which frees the headline slot for POINTS — the number you actually read off a table.
      const rankStripStyle = `position:relative;z-index:1;flex:0 0 15px;align-self:stretch;margin:-2px 4px -2px -5px;display:flex;align-items:center;justify-content:center;background:${this.mix(prim, '#000000', 0.30)};border-radius:3px 0 0 3px;`
      const rankNumStyle = `font-size:10px;font-weight:900;color:${ink};opacity:.92;line-height:1;font-variant-numeric:tabular-nums;`
      const lblColStyle = `position:relative;z-index:1;display:flex;flex-direction:column;justify-content:center;gap:2px;flex:1 1 auto;min-width:0;`
      const ptsBigStyle = `font-size:14px;font-weight:900;color:${ink};line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap;`
      const crest = logoFile(S.league, t.abbr)
      const flag = uefa ? (CC_FLAG[t.cc] || '') : ''
      const flagStyle = `font-size:${narrowLbl ? 9 : 10}px;line-height:1;flex:0 0 auto;`
      const base: Dict = { abbr: t.abbr, rank, flag, flagStyle, wdlStr, ptsStr, ptsNum: String(e.Pts), gdStr, labelTitle, crest, onLabel: () => this.openTeam(t.abbr), rankStyle, teamStyle, wdlStyle, ptsStyle, gdStyle, lblRowStyle, rankStripStyle, rankNumStyle, lblColStyle, ptsBigStyle }

      if (layout === 'rows') {
        // LANDSCAPE: team box in the middle. RIGHT of it = points won (wins 3u nearest the box →
        // draws 1u → upcoming). LEFT of it = points dropped (draws 2u far left → losses 3u nearest).
        const wins = [...e.wins].sort((a, b) => a.w - b.w).map(g => mkCell(e, g, 'win'))
        const d1 = [...e.draws].sort((a, b) => a.w - b.w).map(g => mkCell(e, g, 'draw'))
        const pend = pendSeq(e).map((g: any, i: number) => g.gap != null ? { key: t.abbr + '-gap' + i, spacer: true, style: `flex:0 0 ${g.gap}px;width:${g.gap}px;height:${rowH}px;` } : mkCell(e, g, 'pend'))
        const won = [...wins, ...d1, ...pend]
        const d2 = [...e.draws].sort((a, b) => a.w - b.w).map(g => mkCell(e, g, 'drawlost'))
        const losses = [...e.losses].sort((a, b) => a.w - b.w).map(g => mkCell(e, g, 'loss'))
        const dropped = [...d2, ...losses]   // flex-end → losses land nearest the team box
        const rowStyle = `position:relative;z-index:1;flex:0 0 ${rowH}px;height:${rowH}px;min-height:0;display:flex;flex-direction:row;align-items:stretch;${isZoneStart ? 'margin-top:10px;' : ''}`
        const droppedStyle = `flex:0 0 ${rowsDroppedW}px;height:${rowH}px;display:flex;flex-direction:row;justify-content:flex-end;align-items:stretch;overflow:hidden;`
        // a white line between the team box and its points (both in the club colour)
        const wonStyle = `flex:0 0 auto;height:${rowH}px;display:flex;flex-direction:row;justify-content:flex-start;align-items:stretch;overflow:hidden;border-left:3px solid #fff;`
        // sticky horizontally so the team column never disappears when scrolling left/right.
        // UEFA: one row (fits 36 teams tightly); domestic: two rows (original)
        const labelStyle = uefa
          ? `position:sticky;left:2px;right:2px;z-index:5;flex:0 0 ${rowLabelW}px;height:${rowH}px;display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:4px;padding:0 5px;overflow:hidden;background:${prim};border:1px solid ${this.mix(prim, '#000000', 0.22)};border-right:3px solid ${zoneBar};border-radius:4px;box-shadow:0 0 6px rgba(20,22,28,.18);cursor:pointer;`
          : `position:sticky;left:2px;right:2px;z-index:5;flex:0 0 ${rowLabelW}px;height:${rowH}px;display:flex;flex-direction:row;align-items:stretch;justify-content:flex-start;gap:0;padding:2px 5px;overflow:hidden;background:${prim};border:1px solid ${this.mix(prim, '#000000', 0.22)};border-right:3px solid ${zoneBar};border-radius:4px;box-shadow:0 0 6px rgba(20,22,28,.18);cursor:pointer;`
        return { ...base, won, dropped, rowStyle, droppedStyle, wonStyle, labelStyle }
      }

      // TOWERS (vertical). ABOVE (bottom→top): wins 3u → draws 1u → upcoming. BELOW: losses 3u → draws 2u.
      const winC = [...e.wins].sort((a, b) => b.w - a.w).map(g => mkCell(e, g, 'win'))
      const drawUp = [...e.draws].sort((a, b) => b.w - a.w).map(g => mkCell(e, g, 'draw'))
      const pendC = pendSeq(e).reverse().map((g: any, i: number) => g.gap != null ? { key: t.abbr + '-gap' + i, spacer: true, style: `flex:0 0 ${g.gap}px;height:${g.gap}px;` } : mkCell(e, g, 'pend'))
      const above = [...pendC, ...drawUp, ...winC]
      const lossC = [...e.losses].sort((a, b) => a.w - b.w).map(g => mkCell(e, g, 'loss'))
      const drawDn = [...e.draws].sort((a, b) => a.w - b.w).map(g => mkCell(e, g, 'drawlost'))
      const below = [...lossC, ...drawDn]
      const colStyle = uefa
        ? `position:relative;z-index:1;flex:0 0 ${colW}px;width:${colW}px;min-width:0;max-width:${colW}px;display:flex;flex-direction:column;align-items:stretch;${isZoneStart ? 'margin-left:14px;' : ''}`
        : `position:relative;z-index:1;flex:0 0 ${colW}px;display:flex;flex-direction:column;align-items:stretch;${isZoneStart ? 'margin-left:14px;' : ''}`
      const aboveStyle = `display:flex;flex-direction:column;justify-content:flex-end;align-items:stretch;border-bottom:3px solid #fff;`   // the same white line over the team box
      const belowStyle = `flex:0 0 ${belowH}px;display:flex;flex-direction:column;justify-content:flex-start;align-items:stretch;padding-top:2px;`
      // sticky vertically (both edges) so the team row never disappears when scrolling up/down.
      // UEFA: tight padding for narrow columns; domestic: original padding
      const labelStyle = `position:sticky;top:2px;bottom:2px;z-index:5;margin-top:2px;height:${labelH}px;display:flex;flex-direction:column;align-items:stretch;justify-content:center;gap:${uefa ? 1 : 2}px;padding:2px ${uefa ? 1 : 5}px;overflow:hidden;background:${prim};border:1px solid ${this.mix(prim, '#000000', 0.22)};border-top:3px solid ${zoneBar};border-radius:4px;box-shadow:0 0 6px rgba(20,22,28,.18);cursor:pointer;`
      return { ...base, above, below, aboveStyle, belowStyle, colStyle, labelStyle }
    })

    const decided = list.reduce((a, e) => a + e.played, 0) / 2
    const leader = list[0]

    // qualification bands (contiguous rank groups) drawn as light backdrops behind the ranking
    const zf2 = zoneFor(S.league, nTeams)
    const zoneBands: any[] = []
    let curBand: any = null
    teamsSorted.forEach((_: any, i: number) => {
      const z = zf2(i + 1)
      if (!curBand || curBand.key !== z.key) { curBand = { key: z.key, label: z.label, color: z.color, bg: this.mix(z.color, '#ffffff', 0.90), start: i, count: 0 }; zoneBands.push(curBand) }
      curBand.count++
    })

    // match-detail modal
    const pop = S.pop
    let popWeek = '', popResBadge = '', popResStyleObj: React.CSSProperties = {}, popChips: Dict[] = []
    let popHomeColor = '#8A8F98', popAwayColor = '#8A8F98', popHomeName = '', popAwayName = '', popHomeCode = '', popAwayCode = ''
    let popScoreA = '—', popScoreB = '—', popHomeDim: React.CSSProperties = {}, popAwayDim: React.CSSProperties = {}, popAccentStyle = '', popIsSim = false
    let popHighlights: { lang: string; id: string; label: string; flag: string }[] = []
    let popCard = ''   // the full match card (matches.html) for a played, real game of a league that has them
    if (pop) {
      popHighlights = this.normHighlights(S.seasons && S.seasons[S.season].HL && S.seasons[S.season].HL[pop.id])
      const home = pop.ha === 'H' ? pop.code : pop.opp
      const away = pop.ha === 'H' ? pop.opp : pop.code
      const logoName = (c: string) => logoFile(S.league, c)
      popHomeCode = logoName(home); popAwayCode = logoName(away)
      const hp = (T[home] && T[home].primary) || '#8A8F98', ap = (T[away] && T[away].primary) || '#8A8F98'
      popHomeColor = hp; popAwayColor = ap
      popHomeName = (T[home] && T[home].name) || home; popAwayName = (T[away] && T[away].name) || away
      popWeek = `Matchday ${pop.w}`
      popAccentStyle = `height:5px;background:linear-gradient(90deg,${hp} 0%,${hp} 46%,${ap} 54%,${ap} 100%);`
      const rHome = this.getRes(home, pop.id)
      if (rHome) {
        popScoreA = String(rHome.gf); popScoreB = String(rHome.ga)
        const res = rHome.res // from home perspective
        if (res === 'W') { popAwayDim = { opacity: .4 } } else if (res === 'L') { popHomeDim = { opacity: .4 } }
        const lbl = res === 'W' ? `${home} WIN` : res === 'L' ? `${away} WIN` : 'DRAW'
        const c = res === 'D' ? ['#F2E4BC', '#7C6320'] : ['#E7F4EC', '#1F8A4C']
        popResBadge = lbl; popResStyleObj = { background: c[0], color: c[1] }
        popIsSim = !isReal && !this.activeReal()[pop.id]
        if (!popIsSim && S.season === '2026-27' && MATCH_LEAGUES.includes(S.league)) popCard = `matches.html?lg=${S.league}&md=${pop.w}&m=${pop.id}`
      } else { popResBadge = 'TO PLAY'; popResStyleObj = { background: '#EDEFF2', color: '#727781' } }
      const bits: string[] = []
      const kk = this.fmtKick(pop.et); if (kk) bits.push(kk)
      if (pop.venue) bits.push(pop.venue)
      if (pop.city && pop.city !== pop.venue) bits.push(pop.city)
      if (pop.net) bits.push(pop.net)
      popChips = bits.map(v => ({ v }))
    }

    // club modal
    let tm: Dict | null = null
    if (S.teamPop && T[S.teamPop]) {
      const code = S.teamPop, t = T[code]
      const idx = list.findIndex(e => e.code === code); const e = list[idx]; const rank = idx + 1
      const prim = t.primary, txt = this.contrast(prim)
      const crestOf = (c: string) => logoFile(S.league, c)
      const HL = (S.seasons && S.seasons[S.season].HL) || {}
      const zfRow = zoneFor(S.league, nTeams)
      const rows = t.games.slice().sort((a: any, b: any) => a.w - b.w).map((g: any) => {
        const r = this.getRes(code, g.id); const res = r ? r.res : null
        const c = res === 'W' ? ['#E7F4EC', '#1F8A4C'] : res === 'L' ? ['#FBEAE9', '#C23A2E'] : res === 'D' ? ['#F2E4BC', '#7C6320'] : ['#F1F2F4', '#9298a1']
        const rk = r ? this.rankAfterWeek(code, g.w) : null
        // rank chip tinted with the qualification/relegation zone of that position after the match
        const zc = rk != null ? zfRow(rk) : null
        // upcoming match → compact kickoff date (+ time when the league has confirmed it; "None" = TBD)
        const dm = String(g.et || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?/)
        const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
        const dateShort = dm ? `${+dm[3]} ${MON[(+dm[2]) - 1]}` : ''
        const timeShort = dm && dm[4] ? `${dm[4]}:${dm[5]}` : ''
        return {
          id: g.id, w: g.w, ha: g.ha === 'H' ? 'vs' : '→', opp: g.oppFull, oppCrest: crestOf(g.opp), highlights: this.normHighlights(HL[g.id]), rank: rk,
          rankBg: zc ? this.mix(zc.color, '#ffffff', 0.84) : '#F1F2F4', rankFg: zc ? this.ink(zc.color) : '#5c616b',
          dateShort, timeShort,
          score: r ? `${r.gf}–${r.ga}` : '—', badge: res || '·', k6: r ? res6(r.gf, r.ga) : null,
          badgeStyleObj: { color: c[1], background: c[0] } as React.CSSProperties,
          onClick: () => this.setState({ teamPop: null, pop: { code, id: g.id, w: g.w, opp: g.opp, oppFull: g.oppFull, ha: g.ha, venue: g.venue, city: g.city, net: g.net, et: g.et } }),
        }
      })
      // longest consecutive run of each result across played matchdays (in matchday order)
      const streak = { W: 0, D: 0, L: 0 }
      let curT = '', curN = 0
      for (const rw of rows) {
        const b = rw.badge
        if (b !== 'W' && b !== 'D' && b !== 'L') { curT = ''; curN = 0; continue }
        curN = b === curT ? curN + 1 : 1; curT = b
        if (curN > (streak as any)[b]) (streak as any)[b] = curN
      }
      const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`
      tm = {
        // the club's team card (the five leagues only — the UEFA cups have none)
        cardHref: isUefa(S.league) ? '' : `teams.html?lg=${S.league}&t=${code}${S.season === '2026-27' ? '' : `&season=${S.season}`}`,
        name: t.name, crest: crestOf(code), rankLine: `${ord(rank)} · ${zoneFor(S.league, nTeams)(rank).label || 'Mid-table'}`,
        rankOrd: ord(rank), zoneName: zoneFor(S.league, nTeams)(rank).label || 'Mid-table',
        Pts: e.Pts, rec: `${e.W}W · ${e.D}D · ${e.L}L`, goals: `${e.GF}:${e.GA} (${e.GD >= 0 ? '+' : ''}${e.GD})`,
        streak,
        headStyleObj: { background: `linear-gradient(135deg,${prim} 0%,${this.mix(prim, '#000000', .25)} 100%)`, color: txt } as React.CSSProperties,
        rows,
        // rank trajectory chart: position after each played matchday
        color: prim, nTeams: Object.keys(T).length, totalMd: mx,
        rankPath: rows.filter((r: any) => r.rank != null).map((r: any) => ({ md: r.w, rank: r.rank, res: r.badge, k6: r.k6 })),
        chartBands: zoneBands.map((b: any) => ({ label: b.label, color: b.color, bg: b.bg, from: b.start + 1, to: b.start + b.count })),
      }
    }

    return {
      ...base, loading: false, orient, teamsSorted, layout, uefa, zoneBands, colW, colGap: uefa ? 1 : 2, rowH, rowGap: 2,
      barcode, bcN, bcRows, viewMode: barcode ? 'barcode' : layout, rowLabelW, poly, polyTeams, polyMs, polyT: T, tw,
      // the barcode also carries an 11px matchday axis (+2px gap) above its rows; shave that off the row
      // height so the whole table fits the chart without a vertical scroll
      bcRowH: Math.max(22, Math.min(rowH, Math.floor((chartH - 13 - (nTeams - 1) * 2) / nTeams))),
      colsWrapStyle: `position:relative;display:flex;flex-direction:row;gap:${uefa ? 1 : 2}px;align-items:flex-end;min-width:100%;min-height:100%;`,
      rowsWrapStyle: `position:relative;display:flex;flex-direction:column;gap:2px;width:max-content;min-width:100%;padding-right:${chartW}px;`,
      playedStr: `${decided} / ${mx * Math.floor(list.length / 2)}`, leaderAbbr: leader.code, leaderPts: leader.Pts,
      pop, popWeek, popResBadge, popResStyleObj, popChips, popHomeColor, popAwayColor, popHomeName, popAwayName, popHomeCode, popAwayCode,
      popScoreA, popScoreB, popHomeDim, popAwayDim, popAccentStyle, popIsSim, popHighlights, popCard,
      tm,
    }
  }
}

// One tower cell, single line: "TOR: 2-1" / "@JUV: 3-1" (opponent + score), score on its own
// for very short cells, opponent only for pending fixtures.
function Cell({ c }: { c: Dict }) {
  if (c.spacer) return <div style={css(c.style)} aria-hidden />   // empty matchday slot (keeps upcoming games aligned)
  if (c.towerPend) return c.domPend ? (
    // DOMESTIC (original): matchday number (dim) over the opponent
    <div style={css(c.style)} title={c.title} onClick={c.onClick}>
      <span style={{ opacity: .5, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{c.mdNum}</span>
      <span style={{ whiteSpace: 'nowrap' }}>{c.oppCode}</span>
    </div>
  ) : (
    <div style={css(c.style)} title={c.title} onClick={c.onClick}>
      <span style={{ whiteSpace: 'nowrap', fontWeight: 800 }}>{c.oppCode}</span>
      <span style={{ opacity: .5, fontWeight: 700, fontVariantNumeric: 'tabular-nums', fontSize: '.82em' }}>{c.mdNum}</span>
      <span style={{ opacity: .75, fontWeight: 700 }}>{c.arrowTxt}</span>
    </div>
  )
  if (c.pendRows) return (
    <div style={css(c.style)} title={c.title} onClick={c.onClick}>
      <span style={{ whiteSpace: 'nowrap', opacity: .6, fontWeight: 800 }}>{c.mdNum}</span>
      <span style={{ whiteSpace: 'nowrap' }}>{c.oppCode}</span>
      <span style={{ whiteSpace: 'nowrap', opacity: .8 }}>{c.arrowTxt || ' '}</span>
    </div>
  )
  if (c.vTie) return (
    <div style={css(c.style)} title={c.title} onClick={c.onClick}>
      <span style={{ whiteSpace: 'nowrap', opacity: .8, lineHeight: 1 }}>{c.arrowTxt || ' '}</span>
      {c.oppLetters.map((ch: string, i: number) => <span key={i} style={{ fontWeight: 800, lineHeight: 1 }}>{ch}</span>)}
      <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1, marginTop: 'auto' }}>{c.scoreTxt}</span>
    </div>
  )
  if (c.tieRows) return (
    <div style={css(c.style)} title={c.title} onClick={c.onClick}>
      <span style={{ whiteSpace: 'nowrap', opacity: .8 }}>{c.arrowTxt || ' '}</span>
      {c.chip
        ? <span style={{ background: c.chipBg, color: c.chipText, borderRadius: '2px', padding: '0', whiteSpace: 'nowrap', letterSpacing: '-0.3px', width: '100%', textAlign: 'center' }}>{c.oppCode}</span>
        : <span style={{ whiteSpace: 'nowrap' }}>{c.oppCode}</span>}
      <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{c.gf}</span>
      <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{c.ga}</span>
    </div>
  )
  if (c.twoLine) {
    // win chip: opponent on the colour chip (contrast text), score in colour on white below
    const score = c.scoreTxt && <span style={{ whiteSpace: 'nowrap', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{c.scoreTxt}</span>
    return (
      <div style={css(c.style)} title={c.title} onClick={c.onClick}>
        {c.chip
          ? <><span style={{ display: 'inline-flex', alignItems: 'center', gap: '1px', maxWidth: '100%' }}>{c.arrowTxt && <span style={{ whiteSpace: 'nowrap' }}>{c.arrowTxt}</span>}<span style={{ background: c.chipBg, color: c.chipText, borderRadius: '2px', padding: '0 3px', whiteSpace: 'nowrap' }}>{c.oppCode}</span></span>{score}</>
          : <><span style={{ whiteSpace: 'nowrap' }}>{c.oppTxt}</span>{score}</>}
      </div>
    )
  }
  const score = !c.hideScore && c.sA !== '' && (
    <span style={{ display: 'inline-flex', alignItems: 'center', fontVariantNumeric: 'tabular-nums', flex: '0 0 auto' }}>
      <span style={css(c.sAStyle)}>{c.sA}</span>{c.sMid && <span style={{ opacity: .6 }}>{c.sMid}</span>}<span style={css(c.sBStyle)}>{c.sB}</span>
    </span>
  )
  // towers tall box → 3 stacked lines: opponent · score · home/away arrow
  if (c.tower3) return (
    <div style={css(c.style)} title={c.title} onClick={c.onClick}>
      {c.chip
        ? <span style={{ background: c.chipBg, color: c.chipText, borderRadius: '2px', padding: '0 3px', fontWeight: 800, whiteSpace: 'nowrap', maxWidth: '100%' }}>{c.oppCode}</span>
        : <span style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{c.oppCode}</span>}
      {score && <span style={{ fontWeight: 800 }}>{score}</span>}
      <span style={{ opacity: .75, fontWeight: 700, lineHeight: 1 }}>{c.arrowTxt}</span>
    </div>
  )
  const opp = c.oppLab !== '' && <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{c.oppLab}</span>
  return (
    <div style={css(c.style)} title={c.title} onClick={c.onClick}>
      {c.chip
        ? <><span style={{ display: 'inline-flex', alignItems: 'center', gap: '1px', maxWidth: '100%', flex: '0 0 auto' }}>{c.arrowTxt && <span style={{ whiteSpace: 'nowrap' }}>{c.arrowTxt}</span>}<span style={{ background: c.chipBg, color: c.chipText, borderRadius: '2px', padding: '0 3px', whiteSpace: 'nowrap' }}>{c.oppCode}</span></span>{score}</>
        : <>{opp}{score}</>}
    </div>
  )
}
