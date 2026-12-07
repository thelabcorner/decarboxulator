import { describe, expect, it } from 'vitest';
import { trackerConfigFromPercent, trackerConfigFromScale, trackerRawCSV } from '../src/lib/trackerAnalytics';
import { CO2_RATIO, trackerSetup, trackerSnapshot } from '../src/lib/decarb';

describe('novice tracker quick baseline', () => {
  it('requires actual positive THCa and gross scale weights without inventing a tare', () => {
    for (const input of [[0,10],[10,0],[5,10],[-1,3],[NaN,10],[10,Infinity]]) {
      expect(trackerConfigFromScale(input[0],input[1])).toBeNull();
    }
    expect(trackerConfigFromScale(15,10)).toEqual({tareG:0,thcaG:10,otherG:5});
  });
  it('uses only starting THCa and the total first scale reading to infer CO2 progress', () => {
    const cfg=trackerConfigFromScale(15,10)!;
    const setup=trackerSetup(cfg);
    expect(setup.initialTotalG).toBe(15);
    expect(setup.expectedCo2LossG).toBeCloseTo(10*CO2_RATIO,12);
    expect(setup.expectedCo2LossG).toBeCloseTo(1.228,3);
    expect(trackerSnapshot(15,cfg,setup)?.completion).toBe(0);
    const halfway=trackerSnapshot(15-setup.expectedCo2LossG/2,cfg,setup);
    expect(halfway?.completion).toBeCloseTo(50,12);
    expect(halfway?.remainingThcaG).toBeCloseTo(5,12);
    expect(trackerSnapshot(15-setup.expectedCo2LossG,cfg,setup)?.completion).toBeCloseTo(100,12);
    expect(trackerSnapshot(16,cfg,setup)).toBeNull();
    expect(trackerSnapshot(13,cfg,setup)).toBeNull();
  });
  it('agrees with equivalent detailed samples on mass loss, without pretending vessel mass is sample composition', () => {
    const quick=trackerConfigFromScale(15,7)!;
    const detailed=trackerConfigFromPercent(5,10,70,30)!;
    for (const gross of [15,14.9,14.7,14.3]) {
      expect(trackerSnapshot(gross,quick,trackerSetup(quick))?.completion ?? null).toBe(
        trackerSnapshot(gross,detailed,trackerSetup(detailed))?.completion ?? null
      );
    }
    const raw=[{timestamp:1700000000000,weightG:14.6}];
    const quickCsv=trackerRawCSV(raw,quick,false);
    const detailedCsv=trackerRawCSV(raw,detailed);
    expect(quickCsv).toContain(',,');
    const quickRow=quickCsv.trim().split('\r\n')[1].split(',');
    expect(quickRow[7]).toBe('');
    expect(quickRow[8]).toBe('');
    const detailedRow=detailedCsv.trim().split('\r\n')[1].split(',');
    expect(detailedRow[7]).not.toBe('');
    expect(detailedRow[8]).not.toBe('');
  });
});