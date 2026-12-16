import { Component, Input } from '@angular/core';

export type BadgeTone =
  | 'primary' | 'secondary' | 'accent' | 'warm'
  | 'success' | 'warning' | 'danger' | 'muted';

@Component({
  selector: 'app-badge',
  template: `<span [attr.class]="'badge badge-' + tone"><ng-content></ng-content></span>`,
  styleUrls: ['./badge.component.css']
})
export class BadgeComponent {
  @Input() tone: BadgeTone = 'primary';
}