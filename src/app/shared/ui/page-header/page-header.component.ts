import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  templateUrl: './page-header.component.html',
  styleUrls: ['./page-header.component.css']
})
export class PageHeaderComponent {
  @Input() title = '';
  /** bootstrap-icons class, e.g. 'bi-people' */
  @Input() icon = '';
  /** Optional description line below the title */
  @Input() description = '';
  /** Show the horizontal divider (default true) */
  @Input() divider = true;
}