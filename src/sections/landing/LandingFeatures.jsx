import { EXAMPLE_PARTS, EXAMPLE_WEEKS, SEASON_MONTHS } from './landingData'
import LandingWeek from './LandingWeek'

const body = { color: 'var(--color-icon)' }
const muted = { color: 'var(--color-text-muted)' }
const inner = 'max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-14 min-[900px]:py-16 grid grid-cols-1 min-[900px]:grid-cols-2 gap-10 min-[900px]:gap-16 items-center'
const LEVEL = { good: ['--color-good', '--color-good-text'], medium: ['--color-medium', '--color-medium-text'], bad: ['--color-bad', '--color-bad-text'] }

// The thin top rule on every example card (CIQ-300).
const card = { backgroundColor: 'var(--color-surface)', border: 'var(--border)', borderTop: '3px solid var(--color-blue)' }

function Eyebrow({ n, children }) {
  return <p className="m-0 mb-2 text-[13px] font-semibold tracking-wide" style={{ color: 'var(--color-blue-text)' }}><span className="data-value">{n}</span> · {children}</p>
}

function Example({ children }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <p className="m-0 text-[15px]" style={muted}>{children}</p>
      <span className="text-[12px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded" style={{ color: 'var(--color-text-muted)', backgroundColor: 'var(--color-bg)' }}>Example</span>
    </div>
  )
}

// What CadenceIQ does, in three parts (CIQ-41): the week, the garage, the season.
// Every claim is something the app does today; the pictures are examples.
export default function LandingFeatures() {
  return (
    <>
      <section id="coach" className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 pt-20 min-[900px]:pt-[104px] pb-6">
        <h2 className="m-0 max-w-[820px] text-[2.2rem] min-[900px]:text-[3rem] leading-[1.08] tracking-[-0.02em]">Everything around the ride, handled.</h2>
        <p className="mt-4 max-w-[620px] text-[19px]" style={body}>You bring the legs. CadenceIQ keeps track of the rest: what to ride today, when to back off, and what on the bike needs attention.</p>
      </section>

      <section><div className={inner}>
        <div>
          <Eyebrow n="01">The week</Eyebrow>
          <h3 className="m-0 text-[30px] leading-[1.15]">Your week, every morning</h3>
          <p className="mt-3.5" style={body}>
            Open CadenceIQ and see what this week is for, whether you&apos;re getting fitter, how your body is taking it
            and today&apos;s ride. The plan stands unless you&apos;re clearly off your own normal: then it offers an easier
            ride, or a harder one when you&apos;re fresh. You decide.
          </p>
          <p className="mt-3 text-[15px]" style={muted}>Asking a coach in your own words comes later.</p>
        </div>
        <div className="rounded-[20px] p-6 min-[900px]:p-7" style={card}>
          <Example>This week</Example>
          <LandingWeek />
        </div>
      </div></section>

      <section style={{ backgroundColor: 'var(--color-surface)', borderTop: 'var(--border)', borderBottom: 'var(--border)' }}><div className={inner}>
        <div className="rounded-[20px] p-6 min-[900px]:p-7 order-2 min-[900px]:order-1" style={{ ...card, backgroundColor: 'var(--color-bg)' }}>
          <div className="flex justify-between items-baseline gap-3">
            <p className="display m-0 text-[20px]">Race bike</p>
            <span className="text-[12px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded" style={{ color: 'var(--color-text-muted)', backgroundColor: 'var(--color-bg)' }}>Example</span>
          </div>
          <ul className="mt-4 flex flex-col gap-4">
            {EXAMPLE_PARTS.map(p => {
              const [fill, text] = LEVEL[p.level]
              return (
                <li key={p.name}>
                  <div className="flex justify-between gap-3 text-[16px]"><span className="font-medium">{p.name}</span><span className="font-bold" style={{ color: `var(${text})` }}>{p.status}</span></div>
                  <div className="mt-1.5 h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--color-bg)' }} role="img" aria-label={`${p.name}: ${p.status}`}>
                    <div className="h-full rounded-full" style={{ width: `${p.pct}%`, backgroundColor: `var(${fill})` }} />
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="order-1 min-[900px]:order-2">
          <Eyebrow n="02">The garage</Eyebrow>
          <h3 className="m-0 text-[30px] leading-[1.15]">Your bike, down to the chain</h3>
          <p className="mt-3.5" style={body}>
            Add your bikes once and every ride counts against each part, so you hear about a worn chain or tyre before
            it costs you a race. Planning a new build? Line up the parts you own and the ones on your wishlist, and see
            what it costs against your budget before you buy.
          </p>
        </div>
      </div></section>

      <section><div className={`${inner} pb-20 min-[900px]:pb-28`}>
        <div>
          <Eyebrow n="03">The season</Eyebrow>
          <h3 className="m-0 text-[30px] leading-[1.15]">A season that peaks on time</h3>
          <p className="mt-3.5" style={body}>
            Put your races in and the season plan builds toward the one that matters most: base, build, peak and a taper
            before it, with a target for every week. Add or move a race and it re-plans, and it shows how fresh you&apos;ll
            be on race morning. Have a plan from a coach or a book? Upload it and it goes on your calendar.
          </p>
        </div>
        <div className="rounded-[20px] p-6 min-[900px]:p-7" style={card}>
          <Example>Weekly hours, example season</Example>
          <div role="img" aria-label="Weekly training hours building from January to a June A race, easing off before each race" className="mt-4 h-[150px] flex items-end gap-[3px]">
            {EXAMPLE_WEEKS.map((w, i) => (
              <div key={i} className="flex-1 rounded-t-[3px]" style={{ height: `${w.height}%`, backgroundColor: w.race ? 'var(--color-pink)' : 'var(--color-blue)' }} />
            ))}
          </div>
          <div className="grid grid-cols-9 mt-2 text-[13px]" style={muted}>{SEASON_MONTHS.map(m => <span key={m}>{m}</span>)}</div>
          <div className="flex gap-5 mt-3.5 text-[14px]" style={body}>
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-[3px]" style={{ backgroundColor: 'var(--color-blue)' }} />Training week</span>
            <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-[3px]" style={{ backgroundColor: 'var(--color-pink)' }} />Race week</span>
          </div>
        </div>
      </div></section>
    </>
  )
}
