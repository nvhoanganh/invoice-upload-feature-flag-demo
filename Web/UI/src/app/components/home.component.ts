import { Component, computed, effect, inject, OnDestroy, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { WorkspaceService } from '../workspace.service';
import { LaunchDarklyService } from '../launchdarkly.service';
import { ScanInvoiceService } from '../scan-invoice.service';
import { branches, consignees, consigners, Option } from '../test-data';
import { RegistrationSelectorComponent } from './registration-selector.component';
@Component({ selector: 'app-home', imports: [RegistrationSelectorComponent], template: `
  @if (workspace.selection(); as selection) {
    <div class="breadcrumb">Workspace <span>/</span> Invoice capture</div>
    <div class="page-heading">
      <div><span class="eyebrow">DAILY OPERATIONS</span><h1>Invoice capture</h1><p>Select both GSTINs to see available actions.</p></div>
      <span class="badge">● {{ name(branches, selection.branch) }}</span>
    </div>
    <div class="grid" [class.without-summary]="!flags.showSelection()">
      <section class="card">
        <div class="card-title"><span class="step">01</span><div><h2>Shipment details</h2><p>Choose the consigner and consignee registrations.</p></div></div>
        <app-registration-selector label="Consigner GSTIN"
          [id]="'consigner'" placeholder="Select a consigner" [options]="consigners" [value]="selection.consigner" (changed)="workspace.setConsigner($event)" />
        <app-registration-selector label="Consignee GSTIN" [id]="'consignee'" placeholder="Select a consignee"
          [options]="consignees" [value]="selection.consignee" (changed)="workspace.setConsignee($event)" />
        <p class="hint">Synthetic registration keys for demonstration.</p>
        <div class="actions">
          <div><h3>Capture an invoice</h3><p>{{ availability() }}</p></div>
          @if (allowed()) { <button class="primary" [disabled]="checking()" (click)="scan()">{{ checking() ? 'Validating…' : '▣ Scan Invoice' }}</button> }
        </div>
        @if (message()) { <p class="success" role="status">{{ message() }}</p> }
        <div class="connection" role="status"><span class="dot" [class.online]="flags.ready() && flags.status() === 'Connected'"></span>{{ flags.status() }}</div>
      </section>
      @if (flags.showSelection()) {
        <aside class="card summary"><span class="eyebrow">CURRENT SELECTION</span><h2>Ready for your next step</h2>
          <dl><dt>Staff</dt><dd>{{ selection.user.name }}</dd><dt>Branch</dt><dd>{{ name(branches, selection.branch) }}</dd>
            <dt>Consigner</dt><dd>{{ name(consigners, selection.consigner) }}</dd><dt>Consignee</dt><dd>{{ name(consignees, selection.consignee) }}</dd></dl>
        </aside>
      }
    </div>
  }
` })
export class HomeComponent implements OnDestroy {
  readonly workspace = inject(WorkspaceService);
  readonly flags = inject(LaunchDarklyService);
  private readonly api = inject(ScanInvoiceService);
  readonly branches = branches;
  readonly consignees = consignees;
  readonly consigners = consigners;
  readonly checking = signal(false);
  readonly message = signal('');
  readonly allowed = computed(() => {
    const value = this.workspace.selection();
    return Boolean(value?.consignee && value.consigner && this.flags.ready() && this.flags.upload().value);
  });
  readonly availability = computed(() => {
    const value = this.workspace.selection();
    return !value?.consignee || !value.consigner ? 'Select both GSTINs to continue.' : this.allowed()
      ? 'Invoice scanning is available for your selection.' : 'Invoice scanning is unavailable for this selection.';
  });
  private request?: Subscription;
  constructor() {
    effect(() => {
      this.workspace.signature();
      // Unsubscribe aborts HttpClient's request. An obsolete response must not be
      // shown after a branch/GSTIN change or sign-out.
      this.cancel();
      this.message.set('');
    });
  }
  name(options: Option[], key: string): string { return options.find(item => item.key === key)?.name || 'Not selected'; }
  scan(): void {
    const selection = this.workspace.selection();
    if (!selection || !this.allowed() || this.checking()) return;
    const signature = this.workspace.signature();
    this.checking.set(true);
    this.message.set('');
    this.request = this.api.scan(selection).subscribe({
      next: result => {
        if (signature !== this.workspace.signature()) return;
        this.checking.set(false);
        this.message.set(result.accepted ? `Server approved scan (${result.reason?.kind}). Demo scan complete.`
          : `Server rejected scan (${result.reason?.kind || result.error}).`);
      },
      error: () => {
        if (signature !== this.workspace.signature()) return;
        this.checking.set(false);
        this.message.set('Could not validate scan. Check that the backend is running.');
      },
    });
  }
  private cancel(): void { this.request?.unsubscribe(); this.request = undefined; this.checking.set(false); }
  ngOnDestroy(): void { this.cancel(); }
}
