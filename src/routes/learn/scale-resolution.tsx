import { createFileRoute } from '@tanstack/react-router';
import { ResearchArticle } from '../../components/ResearchArticle';
import { ScaleResolutionExample } from '../../components/ScaleResolutionExample';
import { articleByPath } from '../../lib/articles';
import { pageHead } from '../../lib/site';

const entry = articleByPath('/learn/scale-resolution');
export const Route = createFileRoute('/learn/scale-resolution')({
  head: () => pageHead(entry),
  component: () => <ResearchArticle entry={entry} tool={<ScaleResolutionExample/>}/>,
});
