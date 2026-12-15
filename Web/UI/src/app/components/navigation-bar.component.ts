import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { WorkspaceService } from '../workspace.service';
@Component({ selector: 'app-navigation-bar', imports: [FormsModule], template: `
  @if (workspace.selection(); as selection) {
    <header>
      <div class="brand">▦ <span>Invoice Desk</span></div>
      <label class="branch-label">Active branch
        <select aria-label="Active branch" [ngModel]="selection.branch" (ngModelChange)="workspace.setBranch($event)">
          @for (branch of workspace.availableBranches(); track branch.key) { <option [value]="branch.key">{{ branch.name }}</option> }
        </select>
      </label>
      <div class="account">
        <span class="avatar">{{ initials(selection.user.name) }}</span>
        <div><strong>{{ selection.user.name }}</strong><small>{{ selection.user.role }}</small></div>
        <button class="text-button" (click)="signOut()">Sign out</button>
      </div>
    </header>
  }
` })
export class NavigationBarComponent {
  readonly workspace = inject(WorkspaceService);
  private readonly router = inject(Router);
  initials(name: string): string { return name.split(' ').map(part => part[0]).join(''); }
  signOut(): void { this.workspace.signOut(); void this.router.navigateByUrl('/'); }
}
