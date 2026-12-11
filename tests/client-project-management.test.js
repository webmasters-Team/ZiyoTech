import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import Database from 'better-sqlite3';

process.env.NODE_ENV = 'test';

async function unusedPort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function startIsolatedServer(serverPath, databasePath, cwd, port, { projectManagementEnabled = false, clientPortalEnabled = false } = {}) {
  const childEnv = {
    ...process.env,
    NODE_ENV: 'test',
    SQLITE_PATH: databasePath,
    PORT: String(port),
    HOST: '127.0.0.1',
    ZIYOTECH_SKIP_ANALYTICS_MAINTENANCE: '1',
    PROJECT_MANAGEMENT_ENABLED: projectManagementEnabled ? 'true' : 'false',
    CLIENT_PORTAL_ENABLED: clientPortalEnabled ? 'true' : 'false',
    CLIENT_ACCESS_CODE_PEPPER: 'isolated-project-access-pepper-32-bytes-minimum',
    AUTH_ALLOWED_ORIGINS: 'https://ziyotech.net',
    APP_URL: 'https://www.ziyotech.net',
  };
  delete childEnv.DATABASE_URL;
  const child = spawn(process.execPath, [serverPath], { cwd, env: childEnv, stdio: 'ignore', windowsHide: true });
  const baseUrl = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null) throw new Error('Isolated test backend exited before becoming ready.');
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(250) });
      if (response.ok) { ready = true; break; }
    } catch { /* Retry while the isolated backend starts. */ }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.equal(ready, true, 'isolated backend should start');
  return { child, baseUrl };
}

async function stopIsolatedServer(child) {
  if (!child || child.exitCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill();
  await exited;
}

function cookieHeader(response) {
  return (response.headers.getSetCookie?.() || []).map((value) => value.split(';', 1)[0]).join('; ');
}

test('admin mutations request session CSRF tokens through the API instead of reading host-only cookies', async () => {
  const companyManagement = await fs.readFile(path.resolve('src/components/platform/CompanyManagementStageOneView.tsx'), 'utf8');
  const projectManagement = await fs.readFile(path.resolve('src/components/platform/ClientProjectManagementView.tsx'), 'utf8');
  const projectWorkspace = await fs.readFile(path.resolve('src/components/platform/ProjectWorkspace.tsx'), 'utf8');
  const taskWorkspace = await fs.readFile(path.resolve('src/components/platform/TaskMilestoneWorkspace.tsx'), 'utf8');
  const app = await fs.readFile(path.resolve('src/App.tsx'), 'utf8');
  const accountPage = await fs.readFile(path.resolve('src/pages/UserAccountPage.tsx'), 'utf8');
  const serverIndex = await fs.readFile(path.resolve('server/index.js'), 'utf8');
  const projectService = await fs.readFile(path.resolve('server/clientProjectService.js'), 'utf8');
  assert.match(companyManagement, /import \{ adminFetch \} from ['"]\.\.\/\.\.\/lib\/adminAuth['"]/);
  assert.match(projectManagement, /adminFetch\(/);
  assert.match(projectManagement, /refreshAdminCsrfToken\(\)/);
  assert.match(projectWorkspace, /adminFetch\(/);
  assert.match(taskWorkspace, /adminFetch\(/);
  assert.match(app, /refreshUserCsrfToken\(\)/);
  assert.match(accountPage, /refreshUserCsrfToken\(\)/);
  assert.match(serverIndex, /logSafeError\(console, 'client_project_dashboard_failed'/);
  assert.match(projectService, /withDashboardOperation\('company_list'/);
  assert.match(projectService, /withDashboardOperation\('project_detail'/);
  for (const source of [companyManagement, projectManagement, projectWorkspace, taskWorkspace, app, accountPage]) {
    assert.doesNotMatch(source, /document\.cookie/);
  }
});

test('SQLite Project Management API supports authenticated company/project workflows and company-scoped client sessions', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ziyotech-project-management-'));
  const databasePath = path.join(directory, 'isolated-test.db');
  const serverPath = path.resolve('server/index.js');
  const migrationPath = path.resolve('server/migrations/003_client_project_management.sql');
  const profileMigrationPath = path.resolve('server/migrations/004_client_company_profile.sqlite.sql');
  const projectDirectoryMigrationPath = path.resolve('server/migrations/005_client_project_directory.sqlite.sql');
  const projectClassificationMigrationPath = path.resolve('server/migrations/006_client_project_category_priority.sqlite.sql');
  const advancedWorkspaceMigrationPath = path.resolve('server/migrations/007_advanced_project_workspace.sqlite.sql');
  const automationMigrationPath = path.resolve('server/migrations/009_project_management_automation.sqlite.sql');
  const stageProgressMigrationPath = path.resolve('server/migrations/010_project_stage_progress.sqlite.sql');
  const progressPersistenceMigrationPath = path.resolve('server/migrations/011_project_progress_persistence.sqlite.sql');
  const previousDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  const dbModule = await import('../server/db.js');
  let child;

  try {
    await dbModule.initializeDatabase({ forceSqlite: true, sqlitePath: databasePath, seedDemoData: false });
    await dbModule.closeDatabase();

    const database = new Database(databasePath);
    database.pragma('foreign_keys = ON');
    database.prepare(`INSERT INTO user_accounts (id, email, full_name, auth_provider, email_verified, role)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .run('project-test-admin', 'pm-admin@example.test', 'PM Test Admin', 'password', 1, 'admin');
    database.close();

    process.env.SQLITE_PATH = databasePath;
    await dbModule.initializeDatabase({ forceSqlite: true, sqlitePath: databasePath, seedDemoData: false });
    const auth = await import('../server/adminAuthService.js');
    const credentials = await auth.hashAdminPassword('isolated-project-test-password');
    await auth.saveAdminCredential({ accountId: 'project-test-admin', username: 'ProjectTestAdmin', ...credentials });
    await dbModule.closeDatabase();
    delete process.env.SQLITE_PATH;

    const probePort = await unusedPort();
    const probe = await startIsolatedServer(serverPath, databasePath, directory, probePort);
    child = probe.child;
    const disabledManagement = await fetch(`${probe.baseUrl}/api/admin/client-projects`);
    assert.equal(disabledManagement.status, 503);
    assert.equal((await disabledManagement.json()).error, 'Project Management is temporarily unavailable.');
    const disabledCompanyList = await fetch(`${probe.baseUrl}/api/admin/client-projects/companies`);
    assert.equal(disabledCompanyList.status, 503);
    await stopIsolatedServer(child);
    child = null;

    const enabledProbe = await startIsolatedServer(serverPath, databasePath, directory, await unusedPort(), { projectManagementEnabled: true });
    child = enabledProbe.child;
    for (const origin of ['https://ziyotech.net', 'https://www.ziyotech.net']) {
      const productionCors = await fetch(`${enabledProbe.baseUrl}/api/admin/login`, {
        method: 'OPTIONS',
        headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-csrf-token' },
      });
      assert.equal(productionCors.headers.get('access-control-allow-origin'), origin);
      assert.equal(productionCors.headers.get('access-control-allow-credentials'), 'true');
      assert.match(productionCors.headers.get('access-control-allow-headers') || '', /x-csrf-token/i);
    }
    const localCors = await fetch(`${enabledProbe.baseUrl}/api/admin/login`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:3000', 'Access-Control-Request-Method': 'POST' },
    });
    assert.equal(localCors.headers.get('access-control-allow-origin'), 'http://localhost:3000');
    assert.equal(localCors.headers.get('access-control-allow-credentials'), 'true');
    const preMigrationLogin = await fetch(`${enabledProbe.baseUrl}/api/admin/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ProjectTestAdmin', password: 'isolated-project-test-password' }),
    });
    assert.equal(preMigrationLogin.status, 200);
    const preMigrationCookie = cookieHeader(preMigrationLogin);
    const clientPortalHeld = await fetch(`${enabledProbe.baseUrl}/api/client-portal/access`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '0000000000' }),
    });
    assert.equal(clientPortalHeld.status, 503);
    assert.equal((await clientPortalHeld.json()).error, 'Client portal access is not available yet.');
    const missingSchema = await fetch(`${enabledProbe.baseUrl}/api/admin/client-projects`, { headers: { Cookie: preMigrationCookie } });
    assert.equal(missingSchema.status, 503);
    assert.match((await missingSchema.json()).error, /separately approved PostgreSQL migration/i);
    await stopIsolatedServer(child);
    child = null;

    const migratedFixture = new Database(databasePath);
    migratedFixture.pragma('foreign_keys = ON');
    migratedFixture.exec(await fs.readFile(migrationPath, 'utf8'));
    migratedFixture.exec(await fs.readFile(profileMigrationPath, 'utf8'));
    migratedFixture.exec(await fs.readFile(projectDirectoryMigrationPath, 'utf8'));
    migratedFixture.exec(await fs.readFile(projectClassificationMigrationPath, 'utf8'));
    migratedFixture.exec(await fs.readFile(advancedWorkspaceMigrationPath, 'utf8'));
    migratedFixture.exec(await fs.readFile(automationMigrationPath, 'utf8'));
    migratedFixture.exec(await fs.readFile(stageProgressMigrationPath, 'utf8'));
    migratedFixture.exec(await fs.readFile(progressPersistenceMigrationPath, 'utf8'));
    migratedFixture.close();

    const port = await unusedPort();
    const started = await startIsolatedServer(serverPath, databasePath, directory, port, { projectManagementEnabled: true, clientPortalEnabled: true });
    child = started.child;
    const baseUrl = started.baseUrl;

    const missingAuth = await fetch(`${baseUrl}/api/admin/client-projects`);
    assert.equal(missingAuth.status, 401);
    assert.equal(missingAuth.headers.get('content-type')?.includes('application/json'), true);
    const missingCompanyListAuth = await fetch(`${baseUrl}/api/admin/client-projects/companies`);
    assert.equal(missingCompanyListAuth.status, 401);
    assert.equal(missingCompanyListAuth.headers.get('content-type')?.includes('application/json'), true);
    const invalidLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ProjectTestAdmin', password: 'incorrect-isolated-password' }),
    });
    assert.equal(invalidLogin.status, 401);

    const login = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ProjectTestAdmin', password: 'isolated-project-test-password' }),
    });
    assert.equal(login.status, 200);
    const loginPayload = await login.json();
    const adminCookie = cookieHeader(login);
    assert.match(adminCookie, /ziyotech_admin_session=/);
    const adminHeaders = { Origin: 'https://ziyotech.net', Cookie: adminCookie, 'Content-Type': 'application/json', 'X-CSRF-Token': loginPayload.csrfToken };
    const sessionResponse = await fetch(`${baseUrl}/api/admin/session`, { headers: { Origin: 'https://www.ziyotech.net', Cookie: adminCookie } });
    assert.equal(sessionResponse.status, 200);
    assert.equal(sessionResponse.headers.get('access-control-allow-origin'), 'https://www.ziyotech.net');
    assert.equal((await sessionResponse.json()).csrfToken, loginPayload.csrfToken);

    const noCsrf = await fetch(`${baseUrl}/api/admin/client-projects/companies`, {
      method: 'POST', headers: { Origin: 'https://ziyotech.net', Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyName: 'Must not be created without CSRF' }),
    });
    assert.equal(noCsrf.status, 403);

    const listedEmpty = await fetch(`${baseUrl}/api/admin/client-projects`, { headers: adminHeaders });
    assert.equal(listedEmpty.status, 200);
    assert.deepEqual((await listedEmpty.json()).companies, []);

    const createCompany = async (companyName) => {
      const response = await fetch(`${baseUrl}/api/admin/client-projects/companies`, {
        method: 'POST', headers: adminHeaders,
        body: JSON.stringify({ companyName, contactPerson: 'Test Contact', email: 'contact@example.test', phone: '+998900000000', description: 'Isolated API test company' }),
      });
      assert.equal(response.status, 201);
      return response.json();
    };
    const companyA = await createCompany('Project Test Company A');
    const companyB = await createCompany('Project Test Company B');
    const searchTarget = await createCompany('Ziyo Search Target');
    for (let index = 1; index <= 6; index += 1) await createCompany(`Other Search Company ${index}`);

    const companyListResponse = await fetch(`${baseUrl}/api/admin/client-projects/companies`, { headers: adminHeaders });
    assert.equal(companyListResponse.status, 200);
    const companyList = await companyListResponse.json();
    assert.equal(companyList.length, 6);
    assert.equal(companyList.some((company) => 'code' in company || 'verifierHash' in company || 'verifier_hash' in company), false);
    const companyASearch = await fetch(`${baseUrl}/api/admin/client-projects/companies?search=${encodeURIComponent('Project Test Company A')}`, { headers: adminHeaders });
    assert.equal(companyASearch.status, 200);
    assert.deepEqual((await companyASearch.json()).map((company) => company.id), [companyA.id]);
    const companyBSearch = await fetch(`${baseUrl}/api/admin/client-projects/companies?search=${encodeURIComponent('Project Test Company B')}`, { headers: adminHeaders });
    assert.equal(companyBSearch.status, 200);
    assert.deepEqual((await companyBSearch.json()).map((company) => company.id), [companyB.id]);
    const searchedCompanies = await fetch(`${baseUrl}/api/admin/client-projects/companies?search=ZIYO%20SEARCH%20TARGET`, { headers: adminHeaders });
    assert.equal(searchedCompanies.status, 200);
    assert.deepEqual((await searchedCompanies.json()).map((company) => company.id), [searchTarget.id]);

    const provisionResponse = await fetch(`${baseUrl}/api/admin/client-projects/companies/provision`, {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({
        companyName: 'Provisioned Project Company', contactPerson: 'Provision Contact', email: 'provision@example.test',
        phone: '+998933333333', website: 'https://provision.example.test', industry: 'Technology',
        description: 'Company summary', internalNotes: 'Admin-only note', initialProjectName: 'Initial project',
        initialProjectDescription: 'Prepared during company registration', initialProjectStatus: 'planning',
        initialProjectStartDate: '2026-11-01', initialProjectExpectedCompletionDate: '2027-02-01',
      }),
    });
    assert.equal(provisionResponse.status, 201);
    const provisioned = await provisionResponse.json();
    assert.equal(provisioned.company.website, 'https://provision.example.test/');
    assert.equal(provisioned.company.industry, 'Technology');
    assert.equal(provisioned.company.internalNotes, 'Admin-only note');
    assert.equal(provisioned.initialProject.title, 'Initial project');
    assert.match(provisioned.accessCode.code, /^[A-Z0-9]{15}$/);
    const verifierDb = new Database(databasePath, { readonly: true });
    const storedVerifier = verifierDb.prepare('SELECT verifier_hash AS verifierHash FROM client_company_access_codes WHERE company_id = ?').get(provisioned.company.id);
    assert.equal(storedVerifier.verifierHash === provisioned.accessCode.code, false);
    assert.match(storedVerifier.verifierHash, /^[a-f0-9]{64}$/);
    verifierDb.close();

    const duplicateCompany = await fetch(`${baseUrl}/api/admin/client-projects/companies`, {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({ companyName: 'project test company a' }),
    });
    assert.equal(duplicateCompany.status, 409);

    const editCompany = await fetch(`${baseUrl}/api/admin/client-projects/companies/${companyA.id}`, {
      method: 'PUT', headers: adminHeaders,
      body: JSON.stringify({ companyName: 'Project Test Company A Edited', contactPerson: 'Updated Contact', email: 'updated@example.test', phone: '+998911111111', description: 'Updated by isolated test' }),
    });
    assert.equal(editCompany.status, 200);
    assert.equal((await editCompany.json()).companyName, 'Project Test Company A Edited');

    const deactivate = await fetch(`${baseUrl}/api/admin/client-projects/companies/${companyB.id}/status`, {
      method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ status: 'inactive' }),
    });
    assert.equal(deactivate.status, 200);
    const reactivate = await fetch(`${baseUrl}/api/admin/client-projects/companies/${companyB.id}/status`, {
      method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ status: 'active' }),
    });
    assert.equal(reactivate.status, 200);

    const createProject = async (companyId, title) => {
      const response = await fetch(`${baseUrl}/api/admin/client-projects/projects`, {
        method: 'POST', headers: adminHeaders,
        body: JSON.stringify({ companyId, title, description: 'Isolated test project', scope: 'API regression', startDate: '2026-11-01', targetCompletionDate: '2026-12-20', estimatedCompletionDate: '2026-12-22', status: 'planning' }),
      });
      assert.equal(response.status, 201);
      return response.json();
    };
    const projectA = await createProject(companyA.id, 'Project A');
    const projectB = await createProject(companyB.id, 'Project B');
    assert.equal(projectA.companyId, companyA.id);
    assert.equal(projectA.startDate, '2026-11-01', 'project creation should preserve the administrator-selected start date');

    const templateResponse = await fetch(`${baseUrl}/api/admin/client-projects/templates`, { headers: adminHeaders });
    assert.equal(templateResponse.status, 200);
    const [template] = await templateResponse.json();
    assert.ok(template?.stages?.length, 'a project template should include stages');
    assert.ok(template?.tasks?.length, 'a project template should include tasks');
    const templatedResponse = await fetch(`${baseUrl}/api/admin/client-projects/projects`, {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({ companyId: companyA.id, title: 'Templated project', description: 'Template regression', scope: '', startDate: '2026-11-03', targetCompletionDate: '2026-12-30', estimatedCompletionDate: '2027-01-05', category: template.category, priority: 'high', status: 'planning', templateId: template.id }),
    });
    assert.equal(templatedResponse.status, 201);
    const templatedProject = await templatedResponse.json();
    assert.equal(templatedProject.startDate, '2026-11-03');
    assert.equal(templatedProject.priority, 'high');
    assert.equal(templatedProject.stages.length, template.stages.length);
    assert.equal(templatedProject.milestones.length, template.stages.length);
    assert.equal(templatedProject.tasks.length, template.tasks.length);
    const stageIds = new Set(templatedProject.stages.map((stage) => stage.id));
    const milestoneIds = new Set(templatedProject.milestones.map((milestone) => milestone.id));
    assert.ok(templatedProject.tasks.every((task) => stageIds.has(task.stageId) && milestoneIds.has(task.milestoneId)), 'template tasks should reference generated stages and milestones');

    const editProject = await fetch(`${baseUrl}/api/admin/client-projects/projects/${projectA.id}`, {
      method: 'PUT', headers: adminHeaders,
      body: JSON.stringify({ title: 'Project A Updated', description: 'Updated description', scope: 'Expanded scope', startDate: '2026-11-02', targetCompletionDate: '2026-12-20', estimatedCompletionDate: '2026-12-23', status: 'in_progress' }),
    });
    assert.equal(editProject.status, 200);
    assert.equal((await editProject.json()).startDate, '2026-11-02', 'project edits should preserve the administrator-selected start date');

    const codeResponse = await fetch(`${baseUrl}/api/admin/client-projects/companies/${companyA.id}/access-code`, {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({}),
    });
    assert.equal(codeResponse.status, 201);
    const firstCode = (await codeResponse.json()).code;
    const rotateCodeResponse = await fetch(`${baseUrl}/api/admin/client-projects/companies/${companyA.id}/access-code`, {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({}),
    });
    assert.equal(rotateCodeResponse.status, 201);
    const issuedCode = (await rotateCodeResponse.json()).code;
    assert.notEqual(issuedCode, firstCode);
    assert.match(issuedCode, /^[A-Z0-9]{15}$/);

    const milestoneResponse = await fetch(`${baseUrl}/api/admin/client-projects/projects/${projectA.id}/milestones`, {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({ title: 'Implementation', description: 'Core build', weight: 10, startDate: '2026-11-01', dueDate: '2026-12-10' }),
    });
    assert.equal(milestoneResponse.status, 201);
    const milestoneProject = await milestoneResponse.json();
    const milestone = milestoneProject.milestones[0];

    const milestoneEdit = await fetch(`${baseUrl}/api/admin/client-projects/projects/${projectA.id}/milestones/${milestone.id}`, {
      method: 'PUT', headers: adminHeaders,
      body: JSON.stringify({ title: 'Implementation Edited', description: 'Core build and integration', weight: 12, startDate: '2026-11-01', dueDate: '2026-12-12' }),
    });
    assert.equal(milestoneEdit.status, 200);

    const taskResponse = await fetch(`${baseUrl}/api/admin/client-projects/projects/${projectA.id}/milestones/${milestone.id}/tasks`, {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({ title: 'Build dashboard', description: 'Create core dashboard', weight: 5, status: 'in_progress', completionPercentage: 55, dueDate: '2026-12-05', developmentNotes: 'In progress', blocker: '' }),
    });
    assert.equal(taskResponse.status, 201);
    const taskProject = await taskResponse.json();
    const task = taskProject.tasks[0];
    assert.ok(taskProject.progress.history.length > 0);

    const taskEdit = await fetch(`${baseUrl}/api/admin/client-projects/projects/${projectA.id}/tasks/${task.id}`, {
      method: 'PATCH', headers: adminHeaders,
      body: JSON.stringify({ ...task, status: 'completed', completionPercentage: 100 }),
    });
    assert.equal(taskEdit.status, 200);
    const approvalRequest = await fetch(`${baseUrl}/api/admin/client-projects/projects/${projectA.id}/milestones/${milestone.id}/approval`, {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({ requestNote: 'Please review the completed milestone.' }),
    });
    assert.equal(approvalRequest.status, 201);
    const firstApproval = await approvalRequest.json();

    const updateResponse = await fetch(`${baseUrl}/api/admin/client-projects/projects/${projectA.id}/updates`, {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({ title: 'Progress update', body: 'The dashboard milestone is complete.' }),
    });
    assert.equal(updateResponse.status, 201);

    const linkResponse = await fetch(`${baseUrl}/api/admin/client-projects/projects/${projectA.id}/resources/link`, {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({ title: 'Preview', description: 'Test link', url: 'https://example.com/project-preview', visibility: 'client' }),
    });
    assert.equal(linkResponse.status, 201);
    const resource = await linkResponse.json();

    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO6j9ioAAAAASUVORK5CYII=', 'base64');
    const uploadResponse = await fetch(`${baseUrl}/api/admin/client-projects/projects/${projectA.id}/resources/upload`, {
      method: 'POST', headers: {
        Cookie: adminCookie, 'Content-Type': 'image/png', 'X-CSRF-Token': loginPayload.csrfToken,
        'X-Resource-Title': encodeURIComponent('Test screenshot'),
        'X-Resource-Description': encodeURIComponent('Isolated upload check'),
        'X-Resource-Visibility': 'client',
        'X-Resource-File-Name': encodeURIComponent('screenshot.png'),
      }, body: png,
    });
    assert.equal(uploadResponse.status, 201);
    const uploadedResource = await uploadResponse.json();

    const activity = await fetch(`${baseUrl}/api/admin/client-projects/projects/${projectA.id}/activity`, { headers: adminHeaders });
    assert.equal(activity.status, 200);
    assert.ok((await activity.json()).length > 0);

    const allProjects = await fetch(`${baseUrl}/api/admin/client-projects`, { headers: adminHeaders });
    assert.equal(allProjects.status, 200);
    assert.equal((await allProjects.json()).projects.length, 4, 'the template regression project is included exactly once');

    const invalidClientLogin = await fetch(`${baseUrl}/api/client-portal/access`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'INVALID00000000' }),
    });
    assert.equal(invalidClientLogin.status, 401);
    assert.equal((await invalidClientLogin.json()).error, 'The access code is invalid or no longer active.');

    const clientLogin = await fetch(`${baseUrl}/api/client-portal/access`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: issuedCode }),
    });
    assert.equal(clientLogin.status, 200);
    const clientPayload = await clientLogin.json();
    const clientCookie = cookieHeader(clientLogin);
    assert.match(clientCookie, /ziyotech_client_session=/);
    const clientHeaders = { Cookie: clientCookie };
    const clientSession = await fetch(`${baseUrl}/api/client-portal/session`, { headers: clientHeaders });
    assert.equal(clientSession.status, 200);
    const ownProjects = await fetch(`${baseUrl}/api/client-portal/projects`, { headers: clientHeaders });
    assert.equal(ownProjects.status, 200);
    assert.deepEqual((await ownProjects.json()).projects.map((project) => project.id).sort(), [projectA.id, templatedProject.id].sort());
    assert.equal((await fetch(`${baseUrl}/api/client-portal/projects/${projectB.id}`, { headers: clientHeaders })).status, 404);
    const sharedResource = await fetch(`${baseUrl}/api/client-portal/projects/${projectA.id}/resources/${resource.id}/content`, { headers: clientHeaders });
    assert.equal(sharedResource.status, 200);
    assert.equal((await sharedResource.json()).externalUrl, 'https://example.com/project-preview');
    const sharedUpload = await fetch(`${baseUrl}/api/client-portal/projects/${projectA.id}/resources/${uploadedResource.id}/content`, { headers: clientHeaders });
    assert.equal(sharedUpload.status, 200);
    assert.equal(sharedUpload.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await sharedUpload.arrayBuffer()), png);
    assert.equal((await fetch(`${baseUrl}/api/client-portal/projects/${projectB.id}/resources/${resource.id}/content`, { headers: clientHeaders })).status, 404);
    const revisionRequest = await fetch(`${baseUrl}/api/client-portal/projects/${projectA.id}/feedback`, {
      method: 'POST', headers: { ...clientHeaders, 'Content-Type': 'application/json', 'X-CSRF-Token': clientPayload.csrfToken },
      body: JSON.stringify({ kind: 'revision_request', message: 'Please adjust the dashboard spacing.', milestoneId: milestone.id }),
    });
    assert.equal(revisionRequest.status, 201);
    const submittedFeedback = await revisionRequest.json();
    assert.equal(submittedFeedback.kind, 'revision_request');
    const adminResponse = await fetch(`${baseUrl}/api/admin/client-projects/feedback/${submittedFeedback.id}`, {
      method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ status: 'responded', response: 'The spacing update is scheduled.' }),
    });
    assert.equal(adminResponse.status, 200);
    assert.equal((await adminResponse.json()).adminResponse, 'The spacing update is scheduled.');
    const clientProjectAfterResponse = await fetch(`${baseUrl}/api/client-portal/projects/${projectA.id}`, { headers: clientHeaders });
    const clientProjectJson = await clientProjectAfterResponse.json();
    assert.equal(clientProjectJson.feedback.find((entry) => entry.id === submittedFeedback.id)?.adminResponse, 'The spacing update is scheduled.');
    assert.ok(clientProjectJson.activity.some((event) => event.eventType === 'client_revision_requested'));
    assert.ok(clientProjectJson.activity.some((event) => event.eventType === 'client_feedback_reviewed'));
    const approve = await fetch(`${baseUrl}/api/client-portal/approvals/${firstApproval.id}`, {
      method: 'PATCH', headers: { ...clientHeaders, 'Content-Type': 'application/json', 'X-CSRF-Token': clientPayload.csrfToken }, body: JSON.stringify({ status: 'approved', comment: 'Reviewed and approved.' }),
    });
    assert.equal(approve.status, 200);
    const secondApprovalRequest = await fetch(`${baseUrl}/api/admin/client-projects/projects/${projectA.id}/milestones/${milestone.id}/approval`, {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({ requestNote: 'Please confirm the follow-up.' }),
    });
    assert.equal(secondApprovalRequest.status, 201);
    const secondApproval = await secondApprovalRequest.json();
    const rejectApproval = await fetch(`${baseUrl}/api/client-portal/approvals/${secondApproval.id}`, {
      method: 'PATCH', headers: { ...clientHeaders, 'Content-Type': 'application/json', 'X-CSRF-Token': clientPayload.csrfToken }, body: JSON.stringify({ status: 'changes_requested', comment: 'One more adjustment is needed.' }),
    });
    assert.equal(rejectApproval.status, 200);
    const clientAfterApproval = await fetch(`${baseUrl}/api/client-portal/projects/${projectA.id}`, { headers: clientHeaders });
    const approvalsAfter = (await clientAfterApproval.json()).approvals;
    assert.equal(approvalsAfter.find((approval) => approval.id === firstApproval.id)?.status, 'approved');
    assert.equal(approvalsAfter.find((approval) => approval.id === secondApproval.id)?.status, 'changes_requested');

    const clientLogout = await fetch(`${baseUrl}/api/client-portal/logout`, {
      method: 'POST', headers: { ...clientHeaders, 'Content-Type': 'application/json', 'X-CSRF-Token': clientPayload.csrfToken },
    });
    assert.equal(clientLogout.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/client-portal/projects`, { headers: clientHeaders })).status, 401);

    const secondClientLogin = await fetch(`${baseUrl}/api/client-portal/access`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: issuedCode }),
    });
    assert.equal(secondClientLogin.status, 200);
    const secondClientCookie = cookieHeader(secondClientLogin);
    const rotatedCode = await fetch(`${baseUrl}/api/admin/client-projects/companies/${companyA.id}/access-code`, {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({}),
    });
    assert.equal(rotatedCode.status, 201);
    assert.equal((await fetch(`${baseUrl}/api/client-portal/projects`, { headers: { Cookie: secondClientCookie } })).status, 401);

    const expiration = new Date(Date.now() + 5000).toISOString();
    const expiringCodeResponse = await fetch(`${baseUrl}/api/admin/client-projects/companies/${companyB.id}/access-code`, {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({ expiresAt: expiration }),
    });
    assert.equal(expiringCodeResponse.status, 201);
    const expiringCode = (await expiringCodeResponse.json()).code;
    await new Promise((resolve) => setTimeout(resolve, 5400));
    const expiredLogin = await fetch(`${baseUrl}/api/client-portal/access`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: expiringCode }),
    });
    assert.equal(expiredLogin.status, 401);

    const revoke = await fetch(`${baseUrl}/api/admin/client-projects/companies/${companyA.id}/access-code`, {
      method: 'DELETE', headers: adminHeaders,
    });
    assert.equal(revoke.status, 200);

    const adminLogout = await fetch(`${baseUrl}/api/admin/logout`, {
      method: 'POST', headers: { Cookie: adminCookie, 'X-CSRF-Token': loginPayload.csrfToken },
    });
    assert.equal(adminLogout.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/admin/session`, { headers: { Cookie: adminCookie } })).status, 401);
  } finally {
    await stopIsolatedServer(child);
    await dbModule.closeDatabase();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
    delete process.env.SQLITE_PATH;
    await fs.rm(directory, { recursive: true, force: true });
  }
});
