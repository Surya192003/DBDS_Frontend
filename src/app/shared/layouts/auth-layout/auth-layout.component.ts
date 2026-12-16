import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-auth-layout',
  templateUrl: './auth-layout.component.html',
  styleUrls: ['./auth-layout.component.css']
})
export class AuthLayoutComponent {
  /** Card heading, e.g. "USER_AUTHENTICATION" */
  @Input() title = '';
  /** Sub-heading under the title */
  @Input() subtitle = '';
  /** Optional: max-width of the card in px (default 440) */
  @Input() cardWidth = 440;
}