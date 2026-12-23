import { stravaActivityUrl, VIEW_ON_STRAVA } from '../../lib/strava'

// Strava's terms: a ride from Strava links back to it, worded exactly "View on Strava".
export default function StravaRideLink({ id }) {
  return (
    <p>
      <a href={stravaActivityUrl({ id: `strava_${id}` })} target="_blank" rel="noopener noreferrer"
        className="text-sm font-bold underline text-blue-text">{VIEW_ON_STRAVA}</a>
    </p>
  )
}
