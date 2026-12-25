import Logo from '../Logo'

// The navy screen with a white card that sign-in and the password step share.
export default function AuthCard({ children }) {
  return (
    <div className="h-screen overflow-y-auto flex flex-col items-center gap-4 px-4 py-6" style={{ backgroundColor: 'var(--color-navy)' }}>
      <div className="w-full max-w-sm rounded-2xl p-7 mt-auto" style={{ backgroundColor: 'var(--color-surface)', boxShadow: '0 12px 40px rgb(var(--rgb-black) / 0.35)' }}>
        <Logo height={30} />
        {children}
      </div>
      <p className="text-[11px] mb-auto" style={{ color: 'rgb(var(--rgb-white) / 0.6)' }}>
        <a href="/privacy" className="underline">Privacy policy</a>{' · '}<a href="/terms" className="underline">Terms of use</a>
      </p>
    </div>
  )
}
