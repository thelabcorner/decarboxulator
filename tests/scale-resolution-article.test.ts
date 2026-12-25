import { describe, expect, it } from 'vitest';
import { ARTICLES, articleByPath, articleParagraphText, type ArticleParagraph } from '../src/lib/articles';
import { CO2_RATIO } from '../src/lib/decarb';
import { scaleResolution } from '../src/lib/instrumentResolution';

const path = '/learn/scale-resolution';

function linkPaths(paragraphs: readonly ArticleParagraph[]): string[] {
  return paragraphs.flatMap(paragraph => typeof paragraph === 'string' ? [] :
    paragraph.filter(segment => typeof segment !== 'string').map(segment => (segment as {path: string}).path));
}

describe('scale resolution research article', () => {
  it('is the fifth unique research entry with the scale resolution tool', () => {
    expect(ARTICLES).toHaveLength(5);
    expect(new Set(ARTICLES.map(article => article.path)).size).toBe(5);
    expect(ARTICLES[4].path).toBe(path);
    const article = articleByPath(path);
    expect(article.toolPath).toBe('/tools/scale-resolution');
    expect(article.sections.map(section => section.id)).toEqual([
      'readability', 'two-readings', 'sample-mass', 'limits',
    ]);
    expect(article.description.length).toBeGreaterThanOrEqual(85);
    expect(article.description.length).toBeLessThanOrEqual(160);
  });

  it('grounds the worked bounds in the canonical quantization model', () => {
    const tenGram = scaleResolution({ sampleMassG: 10, acidPercent: 80, minimumTargetPp: 1, recommendedTargetPp: 0.1 })!;
    expect(tenGram.theoreticalCo2G).toBeCloseTo(8 * CO2_RATIO, 12);
    expect(tenGram.theoreticalCo2G).toBeCloseTo(0.982, 3);
    expect(tenGram.percentagePointsPerUnit * 0.01).toBeCloseTo(1.02, 2);
    const oneGramPure = scaleResolution({ sampleMassG: 1, acidPercent: 100, minimumTargetPp: 1, recommendedTargetPp: 0.1 })!;
    expect(oneGramPure.percentagePointsPerUnit * 0.01).toBeCloseTo(8.145, 3);
  });

  it('separates readability from accuracy, repeatability, and chemistry', () => {
    const article = articleByPath(path);
    const text = [
      ...article.intro,
      ...article.sections.flatMap(section => section.paragraphs.map(articleParagraphText)),
      ...article.questions.map(item => item.answer),
    ].join(' ');
    expect(text).toMatch(/readability/i);
    expect(text).toMatch(/not.*accuracy|accuracy.*not/i);
    expect(text).toMatch(/repeatability/i);
    expect(text).toMatch(/percentage points/i);
    expect(text).toMatch(/two readings|subtracts two/i);
    expect(text).toMatch(/does not prove|not proof/i);
    expect(text).not.toMatch(/proves chemical conversion|confirms completion/i);
  });

  it('is linked contextually from the gravimetric progress article', () => {
    const progress = articleByPath('/learn/decarb-progress-by-weight');
    const links = progress.sections.flatMap(section => linkPaths(section.paragraphs));
    expect(links).toContain('/learn/scale-resolution');
    expect(links).toContain('/learn/thca-mass-loss');
    expect(links).toContain('/learn/decarboxylation-math');
    const scale = articleByPath(path);
    expect(scale.sections.flatMap(section => linkPaths(section.paragraphs))).toContain('/tools/scale-resolution');
  });
});
