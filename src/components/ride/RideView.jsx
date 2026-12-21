import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useProfile } from '../../context/ProfileContext'
import { useAuth } from '../../context/AuthContext'
import { hrZones } from '../../lib/hrZones'
import LactateTestRide from './LactateTestRide'
import useRide from './useRide'
import useFuel from './useFuel'
import { fuelPlan } from '../../lib/ride/fueling'
import { unlockSound } from '../../services/sound'
import RideSetup from './RideSetup'
import RideDashboard from './RideDashboard'
import RideSummary from './RideSummary'

export default function RideView({workout,onClose}) {
 const {profile}=useProfile(),{user}=useAuth(),ftp=profile.ftp>0?profile.ftp:null
 if(workout.lactateTest)return createPortal(<div role="dialog" aria-label="Lactate step test" className="fixed inset-0 z-[60] overflow-y-auto" style={{backgroundColor:'var(--color-navy)'}}><LactateTestRide ftp={ftp} userId={user?.id??null} onClose={onClose}/></div>,document.body)
 return <StandardRide workout={workout} onClose={onClose} profile={profile} ftp={ftp}/>
}
function StandardRide({workout,onClose,profile,ftp}){
 const {thresholdHr,maxHr,zones:powerZones}=profile
 const zones=useMemo(()=>({power:ftp?powerZones:null,hr:hrZones({thresholdHr,maxHr})?.zones??null}),[ftp,powerZones,thresholdHr,maxHr])
 const ride=useRide(workout,ftp,zones),riding=ride.started&&!ride.done,fuelFor=fuelPlan(workout,ride.steps,ride.length),fuel=useFuel(ride.t,fuelFor.rate)
 const start=()=>{unlockSound();ride.start()}
 return createPortal(<div role="dialog" aria-label="Ride" className="fixed inset-0 z-[60] overflow-y-auto flex flex-col" style={{backgroundColor:riding?'var(--color-navy)':'var(--color-bg)'}}>{!ride.started&&<RideSetup workout={workout} length={ride.length} ftp={ftp} fuel={fuelFor} onFuel={()=>{}} onStart={start} onClose={onClose}/ >}{riding&&<RideDashboard ride={ride} ftp={ftp} zones={zones} fuel={fuel}/ >}{ride.done&&<RideSummary workout={workout} record={ride.record} fuel={fuel.totals} ftp={ftp} onClose={onClose}/>}</div>,document.body)
}
