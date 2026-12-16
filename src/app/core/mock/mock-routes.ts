import { MockState, Role, addDays, nextId, ContentStatus, ClassCategory } from './mock-db';

export class MockError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export class Reply {
  constructor(public status: number, public body: any) {}
}
export interface Ctx {
  db: MockState;
  params: string[];
  body: any;
  query: (k: string) => string | null;
  user: any | null;
}
export type Access = 'public' | 'auth' | Role[];
export interface Route {
  method: string;
  regex: RegExp;
  access: Access;
  handler: (c: Ctx) => any | Promise<any>;
}

const route = (method: string, path: string, access: Access, handler: Route['handler']): Route => ({
  method,
  access,
  handler,
  regex: new RegExp('^' + path.replace(/:[a-zA-Z]+/g, '([^/]+)') + '$'),
});

// ---------- helpers ----------
const now = () => new Date().toISOString();
const pub = (u: any) => { const { password, ...rest } = u; return rest; };
const need = <T>(v: T | undefined | null, msg: string): T => {
  if (!v) throw new MockError(404, msg);
  return v;
};
const studentUser = (db: MockState, studentId: number) => db.users.find(u => u.student?.id === studentId);
const studentDto = (u: any) => ({
  id: u.student.id,
  student_id: u.student.id,
  user_id: u.id,
  name: u.name,
  email: u.email,
  is_active: u.is_active,
  photo_url: u.photo_url ?? null
});
const classDto = (db: MockState, c: any) => ({
  ...c,
  title: c.class_name,
  start_time: c.class_time,
  group_name: db.groups.find(g => g.id === c.group_id)?.group_name ?? null,
  instructor_name: db.users.find(u => u.id === c.instructor_id)?.name ?? null,
  student_count: c.student_ids.length,
});
const groupDto = (db: MockState, g: any) => ({
  ...g,
  name: g.group_name,
  created_by_name: db.users.find(u => u.id === g.created_by)?.name ?? 'Admin',
  created_at: g.created_at ?? now(),
  student_count: g.student_ids.length,
});
const avatar = (name: string) => {
  const initials = name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='128' height='128'><rect width='128' height='128' fill='#6366f1'/><text x='50%' y='55%' font-size='56' fill='white' text-anchor='middle' dominant-baseline='middle' font-family='sans-serif'>${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};
const rate = (recs: any[]) =>
  recs.length ? Math.round((recs.filter(r => r.status !== 'ABSENT').length / recs.length) * 100) : 0;
const minutes = (t: any) =>
  t.tag_out_at ? Math.round((+new Date(t.tag_out_at) - +new Date(t.tag_in_at)) / 60000) : 0;

const STATUSES = ['PRESENT', 'ABSENT', 'LATE'];
const CATEGORIES = ['EVENTS', 'WORKSHOPS', 'PERFORMANCES'];
const CONTENT_STATUSES: ContentStatus[] = ['PUBLISHED', 'DRAFT', 'HIDDEN'];
const CLASS_CATEGORIES: ClassCategory[] = ['KIDS', 'TEENS', 'ADULTS'];

function cleanStatus(raw: any, fallback: ContentStatus = 'PUBLISHED'): ContentStatus {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const s = String(raw).toUpperCase() as ContentStatus;
  if (!CONTENT_STATUSES.includes(s)) {
    throw new MockError(400, `status must be one of ${CONTENT_STATUSES.join(', ')}`);
  }
  return s;
}

function cleanClassCategory(raw: any, fallback: ClassCategory = 'ADULTS'): ClassCategory {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const c = String(raw).toUpperCase() as ClassCategory;
  if (!CLASS_CATEGORIES.includes(c)) {
    throw new MockError(400, `class_category must be one of ${CLASS_CATEGORIES.join(', ')}`);
  }
  return c;
}

/** Visibility filter for announcements. Admins see everything (optionally by ?status=). */
function visibleAnnouncements(db: MockState, user: any | null, query: (k: string) => string | null) {
  let list = db.announcements.map(a => ({ status: 'PUBLISHED', ...a }));
  if (user?.role === 'ADMIN') {
    const wanted = query('status');
    if (wanted) list = list.filter(a => a.status === cleanStatus(wanted));
  } else {
    list = list.filter(a => a.status === 'PUBLISHED');
  }
  return list;
}

/** Visibility filter for posts. Admins see everything (optionally by ?status=). */
function visiblePosts(db: MockState, user: any | null, query: (k: string) => string | null) {
  let list = db.posts.map(p => ({ status: 'PUBLISHED', ...p }));
  if (user?.role === 'ADMIN') {
    const wanted = query('status');
    if (wanted) list = list.filter(p => p.status === cleanStatus(wanted));
  } else {
    list = list.filter(p => p.status === 'PUBLISHED');
  }
  return list;
}

function upsertAttendance(db: MockState, classId: number, studentId: number, rec: any, by: number) {
  // Accepts { status: 'PRESENT'|'ABSENT'|'LATE' } or { is_present: boolean }
  const status = rec?.status ?? (rec?.is_present === false || rec?.is_present === 'false' ? 'ABSENT' : 'PRESENT');
  if (!STATUSES.includes(status)) throw new MockError(400, `Invalid status "${status}"`);
  need(db.classes.find(c => c.id === classId), 'Class not found');
  need(studentUser(db, studentId), 'Student not found');
  const vals = { status, is_present: status !== 'ABSENT', marked_by: by, marked_at: now() };
  const existing = db.attendance.find(a => a.class_id === classId && a.student_id === studentId);
  if (existing) Object.assign(existing, vals);
  else db.attendance.push({ id: nextId(db.attendance), class_id: classId, student_id: studentId, ...vals });
}

// ---------- announcement helpers ----------
const annDto = (db: MockState, a: any, user: any) => ({
  ...a,
  status: a.status ?? 'PUBLISHED',
  creator_name: db.users.find(u => u.id === a.created_by)?.name ?? null,
  user_registered: !!user && db.registrations.some(
    r => r.announcement_id === a.id && r.user_id === user.id
  ),
});

/** Accepts JSON or multipart FormData (what AnnouncementService.create/update send). */
function cleanAnnouncement(body: any): any {
  const out: any = {};
  const put = (k: string, v: any) => {
    if (k === 'registration_enabled') out[k] = v === true || v === 'true' || v === '1';
    else if (k === 'price') out[k] = v === '' || v == null ? null : Number(v);
    else if (k === 'status') out[k] = cleanStatus(v);
    else out[k] = v;
  };
  let hasFile = false;
  if (body instanceof FormData) {
    body.forEach((v, k) => (v instanceof File ? (hasFile = true) : put(k, v)));
  } else {
    Object.entries(body ?? {}).forEach(([k, v]) => put(k, v));
  }
  if (hasFile && !out.media_url) {
    // placeholder for uploads
    out.media_url = `${location.origin}/assets/images/DBDS.png`;
  }
  return out;
}

function validateAnnouncement(a: any) {
  if (!String(a.title ?? '').trim()) throw new MockError(400, 'Title is required');
  if (!CATEGORIES.includes(a.category)) {
    throw new MockError(400, 'Category must be EVENTS, WORKSHOPS or PERFORMANCES');
  }
  if (!['IMAGE', 'VIDEO'].includes(a.media_type)) {
    throw new MockError(400, 'media_type must be IMAGE or VIDEO');
  }
  if (a.media_type === 'VIDEO' && !a.media_url) {
    throw new MockError(400, 'A video URL is required');
  }
  if (a.registration_enabled && a.registration_type === 'PAID' && !(a.price > 0)) {
    throw new MockError(400, 'Paid registration requires a price');
  }
  if (a.status !== undefined && !CONTENT_STATUSES.includes(a.status)) {
    throw new MockError(400, `status must be one of ${CONTENT_STATUSES.join(', ')}`);
  }
}

// ---------- route table (add/edit endpoints here only) ----------
export const routes: Route[] = [
  route('GET', 'health', 'public', () => ({ status: 'ok', mock: true })),

  // ---------------- AUTH ----------------
  route('POST', 'auth/register', 'public', ({ db, body }) => {
    const { name, email, password } = body ?? {};
    if (!name || !email || !password) {
      throw new MockError(400, 'Name, email and password are required');
    }
    if (String(password).length < 8) {
      throw new MockError(400, 'Password must be at least 8 characters');
    }
    if (db.users.some(u => u.email.toLowerCase() === String(email).toLowerCase())) {
      throw new MockError(409, 'Email already registered');
    }
    const role: Role = body.role === 'INSTRUCTOR' ? 'INSTRUCTOR' : 'STUDENT';
    const user: any = {
      id: nextId(db.users),
      name,
      email,
      password,
      role,
      is_active: true,
      phone: body.phone ?? null,
      photo_url: null,
    };
    if (role === 'STUDENT') {
      const sid = Math.max(0, ...db.users.map(u => u.student?.id ?? 0)) + 1;
      user.student = { id: sid };
      user.student_data = { student_id: sid };
      user.student_id = sid;
    } else {
      user.pay_per_class = 0;
      user.instructor_id = user.id;
    }
    db.users.push(user);
    return new Reply(201, { message: 'Registration successful', user: pub(user) });
  }),

  route('POST', 'auth/login', 'public', ({ db, body }) => {
    const u = db.users.find(x => x.email.toLowerCase() === String(body?.email ?? '').toLowerCase());
    if (!u || u.password !== body?.password) throw new MockError(401, 'Invalid email or password');
    if (!u.is_active) throw new MockError(403, 'Account is deactivated');
    return { message: 'Login successful', token: `mock-token-${u.id}`, user: pub(u) };
  }),

  route('GET', 'auth/profile', 'auth', ({ user }) => ({ profile: pub(user) })),

  route('PUT', 'auth/profile', 'auth', ({ user, body }) => {
    const { id, role, password, is_active, student, pay_per_class, ...allowed } = body ?? {};
    if (allowed.name !== undefined && !String(allowed.name).trim()) {
      throw new MockError(400, 'Name cannot be empty');
    }
    Object.assign(user, allowed);
    return { message: 'Profile updated', profile: pub(user) };
  }),

  route('POST', 'auth/change-password', 'auth', ({ user, body }) => {
    const { currentPassword, newPassword, confirmPassword } = body ?? {};
    if (user.password !== currentPassword) throw new MockError(400, 'Current password is incorrect');
    if (!newPassword || newPassword.length < 8) {
      throw new MockError(400, 'New password must be at least 8 characters');
    }
    if (newPassword !== confirmPassword) throw new MockError(400, 'Passwords do not match');
    user.password = newPassword;
    return { message: 'Password changed successfully' };
  }),

  route('POST', 'auth/forgot-password', 'public', () => ({
    message: 'If that email exists, a reset link has been sent'
  })),

  route('POST', 'auth/reset-password', 'public', ({ body }) => {
    // Use token "expired" or "invalid" to test failure paths; any other token succeeds.
    if (['expired', 'invalid'].includes(body?.token)) {
      throw new MockError(400, 'Reset token is invalid or has expired');
    }
    if (!body?.new_password || body.new_password.length < 8) {
      throw new MockError(400, 'Password must be at least 8 characters');
    }
    if (body.new_password !== body.confirm_password) {
      throw new MockError(400, 'Passwords do not match');
    }
    return { message: 'Password reset successful' };
  }),

  // ---------------- USERS ----------------
  route('GET', 'users', ['ADMIN'], ({ db }) => db.users.map(pub)),
  route('GET', 'users/profile', 'auth', ({ user }) => pub(user)),

  route('PUT', 'users/:id/toggle-active', ['ADMIN'], ({ db, params, user }) => {
    const u = need(db.users.find(x => x.id === +params[0]), 'User not found');
    if (u.id === user.id) throw new MockError(400, 'You cannot deactivate your own account');
    u.is_active = !u.is_active;
    return {
      message: `User ${u.is_active ? 'activated' : 'deactivated'}`,
      is_active: u.is_active,
      user: pub(u),
    };
  }),

  route('PUT', 'users/instructor/:id/pay-rate', ['ADMIN'], ({ db, params, body }) => {
    const u = need(
      db.users.find(x => x.id === +params[0] && x.role === 'INSTRUCTOR'),
      'Instructor not found'
    );
    const v = Number(body?.pay_per_class);
    if (!Number.isFinite(v) || v < 0) {
      throw new MockError(400, 'Pay rate must be a non-negative number');
    }
    u.pay_per_class = v;
    return { message: 'Pay rate updated', pay_per_class: v, instructor: pub(u) };
  }),

  route('DELETE', 'users/:id', ['ADMIN'], ({ db, params, user }) => {
    const id = +params[0];
    const u = need(db.users.find(x => x.id === id), 'User not found');
    if (u.id === user.id) throw new MockError(400, 'You cannot delete your own account');
    if (u.role === 'INSTRUCTOR' && db.classes.some(c => c.instructor_id === id)) {
      throw new MockError(409, 'Instructor still has classes assigned');
    }
    db.users = db.users.filter(x => x.id !== id);
    if (u.student) {
      const sid = u.student.id;
      db.classes.forEach(c => (c.student_ids = c.student_ids.filter((s: number) => s !== sid)));
      db.groups.forEach(g => (g.student_ids = g.student_ids.filter((s: number) => s !== sid)));
      db.attendance = db.attendance.filter(a => a.student_id !== sid);
    }
    return { message: 'User deleted', deletedUser: pub(u) };
  }),

  // ---------------- CLASSES (specific paths first) ----------------
  route('GET', 'classes', 'auth', ({ db, user }) => {
    let list = db.classes;
    if (user.role === 'INSTRUCTOR') list = list.filter(c => c.instructor_id === user.id);
    if (user.role === 'STUDENT') list = list.filter(c => c.student_ids.includes(user.student?.id));
    return list
      .map(c => classDto(db, c))
      .sort((a, b) => a.class_date.localeCompare(b.class_date));
  }),

  route('POST', 'classes', ['ADMIN'], ({ db, body }) => {
    const className = String(body?.class_name ?? body?.title ?? '').trim();
    if (!className || !body?.class_date || !body?.class_time) {
      throw new MockError(400, 'Class name, date and time are required');
    }
    const class_category = cleanClassCategory(body?.class_category, 'ADULTS');
    const group = db.groups.find(g => g.id === Number(body.group_id));
    if (!group) throw new MockError(400, 'A valid group is required');

    let instructorId: number | null = null;
    if (body.instructor_id !== undefined && body.instructor_id !== null && body.instructor_id !== '') {
      const ins = db.users.find(u => u.id === Number(body.instructor_id) && u.role === 'INSTRUCTOR');
      if (!ins) throw new MockError(400, 'Instructor not found');
      if (!ins.is_active) throw new MockError(400, 'Instructor is inactive');
      instructorId = ins.id;
    }

    const t = String(body.class_time);
    const c = {
      id: nextId(db.classes),
      class_name: className,
      class_category,
      class_date: body.class_date,
      class_time: t.length === 5 ? `${t}:00` : t,
      group_id: group.id,
      instructor_id: instructorId,
      location: body.location ?? null,
      song_link: body.song_link ?? null,
      student_ids: [...group.student_ids] as number[], // students of the group join the class
    };
    db.classes.push(c);
    return new Reply(201, { message: 'Class created', class: classDto(db, c) });
  }),

  route('GET', 'classes/upcoming', 'auth', ({ db, user }) => {
    const today = addDays(0);
    return db.classes
      .filter(c => c.class_date >= today)
      .filter(c =>
        user.role === 'INSTRUCTOR'
          ? c.instructor_id === user.id
          : user.role === 'STUDENT'
            ? c.student_ids.includes(user.student?.id)
            : true
      )
      .map(c => classDto(db, c))
      .sort((a, b) => a.class_date.localeCompare(b.class_date));
  }),

  route('GET', 'classes/admin', ['ADMIN'], ({ db }) => db.classes.map(c => classDto(db, c))),

  route('GET', 'classes/instructors/list', 'auth', ({ db }) =>
    db.users
      .filter(u => u.role === 'INSTRUCTOR' && u.is_active)
      .map(u => ({
        id: u.id,
        instructor_id: u.id,
        user_id: u.id,
        name: u.name,
        email: u.email,
        pay_per_class: u.pay_per_class,
      }))
  ),

  route('GET', 'classes/:id/students', 'auth', ({ db, params }) => {
    const c = need(db.classes.find(x => x.id === +params[0]), 'Class not found');
    return c.student_ids.map((sid: number) => studentUser(db, sid)).filter(Boolean).map(studentDto);
  }),

  route('POST', 'classes/:id/assign-student/:sid', ['ADMIN', 'INSTRUCTOR'], ({ db, params }) => {
    const c = need(db.classes.find(x => x.id === +params[0]), 'Class not found');
    const s = need(studentUser(db, +params[1]), 'Student not found');
    if (!s.is_active) throw new MockError(400, 'Student is inactive');
    if (c.student_ids.includes(s.student.id)) {
      throw new MockError(409, 'Student already assigned to this class');
    }
    c.student_ids.push(s.student.id);
    return { message: 'Student assigned to class' };
  }),

  route('PUT', 'classes/:id/song-link', 'auth', ({ db, params, body }) => {
    const c = need(db.classes.find(x => x.id === +params[0]), 'Class not found');
    const link = String(body?.song_link ?? '').trim();
    if (link && !/^https?:\/\//i.test(link)) {
      throw new MockError(400, 'Song link must be a valid http(s) URL');
    }
    c.song_link = link || null;
    return { message: 'Song link updated', song_link: c.song_link };
  }),

  route('DELETE', 'classes/:id', ['ADMIN'], ({ db, params }) => {
    const id = +params[0];
    need(db.classes.find(x => x.id === id), 'Class not found');
    db.classes = db.classes.filter(c => c.id !== id);
    db.attendance = db.attendance.filter(a => a.class_id !== id);
    db.tagLogs = db.tagLogs.filter(t => t.class_id !== id);
    return { message: 'Class deleted' };
  }),

  // ---------------- ATTENDANCE ----------------
  route('GET', 'attendance/students/active', 'auth', ({ db }) =>
    db.users.filter(u => u.student && u.is_active).map(studentDto)
  ),

  route('POST', 'attendance/bulk', ['ADMIN', 'INSTRUCTOR'], ({ db, body, user }) => {
    const list = body?.records ?? body?.attendance ?? body?.students ?? [];
    if (!body?.class_id || !Array.isArray(list) || !list.length) {
      throw new MockError(400, 'class_id and at least one attendance record are required');
    }
    list.forEach((r: any) => upsertAttendance(db, Number(body.class_id), Number(r.student_id), r, user.id));
    return { message: 'Attendance recorded', count: list.length };
  }),

  route('POST', 'attendance', ['ADMIN', 'INSTRUCTOR'], ({ db, body, user }) => {
    upsertAttendance(db, Number(body?.class_id), Number(body?.student_id), body, user.id);
    return new Reply(201, { message: 'Attendance recorded' });
  }),

  route('GET', 'attendance/class/:id', 'auth', ({ db, params }) => {
    const id = +params[0];
    need(db.classes.find(c => c.id === id), 'Class not found');
    return db.attendance
      .filter(a => a.class_id === id)
      .map(a => ({ ...a, student_name: studentUser(db, a.student_id)?.name ?? null }));
  }),

  route('GET', 'attendance/student/:id', 'auth', ({ db, params }) => {
    const id = +params[0];
    need(studentUser(db, id), 'Student not found');
    return db.attendance.filter(a => a.student_id === id).map(a => {
      const c = db.classes.find(x => x.id === a.class_id);
      return {
        ...a,
        class_title: c?.class_name ?? null,
        class_name: c?.class_name ?? null,
        class_date: c?.class_date ?? null,
      };
    });
  }),

  // ---------------- PAYMENTS ----------------
  route('POST', 'payments/calculate-monthly', ['ADMIN'], ({ db, body }) => {
    const month = body?.month_year;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '')) {
      throw new MockError(400, 'month_year must be in YYYY-MM format');
    }
    const today = addDays(0);
    db.users.filter(u => u.role === 'INSTRUCTOR').forEach(ins => {
      const n = db.classes.filter(
        c => c.instructor_id === ins.id && c.class_date.startsWith(month) && c.class_date <= today
      ).length;
      const existing = db.payments.find(p => p.instructor_id === ins.id && p.month_year === month);
      if (!n || existing?.status === 'PAID') return;
      const r = ins.pay_per_class ?? 0;
      const vals = { classes_count: n, pay_per_class: r, total_amount: n * r };
      if (existing) Object.assign(existing, vals);
      else {
        db.payments.push({
          id: nextId(db.payments),
          instructor_id: ins.id,
          instructor_name: ins.name,
          month_year: month,
          status: 'PENDING',
          paid_at: null,
          ...vals,
        });
      }
    });
    return { message: 'Payments calculated', payments: db.payments.filter(p => p.month_year === month) };
  }),

  route('GET', 'payments/monthly/:month', ['ADMIN'], ({ db, params }) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(params[0])) {
      throw new MockError(400, 'month_year must be in YYYY-MM format');
    }
    return db.payments.filter(p => p.month_year === params[0]);
  }),

  route('PUT', 'payments/:id/mark-paid', ['ADMIN'], ({ db, params }) => {
    const p = need(db.payments.find(x => x.id === +params[0]), 'Payment not found');
    if (p.status === 'PAID') throw new MockError(409, 'Payment already marked as paid');
    Object.assign(p, { status: 'PAID', paid_at: now() });
    return { message: 'Payment marked as paid', payment: p };
  }),

  // ---------------- REPORTS ----------------
  route('GET', 'reports/student-stats', 'auth', ({ db }) => {
    const today = addDays(0);
    return db.users.filter(u => u.student).map(u => {
      const sid = u.student.id;
      const past = db.classes.filter(c => c.student_ids.includes(sid) && c.class_date <= today);
      const recs = db.attendance.filter(a => a.student_id === sid && past.some(c => c.id === a.class_id));
      return {
        student_id: sid,
        user_id: u.id,
        student_name: u.name,
        name: u.name,
        email: u.email,
        is_active: u.is_active,
        total_classes: past.length,
        attended_classes: recs.filter(a => a.is_present).length,
      };
    });
  }),

  route('GET', 'reports/instructor-stats', 'auth', ({ db }) => {
    const today = addDays(0);
    return db.users.filter(u => u.role === 'INSTRUCTOR').map(i => {
      const mine = db.classes.filter(c => c.instructor_id === i.id);
      return {
        instructor_id: i.id,
        name: i.name,
        is_active: i.is_active,
        pay_per_class: i.pay_per_class ?? 0,
        total_classes: mine.length,
        upcoming_classes: mine.filter(c => c.class_date >= today).length,
        total_students: new Set(mine.flatMap(c => c.student_ids)).size,
      };
    });
  }),

  route('GET', 'reports/monthly-performance/:id', 'auth', ({ db, params }) => {
    const id = +params[0];
    need(db.users.find(u => u.id === id && u.role === 'INSTRUCTOR'), 'Instructor not found');
    const today = addDays(0);
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - (5 - i));
      const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const cls = db.classes.filter(
        c => c.instructor_id === id && c.class_date.startsWith(m) && c.class_date <= today
      );
      const recs = db.attendance.filter(a => cls.some(c => c.id === a.class_id));
      return { month_year: m, classes_taught: cls.length, attendance_rate: rate(recs) };
    });
  }),

  route('GET', 'reports/instructor-tag-summary', 'auth', ({ db }) =>
    db.users.filter(u => u.role === 'INSTRUCTOR').map(i => {
      const logs = db.tagLogs.filter(t => t.instructor_id === i.id);
      return {
        instructor_id: i.id,
        name: i.name,
        instructor_name: i.name,
        total_tag_ins: logs.length,
        completed: logs.filter(t => t.tag_out_at).length,
        total_minutes: logs.reduce((s, t) => s + minutes(t), 0),
      };
    })
  ),

  // ---------------- GROUPS ----------------
  route('GET', 'groups', 'auth', ({ db }) => db.groups.map(g => groupDto(db, g))),

  route('GET', 'groups/:id', 'auth', ({ db, params }) => {
    const g = need(db.groups.find(x => x.id === +params[0]), 'Group not found');
    return {
      ...groupDto(db, g),
      students: g.student_ids
        .map((s: number) => studentUser(db, s))
        .filter(Boolean)
        .map((u: any) => ({
          ...studentDto(u),
          added_at: g.added_at?.[u.student.id] ?? g.created_at ?? now(),
        })),
    };
  }),

  route('POST', 'groups', ['ADMIN'], ({ db, body, user }) => {
    const name = String(body?.group_name ?? body?.name ?? '').trim();
    if (!name) throw new MockError(400, 'Group name is required');
    if (db.groups.some(g => g.group_name.toLowerCase() === name.toLowerCase())) {
      throw new MockError(409, 'A group with this name already exists');
    }
    const g = {
      id: nextId(db.groups),
      group_name: name,
      description: body?.description ?? '',
      created_by: user.id,
      created_at: now(),
      student_ids: [] as number[],
      added_at: {} as Record<string, string>,
    };
    db.groups.push(g);
    return new Reply(201, { message: 'Group created', group: groupDto(db, g) });
  }),

  route('POST', 'groups/:id/add-student/:sid', ['ADMIN'], ({ db, params }) => {
    const g = need(db.groups.find(x => x.id === +params[0]), 'Group not found');
    const s = need(studentUser(db, +params[1]), 'Student not found');
    if (g.student_ids.includes(s.student.id)) throw new MockError(409, 'Student already in group');
    g.student_ids.push(s.student.id);
    g.added_at = { ...(g.added_at ?? {}), [s.student.id]: now() };
    return { message: 'Student added to group' };
  }),

  route('DELETE', 'groups/:id/remove-student/:sid', ['ADMIN'], ({ db, params }) => {
    const g = need(db.groups.find(x => x.id === +params[0]), 'Group not found');
    if (!g.student_ids.includes(+params[1])) throw new MockError(404, 'Student is not in this group');
    g.student_ids = g.student_ids.filter((s: number) => s !== +params[1]);
    if (g.added_at) delete g.added_at[String(+params[1])];
    return { message: 'Student removed from group' };
  }),

  route('PUT', 'groups/:id', ['ADMIN'], ({ db, params, body }) => {
    const g = need(db.groups.find(x => x.id === +params[0]), 'Group not found');
    const { id, student_ids, added_at, name, ...changes } = body ?? {};
    if (name !== undefined && changes.group_name === undefined) changes.group_name = name;
    if (changes.group_name !== undefined) {
      changes.group_name = String(changes.group_name).trim();
      if (!changes.group_name) throw new MockError(400, 'Group name is required');
      if (db.groups.some(x => x.id !== g.id && x.group_name.toLowerCase() === changes.group_name.toLowerCase())) {
        throw new MockError(409, 'A group with this name already exists');
      }
    }
    Object.assign(g, changes);
    return { message: 'Group updated', group: groupDto(db, g) };
  }),

  route('DELETE', 'groups/:id', ['ADMIN'], ({ db, params }) => {
    need(db.groups.find(x => x.id === +params[0]), 'Group not found');
    db.groups = db.groups.filter(g => g.id !== +params[0]);
    db.classes.forEach(c => {
      if (c.group_id === +params[0]) c.group_id = null;
    });
    return { message: 'Group deleted' };
  }),

  // ---------------- PROFILE PHOTO ----------------
  route('POST', 'upload/profile-photo', 'auth', ({ user, body }) => {
    const file = body instanceof FormData ? (body.get('photo') as File | null) : null;
    if (!file) throw new MockError(400, 'No photo uploaded');
    if (!file.type.startsWith('image/')) throw new MockError(400, 'Only image files are allowed');
    if (file.size > 5 * 1024 * 1024) throw new MockError(400, 'Image must be 5MB or smaller');
    user.photo_url = avatar(user.name); // placeholder avatar: avoids storing file bytes
    return { message: 'Photo uploaded', photo_url: user.photo_url, photoUrl: user.photo_url };
  }),

  route('DELETE', 'upload/profile-photo', 'auth', ({ user }) => {
    user.photo_url = null;
    return { message: 'Photo deleted' };
  }),

  // ---------------- INSTRUCTOR TAG IN/OUT ----------------
  route('POST', 'instructor/tag-in', ['INSTRUCTOR'], ({ db, body, user }) => {
    const c = need(db.classes.find(x => x.id === Number(body?.class_id)), 'Class not found');
    if (c.instructor_id !== user.id) throw new MockError(403, 'You are not assigned to this class');
    if (db.tagLogs.some(t => t.class_id === c.id && t.instructor_id === user.id && !t.tag_out_at)) {
      throw new MockError(409, 'Already tagged in');
    }
    const tag = {
      id: nextId(db.tagLogs),
      class_id: c.id,
      instructor_id: user.id,
      tag_in_at: now(),
      tag_out_at: null,
    };
    db.tagLogs.push(tag);
    return new Reply(201, { message: 'Tagged in', tag });
  }),

  route('POST', 'instructor/tag-out', ['INSTRUCTOR'], ({ db, body, user }) => {
    const tag = db.tagLogs.find(
      t => t.class_id === Number(body?.class_id) && t.instructor_id === user.id && !t.tag_out_at
    );
    if (!tag) throw new MockError(409, 'You are not tagged in to this class');
    tag.tag_out_at = now();
    return { message: 'Tagged out', tag };
  }),

  route('GET', 'instructor/tag-status/:id', ['INSTRUCTOR', 'ADMIN'], ({ db, params, user }) => {
    const cid = +params[0];
    need(db.classes.find(c => c.id === cid), 'Class not found');
    const log = [...db.tagLogs]
      .reverse()
      .find(t => t.class_id === cid && (user.role === 'ADMIN' || t.instructor_id === user.id));
    return {
      class_id: cid,
      tagged_in: !!log && !log.tag_out_at,
      tagged_out: !!log?.tag_out_at,
      tag_in_at: log?.tag_in_at ?? null,
      tag_out_at: log?.tag_out_at ?? null,
    };
  }),

  // ---------------- SETTINGS ----------------
  route('GET', 'settings', 'auth', ({ db }) => db.settings),

  route('PUT', 'settings', ['ADMIN'], ({ db, body }) => {
    const b: any = { ...(body ?? {}) };
    if (b.academic_year_start !== undefined) b.start = b.academic_year_start;
    if (b.academic_year_end !== undefined) b.end = b.academic_year_end;
    if (b.start !== undefined && b.academic_year_start === undefined) b.academic_year_start = b.start;
    if (b.end !== undefined && b.academic_year_end === undefined) b.academic_year_end = b.end;
    if ('academy_name' in b && !String(b.academy_name).trim()) {
      throw new MockError(400, 'Academy name cannot be empty');
    }
    Object.assign(db.settings, b);
    return db.settings;
  }),

  // ---------------- POSTS ----------------
  // Public read: logged-out landing dashboard calls this.
  route('GET', 'posts', 'public', ({ db, user, query }) =>
    [...visiblePosts(db, user, query)].sort((a, b) => b.created_at.localeCompare(a.created_at))
  ),

  route('POST', 'posts', ['ADMIN', 'INSTRUCTOR'], ({ db, body, user }) => {
    if (!body?.video_url) throw new MockError(400, 'video_url is required');
    const p = {
      ...body,
      id: nextId(db.posts),
      author_name: user.name,
      created_at: now(),
      status: cleanStatus(body?.status, 'PUBLISHED'),
    };
    db.posts.push(p);
    return new Reply(201, { message: 'Post created', post: p });
  }),

  route('PUT', 'posts/:id', ['ADMIN', 'INSTRUCTOR'], ({ db, params, body }) => {
    const p = need(db.posts.find(x => x.id === +params[0]), 'Post not found');
    const { id, author_name, created_at, ...changes } = body ?? {};
    if ('video_url' in changes && !changes.video_url) {
      throw new MockError(400, 'video_url is required');
    }
    if (changes.status !== undefined) changes.status = cleanStatus(changes.status);
    Object.assign(p, changes);
    return { message: 'Post updated', post: p };
  }),

  // Status-only update (used by admin Hide/Publish buttons)
  route('PATCH', 'posts/:id/status', ['ADMIN'], ({ db, params, body }) => {
    const p = need(db.posts.find(x => x.id === +params[0]), 'Post not found');
    p.status = cleanStatus(body?.status, 'PUBLISHED');
    return { message: `Post set to ${p.status}`, post: p };
  }),

  route('DELETE', 'posts/:id', ['ADMIN', 'INSTRUCTOR'], ({ db, params }) => {
    need(db.posts.find(x => x.id === +params[0]), 'Post not found');
    db.posts = db.posts.filter(p => p.id !== +params[0]);
    return { message: 'Post deleted' };
  }),

  // ---------------- ANNOUNCEMENTS ----------------
  // Public read; my-registrations must come before :id.
  route('GET', 'announcements', 'public', ({ db, user, query }) => {
    const cat = query('category');
    return visibleAnnouncements(db, user, query)
      .filter(a => !cat || a.category === cat)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(a => annDto(db, a, user));
  }),

  route('GET', 'announcements/my-registrations', 'auth', ({ db, user }) =>
    db.registrations
      .filter(r => r.user_id === user.id)
      .map(r => db.announcements.find(a => a.id === r.announcement_id))
      .filter(Boolean)
      .map(a => annDto(db, a, user))
  ),

  route('PUT', 'announcements/registrations/:id/complete', ['ADMIN'], ({ db, params }) => {
    const r = need(db.registrations.find(x => x.id === +params[0]), 'Registration not found');
    if (r.status === 'COMPLETED') throw new MockError(409, 'Registration already completed');
    r.status = 'COMPLETED';
    return { message: 'Registration marked as paid', registration: r };
  }),

  route('GET', 'announcements/:id', 'public', ({ db, params, user }) => {
    const a = need(db.announcements.find(x => x.id === +params[0]), 'Announcement not found');
    const status = a.status ?? 'PUBLISHED';
    if (status !== 'PUBLISHED' && user?.role !== 'ADMIN') {
      throw new MockError(404, 'Announcement not found');
    }
    return annDto(db, a, user);
  }),

  route('POST', 'announcements', ['ADMIN', 'INSTRUCTOR'], ({ db, body, user }) => {
    const a = {
      media_type: 'IMAGE',
      registration_enabled: false,
      registration_type: 'FREE',
      status: 'PUBLISHED' as ContentStatus,
      ...cleanAnnouncement(body),
    } as any;
    validateAnnouncement(a);
    a.id = nextId(db.announcements);
    a.created_by = user.id;
    a.created_at = now();
    db.announcements.push(a);
    return new Reply(201, { message: 'Announcement created', announcement: annDto(db, a, user) });
  }),

  route('PUT', 'announcements/:id', ['ADMIN', 'INSTRUCTOR'], ({ db, params, body, user }) => {
    const a = need(db.announcements.find(x => x.id === +params[0]), 'Announcement not found');
    const next = { ...a, ...cleanAnnouncement(body) };
    validateAnnouncement(next);
    Object.assign(a, next, { id: a.id, created_by: a.created_by, created_at: a.created_at });
    return { message: 'Announcement updated', announcement: annDto(db, a, user) };
  }),

  // Status-only update (used by admin Hide/Publish buttons)
  route('PATCH', 'announcements/:id/status', ['ADMIN'], ({ db, params, body }) => {
    const a = need(db.announcements.find(x => x.id === +params[0]), 'Announcement not found');
    a.status = cleanStatus(body?.status, 'PUBLISHED');
    return { message: `Announcement set to ${a.status}`, announcement: a };
  }),

  route('DELETE', 'announcements/:id', ['ADMIN', 'INSTRUCTOR'], ({ db, params }) => {
    const id = +params[0];
    need(db.announcements.find(x => x.id === id), 'Announcement not found');
    db.announcements = db.announcements.filter(a => a.id !== id);
    db.registrations = db.registrations.filter(r => r.announcement_id !== id);
    return { message: 'Announcement deleted' };
  }),

  route('POST', 'announcements/:id/register', 'auth', ({ db, params, user }) => {
    const a = need(db.announcements.find(x => x.id === +params[0]), 'Announcement not found');
    if (a.status && a.status !== 'PUBLISHED') {
      throw new MockError(400, 'This announcement is not open for registration');
    }
    if (!a.registration_enabled) {
      throw new MockError(400, 'Registration is not enabled for this announcement');
    }
    if (db.registrations.some(r => r.announcement_id === a.id && r.user_id === user.id)) {
      throw new MockError(409, 'You are already registered');
    }
    const reg = {
      id: nextId(db.registrations),
      announcement_id: a.id,
      user_id: user.id,
      user_name: user.name,
      user_email: user.email,
      name: user.name,
      email: user.email,
      role: user.role,
      status: a.registration_type === 'PAID' ? 'PENDING' : 'COMPLETED',
      registered_at: now(),
    };
    db.registrations.push(reg);
    return new Reply(201, { message: 'Registered successfully', registration: reg });
  }),

  route('GET', 'announcements/:id/registrations', ['ADMIN', 'INSTRUCTOR'], ({ db, params }) => {
    need(db.announcements.find(x => x.id === +params[0]), 'Announcement not found');
    return db.registrations.filter(r => r.announcement_id === +params[0]);
  }),
];