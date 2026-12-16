import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';

export interface DashboardUser {
  name?: string;
  role?: string;
  photo_url?: string;
}

@Component({
  selector: 'app-dashboard-layout',
  templateUrl: './dashboard-layout.component.html',
  styleUrls: ['./dashboard-layout.component.css']
})
export class DashboardLayoutComponent {
  @Input() user: DashboardUser | null = null;
  @Input() isAuthenticated = false;

  @Output() logoutClick = new EventEmitter<void>();

  isMenuOpen = false;
  isNavVisible = true;

  private lastScrollTop = 0;
  private readonly scrollThreshold = 10;

  /** Build absolute URL for user avatar. Override via input if backend differs. */
  @Input() storageBaseUrl = 'https://your-api-domain.com/storage';

  getFullImageUrl(photoUrl?: string): string {
    if (!photoUrl) return '';
    if (photoUrl.startsWith('http')) return photoUrl;
    return `${this.storageBaseUrl}/${photoUrl}`;
  }

  toggleMenu(): void {
    this.isMenuOpen = !this.isMenuOpen;
  }

  closeMenu(): void {
    this.isMenuOpen = false;
  }

  onLogout(): void {
    this.isMenuOpen = false;
    this.isNavVisible = true;
    this.logoutClick.emit();
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    const current = window.pageYOffset || document.documentElement.scrollTop;
    if (Math.abs(current - this.lastScrollTop) <= this.scrollThreshold) return;
    this.isNavVisible = !(current > this.lastScrollTop && current > 70);
    this.lastScrollTop = current <= 0 ? 0 : current;
  }
}