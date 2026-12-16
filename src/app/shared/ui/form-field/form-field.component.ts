import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-form-field',
  templateUrl: './form-field.component.html',
  styleUrls: ['./form-field.component.css']
})
export class FormFieldComponent {
  /** Label text (uppercase rendered by CSS) */
  @Input() label = '';
  /** Must match the id of the projected control for the <label for="..."> */
  @Input() forId = '';
  @Input() required = false;
  /** Error message; when set, control gets .is-invalid via consumer */
  @Input() error = '';
  /** Optional hint shown below the control when there is no error */
  @Input() hint = '';
}