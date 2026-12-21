import{useState}from'react'
import{FlaskConical,Plus,Activity}from'lucide-react'
import{useLoad}from'../../../hooks/useLoad'
import{loadLabTests,removeLabTest,saveLabTest,setRideTest,labFilesAvailable}from'../../../services/labTestsApi'
import{sortTests}from'../../../lib/labTests'
import{startRide}from'../../../lib/ride/ride'
import LabTestForm from'./LabTestForm'
import LabTestCard from'./LabTestCard'
const muted={color:'var(--color-text-muted)'}
export default function MyLabTab({userId,units,today,ftp}){
 const tests=useLoad(`lab|${userId??'local'}`,()=>loadLabTests(userId)),[editing,setEditing]=useState(null),[error,setError]=useState(null),files=labFilesAvailable(userId)
 async function save(test,options){const saved=await saveLabTest(userId,test,options);tests.set(list=>sortTests([...(list??[]).filter(t=>t.id!==saved.id),saved]));setEditing(null)}
 async function remove(test){setError(null);try{await removeLabTest(userId,test);tests.set(list=>list.filter(t=>t.id!==test.id))}catch(err){setError(err.message)}}
 async function switchForRides(test,on){setError(null);try{await setRideTest(userId,on?test.id:null);tests.set(list=>list.map(t=>({...t,useInRides:on&&t.id===test.id})))}catch(err){setError(err.message)}}
 if(tests.status==='loading'||tests.status==='idle')return <div className="h-40 flex items-center justify-center"><p className="text-sm" style={muted}>Loading your lab tests…</p></div>
 if(tests.status==='error')return <div className="card p-8 text-center space-y-2"><p className="text-sm font-semibold">Couldn’t load your lab tests</p><button onClick={tests.reload} className="btn-ghost">Retry</button></div>
 const list=tests.value
 return <div className="space-y-3"><div className="flex items-start justify-between gap-3 flex-wrap"><p className="text-sm max-w-xl" style={muted}>Keep your lab results in one place: lactate, VO2max, RMR, DEXA or anything else. Type in key numbers from the report{files?' and keep the report itself (PDF or Word, only you can open it)':''}. Switch a lactate or VO2max test on to use its thresholds in rides.</p><div className="flex gap-2 flex-wrap">{ftp>0&&<button onClick={()=>startRide({id:'lactate-step-test',name:'Lactate step test',blocks:[],lactateTest:true,userId})} className="btn-primary inline-flex items-center gap-1.5"><Activity size={15}/> Do a test</button>}{editing!=='new'&&<button onClick={()=>setEditing('new')} className="btn-ghost inline-flex items-center gap-1.5"><Plus size={15}/> Add a lab test</button>}</div></div>
 {error&&<p className="text-sm" role="alert" style={{color:'var(--color-bad-text)'}}>{error}</p>}
 {editing==='new'&&<LabTestForm units={units} today={today} files={files} onSave={save} onCancel={()=>setEditing(null)}/>}
 {list.length===0&&editing!=='new'&&<div className="card p-8 text-center space-y-2"><FlaskConical size={22} className="mx-auto" style={{color:'var(--color-icon)'}}/><p className="text-sm font-semibold">No lab tests yet</p><p className="text-xs" style={muted}>Add a lactate test, VO2max test, RMR test or DEXA scan.</p></div>}
 {list.map(test=>editing===test.id?<LabTestForm key={test.id} test={test} units={units} today={today} files={files} onSave={save} onCancel={()=>setEditing(null)}/>:<LabTestCard key={test.id} test={test} units={units} onEdit={()=>setEditing(test.id)} onRemove={()=>remove(test)} onUseInRides={on=>switchForRides(test,on)}/>)}</div>
}
