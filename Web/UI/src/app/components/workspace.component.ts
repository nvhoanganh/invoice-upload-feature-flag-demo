import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavigationBarComponent } from './navigation-bar.component';
@Component({ selector: 'app-workspace', imports: [NavigationBarComponent, RouterOutlet], template: `
  <div class="workspace"><app-navigation-bar /><main class="content"><router-outlet />
    <footer>Invoice Desk <span>Angular + server validation · synthetic data</span></footer>
  </main></div>
` })
export class WorkspaceComponent {}
