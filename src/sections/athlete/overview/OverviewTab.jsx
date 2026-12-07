import DailyReadiness from './DailyReadiness'

export default function OverviewTab({ todayBlocks, setTodayBlocks, planEvents = [], whoopStatus, whoopLive, onConnectWhoop, onDisconnectWhoop }) {
  return (
    <div className="space-y-4">
      <DailyReadiness
        blocks={todayBlocks}
        setBlocks={setTodayBlocks}
        planEvents={planEvents}
        whoopStatus={whoopStatus}
        whoopLive={whoopLive}
        onConnectWhoop={onConnectWhoop}
        onDisconnectWhoop={onDisconnectWhoop}
      />
    </div>
  )
}
