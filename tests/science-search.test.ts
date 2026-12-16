import {describe,it,expect} from 'vitest';
import {SCIENCE_FAQ} from '../src/lib/scienceFaq';
import {scienceSearchTerms,scienceMatchRanges,searchScienceQuestions} from '../src/lib/scienceSearch';

describe('science question search',()=>{
 it('preserves canonical order without search',()=>{
  expect(searchScienceQuestions(SCIENCE_FAQ,'   ').map(x=>x.entry)).toEqual(SCIENCE_FAQ);
 });
 it('ranks title matches before answer-only matches',()=>{
  const results=searchScienceQuestions(SCIENCE_FAQ,'activation energy');
  expect(results[0].entry.question).toContain('activation energy');
 });
 it('matches multiple words across fields and ignores case',()=>{
  const results=searchScienceQuestions(SCIENCE_FAQ,'  PRESSURE   vessel ');
  expect(results.length).toBeGreaterThan(0);
  expect(results.every(({entry})=>['pressure','vessel'].every(term=>(entry.question+' '+entry.answer).toLowerCase().includes(term)))).toBe(true);
 });
 it('accepts scientific Unicode and highlights original text',()=>{
  expect(scienceSearchTerms('CO₂ co2')).toEqual(['co2']);
  expect(scienceMatchRanges('CO₂ and CO2',['co2'])).toEqual([[0,3],[8,11]]);
  expect(scienceMatchRanges('Café',['cafe'])).toEqual([[0,4]]);
 });
 it('merges overlapping ranges and treats punctuation literally',()=>{
  expect(scienceMatchRanges('THCa',['thc','thca'])).toEqual([[0,4]]);
  expect(scienceMatchRanges('0.877 (ratio)',['0.877','('])).toEqual([[0,5],[6,7]]);
  expect(searchScienceQuestions(SCIENCE_FAQ,'[no such entry]').length).toBe(0);
 });
});
