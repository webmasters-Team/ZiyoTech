import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('public and admin routes load lazily instead of entering the initial application bundle', () => {
  const app = source('../src/App.tsx');
  for (const routeModule of [
    'pages/PublicHome',
    'pages/ProductSalesAgentPage',
    'pages/ServiceDetailPage',
    'components/platform/PlatformLayout',
    'pages/SalesAiDashboard',
    'pages/SalesAiAdmin',
  ]) {
    assert.match(app, new RegExp(`lazy\\(\\(\\) => import\\(['\"]\\./?${routeModule.replaceAll('/', '\\/')}['\"]\\)`));
  }
  assert.doesNotMatch(app, /import\s+(?:\{[^}]*\}\s+from\s+)?['"]\.\/pages\/(?:PublicHome|ProductSalesAgentPage|ServiceDetailPage|SalesAiDashboard|SalesAiAdmin)['"]/);
  assert.match(app, /<Suspense fallback=\{<RouteLoadingFallback \/>\}>/);
});

test('platform sections are code-split and preserve a prompt overview shell', () => {
  const layout = source('../src/components/platform/PlatformLayout.tsx');
  assert.match(layout, /const OverviewView = lazy\(/);
  assert.match(layout, /const AiSalesAgentDashboard = lazy\(/);
  assert.match(layout, /<Suspense fallback=\{/);
  assert.doesNotMatch(layout, /import\s+\{\s*(?:OverviewView|AiSalesAgentDashboard|ProjectManagementHub)\s*\}\s+from/);
});

test('overview loads project access in parallel with the initial business list', () => {
  const overview = source('../src/components/platform/OverviewView.tsx');
  assert.match(overview, /Promise\.allSettled\(\[\s*request<Business\[]>\('\/api\/businesses', signal\),\s*request<\{ projects\?: Project\[\] \}>\('\/api\/admin\/client-projects', signal\),\s*\]\)/);
  assert.match(overview, /Promise\.all\(businesses\.map\(async \(business\)/);
});

test('backend listens after database verification and runs optional startup jobs asynchronously', () => {
  const server = source('../server/index.js');
  const startup = server.slice(server.lastIndexOf('async function startServer()'));
  assert.match(startup, /await initializeDatabase\(\);[\s\S]*?app\.listen\(/);
  assert.match(startup, /app\.listen\([\s\S]*?void businessTelegramManager\.restoreActiveConnections/);
  assert.match(startup, /Promise\.allSettled\(\[cleanupAnalyticsData\(\), expireInactiveAnalyticsSessions\(\)\]\)/);
  assert.doesNotMatch(startup, /await businessTelegramManager\.restoreActiveConnections|await cleanupAnalyticsData\(\)|await expireInactiveAnalyticsSessions\(\)/);
});

test('local development launcher binds frontend and backend to the IPv4 loopback requested by localhost users', () => {
  const dev = source('../scripts/dev.mjs');
  assert.match(dev, /const frontendPort = 3001/);
  assert.match(dev, /const frontendOrigin = `http:\/\/127\.0\.0\.1:\$\{frontendPort\}`/);
  assert.match(dev, /const backendOrigin = `http:\/\/127\.0\.0\.1:\$\{backendPort\}`/);
  assert.match(dev, /HOST: '127\.0\.0\.1'/);
  assert.match(dev, /'--host', '127\.0\.0\.1'/);
  assert.ok(dev.indexOf("const viteChild = startChild('Frontend'") < dev.indexOf('void waitForBackend(backendChild)'));
  assert.doesNotMatch(dev, /await waitForBackend\(backendChild\)/);
});
