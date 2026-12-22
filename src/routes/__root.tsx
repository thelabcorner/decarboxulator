import type { ReactNode } from 'react';
import { Link, createRootRoute, HeadContent, Scripts } from '@tanstack/react-router';
import { StudioLayout } from '../components/StudioLayout';
import { GoogleAnalytics } from '../components/GoogleAnalytics';
import { AgentApiInstaller } from '../components/AgentApiInstaller';
import { AGENT_API_VERSION } from '../lib/agent/contract';
import '../index.css';
import '../components/workbench.css';
import '../components/StudioWorkspace.css';
import '../components/MetadataBadge.css';
import '../components/CalculatorPageHeading.css';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
       { name: 'theme-color', content: '#aaff00' },
       // Machine-readable discovery for browser agents: window.DecarboxulatorAgent is installed on the client.
       { name: 'decarboxulator-agent-api', content: AGENT_API_VERSION },
    ],
    links: [
       { rel:'icon', href: `${import.meta.env.BASE_URL}favicon.ico?v=dcxr-v4-2`, sizes: 'any' },
       { rel:'icon', type:'image/svg+xml', href: `${import.meta.env.BASE_URL}favicon.svg?v=dcxr-v4-2` },
       { rel:'apple-touch-icon', sizes:'180x180', href: `${import.meta.env.BASE_URL}apple-touch-icon.png?v=dcxr-v4-1` },
       { rel:'manifest', href: `${import.meta.env.BASE_URL}site.webmanifest?v=dcxr-pwa-2` }
    ],
  }),
  component: Root,
  notFoundComponent: () => <main className="not-found"><h1>Page not found</h1><p>This tool does not exist.</p><Link to="/">Return to the calculator studio</Link></main>,
});

function Root() {
  return (
    <RootDocument>
      <StudioLayout />
    </RootDocument>
  );
}

function RootDocument({children}: {children:ReactNode}) {
  return <html lang="en"><head><HeadContent/></head><body>{children}<GoogleAnalytics/><AgentApiInstaller/><Scripts/></body></html>;
}
