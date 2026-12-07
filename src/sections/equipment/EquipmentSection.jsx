import { useState } from 'react'
import DemoBadge from '../../components/shared/DemoBadge'

function localToday() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

// ─── Data ────────────────────────────────────────────────────────────────────

const INITIAL_BIKES = [
  { id: 'speedmax', name: 'Canyon Speedmax', type: 'TT',      color: '#1B6FD8', miles: 2100, purchasedOn: '2022-03-10', image: '/bikes/speedmax.avif',
    groupset: { brand: 'Shimano', group: 'Ultegra', actuation: 'Di2' }, wheelset: { brand: 'HED Jet', depth: '90mm' } },
  { id: 'emonda',   name: 'Trek Emonda',     type: 'Road',    color: '#E85555', miles: 890,  purchasedOn: '2021-08-15', image: '/bikes/emonda.avif',
    groupset: { brand: 'Shimano', group: 'Dura-Ace', actuation: 'Di2' }, wheelset: { brand: 'Bontrager Aeolus', depth: '51mm' } },
  { id: 'zwift',    name: 'Zwift / Trainer', type: 'Trainer', color: '#00C896', miles: 6200, purchasedOn: '2020-11-01' },
  { id: 'shoes',    name: 'Cycling Shoes',   type: 'Shoes',   color: '#7C5CBF', miles: 3200, purchasedOn: '2023-02-20' },
  { id: 'helmet',   name: 'Road Helmet',     type: 'Helmet',  color: '#F5A623', miles: 0,    purchasedOn: '2022-06-01' },
]

// ─── Groupset options ─────────────────────────────────────────────────────────
const GROUPSET_BRANDS = ['Shimano', 'SRAM', 'Campagnolo']
const GROUPSET_GROUPS = {
  Shimano:    ['Dura-Ace', 'Ultegra', '105', 'GRX', 'Tiagra', 'Sora'],
  SRAM:       ['Red', 'Force', 'Rival', 'Apex', 'Eagle', 'GX Eagle', 'NX Eagle'],
  Campagnolo: ['Super Record', 'Record', 'Chorus', 'Potenza', 'Centaur'],
}
const GROUPSET_ACTUATION = ['Di2', 'Electronic', 'Mechanical', 'AXS', 'EPS']

// ─── DIY maintenance videos ───────────────────────────────────────────────────
const DIY_TASKS = [
  { title: 'Fix a flat — tube',        query: 'how+to+fix+flat+tube+road+bike',           icon: '🔧' },
  { title: 'Fix a flat — tubeless',    query: 'how+to+fix+tubeless+flat+bike+tire',       icon: '🔧' },
  { title: 'Replace a chain',          query: 'how+to+replace+bike+chain+road',           icon: '⛓️' },
  { title: 'Replace a cassette',       query: 'how+to+replace+bike+cassette',             icon: '⚙️' },
  { title: 'Replace disc rotors',      query: 'how+to+replace+disc+brake+rotors+bike',   icon: '🔩' },
  { title: 'Replace brake pads',       query: 'how+to+replace+disc+brake+pads+bike',     icon: '🛑' },
  { title: 'Bleed hydraulic brakes',   query: 'how+to+bleed+hydraulic+brakes+bike',      icon: '💧' },
  { title: 'Wrap bar tape',            query: 'how+to+wrap+handlebar+tape+road+bike',    icon: '🎯' },
  { title: 'Adjust derailleur',        query: 'how+to+adjust+rear+derailleur+bike',      icon: '⚡' },
  { title: 'Clean & lube drivetrain',  query: 'how+to+clean+lube+bike+drivetrain',       icon: '✨' },
]

const BIKE_TYPES      = ['Road', 'TT', 'Gravel Bike', 'Mountain Bike']

// Component positions stored as natural image pixel coordinates (nx, ny).
// Dots are rendered as % of the rendered image (left: nx/W*100%, top: ny/H*100%),
// so they stay accurate regardless of card/viewport width.
// Speedmax natural: 543×305  ·  Emonda natural: 1080×608
// Bikes face RIGHT in both images — front wheel is on the RIGHT, rear on the LEFT.
const BIKE_DIAGRAM_POSITIONS = {
  speedmax: {
    naturalW: 543, naturalH: 305,
    components: [
      // TT aero bars / cockpit — upper-RIGHT (front of bike)
      { name: 'Bar Tape',               nx: 475, ny: 88,  side: 'right' },
      // Front disc brake caliper — lower-right fork leg
      { name: 'Brake Pads',             nx: 425, ny: 192, side: 'right' },
      // Front wheel center — RIGHT side
      { name: 'Front Tyre (GP5000 TT)', nx: 425, ny: 245, side: 'right' },
      // Bottom bracket / chainring — lower-center
      { name: 'Chain',                  nx: 270, ny: 262, side: 'left'  },
      // Rear cassette hub — LEFT side
      { name: 'Cassette (11-28)',       nx: 112, ny: 255, side: 'left'  },
      // Rear wheel center — LEFT side
      { name: 'Rear Tyre (GP5000 TT)',  nx: 112, ny: 218, side: 'left'  },
    ],
  },
  emonda: {
    naturalW: 1080, naturalH: 608,
    components: [
      // Drop bar tape at the hoods — upper-RIGHT (front of bike)
      { name: 'Handlebar Tape',         nx: 848, ny: 170, side: 'right' },
      // Front rim brake caliper — top of front (right) wheel
      { name: 'Brake Pads (Rim)',       nx: 842, ny: 290, side: 'right' },
      // Front wheel center — RIGHT side
      { name: 'Front Tyre (GP5000)',    nx: 842, ny: 415, side: 'right' },
      // Cable routing along down tube from bars toward rear derailleur
      { name: 'Cables & Housing',       nx: 530, ny: 252, side: 'left'  },
      // Bottom bracket / chainring — lower-center
      { name: 'Chain',                  nx: 540, ny: 478, side: 'left'  },
      // Rear wheel center — LEFT side
      { name: 'Rear Tyre (GP5000)',     nx: 232, ny: 415, side: 'left'  },
    ],
  },
}

const DIAGRAM_STATUS_COLOR = { good: '#00C896', soon: '#F5A623', overdue: '#E85555', now: '#E85555' }
const EQUIPMENT_TYPES = ['Trainer', 'Stationary Bike', 'Shoes', 'Helmet']
const TYPE_COLORS   = { Road: '#E85555', TT: '#1B6FD8', 'Gravel Bike': '#C07A3A', 'Mountain Bike': '#7C5CBF', Trainer: '#00C896', 'Stationary Bike': '#F5A623', Shoes: '#7C5CBF', Helmet: '#F5A623' }
const TYPE_PLACEHOLDERS = {
  Road: 'e.g. Trek Emonda SL 6',
  TT: 'e.g. Canyon Speedmax CF SLX',
  'Gravel Bike': 'e.g. Specialized Diverge STR',
  'Mountain Bike': 'e.g. Santa Cruz Tallboy',
  Trainer: 'e.g. Wahoo KICKR Core',
  'Stationary Bike': 'e.g. Peloton Bike+',
  Shoes: 'e.g. Shimano RC902 S-Phyre',
  Helmet: 'e.g. Giro Aether MIPS',
}
const TYPE_DESCS = {
  Road: 'Pavement, endurance, or criterium',
  TT: 'Time trial or triathlon aero setup',
  'Gravel Bike': 'Mixed terrain, bikepacking, or gravel racing',
  'Mountain Bike': 'Trail, XC, or enduro off-road',
  Trainer: 'Smart or wheel-on trainer',
  'Stationary Bike': 'Peloton, spin bike, or stationary',
  Shoes: 'Road or TT cycling shoes',
  Helmet: 'Road, TT, or aero helmet',
}

// status: 'good' | 'soon' | 'now' | 'overdue'
const INITIAL_COMPONENTS = {
  speedmax: [
    {
      name: 'Chain',
      miles: 1820, limit: 2500,
      status: 'good',
      note: 'Chain is at 73% wear. Measured at 0.5% stretch. Replace at 2,500 mi or 0.75% stretch to protect the cassette.',
    },
    {
      name: 'Rear Tyre (GP5000 TT)',
      miles: 2100, limit: 2500,
      status: 'soon',
      note: 'Getting close to replacement threshold. Inspect tread depth — if centre knob is worn flat, replace before next race.',
    },
    {
      name: 'Front Tyre (GP5000 TT)',
      miles: 2100, limit: 3000,
      status: 'good',
      note: 'Front tyre wears slower than rear. Still well within range. Check for cuts or embedded debris after each outdoor ride.',
    },
    {
      name: 'Brake Pads',
      miles: 2100, limit: 5000,
      status: 'good',
      note: 'Rim brake pads are at ~42% wear. Inspect pad groove depth — replace when grooves disappear.',
    },
    {
      name: 'Bar Tape',
      miles: 2100, limit: 2000,
      status: 'overdue',
      note: 'Bar tape is overdue for replacement. Worn tape affects grip and can introduce small handling imprecision — worth doing before a race block.',
    },
    {
      name: 'Cassette (11-28)',
      miles: 4200, limit: 5000,
      status: 'soon',
      note: 'Cassette is typically replaced every 2nd chain. This is the second chain cycle — inspect for shark-fin tooth profile.',
    },
  ],
  emonda: [
    {
      name: 'Chain',
      miles: 3800, limit: 2500,
      status: 'overdue',
      note: 'Chain is past its replacement interval. At this point, a stretched chain accelerates cassette and chainring wear significantly. Replace immediately.',
    },
    {
      name: 'Rear Tyre (GP5000)',
      miles: 2900, limit: 3000,
      status: 'now',
      note: 'At 97% of replacement limit. Do not use for an outdoor ride without inspecting for cuts. Replace before next road session.',
    },
    {
      name: 'Front Tyre (GP5000)',
      miles: 2900, limit: 3500,
      status: 'good',
      note: 'Front tyre is in good condition. Continue monitoring.',
    },
    {
      name: 'Brake Pads (Rim)',
      miles: 3800, limit: 5000,
      status: 'good',
      note: 'Pad wear is normal. Re-inspect after any wet weather riding.',
    },
    {
      name: 'Handlebar Tape',
      miles: 1200, limit: 2000,
      status: 'good',
      note: 'Bar tape in good condition.',
    },
    {
      name: 'Cables & Housing',
      miles: 3800, limit: 4000,
      status: 'soon',
      note: 'Shift and brake cable housing should be replaced annually or at ~4,000 mi. Inspect for fraying at clamp points.',
    },
  ],
  zwift: [
    {
      name: 'Trainer Tyre (Tacx)',
      miles: 6200, limit: 5000,
      status: 'overdue',
      note: 'Trainer tyres wear differently from road tyres — flat spots and rubber debris are signs of wear. This one is past limit; replace to prevent slippage during ERG sessions.',
    },
    {
      name: 'Drive Belt',
      miles: 6200, limit: 8000,
      status: 'good',
      note: 'KICKR drive belt is within range. Listen for clicking or resistance variation — early signs of belt wear.',
    },
    {
      name: 'Cassette (11-28)',
      miles: 4100, limit: 5000,
      status: 'good',
      note: 'Trainer cassette is separate from road cassettes. It sees consistent ERG load — inspect for wear at common resistance zones.',
    },
    {
      name: 'Trainer Chain',
      miles: 2200, limit: 2500,
      status: 'soon',
      note: 'Dedicated trainer chain approaching replacement. Indoor riding is consistent load so chains wear predictably here — plan replacement within 200 mi.',
    },
  ],
  shoes: [
    {
      name: 'Cleats',
      miles: 3200, limit: 2000,
      status: 'overdue',
      note: 'Cleats are past replacement interval. Worn cleats can cause unintended release or knee tracking issues. Replace before next ride.',
    },
  ],
  helmet: [
    {
      name: 'Road Helmet',
      miles: 0, limit: 0,
      status: 'good',
      ageBasedStatus: true,
      note: 'Helmet age determines condition. Under 5 years: good. 5–7 years: recommend replacing. 7+ years: overdue — foam degrades over time even without visible damage.',
    },
  ],
}

function getDefaultComponents(type) {
  const chain = { name: 'Chain', miles: 0, limit: 2500, status: 'good', note: 'Replace at 2,500 mi or when stretch reaches 0.75%.' }

  if (type === 'TT') return [
    chain,
    { name: 'Rear Tyre (TT)',  miles: 0, limit: 2500, status: 'good', note: 'Inspect tread depth regularly. Replace if centre knob is worn flat before a race.' },
    { name: 'Front Tyre (TT)', miles: 0, limit: 3000, status: 'good', note: 'Front tyre wears slower. Check for cuts or embedded debris after each outdoor ride.' },
    { name: 'Bar Tape',        miles: 0, limit: 2000, status: 'good', note: 'Replace when grip feels worn or tape is fraying at the ends.' },
    { name: 'Cassette',        miles: 0, limit: 5000, status: 'good', note: 'Typically replaced every 2nd chain cycle. Inspect for shark-fin tooth profile.' },
  ]

  if (type === 'Gravel Bike') return [
    chain,
    { name: 'Rear Tyre',    miles: 0, limit: 3000, status: 'good', note: 'Gravel tyre wear depends on surface. Check tread depth and sidewalls after long rides.' },
    { name: 'Front Tyre',   miles: 0, limit: 3500, status: 'good', note: 'Front tyre wears slower on mixed terrain. Check sealant monthly if running tubeless.' },
    { name: 'Bar Tape',     miles: 0, limit: 2000, status: 'good', note: 'Gravel riding is hard on tape. Replace when grip or cushioning feels worn.' },
    { name: 'Brake Pads',   miles: 0, limit: 4000, status: 'good', note: 'Disc or rim — inspect pad material thickness after wet or muddy rides.' },
    { name: 'Cassette',     miles: 0, limit: 5000, status: 'good', note: 'Typically replaced every 2nd chain cycle.' },
  ]

  if (type === 'Mountain Bike') return [
    chain,
    { name: 'Rear Tyre',          miles: 0, limit: 2000, status: 'good', note: 'MTB tyres wear faster. Inspect knob depth after muddy rides.' },
    { name: 'Front Tyre',         miles: 0, limit: 2500, status: 'good', note: 'Check sealant levels monthly if running tubeless.' },
    { name: 'Brake Pads (disc)',   miles: 0, limit: 3000, status: 'good', note: 'Replace when pad material is under 1 mm. Bed in new pads before trail riding.' },
    { name: 'Cassette',           miles: 0, limit: 4000, status: 'good', note: 'Inspect for shark-fin tooth profile at each chain swap.' },
    { name: 'Fork Service',        miles: 0, limit: 5000, status: 'good', note: 'Lower leg service every 50 hrs, full rebuild every 200 hrs.' },
  ]

  if (type === 'Trainer') return [
    { name: 'Trainer Tyre',    miles: 0, limit: 5000, status: 'good', note: 'Trainer tyres wear faster indoors. Replace when flat spots appear or grip diminishes.' },
    { name: 'Drive Belt',      miles: 0, limit: 8000, status: 'good', note: 'Listen for clicking or resistance variation — early signs of belt wear.' },
    { name: 'Cassette',        miles: 0, limit: 5000, status: 'good', note: 'Trainer cassette sees consistent ERG load. Inspect at each chain swap.' },
    { name: 'Trainer Chain',   miles: 0, limit: 2500, status: 'good', note: 'Dedicated trainer chain. Indoor riding is consistent load — chains wear predictably.' },
  ]

  if (type === 'Stationary Bike') return [
    { name: 'Drive Belt',         miles: 0, limit: 10000, status: 'good', note: 'Replace if you hear squeaking or feel inconsistent resistance.' },
    { name: 'Brake / Resistance', miles: 0, limit: 5000,  status: 'good', note: 'Friction felt or magnetic resistance system. Service if resistance feels uneven.' },
    { name: 'Pedals',             miles: 0, limit: 8000,  status: 'good', note: 'Check pedal bearings annually. Replace if you feel play or grinding.' },
  ]

  if (type === 'Shoes') return [
    { name: 'Cleats', miles: 0, limit: 2000, status: 'good', note: 'Replace every 2,000 mi or when contact points show visible wear. Worn cleats affect release and knee tracking.' },
  ]

  if (type === 'Helmet') return [
    { name: 'Road Helmet', miles: 0, limit: 0, status: 'good', ageBasedStatus: true, note: 'Helmet age determines condition. Under 5 years: good. 5–7 years: recommend replacing. 7+ years: overdue.' },
  ]

  // Road (default)
  return [
    chain,
    { name: 'Rear Tyre',  miles: 0, limit: 3000, status: 'good', note: 'Inspect tread depth — replace when centre knob is worn flat.' },
    { name: 'Front Tyre', miles: 0, limit: 3500, status: 'good', note: 'Front tyre wears slower than rear. Check for cuts after rides.' },
    { name: 'Bar Tape',   miles: 0, limit: 2000, status: 'good', note: 'Replace when grip feels worn or tape is fraying.' },
    { name: 'Brake Pads', miles: 0, limit: 5000, status: 'good', note: 'Inspect pad groove depth — replace when grooves disappear.' },
    { name: 'Cassette',   miles: 0, limit: 5000, status: 'good', note: 'Typically replaced every 2nd chain cycle.' },
  ]
}

// Bike Fit data per bike
// Current athlete profile — weight drives refit logic
const ATHLETE_PROFILE = { weightKg: 76 }

function isRefitNeeded(fit) {
  if (!fit?.fitDate) return false
  const sixMonthsAgo = new Date()
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6)
  const olderThan6Mo = new Date(fit.fitDate) < sixMonthsAgo
  const weightDrift  = Math.abs(ATHLETE_PROFILE.weightKg - fit.fitWeightKg) >= 2
  return olderThan6Mo && weightDrift
}

const FIT_DATA = {
  speedmax: {
    lastFit:      'March 2025',
    fitDate:      '2025-03-01',
    fitWeightKg:  76,
    fitter:       'Retül @ Trek Store',
    measurements: [
      { label: 'Saddle Height',  value: '710 mm' },
      { label: 'Saddle Setback', value: '−12 mm' },
      { label: 'Stack',          value: '548 mm' },
      { label: 'Reach',          value: '392 mm' },
      { label: 'Pad Width',      value: '84 mm' },
      { label: 'Pad Offset',     value: '+5 mm' },
    ],
  },
  emonda: {
    lastFit:      'November 2023',
    fitDate:      '2023-11-01',
    fitWeightKg:  72,
    fitter:       'Retül @ Trek Store',
    measurements: [
      { label: 'Saddle Height',  value: '725 mm', flagged: true },
      { label: 'Saddle Setback', value: '+8 mm',  flagged: true },
      { label: 'Stack',          value: '530 mm' },
      { label: 'Reach',          value: '380 mm' },
      { label: 'Bar Width',      value: '42 cm' },
      { label: 'Cleat Float',    value: '4.5°' },
    ],
  },
}


// ─── Status config ────────────────────────────────────────────────────────────

const STATUS = {
  good:    { bar: '#00C896', label: 'Good',         badge: { bg: 'rgba(0,200,150,0.10)',  text: '#00A87E' } },
  soon:    { bar: '#F5A623', label: 'Replace soon',  badge: { bg: 'rgba(245,166,35,0.12)', text: '#B87000' } },
  now:     { bar: '#E85555', label: 'Replace now',   badge: { bg: 'rgba(232,85,85,0.12)',  text: '#C02020' } },
  overdue: { bar: '#C02020', label: 'Overdue',       badge: { bg: 'rgba(192,32,32,0.14)', text: '#900000' } },
}

// ─── Add bike modal ───────────────────────────────────────────────────────────

function AddBikeModal({ group, onAdd, onClose }) {
  const types = group === 'My Bikes' ? BIKE_TYPES : EQUIPMENT_TYPES
  const [type,  setType]  = useState(types[0])
  const [name,  setName]  = useState('')
  const [miles, setMiles] = useState('')

  function handleAdd() {
    onAdd({ id: `bike-${Date.now()}`, name: name.trim(), type, color: TYPE_COLORS[type], miles: Number(miles) || 0 })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10,22,40,0.55)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="w-full max-w-md rounded-2xl p-6"
        style={{ backgroundColor: '#FFFFFF', boxShadow: '0 8px 40px rgba(15,31,28,0.16)' }}>

        {/* Header */}
        <div className="flex items-start justify-between mb-5">
          <div>
            <p className="section-title mb-0.5">Add to {group}</p>
            <p className="font-semibold text-base">{group === 'My Bikes' ? 'New bike' : 'New item'}</p>
          </div>
          <button onClick={onClose} className="w-7 h-7 rounded-full flex items-center justify-center text-sm shrink-0 mt-0.5"
            style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: '#637068' }}>✕</button>
        </div>

        {/* Type selector */}
        <div className="mb-4">
          <p className="section-title mb-2">{group === 'My Bikes' ? 'Bike type' : 'Equipment type'}</p>
          <div className="space-y-2">
            {types.map(t => (
              <button key={t} onClick={() => setType(t)}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all"
                style={{
                  border: `0.5px solid ${type === t ? '#0A1628' : 'rgba(15,31,28,0.10)'}`,
                  backgroundColor: type === t ? 'rgba(10,22,40,0.04)' : 'transparent',
                }}>
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: TYPE_COLORS[t] }} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium" style={{ color: '#1A2421' }}>{t}</p>
                  <p className="text-[11px]" style={{ color: '#637068' }}>{TYPE_DESCS[t]}</p>
                </div>
                {type === t && (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0">
                    <circle cx="8" cy="8" r="7.25" stroke="#0A1628" strokeWidth="1.5"/>
                    <path d="M5 8l2 2 4-4" stroke="#0A1628" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Name */}
        <div className="mb-4">
          <p className="section-title mb-2">{group === 'My Bikes' ? 'Bike name' : 'Item name'}</p>
          <input
            autoFocus
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ border: '0.5px solid rgba(15,31,28,0.12)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }}
            placeholder={TYPE_PLACEHOLDERS[type]}
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && name.trim()) handleAdd() }}
          />
        </div>

        {/* Starting mileage */}
        <div className="mb-6">
          <p className="section-title mb-2">Starting mileage <span className="normal-case font-normal tracking-normal">(optional)</span></p>
          <input type="number" min="0"
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none data-value"
            style={{ border: '0.5px solid rgba(15,31,28,0.12)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }}
            placeholder="0"
            value={miles}
            onChange={e => setMiles(e.target.value)}
          />
        </div>

        <button onClick={handleAdd} disabled={!name.trim()}
          className="btn-primary w-full justify-center"
          style={{ opacity: name.trim() ? 1 : 0.4 }}>
          Add to garage
        </button>
      </div>
    </div>
  )
}

// ─── Component accordion ──────────────────────────────────────────────────────

function deriveStatus(miles, limit) {
  if (!limit) return 'good'
  const pct = miles / limit
  if (pct >= 1)    return 'overdue'
  if (pct >= 0.9)  return 'now'
  if (pct >= 0.75) return 'soon'
  return 'good'
}

function deriveAgeStatus(purchasedOn) {
  if (!purchasedOn) return 'good'
  const years = (Date.now() - new Date(purchasedOn)) / (365.25 * 86400000)
  if (years >= 7) return 'overdue'
  if (years >= 5) return 'soon'
  return 'good'
}

function computeOwned(dateStr) {
  if (!dateStr) return null
  const purchased = new Date(dateStr)
  const now = new Date()
  if (isNaN(purchased) || purchased > now) return null
  const totalDays = Math.floor((now - purchased) / 86400000)
  if (totalDays < 30) return `${totalDays} day${totalDays !== 1 ? 's' : ''}`
  const months = Math.floor(totalDays / 30.44)
  if (months < 12) return `${months} month${months !== 1 ? 's' : ''}`
  const years = Math.floor(months / 12)
  const remMonths = months % 12
  return remMonths > 0 ? `${years}y ${remMonths}mo` : `${years} year${years !== 1 ? 's' : ''}`
}

function ComponentAccordion({ bikes, setBikes, components, setComponents, onlyGroup }) {
  const [openBike,      setOpenBike]      = useState(null)
  const [openComp,      setOpenComp]      = useState(null)
  const [edits,         setEdits]         = useState({})
  const [addingTo,      setAddingTo]      = useState(null)
  const [confirmDel,    setConfirmDel]    = useState(null)
  const [fitEdits,       setFitEdits]       = useState({})
  const [fitEditOpen,    setFitEditOpen]    = useState(null)
  const [purchasedEdits, setPurchasedEdits] = useState({})
  const [groupsetEdits,  setGroupsetEdits]  = useState({})
  const [wheelsetEdits,  setWheelsetEdits]  = useState({})
  const [highlighted,    setHighlighted]    = useState(null) // { bikeId, name }

  function getComps(bikeId, bike) {
    const purchased = purchasedEdits[bikeId] ?? bike?.purchasedOn ?? ''
    return (components[bikeId] ?? []).map(c => {
      if (c.ageBasedStatus) {
        return { ...c, status: deriveAgeStatus(purchased) }
      }
      const e = edits[`${bikeId}:${c.name}`]
      if (!e) return c
      const miles = Number(e.miles), limit = Number(e.limit)
      return { ...c, miles, limit, lastReplaced: e.lastReplaced, status: deriveStatus(miles, limit) }
    })
  }

  function toggleComp(bikeId, comp) {
    const key = `${bikeId}:${comp.name}`
    if (!edits[key]) {
      setEdits(prev => ({ ...prev, [key]: { miles: comp.miles, limit: comp.limit, lastReplaced: comp.lastReplaced ?? '' } }))
    }
    setOpenComp(prev => (prev === key ? null : key))
  }

  function patch(bikeId, name, field, val) {
    const key = `${bikeId}:${name}`
    setEdits(prev => ({ ...prev, [key]: { ...prev[key], [field]: val } }))
  }

  function markReplaced(bikeId, name) {
    const key = `${bikeId}:${name}`
    setEdits(prev => ({ ...prev, [key]: { ...prev[key], miles: 0, lastReplaced: localToday() } }))
  }

  const allGroups = [
    { label: 'My Bikes',     bikes: bikes.filter(b => BIKE_TYPES.includes(b.type))      },
    { label: 'My Equipment', bikes: bikes.filter(b => EQUIPMENT_TYPES.includes(b.type)) },
  ]
  const groups = onlyGroup ? allGroups.filter(g => g.label === onlyGroup) : allGroups

  function handleAddBike(newBike) {
    setBikes(prev => [...prev, newBike])
    setComponents(prev => ({ ...prev, [newBike.id]: getDefaultComponents(newBike.type) }))
    setOpenBike(newBike.id)
  }

  function handleDeleteBike(bikeId) {
    setBikes(prev => prev.filter(b => b.id !== bikeId))
    setComponents(prev => { const next = { ...prev }; delete next[bikeId]; return next })
    if (openBike === bikeId) setOpenBike(null)
    setConfirmDel(null)
  }

  function getMergedFit(bikeId) {
    const base = FIT_DATA[bikeId]
    const e    = fitEdits[bikeId] ?? {}
    if (!base && !Object.keys(e).length) return null
    return {
      fitDate:      e.fitDate     ?? base?.fitDate      ?? '',
      lastFit:      e.lastFit     ?? base?.lastFit      ?? '',
      fitWeightKg:  base?.fitWeightKg,
      fitter:       e.fitter      ?? base?.fitter       ?? '',
      email:        e.email       ?? '',
      phone:        e.phone       ?? '',
      pdfName:      e.pdfName     ?? '',
      measurements: base?.measurements ?? [],
    }
  }

  function patchFit(bikeId, updates) {
    setFitEdits(prev => ({ ...prev, [bikeId]: { ...prev[bikeId], ...updates } }))
  }

  return (
    <>
    {addingTo && (
      <AddBikeModal
        group={addingTo}
        onAdd={handleAddBike}
        onClose={() => setAddingTo(null)}
      />
    )}
    <div className="space-y-5">
      {groups.map(group => (
        <div key={group.label}>
          <div className="flex items-center justify-between mb-2">
            <p className="section-title">{group.label}</p>
            <button
              onClick={() => setAddingTo(group.label)}
              className="text-[11px] font-medium px-3 py-1 rounded-full transition-colors"
              style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: '#637068' }}
            >
              {group.label === 'My Bikes' ? '+ Add bike' : '+ Add equipment'}
            </button>
          </div>
          <div className="space-y-2">
          {group.bikes.map(bike => {
        const comps      = getComps(bike.id, bike)
        const isOpen     = openBike === bike.id
        const hasUrgent  = comps.some(c => c.status === 'overdue' || c.status === 'now')
        const hasSoon    = comps.some(c => c.status === 'soon')
        const issueCount = comps.filter(c => c.status !== 'good').length
        const healthColor = hasUrgent ? '#E85555' : hasSoon ? '#F5A623' : '#00C896'
        const fit        = BIKE_TYPES.includes(bike.type) ? getMergedFit(bike.id) : null
        const refit      = isRefitNeeded(fit)
        const groupset   = groupsetEdits[bike.id] ?? bike.groupset ?? null
        const wheelset   = wheelsetEdits[bike.id] ?? bike.wheelset ?? null

        return (
          <div key={bike.id} className="group rounded-2xl overflow-hidden"
            style={{ border: '0.5px solid rgba(15,31,28,0.12)', boxShadow: '0 1px 6px rgba(15,31,28,0.07)' }}>

            {/* ── Bike header ── */}
            <div
              onClick={() => { setOpenBike(isOpen ? null : bike.id); setOpenComp(null); setConfirmDel(null) }}
              className="w-full px-5 py-4 flex items-center gap-3 cursor-pointer transition-colors relative overflow-hidden"
              style={{ backgroundColor: isOpen ? '#0A1628' : '#FFFFFF' }}
            >
              {bike.image && (
                <img
                  src={bike.image}
                  alt={bike.name}
                  draggable={false}
                  style={{
                    position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                    height: 90, width: 'auto', objectFit: 'contain',
                    opacity: isOpen ? 0.28 : 0.18,
                    pointerEvents: 'none', userSelect: 'none',
                  }}
                />
              )}
              <span className="font-semibold text-sm" style={{ color: isOpen ? '#FFFFFF' : '#1A2421' }}>
                {bike.name}
              </span>
              <span className="data-value text-[11px]" style={{ color: isOpen ? 'rgba(255,255,255,0.40)' : '#637068' }}>
                {bike.type} · {bike.miles.toLocaleString()} mi
              </span>

              {/* Groupset + wheelset chips — bikes only */}
              {BIKE_TYPES.includes(bike.type) && (groupset || wheelset) && (
                <div className="flex items-center gap-1.5">
                  {groupset && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap"
                      style={{ backgroundColor: isOpen ? 'rgba(255,255,255,0.12)' : 'rgba(15,31,28,0.07)', color: isOpen ? 'rgba(255,255,255,0.70)' : '#637068' }}>
                      {groupset.brand} {groupset.group}{groupset.actuation ? ` · ${groupset.actuation}` : ''}
                    </span>
                  )}
                  {wheelset && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap"
                      style={{ backgroundColor: isOpen ? 'rgba(255,255,255,0.12)' : 'rgba(15,31,28,0.07)', color: isOpen ? 'rgba(255,255,255,0.70)' : '#637068' }}>
                      {wheelset.brand}{wheelset.depth ? ` ${wheelset.depth}` : ''}
                    </span>
                  )}
                </div>
              )}

              <div className="flex-1" />

              <div className="flex items-center gap-1.5">
                <span className="text-[11px]" style={{ color: isOpen ? 'rgba(255,255,255,0.45)' : healthColor }}>
                  {issueCount > 0 ? `${issueCount} item${issueCount > 1 ? 's' : ''} need attention` : 'All good'}
                </span>
              </div>

              {/* Delete — two-step inline confirm */}
              {confirmDel === bike.id ? (
                <div className="flex items-center gap-1.5 ml-3" onClick={e => e.stopPropagation()}>
                  <span className="text-[11px]" style={{ color: isOpen ? 'rgba(255,255,255,0.55)' : '#637068' }}>Remove?</span>
                  <button
                    onClick={() => handleDeleteBike(bike.id)}
                    className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold"
                    style={{ backgroundColor: '#E85555', color: '#FFFFFF' }}
                  >Yes</button>
                  <button
                    onClick={() => setConfirmDel(null)}
                    className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold"
                    style={{ backgroundColor: isOpen ? 'rgba(255,255,255,0.15)' : 'rgba(15,31,28,0.10)', color: isOpen ? '#FFFFFF' : '#1A2421' }}
                  >No</button>
                </div>
              ) : (
                <button
                  onClick={e => { e.stopPropagation(); setConfirmDel(bike.id) }}
                  className="ml-3 w-6 h-6 rounded-full flex items-center justify-center shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                  style={{ backgroundColor: 'rgba(232,85,85,0.12)', color: '#E85555' }}
                >
                  <svg width="9" height="10" viewBox="0 0 9 10" fill="none">
                    <path d="M1 2h7M3 2V1h3v1M2 2l.5 6.5h4L7 2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </button>
              )}

              <svg width="10" height="6" viewBox="0 0 10 6" fill="none" className="ml-2 shrink-0 transition-transform"
                style={{ transform: isOpen ? 'rotate(180deg)' : 'none', opacity: 0.4 }}>
                <path d="M1 1l4 4 4-4" stroke={isOpen ? '#fff' : '#1A2421'} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>

            {/* ── Bike Component Diagram ── */}
            {isOpen && bike.image && (() => {
              const diagramData = BIKE_DIAGRAM_POSITIONS[bike.id]
              if (!diagramData) return null
              const { naturalW, naturalH, components: positions } = diagramData
              const IMG_H = 155
              return (
                <div style={{
                  height: 200, backgroundColor: '#F0F2F1',
                  borderTop: '0.5px solid rgba(15,31,28,0.08)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  overflow: 'visible',
                }}>
                  {/* Wrapper matches rendered image size — dots are % of this */}
                  <div style={{ position: 'relative', height: IMG_H, flexShrink: 0, overflow: 'visible' }}>
                    <img src={bike.image} alt={bike.name} draggable={false}
                      style={{ height: IMG_H, width: 'auto', display: 'block', pointerEvents: 'none' }} />
                    {positions.map(pos => {
                      const comp = comps.find(c => c.name === pos.name)
                      if (!comp) return null
                      const color = DIAGRAM_STATUS_COLOR[comp.status] ?? '#637068'
                      const isRight = pos.side === 'right'
                      const compRowId = `comp-row-${bike.id}-${comp.name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`
                      const leftPct = (pos.nx / naturalW * 100).toFixed(2)
                      const topPct  = (pos.ny / naturalH * 100).toFixed(2)
                      return (
                        <button
                          key={pos.name}
                          onClick={() => {
                            setHighlighted({ bikeId: bike.id, name: comp.name })
                            setTimeout(() => setHighlighted(null), 1800)
                            document.getElementById(compRowId)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                          }}
                          style={{
                            position: 'absolute', left: `${leftPct}%`, top: `${topPct}%`,
                            zIndex: 10, background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                          }}
                        >
                          {/* Dot centered on component */}
                          <div style={{
                            position: 'absolute', width: 8, height: 8, borderRadius: '50%',
                            backgroundColor: color, border: '1.5px solid rgba(255,255,255,0.95)',
                            boxShadow: `0 0 0 2.5px ${color}45, 0 1px 4px rgba(0,0,0,0.22)`,
                            left: -4, top: -4,
                          }} />
                          {/* Label + connector */}
                          <div style={{
                            position: 'absolute', top: -9,
                            display: 'flex', alignItems: 'center',
                            ...(isRight ? { left: 4 } : { right: 4, flexDirection: 'row-reverse' }),
                          }}>
                            <div style={{ width: 18, height: 1, backgroundColor: color, opacity: 0.6, flexShrink: 0 }} />
                            <div style={{
                              fontSize: 9, fontWeight: 600, letterSpacing: 0.25,
                              color: '#fff', backgroundColor: color,
                              padding: '2px 7px', borderRadius: 10,
                              whiteSpace: 'nowrap', lineHeight: '14px',
                              boxShadow: '0 1px 4px rgba(0,0,0,0.18)',
                            }}>
                              {comp.name}
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })()}

            {/* ── Date Purchased ── */}
            {isOpen && (() => {
              const purchased = purchasedEdits[bike.id] ?? bike.purchasedOn ?? ''
              const owned = computeOwned(purchased)
              const today = localToday()
              return (
                <div className="px-5 py-3 flex items-center justify-between"
                  style={{ borderTop: '0.5px solid rgba(15,31,28,0.08)', backgroundColor: '#FFFFFF' }}>
                  <p className="section-title">Date Purchased</p>
                  <div className="flex items-center gap-3">
                    {owned && (
                      <span className="data-value text-xs font-semibold" style={{ color: 'var(--color-accent-dim)' }}>
                        {owned}
                      </span>
                    )}
                    <input
                      type="date"
                      value={purchased}
                      max={today}
                      onChange={e => setPurchasedEdits(prev => ({ ...prev, [bike.id]: e.target.value }))}
                      className="data-value text-xs rounded-lg px-2 py-1 outline-none"
                      style={{ border: 'var(--border)', color: '#1A2421', backgroundColor: 'rgba(15,31,28,0.03)', cursor: 'pointer' }}
                    />
                  </div>
                </div>
              )
            })()}

            {/* ── Groupset + Wheelset (bikes only) ── */}
            {isOpen && BIKE_TYPES.includes(bike.type) && (() => {
              const gs = groupsetEdits[bike.id] ?? bike.groupset ?? {}
              const ws = wheelsetEdits[bike.id] ?? bike.wheelset ?? {}
              const patchGs = patch => setGroupsetEdits(prev => ({ ...prev, [bike.id]: { ...(prev[bike.id] ?? gs), ...patch } }))
              const patchWs = patch => setWheelsetEdits(prev => ({ ...prev, [bike.id]: { ...(prev[bike.id] ?? ws), ...patch } }))
              const groups = GROUPSET_GROUPS[gs.brand] ?? []
              return (
                <div className="px-5 py-4 grid grid-cols-2 gap-x-6 gap-y-3"
                  style={{ borderTop: '0.5px solid rgba(15,31,28,0.08)', backgroundColor: '#FFFFFF' }}>
                  {/* Groupset */}
                  <div>
                    <p className="section-title mb-2">Groupset</p>
                    <div className="flex flex-col gap-2">
                      <div className="flex gap-2">
                        <select value={gs.brand ?? ''} onChange={e => patchGs({ brand: e.target.value, group: '' })}
                          className="flex-1 text-xs rounded-lg px-2 py-1.5 outline-none"
                          style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }}>
                          <option value="">Brand…</option>
                          {GROUPSET_BRANDS.map(b => <option key={b} value={b}>{b}</option>)}
                        </select>
                        <select value={gs.actuation ?? ''} onChange={e => patchGs({ actuation: e.target.value })}
                          className="flex-1 text-xs rounded-lg px-2 py-1.5 outline-none"
                          style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }}>
                          <option value="">Type…</option>
                          {GROUPSET_ACTUATION.map(a => <option key={a} value={a}>{a}</option>)}
                        </select>
                      </div>
                      {gs.brand && (
                        <select value={gs.group ?? ''} onChange={e => patchGs({ group: e.target.value })}
                          className="w-full text-xs rounded-lg px-2 py-1.5 outline-none"
                          style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }}>
                          <option value="">Group…</option>
                          {groups.map(g => <option key={g} value={g}>{g}</option>)}
                        </select>
                      )}
                    </div>
                  </div>
                  {/* Wheelset */}
                  <div>
                    <p className="section-title mb-2">Wheelset</p>
                    <div className="flex flex-col gap-2">
                      <input type="text" placeholder="Brand (e.g. Zipp, Enve, Roval)" value={ws.brand ?? ''}
                        onChange={e => patchWs({ brand: e.target.value })}
                        className="w-full text-xs rounded-lg px-2 py-1.5 outline-none"
                        style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }} />
                      <input type="text" placeholder="Depth (e.g. 50mm, 808, 45/65)" value={ws.depth ?? ''}
                        onChange={e => patchWs({ depth: e.target.value })}
                        className="w-full text-xs rounded-lg px-2 py-1.5 outline-none"
                        style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }} />
                    </div>
                  </div>
                </div>
              )
            })()}

            {/* ── Component Wear label ── */}
            {isOpen && (
              <div className="px-5 pt-3.5 pb-2"
                style={{ borderTop: '0.5px solid rgba(15,31,28,0.08)', backgroundColor: '#FFFFFF' }}>
                <p className="section-title">Component Wear</p>
              </div>
            )}

            {/* ── Component rows ── */}
            {isOpen && comps.map(c => {
              const key       = `${bike.id}:${c.name}`
              const s         = STATUS[c.status]
              const purchased = purchasedEdits[bike.id] ?? bike.purchasedOn ?? ''
              const ageYears  = c.ageBasedStatus && purchased
                ? (Date.now() - new Date(purchased)) / (365.25 * 86400000)
                : null
              const pct       = c.ageBasedStatus
                ? (ageYears != null ? Math.min(Math.round(ageYears / 7 * 100), 100) : 0)
                : c.limit ? Math.min(Math.round((c.miles / c.limit) * 100), 100) : 0
              const editOpen  = openComp === key
              const e         = edits[key] ?? {}
              const eMiles    = Number(e.miles ?? c.miles)
              const eLimit    = Number(e.limit ?? c.limit)
              const ePct      = eLimit ? Math.min(Math.round((eMiles / eLimit) * 100), 100) : 0
              const eStatus   = STATUS[deriveStatus(eMiles, eLimit)]

              const isHighlighted = highlighted?.bikeId === bike.id && highlighted?.name === c.name
              return (
                <div key={c.name}>
                  {/* Row */}
                  <button
                    id={`comp-row-${bike.id}-${c.name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`}
                    onClick={() => toggleComp(bike.id, c)}
                    className="w-full flex items-center gap-4 px-5 py-3 text-left transition-colors hover:bg-black/[0.015]"
                    style={{
                      borderTop: '0.5px solid rgba(15,31,28,0.07)',
                      backgroundColor: isHighlighted
                        ? `${DIAGRAM_STATUS_COLOR[c.status] ?? '#00C896'}18`
                        : editOpen ? 'rgba(15,31,28,0.025)' : 'transparent',
                      transition: 'background-color 0.4s ease',
                    }}
                  >
                    {/* Name */}
                    <span className="text-sm font-medium shrink-0" style={{ width: 188, color: '#1A2421' }}>{c.name}</span>

                    {/* Bar */}
                    <div className="flex-1 h-1.5 rounded-full" style={{ backgroundColor: 'rgba(15,31,28,0.07)' }}>
                      <div className="h-1.5 rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: s.bar }} />
                    </div>

                    {/* Pct / Age */}
                    {c.ageBasedStatus ? (
                      <span className="data-value text-xs shrink-0 text-right" style={{ width: 32, color: s.badge.text }}>
                        {ageYears != null ? `${Math.floor(ageYears)}y` : '—'}
                      </span>
                    ) : (
                      <span className="data-value text-xs shrink-0 text-right" style={{ width: 32, color: s.badge.text }}>{pct}%</span>
                    )}

                    {/* Badge */}
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap shrink-0"
                      style={{ backgroundColor: s.badge.bg, color: s.badge.text, minWidth: 72, textAlign: 'center' }}>
                      {s.label}
                    </span>

                    {/* Miles / Age label */}
                    {c.ageBasedStatus ? (
                      <span className="data-value text-[10px] shrink-0 text-right" style={{ width: 100, color: '#637068' }}>
                        {ageYears != null ? computeOwned(purchased) : 'Set purchase date'}
                      </span>
                    ) : (
                      <span className="data-value text-[10px] shrink-0 text-right" style={{ width: 100, color: '#637068' }}>
                        {c.miles.toLocaleString()} / {c.limit.toLocaleString()} mi
                      </span>
                    )}
                  </button>

                  {/* Inline edit panel */}
                  {editOpen && (
                    <div className="px-5 pb-4 pt-3" style={{ borderTop: '0.5px solid rgba(15,31,28,0.06)', backgroundColor: 'rgba(15,31,28,0.025)' }}>
                      <p className="text-xs leading-relaxed mb-3" style={{ color: '#637068' }}>{c.note}</p>

                      <div className="grid grid-cols-3 gap-3 mb-3">
                        {[['Miles used','miles','number'],['Mile limit','limit','number'],['Last replaced','lastReplaced','date']].map(([label, field, type]) => (
                          <div key={field}>
                            <p className="section-title mb-1.5">{label}</p>
                            <input type={type}
                              className="w-full rounded-xl px-3 py-2 text-sm outline-none data-value"
                              style={{ backgroundColor: '#FFFFFF', border: '0.5px solid rgba(15,31,28,0.12)', color: '#1A2421' }}
                              value={e[field] ?? ''}
                              onChange={ev => patch(bike.id, c.name, field, ev.target.value)} />
                          </div>
                        ))}
                      </div>

                      {/* Live bar */}
                      <div className="h-1.5 rounded-full mb-3" style={{ backgroundColor: 'rgba(15,31,28,0.08)' }}>
                        <div className="h-1.5 rounded-full transition-all" style={{ width: `${ePct}%`, backgroundColor: eStatus.bar }} />
                      </div>

                      <div className="flex gap-2">
                        <button onClick={() => markReplaced(bike.id, c.name)}
                          className="flex-1 rounded-xl py-2 text-sm font-medium"
                          style={{ backgroundColor: 'rgba(0,200,150,0.10)', color: '#00A87E', border: '0.5px solid rgba(0,200,150,0.25)' }}>
                          Mark as replaced today
                        </button>
                        <button onClick={() => setOpenComp(null)}
                          className="flex-1 rounded-xl py-2 text-sm font-medium"
                          style={{ backgroundColor: '#0A1628', color: '#FFFFFF' }}>
                          Save changes
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            {/* ── Bike Fit ── */}
            {isOpen && BIKE_TYPES.includes(bike.type) && (
              <div style={{ borderTop: '0.5px solid rgba(15,31,28,0.10)', backgroundColor: '#F4F6F5' }}>
                <div className="px-5 py-4">
                  <div className="flex items-center justify-between mb-3">
                    <p className="section-title">Bike Fit</p>
                    <button
                      onClick={() => setFitEditOpen(fitEditOpen === bike.id ? null : bike.id)}
                      className="text-[11px] px-3 py-1 rounded-full font-medium transition-colors"
                      style={{ backgroundColor: 'rgba(15,31,28,0.07)', color: '#637068' }}
                    >
                      {fitEditOpen === bike.id ? 'Done' : 'Edit'}
                    </button>
                  </div>

                  {fitEditOpen === bike.id ? (
                    /* ── Edit form ── */
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="section-title mb-1.5">Last Fit Date</p>
                          <input
                            type="date"
                            className="w-full rounded-xl px-3 py-2 text-sm outline-none data-value"
                            style={{ backgroundColor: '#FFFFFF', border: '0.5px solid rgba(15,31,28,0.12)', color: '#1A2421' }}
                            value={fitEdits[bike.id]?.fitDate ?? fit?.fitDate ?? ''}
                            onChange={ev => {
                              const iso = ev.target.value
                              const label = iso ? new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : ''
                              patchFit(bike.id, { fitDate: iso, lastFit: label })
                            }}
                          />
                        </div>
                        <div>
                          <p className="section-title mb-1.5">Fitter Name</p>
                          <input
                            type="text"
                            className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                            style={{ backgroundColor: '#FFFFFF', border: '0.5px solid rgba(15,31,28,0.12)', color: '#1A2421' }}
                            placeholder="e.g. Retül @ Trek Store"
                            value={fitEdits[bike.id]?.fitter ?? fit?.fitter ?? ''}
                            onChange={ev => patchFit(bike.id, { fitter: ev.target.value })}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="section-title mb-1.5">Fitter Email</p>
                          <input
                            type="email"
                            className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                            style={{ backgroundColor: '#FFFFFF', border: '0.5px solid rgba(15,31,28,0.12)', color: '#1A2421' }}
                            placeholder="fitter@studio.com"
                            value={fitEdits[bike.id]?.email ?? ''}
                            onChange={ev => patchFit(bike.id, { email: ev.target.value })}
                          />
                        </div>
                        <div>
                          <p className="section-title mb-1.5">Fitter Phone</p>
                          <input
                            type="tel"
                            className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                            style={{ backgroundColor: '#FFFFFF', border: '0.5px solid rgba(15,31,28,0.12)', color: '#1A2421' }}
                            placeholder="+1 (512) 555-0100"
                            value={fitEdits[bike.id]?.phone ?? ''}
                            onChange={ev => patchFit(bike.id, { phone: ev.target.value })}
                          />
                        </div>
                      </div>
                      <div>
                        <p className="section-title mb-1.5">Fit Report</p>
                        <label
                          className="flex items-center gap-3 w-full rounded-xl px-4 py-3 cursor-pointer"
                          style={{ backgroundColor: '#FFFFFF', border: '0.5px solid rgba(15,31,28,0.12)' }}
                        >
                          <svg width="13" height="15" viewBox="0 0 14 16" fill="none" style={{ color: '#637068', flexShrink: 0 }}>
                            <path d="M8 1H2a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V6M8 1l5 5M8 1v5h5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
                          </svg>
                          <span className="text-sm" style={{ color: fitEdits[bike.id]?.pdfName ? '#1A2421' : '#637068' }}>
                            {fitEdits[bike.id]?.pdfName ?? 'Upload fit report (PDF)…'}
                          </span>
                          <input
                            type="file" accept=".pdf" className="sr-only"
                            onChange={ev => {
                              const file = ev.target.files?.[0]
                              if (file) patchFit(bike.id, { pdfName: file.name })
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  ) : (
                    /* ── Read view ── */
                    !fit ? (
                      <p className="text-sm" style={{ color: '#637068' }}>No fit data recorded — click Edit to add.</p>
                    ) : (
                      <div className="space-y-3">
                        {refit && (
                          <div className="rounded-xl px-4 py-3 flex items-start gap-3"
                            style={{ backgroundColor: 'rgba(245,166,35,0.08)', border: '0.5px solid rgba(245,166,35,0.3)' }}>
                            <span className="text-sm mt-0.5">⚠</span>
                            <div>
                              <p className="text-sm font-medium" style={{ color: '#B87000' }}>Refit recommended</p>
                              <p className="text-xs mt-0.5" style={{ color: '#637068' }}>
                                Weight has changed {Math.abs(ATHLETE_PROFILE.weightKg - (fit.fitWeightKg ?? ATHLETE_PROFILE.weightKg))} kg since your {fit.lastFit} fit.
                              </p>
                            </div>
                          </div>
                        )}
                        <div className="flex flex-wrap gap-x-8 gap-y-2">
                          {fit.lastFit && (
                            <div>
                              <p className="section-title mb-1">Last Fit</p>
                              <p className="text-sm font-semibold">{fit.lastFit}</p>
                            </div>
                          )}
                          {fit.fitter && (
                            <div>
                              <p className="section-title mb-1">Fitter</p>
                              <p className="text-sm font-medium">{fit.fitter}</p>
                            </div>
                          )}
                          {fit.email && (
                            <div>
                              <p className="section-title mb-1">Email</p>
                              <p className="text-sm">{fit.email}</p>
                            </div>
                          )}
                          {fit.phone && (
                            <div>
                              <p className="section-title mb-1">Phone</p>
                              <p className="text-sm">{fit.phone}</p>
                            </div>
                          )}
                        </div>
                        {fit.pdfName && (
                          <div className="inline-flex items-center gap-2 rounded-xl px-3 py-2"
                            style={{ backgroundColor: '#FFFFFF', border: '0.5px solid rgba(15,31,28,0.10)' }}>
                            <svg width="12" height="14" viewBox="0 0 14 16" fill="none" style={{ color: '#00A87E', flexShrink: 0 }}>
                              <path d="M8 1H2a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V6M8 1l5 5M8 1v5h5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
                            </svg>
                            <span className="text-sm font-medium" style={{ color: '#1A2421' }}>{fit.pdfName}</span>
                          </div>
                        )}
                        {fit.measurements?.length > 0 && (
                          <div className="grid grid-cols-3 gap-2">
                            {fit.measurements.map(m => (
                              <div key={m.label} className="rounded-xl px-3 py-2.5"
                                style={{
                                  backgroundColor: (refit && m.flagged) ? 'rgba(245,166,35,0.07)' : '#FFFFFF',
                                  border: (refit && m.flagged) ? '0.5px solid rgba(245,166,35,0.3)' : '0.5px solid rgba(15,31,28,0.10)',
                                }}>
                                <p className="text-[11px] font-medium uppercase tracking-wider mb-1"
                                  style={{ color: (refit && m.flagged) ? '#B87000' : '#637068' }}>
                                  {m.label}{(refit && m.flagged) && ' ⚠'}
                                </p>
                                <p className="data-value text-base font-semibold"
                                  style={{ color: (refit && m.flagged) ? '#B87000' : '#1A2421' }}>
                                  {m.value}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        )
      })}
          </div>
        </div>
      ))}
    </div>
    </>
  )
}

// ─── Local Bike Shops ─────────────────────────────────────────────────────────

function LocalBikeShops() {
  const [state, setState] = useState({ status: 'idle', shops: [], city: '' })

  function findShops() {
    setState({ status: 'locating', shops: [], city: '' })
    navigator.geolocation.getCurrentPosition(
      async ({ coords: { latitude: lat, longitude: lon } }) => {
        setState(s => ({ ...s, status: 'loading' }))
        try {
          const query = `[out:json][timeout:15];(node["shop"="bicycle"](around:12000,${lat},${lon});way["shop"="bicycle"](around:12000,${lat},${lon}););out center 8;`
          const res   = await fetch('https://overpass-api.de/api/interpreter', {
            method: 'POST', body: query,
          })
          const data  = await res.json()
          const shops = data.elements.map(el => {
            const t = el.tags ?? {}
            return {
              name:    t.name ?? 'Bike Shop',
              address: [t['addr:housenumber'], t['addr:street'], t['addr:city']].filter(Boolean).join(' ') || null,
              phone:   t.phone ?? t['contact:phone'] ?? null,
              email:   t.email ?? t['contact:email'] ?? null,
              website: t.website ?? t['contact:website'] ?? null,
              lat:     el.lat ?? el.center?.lat ?? lat,
              lon:     el.lon ?? el.center?.lon ?? lon,
            }
          })
          // rough city from reverse geocode using Nominatim (free, no key)
          const geo  = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`)
          const geoJ = await geo.json()
          const city = geoJ.address?.city ?? geoJ.address?.town ?? geoJ.address?.county ?? ''
          setState({ status: 'done', shops, city })
        } catch {
          setState({ status: 'error', shops: [], city: '' })
        }
      },
      () => setState({ status: 'denied', shops: [], city: '' })
    )
  }

  return (
    <div className="card p-5 flex-1 min-w-0">
      <div className="flex items-end justify-between mb-4">
        <div>
          <p className="section-title mb-0.5">Local Bike Shops</p>
          {state.city && <p className="text-xs" style={{ color: '#637068' }}>Near {state.city}</p>}
        </div>
        {state.status !== 'loading' && state.status !== 'locating' && (
          <button onClick={findShops} className="btn-ghost text-xs px-3 py-1.5 rounded-full flex items-center gap-1.5">
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
              <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.3"/>
              <circle cx="6" cy="6" r="1.5" fill="currentColor"/>
            </svg>
            {state.status === 'done' ? 'Refresh' : 'Find shops near me'}
          </button>
        )}
      </div>

      {/* States */}
      {(state.status === 'locating' || state.status === 'loading') && (
        <div className="flex items-center gap-2 py-6 justify-center" style={{ color: '#637068' }}>
          <div className="w-4 h-4 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--color-accent)', borderTopColor: 'transparent' }} />
          <span className="text-sm">{state.status === 'locating' ? 'Getting your location…' : 'Searching for shops…'}</span>
        </div>
      )}
      {state.status === 'idle' && (
        <div className="rounded-xl py-8 text-center" style={{ backgroundColor: 'rgba(15,31,28,0.03)', border: '0.5px dashed var(--color-border)' }}>
          <p className="text-sm font-medium mb-1">Find nearby shops</p>
          <p className="text-xs" style={{ color: '#637068' }}>Click above to search for bike shops within 12 km</p>
        </div>
      )}
      {state.status === 'denied' && (
        <p className="text-xs py-4 text-center" style={{ color: '#637068' }}>Location access was denied. Enable it in your browser to use this feature.</p>
      )}
      {state.status === 'error' && (
        <p className="text-xs py-4 text-center" style={{ color: '#637068' }}>Couldn&apos;t load shops. Check your connection and try again.</p>
      )}
      {state.status === 'done' && state.shops.length === 0 && (
        <p className="text-xs py-4 text-center" style={{ color: '#637068' }}>No bike shops found in OpenStreetMap within 12 km. Try a local search instead.</p>
      )}
      {state.status === 'done' && state.shops.length > 0 && (
        <div className="space-y-2">
          {state.shops.map((shop, i) => (
            <div key={i} className="rounded-xl px-4 py-3" style={{ backgroundColor: 'rgba(15,31,28,0.03)', border: '0.5px solid rgba(15,31,28,0.08)' }}>
              <p className="text-sm font-semibold mb-0.5" style={{ color: '#1A2421' }}>{shop.name}</p>
              {shop.address && <p className="text-xs mb-1" style={{ color: '#637068' }}>{shop.address}</p>}
              <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                {shop.phone && (
                  <a href={`tel:${shop.phone}`} className="text-xs font-medium flex items-center gap-1" style={{ color: 'var(--color-accent-dim)' }}>
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M2 2.5C2.5 2 3.5 1.5 4 2l1.5 2L4 5.5C4.5 6.5 5.5 7.5 6.5 8l1.5-1.5 2 1.5c.5.5 0 1.5-.5 2C6 12 0 6 2 2.5z" stroke="currentColor" strokeWidth="1.2"/></svg>
                    {shop.phone}
                  </a>
                )}
                {shop.email && (
                  <a href={`mailto:${shop.email}`} className="text-xs font-medium flex items-center gap-1" style={{ color: 'var(--color-accent-dim)' }}>
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><rect x="1" y="2.5" width="10" height="7" rx="1" stroke="currentColor" strokeWidth="1.2"/><path d="M1 3l5 4 5-4" stroke="currentColor" strokeWidth="1.2"/></svg>
                    {shop.email}
                  </a>
                )}
                {shop.website && (
                  <a href={shop.website} target="_blank" rel="noopener noreferrer" className="text-xs font-medium flex items-center gap-1" style={{ color: 'var(--color-accent-dim)' }}>
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.2"/><path d="M6 1.5C6 1.5 4 4 4 6s2 4.5 2 4.5M6 1.5C6 1.5 8 4 8 6s-2 4.5-2 4.5M1.5 6h9" stroke="currentColor" strokeWidth="1.2"/></svg>
                    Website
                  </a>
                )}
                <a href={`https://www.google.com/maps/search/bike+shop/@${shop.lat},${shop.lon},15z`} target="_blank" rel="noopener noreferrer"
                  className="text-xs font-medium flex items-center gap-1" style={{ color: '#637068' }}>
                  <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M6 1C4.07 1 2.5 2.57 2.5 4.5c0 2.78 3.5 6.5 3.5 6.5s3.5-3.72 3.5-6.5C9.5 2.57 7.93 1 6 1z" stroke="currentColor" strokeWidth="1.2"/><circle cx="6" cy="4.5" r="1.2" stroke="currentColor" strokeWidth="1.2"/></svg>
                  Map
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── DIY Maintenance ──────────────────────────────────────────────────────────

function DIYMaintenance() {
  return (
    <div className="card p-5 flex-1 min-w-0">
      <p className="section-title mb-0.5">Do It Yourself</p>
      <p className="text-xs mb-4" style={{ color: '#637068' }}>Step-by-step video guides for key maintenance tasks</p>
      <div className="space-y-1.5">
        {DIY_TASKS.map(task => (
          <a
            key={task.title}
            href={`https://www.youtube.com/results?search_query=${task.query}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors group"
            style={{ border: '0.5px solid rgba(15,31,28,0.08)', backgroundColor: 'rgba(15,31,28,0.02)' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(15,31,28,0.05)'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = 'rgba(15,31,28,0.02)'}
          >
            <span className="text-base shrink-0">{task.icon}</span>
            <span className="text-sm font-medium flex-1" style={{ color: '#1A2421' }}>{task.title}</span>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ color: '#E85555', shrink: 0 }}>
              <path d="M9 6L4.5 3v6L9 6z" fill="currentColor"/>
              <rect x="1" y="1" width="10" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.2"/>
            </svg>
          </a>
        ))}
      </div>
    </div>
  )
}

// ─── Bike Builds icons ───────────────────────────────────────────────────────

function IconMyEquipment({ size = 56 }) {
  return (
    <svg width={size} height={size * 0.78} viewBox="0 0 56 44" fill="none" aria-hidden="true">
      <path d="M6 28 C6 14 14 4 28 3 C42 2 50 12 50 24 L50 28 L34 32 C31 34 29 35 26 35 C20 35 14 32 10 29 Z"
        fill="currentColor"/>
      <path d="M15 13 L24 10" stroke="white" strokeWidth="2.5" strokeLinecap="round" opacity="0.7"/>
      <path d="M20 9 L34 6"  stroke="white" strokeWidth="2.5" strokeLinecap="round" opacity="0.7"/>
      <path d="M31 5 L42 8"  stroke="white" strokeWidth="2.5" strokeLinecap="round" opacity="0.7"/>
      <path d="M10 29 C8 31 7 33 6 36" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
    </svg>
  )
}

function IconMyBikes({ size = 64 }) {
  return (
    <svg width={size} height={size * 0.69} viewBox="0 0 64 44" fill="none" aria-hidden="true">
      <circle cx="13" cy="31" r="10" stroke="currentColor" strokeWidth="3.5" fill="none"/>
      <circle cx="51" cy="31" r="10" stroke="currentColor" strokeWidth="3.5" fill="none"/>
      <path d="M13 31 L24 10 L36 10 L32 22 L51 31" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      <path d="M24 10 L32 31" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" fill="none"/>
      <path d="M36 10 C38 10 40 8 40 6" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none"/>
      <path d="M20 8 L28 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
    </svg>
  )
}

function IconBikeBuilds({ size = 52 }) {
  return (
    <svg width={size * 0.85} height={size} viewBox="0 0 44 52" fill="none" aria-hidden="true">
      <path d="M22 40 L8 50" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"/>
      <path d="M22 40 L36 50" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"/>
      <path d="M8 50 L36 50"  stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"/>
      <path d="M22 40 L22 16" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"/>
      <path d="M22 22 L28 16" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
      <path d="M12 8 L26 2 L38 14 L24 20 Z" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      <path d="M38 14 L42 20 M38 14 L42 10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
    </svg>
  )
}

// ─── Bike Builds section ──────────────────────────────────────────────────────

const PART_TYPES = ['Frameset', 'Frame', 'Fork', 'Groupset', 'Rear Derailleur', 'Front Derailleur', 'Shifters', 'Crankset', 'Cassette', 'Chain', 'Wheels', 'Tires', 'Saddle', 'Seatpost', 'Cockpit', 'Handlebars', 'Stem', 'Bar Tape', 'Pedals', 'Brakes', 'Rotor', 'Bottom Bracket', 'Battery', 'Headset', 'Other']

function getPartImage(part) {
  const n = `${part.name} ${part.brand} ${part.type}`.toLowerCase()
  if (n.includes('enve'))                                      return '/parts/wheels/enve.png'
  if (n.includes('zipp'))                                      return '/parts/wheels/zipp.png'
  if (n.includes('roval'))                                     return '/parts/wheels/roval.png'
  if (n.includes('groupset') || n.includes('group set'))       return '/parts/shimano/groupset.png'
  if (n.includes('chain'))                                     return '/parts/shimano/chain.png'
  if (n.includes('cassette'))                                  return '/parts/shimano/cassette.png'
  if (n.includes('brake pad'))                                 return '/parts/shimano/brake-pads.png'
  if (n.includes('press fit') || n.includes('pressfit'))       return '/parts/shimano/bottom-bracket-pf.png'
  if (n.includes('bottom bracket') || n.includes('bsa bb'))   return '/parts/shimano/bottom-bracket-bsa.png'
  if (n.includes('crankset') || n.includes('crank arm'))       return '/parts/shimano/crankset.png'
  if (n.includes('battery'))                                   return '/parts/shimano/battery.png'
  if (n.includes('rotor') || n.includes('disc rotor'))         return '/parts/shimano/rotor.png'
  if (n.includes('caliper'))                                   return '/parts/shimano/caliper.png'
  if (n.includes('lever') || n.includes('shifter') || n.includes('sti')) return '/parts/shimano/levers.png'
  if (n.includes('rear derailleur') || n.includes('rear der')) return '/parts/shimano/rear-derailleur.png'
  if (n.includes('front derailleur') || n.includes('front der')) return '/parts/shimano/front-derailleur.png'
  return null
}

const PART_TYPE_COLOR = {
  Frameset: '#1459BB', Frame: '#1B6FD8', Fork: '#2B8BE0',
  Groupset: '#7C5CBF', 'Rear Derailleur': '#6A4AB0', 'Front Derailleur': '#8C6AD0',
  Shifters: '#A07FE0', Crankset: '#9B7FD4', 'Bottom Bracket': '#B898E8',
  Cassette: '#C07A3A', Chain: '#B8862A', Wheels: '#E85555', Tires: '#C04040',
  Saddle: '#00C896', Seatpost: '#00A87E',
  Cockpit: '#E5920A', Handlebars: '#F5A623', Stem: '#D48C10',
  'Bar Tape': '#E05580', Pedals: '#637068', Brakes: '#4A8A7A', Headset: '#8A6A4A', Other: '#9AA4A0',
}

const INITIAL_PARTS = [
  { id: 'p1', name: 'Shimano Dura-Ace R9200 Groupset', type: 'Groupset', brand: 'Shimano', cost: 2800, status: 'owned', condition: 'New in box', note: 'Bought on sale — waiting for the right frame.' },
  { id: 'p2', name: 'Enve SES 4.5 Carbon Wheelset', type: 'Wheels', brand: 'Enve', cost: 3200, status: 'owned', condition: 'New', note: '25mm internal width, clincher.' },
  { id: 'p3', name: 'Shimano Dura-Ace Cassette 11-30T', type: 'Cassette', brand: 'Shimano', cost: 280, status: 'owned', condition: 'New', note: '12-speed CS-R9200.' },
  { id: 'p4', name: 'Shimano Dura-Ace R9200 Chain', type: 'Chain', brand: 'Shimano', cost: 55, status: 'owned', condition: 'New', note: '' },
  { id: 'p5', name: 'Specialized Aethos Frameset', type: 'Frameset', brand: 'Specialized', cost: 3500, status: 'wishlist', condition: '', note: 'S-Works carbon, size 54. Target for next season build.' },
  { id: 'p6', name: 'Fizik Antares R1 Saddle', type: 'Saddle', brand: 'Fizik', cost: 340, status: 'owned', condition: 'Lightly used', note: '' },
  { id: 'p7', name: 'Shimano RT-MT800 Rotors', type: 'Rotor', brand: 'Shimano', cost: 90, status: 'owned', condition: 'New', note: '160mm front + rear pair.' },
]

// Expandable slot groups — merged ↔ split toggle per build
const SLOT_GROUPS = {
  frameset: {
    label: 'Frameset',  mergedSlot: 'Frameset',
    splitSlots: ['Frame', 'Fork'],  defaultExpanded: false,
  },
  groupset: {
    label: 'Groupset',  mergedSlot: 'Groupset',
    splitSlots: ['Rear Derailleur', 'Front Derailleur', 'Shifters', 'Crankset', 'Bottom Bracket'],
    defaultExpanded: false,
  },
  cockpit: {
    label: 'Cockpit',   mergedSlot: 'Cockpit',
    splitSlots: ['Handlebars', 'Stem'],  defaultExpanded: true,
  },
}

// Reverse-lookup: any slot name → its group key (if it belongs to one)
const SLOT_TO_GROUP = Object.fromEntries(
  Object.entries(SLOT_GROUPS).flatMap(([k, g]) =>
    [g.mergedSlot, ...g.splitSlots].map(s => [s, k])
  )
)

// Build templates use merged slot names; SLOT_GROUPS controls expand/collapse
const BUILD_TEMPLATES = {
  Road:           ['Frameset', 'Groupset', 'Cassette', 'Chain', 'Wheels', 'Tires', 'Saddle', 'Seatpost', 'Cockpit', 'Bar Tape', 'Pedals'],
  TT:             ['Frameset', 'Groupset', 'Cassette', 'Chain', 'Wheels', 'Tires', 'Saddle', 'Seatpost', 'Aero Bars', 'Pedals'],
  Gravel:         ['Frameset', 'Groupset', 'Cassette', 'Chain', 'Wheels', 'Tires', 'Saddle', 'Seatpost', 'Cockpit', 'Bar Tape', 'Pedals'],
  'Mountain Bike':['Frameset', 'Groupset', 'Cassette', 'Chain', 'Wheels', 'Tires', 'Saddle', 'Seatpost', 'Cockpit', 'Grips', 'Pedals', 'Brakes'],
}

const PART_PRICE_EST = {
  Frameset:            '$1,200–$9,000', Frame:              '$800–$8,000',
  Fork:                '$200–$1,200',   Groupset:           '$500–$3,500',
  'Rear Derailleur':   '$80–$700',      'Front Derailleur': '$40–$250',
  Shifters:            '$150–$600',     Crankset:           '$150–$800',
  'Bottom Bracket':    '$30–$200',      Cassette:           '$40–$400',
  Chain:               '$25–$80',       Wheels:             '$400–$4,000',
  Tires:               '$40–$200 ea',   Saddle:             '$80–$500',
  Seatpost:            '$40–$600',      Cockpit:            '$100–$800',
  Handlebars:          '$50–$500',      Stem:               '$30–$300',
  'Bar Tape':          '$15–$60',       Pedals:             '$30–$500',
  'Aero Bars':         '$150–$800',     Grips:              '$15–$60',
  Brakes:              '$80–$400',
}

function shopUrl(slotType) {
  return `https://duckduckgo.com/?q=${encodeURIComponent(`cycling ${slotType} buy`)}`
}

const INITIAL_BUILDS = [
  {
    id: 'b1',
    name: 'Lightweight Climber',
    budget: 10000,
    bikeType: 'Road',
    expandedGroups: ['cockpit'], // cockpit default is split (Handlebars + Stem separate)
    slots: { Frameset: 'p5', Groupset: 'p1', Wheels: 'p2', Cassette: 'p3', Chain: 'p4', Saddle: 'p6' },
  },
]

function BikeBuildSection() {
  const [parts,        setParts]        = useState(INITIAL_PARTS)
  const [builds,       setBuilds]       = useState(INITIAL_BUILDS)
  const [buildOpen,    setBuildOpen]    = useState('b1')
  const [addingPart,   setAddingPart]   = useState(false)
  const [showNewBuild, setShowNewBuild] = useState(false)
  const [assigningSlot, setAssigningSlot] = useState(null) // { buildId, slotType }
  const [draggingPartId, setDraggingPartId] = useState(null)
  const [dragOverSlot, setDragOverSlot]   = useState(null) // { buildId, slotType }
  const [editingCost,   setEditingCost]   = useState(null) // { partId, value }
  const [newPart,      setNewPart]      = useState({ name: '', type: 'Frame', brand: '', cost: '', status: 'owned', condition: '', note: '' })
  const [newBuild,     setNewBuild]     = useState({ name: '', budget: '', bikeType: 'Road' })

  function addPart() {
    if (!newPart.name.trim()) return
    const part = { ...newPart, id: `p-${Date.now()}`, cost: Number(newPart.cost) || 0 }
    setParts(prev => [...prev, part])
    setNewPart({ name: '', type: 'Frame', brand: '', cost: '', status: 'owned', condition: '', note: '' })
    setAddingPart(false)
  }

  function removePart(id) {
    setParts(prev => prev.filter(p => p.id !== id))
    setBuilds(prev => prev.map(b => {
      const slots = { ...b.slots }
      Object.keys(slots).forEach(k => { if (slots[k] === id) delete slots[k] })
      return { ...b, slots }
    }))
  }

  function createBuild() {
    if (!newBuild.name.trim()) return
    const build = {
      id: `b-${Date.now()}`,
      name: newBuild.name.trim(),
      budget: Number(newBuild.budget) || 0,
      bikeType: newBuild.bikeType,
      slots: {},
    }
    setBuilds(prev => [...prev, build])
    setBuildOpen(build.id)
    setNewBuild({ name: '', budget: '', bikeType: 'Road' })
    setShowNewBuild(false)
  }

  function assignSlot(buildId, slotType, partId) {
    setBuilds(prev => prev.map(b => {
      if (b.id !== buildId) return b
      const slots = { ...b.slots }
      if (partId === null) { delete slots[slotType] } else { slots[slotType] = partId }
      return { ...b, slots }
    }))
    setAssigningSlot(null)
  }

  function toggleGroup(buildId, groupKey) {
    setBuilds(prev => prev.map(b => {
      if (b.id !== buildId) return b
      const expandedGroups = b.expandedGroups ?? []
      const isExpanded = expandedGroups.includes(groupKey)
      const group = SLOT_GROUPS[groupKey]
      const slots = { ...b.slots }
      if (isExpanded) {
        group.splitSlots.forEach(s => delete slots[s])
      } else {
        delete slots[group.mergedSlot]
      }
      return {
        ...b,
        slots,
        expandedGroups: isExpanded
          ? expandedGroups.filter(g => g !== groupKey)
          : [...expandedGroups, groupKey],
      }
    }))
  }

  const ownedParts    = parts.filter(p => p.status === 'owned')
  const wishlistParts = parts.filter(p => p.status === 'wishlist')

  return (
    <div>
      {/* ── New Build Modal ── */}
      {showNewBuild && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(10,22,40,0.55)', backdropFilter: 'blur(4px)' }}
          onClick={e => { if (e.target === e.currentTarget) setShowNewBuild(false) }}>
          <div className="w-full max-w-sm rounded-2xl p-6"
            style={{ backgroundColor: '#FFFFFF', boxShadow: '0 8px 40px rgba(15,31,28,0.18)' }}>
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="section-title mb-0.5">New Build</p>
                <p className="font-semibold text-base">Plan your build</p>
              </div>
              <button onClick={() => setShowNewBuild(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
                style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: '#637068' }}>✕</button>
            </div>
            <div className="space-y-4">
              <div>
                <p className="section-title mb-2">Build name</p>
                <input autoFocus value={newBuild.name} onChange={e => setNewBuild(b => ({ ...b, name: e.target.value }))}
                  placeholder="e.g. Dream Aero Build"
                  className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                  style={{ border: '0.5px solid rgba(15,31,28,0.14)', backgroundColor: 'rgba(15,31,28,0.02)', color: '#1A2421' }}
                  onKeyDown={e => { if (e.key === 'Enter' && newBuild.name.trim()) createBuild() }}/>
              </div>
              <div>
                <p className="section-title mb-2">Budget</p>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold" style={{ color: '#637068' }}>$</span>
                  <input type="number" min="0" value={newBuild.budget}
                    onChange={e => setNewBuild(b => ({ ...b, budget: e.target.value }))}
                    placeholder="0"
                    className="w-full rounded-xl pl-7 pr-3 py-2.5 text-sm outline-none data-value"
                    style={{ border: '0.5px solid rgba(15,31,28,0.14)', backgroundColor: 'rgba(15,31,28,0.02)', color: '#1A2421' }}/>
                </div>
              </div>
              <div>
                <p className="section-title mb-2">Bike type</p>
                <div className="grid grid-cols-2 gap-2">
                  {Object.keys(BUILD_TEMPLATES).map(t => (
                    <button key={t} onClick={() => setNewBuild(b => ({ ...b, bikeType: t }))}
                      className="px-3 py-2 rounded-xl text-sm font-medium text-left transition-all"
                      style={{
                        border: `0.5px solid ${newBuild.bikeType === t ? '#0A1628' : 'rgba(15,31,28,0.10)'}`,
                        backgroundColor: newBuild.bikeType === t ? 'rgba(10,22,40,0.05)' : 'transparent',
                        color: newBuild.bikeType === t ? '#1A2421' : '#637068',
                      }}>{t}</button>
                  ))}
                </div>
              </div>
              <button onClick={createBuild} disabled={!newBuild.name.trim()}
                className="btn-primary w-full justify-center mt-2"
                style={{ opacity: newBuild.name.trim() ? 1 : 0.4 }}>
                Create build
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-5" style={{ gridTemplateColumns: '1fr 1.4fr' }}>

        {/* ── Parts Inventory ── */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="section-title mb-0">Parts Inventory</p>
              <p className="text-xs mt-0.5" style={{ color: '#637068' }}>{ownedParts.length} owned · {wishlistParts.length} on wishlist</p>
            </div>
            <button onClick={() => setAddingPart(v => !v)}
              className="btn-primary text-xs px-3 py-1.5 rounded-full flex items-center gap-1.5">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M5 1v8M1 5h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
              Add Part
            </button>
          </div>

          {/* Add part form */}
          {addingPart && (
            <div className="card p-4 mb-3">
              <p className="section-title mb-3">New Part</p>
              <div className="space-y-2.5">
                <div className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-semibold mb-1" style={{ color: '#637068' }}>Part Type</p>
                    <select value={newPart.type} onChange={e => setNewPart(p => ({ ...p, type: e.target.value }))}
                      className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                      style={{ border: '0.5px solid rgba(15,31,28,0.12)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }}>
                      {PART_TYPES.map(t => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-semibold mb-1" style={{ color: '#637068' }}>Status</p>
                    <div className="flex gap-2 pt-1">
                      {['owned', 'wishlist'].map(s => (
                        <button key={s} onClick={() => setNewPart(p => ({ ...p, status: s }))}
                          className="flex-1 rounded-xl py-1.5 text-xs font-semibold capitalize transition-all"
                          style={{
                            backgroundColor: newPart.status === s ? (s === 'owned' ? 'rgba(0,200,150,0.12)' : 'rgba(245,166,35,0.12)') : 'rgba(15,31,28,0.03)',
                            color: newPart.status === s ? (s === 'owned' ? '#00A87E' : '#B87000') : '#637068',
                            border: `0.5px solid ${newPart.status === s ? (s === 'owned' ? 'rgba(0,200,150,0.3)' : 'rgba(245,166,35,0.3)') : 'rgba(15,31,28,0.10)'}`,
                          }}>
                          {s === 'owned' ? 'Owned' : 'Wishlist'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider font-semibold mb-1" style={{ color: '#637068' }}>Part Name</p>
                  <input autoFocus value={newPart.name} onChange={e => setNewPart(p => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Shimano Dura-Ace R9200 groupset"
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: '0.5px solid rgba(15,31,28,0.12)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }}/>
                </div>
                <div className="grid gap-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-semibold mb-1" style={{ color: '#637068' }}>Brand</p>
                    <input value={newPart.brand} onChange={e => setNewPart(p => ({ ...p, brand: e.target.value }))}
                      placeholder="e.g. Shimano"
                      className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                      style={{ border: '0.5px solid rgba(15,31,28,0.12)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }}/>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-semibold mb-1" style={{ color: '#637068' }}>Cost (USD)</p>
                    <input type="number" min="0" value={newPart.cost} onChange={e => setNewPart(p => ({ ...p, cost: e.target.value }))}
                      placeholder="0"
                      className="w-full rounded-xl px-3 py-2 text-sm outline-none data-value"
                      style={{ border: '0.5px solid rgba(15,31,28,0.12)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }}/>
                  </div>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider font-semibold mb-1" style={{ color: '#637068' }}>Condition / Notes</p>
                  <input value={newPart.note} onChange={e => setNewPart(p => ({ ...p, note: e.target.value }))}
                    placeholder="New in box, used, etc."
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: '0.5px solid rgba(15,31,28,0.12)', backgroundColor: 'rgba(15,31,28,0.03)', color: '#1A2421' }}/>
                </div>
                <div className="flex gap-2 pt-1">
                  <button onClick={addPart} disabled={!newPart.name.trim()}
                    className="btn-primary flex-1 justify-center text-sm"
                    style={{ opacity: newPart.name.trim() ? 1 : 0.4 }}>
                    Add to inventory
                  </button>
                  <button onClick={() => setAddingPart(false)} className="btn-ghost px-4 text-sm rounded-xl">Cancel</button>
                </div>
              </div>
            </div>
          )}

          {/* Parts list */}
          {['owned', 'wishlist'].map(status => {
            const filtered = parts.filter(p => p.status === status)
            if (filtered.length === 0) return null
            return (
              <div key={status} className="mb-4">
                <p className="text-[10px] uppercase tracking-wider font-semibold mb-2 px-1"
                  style={{ color: status === 'owned' ? '#00A87E' : '#B87000' }}>
                  {status === 'owned' ? 'Owned' : 'Wishlist'}
                </p>
                <div className="card overflow-hidden">
                  {filtered.map((part, i) => {
                    const img = getPartImage(part)
                    const isDragging = draggingPartId === part.id
                    return (
                      <div key={part.id}
                        draggable
                        onDragStart={e => { e.dataTransfer.setData('partId', part.id); setDraggingPartId(part.id) }}
                        onDragEnd={() => setDraggingPartId(null)}
                        style={{
                          borderTop: i > 0 ? '0.5px solid rgba(15,31,28,0.07)' : 'none',
                          opacity: isDragging ? 0.45 : 1,
                          cursor: 'grab',
                          transition: 'opacity 0.15s',
                        }}
                        className="px-4 py-3 flex items-center gap-3">
                        {img ? (
                          <div className="shrink-0 flex items-center justify-center rounded-xl overflow-hidden"
                            style={{ width: 52, height: 52, backgroundColor: 'rgba(15,31,28,0.03)', border: '0.5px solid rgba(15,31,28,0.07)' }}>
                            <img src={img} alt={part.type} style={{ width: 44, height: 44, objectFit: 'contain' }} draggable={false}/>
                          </div>
                        ) : (
                          <span className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: PART_TYPE_COLOR[part.type] ?? '#9AA4A0' }}/>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <p className="text-sm font-medium" style={{ color: '#1A2421' }}>{part.name}</p>
                            <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full"
                              style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: '#637068' }}>
                              {part.type}
                            </span>
                          </div>
                          {part.note && <p className="text-xs mt-0.5" style={{ color: '#637068' }}>{part.note}</p>}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            {part.status === 'owned' && (
                              <p className="text-[9px] uppercase tracking-wider font-semibold" style={{ color: '#9AA4A0' }}>Value</p>
                            )}
                            {editingCost?.partId === part.id ? (
                              <input
                                autoFocus
                                type="number"
                                min="0"
                                value={editingCost.value}
                                onChange={e => setEditingCost(c => ({ ...c, value: e.target.value }))}
                                onBlur={() => {
                                  setParts(prev => prev.map(p => p.id === part.id ? { ...p, cost: Number(editingCost.value) || 0 } : p))
                                  setEditingCost(null)
                                }}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') e.currentTarget.blur()
                                  if (e.key === 'Escape') setEditingCost(null)
                                }}
                                className="data-value text-sm font-semibold text-right outline-none rounded-lg px-2 py-0.5"
                                style={{ width: 88, border: '0.5px solid rgba(0,200,150,0.4)', backgroundColor: 'rgba(0,200,150,0.06)', color: '#1A2421' }}
                              />
                            ) : (
                              <button
                                onClick={() => setEditingCost({ partId: part.id, value: part.cost })}
                                title="Click to edit"
                                className="data-value text-sm font-semibold transition-colors"
                                style={{ color: part.status === 'owned' ? '#637068' : '#1A2421', background: 'none', border: 'none', cursor: 'text', padding: 0 }}>
                                {part.cost > 0 ? `$${part.cost.toLocaleString()}` : <span style={{ color: '#B0BAB7' }}>Add price</span>}
                              </button>
                            )}
                          </div>
                          <button onClick={() => removePart(part.id)}
                            className="w-6 h-6 rounded-full flex items-center justify-center opacity-30 hover:opacity-70 transition-opacity"
                            style={{ color: '#637068' }}>
                            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                              <path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                            </svg>
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}

          {parts.length === 0 && (
            <div className="card px-6 py-10 text-center">
              <p className="text-sm font-medium mb-1">No parts yet</p>
              <p className="text-xs" style={{ color: '#637068' }}>Add parts you own or want to buy, then assign them to a build slot.</p>
            </div>
          )}
        </div>

        {/* ── Build Projects ── */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="section-title mb-0">Build Projects</p>
              <p className="text-xs mt-0.5" style={{ color: '#637068' }}>{builds.length} build{builds.length !== 1 ? 's' : ''}</p>
            </div>
            <button onClick={() => setShowNewBuild(true)}
              className="btn-primary text-xs px-3 py-1.5 rounded-full flex items-center gap-1.5">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M5 1v8M1 5h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
              New Build
            </button>
          </div>

          <div className="space-y-3">
            {builds.map(build => {
              const isOpen        = buildOpen === build.id
              const expandedGroups = build.expandedGroups ?? []
              // Expand template slots based on which groups are split
              const effectiveSlots = (BUILD_TEMPLATES[build.bikeType] ?? []).flatMap(tSlot => {
                const gk = SLOT_TO_GROUP[tSlot]
                const g  = gk ? SLOT_GROUPS[gk] : null
                return g && g.mergedSlot === tSlot && expandedGroups.includes(gk) ? g.splitSlots : [tSlot]
              })
              const assigned    = effectiveSlots.map(s => ({ slot: s, part: parts.find(p => p.id === build.slots[s]) ?? null }))
              // Only wishlist parts count toward spend — owned parts are already paid for
              const stillNeeded = assigned.reduce((sum, { part }) => sum + (part?.status === 'wishlist' ? (part.cost ?? 0) : 0), 0)
              const ownedValue  = assigned.reduce((sum, { part }) => sum + (part?.status === 'owned'    ? (part.cost ?? 0) : 0), 0)
              const budget      = build.budget || 0
              const remaining   = budget - stillNeeded
              const overBudget  = budget > 0 && remaining < 0
              const filledCount = assigned.filter(({ part }) => part !== null).length
              const fillPct     = effectiveSlots.length > 0 ? Math.round(filledCount / effectiveSlots.length * 100) : 0
              const budgetPct   = budget > 0 ? Math.min(Math.round(stillNeeded / budget * 100), 100) : 0

              return (
                <div key={build.id} className="card overflow-hidden">
                  {/* Build header */}
                  <button onClick={() => setBuildOpen(b => b === build.id ? null : build.id)}
                    className="w-full flex items-center gap-4 px-5 py-4 text-left"
                    style={{ borderBottom: isOpen ? '0.5px solid rgba(15,31,28,0.08)' : 'none' }}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold" style={{ color: '#1A2421' }}>{build.name}</p>
                        <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: '#637068' }}>
                          {build.bikeType}
                        </span>
                      </div>
                      <p className="text-xs mt-0.5" style={{ color: '#637068' }}>
                        {filledCount}/{effectiveSlots.length} slots filled
                        {budget > 0 && <span> · Budget <span className="data-value">${budget.toLocaleString()}</span></span>}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ width: 48, backgroundColor: 'rgba(15,31,28,0.08)' }}>
                        <div className="h-full rounded-full" style={{ width: `${fillPct}%`, backgroundColor: '#00C896' }}/>
                      </div>
                      <span className="data-value text-xs" style={{ color: '#637068' }}>{fillPct}%</span>
                    </div>
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none"
                      style={{ color: '#637068', transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }}>
                      <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </button>

                  {isOpen && (
                    <div className="p-4 space-y-4">


                      {/* Budget bar */}
                      {budget > 0 && (
                        <div className="rounded-xl p-3 space-y-3"
                          style={{ backgroundColor: 'rgba(15,31,28,0.02)', border: '0.5px solid rgba(15,31,28,0.07)' }}>
                          <div className="grid gap-3" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr' }}>
                            <div>
                              <p className="section-title mb-1">Budget</p>
                              <p className="data-value text-base font-semibold" style={{ color: '#1A2421' }}>${budget.toLocaleString()}</p>
                            </div>
                            <div>
                              <p className="section-title mb-1">Owned Value</p>
                              <p className="data-value text-base font-semibold" style={{ color: '#637068' }}>${ownedValue.toLocaleString()}</p>
                            </div>
                            <div>
                              <p className="section-title mb-1">Still to Buy</p>
                              <p className="data-value text-base font-semibold" style={{ color: overBudget ? '#C02020' : '#1A2421' }}>${stillNeeded.toLocaleString()}</p>
                            </div>
                            <div>
                              <p className="section-title mb-1">{overBudget ? 'Over by' : 'Remaining'}</p>
                              <p className="data-value text-base font-semibold"
                                style={{ color: overBudget ? '#C02020' : remaining === 0 ? '#637068' : '#00A87E' }}>
                                ${Math.abs(remaining).toLocaleString()}
                              </p>
                            </div>
                          </div>
                          <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(15,31,28,0.08)' }}>
                            <div className="h-full rounded-full transition-all"
                              style={{ width: `${budgetPct}%`, backgroundColor: overBudget ? '#C02020' : '#00C896' }}/>
                          </div>
                        </div>
                      )}

                      {/* Slots — compact row list */}
                      <div className="rounded-xl overflow-hidden"
                        style={{ border: '0.5px solid rgba(15,31,28,0.10)' }}>
                        <p className="section-title px-3 pt-2.5 pb-1.5"
                          style={{ borderBottom: '0.5px solid rgba(15,31,28,0.07)' }}>Build slots</p>
                        {(() => {
                          // Render one row for a slot
                          const renderRow = (slot, indented = false) => {
                            const part = parts.find(p => p.id === build.slots[slot]) ?? null
                            const img = part ? getPartImage(part) : null
                            const isAssigning = assigningSlot?.buildId === build.id && assigningSlot?.slotType === slot
                            const isOver = dragOverSlot?.buildId === build.id && dragOverSlot?.slotType === slot
                            const matchingParts = parts.filter(p => p.type === slot)
                            const dotColor = PART_TYPE_COLOR[slot] ?? '#9AA4A0'

                            return (
                              <div key={slot} className="relative"
                                onDragOver={e => { if (!part) { e.preventDefault(); setDragOverSlot({ buildId: build.id, slotType: slot }) } }}
                                onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDragOverSlot(null) }}
                                onDrop={e => {
                                  e.preventDefault()
                                  const partId = e.dataTransfer.getData('partId')
                                  if (partId) assignSlot(build.id, slot, partId)
                                  setDragOverSlot(null)
                                }}
                                style={{
                                  borderBottom: '0.5px solid rgba(15,31,28,0.06)',
                                  backgroundColor: isOver ? 'rgba(0,200,150,0.04)' : 'transparent',
                                  transition: 'background-color 0.1s',
                                }}>
                                <div className="flex items-center gap-2.5"
                                  style={{ padding: indented ? '7px 12px 7px 20px' : '7px 12px' }}>
                                  {/* Color dot */}
                                  <span className="shrink-0 rounded-full"
                                    style={{ width: 6, height: 6, backgroundColor: part ? dotColor : '#D4DAD8' }}/>
                                  {/* Slot label */}
                                  <p className="shrink-0 font-semibold uppercase tracking-wider"
                                    style={{ fontSize: 9, color: part ? '#8A9490' : '#B8C2BE', width: 88 }}>{slot}</p>
                                  {/* Part name / empty state */}
                                  {part ? (
                                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                      {img && <img src={img} alt="" draggable={false}
                                        style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0,
                                          filter: part.status === 'wishlist' ? 'grayscale(0.4) opacity(0.65)' : 'none' }}/>}
                                      <p className="text-xs font-medium truncate" style={{ color: '#1A2421' }} title={part.name}>
                                        {part.name}
                                      </p>
                                    </div>
                                  ) : (
                                    <p className="text-xs flex-1 min-w-0 truncate" style={{ color: isOver ? '#00A87E' : '#C0CAC6' }}>
                                      {isOver ? 'Drop to assign' : (PART_PRICE_EST[slot] ?? '—')}
                                    </p>
                                  )}
                                  {/* Right side */}
                                  {part ? (
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
                                        style={{
                                          backgroundColor: part.status === 'owned' ? 'rgba(0,200,150,0.10)' : 'rgba(245,166,35,0.10)',
                                          color: part.status === 'owned' ? '#00A87E' : '#B87000',
                                        }}>
                                        {part.status === 'owned' ? 'Owned' : 'Need'}
                                      </span>
                                      {part.cost > 0 && (
                                        <span className="data-value text-xs font-semibold shrink-0" style={{ color: '#637068' }}>
                                          ${part.cost.toLocaleString()}
                                        </span>
                                      )}
                                      <button onClick={() => assignSlot(build.id, slot, null)}
                                        className="w-4 h-4 flex items-center justify-center rounded-full shrink-0 opacity-30 hover:opacity-60 transition-opacity"
                                        style={{ color: '#637068' }}>
                                        <svg width="7" height="7" viewBox="0 0 7 7" fill="none">
                                          <path d="M1 1l5 5M6 1L1 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
                                        </svg>
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-2 shrink-0">
                                      {matchingParts.length > 0 && (
                                        <button onClick={() => setAssigningSlot(isAssigning ? null : { buildId: build.id, slotType: slot })}
                                          className="text-[9px] font-semibold"
                                          style={{ color: '#00A87E', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                                          Assign
                                        </button>
                                      )}
                                      <a href={shopUrl(slot)} target="_blank" rel="noopener noreferrer"
                                        className="text-[9px] font-medium"
                                        style={{ color: '#B8C2BE', textDecoration: 'none' }}
                                        onMouseEnter={e => e.currentTarget.style.color = '#637068'}
                                        onMouseLeave={e => e.currentTarget.style.color = '#B8C2BE'}>
                                        Shop →
                                      </a>
                                    </div>
                                  )}
                                </div>
                                {/* Assign dropdown */}
                                {isAssigning && (
                                  <div className="absolute right-0 z-20 rounded-xl shadow-lg"
                                    style={{ top: '100%', marginTop: 2, minWidth: 260, backgroundColor: '#FFFFFF', border: '0.5px solid rgba(15,31,28,0.12)' }}>
                                    {matchingParts.map(p => (
                                      <button key={p.id} onClick={() => assignSlot(build.id, slot, p.id)}
                                        className="w-full flex items-center gap-2 px-3 py-2 text-left"
                                        style={{ background: 'none', border: 'none', cursor: 'pointer', borderBottom: '0.5px solid rgba(15,31,28,0.06)' }}
                                        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(15,31,28,0.03)'}
                                        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                                        <span className="w-1.5 h-1.5 rounded-full shrink-0"
                                          style={{ backgroundColor: p.status === 'owned' ? '#00C896' : '#F5A623' }}/>
                                        <span className="text-xs flex-1 min-w-0 truncate" style={{ color: '#1A2421' }}>{p.name}</span>
                                        {p.cost > 0 && <span className="data-value text-xs shrink-0" style={{ color: '#637068' }}>${p.cost.toLocaleString()}</span>}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )
                          }

                          // Build ordered section list
                          const sections = []
                          let soloSlots = []
                          for (const tSlot of BUILD_TEMPLATES[build.bikeType] ?? []) {
                            const gk = SLOT_TO_GROUP[tSlot]
                            if (gk && SLOT_GROUPS[gk].mergedSlot === tSlot) {
                              if (soloSlots.length > 0) { sections.push({ type: 'solo', slots: soloSlots }); soloSlots = [] }
                              sections.push({ type: 'group', groupKey: gk })
                            } else { soloSlots.push(tSlot) }
                          }
                          if (soloSlots.length > 0) sections.push({ type: 'solo', slots: soloSlots })

                          return sections.map((section) => {
                            if (section.type === 'solo') {
                              return section.slots.map(slot => renderRow(slot, false))
                            }
                            const { groupKey } = section
                            const group = SLOT_GROUPS[groupKey]
                            const isExpanded = expandedGroups.includes(groupKey)
                            const groupSlots = isExpanded ? group.splitSlots : [group.mergedSlot]
                            return (
                              <div key={groupKey}
                                style={{ borderLeft: '2.5px solid rgba(15,31,28,0.22)', borderBottom: '0.5px solid rgba(15,31,28,0.06)' }}>
                                {/* Group strip header */}
                                <div className="flex items-center justify-between"
                                  style={{ padding: '4px 12px 4px 10px', backgroundColor: 'rgba(15,31,28,0.04)' }}>
                                  <p style={{ fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#1A2421' }}>
                                    {group.label}
                                  </p>
                                  <button onClick={() => toggleGroup(build.id, groupKey)}
                                    style={{ fontSize: 9, fontWeight: 600, color: '#637068', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                                    {isExpanded ? '⊟ Merge' : '⊞ Split'}
                                  </button>
                                </div>
                                {/* Group slot rows */}
                                {groupSlots.map(slot => renderRow(slot, true))}
                              </div>
                            )
                          })
                        })()}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            {builds.length === 0 && (
              <div className="card px-6 py-10 text-center">
                <p className="text-sm font-medium mb-1">No builds yet</p>
                <p className="text-xs" style={{ color: '#637068' }}>Create a build to set a budget and start filling in parts slot by slot.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Main section ─────────────────────────────────────────────────────────────

const TABS = [
  {
    key: 'equipment',
    label: 'My Equipment',
    sub: 'Trainers, shoes & gear',
    Icon: IconMyEquipment,
    iconSize: 62,
  },
  {
    key: 'bikes',
    label: 'My Bikes',
    sub: 'Road, TT & race bikes',
    Icon: IconMyBikes,
    iconSize: 68,
  },
  {
    key: 'builds',
    label: 'Bike Builds',
    sub: 'Plan your dream build',
    Icon: IconBikeBuilds,
    iconSize: 56,
  },
]

export default function EquipmentSection() {
  const [bikes,      setBikes]      = useState(INITIAL_BIKES)
  const [components, setComponents] = useState(INITIAL_COMPONENTS)
  const [garageTab,  setGarageTab]  = useState(null) // null = hub

  const activeTab = TABS.find(t => t.key === garageTab)

  return (
    <div className="max-w-6xl mx-auto px-6 py-6">

      {/* ── Header ── */}
      <div className="mb-2">
        <div className="flex items-center gap-2 mb-1">
          <p className="section-title">Bikes and Equipment</p>
          <DemoBadge />
        </div>
        {garageTab === null ? (
          <h1 className="text-2xl font-semibold">My Garage</h1>
        ) : (
          <div className="flex items-center gap-3">
            <button onClick={() => setGarageTab(null)}
              className="flex items-center gap-1.5 text-sm font-medium transition-colors"
              style={{ color: '#637068', background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
              onMouseEnter={e => e.currentTarget.style.color = '#1A2421'}
              onMouseLeave={e => e.currentTarget.style.color = '#637068'}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M9 2L4 7l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              My Garage
            </button>
            <span style={{ color: 'rgba(15,31,28,0.2)', fontSize: 14 }}>/</span>
            <h1 className="text-xl font-semibold" style={{ color: '#1A2421' }}>{activeTab?.label}</h1>
          </div>
        )}
      </div>

      {/* ── Hub ── */}
      {garageTab === null && (
        <div>
          <div className="flex gap-12 justify-center mt-16 mb-14">
            {TABS.map(({ key, label, sub, Icon, iconSize }) => (
              <button key={key} onClick={() => setGarageTab(key)}
                className="flex flex-col items-center gap-4"
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
                <div className="flex items-center justify-center rounded-full transition-all duration-200"
                  style={{
                    width: 168, height: 168,
                    backgroundColor: '#FFFFFF',
                    boxShadow: '0 4px 24px rgba(15,31,28,0.10)',
                    border: '0.5px solid rgba(15,31,28,0.08)',
                    color: '#1A2421',
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.backgroundColor = 'var(--color-header)'
                    e.currentTarget.style.color = '#FFFFFF'
                    e.currentTarget.style.boxShadow = '0 8px 40px rgba(15,31,28,0.30)'
                    e.currentTarget.style.transform = 'scale(1.04)'
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.backgroundColor = '#FFFFFF'
                    e.currentTarget.style.color = '#1A2421'
                    e.currentTarget.style.boxShadow = '0 4px 24px rgba(15,31,28,0.10)'
                    e.currentTarget.style.transform = 'scale(1)'
                  }}>
                  <Icon size={iconSize} />
                </div>
                <div className="text-center">
                  <p className="text-base font-semibold" style={{ color: '#1A2421' }}>{label}</p>
                  <p className="text-sm mt-0.5" style={{ color: '#9AA4A0' }}>{sub}</p>
                </div>
              </button>
            ))}
          </div>
          <div className="flex gap-5 items-start">
            <LocalBikeShops />
            <DIYMaintenance />
          </div>
        </div>
      )}

      {/* ── Section pages ── */}
      {garageTab === 'equipment' && (
        <div className="mt-6">
          <ComponentAccordion
            bikes={bikes}
            setBikes={setBikes}
            components={components}
            setComponents={setComponents}
            onlyGroup="My Equipment"
          />
        </div>
      )}

      {garageTab === 'bikes' && (
        <div className="mt-6">
          <ComponentAccordion
            bikes={bikes}
            setBikes={setBikes}
            components={components}
            setComponents={setComponents}
            onlyGroup="My Bikes"
          />
        </div>
      )}

      {garageTab === 'builds' && (
        <div className="mt-6">
          <BikeBuildSection />
        </div>
      )}
    </div>
  )
}

