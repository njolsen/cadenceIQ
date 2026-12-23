import { Link } from 'react-router-dom'
import Logo from '../../components/Logo'
import { PRIVACY, TERMS, POLICY_DATE, CONTACT_EMAIL, SUPPORT_EMAIL } from './legalText'

const DOCS = {
  privacy: { title: 'Privacy policy', sections: PRIVACY, other: { to: '/terms', label: 'Terms of use' } },
  terms:   { title: 'Terms of use', sections: TERMS, other: { to: '/privacy', label: 'Privacy policy' } },
}

// /privacy and /terms (CIQ-34): public pages, readable without signing in, so they can be
// linked from the sign-in screen and from the Whoop / Garmin / Strava applications.
export default function LegalPage({ doc }) {
  const { title, sections, other } = DOCS[doc]
  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--color-bg)' }}>
      <header className="px-5 py-4" style={{ backgroundColor: 'var(--color-navy)' }}>
        <div className="max-w-2xl mx-auto"><Link to="/athlete" aria-label="CadenceIQ"><Logo onDark height={24} /></Link></div>
      </header>
      <main className="max-w-2xl mx-auto px-5 py-8">
        <div className="card p-6 sm:p-8">
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-[12px] mt-1" style={{ color: 'var(--color-text-muted)' }}>Last updated {POLICY_DATE}</p>
          {sections.map(s => (
            <section key={s.heading} className="mt-6">
              <h2 className="font-semibold text-base">{s.heading}</h2>
              {s.text?.map(t => <p key={t} className="text-sm leading-relaxed mt-2">{t}</p>)}
              {s.list && (
                <ul className="mt-2 flex flex-col gap-1.5 list-disc pl-5">
                  {s.list.map(t => <li key={t} className="text-sm leading-relaxed">{t}</li>)}
                </ul>
              )}
            </section>
          ))}
          <section className="mt-6">
            <h2 className="font-semibold text-base">Contact</h2>
            <p className="text-sm leading-relaxed mt-2">
              Questions, or a request to see, export or delete your data: {CONTACT_EMAIL
                ? <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium underline" style={{ color: 'var(--color-blue-text)' }}>{CONTACT_EMAIL}</a>
                : 'use the Feedback button in the app'}.
            </p>
            <p className="text-sm leading-relaxed mt-2">
              Help with the app: <a href={`mailto:${SUPPORT_EMAIL}`} className="font-medium underline" style={{ color: 'var(--color-blue-text)' }}>{SUPPORT_EMAIL}</a>.
            </p>
          </section>
        </div>
        <p className="text-[12px] mt-4 text-center">
          <Link to={other.to} className="underline" style={{ color: 'var(--color-blue-text)' }}>{other.label}</Link>
        </p>
      </main>
    </div>
  )
}
