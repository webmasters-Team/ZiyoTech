import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const layoutSource = await readFile(new URL('../src/components/platform/PlatformLayout.tsx', import.meta.url), 'utf8');

test('admin navigation and first dashboard render only after access checks resolve', () => {
  const accessResolution = layoutSource.indexOf("setActiveTab(visitorAllowed ? 'visitor-analytics' : 'overview')");
  const readinessRelease = layoutSource.indexOf('setNavigationReady(true)', accessResolution);
  const loadingGate = layoutSource.indexOf('if (!navigationReady) {');
  const dashboardRender = layoutSource.indexOf('const renderActiveView = () => {');

  assert.notEqual(accessResolution, -1);
  assert.ok(readinessRelease > accessResolution, 'initial tab is selected before the layout is released');
  assert.ok(loadingGate > readinessRelease && loadingGate < dashboardRender, 'a neutral state gates the dashboard during authorization checks');
  assert.match(layoutSource.slice(loadingGate, dashboardRender), /role="status"/);
  assert.doesNotMatch(layoutSource, /if \(canViewVisitorAnalytics\) setActiveTab\('visitor-analytics'\)/,
    'no post-render effect switches from Overview to Admin Dashboard');
});

test('admin navigation order begins with Admin Dashboard, Project Management, Overview', () => {
  const adminDashboard = layoutSource.indexOf("id: 'visitor-analytics'");
  const projectManagement = layoutSource.indexOf("id: 'project-management'");
  const overview = layoutSource.indexOf("id: 'overview'");

  assert.ok(adminDashboard >= 0 && projectManagement > adminDashboard && overview > projectManagement);
});
