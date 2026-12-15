import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Option } from '../test-data';
// Independent from the branch selector: emit only this registration's new key.
@Component({ selector: 'app-registration-selector', imports: [FormsModule], template: `
  <label [for]="id()">{{ label() }}</label>
  <select [id]="id()" [ngModel]="value()" (ngModelChange)="changed.emit($event)">
    <option value="">{{ placeholder() }}</option>
    @for (option of options(); track option.key) { <option [value]="option.key">{{ option.name }} · {{ option.key }}</option> }
  </select>
` })
export class RegistrationSelectorComponent {
  readonly id = input.required<string>();
  readonly label = input.required<string>();
  readonly placeholder = input.required<string>();
  readonly options = input.required<Option[]>();
  readonly value = input('');
  readonly changed = output<string>();
}
