import { Component, OnInit } from '@angular/core';
import { ApiService } from '../../services/api.service';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ModalService } from '../../services/modal.service';
import { AuthService } from 'src/app/services/auth.service';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { AnnouncementService } from '../../services/announcement.service';
import { PostService } from '../../services/post.service';
import { trigger, transition, style, animate, query, stagger } from '@angular/animations';

export const dashboardAnimations = [
  trigger('fadeIn', [
    transition(':enter', [
      style({ opacity: 0 }),
      animate('600ms ease-out', style({ opacity: 1 }))
    ])
  ]),
  trigger('slideUp', [
    transition(':enter', [
      style({ transform: 'translateY(20px)', opacity: 0 }),
      animate('500ms cubic-bezier(0.2, 0.9, 0.4, 1)',
        style({ transform: 'translateY(0)', opacity: 1 }))
    ])
  ]),
  trigger('fadeInUp', [
    transition(':enter', [
      style({ transform: 'translateY(12px)', opacity: 0 }),
      animate('400ms ease-out',
        style({ transform: 'translateY(0)', opacity: 1 }))
    ])
  ]),
  trigger('staggerList', [
    transition('* => *', [
      query(':enter', [
        style({ opacity: 0, transform: 'translateY(12px)' }),
        stagger('70ms', [
          animate('350ms ease-out',
            style({ opacity: 1, transform: 'translateY(0)' }))
        ])
      ], { optional: true })
    ])
  ])
];

// ---- Add these constants at top of file ----
export const CLASS_CATEGORIES = [
  { value: 'KIDS', label: 'Kids (Ages 4–7)' },
  { value: 'TEENS', label: 'Teens (Ages 8–12)' },
  { value: 'ADULTS', label: 'Adults (Ages 13+)' }
] as const;

export type ClassCategory = 'KIDS' | 'TEENS' | 'ADULTS';
export type ContentStatus = 'DRAFT' | 'PUBLISHED' | 'HIDDEN';

@Component({
  selector: 'app-admin-dashboard',
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.css'],
  animations: [dashboardAnimations]
})
export class AdminDashboardComponent implements OnInit {
  users: any[] = [];
  classes: any[] = [];
  payments: any[] = [];
  studentStats: any[] = [];
  activeInstructors: any[] = [];
  filteredUsers: any[] = [];
  filteredStudentStats: any[] = [];
  instructorStats: any[] = [];
  groups: any[] = [];
  loadingGroups = false;
  currentUser: any = null;
  announcements: any[] = [];
  posts: any[] = [];

  instructorFilter = '';
  groupFilter = '';
  filteredClasses: any[] = [];

  // Modal flags and forms
  // showAnnouncementModal = false;
  // showPostModal = false;
  announcementForm: FormGroup | undefined;
  postForm: FormGroup | undefined;
  editingAnnouncementId: number | null = null;
  editingPostId: number | null = null;
  selectedFile: File | null = null;

  academicYear = { start: '', end: '' };


  selectedMonth: string = new Date().toISOString().slice(0, 7);
  selectedInstructor: any = null;
  userSearchTerm = '';
  studentSearchTerm = '';

  creatingClass = false;
  loadingClasses = false;
  loadingPayments = false;
  calculatingPayments = false;

  selectedAnnouncement: any = null;
  registrations: any[] = [];

  errorMessage = '';
  successMessage = '';
  markingAttendance = false;
  activeStudents: any[] = [];
  assigningStudent = false;
  selectedStudent: any = null;
  selectedClass: any = null;
  loadingStudents = false;
  pageSize = 6;
  classPage = 1;



  today: string = new Date().toISOString().split('T')[0];

  classForm: FormGroup;
  payRateForm: FormGroup;
  loading: any;

  readonly classCategories = CLASS_CATEGORIES;

  constructor(
    private apiService: ApiService,
    private authService: AuthService,
    private fb: FormBuilder,
    public modalService: ModalService,
    private announcementService: AnnouncementService,
    private postService: PostService,
    private sanitizer: DomSanitizer
  ) {
    // Initialize forms
    this.classForm = this.fb.group({
      class_name: ['', Validators.required],
      class_category: ['ADULTS', Validators.required],   // NEW
      class_date: ['', Validators.required],
      class_time: ['', Validators.required],
      instructor_id: [''],
      group_id: ['', Validators.required]
    });
    this.currentUser = this.authService.currentUser;
    this.payRateForm = this.fb.group({
      payRate: [0, [Validators.required, Validators.min(0)]]
    });
    this.announcementForm = this.fb.group({
      title: ['', Validators.required],
      description: ['', Validators.required],
      category: ['EVENTS', Validators.required],
      media_type: ['IMAGE', Validators.required],
      media_url: [''],
      registration_enabled: [false],
      registration_type: ['FREE'],
      price: [0],
      event_date: [''],
      event_start_time: [''],
      status: ['PUBLISHED']    // NEW: DRAFT | PUBLISHED | HIDDEN
    });
    this.postForm = this.fb.group({
      title: [''],
      description: [''],
      video_url: ['', Validators.required],
      thumbnail_url: [''],
      status: ['PUBLISHED']    // NEW: DRAFT | PUBLISHED | HIDDEN
    });
  }

  ngOnInit() {
    this.loadAllData();
    this.loadActiveStudents();
    this.loadGroups(); // Add this
    this.loadAnnouncements();
    this.loadPosts();

  }

  loadGroups() {
    this.loadingGroups = true;
    this.apiService.getGroups().subscribe({
      next: (data: any) => {
        this.groups = data;
        this.loadingGroups = false;
      },
      error: (error) => {
        console.error('Error loading groups:', error);
        this.loadingGroups = false;
      }
    });
  }


  loadAllData() {
    this.loadUsers();
    this.loadClasses();
    this.loadPayments();
    this.loadStudentStats();
    this.loadInstructorStats();
    this.loadActiveInstructors();
  }

  sanitizeUrl(url: string): SafeResourceUrl {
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
  loadUsers() {
    this.apiService.getUsers().subscribe({
      next: (data: any) => {
        this.users = data;
        this.filteredUsers = [...data];
      },
      error: (error) => {
        console.error('Error loading users:', error);
        this.errorMessage = 'Failed to load users: ' + error.message;
      }
    });
  }

  viewRegistrations(ann: any) {
    this.selectedAnnouncement = ann;
    this.announcementService.getRegistrations(ann.id).subscribe(regs => {
      this.registrations = regs;
      this.modalService.openModal('registrationsModal');
    });
  }

  closeRegistrationsModal() {
    this.modalService.closeModal('registrationsModal');
  }

  markRegistrationPaid(regId: number) {
    this.announcementService.markRegistrationPaid(regId).subscribe(() => {
      this.viewRegistrations(this.selectedAnnouncement);   // refresh the list
    });
  }

  get draftAnnouncementsCount(): number {
    return this.announcements.filter(a => a.status === 'DRAFT').length;
  }

  get hiddenAnnouncementsCount(): number {
    return this.announcements.filter(a => a.status === 'HIDDEN').length;
  }

  get draftPostsCount(): number {
    return this.posts.filter(p => p.status === 'DRAFT').length;
  }

  get hiddenPostsCount(): number {
    return this.posts.filter(p => p.status === 'HIDDEN').length;
  }

  loadClasses() {
    this.loadingClasses = true;
    this.apiService.getAllClassesForAdmin().subscribe({
      next: (data: any) => {
        this.classes = data;
        this.filteredClasses = [...this.classes];
        this.loadingClasses = false;
      },
      error: (error) => {
        console.error('Error loading classes:', error);
        this.errorMessage = 'Failed to load classes: ' + error.message;
        this.loadingClasses = false;
      }
    });
  }

  // Update the loadActiveInstructors method
  loadActiveInstructors() {
    this.apiService.getUsers().subscribe({
      next: (data: any) => {

        // Filter instructors
        const instructors = data.filter((user: any) =>
          user.role === 'INSTRUCTOR' && user.is_active
        );

        // For instructors without instructor_id, we need to create the record
        const instructorsNeedingFix = instructors.filter((instructor: any) =>
          !instructor.instructor_id
        );

        if (instructorsNeedingFix.length > 0) {
          console.warn('Found instructors without instructor records:', instructorsNeedingFix);
          instructorsNeedingFix.forEach((instructor: any) => {
          });
        }

        // Only show instructors with instructor_id
        this.activeInstructors = instructors
          .filter((instructor: any) => instructor.instructor_id)
          .map((instructor: any) => ({
            instructor_id: instructor.instructor_id,
            user_id: instructor.id,
            name: instructor.name,
            email: instructor.email,
            pay_per_class: instructor.pay_per_class || 30
          }));
        if (this.activeInstructors.length === 0 && instructors.length > 0) {
          this.errorMessage = 'Instructors found but missing instructor records. Please fix database.';
        }
      },
      error: (error) => {
        console.error('Error loading instructors:', error);
        this.activeInstructors = [];
      }
    });
  }
  loadPayments() {
    this.loadingPayments = true;
    this.apiService.getMonthlyPayments(this.selectedMonth).subscribe({
      next: (data: any) => {
        this.payments = data;
        this.loadingPayments = false;
      },
      error: (error) => {
        console.error('Error loading payments:', error);
        this.loadingPayments = false;
      }
    });
  }

  loadStudentStats() {
    this.apiService.getStudentStats().subscribe({
      next: (data: any) => {
        this.studentStats = data;
        this.filteredStudentStats = [...data];
      },
      error: (error) => {
        console.error('Error loading student stats:', error);
      }
    });
  }

  loadSettings() {
    this.apiService.getSettings().subscribe((settings: any) => {
      this.academicYear.start = settings.academic_year_start || '';
      this.academicYear.end = settings.academic_year_end || '';
    });
  }

  saveAcademicYear() {
    this.apiService.updateSettings({
      academic_year_start: this.academicYear.start,
      academic_year_end: this.academicYear.end
    }).subscribe(() => {
      alert('Academic year updated!');
    });
  }


  loadInstructorStats() {
    this.apiService.getInstructorTagSummary().subscribe({
      next: (data: any) => {
        this.instructorStats = data;
      },
      error: (error) => {
        console.error('Error loading instructor tag summary:', error);
        this.instructorStats = [];
      }
    });
  }

  // Modal Methods
  openCreateClassModal() {
    this.classForm.reset({
      class_name: '',
      class_category: 'ADULTS',
      class_date: '',
      class_time: '',
      instructor_id: '',
      group_id: ''
    });
    this.modalService.openModal('createClassModal');
  }

  closeCreateClassModal() {
    this.modalService.closeModal('createClassModal');
  }

  openPayRateModal(user: any) {
    this.selectedInstructor = user;
    this.payRateForm.patchValue({ payRate: user.pay_per_class || 30 });
    this.modalService.openModal('payRateModal');
  }

  closePayRateModal() {
    this.modalService.closeModal('payRateModal');
  }

  // Form Methods
  setFormDisabled(isDisabled: boolean) {
    if (isDisabled) {
      this.classForm.disable();
    } else {
      this.classForm.enable();
    }
  }

  // Class Management
  createClass() {
    if (this.classForm.valid) {
      this.creatingClass = true;
      this.setFormDisabled(true);

      const classData = this.classForm.value;

      this.apiService.createClass(classData).subscribe({
        next: (response: any) => {
          this.creatingClass = false;
          this.setFormDisabled(false);
          this.classForm.reset();
          this.loadClasses();
          this.closeCreateClassModal();
          this.successMessage = 'Class created successfully!';
          setTimeout(() => this.successMessage = '', 1000);
          this.loadingClasses = false;
        },
        error: (error) => {
          this.creatingClass = false;
          this.setFormDisabled(false);
          console.error('Error creating class:', error);
          this.errorMessage = 'Failed to create class: ' + error.message;
          setTimeout(() => this.errorMessage = '', 5000);
        }
      });
    }
  }

  deleteClass(classId: number) {
    if (confirm('Are you sure you want to delete this class?\n\nThis will also delete all attendance records.')) {
      this.apiService.deleteClass(classId).subscribe({
        next: () => {
          this.loadClasses();
          this.successMessage = 'Class deleted successfully!';
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          console.error('Error deleting class:', error);
          this.errorMessage = 'Failed to delete class: ' + error.message;
          setTimeout(() => this.errorMessage = '', 5000);
        }
      });
    }
  }

  get uniqueInstructors(): string[] {
    const names = this.classes
      .map(c => c.instructor_name)
      .filter((name, i, arr) => name && arr.indexOf(name) === i);
    return names.sort();
  }

  get uniqueGroups(): string[] {
    const groups = this.classes
      .map(c => c.group_name)
      .filter((name, i, arr) => name && arr.indexOf(name) === i);
    return groups.sort();
  }

  applyClassFilters() {
    let result = this.classes;
    if (this.instructorFilter) {
      result = result.filter(c => c.instructor_name === this.instructorFilter);
    }
    if (this.groupFilter) {
      result = result.filter(c => c.group_name === this.groupFilter);
    }
    this.filteredClasses = result;
    this.classPage = 1;
  }

  resetClassFilters() {
    this.instructorFilter = '';
    this.groupFilter = '';
    this.filteredClasses = [...this.classes];
  }


  // User Management
  toggleUserStatus(userId: number) {
    this.apiService.toggleUserStatus(userId).subscribe({
      next: () => {
        this.loadUsers();
        this.successMessage = 'User status updated!';
        setTimeout(() => this.successMessage = '', 3000);
      },
      error: (error) => {
        console.error('Error toggling user status:', error);
        this.errorMessage = 'Failed to update user status: ' + error.message;
        setTimeout(() => this.errorMessage = '', 5000);
      }
    });
  }

  updatePayRate() {
    if (this.payRateForm.valid && this.selectedInstructor) {
      const payRate = this.payRateForm.get('payRate')?.value;
      this.apiService.updatePayRate(this.selectedInstructor.instructor_id, payRate).subscribe({
        next: () => {
          this.loadUsers();
          this.closePayRateModal();
          this.successMessage = 'Pay rate updated successfully!';
          setTimeout(() => this.successMessage = '', 3000);
        },
        error: (error) => {
          console.error('Error updating pay rate:', error);
          this.errorMessage = 'Failed to update pay rate: ' + error.message;
          setTimeout(() => this.errorMessage = '', 5000);
        }
      });
    }
  }

  // Payment Management
  calculatePayments() {
    this.calculatingPayments = true;
    this.apiService.calculateMonthlyPayments(this.selectedMonth).subscribe({
      next: () => {
        this.calculatingPayments = false;
        this.loadPayments();
        this.successMessage = 'Payments calculated successfully!';
        setTimeout(() => this.successMessage = '', 3000);
      },
      error: (error) => {
        this.calculatingPayments = false;
        console.error('Error calculating payments:', error);
        this.errorMessage = 'Failed to calculate payments: ' + error.message;
        setTimeout(() => this.errorMessage = '', 5000);
      }
    });
  }

  markAsPaid(paymentId: number) {
    this.apiService.markPaymentAsPaid(paymentId).subscribe({
      next: () => {
        this.loadPayments();
        this.successMessage = 'Payment marked as paid!';
        setTimeout(() => this.successMessage = '', 3000);
      },
      error: (error) => {
        console.error('Error marking payment as paid:', error);
        this.errorMessage = 'Failed to mark payment as paid: ' + error.message;
        setTimeout(() => this.errorMessage = '', 5000);
      }
    });
  }

  // Search and Filter Methods
  filterUsers() {
    if (!this.userSearchTerm) {
      this.filteredUsers = [...this.users];
      this.userPage = 1;
      return;
    }

    const term = this.userSearchTerm.toLowerCase();
    this.filteredUsers = this.users.filter(user =>
      user.name?.toLowerCase().includes(term) ||
      user.email?.toLowerCase().includes(term) ||
      user.role?.toLowerCase().includes(term)
    );
  }

  filterStudents() {
    if (!this.studentSearchTerm) {
      this.filteredStudentStats = [...this.studentStats];
      this.studentPage = 1;
      return;
    }

    const term = this.studentSearchTerm.toLowerCase();
    this.filteredStudentStats = this.studentStats.filter(stat =>
      stat.student_name?.toLowerCase().includes(term) ||
      stat.email?.toLowerCase().includes(term)
    );
  }

  // Utility Methods
  getAttendancePercentage(stat: any): number {
    if (!stat.total_classes || stat.total_classes === 0) return 0;
    return Math.round((stat.attended_classes / stat.total_classes) * 100);
  }

  getTotalPayments(): number {
    return this.payments.reduce((total, payment) => total + (payment.total_amount || 0), 0);
  }

  getTotalClasses(): number {
    return this.filteredStudentStats.reduce((total, stat) => total + (stat.total_classes || 0), 0);
  }

  getTotalAttended(): number {
    return this.filteredStudentStats.reduce((total, stat) => total + (stat.attended_classes || 0), 0);
  }

  getTotalMissed(): number {
    return this.filteredStudentStats.reduce((total, stat) => total + (stat.total_classes - stat.attended_classes), 0);
  }
  getMissedClasses(stat: any): number {
    return (stat.total_classes || 0) - (stat.attended_classes || 0);
  }


  loadAnnouncements() {
    this.announcementService.getAll().subscribe(data => this.announcements = data);
  }
  loadPosts() {
    this.postService.getAll().subscribe(data => {
      this.posts = data.map((post: any) => ({
        ...post,
        safeVideoUrl: this.sanitizeUrl(post.video_url)
      }));
    });
  }
  trackById(index: number, item: any): number {
    return item.id;
  }
  openAnnouncementModal(announcement?: any) {
    if (announcement) {
      this.editingAnnouncementId = announcement.id;
      this.announcementForm?.patchValue(announcement);
    } else {
      this.editingAnnouncementId = null;
      this.announcementForm?.reset({
        title: '',
        description: '',
        category: 'EVENTS',
        media_type: 'IMAGE',
        media_url: '',
        registration_enabled: false,
        registration_type: 'FREE',
        price: 0,
        event_date: '',
        event_start_time: '',
        status: 'PUBLISHED'
      });
    }
    this.selectedFile = null;
    this.modalService.openModal('announcementModal');
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) this.selectedFile = input.files[0];
  }

  saveAnnouncement() {
    if (!this.announcementForm || this.announcementForm.invalid) return;
    const formData = new FormData();
    Object.keys(this.announcementForm.value).forEach(key => {
      const val = this.announcementForm?.value[key];
      if (val !== undefined && val !== null) formData.append(key, val);
    });
    if (this.selectedFile) formData.append('image', this.selectedFile);

    const request = this.editingAnnouncementId
      ? this.announcementService.update(this.editingAnnouncementId, formData)
      : this.announcementService.create(formData);
    request.subscribe({
      next: () => {
        this.loadAnnouncements();
        this.modalService.closeModal('announcementModal');   // ✅ close properly
        alert('Announcement saved');
      },
      error: (err) => alert('Error: ' + err.error?.error)
    });
  }

  deleteAnnouncement(id: number) {
    if (confirm('Delete this announcement?')) {
      this.announcementService.delete(id).subscribe(() => this.loadAnnouncements());
    }
  }

  // viewRegistrations(ann: any) {
  //   this.announcementService.getRegistrations(ann.id).subscribe(regs => {
  //     alert(regs.map(r => `${r.name} (${r.role})`).join('\n') || 'No registrations');
  //   });
  // }

  // ------------------------------
  // Posts CRUD
  // ------------------------------
  openPostModal(post?: any) {
    if (post) {
      this.editingPostId = post.id;
      this.postForm?.patchValue(post);
    } else {
      this.editingPostId = null;
      this.postForm?.reset({
        title: '',
        description: '',
        video_url: '',
        thumbnail_url: '',
        status: 'PUBLISHED'
      });
    }
    this.modalService.openModal('postModal');
  }
  savePost() {
    if (!this.postForm || this.postForm.invalid) return;
    const formValue = this.postForm.value;
    const request = this.editingPostId
      ? this.postService.update(this.editingPostId, formValue)
      : this.postService.create(formValue);
    request.subscribe({
      next: () => {
        this.loadPosts();
        this.modalService.closeModal('postModal');    // ✅ close properly
        alert('Post saved');
      },
      error: (err) => alert('Error: ' + err.error?.error)
    });
  }

  deletePost(id: number) {
    if (confirm('Delete this post?')) {
      this.postService.delete(id).subscribe(() => this.loadPosts());
    }
  }


  getOverallAttendancePercentage(): number {
    const total = this.getTotalClasses();
    const attended = this.getTotalAttended();
    return total > 0 ? Math.round((attended / total) * 100) : 0;
  }

  clearError() {
    this.errorMessage = '';
  }

  clearSuccess() {
    this.successMessage = '';
  }
  loadActiveStudents() {
    this.loadingStudents = true;
    this.apiService.getActiveStudents().subscribe({
      next: (data: any) => {

        if (data && data.length > 0) {
          this.activeStudents = data;
        } else {
          // If no students from API, try to get from users list
          this.loadStudentsFromUsersList();
        }
        this.loadingStudents = false;
      },
      error: (error) => {
        console.error('Error loading active students:', error);
        // Fallback to users list
        this.loadStudentsFromUsersList();
        this.loadingStudents = false;
      }
    });
  }

  openAssignStudentModal(classItem: any) {
    this.selectedClass = classItem;
    this.selectedStudent = null;
    this.loadActiveStudents();
    this.modalService.openModal('assignStudentModal');
  }

  toggleAnnouncementStatus(ann: any, newStatus: ContentStatus) {
    const fd = new FormData();
    fd.append('status', newStatus);

    this.announcementService.update(ann.id, fd).subscribe({
      next: () => {
        this.loadAnnouncements();
        this.successMessage =
          `Announcement set to ${newStatus.toLowerCase()}`;
        setTimeout(() => this.successMessage = '', 2500);
      },
      error: (error) => {
        console.error('Error updating announcement status:', error);
        this.errorMessage = 'Failed to update announcement status.';
        setTimeout(() => this.errorMessage = '', 3000);
      }
    });
  }

  togglePostStatus(post: any, newStatus: ContentStatus) {
    this.postService.update(post.id, { status: newStatus } as any).subscribe({
      next: () => {
        this.loadPosts();
        this.successMessage =
          `Post set to ${newStatus.toLowerCase()}`;
        setTimeout(() => this.successMessage = '', 2500);
      },
      error: (error) => {
        console.error('Error updating post status:', error);
        this.errorMessage = 'Failed to update post status.';
        setTimeout(() => this.errorMessage = '', 3000);
      }
    });
  }

  assignStudentToClass() {
    if (this.selectedClass && this.selectedStudent) {
      this.assigningStudent = true;
      this.apiService.assignStudentToClass(this.selectedClass.id, this.selectedStudent.student_id).subscribe({
        next: () => {
          this.assigningStudent = false;
          this.modalService.closeModal('assignStudentModal');
          this.loadClasses();
          alert('Student assigned to class successfully!');
        },
        error: (error) => {
          this.assigningStudent = false;
          console.error('Error assigning student:', error);
          alert('Failed to assign student: ' + error.message);
        }
      });
    }
  }


  // Fallback method to load students from users list
  loadStudentsFromUsersList() {
    this.apiService.getUsers().subscribe({
      next: (data: any) => {
        // Filter active students from users
        const studentUsers = data.filter((user: any) =>
          user.role === 'STUDENT' && user.is_active && user.student_id
        );

        this.activeStudents = studentUsers.map((student: any) => ({
          student_id: student.student_id,
          user_id: student.id,
          name: student.name,
          email: student.email
        }));
      },
      error: (error) => {
        console.error('Error loading students from users:', error);
        this.activeStudents = [];
      }
    });
  }
  deleteUser(userId: number) {
    if (confirm(`Are you sure you want to delete this user? This action cannot be undone and will delete all associated data.`)) {
      this.apiService.deleteUser(userId).subscribe({
        next: (response: any) => {
          this.successMessage = `User "${response.deletedUser.name}" deleted successfully`;
          setTimeout(() => this.successMessage = '', 5000);
          this.loadUsers();
        },
        error: (error) => {
          console.error('Error deleting user:', error);
          this.errorMessage = 'Failed to delete user: ' + error.message;
          setTimeout(() => this.errorMessage = '', 5000);
        }
      });
    }
  }
  get totalClassPages(): number {
    return Math.ceil(this.filteredClasses.length / this.pageSize);
  }
  get paginatedClasses(): any[] {
    const start = (this.classPage - 1) * this.pageSize;
    return this.filteredClasses.slice(start, start + this.pageSize);
  }
  prevClassPage() { if (this.classPage > 1) this.classPage--; }
  nextClassPage() { if (this.classPage < this.totalClassPages) this.classPage++; }
  goToClassPage(p: number) { if (p >= 1 && p <= this.totalClassPages) this.classPage = p; }

  // ---- Users ----
  userPage = 1;
  get totalUserPages(): number {
    return Math.ceil(this.filteredUsers.length / this.pageSize);
  }
  get paginatedUsers(): any[] {
    const start = (this.userPage - 1) * this.pageSize;
    return this.filteredUsers.slice(start, start + this.pageSize);
  }
  prevUserPage() { if (this.userPage > 1) this.userPage--; }
  nextUserPage() { if (this.userPage < this.totalUserPages) this.userPage++; }

  // ---- Student Stats ----
  studentPage = 1;
  get totalStudentPages(): number {
    return Math.ceil(this.filteredStudentStats.length / this.pageSize);
  }
  get paginatedStudentStats(): any[] {
    const start = (this.studentPage - 1) * this.pageSize;
    return this.filteredStudentStats.slice(start, start + this.pageSize);
  }
  prevStudentPage() { if (this.studentPage > 1) this.studentPage--; }
  nextStudentPage() { if (this.studentPage < this.totalStudentPages) this.studentPage++; }

  // ---- Instructor Stats ----
  instructorPage = 1;
  get totalInstructorPages(): number {
    return Math.ceil(this.instructorStats.length / this.pageSize);
  }
  get paginatedInstructorStats(): any[] {
    const start = (this.instructorPage - 1) * this.pageSize;
    return this.instructorStats.slice(start, start + this.pageSize);
  }
  prevInstructorPage() { if (this.instructorPage > 1) this.instructorPage--; }
  nextInstructorPage() { if (this.instructorPage < this.totalInstructorPages) this.instructorPage++; }

  // ---- Payments ----
  paymentPage = 1;
  get totalPaymentPages(): number {
    return Math.ceil(this.payments.length / this.pageSize);
  }
  get paginatedPayments(): any[] {
    const start = (this.paymentPage - 1) * this.pageSize;
    return this.payments.slice(start, start + this.pageSize);
  }
  prevPaymentPage() { if (this.paymentPage > 1) this.paymentPage--; }
  nextPaymentPage() { if (this.paymentPage < this.totalPaymentPages) this.paymentPage++; }

  // ---- Announcements ----
  announcementPage = 1;
  get totalAnnouncementPages(): number {
    return Math.ceil(this.announcements.length / this.pageSize);
  }
  get paginatedAnnouncements(): any[] {
    const start = (this.announcementPage - 1) * this.pageSize;
    return this.announcements.slice(start, start + this.pageSize);
  }
  prevAnnouncementPage() { if (this.announcementPage > 1) this.announcementPage--; }
  nextAnnouncementPage() { if (this.announcementPage < this.totalAnnouncementPages) this.announcementPage++; }

  // ---- Posts ----
  postPage = 1;
  get totalPostPages(): number {
    return Math.ceil(this.posts.length / this.pageSize);
  }
  get paginatedPosts(): any[] {
    const start = (this.postPage - 1) * this.pageSize;
    return this.posts.slice(start, start + this.pageSize);
  }
  prevPostPage() { if (this.postPage > 1) this.postPage--; }
  nextPostPage() { if (this.postPage < this.totalPostPages) this.postPage++; }

}