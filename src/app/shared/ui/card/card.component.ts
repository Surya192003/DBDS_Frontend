import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-card',
  templateUrl: './card.component.html',
  styleUrls: ['./card.component.css']
})
export class CardComponent {
  @Input() variant: 'default' | 'glass' | 'hover' = 'default';
  @Input() padding: 'none' | 'sm' | 'md' | 'lg' = 'md';
}