import { Package } from 'lucide-react'
import { useState, useEffect } from 'react'
import { useAuth } from '../../context/AuthContext'
import { loadParts, addPart, updatePart, removePart, addBuild, updateBuild, removeBuild } from '../../services/partsApi'
import { BIKE_TYPES } from './garageData'
import { BUILD_TEMPLATES, isWishlistBike } from './partsData'
import PartsInventory from './PartsInventory'
import BuildCard from './BuildCard'
import WishlistBikes from './WishlistBikes'
import GarageSection, { AddButton } from './GarageSection'

const fieldStyle = { border: 'var(--border)', backgroundColor: 'var(--color-white)', color: 'var(--color-text)' }

// My Garage's Parts & builds (CIQ-54): the parts inventory and planned bike builds. Saves go
// first (services/partsApi.js), then the screen changes; a failed save shows a banner.
export default function PartsAndBuilds() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [data, setData] = useState({ parts: [], builds: [] })
  const [status, setStatus] = useState('loading')
  const [reload, setReload] = useState(0)
  const [error, setError] = useState(null)
  const [newBuild, setNewBuild] = useState(null)

  useEffect(() => {
    let current = true
    loadParts(userId)
      .then(d => { if (current) { setData(d); setStatus('ready') } })
      .catch(() => { if (current) setStatus('error') })
    return () => { current = false }
  }, [userId, reload])

  const save = action => { setError(null); return action().then(() => true).catch(err => { setError(err.message); return false }) }
  const setPart = part => setData(d => ({ ...d, parts: d.parts.map(p => (p.id === part.id ? part : p)) }))
  const setBuild = build => setData(d => ({ ...d, builds: d.builds.map(b => (b.id === build.id ? build : b)) }))

  const handleAddPart = part => save(async () => { const saved = await addPart(userId, part); setData(d => ({ ...d, parts: [...d.parts, saved] })) })
  const handleUpdatePart = (id, patch) => save(async () => setPart(await updatePart(userId, id, patch)))
  const handleRemovePart = id => save(async () => { await removePart(userId, id); setData(d => ({ ...d, parts: d.parts.filter(p => p.id !== id) })) })
  const handleAddBuild = () => save(async () => {
    const saved = await addBuild(userId, { ...newBuild, slots: BUILD_TEMPLATES[newBuild.bikeType] })
    setData(d => ({ ...d, builds: [...d.builds, saved] }))
    setNewBuild(null)
  })
  const handleUpdateBuild = (id, patch) => save(async () => setBuild(await updateBuild(userId, id, patch)))
  const handleRemoveBuild = id => save(async () => {
    await removeBuild(userId, id)
    setData(d => ({
      builds: d.builds.filter(b => b.id !== id),
      parts: d.parts.map(p => (p.buildId === id ? { ...p, buildId: null, buildSlot: null } : p)),
    }))
  })
  // Puts a part in a build's slot (taking out whatever was there), or empties the slot.
  const handlePlace = (build, slot, partId) => save(async () => {
    const holder = data.parts.find(p => p.buildId === build.id && p.buildSlot === slot)
    if (holder && holder.id !== partId) setPart(await updatePart(userId, holder.id, { buildId: null }))
    if (partId) setPart(await updatePart(userId, partId, { buildId: build.id, buildSlot: slot }))
  })

  // Wishlist bikes (CIQ-276) are parts rows of type Bike, listed on their own.
  const parts = data.parts.filter(p => !isWishlistBike(p))
  const wishBikes = data.parts.filter(isWishlistBike)

  return (
    <GarageSection icon={Package} title="Parts & builds" hint="Spare parts, your wishlist, the bikes you're planning and the ones you'd like."
      action={status === 'ready' && !newBuild ? <AddButton onClick={() => setNewBuild({ name: '', bikeType: 'Road', budget: '' })}>+ New build</AddButton> : null}>
      {error && (
        <div className="mb-3 px-4 py-3 rounded-xl text-sm flex items-center justify-between"
          style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.1)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.25)' }}>
          <span>{error}. Check your connection and try again.</span>
          <button onClick={() => setError(null)} className="ml-4 opacity-60 hover:opacity-100">✕</button>
        </div>
      )}

      {status !== 'ready' ? (
        <div className="card px-5 py-6 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
          {status === 'error' ? (
            <>Couldn&apos;t load your parts and builds.{' '}
              <button onClick={() => { setStatus('loading'); setReload(n => n + 1) }} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
            </>
          ) : 'Loading parts and builds…'}
        </div>
      ) : (
        <div className="space-y-3">
          {newBuild && (
            <form onSubmit={e => { e.preventDefault(); if (newBuild.name.trim()) handleAddBuild() }}
              className="card px-5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
              <label className="col-span-2">
                <span className="section-title block mb-1">Build name</span>
                <input autoFocus value={newBuild.name} placeholder="e.g. Lightweight climber" onChange={e => setNewBuild(b => ({ ...b, name: e.target.value }))}
                  className="w-full text-xs rounded-lg px-2 py-1.5 outline-none" style={fieldStyle} />
              </label>
              <label>
                <span className="section-title block mb-1">Start from</span>
                <select value={newBuild.bikeType} onChange={e => setNewBuild(b => ({ ...b, bikeType: e.target.value }))}
                  className="w-full text-xs rounded-lg px-2 py-1.5 outline-none" style={fieldStyle}>
                  {BIKE_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </label>
              <label>
                <span className="section-title block mb-1">Budget ($)</span>
                <input type="number" min="0" value={newBuild.budget} onChange={e => setNewBuild(b => ({ ...b, budget: e.target.value }))}
                  className="w-full text-xs rounded-lg px-2 py-1.5 outline-none data-value" style={fieldStyle} />
              </label>
              <p className="col-span-2 text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                Starts with the usual slots for a {newBuild.bikeType.toLowerCase()}: {BUILD_TEMPLATES[newBuild.bikeType].join(', ')}.
              </p>
              <div className="col-span-2 flex justify-end gap-2">
                <button type="button" onClick={() => setNewBuild(null)} className="text-[11px] px-3 py-1 rounded-lg"
                  style={{ color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }}>Cancel</button>
                <button type="submit" disabled={!newBuild.name.trim()} className="btn-primary text-[11px] px-3 py-1 rounded-lg font-semibold"
                  style={{ opacity: newBuild.name.trim() ? 1 : 0.4 }}>Add build</button>
              </div>
            </form>
          )}
          {data.builds.map(b => (
            <BuildCard key={b.id} build={b} parts={parts}
              onUpdate={patch => handleUpdateBuild(b.id, patch)} onRemove={() => handleRemoveBuild(b.id)}
              onPlace={(slot, partId) => handlePlace(b, slot, partId)} />
          ))}
          <PartsInventory parts={parts} builds={data.builds}
            onAdd={handleAddPart} onUpdate={handleUpdatePart} onRemove={handleRemovePart} />
          <WishlistBikes bikes={wishBikes} onAdd={handleAddPart} onUpdate={handleUpdatePart} onRemove={handleRemovePart} />
        </div>
      )}
    </GarageSection>
  )
}
