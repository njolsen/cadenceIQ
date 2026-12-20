import PlanCompare from '../../components/PlanCompare'

// Plans on the landing page (CIQ-161): Free, Base and Peak from lib/tiers.js, the same
// comparison riders see on their account home.
export default function LandingPlans() {
  return (
    <section id="plans" aria-label="Plans" className="scroll-mt-4">
      <div className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-16 min-[900px]:py-20">
        <h2 className="m-0 text-[2rem] min-[900px]:text-[2.4rem] leading-[1.1] tracking-[-0.02em]">Plans</h2>
        <p className="mt-3 mb-8 max-w-[640px]" style={{ color: 'var(--color-icon)' }}>
          Free has everything to train on your own, with no AI cost behind it. Base and Peak add the coach.
        </p>
        <PlanCompare />
      </div>
    </section>
  )
}
