import {applicationQuestions,isApplication,mistakeFocus} from './practice-application.js';
import { practicePacks, practiceUnits, questionById } from './practice-data.js';
import { lessonForQuestion, renderMiniLesson } from './practice-lessons.js';
import { goalForQuestion } from './practice-goals.js';
import { grammarsForQuestion } from './grammar-data.js';
import { renderGrammarText } from './grammar-terms.js';
import { PRACTICE_KEY, PRACTICE_DRAFT_KEY, ROUND_SIZES, isRecallRound, roundLevel, readPracticeDrafts, freshPractice, readPractice, dueQuestions, reviewDeck, dailyDeck, dailyProgress, asRecall, asSentence, supportTiles, nextPack, independentSentences, normalizeAnswer, isCorrect, alternativeFeedback, recordPractice, answerFeedback, reinforcementCourse, reinforcementDeck } from './practice-core.js';
import { stampsForQuestions } from './room-core.js';
import { shuffle } from './core.js';
import { mascot } from './companion.js';
import { fitPracticeInput, showPracticeAnswer } from './study-viewport.js';

export function createPractice({ storage, content, dialogHeader, openDialog, closeDialog, focusDialog, icon, escape, speak, playFeedback=()=>{}, onFinish, onSaveError, onLevelChange=()=>{}, openGrammar=()=>{}, renderMascot=mascot, rewardNote=()=>'' }) {
  let state=readPractice(storage), drafts=readPracticeDrafts(storage), session=null, saveFailed=false;
  let libraryUnit='all', libraryStatus='all';
  const saveError=()=>{if(!saveFailed)onSaveError();saveFailed=true;};
  const save=()=>{try{storage.setItem(PRACTICE_KEY,JSON.stringify(state));}catch{saveError();}};
  const saveDrafts=()=>{try{storage.setItem(PRACTICE_DRAFT_KEY,JSON.stringify({version:1,sessions:drafts}));}catch{saveError();}};
  const titleFor=id=>isApplication(id)?'오답 응용':({daily:'입문 이어하기',light:'입문 3문제','daily-intermediate':'중급 이어하기','light-intermediate':'중급 3문제',retry:'다시 도전','retry-intermediate':'중급 다시 도전',review:'기억을 깨우는 복습','review-intermediate':'중급 표현 복습'}[id]||(reinforcementCourse(id)?reinforcementCourse(id).title+' · 더 연습':practicePacks.find(p=>p.id===id)?.title));
  const levelPacks=()=>practicePacks.filter(pack=>pack.level===state.level);
  const quickId=mode=>mode+(state.level==='intermediate'?'-intermediate':'');
  function applicationButton(){
    const paused=drafts[quickId('apply')];
    const count=paused?paused.questionIds.length-paused.index:applicationQuestions(state).length;
    if(!count)return '';
    return '<button type="button" class="apply-button" data-action="practice-apply">'+icon('sparkles')+
      '<span>'+(paused?'오답 응용 이어하기':'다른 문장으로 연습')+' · '+count+'문제</span>'+icon('arrow')+'</button>';
  }
  const levelDue=()=>dueQuestions(state,undefined,state.level);
  const renderLevelPicker=()=>'<div class="practice-level-picker" role="group" aria-label="학습 수준">'+[['beginner','입문','기본 패턴'],['intermediate','중급','과거 · 가정 · 의견']].map(([value,label,detail])=>'<button type="button" data-action="practice-level" data-value="'+value+'" aria-pressed="'+(state.level===value)+'"><b>'+label+'</b><span>'+detail+'</span></button>').join('')+'</div>';
  function stash() {
    if(!session||session.summary)return;
    drafts[session.packId]={packId:session.packId,runId:session.runId,questionIds:session.deck.map(q=>q.id),formats:session.deck.map(q=>q.sentence?'sentence':q.kind),index:session.index,
      results:session.results.map(r=>({...r})),continued:session.continued,updatedAt:Date.now(),
      current:{draft:session.draft,focus:session.focus,selected:[...session.selected],tiles:[...session.tiles],choice:session.choice,hints:session.hints,hadError:session.hadError,status:session.status,supported:session.supported,errors:session.errors}};
    saveDrafts();
  }
  const resumeInfo=()=>{
    const draft=Object.values(drafts).filter(item=>questionById(item.questionIds[0])?.level===state.level).sort((a,b)=>b.updatedAt-a.updatedAt)[0];
    if(!draft)return null;
    const answered=['correct','revealed'].includes(draft.current.status);
    return {packId:draft.packId,title:titleFor(draft.packId),index:draft.index,total:draft.questionIds.length,
      remaining:draft.questionIds.length-draft.index-Number(answered)};
  };
  const active=()=>session?.deck[session.index];
  const packDone=pack=>state.completed.includes(pack.id);
  const packStarted=pack=>Boolean(drafts[pack.id]||drafts['reinforce-'+pack.id])||(!packDone(pack)&&pack.questions.some(q=>state.cards[q.id]));
  const done=()=>['correct','revealed'].includes(session.status);
  const tileMode=()=>active().kind==='order'||session.supported;
  const answerValue=()=>tileMode()?session.selected.map(i=>session.tiles[i]).join(session.supported?supportTiles(active()).joiner:' '):active().kind==='choice'?session.choice:session.draft;
  const combo=()=>{
    let count=session.status==='correct'&&!session.hints&&!session.hadError?1:0;
    if(!count)return 0;
    for(const r of [...session.results].reverse()){if(!r.correct||r.needsReview)break;count++;}
    return count;
  };
  function start(id,continued=false,retryQuestions) {
    const pack=practicePacks.find(p=>p.id===id),paused=retryQuestions?null:drafts[id];
    let deck;
    if(paused)deck=paused.questionIds.map((qid,i)=>{
      const q=questionById(qid);
      if(paused.formats[i]==='sentence')return asSentence({...q,transfer:q.transfer===true&&!state.cards[qid]&&!isRecallRound(id)});
      if((paused.formats[i]==='input'&&q.kind!=='input')||isRecallRound(id))return asRecall(q);
      return {...q,transfer:q.transfer===true&&!state.cards[qid]};
    });
    else if(isApplication(id))deck=applicationQuestions(state,roundLevel(id)).map(q=>asSentence(asRecall(q)));
    else if(id==='retry'||id==='retry-intermediate')deck=retryQuestions?.map(q=>q.sentence?asSentence(asRecall(q)):asRecall(q));
    else if(ROUND_SIZES[id])deck=dailyDeck(state,undefined,ROUND_SIZES[id],roundLevel(id));
    else if(reinforcementCourse(id))deck=reinforcementDeck(state,id);
    else if(id==='review'||id==='review-intermediate')deck=reviewDeck(state,undefined,roundLevel(id)).slice(0,5);
    else deck=pack?.questions.map(q=>({...q,transfer:q.transfer===true&&!state.cards[q.id]}));
    if(!deck?.length)return;
    if(state.level!==deck[0].level){state.level=deck[0].level;libraryUnit='all';save();}
    openDialog();
    session={packId:id,title:titleFor(id),deck,index:paused?.index||0,results:paused?.results.map(r=>({...r}))||[],continued:paused?.continued||continued,summary:null,
      runId:paused?.runId||('run-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)),renderKey:null,explain:false,meet:false,metFulls:new Set()};
    if(paused){Object.assign(session,paused.current);session.selected=[...paused.current.selected];session.tiles=[...paused.current.tiles];}
    else prepare();
    render();
  }
  function prepare() {
    Object.assign(session,{draft:'',focus:null,selected:[],hints:0,hadError:false,status:'idle',message:'',choice:null,accentOpen:false,supported:false,errors:0,explain:false,composing:false,renderKey:null});
    session.tiles=shuffle(active().tiles||[]);
    // Sentence-first pass 1: a sentence the learner has never met is met
    // before it is tested. Recall rounds (review, retry, applications) and
    // resumed drafts skip the meeting, and a sentence already met earlier in
    // this same round is not met twice. Meeting is exposure only: it never
    // touches hints, grading or the card schedule.
    const q=active();
    session.meet=Boolean(q&&!isRecallRound(session.packId)&&!state.cards[q.id]&&!session.metFulls.has(normalizeAnswer(q.full)));
    if(session.meet)session.metFulls.add(normalizeAnswer(q.full));
  }
  const modeLabel=q=>session.supported?'카드로 연습':q.kind==='order'?'단어를 순서대로':q.kind==='choice'?'빈칸에 맞는 말':q.mode==='word'?'단어 쓰기':q.cue?'빈칸 채우기':'문장 쓰기';
  // Lou's one-line guide in the goal bubble. Lines rotate by question type so
  // the same sentence never repeats back to back, even in a run of one type.
  const guideKind=q=>q.kind==='order'?'order':q.kind==='choice'?'choice':q.mode==='word'?'word':q.cue?'blank':'sentence';
  const guideLines={
    choice:['뜻을 보고 빈칸에 어울리는 말을 골라요.','선택지를 뜻과 하나씩 맞춰 봐요.'],
    order:['카드를 눌러 문장을 순서대로 만들어요.','먼저 주어를 찾으면 순서가 쉬워져요.'],
    word:['한 단어만 떠올려서 써 봐요.','소리 내어 말해 보고 그대로 써 봐요.'],
    blank:['빈칸에 들어갈 말을 떠올려 써 봐요.','문장 전체를 읽으면 빈칸이 보여요.'],
    sentence:['문장 전체를 천천히 써 봐요.','아는 단어부터 이어서 완성해요.'],
    cards:['카드가 도와줘요. 순서대로 눌러 봐요.','카드를 하나씩 눌러 문장을 만들어요.']
  };
  function louGuide(q) {
    if(session.supported)return guideLines.cards[0];
    const kind=guideKind(q);
    let streak=0;
    for(let i=session.index-1;i>=0&&guideKind(session.deck[i])===kind;i--)streak++;
    const lines=guideLines[kind];
    return lines[streak%lines.length];
  }
  // The slot is the blank's answer inside the completed sentence. Locate it
  // only when it appears exactly once, so variants (negations, repeats) never
  // highlight the wrong word; otherwise the sentence is shown plain.
  function slotSegments(q) {
    if(!q.cue||!q.answer)return null;
    const at=q.full.indexOf(q.answer);
    if(at<0||q.full.indexOf(q.answer,at+1)>=0)return null;
    return {before:q.full.slice(0,at),slot:q.answer,after:q.full.slice(at+q.answer.length)};
  }
  function highlightedFull(q) {
    const seg=slotSegments(q);
    if(!seg)return escape(q.full);
    return escape(seg.before)+'<mark class="slot-mark">'+escape(seg.slot)+'</mark>'+escape(seg.after);
  }
  function renderMeet() {
    const q=active();
    content.innerHTML=dialogHeader(session.title,1,(session.index+1)+' / '+session.deck.length,!saveFailed)+
      `<div class="dialog-body practice-body meet-body" data-practice-meet="${q.id}">
        <div class="meet-card">
          <span class="meet-eyebrow">새 문장 만나기</span>
          ${q.context?'<p class="practice-context"><span>상황</span> '+escape(q.context)+'</p>':''}
          <p class="meet-full" lang="fr">${highlightedFull(q)}</p>
          <p class="meet-ko">${escape(q.ko)}</p>
          <button class="sound-button" data-action="practice-sound">${icon('sound')}듣기</button>
        </div>
      </div>
      <div class="dialog-footer practice-footer game-footer"><div class="footer-action"><button class="primary-button" data-action="practice-meet-start">문장 만들기 시작${icon('arrow')}</button></div></div>`;
    const track=content.querySelector('.dialog-progress');
    if(track){const percent=session.index/session.deck.length*100;track.setAttribute('aria-valuenow',Math.round(percent));track.firstElementChild.style.width=percent+'%';}
    focusDialog();
    stash();
  }
  function explanation(q) {
    const articles=grammarsForQuestion(q),links=articles.map(article=>'<button type="button" class="grammar-lookup" data-action="practice-grammar" data-grammar-target="'+article.id+'" aria-haspopup="dialog">'+icon('book')+escape(articles.length===1?'문법 보기':article.title)+icon('chevron')+'</button>').join('');
    if(!done()){
      // A rule can quote the answer itself, particularly on vocabulary cards.
      const rule=lessonForQuestion(q.id).rule;
      const quotesAnswer=[q.answer,q.full].some(text=>normalizeAnswer(rule).includes(normalizeAnswer(text)));
      const clue=quotesAnswer?q.hint:rule;
      return '<p>'+renderGrammarText(clue,escape)+'</p>'+
        (links?'<details class="answer-detail"><summary>관련 문법 보기</summary>'+links+'</details>':'');
    }
    const link=isApplication(session.packId)&&state.applications.find(item=>item.to===q.id);
    const source=link&&questionById(link.from);
    const comparison=source?'<div class="apply-source"><strong>지난 문제</strong> '+escape(source.ko)+'<br><span lang="fr">'+escape(source.full)+'</span></div>':'';
    return '<b lang="fr">'+highlightedFull(q)+'</b><p>'+renderGrammarText(q.note,escape)+'</p>'+comparison+'<details class="answer-detail"><summary>조금 더 알아보기</summary>'+renderMiniLesson(q.id,escape)+links+'</details>';
  }
  function tilesHTML() {
    const q=active(),finished=done();
    return '<div class="tile-answer" aria-label="선택한 단어">'+(session.status==='revealed'?'<span class="revealed-tiles" lang="fr">'+escape(q.answer)+'</span>':session.selected.length?session.selected.map((index,i)=>'<button class="word-tile selected '+(i===session.justPlaced?'just-placed':'')+'" data-action="practice-unpick" data-index="'+i+'" '+(finished?'disabled':'')+' aria-label="'+escape(session.tiles[index])+' 선택 취소">'+escape(session.tiles[index])+'</button>').join(''):'<span class="tile-placeholder">카드를 눌러 완성해요</span>')+'</div><div class="tile-pool" aria-label="문장을 만들 단어">'+session.tiles.map((tile,i)=>'<button class="word-tile" data-action="practice-pick" data-index="'+i+'" '+(finished||session.selected.includes(i)?'disabled':'')+'>'+escape(tile)+'</button>').join('')+'</div><div class="tile-tools"><span>선택한 카드를 누르면 취소돼요</span><button class="text-link" data-action="practice-clear" '+(finished||!session.selected.length?'disabled':'')+'>다시 배열</button></div>'+(session.supported&&!finished?'<button class="text-link type-again" data-action="practice-type">직접 쓸게요</button>':'');
  }
  function inputHTML(q) {
    const placeholder=q.sentence?'프랑스어로 문장 전체를 써 보세요':q.mode==='word'?'배운 단어':q.cue?'여기에 답을 써요':'프랑스어로 써보세요';
    const letters=['é','è','ê','ë','à','â','ç','î','ï','ô','ù','û','ü','œ','’'];
    const attributes=`id="practice-input" class="practice-input" lang="fr" maxlength="180" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-describedby="practice-goal typing-help" placeholder="${placeholder}"`;
    const field=!q.cue&&q.mode!=='word'
      ? `<textarea ${attributes} rows="2">${escape(session.draft)}</textarea>`
      : `<input ${attributes} type="text" value="${escape(session.draft)}">`;
    return `<div class="entry-line"><form id="practice-form"><label class="visually-hidden" for="practice-input">${modeLabel(q)}</label>${field}</form>
      <button type="button" class="accent-toggle" data-action="practice-accents" aria-label="프랑스어 악센트 글자" aria-expanded="false" aria-controls="accent-keys">é</button></div>
      <div id="accent-keys" class="accent-keys" role="group" aria-label="프랑스어 글자 입력" hidden>${letters.map(letter=>`<button type="button" data-action="practice-accent" data-value="${letter}" aria-label="${letter} 입력">${letter}</button>`).join('')}</div>
      <small id="typing-help">대소문자·마침표는 자유롭게</small>`;
  }
  function choicesHTML(q) {
    if(session.choicesFor!==q.id){session.choicesFor=q.id;session.choices=shuffle(q.choices||[]);}
    return '<div class="practice-options'+(session.choices.length===3&&session.choices.every(choice=>choice.length<=7)?' short-options':'')+'">'+session.choices.map(choice=>'<button class="choice" data-action="practice-choice" data-value="'+escape(choice)+'">'+escape(choice)+'</button>').join('')+'</div>';
  }
  function feedbackText() {
    if(session.status==='revealed')return '확인했어요. 다음에 다시 떠올려봐요.';
    if(session.status==='alternative')return session.message || alternativeFeedback(active(),answerValue());
    if(session.status==='correct' && active().id==='past-background-4')return '맞아요! lisais가 그때 하던 일을 나타내요. 시간 표현은 문장 앞이나 뒤에 올 수 있어요.';
    if(session.status==='correct' && !active().cue && normalizeAnswer(answerValue())!==normalizeAnswer(active().answer))return '맞아요! 이렇게 말해도 뜻이 잘 전달돼요.';
    if(session.status==='correct')return '';
    if(session.supported&&session.status!=='correct')return '카드로 한 번 만들어볼까요?';
    if(session.message)return session.message;
    if(session.hints)return active().hint;
    return active().kind==='choice'?'맞는 말을 골라요.':tileMode()?'카드를 눌러 문장을 만들어요.':'떠오르는 답을 써보세요.';
  }
  function successBanner() {
    const count=combo();
    const message=count>=3?count+'개 연속 정답!':session.hadError?'이번엔 정답이에요!':'정답이에요!';
    return `<div class="answer-success">
      ${icon('check','success-check')}<strong id="success-message">${message}</strong>
      <span class="success-lou" aria-hidden="true">${renderMascot(count>=3?'complete':'correct')}</span>
    </div>`;
  }
  function renderFooter() {
    const q=active(),finished=done(),choice=q.kind==='choice'&&!session.supported;
    const why=finished||session.status==='wrong'
      ? `<button class="why-button" data-action="practice-why" aria-expanded="${Boolean(session.explain)}" aria-controls="practice-explanation">${finished?(session.explain?'해설 닫기':'해설 보기'):(session.explain?'힌트 닫기':'문법 힌트')}</button>`:'';
    const hint=finished?'':`<button class="text-link footer-hint" data-action="practice-hint">${session.hints?'정답 보기':'힌트'}</button>`;
    let primary='';
    if(finished)primary=`<button class="primary-button" data-action="practice-next" ${session.status==='correct'?'aria-describedby="success-message"':''}>${session.index===session.deck.length-1?'한 판 마치기':'다음'}${icon('arrow')}</button>`;
    else if(!choice)primary=`<button class="primary-button" ${tileMode()?'data-action="practice-check"':'type="submit" form="practice-form"'} ${(tileMode()?session.selected.length!==session.tiles.length:!session.draft.trim())?'disabled':''}>${session.status==='wrong'?'다시 확인':'확인'}${icon('check')}</button>`;
    return why+hint+primary;
  }
  function render({tilesChanged=false,focusAction=null,focusIndex=null,checked=false}={}) {
    if(!session)return;
    if(session.summary)return renderResult();
    if(session.meet)return renderMeet();
    const q=active(),finished=done(),key=q.id+':'+(session.supported?'support':q.kind);
    const rebuild=session.renderKey!==key;
    const scroll=content.querySelector('.dialog-body')?.scrollTop||0;
    if(rebuild) {
      const goal='<div class="practice-goal">'+renderMascot('idle')+'<p id="practice-goal"><strong>이번에 연습할 표현</strong> '+escape(goalForQuestion(q.id))+'<span class="lou-guide">'+escape(louGuide(q))+'</span></p></div>';
      const interaction=tileMode()?tilesHTML():q.kind==='choice'?choicesHTML(q):inputHTML(q);
      const glossary=q.glossary?'<p class="practice-glossary">'+escape(q.glossary).replace(/^새 단어: /,'')+'</p>':'';
      const context=q.context?'<p class="practice-context"><span>상황</span> '+escape(q.context)+'</p>':'';
      content.innerHTML=dialogHeader(session.title,1,(session.index+1)+' / '+session.deck.length,!saveFailed)+
        `<div class="dialog-body practice-body game-body" data-practice-question="${q.id}">
          <div class="exercise-heading"><span class="exercise-mode">${modeLabel(q)}</span><span class="exercise-stage">${isApplication(session.packId)?'같은 규칙으로':q.transfer?'새 문장 도전':q.phase}</span><button class="notes-toggle" data-action="practice-notes" aria-expanded="false" aria-controls="question-notes">${glossary?'표현·단어':'연습할 표현'}</button></div>
          <div class="practice-question"><div id="question-notes">${goal}${glossary}</div>
          <div class="question-copy">${context}<h3 class="practice-prompt">${escape(q.ko)}</h3>${q.cue?'<p class="practice-cue" lang="fr"></p>':''}</div>
          <div class="answer-zone" id="practice-answer">${interaction}</div>
          <div class="feedback-slot"><div class="feedback-strip" id="practice-feedback" hidden><p class="feedback-message" id="practice-message" role="status"></p><div id="word-feedback"></div></div></div></div>
          <section id="practice-explanation" class="explanation-sheet" tabindex="-1" aria-label="문제 해설" hidden></section></div>
          <div class="dialog-footer practice-footer game-footer"><div class="footer-action"></div></div>`;
      session.renderKey=key;focusDialog();
    } else if(tileMode()&&(tilesChanged||finished))content.querySelector('#practice-answer').innerHTML=tilesHTML();
    const correct=session.status==='correct';
    const actions=content.querySelector('.footer-action');
    // Keep the banner in place when toggling the explanation.
    if(correct&&!content.querySelector('.answer-success')){
      actions.insertAdjacentHTML('beforebegin',successBanner());
      content.querySelector('.game-body').classList.add('is-correct');
      if(checked)actions.parentElement.classList.add('just-answered');
    }
    actions.innerHTML=renderFooter();
    const percent=(session.index+(finished?1:0))/session.deck.length*100;
    const track=content.querySelector('.dialog-progress');track.setAttribute('aria-valuenow',Math.round(percent));track.firstElementChild.style.width=percent+'%';
    const cue=content.querySelector('.practice-cue');if(cue)cue.innerHTML=escape(q.cue).replace('___','<span class="blank-space '+(finished?'is-filled':'')+'">'+(finished?escape(q.answer):'···')+'</span>');
    const input=content.querySelector('#practice-input');
    if(input){
      input.disabled=finished;input.setAttribute('aria-invalid',String(session.status==='wrong'));
      if(session.status==='revealed')input.value=q.answer;
      fitPracticeInput(input);
      const toggle=content.querySelector('[data-action="practice-accents"]');toggle.disabled=finished;
      content.querySelectorAll('[data-action="practice-accent"]').forEach(button=>button.disabled=finished);
      const paletteOpen=session.accentOpen&&!finished;
      content.querySelector('#accent-keys').hidden=!paletteOpen;toggle.setAttribute('aria-expanded',String(paletteOpen));
    }
    content.querySelectorAll('[data-action="practice-choice"]').forEach(button=>{
      button.disabled=finished;button.classList.toggle('correct',finished&&button.dataset.value===q.answer);
      button.classList.toggle('incorrect',session.status==='wrong'&&button.dataset.value===session.choice);
    });
    const feedback=content.querySelector('#practice-feedback');
    const color={correct:'success',wrong:'retry',revealed:'revealed',alternative:'alternative'}[session.status]||'neutral';
    feedback.className='feedback-strip '+color;
    const message=session.status==='idle'&&!session.hints?'':feedbackText();
    feedback.hidden=!message;
    feedback.querySelector('.feedback-message').textContent=message;
    if(input){
      if(session.status==='wrong')input.setAttribute('aria-errormessage','practice-feedback');
      else input.removeAttribute('aria-errormessage');
    }
    const marks=content.querySelector('#word-feedback');
    if(session.status==='wrong'&&q.kind==='input'&&!session.supported) {
      const feedback=answerFeedback(q,session.draft);
      marks.innerHTML='<div class="answer-attempt" aria-label="입력한 답 확인">'+feedback.tokens.map(token=>'<mark class="attempt-word '+(token.kind==='ok'?'ok':token.kind==='missing'?'missing':'needs-work')+'">'+escape(token.text)+'</mark>').join(' ')+'</div>';
    }else marks.innerHTML='';
    const panel=content.querySelector('#practice-explanation');panel.hidden=!session.explain;
    panel.setAttribute('aria-label',finished?'문제 해설':'문법 힌트');
    if(session.explain)panel.innerHTML=explanation(q)+(finished?'<button class="sound-button" data-action="practice-sound">'+icon('sound')+'듣기</button>':'');
    else panel.innerHTML='';
    const body=content.querySelector('.dialog-body');if(!rebuild)body.scrollTop=scroll;
    stash();
    if(finished&&(checked||rebuild))content.querySelector('[data-action="practice-next"]')?.focus({preventScroll:true});
    else if(checked&&input)input.focus({preventScroll:true});
    if(checked&&(correct||!feedback.hidden))showPracticeAnswer(body);
    if(focusAction)content.querySelector('[data-action="'+focusAction+'"]'+(focusIndex!==null?'[data-index="'+focusIndex+'"]':''))?.focus({preventScroll:true});
    session.justPlaced=null;
  }
  function check() {
    if(!session||session.summary||session.composing||done())return;
    const q=active(),value=answerValue();
    if(!value?.trim())return;
    if(tileMode()&&session.selected.length!==session.tiles.length)return;
    session.explain=false;session.accentOpen=false;
    const alternative=alternativeFeedback(q,value);
    if(isCorrect(q,value)){session.status='correct';session.message='';playFeedback('correct');}
    else if(alternative) {
      session.status='alternative';session.message=alternative;
    } else {
      if(!session.supported && !session.focus)session.focus=mistakeFocus(q,value);
      session.hadError=true;session.status='wrong';session.errors++;session.hints=Math.max(1,session.hints);
      const feedback=q.kind==='input'&&!session.supported?answerFeedback(q,value):null;
      session.message=feedback?.accentOnly?'철자는 맞아요. 악센트만 확인해요.':feedback?.tokens.some(t=>t.kind==='missing')?'빠진 단어가 있어요.':tileMode()?'단어 순서를 한 번 바꿔봐요.':q.kind==='choice'?q.hint:'표시된 부분을 다시 써볼까요?';
      if(q.kind==='input'&&!session.supported&&session.errors===2&&!feedback?.accentOnly) {
        session.supported=true;session.tiles=shuffle(supportTiles(q).tiles);session.selected=[];session.message='카드로 한 번 만들어볼까요?';
      }
      if(!feedback?.accentOnly)playFeedback('wrong');
    }
    render({tilesChanged:true,checked:true});
  }
  function advance() {
    if(!session||session.summary||!done())return;
    const q=active();
    session.results.push({id:q.id,...(session.hadError?{hadError:true,focus:session.focus}:{}),...(q.sentence?{sentence:true}:{}),correct:session.status==='correct',independent:session.status==='correct'&&q.kind==='input'&&!session.hints&&!session.hadError&&!session.supported,needsReview:session.hadError||session.hints>0||session.status==='revealed'});
    if(session.index<session.deck.length-1){session.index++;prepare();render();}
    else {
      session.summary=recordPractice(state,session.results,{packId:session.packId,continued:session.continued,runId:session.runId});
      delete drafts[session.packId];save();saveDrafts();onFinish(session.summary);playFeedback('complete');renderResult();
    }
  }
  function renderResult() {
    const s=session.summary,retry=session.results.filter(r=>r.needsReview||!r.correct).map(r=>questionById(r.id));
    const progress=dailyProgress(state);
    const growth=isApplication(session.packId)?'다른 문장으로 혼자 쓴 답 '+s.independent+' / '+s.total+'개':s.recovered?'막혔던 '+s.recovered+'개를 혼자 풀었어요.':s.newSentences?'새 문장 '+s.newSentences+'개를 혼자 썼어요.':s.newQuestions?'처음 푼 문제 '+s.newQuestions+'개 완료!':'기억을 한 번 더 단단하게.';
    const course=practicePacks.find(pack=>pack.id===session.packId)||reinforcementCourse(session.packId);
    const moreId=course?.reinforcement.some(q=>!state.cards[q.id])?'reinforce-'+course.id:null;
    const target=retry.length?'헷갈린 '+retry.length+'문제 다시 풀기':moreId?'이 표현 더 연습 · 5문제':drafts[quickId('light')]?'이어서 풀기':'다음 3문제';
    const apply=(retry.length||isApplication(session.packId)||session.packId.startsWith('retry'))?applicationButton():'';
    const recap=retry.length?'<details class="practice-recap"><summary>다시 볼 표현 '+retry.length+'개</summary>'+
      retry.map(q=>'<article><b lang="fr">'+escape(q.full)+'</b><p>'+escape(q.ko)+'</p></article>').join('')+'</details>':'';
    const stamp=progress.questions>=3?'오늘 스탬프 '+stampsForQuestions(progress.questions)+'개':'오늘 목표 '+progress.questions+'/3문제';
    content.innerHTML=dialogHeader('한 판 완료')+`
      <div class="dialog-body practice-body practice-completion game-result center">
        <div class="result-mascot">${renderMascot('complete')}</div>
        <h3 class="dialog-title result-growth" tabindex="-1">${escape(growth)}</h3>
        ${saveFailed?'<p class="inline-alert">지금은 이 기기에 기록을 저장하지 못하고 있어요.</p>':''}
        <div class="result-actions">
          <button class="primary-button" data-action="practice-close">${icon('check')}오늘은 여기까지</button>
          <button class="secondary-button" data-action="${retry.length?'practice-retry':'practice-more'}">${target}${icon('arrow')}</button>
          ${apply}
        </div>
        <div class="result-stats">
          <span>맞힌 문제 <strong>${s.correct} / ${s.total}</strong></span>
          <span class="completion-reward">${s.xp?'+'+s.xp:'0'} XP</span>
          <span class="result-stamp">${stamp}</span>
        </div>
        <p class="next-gift">${escape(rewardNote())}</p>
        <button class="text-link result-record-link" data-action="record-open" data-value="${s.date}">오늘 학습 인증 ${icon('sparkles')}</button>
        ${recap}
      </div>`;
    focusDialog();content.querySelector('.dialog-title')?.focus({preventScroll:true});
    if(!retry.length&&moreId){const button=content.querySelector('[data-action="practice-more"]');button.dataset.action='practice-reinforce';button.dataset.id=moreId;}
  }
  function packCard(pack) {
    const done=packDone(pack),paused=drafts[pack.id],recommended=nextPack(state).id===pack.id;
    const seen=pack.questions.filter(q=>state.cards[q.id]).length;
    const pct=paused?Math.round(paused.index/pack.questions.length*100):done?100:Math.round(seen/pack.questions.length*100);
    const topic=pack.level==='intermediate'?'<span class="practice-topic">'+escape(pack.subtitle)+'</span>':'<span class="practice-pattern" lang="fr">'+escape(pack.pattern.split('+')[0].trim())+'</span>';
    const extraId='reinforce-'+pack.id,extraDraft=drafts[extraId],extraSeen=pack.reinforcement.filter(q=>state.cards[q.id]).length;
    const extra=done||extraDraft||extraSeen?'<button class="pack-reinforce" data-action="practice-reinforce" data-id="'+extraId+'" aria-label="'+escape(pack.title)+' 더 연습"><span>'+(extraDraft?'응용 이어하기':extraSeen===pack.reinforcement.length?'응용 다시 연습':'응용 5문제')+'</span><small>'+(extraDraft?(extraDraft.index+1)+' / '+extraDraft.questionIds.length+'문제':extraSeen+' / '+pack.reinforcement.length+'문제')+'</small>'+icon('chevron')+'</button>':'';
    return '<div class="practice-pack-group"><button class="practice-pack '+(packStarted(pack)?'in-progress':done?'is-complete':'')+'" data-action="practice-start" data-id="'+pack.id+'"><span class="pack-icon '+pack.color+'">'+icon(pack.icon)+'</span><span class="pack-copy"><small>'+(paused?'이어서 학습':done?'기본 연습 완료':seen?'학습 중':recommended?'오늘의 추천':'시작 전')+'</small><h3>'+escape(pack.title)+'</h3><span class="pack-detail">'+topic+'<span>'+(paused?(paused.index+1)+' / '+pack.questions.length+'문제':'기본 '+pack.questions.length+' · 응용 '+pack.reinforcement.length+'문제')+'</span></span><span class="pack-progress" aria-label="기본 연습 '+pct+'% 완료"><i style="width:'+pct+'%"></i></span></span><span class="pack-arrow">'+icon(done&&!paused?'check':'chevron')+'</span></button>'+extra+'</div>';
  }
  function renderLibrary({compact=false}={}) {
    const packsInLevel=levelPacks(),units=practiceUnits.filter(unit=>unit.level===state.level);
    const completed=packsInLevel.filter(packDone).length;
    const groups=units.filter(unit=>libraryUnit==='all'||libraryUnit===unit.id);
    const statuses=[['all','모두'],['active','진행 중'],['new','시작 전'],['done','완료']];
    const unitButtons=[['all','전체'],...units.map((unit,i)=>[unit.id,unit.filterLabel||(i+1)+'단계'])];
    const filterButton=(action,selected,[value,label])=>`<button type="button" class="filter-button ${selected===value?'active':''}" data-action="${action}" data-value="${value}" aria-pressed="${selected===value}">${label}</button>`;
    const activeFilters=[libraryUnit==='all'?'':unitButtons.find(([value])=>value===libraryUnit)?.[1],libraryStatus==='all'?'':statuses.find(([value])=>value===libraryStatus)?.[1]].filter(Boolean).join(' · ');
    const filters=compact?'':renderLevelPicker()+`<details class="course-filter-tools reference-group"><summary>코스 필터<small>${activeFilters||'전체 코스'}</small></summary>
      <div class="curriculum-filters" role="group" aria-label="코스 단계">${unitButtons.map(option=>filterButton('practice-unit',libraryUnit,option)).join('')}</div>
      <div class="course-status-filters" role="group" aria-label="코스 진행 상태">${statuses.map(option=>filterButton('practice-status',libraryStatus,option)).join('')}</div></details>`;
    let listing;
    if(compact) {
      const ids=[resumeInfo()?.packId,nextPack(state).id,...packsInLevel.filter(p=>!packDone(p)).map(p=>p.id),...packsInLevel.map(p=>p.id)];
      const packs=[...new Set(ids)].map(id=>packsInLevel.find(p=>p.id===id)).filter(Boolean).slice(0,3);
      listing='<div class="practice-pack-grid">'+packs.map(packCard).join('')+'</div>';
    } else {
      listing=groups.map((unit,i)=>{
        const packs=packsInLevel.filter(p=>unit.packs.includes(p.id)&&(libraryStatus==='all'||libraryStatus==='active'&&packStarted(p)||libraryStatus==='new'&&!packDone(p)&&!packStarted(p)||libraryStatus==='done'&&packDone(p)&&!drafts[p.id]));
        if(!packs.length)return '';
        return '<section class="curriculum-unit"><div class="unit-heading"><span>'+String(units.indexOf(unit)+1).padStart(2,'0')+'</span><div><h3>'+unit.title+'</h3><p>'+unit.description+'</p></div><small>'+unit.packs.filter(id=>state.completed.includes(id)).length+' / '+unit.packs.length+'</small></div><div class="practice-pack-grid">'+packs.map(packCard).join('')+'</div></section>';
      }).join('')||'<div class="empty-state course-empty"><p>이 조건에 맞는 코스가 없어요.</p><button class="secondary-button" data-action="practice-filter-reset">전체 코스 보기</button></div>';
    }
    return '<section class="practice-library" data-compact="'+compact+'" aria-label="문장 만들기 코스"><div class="section-heading"><div><h2>'+ (state.level==='intermediate'?'중급 문장 연습':'나의 프랑스어 코스') +'</h2></div>'+(compact?'<a class="text-link" href="#lessons" data-action="open-practice">전체 '+packsInLevel.length+'개'+icon('chevron')+'</a>':'<span class="section-count">'+completed+' / '+packsInLevel.length+' 코스 완료</span>')+'</div>'+(compact?'':applicationButton())+filters+listing+(levelDue().length?'<button class="practice-due" data-action="practice-due">'+icon('cards')+'다시 꺼내볼 표현 '+levelDue().length+'개<span>복습 시작'+icon('arrow')+'</span></button>':'')+'</section>';
  }
  function refreshLibrary() {
    const library=document.querySelector('.practice-library');
    if(!library)return;
    const expanded=library.querySelector('.course-filter-tools')?.open;
    const active=document.activeElement?.dataset;
    library.outerHTML=renderLibrary({compact:library.dataset.compact==='true'});
    const filters=document.querySelector('.course-filter-tools');
    if(filters&&expanded){
      filters.open=true;
      if(active?.action)filters.querySelector(`[data-action="${active.action}"][data-value="${active.value}"]`)?.focus({preventScroll:true});
    }
  }
  document.addEventListener('pointerdown',event=>{
    if(event.target.closest('[data-action="practice-accent"], [data-action="practice-accents"]'))event.preventDefault();
  });
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-action^="practice-"]');if(!button||button.disabled)return;
    const action=button.dataset.action;
    if(action==='practice-level'){
      if(!['beginner','intermediate'].includes(button.dataset.value))return;
      state.level=button.dataset.value;libraryUnit='all';libraryStatus='all';save();onLevelChange();
      document.querySelector('[data-action="practice-level"][data-value="'+state.level+'"]')?.focus({preventScroll:true});return;
    }
    if(action==='practice-unit'||action==='practice-status'||action==='practice-filter-reset') {
      if(action==='practice-unit')libraryUnit=button.dataset.value;
      else if(action==='practice-status')libraryStatus=button.dataset.value;
      else {libraryUnit='all';libraryStatus='all';}
      refreshLibrary();document.querySelector(action==='practice-filter-reset'?'[data-action="practice-unit"][data-value="all"]':'[data-action="'+action+'"][data-value="'+button.dataset.value+'"]')?.focus({preventScroll:true});return;
    }
    if(action==='practice-resume'){const paused=resumeInfo();if(paused)start(paused.packId);return;}
    if(action==='practice-start'){start(button.dataset.id||nextPack(state).id);return;}
    if(action==='practice-reinforce'){start(button.dataset.id,true);return;}
    if(action==='practice-light'){start(quickId('light'));return;}
    if(action==='practice-apply'){start(quickId('apply'),true);return;}
    if(action==='practice-due'){start(quickId('review'));return;}
    if(action==='practice-close'){closeDialog();return;}
    if(action==='practice-more'){if(session?.summary)start(quickId('light'),true);return;}
    if(action==='practice-retry'){
      if(session?.summary){const retry=session.deck.filter((q,i)=>session.results[i].needsReview||!session.results[i].correct);if(retry.length)start(quickId('retry'),true,retry);}
      return;
    }
    if(!session||session.summary)return;
    const finished=done();
    switch(action) {
      case 'practice-meet-start':session.meet=false;render();break;
      case 'practice-choice':if(!finished){session.choice=button.dataset.value;check();}break;
      case 'practice-pick':
        if(!finished&&!session.selected.includes(Number(button.dataset.index))){session.selected.push(Number(button.dataset.index));session.justPlaced=session.selected.length-1;render({tilesChanged:true,focusAction:'practice-unpick',focusIndex:session.justPlaced});}break;
      case 'practice-unpick':if(!finished){const [index]=session.selected.splice(Number(button.dataset.index),1);render({tilesChanged:true,focusAction:'practice-pick',focusIndex:index});}break;
      case 'practice-clear':if(!finished){session.selected=[];render({tilesChanged:true,focusAction:'practice-pick'});}break;
      case 'practice-type':if(!finished){session.supported=false;session.tiles=[];session.selected=[];render();content.querySelector('#practice-input')?.focus({preventScroll:true});}break;
      case 'practice-check':check();break;
      case 'practice-notes': {
        const open=content.querySelector('.game-body').classList.toggle('notes-open');
        button.setAttribute('aria-expanded',String(open));break;
      }
      case 'practice-hint':
        if(!finished){
          if(session.hints){session.explain=false;session.hints=2;session.status='revealed';}
          else {session.hints=1;session.message=active().hint;if(session.status==='alternative')session.status='idle';}
          render({tilesChanged:true,checked:done(),focusAction:done()?null:'practice-hint'});
          if(!done())showPracticeAnswer(content.querySelector('.game-body'));
        }break;
      case 'practice-why':
        session.explain=!session.explain;if(!finished)session.hints=Math.max(1,session.hints);
        render({focusAction:session.explain?null:'practice-why'});
        if(session.explain){
          const panel=content.querySelector('#practice-explanation');
          panel.focus({preventScroll:true});panel.scrollIntoView?.({block:'start',behavior:'instant'});
        }else showPracticeAnswer(content.querySelector('.game-body'));
        break;
      case 'practice-sound':speak(active().full);break;
      case 'practice-grammar':
        if(!finished)session.hints=Math.max(1,session.hints);stash();
        if(grammarsForQuestion(active()).some(article=>article.id===button.dataset.grammarTarget))openGrammar(button.dataset.grammarTarget,{context:'p:'+session.runId+':'+active().id,opener:button});break;
      case 'practice-next':advance();break;
      case 'practice-accents':
        if(!finished){session.accentOpen=!session.accentOpen;content.querySelector('#accent-keys').hidden=!session.accentOpen;button.setAttribute('aria-expanded',String(session.accentOpen));}break;
      case 'practice-accent': {
        const input=content.querySelector('#practice-input');if(finished||!input)return;
        const start=input.selectionStart??input.value.length,end=input.selectionEnd??start;
        if(input.value.length-(end-start)+button.dataset.value.length>input.maxLength)return;
        input.setRangeText(button.dataset.value,start,end,'end');
        input.dispatchEvent(new window.Event('input',{bubbles:true}));
        input.focus({preventScroll:true});break;
      }
    }
  });
  document.addEventListener('input',event=>{
    if(event.target.id==='practice-input'&&session&&!session.summary){
      session.draft=event.target.value;
      fitPracticeInput(event.target);
      if(session.status==='alternative'||session.status==='wrong'){session.status='idle';session.message='';session.explain=false;render();return;}
      content.querySelector('[form="practice-form"]').disabled=!session.draft.trim();stash();
    }
  });
  document.addEventListener('compositionstart',event=>{if(event.target.id==='practice-input'&&session)session.composing=true;});
  document.addEventListener('compositionend',event=>{if(event.target.id==='practice-input'&&session)session.composing=false;});
  document.addEventListener('keydown',event=>{
    if(event.target.id!=='practice-input'||event.key!=='Enter')return;
    if(event.isComposing||event.keyCode===229||session?.composing){event.preventDefault();return;}
    if(event.target.tagName==='TEXTAREA'&&!event.shiftKey){event.preventDefault();check();}
  });
  document.addEventListener('submit',event=>{if(event.target.id==='practice-form'){event.preventDefault();check();}});
  return {
    key:PRACTICE_KEY,draftKey:PRACTICE_DRAFT_KEY,
    stop:()=>{stash();session=null;content.closest('dialog')?.classList.remove('typing-focused');},
    reset:()=>{state=freshPractice();drafts={};session=null;libraryUnit='all';libraryStatus='all';save();saveDrafts();},
    reload:()=>{state=readPractice(storage);drafts=readPracticeDrafts(storage);},
    questionCount:()=>practicePacks.reduce((n,p)=>n+p.questions.length+p.reinforcement.length,0),
    resumeInfo,dueCount:()=>levelDue().length,recommended:()=>nextPack(state),dailyProgress:()=>dailyProgress(state),
    dayRecords:()=>structuredClone(state.days),
    level:()=>state.level,levelPackCount:()=>levelPacks().length,renderLevelPicker,
    independentCount:()=>independentSentences(state).length,independentExpressions:()=>independentSentences(state),
    renderLibrary,
    renderStats:()=>'<section class="practice-progress"><h2>문장 만들기</h2><div class="practice-stat-row"><span><b>'+state.completed.length+' / '+practicePacks.length+'</b>완료한 코스</span><span><b>'+independentSentences(state).length+'</b>혼자 쓴 문장</span><span><b>'+dailyProgress(state).days+'일</b>학습한 날</span></div><p class="practice-stat-note">문장 연습을 하루 3문제 이상 마친 날이에요.</p></section>'
  };
}
