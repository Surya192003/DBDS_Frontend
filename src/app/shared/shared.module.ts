import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

import { AuthLayoutComponent } from './layouts/auth-layout/auth-layout.component';
import { DashboardLayoutComponent } from './layouts/dashboard-layout/dashboard-layout.component';

import { CardComponent } from './ui/card/card.component';
import { BadgeComponent } from './ui/badge/badge.component';
import { AlertComponent } from './ui/alert/alert.component';
import { SpinnerComponent } from './ui/spinner/spinner.component';
import { EmptyStateComponent } from './ui/empty-state/empty-state.component';
import { FormFieldComponent } from './ui/form-field/form-field.component';
import { ModalComponent } from './ui/modal/modal.component';
import { PageHeaderComponent } from './ui/page-header/page-header.component';
import { StatCardComponent } from './ui/stat-card/stat-card.component';

const UI_COMPONENTS = [
  AuthLayoutComponent,
  DashboardLayoutComponent,
  CardComponent,
  BadgeComponent,
  AlertComponent,
  SpinnerComponent,
  EmptyStateComponent,
  FormFieldComponent,
  ModalComponent,
  PageHeaderComponent,
  StatCardComponent
];

@NgModule({
  declarations: [...UI_COMPONENTS],
  imports: [CommonModule, RouterModule],
  exports: [CommonModule, RouterModule, ...UI_COMPONENTS]
})
export class SharedModule {}