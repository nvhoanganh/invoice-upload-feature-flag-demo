import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { users } from '../test-data';
import { WorkspaceService } from '../workspace.service';
@Component({ selector: 'app-login', imports: [FormsModule], template: `
  <main class="login">
    <div class="brand">▦ <span>Invoice Desk</span></div>
    <section class="login-card">
      <span class="eyebrow">STAFF WORKSPACE</span>
      <h1>Your branch.<br>Your next delivery.</h1>
      <p>Select a demo staff member to get started.</p>
      <form (ngSubmit)="signIn()">
        <label for="staff">Staff member</label>
        <select id="staff" name="staff" [(ngModel)]="selectedUser">
          @for (user of users; track user.key) { <option [value]="user.key">{{ user.name }}</option> }
        </select>
        <button class="primary" type="submit">Continue <span>→</span></button>
      </form>
      <p class="small">Demo sign-in · predefined users</p>
    </section>
    <p class="login-footer">INVOICE OPERATIONS, SIMPLIFIED.</p>
  </main>
` })
export class LoginComponent {
  readonly users = users;
  selectedUser = users[0].key;
  private readonly workspace = inject(WorkspaceService);
  private readonly router = inject(Router);
  signIn(): void { this.workspace.signIn(this.selectedUser); void this.router.navigateByUrl('/home'); }
}
