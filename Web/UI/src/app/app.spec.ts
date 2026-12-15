import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import type { LDClient, LDContext } from '@launchdarkly/js-client-sdk';
import { App } from './app';
import { routes } from './app.routes';
import { CLIENT_SIDE_ID, CREATE_LD_CLIENT, LaunchDarklyService } from './launchdarkly.service';
import { WorkspaceService } from './workspace.service';

// All network and flag decisions are controlled in these tests. The real browser
// SDK is used in the running app; the same Java HTTP contract is exercised here.
class FakeClient {
  context: LDContext = { kind: 'user', anonymous: true };
  uploadOverride: boolean | undefined;
  summaryOverride: boolean | undefined;
  errorKind: string | undefined;
  listeners = new Map<string, Set<() => void>>();
  identify = vi.fn(async (context: LDContext) => { this.context = context; return { status: 'completed' as const }; });
  start = vi.fn(async () => ({ status: 'complete' as const }));
  waitForInitialization = vi.fn(async () => ({ status: 'complete' as const }));
  close = vi.fn();
  on(event: string, callback: () => void) { if (!this.listeners.has(event)) this.listeners.set(event, new Set()); this.listeners.get(event)!.add(callback); }
  off(event: string, callback: () => void) { this.listeners.get(event)?.delete(callback); }
  emit(event: string) { this.listeners.get(event)?.forEach(fn => fn()); }
  boolVariationDetail() {
    const c = this.context as Record<string, any>;
    return { value: this.errorKind ? false : (this.uploadOverride ?? (c['branch']?.key === 'branch-a' && c['gstin']?.key === 'reg-consignee-a')),
      variationIndex: 1, reason: this.errorKind ? { kind: 'ERROR', errorKind: this.errorKind } : { kind: 'RULE_MATCH' } };
  }
  boolVariation() {
    const c = this.context as Record<string, any>;
    return this.summaryOverride ?? (c['user']?.key === 'user-456' || c['branch']?.key === 'branch-c');
  }
}

describe('Angular invoice flow', () => {
  let fixture: ComponentFixture<App>;
  let sdk: FakeClient;
  let factory: ReturnType<typeof vi.fn>;
  let http: HttpTestingController;
  let workspace: WorkspaceService;
  async function settle() { fixture.detectChanges(); await fixture.whenStable(); await Promise.resolve(); fixture.detectChanges(); }
  async function select(id: string, value: string) {
    const element = fixture.nativeElement.querySelector(id) as HTMLSelectElement;
    expect(element, id).toBeTruthy(); element.value = value; element.dispatchEvent(new Event('change', { bubbles: true })); await settle();
  }
  function button(text: string): HTMLButtonElement | undefined {
    return [...fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>].find(b => b.textContent?.includes(text));
  }
  async function login(user = 'user-123') { await select('#staff', user); button('Continue')!.click(); await settle(); }
  async function registrations() { await select('#consigner', 'reg-consigner-a'); await select('#consignee', 'reg-consignee-a'); }
  beforeEach(async () => {
    sessionStorage.clear(); sdk = new FakeClient(); factory = vi.fn(() => sdk as unknown as LDClient);
    await TestBed.configureTestingModule({ imports: [App], providers: [
      provideRouter(routes), provideHttpClient(), provideHttpClientTesting(),
      { provide: CLIENT_SIDE_ID, useValue: 'test-client-side-id' }, { provide: CREATE_LD_CLIENT, useValue: factory },
    ] }).compileComponents();
    fixture = TestBed.createComponent(App); http = TestBed.inject(HttpTestingController); workspace = TestBed.inject(WorkspaceService);
    await TestBed.inject(Router).navigateByUrl('/'); await settle();
  });
  afterEach(() => { http.verify(); });

  it('uses one client and maps user, branch and both GSTINs; hides until both are selected', async () => {
    await login(); expect(button('Scan Invoice')).toBeUndefined();
    await select('#consignee', 'reg-consignee-a'); expect(button('Scan Invoice')).toBeUndefined();
    await select('#consigner', 'reg-consigner-a'); expect(button('Scan Invoice')).toBeTruthy();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(sdk.identify).toHaveBeenLastCalledWith({ kind: 'multi', user: { key: 'user-123' }, branch: { key: 'branch-a' }, gstin: { key: 'reg-consignee-a' }, consignerGstin: { key: 'reg-consigner-a' } }, { timeout: 5 });
    await select('[aria-label="Active branch"]', 'branch-b'); expect(button('Scan Invoice')).toBeUndefined();
    await select('[aria-label="Active branch"]', 'branch-a'); expect(button('Scan Invoice')).toBeTruthy();
    await select('#consignee', 'reg-consignee-b'); expect(button('Scan Invoice')).toBeUndefined();
  });
  it('shows approval only after a successful POST with the exact headers and registrations', async () => {
    await login(); await registrations(); button('Scan Invoice')!.click(); await settle();
    expect(fixture.nativeElement.textContent).not.toContain('Demo scan complete');
    const req = http.expectOne(r => r.url === '/ScanInvoice');
    expect(req.request.method).toBe('POST'); expect(req.request.body).toBeNull();
    expect(req.request.headers.get('userID')).toBe('user-123'); expect(req.request.headers.get('BranchID')).toBe('branch-a');
    expect(req.request.params.get('consigneeGstIN')).toBe('reg-consignee-a'); expect(req.request.params.get('consignerGstIN')).toBe('reg-consigner-a');
    expect(req.request.params.has('canUploadInvoice')).toBe(false);
    req.flush({ accepted: true, reason: { kind: 'RULE_MATCH' } }); await settle();
    expect(fixture.nativeElement.textContent).toContain('Server approved scan (RULE_MATCH)');
  });
  it.each([403, 503])('reports a server %s denial without completing the scan', async status => {
    await login(); await registrations(); button('Scan Invoice')!.click(); await settle();
    http.expectOne(r => r.url === '/ScanInvoice').flush({ accepted: false, reason: { kind: status === 403 ? 'FALLTHROUGH' : 'ERROR' } }, { status, statusText: 'Denied' }); await settle();
    expect(fixture.nativeElement.textContent).toContain('Server rejected scan'); expect(fixture.nativeElement.textContent).not.toContain('Demo scan complete');
  });
  it('handles network failure and treats a 200 accepted=false as a denial', async () => {
    await login(); await registrations(); button('Scan Invoice')!.click(); await settle();
    http.expectOne(r => r.url === '/ScanInvoice').error(new ProgressEvent('error')); await settle();
    expect(fixture.nativeElement.textContent).toContain('Could not validate scan');
    button('Scan Invoice')!.click(); await settle(); http.expectOne(r => r.url === '/ScanInvoice').flush({ accepted: false, reason: { kind: 'OFF' } }); await settle();
    expect(fixture.nativeElement.textContent).toContain('Server rejected scan (OFF)');
  });
  it('cancels an outstanding scan when the branch changes', async () => {
    await login(); await registrations(); button('Scan Invoice')!.click(); await settle();
    const req = http.expectOne(r => r.url === '/ScanInvoice');
    await select('[aria-label="Active branch"]', 'branch-b');
    expect(req.cancelled).toBe(true); expect(button('Scan Invoice')).toBeUndefined(); expect(fixture.nativeElement.textContent).not.toContain('Demo scan complete');
  });
  it('cancels an outstanding scan on sign-out and resets the SDK to anonymous', async () => {
    await login(); await registrations(); button('Scan Invoice')!.click(); await settle();
    const req = http.expectOne(r => r.url === '/ScanInvoice'); button('Sign out')!.click(); await settle();
    expect(req.cancelled).toBe(true); expect(fixture.nativeElement.querySelector('#staff')).toBeTruthy();
    expect(sdk.identify).toHaveBeenLastCalledWith({ kind: 'user', anonymous: true }, { timeout: 5 });
    expect(sessionStorage.getItem('invoice-desk-session')).toBeNull();
  });
  it('responds to streamed flag changes for both scan and Current Selection', async () => {
    await login(); await registrations(); expect(fixture.nativeElement.querySelector('.summary')).toBeNull();
    sdk.uploadOverride = false; sdk.summaryOverride = true; sdk.emit('change'); await settle();
    expect(button('Scan Invoice')).toBeUndefined(); expect(fixture.nativeElement.querySelector('.summary')).toBeTruthy();
    sdk.uploadOverride = true; sdk.summaryOverride = false; sdk.emit('change'); await settle();
    expect(button('Scan Invoice')).toBeTruthy(); expect(fixture.nativeElement.querySelector('.summary')).toBeNull();
  });
  it('keeps flags hidden while identify is pending and ignores obsolete context results', async () => {
    await login(); await registrations();
    let finish!: () => void;
    sdk.identify.mockImplementationOnce(context => new Promise(resolve => { finish = () => { sdk.context = context; resolve({ status: 'completed' }); }; }));
    workspace.setBranch('branch-b'); await settle(); expect(button('Scan Invoice')).toBeUndefined();
    workspace.setConsignee('reg-consignee-b'); workspace.setBranch('branch-a'); await settle();
    finish(); await settle(); await settle();
    expect(button('Scan Invoice')).toBeUndefined();
    expect(sdk.context).toMatchObject({ branch: { key: 'branch-a' }, gstin: { key: 'reg-consignee-b' } });
  });
  it('restricts branch options to the selected staff member and independently targets the summary', async () => {
    await login(); expect(workspace.availableBranches().map(b => b.key)).toEqual(['branch-a', 'branch-b']);
    workspace.setBranch('branch-c'); expect(workspace.selection()?.branch).toBe('branch-a');
    button('Sign out')!.click(); await settle(); await login('user-456');
    expect(workspace.availableBranches()).toHaveLength(3); expect(fixture.nativeElement.querySelector('.summary')).toBeTruthy();
  });
  it('fails closed when a flag is missing and disposes the shared SDK', async () => {
    await login(); await registrations(); sdk.errorKind = 'FLAG_NOT_FOUND'; sdk.emit('change'); await settle();
    expect(button('Scan Invoice')).toBeUndefined(); expect(fixture.nativeElement.textContent).toContain('Flag unavailable: FLAG_NOT_FOUND');
    TestBed.inject(LaunchDarklyService).ngOnDestroy(); expect(sdk.close).toHaveBeenCalledOnce(); expect(sdk.listeners.get('change')?.size).toBe(0);
  });
});

describe('SDK startup and restored workspace', () => {
  beforeEach(() => sessionStorage.clear());
  it('works without credentials and never constructs an SDK client', async () => {
    const factory = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: CLIENT_SIDE_ID, useValue: '' }, { provide: CREATE_LD_CLIENT, useValue: factory }] });
    const flags = TestBed.inject(LaunchDarklyService);
    TestBed.inject(WorkspaceService).signIn('user-123'); TestBed.tick();
    expect(flags.ready()).toBe(false); expect(flags.upload().value).toBe(false); expect(flags.status()).toContain('Set LAUNCHDARKLY_CLIENT_SIDE_ID'); expect(factory).not.toHaveBeenCalled();
  });
  it.each(['failed', 'timeout'] as const)('keeps actions closed when initialization returns %s', async status => {
    const sdk = new FakeClient(); sdk.waitForInitialization.mockResolvedValue({ status } as any);
    TestBed.configureTestingModule({ providers: [{ provide: CLIENT_SIDE_ID, useValue: 'test-id' }, { provide: CREATE_LD_CLIENT, useValue: () => sdk }] });
    const flags = TestBed.inject(LaunchDarklyService); TestBed.tick(); await Promise.resolve(); TestBed.tick();
    expect(flags.ready()).toBe(false); expect(flags.upload().value).toBe(false); expect(flags.status()).toContain('Unable to connect');
  });
  it('restores only an allowed branch and clears registration selections', () => {
    sessionStorage.setItem('invoice-desk-session', JSON.stringify({ userKey: 'user-123', branch: 'branch-c', consignee: 'reg-consignee-a', consigner: 'reg-consigner-a' }));
    TestBed.configureTestingModule({}); const workspace = TestBed.inject(WorkspaceService);
    expect(workspace.selection()).toMatchObject({ branch: 'branch-a', consignee: '', consigner: '' });
  });
});
