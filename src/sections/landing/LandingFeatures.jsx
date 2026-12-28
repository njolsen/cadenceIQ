const body = { color: 'var(--color-icon)' }
const muted = { color: 'var(--color-text-muted)' }
const inner = 'max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-14 min-[900px]:py-16 grid grid-cols-1 min-[900px]:grid-cols-2 gap-10 min-[900px]:gap-16 items-center'

function Eyebrow({ n, children }) {
  return <p className="m-0 mb-2 text-[13px] font-semibold tracking-wide" style={{ color: 'var(--color-blue-text)' }}><span className="data-value">{n}</span> · {children}</p>
}

// A screenshot of the app (public/landing, made by scripts/landing_shots.mjs with a made-up
// rider): the wide one from 900px, else the phone's, so its words stay readable.
function Shot({ name, size: [width, height], phone: [w, h], alt, className = '' }) {
  return (
    <figure className={`m-0 ${className}`}>
      <picture>
        <source media="(min-width: 900px)" srcSet={`/landing/${name}.webp`} width={width} height={height} />
        <img src={`/landing/${name}-phone.webp`} width={w} height={h} alt={alt} loading="lazy"
          className="block w-full max-w-[420px] min-[900px]:max-w-none mx-auto h-auto rounded-xl" style={{ border: 'var(--border)' }} />
      </picture>
      <figcaption className="mt-2 text-[13px] text-center min-[900px]:text-left" style={muted}>The app, with an example rider&apos;s data</figcaption>
    </figure>
  )
}

// What CadenceIQ does, in three parts (CIQ-41): the week, the garage, the season.
// Every claim is something the app does today; the pictures are the app's own screens with example data.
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
        <Shot name="week" size={[1274, 822]} phone={[654, 1338]} alt="This week's stage: each day's session drawn as a profile coloured by its zone, with each morning's recovery under it" />
      </div></section>

      <section style={{ backgroundColor: 'var(--color-surface)', borderTop: 'var(--border)', borderBottom: 'var(--border)' }}><div className={inner}>
        <Shot name="garage" size={[1194, 1110]} phone={[686, 1472]} className="order-2 min-[900px]:order-1" alt="A road bike in My Garage: a diagram and list of its parts with how worn each is, the rear tyre overdue and the chain due soon" />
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
        <Shot name="season" size={[1274, 582]} phone={[654, 842]} alt="The season plan: base, build, peak and taper weeks leading to an A race, with this week's target and the form projected for race day" />
      </div></section>
    </>
  )
}
