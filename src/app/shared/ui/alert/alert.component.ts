import { Component, EventEmitter, Input, Output } from '@angular/core';

export type AlertTone = 'success' | 'warning' | 'danger' | 'info';

@Component({
  selector: 'app-alert',
  templateUrl: './alert.component.html',
  styleUrls: ['./alert.component.css']
})
export class AlertComponent {
  @Input() tone: AlertTone = 'info';
  @Input() dismissible = false;
  @Output() dismissed = new EventEmitter<void>();

  onDismiss(): void {
    this.dismissed.emit();
  }
}