import { useState, useRef, useEffect } from 'react'
import { useProfile } from '../../context/ProfileContext'
import Avatar from '../../components/Avatar'
import { fetchActivities } from '../../services/activitiesApi'
import DemoBadge from '../../components/shared/DemoBadge'

// ─── Mock data ─────────────────────────────────────────────────────────────────

const ATHLETES = {
  2: { id: 2, firstName: 'Taylor', lastName: 'Rodriguez', location: 'Boulder, CO', ftp: 322 },
  3: { id: 3, firstName: 'Sarah',  lastName: 'Chen',      location: 'San Francisco, CA', ftp: 285 },
  4: { id: 4, firstName: 'Marcus', lastName: 'Webb',      location: 'Portland, OR', ftp: 347 },
  5: { id: 5, firstName: 'Emma',   lastName: 'Patel',     location: 'Denver, CO', ftp: 301 },
  6: { id: 6, firstName: 'James',  lastName: 'Okafor',    location: 'Austin, TX', ftp: 389 },
}

const INITIAL_FEED = [
  {
    id: 1,
    athleteId: 2,
    source: 'garmin',
    type: 'Ride',
    title: 'Morning Base Miles',
    postedAt: '2h ago',
    distance: 68.4,
    duration: '2:32:14',
    elevation: 842,
    avgPower: 198,
    normalizedPower: 214,
    tss: 142,
    intensityFactor: 0.66,
    avgHR: 142,
    likes: 14,
    liked: false,
    route: {
      path: 'M35,130 C55,122 78,110 100,96 C122,82 142,70 162,58 C180,48 195,40 208,36 C222,32 234,34 246,40 C258,46 266,56 274,66 C284,78 296,90 312,100 C328,110 346,116 365,118',
      startX: 35, startY: 130, endX: 365, endY: 118,
    },
    comments: [
      { id: 1, athleteId: 3, text: 'Solid Z2 block! Those canyon climbs never get easier.', postedAt: '1h ago' },
      { id: 2, athleteId: 4, text: 'Nice NP for a base ride 💪', postedAt: '45m ago' },
    ],
  },
  {
    id: 2,
    athleteId: 4,
    source: 'garmin',
    type: 'Ride',
    title: '4×8 Threshold Intervals',
    postedAt: '4h ago',
    distance: 42.1,
    duration: '1:18:33',
    elevation: 310,
    avgPower: 261,
    normalizedPower: 298,
    tss: 98,
    intensityFactor: 0.86,
    avgHR: 168,
    likes: 31,
    liked: true,
    route: {
      path: 'M25,88 C55,85 85,82 115,80 C140,79 165,79 190,79 C215,79 240,80 265,80 C290,80 315,82 340,83 C355,83 370,83 375,83',
      startX: 25, startY: 88, endX: 375, endY: 83,
    },
    comments: [
      { id: 3, athleteId: 2, text: 'That IF though 🔥 what zone 4 target?', postedAt: '3h ago' },
    ],
  },
  {
    id: 3,
    athleteId: 6,
    source: 'garmin',
    type: 'Ride',
    title: 'Tuesday Night Worlds',
    postedAt: '6h ago',
    distance: 55.2,
    duration: '1:52:07',
    elevation: 520,
    avgPower: 234,
    normalizedPower: 271,
    tss: 119,
    intensityFactor: 0.70,
    avgHR: 158,
    likes: 47,
    liked: false,
    route: {
      path: 'M200,22 C228,18 262,26 290,46 C316,64 330,88 325,112 C320,132 305,143 280,146 C255,149 228,143 207,133 C185,123 163,110 145,96 C127,82 117,65 122,48 C128,32 148,21 170,18 C183,16 194,19 200,22',
      startX: 200, startY: 22, endX: 200, endY: 22,
    },
    comments: [
      { id: 4, athleteId: 5, text: 'I got dropped on that last sprint haha', postedAt: '5h ago' },
      { id: 5, athleteId: 2, text: 'Should have been there! Next week for sure', postedAt: '4h ago' },
      { id: 6, athleteId: 6, text: 'We\'ll hold your wheel 😂', postedAt: '3h ago' },
    ],
  },
  {
    id: 4,
    athleteId: 3,
    source: 'garmin',
    type: 'Ride',
    title: 'Recovery Spin — Easy Day',
    postedAt: '1d ago',
    distance: 28.6,
    duration: '1:05:40',
    elevation: 180,
    avgPower: 134,
    normalizedPower: 141,
    tss: 40,
    intensityFactor: 0.49,
    avgHR: 118,
    likes: 8,
    liked: false,
    route: {
      path: 'M60,86 C85,84 110,83 138,83 C160,83 182,83 205,83 C228,83 250,84 272,83 C292,83 312,84 335,84 C348,84 358,84 360,84',
      startX: 60, startY: 86, endX: 360, endY: 84,
    },
    comments: [],
  },
]

// ─── Mock data: My Profile ─────────────────────────────────────────────────────


const MY_GROUPS = [
  { id: 1, name: 'Boulder Velo Club', members: 142, role: 'Member', type: 'Club', initials: 'BV', color: '#1B6FD8' },
  { id: 2, name: 'Tuesday Night Worlds', members: 38, role: 'Regular', type: 'Group Ride', initials: 'TN', color: '#E85555' },
  { id: 3, name: 'Endurance Collective', members: 67, role: 'Member', type: 'Training Group', initials: 'EC', color: '#00A87E' },
]

// ─── Ride map ──────────────────────────────────────────────────────────────────

function parsePath(d) {
  const cmds = []
  const re = /([MCLZ])([^MCLZ]*)/gi
  let m
  while ((m = re.exec(d)) !== null) {
    cmds.push({ cmd: m[1].toUpperCase(), args: m[2].trim().split(/[\s,]+/).filter(Boolean).map(Number) })
  }
  return cmds
}

function drawCmds(ctx, cmds, sx, sy) {
  ctx.beginPath()
  for (const { cmd, args: a } of cmds) {
    if      (cmd === 'M') ctx.moveTo(a[0]*sx, a[1]*sy)
    else if (cmd === 'L') ctx.lineTo(a[0]*sx, a[1]*sy)
    else if (cmd === 'C') ctx.bezierCurveTo(a[0]*sx, a[1]*sy, a[2]*sx, a[3]*sy, a[4]*sx, a[5]*sy)
    else if (cmd === 'Z') ctx.closePath()
  }
}

function RideMap({ route, elevation, distance }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !route) return
    const ctx = canvas.getContext('2d')
    const W = canvas.width, H = canvas.height
    const sx = W / 400, sy = H / 152

    // Seeded RNG so each card's map looks unique but stable
    let seed = (route.startX | 0) * 7919 + (route.startY | 0) * 6271
    const rng = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }

    // ── Base terrain ──
    const bg = ctx.createLinearGradient(0, 0, W, H)
    bg.addColorStop(0,   '#EDE8DF')
    bg.addColorStop(0.5, '#E8E2D6')
    bg.addColorStop(1,   '#EBE5DA')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // ── Terrain patches ──
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(210,220,195,0.42)' : 'rgba(228,220,208,0.32)'
      ctx.beginPath()
      ctx.ellipse(rng()*W, rng()*H, rng()*W*0.45+W*0.1, rng()*H*0.55+H*0.08, rng()*Math.PI, 0, Math.PI*2)
      ctx.fill()
    }

    // ── Parks / green areas ──
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = 'rgba(178,212,160,0.62)'
      ctx.beginPath()
      ctx.ellipse(rng()*W, rng()*H, rng()*W*0.2+W*0.06, rng()*H*0.28+H*0.06, rng()*Math.PI, 0, Math.PI*2)
      ctx.fill()
    }

    // ── Water ──
    if (rng() > 0.3) {
      ctx.fillStyle = 'rgba(168,208,228,0.75)'
      ctx.beginPath()
      ctx.ellipse(rng()*W*0.85, rng()*H*0.85, rng()*W*0.16+W*0.04, rng()*H*0.14+H*0.03, rng()*Math.PI, 0, Math.PI*2)
      ctx.fill()
    }

    // ── Building blocks ──
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(205,198,188,${0.38 + rng()*0.28})`
      const bx = rng()*(W-70), by = rng()*(H-44)
      const bw = rng()*52+12, bh = rng()*26+8
      ctx.fillRect(bx, by, bw, bh)
    }

    // ── Road network — helper ──
    const road = (x1,y1,x2,y2, cpx1,cpy1,cpx2,cpy2, casingColor, fillColor, cw, fw) => {
      ctx.lineCap = 'round'
      ctx.strokeStyle = casingColor; ctx.lineWidth = cw
      ctx.beginPath(); ctx.moveTo(x1,y1); ctx.bezierCurveTo(cpx1,cpy1,cpx2,cpy2,x2,y2); ctx.stroke()
      ctx.strokeStyle = fillColor;   ctx.lineWidth = fw
      ctx.beginPath(); ctx.moveTo(x1,y1); ctx.bezierCurveTo(cpx1,cpy1,cpx2,cpy2,x2,y2); ctx.stroke()
    }

    // Primary roads
    for (let i = 0; i < Math.floor(rng()*3)+3; i++) {
      if (rng() > 0.5) {
        const y = rng()*H, c = (rng()-.5)*H*0.12
        road(0,y, W,y, W*.33,y+c, W*.67,y-c, 'rgba(182,174,162,0.65)','#FFFFFF', 5.5, 3.5)
      } else {
        const x = rng()*W, c = (rng()-.5)*W*0.12
        road(x,0, x,H, x+c,H*.33, x-c,H*.67, 'rgba(182,174,162,0.65)','#FFFFFF', 5.5, 3.5)
      }
    }

    // Secondary streets
    for (let i = 0; i < Math.floor(rng()*6)+9; i++) {
      const x1 = rng()*W*.4, y1 = rng()*H
      const x2 = x1 + rng()*W*.65, y2 = rng()*H
      const c = (rng()-.5)*H*.08
      const mx = (x1+x2)/2, my = (y1+y2)/2
      road(x1,y1, x2,y2, mx-(x2-x1)*.15,my+c, mx+(x2-x1)*.15,my-c, 'rgba(190,183,170,0.45)','#F8F6F2', 3, 2)
    }

    // ── Route ──
    const cmds = parsePath(route.path)

    ctx.shadowColor = 'rgba(0,0,0,0.18)'
    ctx.shadowBlur  = 7
    ctx.shadowOffsetY = 1
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 8
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    drawCmds(ctx, cmds, sx, sy); ctx.stroke()
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0

    ctx.strokeStyle = '#00C896'; ctx.lineWidth = 4
    drawCmds(ctx, cmds, sx, sy); ctx.stroke()

    // ── Pins ──
    const isLoop = Math.abs(route.startX - route.endX) < 8 && Math.abs(route.startY - route.endY) < 8
    const pin = (px, py, inner) => {
      ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = 5
      ctx.beginPath(); ctx.arc(px, py, 7.5, 0, Math.PI*2)
      ctx.fillStyle = '#FFFFFF'; ctx.fill()
      ctx.shadowBlur = 0
      ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI*2)
      ctx.fillStyle = inner; ctx.fill()
    }
    pin(route.startX * sx, route.startY * sy, '#00C896')
    if (!isLoop) pin(route.endX * sx, route.endY * sy, '#0A1628')

  }, [route])

  if (!route) return null

  return (
    <div className="w-full rounded-xl overflow-hidden relative" style={{ height: 184, backgroundColor: '#EDE8DF' }}>
      <canvas ref={canvasRef} width={800} height={368}
        style={{ width: '100%', height: '100%', display: 'block' }} />
      {elevation && (
        <div className="absolute top-2.5 left-3 pointer-events-none">
          <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full"
            style={{ backgroundColor: 'rgba(255,255,255,0.88)', color: 'var(--color-text)' }}>
            ↑ {elevation}m · {distance}km
          </span>
        </div>
      )}
      <div className="absolute bottom-1.5 right-2 pointer-events-none">
        <span className="text-[9px] px-1.5 py-0.5 rounded"
          style={{ backgroundColor: 'rgba(255,255,255,0.72)', color: 'rgba(0,0,0,0.42)' }}>
          © Mapbox · © OpenStreetMap contributors
        </span>
      </div>
    </div>
  )
}

// ─── Stat cell ─────────────────────────────────────────────────────────────────

function StatCell({ label, value, unit }) {
  return (
    <div className="flex flex-col gap-0.5 py-3 px-1">
      <span className="section-title" style={{ fontSize: 9 }}>{label}</span>
      <div className="flex items-baseline gap-0.5">
        <span className="data-value font-bold" style={{ fontSize: 18, color: 'var(--color-text)' }}>{value}</span>
        {unit && <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{unit}</span>}
      </div>
    </div>
  )
}

// ─── Comment row ───────────────────────────────────────────────────────────────

function CommentRow({ comment }) {
  const athlete = ATHLETES[comment.athleteId] ?? { firstName: comment.firstName, lastName: comment.lastName }
  if (!athlete?.firstName) return null
  return (
    <div className="flex items-start gap-2.5">
      <Avatar firstName={athlete.firstName} lastName={athlete.lastName} size={28} bgColor="#0A1628" />
      <div className="flex-1 min-w-0">
        <div className="rounded-2xl px-3 py-2" style={{ backgroundColor: 'rgba(15,31,28,0.04)' }}>
          <span className="text-xs font-semibold">{athlete.firstName} {athlete.lastName}</span>
          <p className="text-xs mt-0.5" style={{ color: 'var(--color-text)' }}>{comment.text}</p>
        </div>
        <span className="text-[10px] ml-3 mt-0.5 block" style={{ color: 'var(--color-text-muted)' }}>{comment.postedAt}</span>
      </div>
    </div>
  )
}

// ─── Activity card ─────────────────────────────────────────────────────────────

function ActivityCard({ post, following, onToggleFollow, onToggleLike, onAddComment }) {
  const athlete = ATHLETES[post.athleteId]
  const [showComments, setShowComments] = useState(post.comments.length > 0)
  const [commentText, setCommentText]   = useState('')

  if (!athlete) return null

  function submitComment(e) {
    e.preventDefault()
    if (!commentText.trim()) return
    onAddComment(post.id, commentText.trim())
    setCommentText('')
  }

  return (
    <div className="card p-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 pt-4 pb-3">
        <Avatar firstName={athlete.firstName} lastName={athlete.lastName} size={40} bgColor="#0A1628" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-sm">{athlete.firstName} {athlete.lastName}</span>
          </div>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
            {athlete.location} · {post.postedAt}
          </p>
        </div>
        <button
          onClick={() => onToggleFollow(athlete.id)}
          className="text-xs font-medium px-3 py-1.5 rounded-full transition-colors shrink-0"
          style={following
            ? { backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)', border: 'var(--border)' }
            : { backgroundColor: 'var(--color-accent)', color: '#0A1628' }
          }
        >
          {following ? 'Following' : 'Follow'}
        </button>
      </div>

      {/* Title */}
      <div className="px-5 pb-3 flex items-center gap-2">
        <h3 className="font-semibold text-base">{post.title}</h3>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wide"
          style={{ backgroundColor: 'rgba(0,200,150,0.10)', color: '#00A87E' }}>
          {post.type}
        </span>
      </div>

      {/* Route map */}
      <div className="px-5 pb-3">
        <RideMap route={post.route} elevation={post.elevation} distance={post.distance} />
      </div>

      {/* Stats */}
      <div className="px-5 pb-1" style={{ borderTop: 'var(--border)', borderBottom: 'var(--border)' }}>
        <div className="grid grid-cols-6 gap-0 divide-x" style={{ '--tw-divide-opacity': 1 }}>
          <div style={{ borderRight: 'var(--border)' }}>
            <StatCell label="Distance" value={post.distance} unit="km" />
          </div>
          <div className="pl-3" style={{ borderRight: 'var(--border)' }}>
            <StatCell label="Time" value={post.duration} />
          </div>
          <div className="pl-3" style={{ borderRight: 'var(--border)' }}>
            <StatCell label="Elev" value={post.elevation} unit="m" />
          </div>
          <div className="pl-3" style={{ borderRight: 'var(--border)' }}>
            <StatCell label="Avg W" value={post.avgPower} unit="w" />
          </div>
          <div className="pl-3" style={{ borderRight: 'var(--border)' }}>
            <StatCell label="NP" value={post.normalizedPower} unit="w" />
          </div>
          <div className="pl-3">
            <StatCell label="TSS" value={post.tss} />
          </div>
        </div>
      </div>

      {/* Like / comment bar */}
      <div className="flex items-center gap-1 px-4 py-2.5">
        <button
          onClick={() => onToggleLike(post.id)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors"
          style={post.liked
            ? { backgroundColor: 'rgba(232,85,85,0.08)', color: '#E85555' }
            : { backgroundColor: 'rgba(15,31,28,0.04)', color: 'var(--color-text-muted)' }
          }
        >
          <span style={{ fontSize: 13 }}>{post.liked ? '♥' : '♡'}</span>
          {post.likes}
        </button>
        <button
          onClick={() => setShowComments(v => !v)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors"
          style={{ backgroundColor: 'rgba(15,31,28,0.04)', color: 'var(--color-text-muted)' }}
        >
          <span style={{ fontSize: 13 }}>💬</span>
          {post.comments.length}
        </button>
      </div>

      {/* Comments */}
      {showComments && (
        <div className="px-5 pb-4 pt-1 space-y-3" style={{ borderTop: 'var(--border)' }}>
          {post.comments.map(c => <CommentRow key={c.id} comment={c} />)}

          {/* Add comment */}
          <form onSubmit={submitComment} className="flex items-center gap-2 mt-1">
            <Avatar firstName="Nick" lastName="Olsen" size={28} bgColor="#0A1628" />
            <div className="flex-1 flex items-center gap-2 rounded-full px-3 py-1.5"
              style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)' }}>
              <input
                className="flex-1 text-xs outline-none bg-transparent"
                placeholder="Add a comment…"
                value={commentText}
                onChange={e => setCommentText(e.target.value)}
                style={{ color: 'var(--color-text)' }}
              />
              {commentText.trim() && (
                <button type="submit"
                  className="text-[11px] font-semibold shrink-0"
                  style={{ color: 'var(--color-accent)' }}>
                  Post
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

// ─── Suggested athlete card ────────────────────────────────────────────────────

function SuggestedAthlete({ athlete, following, onToggle }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar firstName={athlete.firstName} lastName={athlete.lastName} size={36} bgColor="#0A1628" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate">{athlete.firstName} {athlete.lastName}</p>
        <p className="text-[11px] truncate" style={{ color: 'var(--color-text-muted)' }}>{athlete.location}</p>
      </div>
      <button
        onClick={() => onToggle(athlete.id)}
        className="text-xs font-medium px-3 py-1 rounded-full transition-colors shrink-0"
        style={following
          ? { backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)', border: 'var(--border)' }
          : { backgroundColor: 'var(--color-accent)', color: '#0A1628' }
        }
      >
        {following ? 'Following' : 'Follow'}
      </button>
    </div>
  )
}

// ─── Mock data: Events ─────────────────────────────────────────────────────────

const EVENTS = [
  { id: 1, name: 'Garrett Pass Road Race', date: 'Jul 20, 2026', location: 'Boulder, CO', distance: '95 km', type: 'Road Race', category: 'Cat 1/2/3', registered: false, going: 12 },
  { id: 2, name: 'Flat Irons Classic Gran Fondo', date: 'Aug 10, 2026', location: 'Boulder, CO', distance: '130 km', type: 'Gran Fondo', category: 'All categories', registered: true, going: 84 },
  { id: 3, name: 'Boulder Criterium', date: 'Aug 24, 2026', location: 'Boulder, CO', distance: '50 min + 5 laps', type: 'Criterium', category: 'Cat 1/2/3', registered: false, going: 31 },
  { id: 4, name: 'Pikes Peak Hill Climb', date: 'Sep 6, 2026', location: 'Manitou Springs, CO', distance: '30 km', type: 'Hill Climb', category: 'Open', registered: false, going: 47 },
  { id: 5, name: 'Crusher in the Tushar', date: 'Sep 20, 2026', location: 'Beaver, UT', distance: '107 km', type: 'Gravel', category: 'Open', registered: false, going: 156 },
]

// ─── Mock data: Palmares ───────────────────────────────────────────────────────

const RACE_RESULTS = [
  { id: 1, date: 'Jun 2026', race: 'Colorado State Criterium Championships', category: 'Cat 2', result: '3rd', podium: true },
  { id: 2, date: 'May 2026', race: 'Boulder Roubaix', category: 'Cat 2', result: '1st', podium: true },
  { id: 3, date: 'Apr 2026', race: 'Morgul-Bismarck Road Race', category: 'Cat 2', result: '7th', podium: false },
  { id: 4, date: 'Oct 2025', race: 'Denver Crit', category: 'Cat 2', result: '2nd', podium: true },
  { id: 5, date: 'Aug 2025', race: 'Steamboat Gravel', category: 'Open', result: '12th', podium: false },
]

const POWER_PBS = [
  { label: '5 sec', value: '1,024 w', wkg: '13.1 w/kg' },
  { label: '1 min', value: '642 w', wkg: '8.2 w/kg' },
  { label: '5 min', value: '388 w', wkg: '4.97 w/kg' },
  { label: '20 min', value: '328 w', wkg: '4.21 w/kg' },
  { label: '60 min', value: '303 w', wkg: '3.88 w/kg' },
]

// ─── Events view ───────────────────────────────────────────────────────────────

function EventsView() {
  const [events, setEvents] = useState(EVENTS)

  function toggleRegister(id) {
    setEvents(prev => prev.map(e => e.id === id ? { ...e, registered: !e.registered } : e))
  }

  const TYPE_COLOR = {
    'Road Race': '#E85555', 'Gran Fondo': '#00A87E', 'Criterium': '#F5A623',
    'Hill Climb': '#A78BFA', 'Gravel': '#94A3B8',
  }

  return (
    <div className="max-w-4xl mx-auto px-6 py-6 space-y-3">
      {events.map(ev => {
        const color = TYPE_COLOR[ev.type] ?? '#637068'
        return (
          <div key={ev.id} className="card px-5 py-4 flex items-center gap-5">
            <div className="shrink-0 text-center" style={{ minWidth: 56 }}>
              <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--color-text-muted)' }}>
                {ev.date.split(' ')[0]}
              </div>
              <div className="data-value text-xl font-bold leading-none" style={{ color: 'var(--color-text)' }}>
                {ev.date.split(' ')[1].replace(',', '')}
              </div>
            </div>
            <div className="w-px self-stretch shrink-0" style={{ backgroundColor: 'var(--color-border)' }} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-sm font-semibold">{ev.name}</span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: `${color}14`, color }}>
                  {ev.type}
                </span>
              </div>
              <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                {ev.location} · {ev.distance} · {ev.category} · {ev.going} going
              </p>
            </div>
            <button
              onClick={() => toggleRegister(ev.id)}
              className="shrink-0 text-xs font-semibold px-4 py-2 rounded-full transition-colors"
              style={ev.registered
                ? { backgroundColor: 'rgba(0,200,150,0.10)', color: '#00A87E', border: '0.5px solid rgba(0,200,150,0.30)' }
                : { backgroundColor: 'var(--color-header)', color: '#ffffff' }
              }
            >
              {ev.registered ? 'Registered ✓' : 'Register'}
            </button>
          </div>
        )
      })}
    </div>
  )
}

// ─── My Profile view ───────────────────────────────────────────────────────────

function MyRideRow({ ride }) {
  const [open, setOpen] = useState(false)

  const dateObj = new Date(ride.dateStr + 'T12:00:00')
  const dayLabel = dateObj.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()
  const dayNum   = dateObj.getDate()

  const distKm = (parseFloat(ride.distance_mi) * 1.60934).toFixed(1)
  const elevM  = Math.round(ride.elevation_ft / 3.28084)

  // Seed the procedural map from the activity ID so each ride has a stable unique map
  const seed  = parseInt(ride.id?.slice(-6) || '100000')
  const route = { startX: (seed % 300) + 50, startY: (seed % 100) + 50 }

  return (
    <div className="border-b last:border-b-0" style={{ borderColor: 'var(--color-border)' }}>
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-4 py-3 text-left"
      >
        <div className="shrink-0 text-center" style={{ minWidth: 40 }}>
          <div className="text-[9px] uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>{dayLabel}</div>
          <div className="data-value text-base font-bold leading-tight" style={{ color: 'var(--color-text)' }}>{dayNum}</div>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate">{ride.name}</p>
          <div className="flex items-center gap-3 mt-0.5">
            <span className="data-value text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{distKm} km</span>
            <span className="data-value text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{ride.duration}</span>
            <span className="data-value text-[11px]" style={{ color: 'var(--color-text-muted)' }}>↑ {elevM} m</span>
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-4 pr-1">
          <div className="text-right">
            <div className="data-value text-sm font-bold">{ride.est_tss}<span className="text-[10px] font-normal ml-0.5">TSS</span></div>
            {ride.cadence && <div className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{ride.cadence} rpm</div>}
          </div>
          <span className="text-[11px]" style={{ color: 'var(--color-text-muted)', transform: open ? 'rotate(180deg)' : 'none', display: 'inline-block', transition: 'transform 0.15s' }}>▾</span>
        </div>
      </button>
      {open && (
        <div className="pb-3">
          <RideMap route={route} elevation={elevM} distance={distKm} />
          <div className="grid grid-cols-4 gap-0 mt-2 pt-2" style={{ borderTop: 'var(--border)' }}>
            {[
              { label: 'Duration', value: ride.duration },
              { label: 'TSS',      value: ride.est_tss },
              { label: 'Elev',     value: `${elevM} m` },
              { label: 'Cadence',  value: ride.cadence ? `${ride.cadence} rpm` : '—' },
            ].map(s => (
              <div key={s.label} className="text-center">
                <div className="text-[9px] uppercase tracking-wider mb-0.5" style={{ color: 'var(--color-text-muted)' }}>{s.label}</div>
                <div className="data-value text-sm font-bold">{s.value}</div>
              </div>
            ))}
          </div>
          {ride.desc && (
            <p className="text-xs mt-2 pt-2 leading-relaxed" style={{ borderTop: 'var(--border)', color: 'var(--color-text-muted)' }}>{ride.desc}</p>
          )}
        </div>
      )}
    </div>
  )
}

function MyProfileView({ profile, updateProfile }) {
  const wkg = (profile.ftp / profile.weight).toFixed(2)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({})
  const [myRides, setMyRides] = useState([])

  useEffect(() => {
    const today = new Date()
    const sixMonthsAgo = new Date(today)
    sixMonthsAgo.setMonth(today.getMonth() - 6)
    fetchActivities(sixMonthsAgo.toISOString().substring(0, 10), today.toISOString().substring(0, 10), profile.ftp)
      .then(data => {
        const flat = Object.entries(data.byDate || {})
          .flatMap(([dateStr, acts]) => acts.map(a => ({ ...a, dateStr })))
          .sort((a, b) => b.dateStr.localeCompare(a.dateStr))
          .slice(0, 10)
        setMyRides(flat)
      })
      .catch(() => {})
  }, [profile.ftp])

  function startEdit() {
    setDraft({
      firstName: profile.firstName,
      lastName:  profile.lastName,
      location:  profile.location,
      category:  profile.category || 'Cat 1 Road',
    })
    setEditing(true)
  }

  function saveEdit() {
    updateProfile(draft)
    setEditing(false)
  }

  const CATEGORIES = ['Cat 1 Road', 'Cat 2 Road', 'Cat 3 Road', 'Cat 4 Road', 'Cat 5 Road', 'Pro', 'Open', 'Masters 35+', 'Masters 45+', 'Masters 55+']

  return (
    <div className="max-w-4xl mx-auto px-6 py-6 space-y-5">

      {/* ── Profile hero ── */}
      <div className="card px-6 py-5">
        <div className="flex items-start gap-5">
          <Avatar firstName={editing ? draft.firstName : profile.firstName}
            lastName={editing ? draft.lastName : profile.lastName}
            avatarUrl={profile.avatarUrl} size={72} bgColor="#0A1628" />
          <div className="flex-1 min-w-0">
            {editing ? (
              <div className="space-y-3">
                {/* Name row */}
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="text-[10px] uppercase tracking-wider font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>First name</label>
                    <input
                      value={draft.firstName}
                      onChange={e => setDraft(d => ({ ...d, firstName: e.target.value }))}
                      className="w-full text-sm font-semibold rounded-lg px-3 py-1.5 outline-none"
                      style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: 'var(--color-text)' }}
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-[10px] uppercase tracking-wider font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>Last name</label>
                    <input
                      value={draft.lastName}
                      onChange={e => setDraft(d => ({ ...d, lastName: e.target.value }))}
                      className="w-full text-sm font-semibold rounded-lg px-3 py-1.5 outline-none"
                      style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: 'var(--color-text)' }}
                    />
                  </div>
                </div>
                {/* Location + Category row */}
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="text-[10px] uppercase tracking-wider font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>Location</label>
                    <input
                      value={draft.location}
                      onChange={e => setDraft(d => ({ ...d, location: e.target.value }))}
                      className="w-full text-sm rounded-lg px-3 py-1.5 outline-none"
                      style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: 'var(--color-text)' }}
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-[10px] uppercase tracking-wider font-medium block mb-1" style={{ color: 'var(--color-text-muted)' }}>Category</label>
                    <select
                      value={draft.category}
                      onChange={e => setDraft(d => ({ ...d, category: e.target.value }))}
                      className="w-full text-sm rounded-lg px-3 py-1.5 outline-none"
                      style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: 'var(--color-text)' }}
                    >
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
                {/* Actions */}
                <div className="flex items-center gap-2 pt-1">
                  <button onClick={saveEdit}
                    className="px-4 py-1.5 rounded-full text-xs font-semibold"
                    style={{ backgroundColor: 'var(--color-accent)', color: '#0A1628' }}>
                    Save
                  </button>
                  <button onClick={() => setEditing(false)}
                    className="px-4 py-1.5 rounded-full text-xs font-medium"
                    style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-xl font-semibold">{profile.firstName} {profile.lastName}</h2>
                  <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{profile.location}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs px-3 py-1 rounded-full font-semibold"
                    style={{ backgroundColor: 'var(--color-header)', color: '#ffffff' }}>
                    {profile.category || 'Cat 1 Road'}
                  </span>
                  <button onClick={startEdit}
                    className="text-xs px-3 py-1 rounded-full font-medium transition-colors"
                    style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>
                    Edit
                  </button>
                </div>
              </div>
            )}
            {/* Stats row — always visible */}
            {!editing && (
              <div className="flex items-center gap-5 mt-3 flex-wrap">
                {[
                  { label: 'FTP',       value: `${profile.ftp} w` },
                  { label: 'W/kg',      value: wkg },
                  { label: 'Weight',    value: `${profile.weight} kg` },
                  { label: 'Following', value: '3' },
                  { label: 'Followers', value: '18' },
                ].map(s => (
                  <div key={s.label}>
                    <span className="data-value text-sm font-bold">{s.value}</span>
                    <span className="text-[11px] ml-1" style={{ color: 'var(--color-text-muted)' }}>{s.label}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Two-column layout ── */}
      <div className="flex gap-5 items-start">

        {/* Left: My Rides */}
        <div className="flex-1 min-w-0 space-y-4">
          <div className="card px-5 py-4">
            <p className="section-title mb-3">My Rides</p>
            <div>
              {myRides.length === 0
                ? <p className="text-sm py-4 text-center" style={{ color: 'var(--color-text-muted)' }}>No rides yet — connect Garmin or Zwift to sync your activities.</p>
                : myRides.map(r => <MyRideRow key={r.id} ride={r} />)
              }
            </div>
          </div>

          <div className="card px-5 py-4">
            <p className="section-title mb-4">Palmares</p>
            <div className="space-y-3">
              {RACE_RESULTS.map(r => (
                <div key={r.id} className="flex items-center gap-3">
                  <div className="shrink-0 w-10 text-right">
                    <span className="data-value text-sm font-bold"
                      style={{ color: r.podium ? '#F5A623' : 'var(--color-text-muted)' }}>
                      {r.result}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{r.race}</p>
                    <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{r.date} · {r.category}</p>
                  </div>
                  {r.podium && <span className="text-sm shrink-0">🏆</span>}
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Right sidebar */}
        <div className="w-60 shrink-0 space-y-4">

          {/* Groups */}
          <div className="card px-4 py-4">
            <p className="section-title mb-3">Groups</p>
            <div className="space-y-3.5">
              {MY_GROUPS.map(g => (
                <div key={g.id} className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-xs font-bold text-white"
                    style={{ backgroundColor: g.color }}>
                    {g.initials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold truncate">{g.name}</p>
                    <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                      {g.type} · {g.members} members
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Power PBs */}
          <div className="card px-4 py-4">
            <p className="section-title mb-3">Power PBs</p>
            <div className="space-y-2.5">
              {POWER_PBS.map(pb => (
                <div key={pb.label} className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{pb.label}</span>
                  <div className="text-right">
                    <span className="data-value text-sm font-bold">{pb.value}</span>
                    <span className="text-[10px] ml-1" style={{ color: 'var(--color-text-muted)' }}>{pb.wkg}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Season stats */}
          <div className="card px-4 py-4">
            <p className="section-title mb-3">2026 Season</p>
            <div className="space-y-2">
              {[
                { label: 'Rides',     value: '48' },
                { label: 'Distance',  value: '3,842 km' },
                { label: 'TSS',       value: '9,240' },
                { label: 'Elevation', value: '52,400 m' },
                { label: 'Podiums',   value: '3' },
              ].map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{label}</span>
                  <span className="data-value text-sm font-semibold">{value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Main section ──────────────────────────────────────────────────────────────

const SOCIAL_TABS = ['My Feed', 'Events', 'My Profile']

export default function SocialSection() {
  const { profile, updateProfile } = useProfile()

  const [socialTab, setSocialTab] = useState('My Feed')
  const [feed, setFeed]           = useState(INITIAL_FEED)
  const [following, setFollowing] = useState(new Set([2, 4, 6])) // athleteIds you follow

  function toggleFollow(athleteId) {
    setFollowing(prev => {
      const next = new Set(prev)
      next.has(athleteId) ? next.delete(athleteId) : next.add(athleteId)
      return next
    })
  }

  function toggleLike(postId) {
    setFeed(prev => prev.map(p =>
      p.id !== postId ? p : { ...p, liked: !p.liked, likes: p.liked ? p.likes - 1 : p.likes + 1 }
    ))
  }

  function addComment(postId, text) {
    setFeed(prev => prev.map(p =>
      p.id !== postId ? p : {
        ...p,
        comments: [...p.comments, {
          id: Date.now(),
          athleteId: 'me',
          firstName: profile.firstName,
          lastName: profile.lastName,
          text,
          postedAt: 'just now',
        }],
      }
    ))
  }

  const suggestedAthletes = Object.values(ATHLETES).filter(a => !following.has(a.id))

  return (
    <div style={{ backgroundColor: 'var(--color-bg)', minHeight: '100%' }}>
      {/* Sub-nav */}
      <div style={{ borderBottom: 'var(--border)', backgroundColor: 'var(--color-surface)' }}>
        <div className="max-w-4xl mx-auto px-6">
          <div className="flex items-center gap-1 pt-2">
            {SOCIAL_TABS.map(tab => (
              <button key={tab}
                onClick={() => setSocialTab(tab)}
                className="tab-pill px-4 py-2 text-sm"
                style={socialTab === tab ? { color: 'var(--color-accent)', borderBottom: '2px solid var(--color-accent)', borderRadius: 0, backgroundColor: 'transparent', fontWeight: 600 } : {}}
              >{tab}</button>
            ))}
            <span className="ml-auto"><DemoBadge /></span>
          </div>
        </div>
      </div>

      {/* Events */}
      {socialTab === 'Events' && <EventsView />}

      {/* My Profile */}
      {socialTab === 'My Profile' && <MyProfileView profile={profile} updateProfile={updateProfile} />}

      {/* Feed */}
      {socialTab === 'My Feed' && (
      <div className="max-w-4xl mx-auto px-6 py-6 flex gap-6 items-start">

        {/* ── Feed ── */}
        <div className="flex-1 min-w-0 space-y-4">

          {/* Post your ride CTA */}
          <div className="card p-0 overflow-hidden">
            {/* Compose row */}
            <div className="px-5 py-4 flex items-center gap-3" style={{ borderBottom: 'var(--border)' }}>
              <Avatar
                firstName={profile.firstName} lastName={profile.lastName}
                avatarUrl={profile.avatarUrl} size={40} bgColor="#0A1628"
              />
              <div className="flex-1 rounded-full px-4 py-2.5 cursor-pointer text-sm select-none"
                style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: 'var(--color-text-muted)' }}>
                Share a ride or thought…
              </div>
            </div>
            {/* Garmin sync row */}
            <div className="flex items-center gap-3 px-5 py-3.5" style={{ backgroundColor: 'rgba(26,111,216,0.04)' }}>
              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-lg"
                style={{ backgroundColor: 'rgba(26,111,216,0.12)' }}>
                ⌚
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">Garmin Connect</p>
                <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                  Sync your latest activity to share with followers
                </p>
              </div>
              <button
                className="text-xs font-semibold px-4 py-2 rounded-full shrink-0 transition-opacity hover:opacity-85"
                style={{ backgroundColor: '#1B6FD8', color: '#fff' }}>
                Sync now
              </button>
            </div>
          </div>

          {/* Activity cards */}
          {feed.map(post => (
            <ActivityCard
              key={post.id}
              post={post}
              following={following.has(post.athleteId)}
              onToggleFollow={toggleFollow}
              onToggleLike={toggleLike}
              onAddComment={addComment}
            />
          ))}
        </div>

        {/* ── Sidebar ── */}
        <div className="w-64 shrink-0 space-y-4">

          {/* Your stats this week */}
          <div className="card px-4 py-4">
            <p className="section-title mb-3">Your week</p>
            <div className="space-y-2.5">
              {[
                { label: 'Rides',    value: '3' },
                { label: 'Distance', value: '142 km' },
                { label: 'TSS',      value: '318' },
                { label: 'Elevation', value: '2,840 m' },
              ].map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{label}</span>
                  <span className="data-value text-sm font-semibold">{value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Suggested athletes */}
          {suggestedAthletes.length > 0 && (
            <div className="card px-4 py-4">
              <p className="section-title mb-3">Suggested Athletes</p>
              <div className="space-y-4">
                {suggestedAthletes.map(a => (
                  <SuggestedAthlete
                    key={a.id}
                    athlete={a}
                    following={following.has(a.id)}
                    onToggle={toggleFollow}
                  />
                ))}
              </div>
            </div>
          )}

          {/* People you follow */}
          <div className="card px-4 py-4">
            <p className="section-title mb-3">Following</p>
            <div className="space-y-4">
              {[...following].map(id => {
                const a = ATHLETES[id]
                if (!a) return null
                return (
                  <div key={id} className="flex items-center gap-2.5">
                    <Avatar firstName={a.firstName} lastName={a.lastName} size={30} bgColor="#0A1628" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold truncate">{a.firstName} {a.lastName}</p>
                      <p className="text-[10px] truncate" style={{ color: 'var(--color-text-muted)' }}>{a.location}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
      )}
    </div>
  )
}
