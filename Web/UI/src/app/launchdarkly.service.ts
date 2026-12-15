import { computed, effect, inject, Injectable, InjectionToken, OnDestroy, signal } from '@angular/core';
import { createClient, LDClient, LDContext, LDEvaluationDetailTyped } from '@launchdarkly/js-client-sdk';
import { environment } from '../environments/environment.generated';
import { WorkspaceService } from './workspace.service';

export const CLIENT_SIDE_ID = new InjectionToken('LaunchDarkly client-side ID', { providedIn: 'root', factory: () => environment.clientSideId });
// Injectable seam lets tests use a fake SDK without changing production behaviour.
export const CREATE_LD_CLIENT = new InjectionToken<typeof createClient>('Create LaunchDarkly client', { providedIn: 'root', factory: () => createClient });
interface Flags { signature: string; ready: boolean; status: string; upload: LDEvaluationDetailTyped<boolean>; showSelection: boolean }
const denied: LDEvaluationDetailTyped<boolean> = { value: false, variationIndex: null, reason: { kind: 'ERROR', errorKind: 'CLIENT_NOT_READY' } };

@Injectable({ providedIn: 'root' })
export class LaunchDarklyService implements OnDestroy {
  private readonly workspace = inject(WorkspaceService);
  private readonly id = inject(CLIENT_SIDE_ID);
  private readonly factory = inject(CREATE_LD_CLIENT);
  private client?: LDClient;
  private readonly initialized = signal(false);
  private revision = 0;
  private destroyed = false;
  private queue = Promise.resolve();
  private readonly state = signal<Flags>({ signature: '', ready: false, status: '', upload: denied, showSelection: false });
  // A selection change invalidates old flags synchronously, before identify finishes.
  readonly ready = computed(() => this.state().ready && this.state().signature === this.workspace.signature());
  readonly upload = computed(() => this.ready() ? this.state().upload : denied);
  readonly showSelection = computed(() => this.ready() && this.state().showSelection);
  readonly status = computed(() => !this.id ? 'Set LAUNCHDARKLY_CLIENT_SIDE_ID to connect' : this.ready() ? this.state().status : this.state().status || 'Checking availability…');
  private readonly changed = () => { if (this.ready()) this.readFlags(this.workspace.signature()); };
  private readonly becameReady = () => this.initialized.set(true);

  constructor() {
    if (this.id) {
      // Angular uses the ordinary browser SDK, shared once for the application.
      this.client = this.factory(this.id, this.workspace.context(), { withReasons: true });
      this.client.on('change', this.changed);
      this.client.on('ready', this.becameReady);
      void this.client.start();
      void this.client.waitForInitialization({ timeout: 5 }).then(result => {
        if (this.destroyed) return;
        if (result.status === 'complete') this.initialized.set(true);
        else this.state.update(state => ({ ...state, status: 'Unable to connect to LaunchDarkly' }));
      }).catch(() => this.connectionFailed());
    }
    effect(() => {
      const context = this.workspace.context();
      const initialized = this.initialized();
      const signature = JSON.stringify(context);
      const revision = ++this.revision;
      this.state.set({ signature, ready: false, status: 'Checking availability…', upload: denied, showSelection: false });
      if (initialized) {
        // Serialize identify calls and discard obsolete results. Fast branch/GSTIN
        // changes cannot publish flags for an earlier context onto the latest screen.
        this.queue = this.queue.then(() => this.identify(context, signature, revision));
      }
    });
  }
  private async identify(context: LDContext, signature: string, revision: number): Promise<void> {
    if (!this.client || this.destroyed || revision !== this.revision) return;
    try {
      const result = await this.client.identify(context, { timeout: 5 });
      if (this.destroyed || revision !== this.revision) return;
      if (result.status === 'completed') this.readFlags(signature);
      else this.connectionFailed();
    } catch { this.connectionFailed(); }
  }
  private readFlags(signature: string): void {
    if (!this.client || this.destroyed || signature !== this.workspace.signature()) return;
    const upload = this.client.boolVariationDetail('upload-invoice', false);
    this.state.set({ signature, ready: true, upload, showSelection: this.client.boolVariation('show-current-selection', false), status: upload.reason?.kind === 'ERROR' ? `Flag unavailable: ${upload.reason?.errorKind}` : 'Connected' });
  }
  private connectionFailed(): void {
    if (!this.destroyed) this.state.update(state => ({ ...state, ready: false, upload: denied, showSelection: false, status: 'Unable to connect to LaunchDarkly' }));
  }
  ngOnDestroy(): void {
    this.destroyed = true;
    ++this.revision;
    this.client?.off('change', this.changed);
    this.client?.off('ready', this.becameReady);
    this.client?.close();
  }
}
