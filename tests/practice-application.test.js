import test from 'node:test';
import assert from 'node:assert/strict';
import {practiceQuestions,questionById} from '../dist/practice-data.js';
import {applicationQuestions,mistakeFocus} from '../dist/practice-application.js';
import {freshPractice,readPractice,recordPractice,asSentence,isCorrect,readPracticeDrafts} from '../dist/practice-core.js';
const date='2026-12-20';
const load=state=>readPractice({getItem:()=>JSON.stringify(state)});
const mistake=id=>({id,correct:true,independent:false,hadError:true});
const record=(state,results,packId='retry',runId)=>recordPractice(state,results,{date,packId,runId});

test('all 500 prompts have a different sentence within the same course, never just a registered alternative',()=>{
  for(const q of practiceQuestions){
    const state=freshPractice();
    record(state,[mistake(q.id)],q.level==='beginner'?'retry':'retry-intermediate');
    const target=applicationQuestions(load(state),q.level)[0];
    assert.ok(target,q.id);assert.equal(target.packId,q.packId);
    assert.notEqual(target.mode,'word');
    assert.ok(!isCorrect(asSentence(q),target.full),q.id);
    assert.ok(!isCorrect(asSentence(target),q.full),q.id);
  }
});

test('a corrected answer can point to negation or agreement, while a hint alone does not diagnose a mistake',()=>{
  const source=asSentence(questionById('be-extra-4'));
  const focus=mistakeFocus(source,'Je suis prêt');
  assert.equal(focus,'negative');
  assert.equal(mistakeFocus(source,'Je ne suis pas prèt'),'lesson');
  const state=freshPractice();
  record(state,[{...mistake(source.id),focus}]);
  assert.match(applicationQuestions(state)[0].full,/pas/);
  const other=freshPractice();
  record(other,[mistake(source.id)]);assert.match(applicationQuestions(other)[0].full,/prêt/);
  const hint=freshPractice();
  record(hint,[{id:'want-1',correct:true,needsReview:true,independent:false}]);
  assert.deepEqual(hint.applications,[]);
  record(hint,[{id:'want-1',correct:false,independent:false}]);
  assert.equal(applicationQuestions(hint).length,1);
  assert.equal(mistakeFocus(asSentence(questionById('past-movement-1')),'Elle a allé à Paris'),'auxiliary');
});

test('personal practice is capped, avoids duplicate patterns, and keeps the two levels separate',()=>{
  const state=freshPractice();
  record(state,['want-1','want-2','want-5','have-2','like-1'].map(mistake));
  assert.equal(state.applications.length,4);
  assert.equal(applicationQuestions(state).length,3);
  record(state,[mistake('clinic-3')],'retry-intermediate');
  const restored=load(state);
  assert.equal(applicationQuestions(restored).length,3);
  assert.equal(applicationQuestions(restored,'intermediate').length,1);
  assert.match(applicationQuestions(restored,'intermediate')[0].full,/mal/);
  assert.equal(applicationQuestions(restored).some(q=>q.level!=='beginner'),false);
});

test('assisted application stays pending; independent success clears it without rewriting the original due date or awarding twice',()=>{
  const state=freshPractice();record(state,[mistake('want-5')]);
  const original={...state.cards['want-5']},id=applicationQuestions(state)[0].id;
  record(state,[{...mistake(id),sentence:true}],'apply','help');
  assert.equal(applicationQuestions(state)[0].id,id);
  const solved=[{id,independent:true,correct:true,sentence:true}];
  const result=record(state,solved,'apply','solo');
  assert.equal(result.independent,1);assert.equal(result.transfer,false);
  assert.deepEqual(applicationQuestions(state),[]);assert.deepEqual(state.cards['want-5'],original);
  const saved=structuredClone(state);
  assert.ok(record(state,solved,'apply','solo').duplicate);assert.deepEqual(state,saved);
  assert.deepEqual(load(state),state);
});

test('older, malformed and cross-level applications cannot erase or contaminate existing records',()=>{
  const state=freshPractice();record(state,[mistake('want-1')]);delete state.applications;
  assert.deepEqual(load(state).applications,[]);
  state.applications=[null,{from:'want-1',to:'want-3'},{from:'want-1',to:'clinic-1'},{from:'gone',to:'want-2'}];
  const restored=load(state);
  assert.deepEqual(restored.applications,[]);assert.deepEqual(restored.cards,state.cards);
  for(const ids of [['clinic-1'],['be-3'],['can-1','can-2','want-5','want-6']]){
    assert.throws(()=>record(restored,ids.map(mistake),'apply'));
    const apply={packId:'apply',index:0,questionIds:ids,results:[]};
    assert.deepEqual(readPracticeDrafts({getItem:()=>JSON.stringify({version:1,sessions:{apply}})}),{});
  }
});
