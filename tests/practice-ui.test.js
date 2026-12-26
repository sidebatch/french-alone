import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { today, STORAGE_KEY } from '../dist/core.js';
import { practicePacks, questionById } from '../dist/practice-data.js';
import { lessonForQuestion, questionLessonIds } from '../dist/practice-lessons.js';
import { goalForQuestion } from '../dist/practice-goals.js';
import { grammarForQuestion, grammarArticles } from '../dist/grammar-data.js';
import { renderGrammarText } from '../dist/grammar-terms.js';
import { GRAMMAR_KEY } from '../dist/grammar-core.js';
import { PRACTICE_KEY, PRACTICE_DRAFT_KEY, freshPractice, recordPractice, addDays, supportTiles } from '../dist/practice-core.js';

let fixtureNumber=0;

test('daily choice keeps the sentence blank through a hint and resume until the learner reveals it',async()=>{
  const f=await setup();
  f.click('[data-action="practice-light"]');
  const q=f.current();
  assert.equal(q.id,'want-1');
  const cue=q.cue.replace('___','···');
  assert.equal(f.$('.practice-cue').textContent,cue);
  assert.ok(!f.$('#study-dialog').textContent.includes(q.full));
  f.click('[data-action="practice-hint"]');
  assert.equal(f.$('.feedback-message').textContent,q.hint);
  assert.equal(f.$('.practice-cue').textContent,cue);
  assert.equal(f.$('.footer-hint').textContent,'정답 보기');
  f.click('#study-dialog [data-action="close"]');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const resumed=await setup(undefined,drafts);
  resumed.click('[data-action="practice-resume"]');
  assert.ok(!resumed.$('#study-dialog').textContent.includes(q.full));
  resumed.click('[data-action="practice-hint"]');
  assert.equal(resumed.$('.practice-cue').textContent,q.full);
  assert.equal(resumed.$('.answer-success'),null,'showing an answer must not celebrate a correct submission');
  assert.equal(resumed.$('.game-body.is-correct'),null);
  resumed.click('[data-action="practice-next"]');
  const result=JSON.parse(resumed.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY)).sessions.light.results[0];
  assert.equal(result.correct,false);
  assert.equal(result.needsReview,true);
});

test('muted practice keeps a clear verdict through explanation and resume without replaying the celebration',async()=>{
  const f=await setup();
  f.click('.header-settings');
  const sound=f.$('#feedback-sounds');
  sound.checked=false;
  sound.dispatchEvent(new f.dom.window.Event('change',{bubbles:true}));
  f.click('#study-dialog [data-action="close"]');
  f.click('[data-action="practice-light"]');
  f.choose('veux');
  const banner=f.$('.game-footer.just-answered .answer-success');
  assert.match(banner.textContent,/정답이에요/);
  assert.ok(f.$('.game-body.is-correct .choice.correct'));
  assert.equal(document.activeElement.getAttribute('aria-describedby'),'success-message');
  f.click('[data-action="practice-why"]');
  assert.equal(f.$('.answer-success'),banner);
  f.click('#study-dialog [data-action="close"]');
  const resumed=await setup(undefined,JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY)));
  resumed.click('[data-action="practice-resume"]');
  assert.ok(resumed.$('.answer-success'));
  assert.equal(resumed.$('.just-answered'),null);
  resumed.click('[data-action="practice-next"]');
  assert.equal(resumed.$('.answer-success'),null);
  resumed.type('veu');
  assert.equal(resumed.$('.answer-success'),null);
  resumed.type('veux');
  assert.match(resumed.$('.answer-success').textContent,/이번엔 정답/);
});

test('Lou recognizes a natural order, preserves it on resume and gives credit only for the requested form',async()=>{
  const f=await setup();
  f.course('order-food');
  while(f.current().id!=='order-food-9') f.answer();
  assert.match(f.$('#practice-goal').textContent,/Je voudrais/);
  f.type('Un thé, s’il vous plaît.');
  assert.match(f.$('.feedback-message').textContent,/카페.*Je voudrais/);
  assert.equal(f.$('[data-action="practice-next"]'),null);
  assert.equal(f.$('#practice-input').getAttribute('aria-invalid'),'false');
  assert.equal(f.$('#word-feedback').textContent,'');
  f.click('#study-dialog [data-action="close"]');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const current=drafts.sessions['order-food'].current;
  assert.equal(current.status,'alternative');
  assert.equal(current.errors,0);
  assert.equal(current.hints,0);
  assert.equal(current.hadError,false);
  const resumed=await setup(undefined,drafts);
  resumed.click('[data-action="practice-resume"]');
  assert.match(resumed.$('.feedback-message').textContent,/카페.*Je voudrais/);
  resumed.type('Je voudrais un thé, s’il vous plaît.');
  resumed.click('[data-action="practice-next"]');
  resumed.type('Un thé, s’il vous plaît.');
  assert.equal(resumed.$('#practice-input').getAttribute('aria-invalid'),'true','the item ordered must match');
  resumed.answer();
  assert.equal(resumed.saved().cards['order-food-9'].independent,true);
});

test('a learner can place the time after the action with the supplied word tiles',async()=>{
  const f=await setup();
  f.course('past-background');
  while(f.current().id!=='past-background-4') f.answer();
  assert.match(f.$('#practice-goal').textContent,/반과거/);
  for(const tile of ['je','lisais','un','livre','Hier','à','huit','heures']) f.pick(tile);
  f.click('[data-action="practice-check"]');
  assert.ok(f.$('[data-action="practice-next"]'));
  assert.match(f.$('.feedback-message').textContent,/lisais/);
  assert.ok(f.$('.game-body.is-correct .tile-answer'));
  assert.match(f.$('.answer-success').textContent,/4개 연속 정답/);
});
async function setup(initialPractice,initialDrafts,initialGrammar) {
  const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  const dom=new JSDOM(html,{url:'https://sidebatch.github.io/french-alone/',pretendToBeVisual:true,runScripts:'outside-only'});
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,location:dom.window.location});
  dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
  dom.window.scrollTo=()=>{};
  if(initialPractice)dom.window.localStorage.setItem(PRACTICE_KEY,JSON.stringify(initialPractice));
  if(initialDrafts)dom.window.localStorage.setItem(PRACTICE_DRAFT_KEY,JSON.stringify(initialDrafts));
  if(initialGrammar)dom.window.localStorage.setItem(GRAMMAR_KEY,JSON.stringify(initialGrammar));
  const errors=[];dom.window.addEventListener('error',event=>errors.push(event.error));
  await import(`../dist/app.js?practice-test=${++fixtureNumber}`);
  const $=selector=>document.querySelector(selector);
  const click=selector=>{
    // While a meeting card is up it is the only thing on screen, so any
    // other tap first goes through it, exactly as a learner's would.
    const meet=$('[data-action="practice-meet-start"]');
    if(meet){const target=typeof selector==='string'?$(selector):selector;if(target!==meet)meet.click();}
    const button=typeof selector==='string'?$(selector):selector;assert.ok(button,`Missing ${selector}`);assert.ok(!button.disabled,`Disabled ${selector}`);button.click();
  };
  // A first-seen sentence opens with a meeting card; the learner taps
  // through it before the question, so the drivers do the same.
  const meetStart=()=>{const button=$('[data-action="practice-meet-start"]');if(button)button.click();};
  const type=value=>{meetStart();const input=$('#practice-input');assert.ok(input);input.value=value;input.dispatchEvent(new dom.window.Event('input',{bubbles:true}));$('#practice-form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));};
  const choose=value=>{meetStart();click([...document.querySelectorAll('[data-action="practice-choice"]')].find(b=>b.dataset.value===value));};
  const pick=value=>{meetStart();click([...document.querySelectorAll('.tile-pool [data-action="practice-pick"]')].find(b=>b.textContent===value&&!b.disabled));};
  const current=()=>{meetStart();return questionById($('.practice-body[data-practice-question]')?.dataset.practiceQuestion);};
  const answer=(beforeNext=()=>{})=>{const q=current();assert.ok(q);if($('#practice-input'))type($('textarea#practice-input')?q.full:q.answer);else if($('[data-action="practice-choice"]'))choose(q.answer);else {(q.kind==='order'?q.tiles:supportTiles(q).tiles).forEach(pick);click('[data-action="practice-check"]');}assert.ok($('[data-action="practice-next"]'));beforeNext(q);click('[data-action="practice-next"]');};
  const nav=route=>{dom.window.history.replaceState({},'','#'+route);dom.window.dispatchEvent(new dom.window.HashChangeEvent('hashchange'));};
  const course=id=>{nav('lessons');const level=practicePacks.find(p=>p.id===id).level;click('[data-action="practice-level"][data-value="'+level+'"]');click('.practice-pack[data-id="'+id+'"]');};
  return {dom,$,click,type,choose,pick,current,answer,nav,course,errors,saved:()=>JSON.parse(dom.window.localStorage.getItem(PRACTICE_KEY))};
}

test('all 250 follow-ups can be completed in five-question rounds with matching lessons and grammar',async()=>{
  const initial=freshPractice();
  for(const pack of practicePacks)recordPractice(initial,pack.questions.map(q=>({id:q.id,correct:true,independent:false})),{packId:pack.id});
  const f=await setup(initial);
  for(const pack of practicePacks){
    f.nav('lessons');f.click('[data-action="practice-level"][data-value="'+pack.level+'"]');
    f.click('[data-action="practice-reinforce"][data-id="reinforce-'+pack.id+'"]');
    for(let n=0;n<10;n++){
      assert.equal(f.current().id,pack.reinforcement[n].id);
      assert.equal(f.$('.practice-prompt').textContent,f.current().ko);
      if(f.current().context){assert.equal(f.$('.practice-context').textContent,'상황 '+f.current().context);assert.ok(!f.current().ko.includes(': '));}
      assert.match(f.$('.dialog-step')?.textContent||f.$('#study-dialog').textContent, /[1-5] \/ 5/);
      f.answer(q=>{
        assert.ok(f.$('#practice-goal').textContent.includes(goalForQuestion(q.id)));
        f.click('[data-action="practice-why"]');
        assert.equal(f.$('[data-mini-lesson]').dataset.miniLesson,questionLessonIds[q.id]);
        assert.ok(f.$('[data-action="practice-grammar"]'));
      });
      if(n===4)f.click('#study-dialog [data-action="practice-reinforce"]');
    }
    assert.equal(f.current(),undefined);f.click('[data-action="practice-close"]');
    assert.match(f.$('[data-action="practice-reinforce"][data-id="reinforce-'+pack.id+'"]').textContent,/10 \/ 10/);
  }
  assert.equal(Object.keys(f.saved().cards).length,500);
  assert.equal(f.saved().completed.length,25);
  assert.deepEqual(f.errors,[]);
});

test('follow-up rounds resume exact input and retry errors without changing basic-course achievements',async()=>{
  const initial=freshPractice(),pack=practicePacks[0];
  recordPractice(initial,pack.questions.map(q=>({id:q.id,correct:true,independent:false})),{packId:pack.id});
  let f=await setup(initial);f.nav('lessons');
  f.click('[data-action="practice-reinforce"][data-id="reinforce-want"]');
  f.answer();f.type('ne');
  assert.equal(f.current().id,'want-extra-2');
  f.click('#study-dialog [data-action="close"]');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  f.nav('lessons');f.$('.course-filter-tools').open=true;f.click('[data-action="practice-status"][data-value="active"]');
  assert.ok(f.$('[data-action="practice-reinforce"][data-id="reinforce-want"]'));
  f=await setup(f.saved(),drafts);f.click('[data-action="practice-resume"]');
  assert.equal(f.current().id,'want-extra-2');assert.equal(f.$('#practice-input').value,'ne');
  while(f.current())f.answer();
  assert.equal(f.saved().runs.at(-1).total,5);
  assert.deepEqual(f.saved().completed,['want']);
  f.click('[data-action="practice-retry"]');assert.equal(f.current().id,'want-extra-2');f.answer();
  assert.equal(f.saved().runs.at(-1).total,1);
  assert.deepEqual(f.errors,[]);
});

test('short rounds retain the input, resume assisted tiles and retry only the difficult question',async()=>{
  const f=await setup();f.click('[data-action="practice-light"]');f.answer();
  f.click('[data-action="practice-meet-start"]');
  const input=f.$('#practice-input');f.type('veu');assert.equal(f.$('#practice-input'),input);
  assert.equal(f.$('.game-body #practice-feedback').hidden,false);
  assert.equal(f.$('.game-footer #word-feedback'),null);
  assert.equal(f.$('#practice-explanation').hidden,true);
  f.click('[data-action="practice-why"]');
  assert.equal(document.activeElement,f.$('#practice-explanation'),'opening the explanation keeps focus out of the keyboard');
  assert.equal(f.$('#practice-explanation').hidden,false);
  f.click('[data-action="practice-why"]');
  assert.equal(document.activeElement,f.$('[data-action="practice-why"]'),'closing the explanation does not reopen the keyboard');
  input.value='vex';input.dispatchEvent(new f.dom.window.Event('input',{bubbles:true}));
  assert.equal(input.getAttribute('aria-invalid'),'false');
  assert.equal(f.$('#word-feedback').textContent,'');
  f.type('vex');assert.equal(f.$('#practice-input'),null);f.pick('v');
  f.click('#study-dialog [data-action="close"]');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const restored=await setup(undefined,drafts);restored.click('[data-action="practice-resume"]');
  assert.equal(restored.current().id,'want-2');assert.equal(restored.$('.tile-answer .word-tile').textContent,'v');
  for(const letter of ['e','u','x'])restored.pick(letter);
  restored.click('[data-action="practice-check"]');restored.click('[data-action="practice-next"]');
  while(restored.current())restored.answer();
  assert.equal(restored.saved().runs[0].independent,1);
  assert.equal(restored.saved().cards['want-2'].independent,false);
  assert.equal(restored.saved().cards['want-3'].sentence,true);
  restored.click('[data-action="practice-retry"]');assert.equal(restored.current().id,'want-2');
  assert.ok(restored.$('#practice-input'));restored.answer();
  assert.equal(restored.saved().runs[1].total,1);assert.equal(restored.saved().runs[1].independent,1);
  assert.match(restored.$('.result-growth').textContent,/막혔던 1개/);
  restored.click('[data-action="practice-more"]');assert.equal(restored.current().id,'want-4');
  assert.equal(restored.errors.length,0);
});

test('three-question round stamps once, updates partial-course filters and survives reload',async()=>{
  const f=await setup();f.click('[data-action="practice-light"]');while(f.current())f.answer();
  assert.equal(f.saved().runs[0].total,3);f.click('[data-action="practice-close"]');
  assert.ok(f.$('.lou-room.has-plant'));assert.equal(f.$('.lou-room.has-books'),null);
  f.nav('lessons');f.click('[data-action="practice-status"][data-value="active"]');
  assert.equal(document.querySelectorAll('.practice-pack').length,1);
  assert.equal(f.$('.practice-pack').dataset.id,'want');assert.match(f.$('.practice-pack').textContent,/학습 중/);
  const restored=await setup(f.saved());assert.ok(restored.$('.lou-room.has-plant'));
  restored.click('[data-action="practice-light"]');assert.equal(restored.current().id,'want-4');
  while(restored.current())restored.answer();restored.click('[data-action="practice-close"]');
  assert.equal(restored.$('.lou-room.has-books'),null);assert.equal(restored.saved().days[today()].rounds,2);
});

test('promoted review formats and revealed answers remain honest after a quick-round reload',async()=>{
  const initial=freshPractice(),pack=practicePacks[0];
  recordPractice(initial,pack.questions.map(q=>({id:q.id,correct:true,independent:false})),{packId:pack.id,date:addDays(today(),-1)});
  const f=await setup(initial);f.click('[data-action="practice-light"]');assert.ok(f.$('#practice-input'));
  f.type('wrong');f.click('[data-action="practice-hint"]');
  assert.equal(f.$('#practice-input').value,'veux');f.click('#study-dialog [data-action="close"]');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const restored=await setup(initial,drafts);restored.click('[data-action="practice-resume"]');
  assert.ok(restored.$('[data-action="practice-next"]'));assert.equal(restored.$('.practice-model'),null);
  restored.click('[data-action="practice-next"]');while(restored.current())restored.answer();
  const result=restored.saved().runs.at(-1);assert.equal(result.total,3);assert.equal(result.correct,2);
  assert.equal(result.independent,2);assert.equal(restored.saved().cards['want-1'].strength,0);
  assert.ok(restored.saved().cards['want-extra-1'].independent);
});

test('level switching keeps both short-round drafts and resumes the chosen level after reload',async()=>{
  const f=await setup();f.click('[data-action="practice-light"]');f.answer();
  f.click('[data-action="practice-meet-start"]');
  f.$('#practice-input').value='ve';f.$('#practice-input').dispatchEvent(new f.dom.window.Event('input',{bubbles:true}));f.click('#study-dialog [data-action="close"]');
  f.click('[data-action="practice-level"][data-value="intermediate"]');assert.equal(f.$('[data-action="practice-resume"]'),null);
  f.click('[data-action="practice-light"]');assert.equal(f.current().id,'past-events-1');f.answer();
  f.click('[data-action="practice-meet-start"]');
  f.$('#practice-input').value='v';f.$('#practice-input').dispatchEvent(new f.dom.window.Event('input',{bubbles:true}));f.click('#study-dialog [data-action="close"]');
  f.click('[data-action="practice-level"][data-value="beginner"]');f.click('[data-action="practice-resume"]');assert.equal(f.$('#practice-input').value,'ve');f.click('#study-dialog [data-action="close"]');
  f.click('[data-action="practice-level"][data-value="intermediate"]');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));const restored=await setup(f.saved(),drafts);
  assert.equal(restored.$('[data-action="practice-level"][data-value="intermediate"]').getAttribute('aria-pressed'),'true');
  restored.click('[data-action="practice-resume"]');assert.equal(restored.$('#practice-input').value,'v');while(restored.current())restored.answer();
  assert.equal(restored.saved().runs.at(-1).packId,'light-intermediate');restored.click('[data-action="practice-more"]');assert.equal(restored.current().id,'past-events-4');
});

test('intermediate courses and review are available without finishing beginner courses',async()=>{
  const initial=freshPractice();initial.level='intermediate';
  for(const id of ['want','past-events'])recordPractice(initial,practicePacks.find(p=>p.id===id).questions.map(q=>({id:q.id,correct:true,independent:false})),{packId:id,date:addDays(today(),-1)});
  const f=await setup(initial);f.nav('lessons');assert.equal(document.querySelectorAll('.practice-pack').length,14);
  assert.match(f.$('.practice-due').textContent,/10개/);f.click('[data-action="practice-due"]');assert.equal(f.current().id,'past-events-1');assert.ok(f.$('#practice-input'));
  while(f.current())f.answer();assert.equal(f.saved().runs.at(-1).packId,'review-intermediate');assert.equal(f.saved().runs.at(-1).transfer,false);
});

test('intermediate mistakes retry as typing and retain the chosen level',async()=>{
  const f=await setup();f.click('[data-action="practice-level"][data-value="intermediate"]');f.click('[data-action="practice-light"]');f.answer();
  assert.equal(f.current().id,'past-events-3');f.answer();
  assert.equal(f.current().id,'past-events-2');assert.ok(f.$('textarea#practice-input'));
  f.type('regardé');assert.equal(f.$('[data-action="practice-next"]'),null);
  f.type('J’ai regardé un film hier.');f.click('[data-action="practice-next"]');
  assert.equal(f.saved().cards['past-events-2'].independent,false);
  f.click('[data-action="practice-retry"]');assert.equal(f.current().id,'past-events-2');assert.ok(f.$('textarea#practice-input'));f.answer();
  assert.equal(f.saved().cards['past-events-2'].sentence,true);
  assert.equal(f.saved().runs.at(-1).packId,'retry-intermediate');assert.equal(f.saved().level,'intermediate');assert.match(f.$('.result-growth').textContent,/혼자/);
});

test('accent keys insert at the cursor, preserve the draft and do not spend a hint',async()=>{
  const f=await setup();f.course('want');f.answer();
  f.click('[data-action="practice-meet-start"]');
  assert.equal(f.$('[form="practice-form"]').disabled,true);
  const input=f.$('#practice-input');input.value='caf';input.dispatchEvent(new f.dom.window.Event('input',{bubbles:true}));input.setSelectionRange(3,3);
  f.click('[data-action="practice-accents"]');assert.equal(f.$('#accent-keys').hidden,false);
  f.click('[data-action="practice-accent"][data-value="é"]');assert.equal(input.value,'café');assert.equal(input.selectionStart,4);
  input.setSelectionRange(1,2);f.click('[data-action="practice-accent"][data-value="à"]');assert.equal(input.value,'càfé');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));assert.equal(drafts.sessions.want.current.hints,0);
  const restored=await setup(undefined,drafts);restored.click('.hero [data-action="practice-resume"]');assert.equal(restored.$('#practice-input').value,'càfé');
});
test('IME composition cannot accidentally grade an unfinished answer',async()=>{
  const f=await setup();f.course('want');f.answer();
  f.click('[data-action="practice-meet-start"]');
  f.$('#practice-input').dispatchEvent(new f.dom.window.Event('compositionstart',{bubbles:true}));f.type('veux');
  assert.equal(f.$('[data-action="practice-next"]'),null);assert.equal(f.$('.answer-attempt'),null);
  f.$('#practice-input').dispatchEvent(new f.dom.window.Event('compositionend',{bubbles:true}));f.type('veux');assert.ok(f.$('[data-action="practice-next"]'));
});

test('sentence answers wrap, preserve accent edits on resume, and submit with Enter after composition',async()=>{
  const f=await setup();f.course('opinion-links');
  while(f.current().id!=='opinion-links-9')f.answer();
  const input=f.$('#practice-input');
  assert.equal(input.tagName,'TEXTAREA');
  input.value='caf';input.dispatchEvent(new f.dom.window.Event('input',{bubbles:true}));input.setSelectionRange(3,3);
  f.click('[data-action="practice-accents"]');
  f.click('[data-action="practice-accent"][data-value="é"]');
  assert.equal(input.value,'café');
  f.click('#study-dialog [data-action="close"]');
  f.nav('home');
  f.click('[data-action="practice-resume"]');
  const restored=f.$('#practice-input');
  assert.equal(restored.tagName,'TEXTAREA');assert.equal(restored.value,'café');
  restored.value=f.current().answer;
  restored.dispatchEvent(new f.dom.window.Event('input',{bubbles:true}));
  restored.dispatchEvent(new f.dom.window.Event('compositionstart',{bubbles:true}));
  restored.dispatchEvent(new f.dom.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true,isComposing:true}));
  assert.equal(f.$('[data-action="practice-next"]'),null);
  restored.dispatchEvent(new f.dom.window.Event('compositionend',{bubbles:true}));
  const newline=new f.dom.window.KeyboardEvent('keydown',{key:'Enter',shiftKey:true,bubbles:true,cancelable:true});
  restored.dispatchEvent(newline);assert.equal(newline.defaultPrevented,false);
  const submit=new f.dom.window.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});
  restored.dispatchEvent(submit);
  assert.equal(submit.defaultPrevented,true);assert.ok(f.$('[data-action="practice-next"]'));
  assert.equal(f.errors.length,0);
});
test('course filters and compact home keep unfinished courses accessible',async()=>{
  const f=await setup();assert.equal(document.querySelectorAll('.practice-pack').length,0);assert.ok(f.$('[data-action="practice-light"]'));
  f.dom.window.history.replaceState({},'','#lessons');f.dom.window.dispatchEvent(new f.dom.window.HashChangeEvent('hashchange'));
  assert.equal(document.querySelectorAll('.practice-pack').length,11);
  f.click('[data-action="practice-unit"][data-value="outside"]');assert.equal(document.querySelectorAll('.practice-pack').length,3);
  f.click('[data-action="practice-status"][data-value="active"]');assert.ok(f.$('.course-empty'));
  f.click('[data-action="practice-filter-reset"]');f.click('.practice-pack[data-id="go"]');
  for(let i=0;i<3;i++)f.answer();f.pick('Je');f.pick('vais');f.click('[data-action="practice-clear"]');
  assert.equal(document.querySelectorAll('.tile-answer .word-tile').length,0);assert.equal(f.$('[data-action="practice-check"]').disabled,true);
  f.click('#study-dialog [data-action="close"]');f.click('[data-action="practice-status"][data-value="active"]');
  assert.equal(document.querySelectorAll('.practice-pack').length,1);assert.equal(f.$('.practice-pack').dataset.id,'go');
  f.click('[data-action="lesson-view"][data-value="basics"]');
  f.dom.window.history.replaceState({},'','#home');f.dom.window.dispatchEvent(new f.dom.window.HashChangeEvent('hashchange'));
  f.click('[data-action="open-practice"]');
  f.dom.window.history.replaceState({},'','#lessons');f.dom.window.dispatchEvent(new f.dom.window.HashChangeEvent('hashchange'));
  assert.equal(f.$('[data-action="lesson-view"][data-value="practice"]').getAttribute('aria-pressed'),'true');
  assert.equal(f.errors.length,0);
});
test('missing words, grammar guidance and assisted recap survive a paused session',async()=>{
  const f=await setup();f.course('want');for(let i=0;i<8;i++)f.answer();
  f.type('Je veux ici');assert.equal(f.$('.attempt-word.missing').textContent,'빠진 단어');
  f.type('Je veux rester ici');assert.equal(f.$('#practice-explanation').hidden,true);f.click('[data-action="practice-why"]');assert.equal(f.$('#practice-explanation').hidden,false);assert.match(f.$('.mini-lesson').textContent,/rester ici/);assert.doesNotMatch(f.$('.mini-lesson').textContent,/Je voudrais/);
  f.click('[data-action="practice-next"]');f.click('#study-dialog [data-action="close"]');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const restored=await setup(undefined,drafts);restored.click('.hero [data-action="practice-resume"]');restored.answer();
  assert.match(restored.$('.practice-recap').textContent,/다시 볼 표현 1개/);assert.match(restored.$('.practice-recap').textContent,/Je veux rester ici/);
});
test('a round handles wrong answers, hints, tile undo, independent transfer, continuation and reset',async()=>{
  const f=await setup();const {$,click,type,choose,pick,current,answer,saved}=f;
  assert.equal(document.querySelectorAll('.practice-pack').length,0);
  f.course('want');assert.equal(current().id,'want-1');assert.doesNotMatch($('.question-copy').textContent,/Je veux dormir/);
  choose('peux');assert.equal($('[data-action="practice-next"]'),null);assert.ok($('.feedback-strip.retry'));assert.match($('.feedback-message').textContent,/v/);
  choose('veux');assert.ok($('.feedback-strip.success'));click('[data-action="practice-next"]');
  click('[data-action="practice-hint"]');type('veux');click('[data-action="practice-next"]');
  type('dormi');assert.equal($('[data-action="practice-next"]'),null);type('Je veux dormir.');click('[data-action="practice-next"]');
  pick('Je');click('[data-action="practice-unpick"]');assert.equal(document.querySelectorAll('.tile-answer .word-tile').length,0);
  answer();
  while(current())answer();
  assert.match($('.practice-completion .dialog-title').textContent,/새 문장 [1-9]개를 혼자 썼어요/);
  assert.equal(document.activeElement,$('.practice-completion .dialog-title'));
  assert.match($('.completion-reward').textContent,/\+70 XP/);
  assert.match($('.result-stats').textContent,/10 \/ 10/);
  assert.equal(saved().runs.length,1);assert.equal(saved().runs[0].independent,4);assert.equal(saved().runs[0].xp,70);assert.equal(saved().runs[0].transfer,true);
  assert.equal(saved().cards['want-2'].strength,0);assert.equal(saved().cards['want-10'].strength,1);
  const baseline=JSON.parse(f.dom.window.localStorage.getItem(STORAGE_KEY));assert.equal(Object.values(baseline.activity)[0].xp,70);assert.equal(Object.values(baseline.activity)[0].words,2);
  click('[data-action="practice-close"]');f.nav('home');assert.ok($('.stamp-label.is-done'));click('[data-action="practice-light"]');assert.equal(current().id,'want-extra-1');click('#study-dialog [data-action="close"]');assert.equal(saved().runs.length,1);
  assert.equal($('#study-dialog').open,false);assert.ok($('.lou-room.has-plant'));
  click('[data-action="settings"]');click('[data-action="reset-confirm"]');click('[data-action="reset"]');assert.deepEqual(saved().cards,{});assert.deepEqual(saved().runs,[]);assert.equal(f.errors.length,0);
});

test('all 250 questions open their targeted mini lesson without changing scores or rewards',async()=>{
  const f=await setup();
  for(const pack of practicePacks){
    f.course(pack.id);
    while(f.current()){
      const question=f.current();
      if(question.cue){
        assert.equal(f.$('.practice-cue').textContent,question.cue.replace('___','···'),question.id);
        assert.ok(!f.$('.question-copy').textContent.includes(question.full),question.id);
        assert.equal(f.$('#practice-explanation').textContent,'',question.id);
      }
      f.answer(q=>{
        assert.equal(f.$('#practice-explanation').hidden,true);
        assert.ok(goalForQuestion(q.id),q.id);
        assert.ok(f.$('#practice-goal').textContent.includes(goalForQuestion(q.id)),q.id);
        f.click('[data-action="practice-why"]');
        assert.equal(f.$('.answer-detail').open,false,'lesson is optional: '+q.id);
        f.click('.answer-detail summary');assert.equal(f.$('.answer-detail').open,true);
        assert.equal(f.$('[data-mini-lesson]').dataset.miniLesson,questionLessonIds[q.id]);
        assert.equal(f.$('.mini-lesson h4').textContent,renderGrammarText(lessonForQuestion(q.id).title,v=>v).replace(/<[^>]*>/g,''));
        assert.equal(document.querySelectorAll('.lesson-forms tbody tr').length,lessonForQuestion(q.id).forms.length);
        assert.equal(f.$('.mini-example [lang="fr"]').textContent,lessonForQuestion(q.id).example.fr);
        assert.equal(f.$('.grammar-guide'),null,'no course-wide fallback');
        const body=f.$('.practice-body'),before=f.dom.window.localStorage.getItem(PRACTICE_KEY),lookup=f.$('[data-action="practice-grammar"]');
        assert.equal(lookup.dataset.grammarTarget,grammarForQuestion(q).id);
        f.click(lookup);assert.equal(f.$('#grammar-dialog').dataset.grammarArticle,grammarForQuestion(q).id);
        assert.equal(f.$('#study-dialog').open,true);f.click('[data-action="grammar-close"]');
        assert.equal(f.$('.practice-body'),body);assert.equal(f.$('.answer-detail').open,true);
        assert.equal(f.dom.window.localStorage.getItem(PRACTICE_KEY),before,'reading gives no XP or progress');
      });
    }
    assert.equal(f.saved().runs.at(-1).independent,6);assert.equal(f.saved().runs.at(-1).transfer,true);f.click('[data-action="practice-close"]');
  }
  assert.equal(f.saved().runs.length,25);
  const restored=await setup(f.saved());assert.ok(restored.$('.hero [data-action="practice-light"]'));
  restored.course('want');while(restored.current())restored.answer();
  assert.equal(restored.$('.completion-reward').textContent,'0 XP');
  assert.equal(restored.saved().runs.at(-1).xp,0);assert.equal(restored.saved().runs.at(-1).transfer,false);assert.equal(restored.errors.length,0);
});

test('grammar overlays preserve wrong input, scroll and draft, and Escape closes only the article',async()=>{
  const f=await setup();f.course('past-events');f.answer();f.answer();f.type('vois');
  f.click('[data-action="practice-why"]');f.click('.answer-detail summary');
  const input=f.$('#practice-input'),body=f.$('.dialog-body'),lookup=f.$('[data-action="practice-grammar"]');
  input.setSelectionRange(1,3);body.scrollTop=123;const feedback=f.$('.feedback-message').textContent;
  f.click(lookup);assert.equal(f.$('#grammar-dialog').dataset.grammarArticle,'participles');
  f.$('#grammar-dialog').dispatchEvent(new f.dom.window.Event('cancel',{bubbles:false,cancelable:true}));
  assert.equal(f.$('#grammar-dialog').open,false);assert.equal(f.$('#study-dialog').open,true);
  assert.equal(f.$('#practice-input'),input);assert.equal(input.value,'vois');assert.equal(input.selectionStart,1);assert.equal(input.selectionEnd,3);
  assert.equal(body.scrollTop,123);assert.equal(f.$('.feedback-message').textContent,feedback);assert.equal(f.dom.window.document.activeElement,lookup);
  f.click(lookup);f.click('[data-action="grammar-close"]');
  let saved=JSON.parse(f.dom.window.localStorage.getItem(GRAMMAR_KEY));assert.equal(saved.counts.participles,1);
  f.click('#study-dialog [data-action="close"]');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const restored=await setup(f.saved(),drafts,saved);restored.click('[data-action="practice-resume"]');
  assert.equal(restored.current().id,'past-events-3');assert.equal(restored.$('#practice-input').value,'vois');
  if(restored.$('#practice-explanation').hidden)restored.click('[data-action="practice-why"]');restored.click('.answer-detail summary');
  restored.click('[data-action="practice-grammar"]');restored.click('[data-action="grammar-close"]');
  assert.equal(JSON.parse(restored.dom.window.localStorage.getItem(GRAMMAR_KEY)).counts.participles,1);
  assert.equal(restored.errors.length,0);
});

test('grammar overlays keep arranged tiles without changing scoring',async()=>{
  const f=await setup();f.course('want');for(let i=0;i<3;i++)f.answer();
  ['veux','Je','rester','ici'].forEach(f.pick);f.click('[data-action="practice-check"]');f.click('[data-action="practice-why"]');f.click('.answer-detail summary');
  const tiles=f.$('.tile-answer'),before=tiles.innerHTML;f.click('[data-action="practice-grammar"]');f.click('[data-action="grammar-close"]');
  assert.equal(f.$('.tile-answer'),tiles);assert.equal(tiles.innerHTML,before);assert.equal(f.current().id,'want-4');
  f.click('[data-action="practice-clear"]');['Je','veux','rester','ici'].forEach(f.pick);f.click('[data-action="practice-check"]');f.click('[data-action="practice-next"]');while(f.current())f.answer();
  assert.equal(f.saved().runs.at(-1).independent,6);assert.equal(f.errors.length,0);
});

test('explicit grammar destinations open separate cards and preserve the answered question',async()=>{
  const q=practicePacks[0].questions[0];
  q.grammarIds=['vouloir','verb-prepositions'];
  try{
    const f=await setup();f.course(practicePacks[0].id);f.choose(q.answer);f.click('[data-action="practice-why"]');f.$('.answer-detail').open=true;
    const body=f.$('.practice-body'),links=[...document.querySelectorAll('[data-action="practice-grammar"]')];
    assert.equal(links.length,2);assert.equal(links[1].textContent,'동사 뒤 à·de·동사원형');
    for(const link of links){
      f.click(link);assert.equal(f.$('#grammar-dialog').dataset.grammarArticle,link.dataset.grammarTarget);
      f.click('[data-action="grammar-close"]');assert.equal(f.$('.practice-body'),body);assert.ok(f.$('.answer-detail').open);
    }
    const state=JSON.parse(f.dom.window.localStorage.getItem(GRAMMAR_KEY));
    assert.equal(state.counts.vouloir,1);assert.equal(state.counts['verb-prepositions'],1);assert.equal(f.errors.length,0);
  }finally{delete q.grammarIds;}
});

test('grammar tab keeps search and focus, shares personal counts and resets with learning records',async()=>{
  const f=await setup();f.nav('grammar');assert.equal(f.dom.window.document.querySelectorAll('.grammar-entry').length,grammarArticles.length);
  assert.equal(f.dom.window.document.querySelectorAll('[data-grammar-topic]').length,4);
  for(const group of f.dom.window.document.querySelectorAll('[data-grammar-topic]')){
    const items=grammarArticles.filter(a=>a.category===group.dataset.grammarTopic).length;
    assert.match(group.querySelector('summary').textContent,new RegExp(items+'개 항목'));
    assert.ok(group.querySelector('.grammar-topic-blurb')?.textContent.length>10);
  }
  assert.ok(f.$('.grammar-filters').hidden);
  f.$('[data-grammar-topic="verbs"]').open=true;
  const search=f.$('#grammar-search');search.value='vu';search.dispatchEvent(new f.dom.window.Event('input',{bubbles:true}));
  assert.equal(f.$('#grammar-search'),search);const entry=f.$('.grammar-entry');assert.equal(entry.dataset.id,'participles');
  f.click(entry);assert.match(f.$('#grammar-title').textContent,/과거분사/);
  const card=f.$('#grammar-dialog');
  f.$('#grammar-title').dispatchEvent(new f.dom.window.KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true,cancelable:true}));
  assert.equal(f.dom.window.document.activeElement,f.$('.grammar-reader'));
  f.$('.grammar-reader').dispatchEvent(new f.dom.window.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));
  assert.equal(f.dom.window.document.activeElement,card.querySelector('[data-action="grammar-close"]'));
  f.click('[data-action="grammar-close"]');
  assert.equal(f.$('#grammar-search').value,'vu');assert.equal(f.dom.window.document.activeElement,entry);
  assert.equal(entry.querySelector('[data-grammar-count] span').textContent,'1');
  f.click(entry);f.click('[data-action="grammar-close"]');assert.equal(entry.querySelector('[data-grammar-count] span').textContent,'2');
  f.nav('home');f.nav('grammar');assert.equal(f.$('#grammar-search').value,'vu');
  f.click('[data-action="grammar-clear"]');
  assert.ok(f.$('[data-grammar-topic="verbs"]').open,'opened topics survive a search');
  f.click('[data-action="grammar-filter"][data-value="tenses"]');
  assert.ok(f.dom.window.document.querySelectorAll('.grammar-group').length===1);
  f.click('.header-settings');f.click('[data-action="reset-confirm"]');f.click('[data-action="reset"]');
  assert.deepEqual(JSON.parse(f.dom.window.localStorage.getItem(GRAMMAR_KEY)).counts,{});
  assert.equal(f.$('#grammar-search').value,'');assert.equal(f.dom.window.document.querySelectorAll('.grammar-entry').length,grammarArticles.length);assert.equal(f.errors.length,0);
});

test('all reference articles show parenthesized French titles and remain readable independently of courses',async()=>{
  const f=await setup();f.nav('grammar');
  for(const article of grammarArticles){
    f.click('.grammar-entry[data-id="'+article.id+'"]');
    assert.equal(f.$('#grammar-dialog').dataset.grammarArticle,article.id);
    if(article.term){assert.equal(f.$('#grammar-title .grammar-term').textContent,' ('+article.term+')');assert.equal(f.$('#grammar-title .grammar-term').lang,'fr');}
    assert.equal(f.dom.window.document.querySelectorAll('.grammar-section').length,article.sections.length);
    assert.ok(f.$('.grammar-reader').textContent.length>150);f.click('[data-action="grammar-close"]');
  }
  assert.equal(f.errors.length,0);
});

test('revealing an answer never counts as independent and due review removes the original model and choices',async()=>{
  const initial=freshPractice(),pack=practicePacks[0];
  recordPractice(initial,pack.questions.map(q=>({id:q.id,correct:true,independent:false})),{packId:pack.id,date:addDays(today(),-1)});
  const f=await setup(initial);f.nav('lessons');f.click('[data-action="practice-due"]');assert.equal(f.$('.practice-model'),null);assert.equal(f.$('[data-action="practice-choice"]'),null);assert.ok(f.$('#practice-input'));
  f.click('[data-action="practice-hint"]');f.click('[data-action="practice-hint"]');assert.ok(f.$('[data-action="practice-next"]'));f.click('[data-action="practice-next"]');
  while(f.current())f.answer();
  const result=f.saved().runs.at(-1);assert.equal(result.packId,'review');assert.equal(result.independent,4);assert.equal(result.correct,4);assert.equal(result.transfer,false);assert.equal(f.errors.length,0);
});

test('closing and reopening the app restores typed text, hints and score exactly once',async()=>{
  const f=await setup();f.course('want');f.answer();
  f.click('[data-action="practice-hint"]');
  const input=f.$('#practice-input');input.value='veu';input.dispatchEvent(new f.dom.window.Event('input',{bubbles:true}));
  f.click('#study-dialog [data-action="close"]');
  f.nav('home');assert.ok(f.$('.hero [data-action="practice-resume"]'));
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  assert.equal(drafts.sessions.want.index,1);assert.equal(drafts.sessions.want.current.hints,1);
  const restored=await setup(undefined,drafts);restored.click('.hero [data-action="practice-resume"]');
  assert.equal(restored.current().id,'want-2');assert.equal(restored.$('#practice-input').value,'veu');assert.match(restored.$('.feedback-message').textContent,/v/);
  restored.type('veux');restored.click('[data-action="practice-next"]');while(restored.current())restored.answer();
  assert.equal(restored.saved().runs.length,1);assert.equal(restored.saved().runs[0].independent,5);
  assert.equal(JSON.parse(restored.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY)).sessions.want,undefined);
  restored.click('[data-action="practice-close"]');assert.equal(restored.$('.hero [data-action="practice-resume"]'),null);
});

test('different course drafts do not overwrite each other and reset clears all paused work',async()=>{
  const f=await setup();
  for(const id of ['want','can']){f.course(id);f.answer();f.click('#study-dialog [data-action="close"]');}
  let drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));assert.equal(drafts.sessions.want.index,1);assert.equal(drafts.sessions.can.index,1);
  f.click('.practice-pack[data-id="want"]');assert.equal(f.current().id,'want-2');f.click('#study-dialog [data-action="close"]');
  f.click('.header-settings');assert.equal(f.$('#study-dialog').dataset.view,'settings');f.click('[data-action="reset-confirm"]');f.click('[data-action="reset"]');
  drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));assert.deepEqual(drafts.sessions,{});assert.equal(f.errors.length,0);
});

test('a partially arranged sentence resumes with its original tile order and selection',async()=>{
  const f=await setup();f.course('want');for(let i=0;i<3;i++)f.answer();
  assert.equal(f.current().id,'want-4');f.pick('Je');f.pick('veux');f.click('#study-dialog [data-action="close"]');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const restored=await setup(undefined,drafts);restored.click('.hero [data-action="practice-resume"]');
  assert.equal(restored.current().id,'want-4');assert.equal(restored.$('.tile-answer').querySelectorAll('.word-tile').length,2);
  restored.pick('rester');restored.pick('ici');restored.click('[data-action="practice-check"]');restored.click('[data-action="practice-next"]');
  assert.equal(restored.current().id,'want-5');assert.equal(restored.errors.length,0);
});

test('settings open installation help through the existing PWA controls',async()=>{
  const f=await setup();assert.ok(f.dom.window.document.documentElement.classList.contains('app-ready'));
  f.dom.window.eval(await readFile(new URL('../dist/pwa.js',import.meta.url),'utf8'));
  f.click('.header-settings');f.click('[data-action="install-help"]');
  assert.equal(f.$('#study-dialog').open,false);assert.equal(f.$('#install-dialog').open,true);
  f.$('#pwa-close').click();assert.equal(f.$('#install-dialog').open,false);f.dom.window.close();
});

test('a saved five-question round keeps its last sentence and switches to three for the next round',async()=>{
  const daily={packId:'daily',questionIds:['want-1','want-2','want-3','want-4','want-5'],
    formats:['choice','input','input','order','sentence'],index:0,results:[],current:{}};
  const f=await setup(undefined,{version:1,sessions:{daily}});
  assert.equal(f.$('.home-play').textContent,'이어서 풀기');
  f.click('.home-play');
  for(let i=0;i<4;i++)f.answer();
  assert.equal(f.current().id,'want-5');
  assert.equal(f.$('.practice-cue'),null);assert.equal(f.$('[data-action="practice-choice"]'),null);
  const input=f.$('textarea#practice-input');input.value='Je ne veux';
  input.dispatchEvent(new f.dom.window.Event('input',{bubbles:true}));
  const draft=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const g=await setup(undefined,draft);g.click('[data-action="practice-resume"]');
  assert.equal(g.$('textarea#practice-input').value,'Je ne veux');
  g.type('Je ne veux pas partir');g.click('[data-action="practice-next"]');
  assert.equal(g.saved().cards['want-5'].sentence,true);
  assert.equal(g.saved().runs.length,1);
  assert.equal(g.saved().days[today()].questions,5);
  assert.equal(g.$('[data-action="practice-more"]').textContent,'다음 3문제');
  g.click('[data-action="practice-more"]');
  assert.equal(g.current().id,'want-6');
  while(g.current())g.answer();
  assert.deepEqual(g.saved().runs.map(run=>run.total),[5,3]);
});

test('old light drafts retain the final blank and do not count one word as a full sentence',async()=>{
  const ids=['want-1','want-2','want-3'];
  const light={packId:'light',questionIds:ids,formats:['choice','input','input'],index:2,
    results:ids.slice(0,2).map(id=>({id,correct:true,independent:false})),current:{draft:'dor'}};
  const f=await setup(undefined,{version:1,sessions:{light}});
  f.click('[data-action="practice-resume"]');
  assert.ok(f.$('.practice-cue'));assert.equal(f.$('input#practice-input').value,'dor');
  f.answer();assert.equal(f.saved().cards['want-3'].sentence,undefined);
});

test('sentence hints, assisted words and selections survive closing the final exercise',async()=>{
  const f=await setup();f.click('[data-action="practice-light"]');f.answer();f.answer();
  f.click('[data-action="practice-hint"]');
  assert.match(f.$('.feedback-message').textContent,/Je veux ___/);
  f.type('dormir');f.type('dormir');f.pick('Je');
  const draft=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const g=await setup(undefined,draft);g.click('[data-action="practice-resume"]');
  assert.equal(g.$('.tile-answer').textContent,'Je');g.pick('veux');g.pick('dormir');
  g.click('[data-action="practice-check"]');g.click('[data-action="practice-next"]');
  assert.equal(g.saved().cards['want-3'].independent,false);
  assert.equal(g.saved().cards['want-3'].sentence,undefined);
});

test('a mistake corrected before a pause offers a different sentence alongside the exact retry',async()=>{
  const f=await setup();f.click('[data-action="practice-light"]');
  f.choose('peux');f.choose('veux');f.click('[data-action="practice-next"]');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const g=await setup(undefined,drafts);g.click('[data-action="practice-resume"]');
  g.answer();g.answer();
  assert.ok(g.$('[data-action="practice-retry"]'));
  g.click('#study-dialog [data-action="practice-apply"]');
  const target=g.current();
  assert.equal(target.packId,'want');assert.notEqual(target.full,'Je veux dormir.');
  assert.ok(g.$('textarea#practice-input'));assert.equal(g.$('.practice-cue'),null);
  g.type(target.full);g.click('[data-action="practice-why"]');
  assert.match(g.$('.apply-source').textContent,/Je veux dormir/);
  g.click('[data-action="practice-next"]');
  assert.equal(g.saved().runs.at(-1).packId,'apply');
  assert.equal(g.saved().runs.at(-1).independent,1);
  assert.deepEqual(g.saved().applications,[]);
  assert.equal(g.$('#study-dialog [data-action="practice-apply"]'),null);
});

test('multi-sentence applications resume via the library with partial text and previously earned credit intact',async()=>{
  const state=freshPractice();
  recordPractice(state,['want-5','can-2','like-1'].map(id=>({id,correct:false,independent:false})),{packId:'retry'});
  const f=await setup(state);f.nav('lessons');
  f.click('[data-action="practice-level"][data-value="intermediate"]');
  assert.equal(f.$('[data-action="practice-apply"]'),null);
  f.click('[data-action="practice-level"][data-value="beginner"]');
  f.click('[data-action="practice-apply"]');f.answer();
  const id=f.current().id,input=f.$('textarea#practice-input');
  input.value='Je';input.dispatchEvent(new f.dom.window.Event('input',{bubbles:true}));
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const g=await setup(f.saved(),drafts);g.click('[data-action="practice-resume"]');
  assert.equal(g.current().id,id);assert.equal(g.$('textarea#practice-input').value,'Je');
  g.answer();g.click('[data-action="practice-hint"]');g.answer();
  assert.equal(g.saved().runs.at(-1).independent,2);
  assert.equal(g.saved().applications.length,1);
  g.click('#study-dialog [data-action="practice-retry"]');assert.ok(g.$('textarea#practice-input'));
  g.answer();assert.deepEqual(g.saved().applications,[]);
  assert.equal(g.errors.length,0);
});

test('home separates the daily goal from round length and counts only unanswered questions on resume',async()=>{
  const f=await setup();
  assert.equal(f.$('.stamp-label').textContent,'오늘 목표 0/3문제');
  assert.equal(f.$('.home-play').textContent,'3문제 시작');
  assert.equal(document.querySelectorAll('.home-lesson-actions button').length,1);
  assert.doesNotMatch(f.$('.home-lesson-actions').textContent,/5문제|3문제만 풀기|자동 저장/);
  f.click('.home-play');f.choose('veux');f.click('#study-dialog [data-action="close"]');
  assert.equal(f.$('.home-play').textContent,'이어서 풀기');
  assert.equal(f.$('.home-mission').textContent,'이번 판에 2문제 남았어요');
  f.click('.home-play');f.click('[data-action="practice-next"]');
  f.type('veu');f.click('#study-dialog [data-action="close"]');
  assert.equal(f.$('.home-mission').textContent,'이번 판에 2문제 남았어요');
  f.click('.home-play');assert.equal(f.$('#practice-input').value,'veu');
  assert.deepEqual(f.errors,[]);
});

test('home play button shows goal completion with an extra-round path and resets on a new day',async()=>{
  const done=freshPractice();done.days[today()]={questions:3,rounds:1};
  const f=await setup(done);
  assert.ok(f.$('.stamp-label.is-done'));
  const play=f.$('.home-play');
  assert.ok(play.classList.contains('is-complete'));
  assert.match(play.textContent,/오늘 목표 완료/);
  assert.equal(play.dataset.action,'record-open');
  const extra=f.$('.home-play-extra');
  assert.ok(extra);assert.equal(extra.dataset.action,'practice-light');assert.match(extra.textContent,/한 판 더 하기/);
  f.click('.home-play-extra');assert.ok(f.current(),'the extra path starts another round');
  assert.deepEqual(f.errors,[]);
  const past=freshPractice();past.days[addDays(today(),-1)]={questions:3,rounds:1};
  const g=await setup(past);
  assert.equal(g.$('.home-play').textContent,'3문제 시작');
  assert.equal(g.$('.home-play').dataset.action,'practice-light');
  assert.equal(g.$('.home-play.is-complete'),null);
  assert.equal(g.$('.home-play-extra'),null);
  assert.deepEqual(g.errors,[]);
});

test('Lou guide lines rotate by question type and never repeat back to back',async()=>{
  const f=await setup();f.click('[data-action="practice-light"]');
  const guides=[];
  f.click('[data-action="practice-meet-start"]');
  guides.push(f.$('.lou-guide').textContent);
  assert.equal(guides[0],'뜻을 보고 빈칸에 어울리는 말을 골라요.');
  f.answer();
  f.click('[data-action="practice-meet-start"]');
  guides.push(f.$('.lou-guide').textContent);
  assert.equal(guides[1],'빈칸에 들어갈 말을 떠올려 써 봐요.');
  f.answer();
  // want-3 asks for the same sentence as want-1, so it is not met twice.
  guides.push(f.$('.lou-guide').textContent);
  assert.equal(new Set(guides).size,3,'a three-question round never shows the same guide twice');
  f.answer();assert.equal(f.current(),undefined);
  const g=await setup();g.course('want');
  let previous='';
  while(g.current()){
    const guide=g.$('.lou-guide').textContent;
    assert.ok(guide.length>0,g.current().id);
    assert.notEqual(guide,previous,'guide must change between consecutive questions: '+g.current().id);
    previous=guide;g.answer();
  }
  assert.deepEqual(f.errors,[]);assert.deepEqual(g.errors,[]);
});

test('Lou guide switches to the card line once tile support takes over',async()=>{
  const f=await setup();f.course('want');f.answer();
  assert.equal(f.current().id,'want-2');
  f.type('dormi');f.type('dormi');
  assert.ok(f.$('.tile-pool'),'two misses switch to tile support');
  assert.equal(f.$('.lou-guide').textContent,'카드가 도와줘요. 순서대로 눌러 봐요.');
  assert.deepEqual(f.errors,[]);
});

test('practice layout keeps fixed gaps and only one visible Lou after a correct answer',async()=>{
  const css=await readFile(new URL('../dist/play.css',import.meta.url),'utf8');
  assert.ok(!css.includes('margin-block:auto'),'question notes must not be pushed to the middle of the dialog');
  assert.ok(!css.includes('.practice-question::after'),'no auto-margin spacer after the question');
  assert.ok(!/question-copy \{[^}]*margin-bottom:auto/.test(css),'the prompt must not push the answers away with an auto margin');
  assert.ok(css.includes('.game-body.is-correct .practice-goal>.mascot'),'the guide Lou steps back once the success Lou appears');
  assert.ok(/\.game-body\.is-correct \.practice-goal>\.mascot \{ visibility:hidden; \}/.test(css));
  assert.ok(css.includes('.lou-guide'),'guide line styling exists');
  const f=await setup();f.click('[data-action="practice-light"]');f.choose('veux');
  assert.ok(f.$('.game-body.is-correct'));
  assert.ok(f.$('.answer-success .success-lou'),'the celebration Lou is the one left visible');
  assert.deepEqual(f.errors,[]);
});

test('grammar hint protects the sentence and audio until the user explicitly reveals or solves the choice',async()=>{
  const f=await setup();
  f.click('[data-action="practice-light"]');f.choose('peux');
  assert.match(f.$('#practice-goal').textContent,/이번에 연습할 표현/);
  assert.equal(f.$('.why-button').textContent,'문법 힌트');
  f.click('.why-button');
  assert.match(f.$('#practice-explanation').textContent,/동사원형/);
  assert.ok(!f.$('#study-dialog').textContent.includes(f.current().full));
  assert.equal(f.$('[data-action="practice-sound"]'),null);
  assert.equal(f.$('[data-action="practice-next"]'),null);
  f.click('.footer-hint');
  assert.equal(f.$('.practice-cue').textContent,f.current().full);
  assert.equal(f.$('.why-button').textContent,'해설 보기');
  f.click('.why-button');
  assert.ok(f.$('[data-action="practice-sound"]'));
  f.click('[data-action="practice-next"]');f.answer();f.type('Je veux dormir.');
  f.click('#study-dialog [data-action="close"]');
  assert.equal(f.$('.home-play').textContent,'한 판 마무리');
  assert.equal(f.$('[data-action="practice-light"]'),null);
  f.click('.home-play');f.click('[data-action="practice-next"]');
  assert.equal(f.$('.game-result .result-growth').textContent,'새 문장 1개를 혼자 썼어요.');
  assert.equal(f.$('.game-result .primary-button').dataset.action,'practice-close');
  assert.equal(f.$('.game-result .secondary-button').textContent,'헷갈린 1문제 다시 풀기');
  assert.match(f.$('.result-stats').textContent,/맞힌 문제 2 \/ 3/);
  assert.equal(f.saved().runs[0].correct,2);
  f.click('[data-action="practice-close"]');
  assert.equal(f.$('.stamp-label').textContent,'오늘 목표 3/3문제');
  assert.doesNotMatch(f.$('.home-lesson-actions').textContent,/자동 저장/);
  assert.deepEqual(f.errors,[]);
});

test('a first-seen sentence is met before it is tested, and the meeting is exposure only',async()=>{
  const f=await setup();
  f.click('[data-action="practice-light"]');
  const meet=f.$('[data-practice-meet]');
  assert.ok(meet,'the round opens with a meeting card, not the question');
  assert.equal(meet.dataset.practiceMeet,'want-1');
  assert.equal(f.$('#practice-input'),null);
  assert.equal(f.$('[data-action="practice-choice"]'),null);
  const q=questionById('want-1');
  assert.equal(f.$('.meet-full').textContent,q.full);
  assert.equal(f.$('.meet-ko').textContent,q.ko);
  assert.ok(f.$('[data-action="practice-sound"]'),'the meeting card offers the sentence sound');
  assert.equal(f.$('.meet-full .slot-mark').textContent,q.answer,'the word that will fill the blank is highlighted as the slot');
  f.click('[data-action="practice-meet-start"]');
  assert.equal(f.$('[data-practice-meet]'),null);
  assert.equal(f.current().id,'want-1');
  f.answer();while(f.current())f.answer();
  const run=f.saved().runs.at(-1);
  assert.equal(run.correct,3);
  assert.equal(run.independent,2,'meeting first does not consume the hint or the independent credit');
  assert.deepEqual(f.errors,[]);
});

test('meetings are skipped when resuming and never appear in recall rounds',async()=>{
  const f=await setup();
  f.click('[data-action="practice-light"]');
  assert.ok(f.$('[data-practice-meet]'));
  f.click('[data-action="practice-meet-start"]');
  f.choose('veux');
  f.click('[data-action="practice-next"]');
  assert.ok(f.$('[data-practice-meet]'),'the next first-seen sentence also opens with a meeting');
  f.click('#study-dialog [data-action="close"]');
  const drafts=JSON.parse(f.dom.window.localStorage.getItem(PRACTICE_DRAFT_KEY));
  const restored=await setup(f.saved(),drafts);
  restored.click('[data-action="practice-resume"]');
  assert.equal(restored.$('[data-practice-meet]'),null,'resuming goes straight back to the question');
  assert.equal(restored.current().id,'want-2');
  while(restored.current())restored.answer();
  const initial=freshPractice(),pack=practicePacks[0];
  recordPractice(initial,pack.questions.map(q=>({id:q.id,correct:true,independent:false})),{packId:pack.id,date:addDays(today(),-1)});
  const g=await setup(initial);g.nav('lessons');g.click('[data-action="practice-due"]');
  assert.equal(g.$('[data-practice-meet]'),null,'review rounds open on the question, not a meeting');
  assert.ok(g.$('#practice-input'));
  assert.deepEqual(f.errors,[]);assert.deepEqual(restored.errors,[]);assert.deepEqual(g.errors,[]);
});

test('the checked explanation highlights the word that filled the blank',async()=>{
  const f=await setup();
  f.click('[data-action="practice-light"]');
  f.click('[data-action="practice-meet-start"]');
  f.choose('veux');
  f.click('[data-action="practice-why"]');
  const q=questionById('want-1');
  assert.equal(f.$('#practice-explanation .slot-mark').textContent,q.answer);
  assert.equal(f.$('#practice-explanation b').textContent,q.full,'the sentence still reads whole around the highlight');
  f.click('[data-action="practice-next"]');
  const q2=f.current();
  assert.equal(q2.id,'want-2');
  f.type(q2.answer);
  f.click('[data-action="practice-why"]');
  assert.equal(f.$('#practice-explanation .slot-mark').textContent,q2.answer);
  f.click('[data-action="practice-next"]');
  const q3=f.current();
  f.type(q3.full);
  f.click('[data-action="practice-why"]');
  assert.equal(f.$('#practice-explanation .slot-mark'),null,'a whole-sentence question has no single slot to highlight');
  assert.deepEqual(f.errors,[]);
});

test('home leads with the learner own sentence count',async()=>{
  const f=await setup();
  assert.equal(f.$('.home-sentences').textContent,'내 문장 0개');
  f.click('[data-action="practice-light"]');
  while(f.current())f.answer();
  f.click('[data-action="practice-close"]');
  const home=f.$('.home-sentences').textContent,count=Number(home.match(/\d+/)[0]);
  assert.ok(count>0,'finishing a round on your own grows the home sentence count');
  f.nav('progress');
  const stat=[...document.querySelectorAll('.practice-stat-row span')].map(s=>s.textContent).join(' ');
  assert.ok(stat.includes(count+'혼자 쓴 문장'),'the home count is the records count, not a second metric');
  assert.deepEqual(f.errors,[]);
});
