import { Component, Input } from '@angular/core';

export type StatTone = 'primary' | 'success' | 'info' | 'warning' | 'danger' | 'accent';

@Component({
  selector: 'app-stat-card',
  templateUrl: './stat-card.component.html',
  styleUrls: ['./stat-card.component.css']
})
export class StatCardComponent {
  @Input() label = '';
  @Input() value: string | number = '';
  /** bootstrap-icons class */
  @Input() icon = '';
  @Input() tone: StatTone = 'primary';
}