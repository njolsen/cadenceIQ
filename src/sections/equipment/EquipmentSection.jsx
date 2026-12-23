import { useState, useEffect, useMemo } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { distanceInText } from '../../lib/units'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useProfile } from '../../context/ProfileContext'
import { loadGarage, addBike, updateBike, setDefaultBike, addComponent, updateComponent, retireComponent, saveFit } from '../../services/garageApi'
import { photosAvailable, attachPhoto, removePhoto, photoUrls } from '../../services/bikePhotosApi'
import { attachReport, removeReport, reportsAvailable } from '../../services/fitReportsApi'
import { todayIso } from '../../lib/dates'
import { assignRides, ridesByBike, bikeLinked } from '../../lib/rideBikes'
import { BIKE_TYPES, EQUIPMENT_TYPES, defaultComponents, EXAMPLE_GARAGE, gearRides, garageSummary } from './garageData'
import AddBikeModal from './AddBikeModal'
import BikeCard from './BikeCard'
import PartsAndBuilds from './PartsAndBuilds'
import UpgradeGains from './UpgradeGains'
import LocalBikeShops from './LocalBikeShops'
import DIYMaintenance from './DIYMaintenance'
import GarageSection, { AddButton } from './GarageSection'
import ServiceReminders from '../../components/ServiceReminders'
import { serviceReminders } from './serviceReminders'
import Locked from '../../components/Locked'
import { useFeature } from '../../hooks/useTier'

const GROUPS = [
  { label: 'Bikes', types: BIKE_TYPES, add: '+ Add bike', none: 'No bikes yet.' },
  { label: 'Equipment', types: EQUIPMENT_TYPES, add: '+ Add equipment', none: 'Helmets, shoes and trainers go here, so their age and wear are tracked too.' },
]
const monthYear = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

// My Garage: bikes and equipment with component wear and bike fits. Everything is saved
// first (services/garageApi.js), then shown; a failed save shows a banner and changes nothing.
// One order, top to bottom (CIQ-259): what needs attention, the bikes, equipment, parts &
// builds, the upgrade test, then help with maintenance; every section has the same header.
export default function EquipmentSection() {
  const { user } = useAuth()
  // Free keeps 2 bikes (CIQ-158): past that, Add bike is locked and the extra bikes stay, read-only.
  const bikeGate = useFeature('garage')
  const userId = user?.id ?? null
  const { profile } = useProfile()
  const [garage, setGarage] = useState({ bikes: [], components: {}, fits: {}, rideRows: [] })
  const [status, setStatus] = useState('loading') // 'loading' | 'ready' | 'error'
  const [reload, setReload] = useState(0)
  const [error, setError] = useState(null)
  const [searchParams] = useSearchParams()
  const [openBike, setOpenBike] = useState(searchParams.get('bike')) // ?bike=<id> opens it (the Overview's reminders)
  const [addingTo, setAddingTo] = useState(null)
  const [addingExample, setAddingExample] = useState(false)
  const [photos, setPhotos] = useState({}) // photo path → signed URL

  useEffect(() => {
    let current = true
    loadGarage(userId)
      .then(data => { if (current) { setGarage(data); setStatus('ready') } })
      .catch(() => { if (current) setStatus('error') })
    return () => { current = false }
  }, [userId, reload])

  // Signed links for the bikes' photos (the bucket is private), once the garage has loaded.
  const photoPaths = garage.bikes.map(b => b.photoPath).filter(Boolean).join('|')
  useEffect(() => {
    let current = true
    const missing = photoPaths ? photoPaths.split('|').filter(p => !photos[p]) : []
    if (missing.length) photoUrls(missing).then(urls => { if (current) setPhotos(x => ({ ...x, ...urls })) })
    return () => { current = false }
  }, [photoPaths]) // eslint-disable-line react-hooks/exhaustive-deps

  // Runs a save; resolves true when it worked, false (with the banner) when it didn't.
  function save(action) {
    setError(null)
    return action().then(() => true).catch(err => { setError(err.message); return false })
  }

  const addSaved = ({ bike, components, fits }) => setGarage(g => ({
    bikes: [...g.bikes, bike],
    components: { ...g.components, [bike.id]: components },
    fits: { ...g.fits, [bike.id]: fits },
  }))
  const setBike = bike => setGarage(g => ({ ...g, bikes: g.bikes.map(b => (b.id === bike.id ? bike : b)) }))
  const setComps = (bikeId, fn) => setGarage(g => ({ ...g, components: { ...g.components, [bikeId]: fn(g.components[bikeId] ?? []) } }))

  const handleAddBike = bike => save(async () => {
    const saved = await addBike(userId, bike, defaultComponents(bike.type).map(c => ({ ...c, note: distanceInText(c.note, profile.units), miles: 0, installedWithBike: true })))
    addSaved(saved)
    setOpenBike(saved.bike.id)
  })
  const handleUpdateBike = (id, patch) => save(async () => setBike(await updateBike(userId, id, patch)))
  const handleDefaultBike = (id, kind, on) => save(async () => {
    const changed = await setDefaultBike(userId, id, kind, on)
    setGarage(g => ({ ...g, bikes: g.bikes.map(b => changed.find(c => c.id === b.id) ?? b) }))
  })
  const handleRetireBike = id => save(async () => {
    setBike(await updateBike(userId, id, { retiredOn: todayIso() }))
    if (openBike === id) setOpenBike(null)
  })
  const handleRestoreBike = id => save(async () => setBike(await updateBike(userId, id, { retiredOn: null })))
  const handleAddComponent = (bikeId, comp) => save(async () => {
    const saved = await addComponent(userId, bikeId, comp)
    setComps(bikeId, list => [...list, saved])
  })
  const handleUpdateComponent = (bikeId, id, patch) => save(async () => {
    const saved = await updateComponent(userId, id, patch)
    setComps(bikeId, list => list.map(c => (c.id === id ? saved : c)))
  })
  const handleRetireComponent = (bikeId, id) => save(async () => {
    await retireComponent(userId, id, todayIso())
    setComps(bikeId, list => list.filter(c => c.id !== id))
  })
  const handleAttachPhoto = bike => file => save(async () => {
    const path = await attachPhoto(userId, bike, file)
    setBike({ ...bike, photoPath: path })
  })
  const handleRemovePhoto = bike => () => save(async () => {
    await removePhoto(bike)
    setBike({ ...bike, photoPath: null })
  })
  const setFit = (bikeId, saved) => setGarage(g => {
    const others = (g.fits[bikeId] ?? []).filter(f => f.id !== saved.id)
    return { ...g, fits: { ...g.fits, [bikeId]: [saved, ...others].sort((a, b) => b.fitDate.localeCompare(a.fitDate)) } }
  })
  const handleSaveFit = (bikeId, fit) => save(async () => setFit(bikeId, await saveFit(userId, bikeId, fit)))
  const fitReports = {
    available: reportsAvailable(userId),
    attach: (fit, file) => save(async () => setFit(fit.bikeId, await attachReport(userId, fit, file))),
    remove: fit => save(async () => setFit(fit.bikeId, await removeReport(fit))),
  }
  // Saves the example bikes one by one; any already saved stay if a later one fails.
  async function handleAddExample() {
    setAddingExample(true)
    await save(async () => {
      for (const { bike, components, fit } of EXAMPLE_GARAGE) addSaved(await addBike(userId, bike, components.map(c => ({ ...c, note: distanceInText(c.note, profile.units) })), fit))
    })
    setAddingExample(false)
  }

  // Arriving from a reminder on the Overview (?bike=<id>): bring that bike into view once loaded.
  const linkedBike = searchParams.get('bike')
  useEffect(() => {
    if (status === 'ready' && linkedBike) document.getElementById(`bike-${linkedBike}`)?.scrollIntoView({ block: 'start' })
  }, [status, linkedBike])

  // Opens a bike from a reminder and brings its card into view.
  function openFromReminder(r) {
    setOpenBike(r.bikeId)
    requestAnimationFrame(() => document.getElementById(`bike-${r.bikeId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  // A bike whose rides are counted (Strava gear, CIQ-22, or a default bike, CIQ-118) carries
  // them, so componentWear() counts real miles; each ride is on one bike (lib/rideBikes.js).
  const { summary } = useMemo(() => gearRides(garage.rideRows), [garage.rideRows])
  const byBike = useMemo(() => ridesByBike(assignRides(garage.rideRows, garage.bikes)), [garage.rideRows, garage.bikes])
  const bikesWithRides = garage.bikes.map(b => (bikeLinked(b) ? { ...b, rides: byBike[b.id] ?? [] } : b))
  const gearFor = bike => summary.map(g => {
    const other = garage.bikes.find(b => b.stravaGearId === g.id && b.id !== bike.id)
    return other ? { ...g, linkedTo: other.name } : g
  })
  const active = bikesWithRides.filter(b => !b.retiredOn)
  const retired = bikesWithRides.filter(b => b.retiredOn)

  const reminders = serviceReminders(garage)
  const headline = status !== 'ready' ? null : garageSummary(active, reminders)

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">My Garage</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--color-text-muted)' }} data-testid="garage-summary">
          {headline ?? 'Your bikes, their parts and what needs doing.'}
        </p>
      </header>

      {error && (
        <div className="mb-4 px-4 py-3 rounded-xl text-sm flex items-center justify-between"
          style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.1)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.25)' }}>
          <span>{error}. Check your connection and try again.</span>
          <button onClick={() => setError(null)} aria-label="Dismiss" className="ml-4 opacity-60 hover:opacity-100"><X size={14} /></button>
        </div>
      )}

      {addingTo && (
        <AddBikeModal group={addingTo} onAdd={handleAddBike} onClose={() => setAddingTo(null)} />
      )}

      <div className="space-y-8">
      {status !== 'ready' ? (
        <div className="card px-5 py-8 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
          {status === 'error' ? (
            <>Couldn't load your garage.{' '}
              <button onClick={() => { setStatus('loading'); setReload(n => n + 1) }} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
            </>
          ) : 'Loading your garage…'}
        </div>
      ) : (
        <>
          <ServiceReminders reminders={reminders} onOpen={openFromReminder} max={8} />
          {garage.bikes.length === 0 && (
            <div className="card px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                Your garage is empty. Add your bikes below, or start from an example garage you can edit.
              </p>
              <button onClick={handleAddExample} disabled={addingExample} className="text-[11px] font-semibold px-3 py-1.5 rounded-lg shrink-0"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text)', opacity: addingExample ? 0.5 : 1 }}>
                {addingExample ? 'Adding…' : 'Use example garage'}
              </button>
            </div>
          )}
          {GROUPS.map(group => {
            const bikes = active.filter(b => group.types.includes(b.type))
            const gone = retired.filter(b => group.types.includes(b.type))
            const limit = group.types === BIKE_TYPES && bikeGate.ready ? bikeGate.limit : null
            const atLimit = limit != null && bikes.length >= limit
            const action = group.types === BIKE_TYPES && !bikeGate.ready ? null : atLimit
              ? <Locked compact feature="garage" note={`Free keeps ${limit} bikes`} />
              : <AddButton onClick={() => setAddingTo(group.label)}>{group.add}</AddButton>
            return (
              <GarageSection key={group.label} title={group.label} count={bikes.length || null} action={action}>
                <div className="space-y-2">
                  {bikes.map((bike, i) => (
                    <BikeCard key={bike.id} readOnly={limit != null && i >= limit} bike={bike} components={garage.components[bike.id] ?? []} fits={garage.fits[bike.id] ?? []}
                      weightKg={profile.weight} open={openBike === bike.id}
                      photo={{ url: photos[bike.photoPath] ?? null, available: photosAvailable(userId), onAttach: handleAttachPhoto(bike), onRemove: handleRemovePhoto(bike) }}
                      onToggle={() => setOpenBike(prev => (prev === bike.id ? null : bike.id))}
                      onUpdateBike={patch => handleUpdateBike(bike.id, patch)}
                      onDefault={(kind, on) => handleDefaultBike(bike.id, kind, on)}
                      onRetire={() => handleRetireBike(bike.id)}
                      onAddComponent={comp => handleAddComponent(bike.id, comp)}
                      onUpdateComponent={(id, patch) => handleUpdateComponent(bike.id, id, patch)}
                      onRetireComponent={id => handleRetireComponent(bike.id, id)}
                      onSaveFit={fit => handleSaveFit(bike.id, fit)}
                      fitReports={fitReports}
                      gear={gearFor(bike)} />
                  ))}
                  {bikes.length === 0 && (
                    <p className="text-xs px-1" style={{ color: 'var(--color-text-muted)' }}>{group.none}</p>
                  )}
                </div>
                {gone.length > 0 && (
                  <details className="mt-2 px-1 text-xs group/retired" style={{ color: 'var(--color-text-muted)' }}>
                    <summary className="cursor-pointer select-none inline-flex items-center gap-1 font-medium">
                      <ChevronRight size={12} className="transition-transform group-open/retired:rotate-90" /> Retired ({gone.length})
                    </summary>
                    <ul className="mt-1.5 ml-4 space-y-1">
                      {gone.map(b => (
                        <li key={b.id}>
                          {b.name} <span className="data-value">· retired {monthYear(b.retiredOn)}</span>{' '}
                          <button onClick={() => handleRestoreBike(b.id)} disabled={atLimit} title={atLimit ? `Free keeps ${limit} bikes: retire one first` : undefined}
                            className="font-semibold disabled:opacity-50" style={{ color: 'var(--color-blue-text)' }}>Restore</button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </GarageSection>
            )
          })}
        </>
      )}

      <PartsAndBuilds />

      {status === 'ready' && garage.bikes.length > 0 && (
        <GarageSection title="Did that upgrade make me faster?" hint="A short test: one course, ridden the same way before and after the change.">
          <UpgradeGains garage={garage} units={profile.units} userId={userId} />
        </GarageSection>
      )}

      <GarageSection title="Maintenance help" hint="Find a shop nearby, or do the job yourself.">
        <div className="grid gap-4 md:grid-cols-2 items-start">
          <LocalBikeShops />
          <DIYMaintenance />
        </div>
      </GarageSection>
      </div>
    </div>
  )
}

