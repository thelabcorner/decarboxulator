import { createFileRoute, redirect } from '@tanstack/react-router';
import { GUIDE_PATH } from '../lib/site';

/** Compatibility address only; the full science page is the single FAQ. */
export const Route = createFileRoute('/faq')({
  beforeLoad: ({location}) => {
    throw redirect({to: GUIDE_PATH, hash: location.hash || undefined, search: location.search, replace: true, statusCode: 301});
  },
});
