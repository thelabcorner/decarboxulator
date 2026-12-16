import {describe,it,expect} from 'vitest';
import {compositionSummary,emptyMixedSession,finiteMeasurement,mixedCsv,observedChange,restoreMixedSessions} from '../src/lib/mixedObservations';
describe('mixed-sample observations',()=>{
 it('preserves unreported fraction without normalizing',()=>{const s=emptyMixedSession();s.components[0].fraction='25';s.components[1].fraction='30';expect(compositionSummary(s.components)).toEqual({valid:true,total:55,unreported:45,unique:true});});
 it('rejects excess totals, empty values and repeated identities',()=>{const s=emptyMixedSession();expect(compositionSummary(s.components).valid).toBe(false);s.components[0].fraction='60';s.components[1].fraction='60';expect(compositionSummary(s.components).valid).toBe(false);s.components[1].fraction='20';s.components[1].identity=s.components[0].identity;expect(compositionSummary(s.components).valid).toBe(false);});
 it('preserves signed changes without clamping or interpreting chemistry',()=>{expect(observedChange(20,19)).toEqual({difference:-1,percent:-5});expect(observedChange(20,21)).toEqual({difference:1,percent:5});expect(observedChange(0,1)).toBeNull();});
 it('rejects nonfinite and invalid input',()=>{for(const v of ['','0x10','Infinity','NaN','-1','1e999'])expect(finiteMeasurement(v)).toBeNull();expect(finiteMeasurement('0')).toBe(0);});
 it('round trips a valid sample and rejects malformed records',()=>{const s=emptyMixedSession();expect(restoreMixedSessions(JSON.stringify([s]))).toEqual([s]);expect(restoreMixedSessions('invalid')).toEqual([]);expect(restoreMixedSessions(JSON.stringify([{...s,readings:[{id:1,at:'bad',mass:1}]}]))).toEqual([]);});
 it('exports measured values with safe CSV quoting',()=>{const s={...emptyMixedSession(),name:'=formula',baseline:'20',readings:[{id:1,at:'2026-12-16T00:00:00.000Z',mass:19}]};expect(mixedCsv(s)).toContain('"\'=formula"');expect(mixedCsv(s)).toContain('"20","19","-1","-5"');});
});
