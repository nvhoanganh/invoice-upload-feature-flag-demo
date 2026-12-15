import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { catchError, map, of, throwError } from 'rxjs';
import type { Workspace } from './workspace.service';
export interface ScanResult { accepted: boolean; reason?: { kind: string }; error?: string }
@Injectable({ providedIn: 'root' })
export class ScanInvoiceService {
  private readonly http = inject(HttpClient);
  scan(selection: Workspace) {
    // No client eligibility Boolean is sent: Java independently re-evaluates the flag.
    return this.http.post<ScanResult>('/ScanInvoice', null, {
      headers: new HttpHeaders({ userID: selection.user.key, BranchID: selection.branch }),
      params: new HttpParams().set('consigneeGstIN', selection.consignee).set('consignerGstIN', selection.consigner),
    }).pipe(map(body => ({ ...body, accepted: body.accepted === true })), catchError((error: HttpErrorResponse) => {
      if ((error.status === 403 || error.status === 503) && error.error) return of({ ...error.error, accepted: false } as ScanResult);
      return throwError(() => error);
    }));
  }
}
