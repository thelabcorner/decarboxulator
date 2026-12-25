import { describe, expect, it } from 'vitest';
import { CO2_RATIO, CONVERSION_RATIO, trackerSetup, trackerSnapshot } from '../src/lib/decarb';
import { ARTICLES, articleByPath, articleParagraphText } from '../src/lib/articles';

const path = '/learn/decarb-progress-by-weight';

describe('gravimetric decarb progress article', () => {
  it('is the fourth unique research entry with a real dedicated tracker', () => {
    expect(ARTICLES).toHaveLength(5);
    expect(new Set(ARTICLES.map(article => article.path)).size).toBe(5);
    expect(ARTICLES[3].path).toBe(path);
    const article = articleByPath(path);
    expect(article.toolPath).toBe('/tools/decarb-tracker');
    expect(article.sections.map(section => section.id)).toEqual([
      'theoretical-limit', 'halfway', 'recordings', 'limitations',
    ]);
  });

  it('keeps the user example grounded in the canonical tracker equation', () => {
    const cfg = {tareG:0, thcaG:10, otherG:0};
    const setup = trackerSetup(cfg);
    expect(setup.initialTotalG).toBe(10);
    expect(setup.expectedCo2LossG).toBeCloseTo(10 * 44.01 / 358.47, 10);
    expect(setup.expectedCo2LossG).toBeCloseTo(1.228, 3);
    expect(CONVERSION_RATIO + CO2_RATIO).toBeCloseTo(1, 14);

    const zero = trackerSnapshot(setup.initialTotalG, cfg, setup);
    expect(zero?.completion).toBe(0);
    const half = trackerSnapshot(setup.initialTotalG - setup.expectedCo2LossG / 2, cfg, setup);
    expect(half?.completion).toBeCloseTo(50, 10);
    expect(half?.weightLossG).toBeCloseTo(0.614, 3);
    expect(half?.remainingThcaG).toBeCloseTo(5, 10);
    const complete = trackerSnapshot(setup.initialTotalG - setup.expectedCo2LossG, cfg, setup);
    expect(complete?.completion).toBeCloseTo(100, 10);
  });

  it('uses only the known THCa mass for mixed samples and refuses impossible measurements', () => {
    const cfg = {tareG:100, thcaG:7, otherG:3};
    const setup = trackerSetup(cfg);
    expect(setup.initialTotalG).toBe(110);
    expect(setup.expectedCo2LossG).toBeCloseTo(7 * CO2_RATIO, 12);
    const half = trackerSnapshot(110 - setup.expectedCo2LossG / 2, cfg, setup);
    expect(half?.completion).toBeCloseTo(50, 10);
    expect(trackerSnapshot(110 - setup.expectedCo2LossG * 1.1, cfg, setup)).toBeNull();
    expect(trackerSnapshot(111, cfg, setup)).toBeNull();
  });

  it('names the physical limitations instead of equating mass loss with assay completion', () => {
    const text = [
      ...articleByPath(path).intro,
      ...articleByPath(path).sections.flatMap(section => section.paragraphs.map(articleParagraphText)),
      ...articleByPath(path).questions.map(item => item.answer),
    ].join(' ');
    expect(text).toMatch(/apparent conversion/i);
    expect(text).toMatch(/sealed vessel/i);
    expect(text).toMatch(/terpenes/i);
    expect(text).toMatch(/independent analysis|chemical analysis/i);
    expect(text).toMatch(/tare/i);
  });
});
