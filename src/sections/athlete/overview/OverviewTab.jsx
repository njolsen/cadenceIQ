import DailyReadiness from './DailyReadiness'

export default function OverviewTab({ todayBlocks, setTodayBlocks, planEvents = [], whoopStatus, whoopLive, whoopLoadFailed, onRetryWhoop, onConnectWhoop, onDisconnectWhoop }) {
  return (
    <div className="space-y-4">
      <DailyReadiness
        blocks={todayBlocks}
        setBlocks={setTodayBlocks}
        planEvents={planEvents}
        whoopStatus={whoopStatus}
        whoopLive={whoopLive}
        whoopLoadFailed={whoopLoadFailed}
        onRetryWhoop={onRetryWhoop}
        onConnectWhoop={onConnectWhoop}
        onDisconnectWhoop={onDisconnectWhoop}
      />
    </div>
  )
}
