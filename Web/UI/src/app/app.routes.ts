import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { WorkspaceService } from './workspace.service';
import { LoginComponent } from './components/login.component';
import { WorkspaceComponent } from './components/workspace.component';
import { HomeComponent } from './components/home.component';
// These guards protect demo navigation, not a production authentication boundary.
const signedIn: CanActivateFn = () => inject(WorkspaceService).selection() ? true : inject(Router).parseUrl('/');
const signedOut: CanActivateFn = () => inject(WorkspaceService).selection() ? inject(Router).parseUrl('/home') : true;
export const routes: Routes = [
  { path: '', pathMatch: 'full', component: LoginComponent, canActivate: [signedOut] },
  { path: '', component: WorkspaceComponent, canActivate: [signedIn], children: [{ path: 'home', component: HomeComponent }] },
  { path: '**', redirectTo: '' },
];
