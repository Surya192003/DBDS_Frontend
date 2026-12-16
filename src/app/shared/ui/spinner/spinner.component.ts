import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-spinner',
  template: `<span class="spinner" [class.spinner--sm]="size === 'sm'"
                   [attr.aria-label]="label" role="status"></span>`,
  styleUrls: ['./spinner.component.css']
})
export class SpinnerComponent {
  @Input() size: 'sm' | 'md' = 'md';
  @Input() label = 'Loading…';
}