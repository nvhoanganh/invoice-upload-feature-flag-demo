import { computed, Injectable, signal } from '@angular/core';
import type { LDContext } from '@launchdarkly/js-client-sdk';
import { branches, consignees, consigners, Staff, users } from './test-data';

export interface Workspace { user: Staff; branch: string; consignee: string; consigner: string }
const storageKey = 'invoice-desk-session';
function defaultBranch(user: Staff): string { return user.branchKeys[0]; }
function restore(): Workspace | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    const user = users.find(item => item.key === saved?.userKey);
    if (user) return { user, branch: user.branchKeys.includes(saved.branch) ? saved.branch : defaultBranch(user), consignee: '', consigner: '' };
  } catch { /* Demo login must work even when browser storage is blocked. */ }
  return null;
}

@Injectable({ providedIn: 'root' })
export class WorkspaceService {
  private readonly state = signal<Workspace | null>(restore());
  readonly selection = this.state.asReadonly();
  readonly availableBranches = computed(() => branches.filter(b => this.state()?.user.branchKeys.includes(b.key)));
  // One shared multi-context; each selector updates only its own context kind.
  readonly context = computed<LDContext>((): LDContext => {
    const value = this.state();
    if (!value) return { kind: 'user', anonymous: true };
    return {
      kind: 'multi', user: { key: value.user.key }, branch: { key: value.branch },
      ...(value.consignee ? { gstin: { key: value.consignee } } : {}),
      ...(value.consigner ? { consignerGstin: { key: value.consigner } } : {}),
    };
  });
  readonly signature = computed(() => JSON.stringify(this.context()));

  signIn(key: string): void {
    const user = users.find(item => item.key === key);
    if (user) this.update({ user, branch: defaultBranch(user), consignee: '', consigner: '' });
  }
  signOut(): void { this.update(null); }
  setBranch(branch: string): void {
    const value = this.state();
    if (value?.user.branchKeys.includes(branch)) this.update({ ...value, branch });
  }
  setConsignee(consignee: string): void {
    const value = this.state();
    if (value && (!consignee || consignees.some(c => c.key === consignee))) this.update({ ...value, consignee });
  }
  setConsigner(consigner: string): void {
    const value = this.state();
    if (value && (!consigner || consigners.some(c => c.key === consigner))) this.update({ ...value, consigner });
  }
  private update(value: Workspace | null): void {
    this.state.set(value);
    try {
      if (value) sessionStorage.setItem(storageKey, JSON.stringify({ userKey: value.user.key, branch: value.branch }));
      else sessionStorage.removeItem(storageKey);
    } catch { /* Storage is only a convenience, not authentication. */ }
  }
}
