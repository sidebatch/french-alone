import test from 'node:test';
import assert from 'node:assert/strict';
import {practicePacks,practiceQuestions,questionById} from '../dist/practice-data.js';
import {freshPractice,readPractice,recordPractice,nextPack,dailyDeck,reviewDeck,isCorrect,normalizeAnswer} from '../dist/practice-core.js';
import {grammarsForQuestion} from '../dist/grammar-data.js';

const ids=['cafe-counter','market','transit','clinic'];
const date='2026-12-20';
test('the four everyday courses add 80 distinct, contextual sentences and valid grammar links',()=>{
  const existing=new Set(practiceQuestions.filter(q=>!ids.includes(q.packId)).map(q=>normalizeAnswer(q.full)));
  const added=practiceQuestions.filter(q=>ids.includes(q.packId));
  assert.equal(added.length,80);
  for(const q of added){
    assert.ok(q.context&&q.ko&&!q.ko.includes(': '));
    assert.ok(!existing.has(normalizeAnswer(q.full)),q.id);
    existing.add(normalizeAnswer(q.full));
    assert.ok(!/[\[\]]/.test(q.full));
    assert.ok(isCorrect(q,q.full),q.id);
    if(q.grammarIds)assert.deepEqual(grammarsForQuestion(q).map(a=>a.id),q.grammarIds);
    if(q.reinforcement)assert.equal(questionById(q.focusId).lessonId,q.lessonId);
  }
});

test('polite forms, quantities, condition order and durations do not lose essential details',()=>{
  for(const [id,correct,wrong] of [
    ['cafe-counter-1','Je voudrais un café à emporter, s’il vous plaît.','Je voudrais un café.'],
    ['cafe-counter-extra-4','Je voudrais un café sans sucre, s’il vous plait.','Je voudrais un café avec du sucre.'],
    ['market-10','Je voudrais 200 g de fromage.','Je voudrais 20 g de fromage.'],
    ['market-extra-3','Ces fleurs coûtent combien ?','Ces fleurs coûte combien ?'],
    ['transit-5','Je prendrai un taxi si je rate le train.','Si je raterai le train, je prendrai un taxi.'],
    ['transit-extra-8','Il faut prendre la ligne 2 pour aller à la gare.','Il faut prendre la ligne 3 pour aller à la gare.'],
    ['clinic-4','Depuis hier, j’ai mal à la gorge.','J’ai mal à la gorge.'],
    ['clinic-extra-10','Je tousse et j’ai mal à la gorge depuis hier.','Depuis hier, je tousse.']
  ]){
    assert.ok(isCorrect(questionById(id),correct),id);
    assert.equal(isCorrect(questionById(id),wrong),false,id);
  }
});

test('returning learners retain their previous 21 completions and can study each new level from home',()=>{
  const state=freshPractice();
  for(const p of practicePacks.filter(p=>!ids.includes(p.id))){
    for(const [packId,questions] of [[p.id,p.questions],['reinforce-'+p.id,p.reinforcement.slice(0,5)],['reinforce-'+p.id,p.reinforcement.slice(5)]])
      recordPractice(state,questions.map(q=>({id:q.id,correct:true,independent:false})),{packId,date});
  }
  const saved=readPractice({getItem:()=>JSON.stringify(state)});
  assert.deepEqual(saved.completed,state.completed);assert.equal(saved.completed.length,21);
  assert.equal(Object.keys(saved.cards).length,420);
  for(const [level,course] of [['beginner','cafe-counter'],['intermediate','transit']]){
    saved.level=level;assert.equal(nextPack(saved).id,course);
    const deck=dailyDeck(saved,date,5);
    assert.equal(deck[0].id,course+'-1');assert.equal(deck.at(-1).sentence,true);
    const packId=level==='beginner'?'daily':'daily-intermediate';
    recordPractice(saved,deck.map(q=>({id:q.id,correct:true,independent:false})),{packId,date});
    assert.equal(saved.completed.length,21);
    assert.ok(reviewDeck(saved,'2026-12-21',level).every(q=>q.level===level));
  }
});
