import { Component, OnInit } from '@angular/core';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { AnnouncementService } from '../../services/announcement.service';
import { PostService } from '../../services/post.service';
import { forkJoin } from 'rxjs';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

@Component({
  selector: 'app-student-dashboard',
  templateUrl: './student-dashboard.component.html',
  styleUrls: ['./student-dashboard.component.css']
})
export class StudentDashboardComponent implements OnInit {
  upcomingClasses: any[] = [];
  allClasses: any[] = [];
  attendanceHistory: any[] = [];
  attendanceSummary = { totalClasses: 0, present: 0, absent: 0 };
  announcements: any[] = [];      // only registered announcements
  posts: any[] = [];
  loading = false;
  currentUser: any;
<<<<<<< HEAD
  historySearchTerm = '';
  historyStatusFilter = 'ALL';
  filteredAttendanceHistory: any[] = [];
  today: string|number|Date|null = new Date();
  upcomingPage = 1;
  pageSize = 6;
  academicYear: { start: string; end: string } = { start: '', end: '' };

=======
  historySearchTerm: string = '';
  historyStatusFilter: string = 'ALL';
  filteredAttendanceHistory: any[] = [];
  today: string | number | Date | null = new Date()
  upcomingPage = 1;
  pageSize = 6;;
  academicYear: { start: string; end: string } = { start: '', end: '' };
>>>>>>> origin/main
  constructor(
    private apiService: ApiService,
    private authService: AuthService,
    private announcementService: AnnouncementService,
    private postService: PostService,
    private sanitizer: DomSanitizer
  ) {
    this.currentUser = this.authService.currentUser;
  }

  ngOnInit() {
    this.loadStudentData();
    this.apiService.getAcademicYear().subscribe((range: any) => {
      this.academicYear = range;
      this.loadStudentData();
    });
  }

  loadStudentData() {
    this.loading = true;
    const studentId = this.currentUser?.student_data?.student_id;

    forkJoin({
      allClasses: this.apiService.getClasses(),
      upcoming: this.apiService.getUpcomingClasses(),
      attendance: studentId ? this.apiService.getStudentAttendance(studentId) : [],
      myAnnouncements: this.announcementService.getMyRegistrations(),
      posts: this.postService.getAll()
    }).subscribe({
      next: (results) => {
<<<<<<< HEAD
=======
        // Filter function
>>>>>>> origin/main
        const inRange = (dateStr: string) => {
          if (!this.academicYear.start || !this.academicYear.end) return true;
          const d = new Date(dateStr);
          return d >= new Date(this.academicYear.start) && d <= new Date(this.academicYear.end);
        };

        this.allClasses = (results.allClasses || []).filter((c: any) => inRange(c.class_date));
        this.upcomingClasses = (results.upcoming || []).filter((c: any) => inRange(c.class_date));

        this.attendanceHistory = results.attendance || [];
        this.filteredAttendanceHistory = [...this.attendanceHistory];
        this.announcements = results.myAnnouncements || [];
        this.posts = results.posts || [];
        this.calculateSummary();
        this.loading = false;
      },
      error: (err) => {
        console.error(err);
        this.loading = false;
      }
    });
  }

  calculateSummary() {
    this.attendanceSummary.totalClasses = this.allClasses.length;
    this.attendanceSummary.present = this.attendanceHistory.filter(r => r.is_present).length;
    this.attendanceSummary.absent = this.attendanceSummary.totalClasses - this.attendanceSummary.present;
  }

  applyHistoryFilters() {
    let result = this.attendanceHistory;

<<<<<<< HEAD
=======
    // Filter by search term
>>>>>>> origin/main
    if (this.historySearchTerm?.trim()) {
      const term = this.historySearchTerm.trim().toLowerCase();
      result = result.filter(record => {
        const className = this.getClassName(record.class_id).toLowerCase();
        return className.includes(term);
      });
    }

<<<<<<< HEAD
=======
    // Filter by status
>>>>>>> origin/main
    if (this.historyStatusFilter === 'PRESENT') {
      result = result.filter(record => record.is_present);
    } else if (this.historyStatusFilter === 'ABSENT') {
      result = result.filter(record => !record.is_present);
    }

    this.filteredAttendanceHistory = result;
<<<<<<< HEAD
    this.historyPage = 1;
=======
    this.historyPage = 1;  // back to first page
>>>>>>> origin/main
  }

  resetHistoryFilters() {
    this.historySearchTerm = '';
    this.historyStatusFilter = 'ALL';
    this.filteredAttendanceHistory = [...this.attendanceHistory];
    this.historyPage = 1;
  }

  getClassName(classId: number): string {
    const classItem = this.allClasses.find(c => c.id === classId);
    return classItem?.class_name || `Class #${classId}`;
  }

  formatTime(time: string): string {
    return time ? time.substring(0, 5) : '';
  }

<<<<<<< HEAD
=======
  // Registration is not normally needed in student dashboard because they are already registered,
  // but if you want to allow registration from here (e.g., for new events), you can keep it.
>>>>>>> origin/main
  registerForAnnouncement(id: number) {
    this.announcementService.register(id, {}).subscribe({
      next: () => {
        alert('Registered! Refresh to see it in your list.');
        this.loadStudentData();
      },
      error: (err) => alert('Error: ' + err.error?.error)
    });
  }
<<<<<<< HEAD

  /**
   * FIX: guard against undefined / null / empty URLs.
   * Returns null when the URL is absent so templates can *ngIf it away.
   */
  sanitizeUrl(url: string | null | undefined): SafeResourceUrl | null {
    if (!url || typeof url !== 'string' || url.trim() === '') {
      return null;
    }
=======
>>>>>>> origin/main

    let embedUrl = url;
    if (url.includes('youtube.com/watch?v=')) {
      const videoId = url.split('v=')[1].split('&')[0];
      embedUrl = `https://www.youtube.com/embed/${videoId}`;
    } else if (url.includes('youtu.be/')) {
      const videoId = url.split('youtu.be/')[1].split('?')[0];
      embedUrl = `https://www.youtube.com/embed/${videoId}`;
    }
    return this.sanitizer.bypassSecurityTrustResourceUrl(embedUrl);
  }
<<<<<<< HEAD
=======
  get totalUpcomingPages(): number {
    return Math.ceil(this.upcomingClasses.length / this.pageSize);
  }
  get paginatedUpcoming(): any[] {
    const start = (this.upcomingPage - 1) * this.pageSize;
    return this.upcomingClasses.slice(start, start + this.pageSize);
  }
  prevUpcomingPage() { if (this.upcomingPage > 1) this.upcomingPage--; }
  nextUpcomingPage() { if (this.upcomingPage < this.totalUpcomingPages) this.upcomingPage++; }

  // Pagination for History
  historyPage = 1;
  get totalHistoryPages(): number {
    return Math.ceil(this.filteredAttendanceHistory.length / this.pageSize);
  }
  get paginatedHistory(): any[] {
    const start = (this.historyPage - 1) * this.pageSize;
    return this.filteredAttendanceHistory.slice(start, start + this.pageSize);
  }
  prevHistoryPage() { if (this.historyPage > 1) this.historyPage--; }
  nextHistoryPage() { if (this.historyPage < this.totalHistoryPages) this.historyPage++; }
>>>>>>> origin/main

  get totalUpcomingPages(): number {
    return Math.ceil(this.upcomingClasses.length / this.pageSize);
  }
  get paginatedUpcoming(): any[] {
    const start = (this.upcomingPage - 1) * this.pageSize;
    return this.upcomingClasses.slice(start, start + this.pageSize);
  }
  prevUpcomingPage() { if (this.upcomingPage > 1) this.upcomingPage--; }
  nextUpcomingPage() { if (this.upcomingPage < this.totalUpcomingPages) this.upcomingPage++; }

  historyPage = 1;
  get totalHistoryPages(): number {
    return Math.ceil(this.filteredAttendanceHistory.length / this.pageSize);
  }
  get paginatedHistory(): any[] {
    const start = (this.historyPage - 1) * this.pageSize;
    return this.filteredAttendanceHistory.slice(start, start + this.pageSize);
  }
  prevHistoryPage() { if (this.historyPage > 1) this.historyPage--; }
  nextHistoryPage() { if (this.historyPage < this.totalHistoryPages) this.historyPage++; }
  trackByPostId(index: number, post: any): number | string {
  return post.id ?? index;
}
}