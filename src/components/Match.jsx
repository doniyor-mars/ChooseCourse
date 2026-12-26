import {tr} from '../i18n'
import {factors} from '../lib/factors'
export default function Match({match}){
 if(!match)return null
 return <details className="match"><summary>AI Match Score · {match.score==null?tr('Недостаточно данных'):match.score+'/100'} {match.limited&&' · '+tr('Мало данных')}</summary>
 <p>{tr('Соответствие запросу. Учитываются только известные параметры. В скобках указан вес.')}</p>
 {match.facts.map(f=><div key={f.key}>{factors[f.key]} ({f.weight}) · {f.value==null?'—':Math.round(f.value*100)+'%'}</div>)}</details>
}
