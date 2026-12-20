import {practiceQuestions,questionById} from './practice-data.js';
import {questionLessonIds} from './practice-lessons.js';

export const APPLICATION_MODES=['apply','apply-intermediate'];
export const isApplication=id=>APPLICATION_MODES.includes(id);
const lesson=q=>questionLessonIds[q.id];
const normalized=text=>text.toLowerCase().replace(/[.,!?]/g,'').replace(/’/g,"'").trim();
const sentence=q=>normalized(q.full);
const alias=(q,other)=>q.accepted?.some(form=>normalized(form)===sentence(other));
const negative=q=>/\bpas\b/.test(q.full);

// A few mini lessons teach a single form. Link those to authored examples
// of the corresponding pattern within the same course.
const related={
  dormir:'vouloir',rester:'vouloir',continuer:'vouloir',
  attendre:'pouvoir',essayer:'pouvoir',recommencer:'pouvoir',
  lire:'aimer',dessiner:'aimer',ici:'etrePresent',homeLocation:'etrePresent',
  sac:'avoirPresent',maison:'allerPresent',cafe:'voudrais',the:'voudrais',
  aide:'besoin',gare:'whereSingular',hotel:'whereSingular',musee:'whereSingular',
  pcIrregular:'pcVoir',imparfaitEtre:'pastWeather',futureParler:'siPresent',
  futureRester:'siRain',condEtre:'siEtais',condPrendre:'siEtais',
  quiNoElision:'relativeQui',
  celleLa:'comparePlus',avoirRaison:'penseQue',apprendreReason:'parceQue'
};

// Use only clear evidence from a rejected answer. Otherwise keep the
// exercise's own teaching objective. Never retain the rejected text here.
export function mistakeFocus(q,value) {
  const text=value.toLowerCase().replace(/’/g,"'");
  if(negative(q) && (/^(ne|n’|pas)$/.test(q.answer) ||
    (!q.cue && (!/\bpas\b/.test(text)||!/(?:^|\s)(?:ne\b|n')/.test(text)))))return 'negative';
  if(q.packId==='past-movement' && /\b(ai|as|a|avons|avez|ont)\b/.test(text))return 'auxiliary';
  return 'lesson';
}

function candidates(source,focus) {
  const pool=practiceQuestions.filter(q=>q.packId===source.packId && q.mode!=='word' &&
    sentence(q)!==sentence(source) && !alias(source,q) && !alias(q,source));
  if(focus==='negative' && negative(source)) {
    const matches=pool.filter(negative);
    if(matches.length)return matches;
  }
  if(focus==='auxiliary' && source.packId==='past-movement')return pool;
  if(lesson(source)==='objectElision')return pool.filter(q=>q.full.includes('l’aime'));
  if(lesson(source)==='enPartitive')return pool.filter(q=>q.full.includes('bois'));
  const exact=pool.filter(q=>lesson(q)===lesson(source));
  return exact.length?exact:pool.filter(q=>lesson(q)===related[lesson(source)]);
}

const validFocus=focus=>['lesson','negative','auxiliary'].includes(focus)?focus:'lesson';
const topic=(source,focus)=>source.packId+':'+(focus==='lesson'?lesson(source):focus);
export function readApplications(raw,cards) {
  const links=[],seen=new Set();
  if(!Array.isArray(raw))return links;
  for(const item of raw.slice(0,practiceQuestions.length)){
    const source=questionById(item?.from),focus=validFocus(item?.focus);
    if(!source || !cards[source.id] || seen.has(topic(source,focus)))continue;
    if(!candidates(source,focus).some(q=>q.id===item.to))continue;
    links.push({from:source.id,to:item.to,focus});
    seen.add(topic(source,focus));
  }
  return links;
}

export function applicationQuestions(state,level=state.level) {
  const questions=[],used=new Set();
  for(const link of state.applications||[]){
    const target=questionById(link.to);
    if(!target || target.level!==level || used.has(sentence(target)))continue;
    used.add(sentence(target));questions.push(target);
    if(questions.length===3)break;
  }
  return questions;
}

export function updateApplications(state,results,mode) {
  // An unaided sentence clears its own application task, never the original
  // card's spaced-review date. Assisted attempts stay available.
  const passed=new Set(results.filter(r=>r.independent && r.correct &&
    (r.sentence || !questionById(r.id).cue)).map(r=>r.id));
  const pending=state.applications||[];
  state.applications=pending.filter(link=>!passed.has(link.to));
  if(isApplication(mode))return;
  const current=new Set(results.map(r=>sentence(questionById(r.id))));
  for(const result of results) {
    if((result.correct && !result.hadError) || pending.some(link=>link.to===result.id))continue;
    const source=questionById(result.id),focus=validFocus(result.focus);
    const group=topic(source,focus);
    const remaining=state.applications.filter(link=>topic(questionById(link.from),link.focus)!==group);
    const reserved=new Set(remaining.map(link=>sentence(questionById(link.to))));
    const rank=q=>[
      current.has(sentence(q)),reserved.has(sentence(q)),
      !state.cards[q.id] ? 0 : 1,lesson(q)!==lesson(source),
      (source.mode==='word'||['dormir','attendre','lire','the'].includes(lesson(source))) && !sentence(q).includes(normalized(source.answer)),
      state.cards[q.id]?.seen||0,!q.reinforcement
    ];
    const options=candidates(source,focus).map(q=>({q,score:rank(q)}));
    options.sort((a,b)=>{
      for(let i=0;i<a.score.length;i++)if(a.score[i]!==b.score[i])return a.score[i]-b.score[i];
      return 0;
    });
    if(options.length)state.applications=[{from:source.id,to:options[0].q.id,focus},...remaining];
  }
}
