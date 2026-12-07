import { createFileRoute } from '@tanstack/react-router';
import { ProgressMassLossExample } from '../../components/ProgressMassLossExample';
import { ResearchArticle } from '../../components/ResearchArticle';
import { articleByPath } from '../../lib/articles';
import { pageHead } from '../../lib/site';

const entry = articleByPath('/learn/decarb-progress-by-weight');

export const Route = createFileRoute('/learn/decarb-progress-by-weight')({
  head: () => pageHead(entry),
  component: () => <ResearchArticle entry={entry} tool={<ProgressMassLossExample/>}/>,
});
