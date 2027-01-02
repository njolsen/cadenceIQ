import { Pencil } from 'lucide-react'
import CardHeader from '../../../components/CardHeader'
import DealCard from './DealCard'
import DealForm from './DealForm'

// A deal's card, or its form while the poster edits it. deals: useDeals().
export default function DealItem({ deal, deals, editing, onEdit, onDone }) {
  if (!editing) return <DealCard {...deals.cardProps(deal)} onEdit={onEdit} />
  return (
    <div className="card p-0 overflow-hidden">
      <CardHeader icon={Pencil} title="Edit" className="px-5 py-3" />
      <DealForm deal={deal} photoUrls={deals.photoUrls} onSave={async (row, photos) => { await deals.update(deal.id, row, photos); onDone() }} onCancel={onDone} />
    </div>
  )
}
