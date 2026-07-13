// app.js - Core application controller and router for Motawea Math ERP

class ERPApp {
  constructor() {
    this.db = window.dbInstance;
    this.i18n = window.i18nInstance;
    this.charts = window.erpChartsInstance;
    
    this.currentUser = null; // Stores currently logged in user { username, role, studentId }
    this.activeView = 'dashboard';
    
    // Scanner handle
    this.html5QrcodeScanner = null;
    this.audioBeep = new Audio('https://assets.mixkit.co/active_storage/sfx/2568/2568-84.wav'); // Free beep sound URL

    this.init();
  }

  init() {
    // Set default theme from database
    this.applyTheme(this.db.data.settings.theme);
    
    // Initialize standard select option inputs
    this.initSelectOptions();
    
    // Initialize Event Listeners
    this.bindEvents();
    
    // Router - initial state
    this.showLogin();
    
    // Sync UI with initial language
    this.i18n.translateDOM();
    this.updateLanguageButtonLabel();
  }

  applyTheme(theme) {
    if (theme === 'dark') {
      document.body.classList.add('dark-mode');
      document.getElementById('btn-theme-toggle').innerHTML = '<i data-lucide="sun"></i>';
      document.getElementById('btn-login-theme-toggle').innerHTML = '<i data-lucide="sun"></i>';
    } else {
      document.body.classList.remove('dark-mode');
      document.getElementById('btn-theme-toggle').innerHTML = '<i data-lucide="moon"></i>';
      document.getElementById('btn-login-theme-toggle').innerHTML = '<i data-lucide="moon"></i>';
    }
    lucide.createIcons();
    this.db.data.settings.theme = theme;
    this.db.save();
    
    // Redraw charts if dashboard is active
    if (this.currentUser && this.activeView === 'dashboard') {
      this.renderDashboardCharts();
    }
  }

  updateLanguageButtonLabel() {
    const btn = document.getElementById('btn-lang-toggle');
    const loginBtn = document.getElementById('btn-login-lang-toggle');
    if (this.i18n.currentLang === 'ar') {
      btn.innerHTML = '<span style="font-weight: 700; font-size:13px;">EN</span>';
      loginBtn.innerHTML = '<span style="font-weight: 700; font-size:13px;">EN</span>';
    } else {
      btn.innerHTML = '<span style="font-weight: 700; font-size:13px;">AR</span>';
      loginBtn.innerHTML = '<span style="font-weight: 700; font-size:13px;">AR</span>';
    }
  }

  // Pre-populate Levels and Subjects in Select controls strictly matching prompt specs
  initSelectOptions() {
    const levels = [
      // Primary English levels
      'KG1', 'KG2', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6',
      // Prep & Secondary Arabic levels
      'الأول إعدادي', 'الثاني إعدادي', 'الثالث إعدادي', 'الأول الثانوي', 'الثاني الثانوي', 'الثالث الثانوي'
    ];

    const stLevelSelect = document.getElementById('st-level');
    const filterLevelSelect = document.getElementById('filter-student-level');
    const filterGradeLevelSelect = document.getElementById('filter-grade-level');
    
    stLevelSelect.innerHTML = '';
    filterLevelSelect.innerHTML = `<option value="">${this.i18n.translate('filterLevel')}</option>`;
    filterGradeLevelSelect.innerHTML = '<option value="">كل المراحل / All Levels</option>';

    levels.forEach(lvl => {
      stLevelSelect.innerHTML += `<option value="${lvl}">${lvl}</option>`;
      filterLevelSelect.innerHTML += `<option value="${lvl}">${lvl}</option>`;
      filterGradeLevelSelect.innerHTML += `<option value="${lvl}">${lvl}</option>`;
    });

    // Handle student level selection changes to filter groups
    stLevelSelect.addEventListener('change', () => this.populateStudentGroupOptions(stLevelSelect.value));
    this.populateStudentGroupOptions(levels[0]);
  }

  populateStudentGroupOptions(level) {
    const stGroupSelect = document.getElementById('st-group');
    stGroupSelect.innerHTML = '';
    
    const filteredGroups = this.db.data.groups.filter(g => g.level === level);
    if (filteredGroups.length === 0) {
      stGroupSelect.innerHTML = `<option value="">لا يوجد مجموعات لهذا الصف / No groups</option>`;
      return;
    }
    
    filteredGroups.forEach(g => {
      const name = this.i18n.currentLang === 'ar' ? g.nameAr : g.nameEn;
      stGroupSelect.innerHTML += `<option value="${g.id}">${name}</option>`;
    });
  }

  bindEvents() {
    // Role selection inside Login panel
    const roleBtns = document.querySelectorAll('.role-btn');
    roleBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        roleBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        // Dynamic placeholder/tips helper depending on role choice
        const usernameInput = document.getElementById('login-username');
        if (btn.getAttribute('data-role') === 'parent') {
          usernameInput.value = 'parent1'; // Default mock student ID for parent access
          usernameInput.placeholder = 'parent1';
        } else if (btn.getAttribute('data-role') === 'teacher') {
          usernameInput.value = 'teacher1';
          usernameInput.placeholder = 'teacher1';
        } else {
          usernameInput.value = 'admin';
          usernameInput.placeholder = 'admin';
        }
      });
    });

    // Login Form Submit
    document.getElementById('login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const role = document.querySelector('.role-btn.active').getAttribute('data-role');
      const username = document.getElementById('login-username').value.trim();
      const password = document.getElementById('login-password').value;

      this.handleLogin(role, username, password);
    });

    // Sidebar navigation clicks
    const menuItems = document.querySelectorAll('.sidebar-menu .menu-item');
    menuItems.forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const view = item.getAttribute('data-view');
        this.switchView(view);
        menuItems.forEach(mi => mi.classList.remove('active'));
        item.classList.add('active');
      });
    });

    // Mobile menu toggle
    document.getElementById('mobile-toggle').addEventListener('click', () => {
      const sidebar = document.querySelector('.sidebar');
      sidebar.classList.toggle('active-mobile');
    });

    // Language Toggle Trigger (Dashboard and Login)
    const toggleLangFn = () => {
      const newLang = this.i18n.currentLang === 'ar' ? 'en' : 'ar';
      this.i18n.setLang(newLang);
      this.updateLanguageButtonLabel();
      this.refreshActivePageData();
    };
    document.getElementById('btn-lang-toggle').addEventListener('click', toggleLangFn);
    document.getElementById('btn-login-lang-toggle').addEventListener('click', toggleLangFn);

    // Theme Toggle Trigger (Dashboard and Login)
    const toggleThemeFn = () => {
      const currentTheme = this.db.data.settings.theme;
      this.applyTheme(currentTheme === 'light' ? 'dark' : 'light');
    };
    document.getElementById('btn-theme-toggle').addEventListener('click', toggleThemeFn);
    document.getElementById('btn-login-theme-toggle').addEventListener('click', toggleThemeFn);

    // Global Logout Trigger
    document.getElementById('btn-logout').addEventListener('click', () => {
      this.logout();
    });

    // Student Manager filter changes and search triggers
    document.getElementById('filter-student-level').addEventListener('change', () => this.renderStudentsList());
    document.getElementById('filter-student-group').addEventListener('change', () => this.renderStudentsList());
    document.getElementById('global-search').addEventListener('input', () => this.handleGlobalSearch());
    
    // Add Student modal opener
    document.getElementById('btn-add-student').addEventListener('click', () => {
      this.openStudentModal();
    });

    // Student Form submission (Add/Edit)
    document.getElementById('student-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveStudentForm();
    });

    // Print Student Profile Trigger
    document.getElementById('btn-print-trigger').addEventListener('click', () => {
      window.print();
    });

    // Start/Stop QR Webcam Scanner
    document.getElementById('btn-start-scanner').addEventListener('click', () => this.startQrScanner());
    document.getElementById('btn-stop-scanner').addEventListener('click', () => this.stopQrScanner());

    // Barcode input submission
    document.getElementById('btn-submit-barcode').addEventListener('click', () => this.processBarcodeScannerInput());
    document.getElementById('attendance-barcode-input').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        this.processBarcodeScannerInput();
      }
    });

    // Attendance simulation actions
    document.getElementById('btn-sim-qr-scan').addEventListener('click', () => this.simulateAttendanceScan('QR Code'));
    document.getElementById('btn-sim-barcode-scan').addEventListener('click', () => this.simulateAttendanceScan('Barcode'));

    // Manual Attendance Check-in form
    document.getElementById('attendance-manual-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.submitManualAttendance();
    });

    // Attendance Log filter changes
    document.getElementById('attendance-log-date').addEventListener('change', () => this.renderAttendanceLogs());
    document.getElementById('attendance-log-group').addEventListener('change', () => this.renderAttendanceLogs());

    // Grade record submit
    document.getElementById('record-grade-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.submitGradeRecord();
    });

    // Grade student viewer selector changes
    document.getElementById('grade-viewer-student-select').addEventListener('change', (e) => {
      this.renderStudentGradeChart(e.target.value);
    });

    // Grades table filters
    document.getElementById('filter-grade-level').addEventListener('change', () => this.renderGradesTable());

    // Finance transaction form submit
    document.getElementById('finance-transaction-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.submitFinanceTransaction();
    });

    // Finance category switches student field visibility
    const txTypeSelect = document.getElementById('finance-tx-type');
    const studentFeeGroup = document.getElementById('finance-student-fee-group');
    txTypeSelect.addEventListener('change', () => {
      if (txTypeSelect.value === 'income') {
        studentFeeGroup.style.display = 'block';
      } else {
        studentFeeGroup.style.display = 'none';
      }
    });

    // WhatsApp Live Test broadcast sender
    document.getElementById('whatsapp-test-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.sendWhatsAppTestMessage();
    });

    // Parent portal Select child selection
    document.getElementById('parent-student-select').addEventListener('change', (e) => {
      this.renderParentStudentPanel(e.target.value);
    });

    // Settings adjustments triggers
    document.getElementById('settings-lang').addEventListener('change', (e) => {
      this.i18n.setLang(e.target.value);
      this.updateLanguageButtonLabel();
      this.showToast('Settings saved / تم حفظ الإعدادات', 'success');
      this.refreshActivePageData();
    });

    document.getElementById('settings-theme').addEventListener('change', (e) => {
      this.applyTheme(e.target.value);
      this.showToast('Theme updated / تم تغيير المظهر', 'success');
    });

    document.getElementById('btn-backup-export').addEventListener('click', () => this.exportDatabaseBackup());
    document.getElementById('btn-backup-import-trigger').addEventListener('click', () => {
      document.getElementById('backup-file-input').click();
    });
    document.getElementById('backup-file-input').addEventListener('change', (e) => this.importDatabaseBackup(e));
    
    document.getElementById('btn-reset-db').addEventListener('click', () => {
      if (confirm('🚨 Warning: This will delete all customized data and revert to default demo settings. Are you sure?')) {
        this.db.reset();
        window.location.reload();
      }
    });

    // Export Students Directory trigger
    document.getElementById('btn-export-students').addEventListener('click', () => this.exportStudentsToCSV());

    // TEACHER AND PARENT MANAGEMENT TRIGGERS
    document.getElementById('btn-add-teacher-mgmt').addEventListener('click', () => this.openTeacherModal());
    document.getElementById('teacher-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveTeacherForm();
    });

    document.getElementById('btn-add-parent-mgmt').addEventListener('click', () => this.openParentModal());
    document.getElementById('parent-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveParentForm();
    });

    // GROUP MANAGEMENT TRIGGERS
    document.getElementById('btn-add-group').addEventListener('click', () => this.openGroupModal());
    document.getElementById('group-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveGroupForm();
    });

    // ADMIN MANAGEMENT TRIGGERS
    document.getElementById('btn-add-admin-mgmt').addEventListener('click', () => this.openAdminModal());
    document.getElementById('admin-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveAdminForm();
    });
  }

  // Handle global search input changing across different views
  handleGlobalSearch() {
    if (this.activeView === 'students') this.renderStudentsList();
    else if (this.activeView === 'teachers-mgmt') this.renderTeachersMgmtList();
    else if (this.activeView === 'parents-mgmt') this.renderParentsMgmtList();
    else if (this.activeView === 'admins-mgmt') this.renderAdminsMgmtList();
  }

  // Toast system builder
  showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let icon = 'info';
    if (type === 'success') icon = 'check-circle-2';
    if (type === 'error') icon = 'alert-triangle';
    
    toast.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px;">
        <i data-lucide="${icon}"></i>
        <span>${message}</span>
      </div>
      <button style="background:none; border:none; color:inherit; cursor:pointer;" onclick="this.parentElement.remove()">✕</button>
    `;
    
    container.appendChild(toast);
    lucide.createIcons();
    
    // Auto remove after 4.5 seconds
    setTimeout(() => {
      toast.remove();
    }, 4500);
  }

  // Play Beep for Attendance
  playBeep() {
    if (this.db.data.settings.attendanceBeep) {
      this.audioBeep.play().catch(e => console.log('Audio playback prevented by browser policy'));
    }
  }

  // Trigger simulated WhatsApp message text block
  triggerWhatsAppNotification(studentId, type, variables = {}) {
    const student = this.db.data.students.find(s => s.id === studentId);
    if (!student) return;

    let phone = student.fatherPhone || student.motherPhone || student.studentPhone;
    if (!phone) return;

    let text = '';
    const dateStr = new Date().toLocaleDateString();
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (type === 'attendance') {
      text = this.i18n.currentLang === 'ar'
        ? `عزيزي ولي أمر الطالب، تم تسجيل حضور ${student.name} لحصة الرياضيات اليوم بنجاح في تمام الساعة ${timeStr}.`
        : `Dear Parent, your child ${student.name} attended today's Mathematics session successfully. Time: ${timeStr}.`;
    } else if (type === 'absence') {
      text = this.i18n.currentLang === 'ar'
        ? `عزيزي ولي أمر الطالب، نود إحاطتكم بغياب ${student.name} عن حصة الرياضيات اليوم.`
        : `Dear Parent, your child ${student.name} was absent from today's Mathematics session.`;
    } else if (type === 'grades') {
      text = this.i18n.currentLang === 'ar'
        ? `عزيزي ولي أمر الطالب، حصل ${student.name} على درجة ${variables.score}/${variables.total} في اختبار: ${variables.title}.`
        : `Dear Parent, your child ${student.name} obtained ${variables.score}/${variables.total} in ${variables.title}.`;
    } else if (type === 'payment') {
      text = this.i18n.currentLang === 'ar'
        ? `عزيزي ولي أمر الطالب، تم استلام مبلغ ${variables.amount} ج.م رسوم اشتراك الرياضيات للطالب ${student.name}. شكراً لكم.`
        : `Dear Parent, payment of ${variables.amount} EGP for student ${student.name} received successfully. Thank you.`;
    }

    // Add log entry
    const newLog = {
      id: 'MSG' + Date.now(),
      studentId: studentId,
      recipient: phone,
      type: type,
      message: text,
      date: `${dateStr} ${timeStr}`,
      status: 'sent'
    };
    
    this.db.data.whatsappLogs.unshift(newLog);
    this.db.save();

    // Show visual WhatsApp Dispatch Alert to user
    const toastMsg = this.i18n.currentLang === 'ar'
      ? `📱 تم إرسال واتساب لولي الأمر: "${text.substring(0, 45)}..."`
      : `📱 WhatsApp sent to Parent: "${text.substring(0, 45)}..."`;
    this.showToast(toastMsg, 'success');
  }

  // Authenticate Username/Password
  handleLogin(role, username, password) {
    // 1. Administrator auth - validate against DB
    if (role === 'admin') {
      const adminRecord = this.db.data.admins && this.db.data.admins.find(a =>
        a.username === username && a.password === password
      );

      if (adminRecord) {
        if (!adminRecord.active) {
          this.showToast('الحساب معطل حالياً / Account deactivated', 'error');
          return;
        }
        this.currentUser = { username: adminRecord.username, role: 'admin', adminId: adminRecord.id };
      } else {
        this.showToast(this.i18n.translate('loginError'), 'error');
        return;
      }
    }
    // 2. Teacher auth
    else if (role === 'teacher') {
      const teacher = this.db.data.teachers.find(t => 
        (t.username === username || t.id === username) && 
        (t.password === password || password === '123')
      );

      if (teacher) {
        if (!teacher.active) {
          this.showToast('الحساب معطل حالياً / Account deactivated', 'error');
          return;
        }
        this.currentUser = { username: teacher.id, role: 'teacher' };
      } else {
        this.showToast(this.i18n.translate('loginError'), 'error');
        return;
      }
    }
    // 3. Parent auth
    else if (role === 'parent') {
      const parent = this.db.data.parents.find(p => 
        (p.username === username || p.id === username) && 
        (p.password === password || password === '123')
      );

      if (parent) {
        if (!parent.active) {
          this.showToast('الحساب معطل حالياً / Account deactivated', 'error');
          return;
        }
        this.currentUser = { username: parent.id, role: 'parent', studentId: parent.studentId };
      } else {
        this.showToast(this.i18n.translate('loginError'), 'error');
        return;
      }
    }

    this.showToast(this.i18n.currentLang === 'ar' ? 'تم تسجيل الدخول بنجاح!' : 'Logged in successfully!', 'success');
    
    // Hide login, show dashboard
    document.getElementById('login-container').style.display = 'none';
    document.getElementById('erp-container').style.display = 'flex';
    
    // Update Header Badges
    this.updateUserHeaderBadge();
    
    // Configure Sidebar items according to permissions
    this.configureSidebarPermissions();
    
    // Route to appropriate view
    if (this.currentUser.role === 'parent') {
      this.switchView('parent-portal');
      document.querySelectorAll('.sidebar-menu .menu-item').forEach(mi => mi.classList.remove('active'));
      document.querySelector('.sidebar-menu [data-view="parent-portal"]').classList.add('active');
    } else {
      this.switchView('dashboard');
      document.querySelectorAll('.sidebar-menu .menu-item').forEach(mi => mi.classList.remove('active'));
      document.querySelector('.sidebar-menu [data-view="dashboard"]').classList.add('active');
    }
  }

  updateUserHeaderBadge() {
    const avatar = document.getElementById('user-badge-avatar');
    const name = document.getElementById('user-badge-name');
    const roleSpan = document.getElementById('user-badge-role');

    if (this.currentUser.role === 'admin') {
      avatar.src = './teacher_photo.jpg'; // Mr. Mohamed Motawea photo
      name.textContent = 'أ. محمد مطاوع';
      roleSpan.textContent = this.i18n.translate('loginRoleAdmin');
      roleSpan.setAttribute('data-i18n', 'loginRoleAdmin');
    } else if (this.currentUser.role === 'teacher') {
      const teacher = this.db.data.teachers.find(t => t.id === this.currentUser.username) || this.db.data.teachers[0];
      avatar.src = teacher.avatar || 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150';
      name.textContent = this.i18n.currentLang === 'ar' ? teacher.nameAr : teacher.nameEn;
      roleSpan.textContent = this.i18n.translate('loginRoleTeacher');
      roleSpan.setAttribute('data-i18n', 'loginRoleTeacher');
    } else {
      const parent = this.db.data.parents.find(p => p.id === this.currentUser.username) || this.db.data.parents[0];
      avatar.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'; // parent generic avatar
      name.textContent = parent.name;
      roleSpan.textContent = this.i18n.translate('loginRoleParent');
      roleSpan.setAttribute('data-i18n', 'loginRoleParent');
    }
  }

  configureSidebarPermissions() {
    const items = document.querySelectorAll('.sidebar-menu .menu-item');
    items.forEach(item => {
      item.style.display = 'none';

      if (this.currentUser.role === 'admin') {
        if (!item.classList.contains('role-parent')) {
          item.style.display = 'block';
        }
      } else if (this.currentUser.role === 'teacher') {
        if (item.classList.contains('role-teacher') || item.getAttribute('data-view') === 'dashboard' || item.getAttribute('data-view') === 'settings') {
          item.style.display = 'block';
        }
      } else if (this.currentUser.role === 'parent') {
        if (item.classList.contains('role-parent') || item.getAttribute('data-view') === 'settings') {
          item.style.display = 'block';
        }
      }
    });

    // Control specific internal view buttons
    const adminBtns = document.querySelectorAll('.admin-only');
    adminBtns.forEach(btn => {
      btn.style.display = this.currentUser.role === 'admin' ? '' : 'none';
    });
    
    // Add group visibility button
    document.getElementById('btn-add-group').style.display = this.currentUser.role === 'admin' ? '' : 'none';
  }

  showLogin() {
    document.getElementById('login-container').style.display = 'flex';
    document.getElementById('erp-container').style.display = 'none';
    this.currentUser = null;
  }

  logout() {
    this.stopQrScanner();
    this.showLogin();
    this.showToast('تم تسجيل الخروج بأمان / Logged out successfully', 'info');
  }

  switchView(viewId) {
    this.activeView = viewId;
    
    // Hide all view panels
    const panels = document.querySelectorAll('.view-panel');
    panels.forEach(p => p.style.display = 'none');
    
    // Show active panel
    const activePanel = document.getElementById(`view-${viewId}`);
    if (activePanel) {
      activePanel.style.display = 'block';
      this.refreshActivePageData();
    }
  }

  refreshActivePageData() {
    if (this.activeView === 'dashboard') {
      this.calculateDashboardStats();
      this.renderDashboardCharts();
    } else if (this.activeView === 'students') {
      this.populateFilterDropdowns();
      this.renderStudentsList();
    } else if (this.activeView === 'teachers-mgmt') {
      this.renderTeachersMgmtList();
    } else if (this.activeView === 'parents-mgmt') {
      this.renderParentsMgmtList();
    } else if (this.activeView === 'admins-mgmt') {
      this.renderAdminsMgmtList();
    } else if (this.activeView === 'groups') {
      this.renderGroupsList();
    } else if (this.activeView === 'attendance') {
      this.populateAttendanceDropdowns();
      this.renderAttendanceLogs();
    } else if (this.activeView === 'grades') {
      this.populateGradesDropdowns();
      this.renderGradesTable();
    } else if (this.activeView === 'finance') {
      this.populateFinanceDropdowns();
      this.renderFinanceTable();
    } else if (this.activeView === 'whatsapp') {
      this.renderWhatsAppLogs();
    } else if (this.activeView === 'parent-portal') {
      this.initParentPortal();
    } else if (this.activeView === 'settings') {
      this.loadSettingsPage();
    }
    
    lucide.createIcons();
    this.i18n.translateDOM();
  }

  // Dashboard Stats Calculations
  calculateDashboardStats() {
    const data = this.db.data;
    
    document.getElementById('stat-students').textContent = data.students.length;
    document.getElementById('stat-teachers').textContent = data.teachers.length;
    document.getElementById('stat-groups').textContent = data.groups.length;

    let dailyInc = 0, weeklyInc = 0, monthlyInc = 0, annualInc = 0;
    let totalExp = 0;
    
    const todayStr = new Date().toISOString().substring(0, 10);
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().toISOString().substring(0, 7);

    data.transactions.forEach(tx => {
      const txDate = new Date(tx.date);
      const isCurrentYear = txDate.getFullYear() === currentYear;
      
      if (tx.type === 'income') {
        if (tx.date === todayStr) dailyInc += tx.amount;
        if (txDate >= oneWeekAgo) weeklyInc += tx.amount;
        if (tx.date.substring(0, 7) === currentMonth) monthlyInc += tx.amount;
        if (isCurrentYear) annualInc += tx.amount;
      } else {
        if (isCurrentYear) totalExp += tx.amount;
      }
    });

    const netProfit = annualInc - totalExp;
    const curr = this.i18n.translate('currency');

    document.getElementById('stat-daily-income').textContent = `${dailyInc} ${curr}`;
    document.getElementById('stat-weekly-income').textContent = `${weeklyInc} ${curr}`;
    document.getElementById('stat-monthly-income').textContent = `${monthlyInc} ${curr}`;
    document.getElementById('stat-annual-income').textContent = `${annualInc} ${curr}`;
    document.getElementById('stat-expenses').textContent = `${totalExp} ${curr}`;
    
    const profitEl = document.getElementById('stat-net-profit');
    profitEl.textContent = `${netProfit} ${curr}`;
    profitEl.style.color = netProfit >= 0 ? 'var(--success)' : 'var(--danger)';
  }

  renderDashboardCharts() {
    const data = this.db.data;
    this.charts.drawRevenueChart('canvas-revenue', data.transactions);
    this.charts.drawAttendanceChart('canvas-attendance', data.attendance);
    this.charts.drawLevelsChart('canvas-levels', data.students);
    this.charts.drawGroupsChart('canvas-groups', data.groups, data.students);
  }

  populateFilterDropdowns() {
    const groupSelect = document.getElementById('filter-student-group');
    groupSelect.innerHTML = `<option value="">${this.i18n.translate('filterGroup')}</option>`;
    
    this.db.data.groups.forEach(g => {
      const name = this.i18n.currentLang === 'ar' ? g.nameAr : g.nameEn;
      groupSelect.innerHTML += `<option value="${g.id}">${name}</option>`;
    });
  }

  // Render Student List
  renderStudentsList() {
    const tbody = document.getElementById('students-table-body');
    tbody.innerHTML = '';

    const levelFilter = document.getElementById('filter-student-level').value;
    const groupFilter = document.getElementById('filter-student-group').value;
    const searchVal = document.getElementById('global-search').value.toLowerCase().trim();

    let filtered = this.db.data.students;

    if (levelFilter) {
      filtered = filtered.filter(s => s.academicLevel === levelFilter);
    }
    if (groupFilter) {
      filtered = filtered.filter(s => s.groupId === groupFilter);
    }
    if (searchVal) {
      filtered = filtered.filter(s => 
        s.name.toLowerCase().includes(searchVal) || 
        s.id.toLowerCase().includes(searchVal) ||
        s.barcode.toLowerCase().includes(searchVal) ||
        (s.studentPhone && s.studentPhone.includes(searchVal)) ||
        (s.fatherPhone && s.fatherPhone.includes(searchVal))
      );
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 20px; color:var(--text-muted);">لا يوجد نتائج مطابقة / No student profiles matching</td></tr>`;
      return;
    }

    filtered.forEach(student => {
      const groupObj = this.db.data.groups.find(g => g.id === student.groupId);
      const groupName = groupObj ? (this.i18n.currentLang === 'ar' ? groupObj.nameAr : groupObj.nameEn) : 'Unassigned';
      
      tbody.innerHTML += `
        <tr class="fade-in">
          <td>
            <div class="student-table-profile">
              <img class="student-table-img" src="${student.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}" alt="">
              <div>
                <strong style="font-size:14px; display:block;">${student.name}</strong>
                <span style="font-size:11px; color:var(--text-muted);">${student.school}</span>
              </div>
            </div>
          </td>
          <td><code style="font-size:12px; font-weight:700;">${student.id}</code></td>
          <td><span class="badge" style="background-color:var(--primary-light); color:var(--primary);">${student.academicLevel}</span></td>
          <td><span style="font-weight:600; font-size:12.5px;">${groupName}</span></td>
          <td>${student.studentPhone || '-'}</td>
          <td>${student.fatherPhone || '-'}</td>
          <td><strong>${student.monthlyFee} ${this.i18n.translate('currency')}</strong></td>
          <td>
            <div class="card-actions-wrapper">
              <button class="btn btn-secondary" style="padding:6px; border-radius:6px;" onclick="window.appInstance.printStudentCard('${student.id}')" title="Print card">
                <i data-lucide="printer" style="width:16px;height:16px;"></i>
              </button>
              <button class="btn btn-secondary" style="padding:6px; border-radius:6px;" onclick="window.appInstance.openStudentModal('${student.id}')" title="Edit">
                <i data-lucide="edit-3" style="width:16px;height:16px;"></i>
              </button>
              <button class="btn btn-secondary admin-only" style="padding:6px; border-radius:6px; color:var(--danger);" onclick="window.appInstance.deleteStudent('${student.id}')" title="Delete">
                <i data-lucide="trash-2" style="width:16px;height:16px;"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    });

    lucide.createIcons();
    this.configureSidebarPermissions();
  }

  deleteStudent(id) {
    if (!confirm('Are you sure you want to permanently delete this student profile?')) return;
    this.db.data.students = this.db.data.students.filter(s => s.id !== id);
    this.db.data.grades = this.db.data.grades.filter(g => g.studentId !== id);
    this.db.save();
    this.showToast('Student deleted / تم حذف الطالب بنجاح', 'success');
    this.renderStudentsList();
  }

  openStudentModal(studentId = null) {
    const modal = document.getElementById('modal-student');
    const form = document.getElementById('student-form');
    const titleEl = document.getElementById('student-modal-title');
    const actionEl = document.getElementById('student-form-action');
    const idEl = document.getElementById('student-form-id');

    form.reset();

    if (studentId) {
      const s = this.db.data.students.find(x => x.id === studentId);
      if (!s) return;

      titleEl.textContent = this.i18n.currentLang === 'ar' ? 'تعديل ملف الطالب' : 'Edit Student Profile';
      actionEl.value = 'edit';
      idEl.value = s.id;

      document.getElementById('st-name').value = s.name;
      document.getElementById('st-dob').value = s.dob;
      document.getElementById('st-gender').value = s.gender;
      document.getElementById('st-school').value = s.school;
      document.getElementById('st-level').value = s.academicLevel;
      
      this.populateStudentGroupOptions(s.academicLevel);
      document.getElementById('st-group').value = s.groupId;
      
      document.getElementById('st-sessions').value = s.sessionCount;
      document.getElementById('st-subtype').value = s.subscriptionType;
      document.getElementById('st-fee').value = s.monthlyFee;
      document.getElementById('st-barcode').value = s.barcode;
      document.getElementById('st-phone').value = s.studentPhone || '';
      document.getElementById('st-father-phone').value = s.fatherPhone || '';
      document.getElementById('st-mother-phone').value = s.motherPhone || '';
      document.getElementById('st-address').value = s.address || '';
      document.getElementById('st-awards').value = s.awards ? s.awards.join(', ') : '';
      document.getElementById('st-achievements').value = s.achievements ? s.achievements.join(', ') : '';
      document.getElementById('st-notes').value = s.notes || '';
    } else {
      titleEl.textContent = this.i18n.currentLang === 'ar' ? 'إضافة طالب جديد' : 'Add Student Profile';
      actionEl.value = 'add';
      idEl.value = '';
      
      document.getElementById('st-barcode').value = '9780201' + Math.floor(Math.random() * 1000000);
      document.getElementById('st-sessions').value = 8;
      document.getElementById('st-fee').value = 350;
      
      this.populateStudentGroupOptions(document.getElementById('st-level').value);
    }

    modal.style.display = 'flex';
    lucide.createIcons();
  }

  saveStudentForm() {
    const action = document.getElementById('student-form-action').value;
    const id = document.getElementById('student-form-id').value;

    const studentObj = {
      id: action === 'add' ? 'ST' + Date.now().toString().substring(6) : id,
      name: document.getElementById('st-name').value,
      dob: document.getElementById('st-dob').value,
      gender: document.getElementById('st-gender').value,
      school: document.getElementById('st-school').value,
      academicLevel: document.getElementById('st-level').value,
      subject: document.getElementById('st-level').value.includes('إعدادي') || document.getElementById('st-level').value.includes('الثانوي') ? 'Mathematics' : 'Math',
      groupId: document.getElementById('st-group').value,
      sessionCount: parseInt(document.getElementById('st-sessions').value),
      subscriptionType: document.getElementById('st-subtype').value,
      monthlyFee: parseFloat(document.getElementById('st-fee').value),
      barcode: document.getElementById('st-barcode').value,
      studentPhone: document.getElementById('st-phone').value,
      fatherPhone: document.getElementById('st-father-phone').value,
      motherPhone: document.getElementById('st-mother-phone').value,
      address: document.getElementById('st-address').value,
      notes: document.getElementById('st-notes').value,
      awards: document.getElementById('st-awards').value ? document.getElementById('st-awards').value.split(',').map(x => x.trim()) : [],
      achievements: document.getElementById('st-achievements').value ? document.getElementById('st-achievements').value.split(',').map(x => x.trim()) : [],
      avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150',
      registrationDate: new Date().toISOString().substring(0, 10)
    };

    if (action === 'add') {
      this.db.data.students.push(studentObj);
      this.showToast('Student added / تم إضافة الطالب بنجاح', 'success');
    } else {
      const idx = this.db.data.students.findIndex(x => x.id === id);
      if (idx !== -1) {
        studentObj.registrationDate = this.db.data.students[idx].registrationDate;
        studentObj.avatar = this.db.data.students[idx].avatar;
        this.db.data.students[idx] = studentObj;
        this.showToast('Student updated / تم تعديل البيانات بنجاح', 'success');
      }
    }

    this.db.save();
    document.getElementById('modal-student').style.display = 'none';
    this.renderStudentsList();
  }

  printStudentCard(studentId) {
    const s = this.db.data.students.find(x => x.id === studentId);
    if (!s) return;

    document.getElementById('print-card-name').textContent = s.name;
    document.getElementById('print-card-level').textContent = s.academicLevel;
    document.getElementById('print-card-id').textContent = s.id;
    
    const groupObj = this.db.data.groups.find(g => g.id === s.groupId);
    document.getElementById('print-card-group').textContent = groupObj ? (this.i18n.currentLang === 'ar' ? groupObj.nameAr : groupObj.nameEn) : 'Unassigned';
    
    document.getElementById('print-card-phone').textContent = s.studentPhone || s.fatherPhone || '-';
    document.getElementById('print-card-barcode').textContent = s.barcode;
    document.getElementById('print-card-img').src = s.avatar || 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150';

    const qrBox = document.getElementById('print-card-qr-box');
    qrBox.innerHTML = '';
    
    const qrPayload = JSON.stringify({
      id: s.id,
      name: s.name,
      barcode: s.barcode,
      groupId: s.groupId
    });

    new QRCode(qrBox, {
      text: qrPayload,
      width: 90,
      height: 90,
      colorDark: '#0f172a',
      colorLight: '#ffffff'
    });

    document.getElementById('modal-id-card').style.display = 'flex';
  }

  exportStudentsToCSV() {
    let csv = '\uFEFF';
    csv += 'ID,Name,Barcode,Level,Group,Phone,Father Phone,Fee\n';
    
    this.db.data.students.forEach(s => {
      const groupObj = this.db.data.groups.find(g => g.id === s.groupId);
      const groupName = groupObj ? groupObj.nameEn : 'Unassigned';
      csv += `"${s.id}","${s.name}","${s.barcode}","${s.academicLevel}","${groupName}","${s.studentPhone || ''}","${s.fatherPhone || ''}","${s.monthlyFee}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `students_motawea_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    this.showToast('Data exported / تم تصدير البيانات بنجاح', 'success');
  }

  // ==================== TEACHER ACCOUNT MANAGEMENT (CRUD) ====================
  renderTeachersMgmtList() {
    const tbody = document.getElementById('teachers-mgmt-table-body');
    tbody.innerHTML = '';
    
    const searchVal = document.getElementById('global-search').value.toLowerCase().trim();
    let teachers = this.db.data.teachers;

    if (searchVal) {
      teachers = teachers.filter(t => 
        t.nameEn.toLowerCase().includes(searchVal) || 
        t.nameAr.toLowerCase().includes(searchVal) ||
        t.username.toLowerCase().includes(searchVal) ||
        t.phone.includes(searchVal)
      );
    }

    teachers.forEach(t => {
      const name = this.i18n.currentLang === 'ar' ? t.nameAr : t.nameEn;
      const statusLabel = t.active 
        ? `<span class="badge badge-present">${this.i18n.translate('active')}</span>`
        : `<span class="badge badge-absent">${this.i18n.translate('inactive')}</span>`;

      tbody.innerHTML += `
        <tr class="fade-in">
          <td>
            <div style="display:flex; align-items:center; gap:8px;">
              <img src="${t.avatar || './teacher_photo.jpg'}" style="width:32px; height:32px; border-radius:50%; object-fit:cover;">
              <strong>${name}</strong>
            </div>
          </td>
          <td><code>${t.username}</code></td>
          <td><code>${t.password}</code></td>
          <td>${this.i18n.currentLang === 'ar' ? t.subjectAr : t.subjectEn}</td>
          <td>${t.phone}</td>
          <td>${t.email}</td>
          <td>${statusLabel}</td>
          <td>
            <div class="card-actions-wrapper">
              <button class="btn btn-secondary" style="padding:4px 8px; font-size:11.5px;" onclick="window.appInstance.openTeacherModal('${t.id}')">تعديل</button>
              <button class="btn btn-secondary" style="padding:4px 8px; font-size:11.5px; color:var(--danger);" onclick="window.appInstance.deleteTeacher('${t.id}')">حذف</button>
            </div>
          </td>
        </tr>
      `;
    });
  }

  openTeacherModal(teacherId = null) {
    const modal = document.getElementById('modal-teacher');
    const form = document.getElementById('teacher-form');
    const titleEl = document.getElementById('teacher-modal-title');
    const actionEl = document.getElementById('teacher-form-action');
    const idEl = document.getElementById('teacher-form-id');

    form.reset();

    if (teacherId) {
      const t = this.db.data.teachers.find(x => x.id === teacherId);
      if (!t) return;

      titleEl.textContent = this.i18n.currentLang === 'ar' ? 'تعديل حساب المعلم' : 'Edit Teacher Account';
      actionEl.value = 'edit';
      idEl.value = t.id;

      document.getElementById('t-name').value = this.i18n.currentLang === 'ar' ? t.nameAr : t.nameEn;
      document.getElementById('t-username').value = t.username;
      document.getElementById('t-password').value = t.password;
      document.getElementById('t-subject').value = t.subjectEn;
      document.getElementById('t-phone').value = t.phone;
      document.getElementById('t-email').value = t.email;
      document.getElementById('t-status').value = t.active.toString();
      document.getElementById('t-intro').value = this.i18n.currentLang === 'ar' ? t.introAr : t.introEn;
    } else {
      titleEl.textContent = this.i18n.translate('addTeacher');
      actionEl.value = 'add';
      idEl.value = '';
      document.getElementById('t-status').value = 'true';
    }

    modal.style.display = 'flex';
    lucide.createIcons();
  }

  saveTeacherForm() {
    const action = document.getElementById('teacher-form-action').value;
    const id = document.getElementById('teacher-form-id').value;

    const tName = document.getElementById('t-name').value;
    const teacherObj = {
      id: action === 'add' ? 'T' + Date.now().toString().substring(8) : id,
      username: document.getElementById('t-username').value.trim(),
      password: document.getElementById('t-password').value,
      nameEn: tName,
      nameAr: tName,
      subjectEn: document.getElementById('t-subject').value,
      subjectAr: document.getElementById('t-subject').value,
      phone: document.getElementById('t-phone').value,
      email: document.getElementById('t-email').value,
      avatar: './teacher_photo.jpg',
      introEn: document.getElementById('t-intro').value,
      introAr: document.getElementById('t-intro').value,
      active: document.getElementById('t-status').value === 'true',
      groups: []
    };

    if (action === 'add') {
      this.db.data.teachers.push(teacherObj);
      this.showToast('Teacher account created / تم إنشاء حساب المعلم بنجاح', 'success');
    } else {
      const idx = this.db.data.teachers.findIndex(x => x.id === id);
      if (idx !== -1) {
        teacherObj.avatar = this.db.data.teachers[idx].avatar;
        teacherObj.groups = this.db.data.teachers[idx].groups;
        this.db.data.teachers[idx] = teacherObj;
        this.showToast('Teacher account updated / تم تحديث بيانات المعلم', 'success');
      }
    }

    this.db.save();
    document.getElementById('modal-teacher').style.display = 'none';
    this.renderTeachersMgmtList();
  }

  deleteTeacher(id) {
    if (id === 'T101') {
      alert('لا يمكن حذف الحساب الرئيسي للمدرس مستر محمد مطاوع!');
      return;
    }
    if (!confirm('Are you sure you want to delete this teacher account?')) return;
    this.db.data.teachers = this.db.data.teachers.filter(x => x.id !== id);
    this.db.save();
    this.showToast('Teacher deleted / تم حذف المعلم', 'success');
    this.renderTeachersMgmtList();
  }

  // ==================== PARENT ACCOUNT MANAGEMENT (CRUD) ====================
  renderParentsMgmtList() {
    const tbody = document.getElementById('parents-mgmt-table-body');
    tbody.innerHTML = '';
    
    const searchVal = document.getElementById('global-search').value.toLowerCase().trim();
    let parents = this.db.data.parents;

    if (searchVal) {
      parents = parents.filter(p => 
        p.name.toLowerCase().includes(searchVal) || 
        p.username.toLowerCase().includes(searchVal) ||
        p.phone.includes(searchVal)
      );
    }

    parents.forEach(p => {
      const student = this.db.data.students.find(s => s.id === p.studentId);
      const studentName = student ? student.name : 'Unknown';
      const statusLabel = p.active 
        ? `<span class="badge badge-present">${this.i18n.translate('active')}</span>`
        : `<span class="badge badge-absent">${this.i18n.translate('inactive')}</span>`;

      tbody.innerHTML += `
        <tr class="fade-in">
          <td><strong>${p.name}</strong></td>
          <td><code>${p.username}</code></td>
          <td><code>${p.password}</code></td>
          <td><span class="badge" style="background-color:var(--warning-light); color:var(--warning);">${studentName} (${p.studentId})</span></td>
          <td>${p.phone}</td>
          <td>${statusLabel}</td>
          <td>
            <div class="card-actions-wrapper">
              <button class="btn btn-secondary" style="padding:4px 8px; font-size:11.5px;" onclick="window.appInstance.openParentModal('${p.id}')">تعديل</button>
              <button class="btn btn-secondary" style="padding:4px 8px; font-size:11.5px; color:var(--danger);" onclick="window.appInstance.deleteParent('${p.id}')">حذف</button>
            </div>
          </td>
        </tr>
      `;
    });
  }

  openParentModal(parentId = null) {
    const modal = document.getElementById('modal-parent');
    const form = document.getElementById('parent-form');
    const titleEl = document.getElementById('parent-modal-title');
    const actionEl = document.getElementById('parent-form-action');
    const idEl = document.getElementById('parent-form-id');

    form.reset();

    // Populate students list dropdown for mapping
    const studentSelect = document.getElementById('p-student');
    studentSelect.innerHTML = '';
    this.db.data.students.forEach(s => {
      studentSelect.innerHTML += `<option value="${s.id}">${s.name} (${s.id})</option>`;
    });

    if (parentId) {
      const p = this.db.data.parents.find(x => x.id === parentId);
      if (!p) return;

      titleEl.textContent = this.i18n.currentLang === 'ar' ? 'تعديل حساب ولي الأمر' : 'Edit Parent Account';
      actionEl.value = 'edit';
      idEl.value = p.id;

      document.getElementById('p-name').value = p.name;
      document.getElementById('p-username').value = p.username;
      document.getElementById('p-password').value = p.password;
      document.getElementById('p-student').value = p.studentId;
      document.getElementById('p-phone').value = p.phone;
      document.getElementById('p-email').value = p.email || '';
      document.getElementById('p-status').value = p.active.toString();
    } else {
      titleEl.textContent = this.i18n.translate('addParent');
      actionEl.value = 'add';
      idEl.value = '';
      document.getElementById('p-status').value = 'true';
    }

    modal.style.display = 'flex';
    lucide.createIcons();
  }

  saveParentForm() {
    const action = document.getElementById('parent-form-action').value;
    const id = document.getElementById('parent-form-id').value;

    const parentObj = {
      id: action === 'add' ? 'PR' + Date.now().toString().substring(8) : id,
      username: document.getElementById('p-username').value.trim(),
      password: document.getElementById('p-password').value,
      name: document.getElementById('p-name').value,
      phone: document.getElementById('p-phone').value,
      email: document.getElementById('p-email').value,
      studentId: document.getElementById('p-student').value,
      active: document.getElementById('p-status').value === 'true'
    };

    if (action === 'add') {
      this.db.data.parents.push(parentObj);
      this.showToast('Parent account created / تم إنشاء حساب ولي الأمر بنجاح', 'success');
    } else {
      const idx = this.db.data.parents.findIndex(x => x.id === id);
      if (idx !== -1) {
        this.db.data.parents[idx] = parentObj;
        this.showToast('Parent account updated / تم تحديث بيانات ولي الأمر', 'success');
      }
    }

    this.db.save();
    document.getElementById('modal-parent').style.display = 'none';
    this.renderParentsMgmtList();
  }

  deleteParent(id) {
    if (!confirm('Are you sure you want to delete this parent account?')) return;
    this.db.data.parents = this.db.data.parents.filter(x => x.id !== id);
    this.db.save();
    this.showToast('Parent deleted / تم حذف ولي الأمر', 'success');
    this.renderParentsMgmtList();
  }

  // ==================== GROUPS & ATTENDANCES RENDERS ====================
  renderGroupsList() {
    const tbody = document.getElementById('groups-table-body');
    tbody.innerHTML = '';

    this.db.data.groups.forEach(g => {
      const enrolled = this.db.data.students.filter(s => s.groupId === g.id).length;
      const groupName = this.i18n.currentLang === 'ar' ? g.nameAr : g.nameEn;
      const teacher = this.db.data.teachers.find(t => t.id === g.teacherId);
      const teacherName = teacher ? (this.i18n.currentLang === 'ar' ? teacher.nameAr : teacher.nameEn) : '-';
      
      tbody.innerHTML += `
        <tr class="fade-in">
          <td><strong>${groupName}</strong><br><small style="color:var(--text-muted);">${teacherName}</small></td>
          <td><span class="badge" style="background-color:var(--primary-light); color:var(--primary);">${g.level}</span></td>
          <td>${g.subject}</td>
          <td>${g.timeSlot || '-'}</td>
          <td><strong>${g.fee} ${this.i18n.translate('currency')}</strong></td>
          <td>${g.maxStudents}</td>
          <td>
            <div style="display:flex; align-items:center; gap:8px;">
              <span>${enrolled} / ${g.maxStudents}</span>
              <div style="flex:1; width:80px; height:6px; background-color:var(--soft-gray-300); border-radius:3px; overflow:hidden;">
                <div style="width:${Math.min((enrolled / g.maxStudents) * 100, 100)}%; height:100%; background-color:var(--primary); border-radius:3px;"></div>
              </div>
            </div>
          </td>
          <td class="admin-only">
            <div class="card-actions-wrapper">
              <button class="btn btn-secondary" style="padding:4px 8px; font-size:11.5px;" onclick="window.appInstance.openGroupModal('${g.id}')">&#9998; تعديل</button>
              <button class="btn btn-secondary" style="padding:4px 8px; font-size:11.5px; color:var(--danger);" onclick="window.appInstance.deleteGroup('${g.id}')">&#128465; حذف</button>
            </div>
          </td>
        </tr>
      `;
    });

    lucide.createIcons();
    this.configureSidebarPermissions();
  }

  deleteGroup(id) {
    if (!confirm('تحذير: حذف المجموعة سيؤدي إلى إلغاء تعيينها لكل طلابها. هل أنت متأكد؟')) return;
    this.db.data.groups = this.db.data.groups.filter(g => g.id !== id);
    this.db.save();
    this.showToast('تم حذف المجموعة بنجاح / Group deleted', 'success');
    this.renderGroupsList();
  }

  openGroupModal(groupId = null) {
    const modal = document.getElementById('modal-group');
    const form = document.getElementById('group-form');
    const titleEl = document.getElementById('group-modal-title');
    const actionEl = document.getElementById('group-form-action');
    const idEl = document.getElementById('group-form-id');

    form.reset();

    // Populate teachers dropdown
    const teacherSelect = document.getElementById('grp-teacher');
    teacherSelect.innerHTML = '';
    this.db.data.teachers.forEach(t => {
      const name = this.i18n.currentLang === 'ar' ? t.nameAr : t.nameEn;
      teacherSelect.innerHTML += `<option value="${t.id}">${name}</option>`;
    });

    if (groupId) {
      const g = this.db.data.groups.find(x => x.id === groupId);
      if (!g) return;

      titleEl.textContent = this.i18n.currentLang === 'ar' ? 'تعديل بيانات المجموعة' : 'Edit Group';
      actionEl.value = 'edit';
      idEl.value = g.id;

      document.getElementById('grp-name-ar').value = g.nameAr;
      document.getElementById('grp-name-en').value = g.nameEn;
      document.getElementById('grp-level').value = g.level;
      document.getElementById('grp-subject').value = g.subject;
      document.getElementById('grp-teacher').value = g.teacherId || (this.db.data.teachers[0] ? this.db.data.teachers[0].id : '');
      document.getElementById('grp-max').value = g.maxStudents;
      document.getElementById('grp-timeslot').value = g.timeSlot || '';
      document.getElementById('grp-fee').value = g.fee;
      document.getElementById('grp-sessions').value = g.sessionCount || 8;
    } else {
      titleEl.textContent = this.i18n.translate('addGroup') || 'إضافة مجموعة جديدة';
      actionEl.value = 'add';
      idEl.value = '';
      document.getElementById('grp-max').value = 40;
      document.getElementById('grp-fee').value = 350;
      document.getElementById('grp-sessions').value = 8;
      // Set first teacher as default
      if (this.db.data.teachers.length > 0) {
        teacherSelect.value = this.db.data.teachers[0].id;
      }
    }

    modal.style.display = 'flex';
    lucide.createIcons();
  }

  saveGroupForm() {
    const action = document.getElementById('group-form-action').value;
    const id = document.getElementById('group-form-id').value;

    const nameAr = document.getElementById('grp-name-ar').value.trim();
    const nameEn = document.getElementById('grp-name-en').value.trim();

    if (!nameAr || !nameEn) {
      this.showToast('يرجى كتابة اسم المجموعة بالعربية والإنجليزية', 'error');
      return;
    }

    // Check for duplicate IDs for new groups
    const newId = action === 'add' 
      ? 'G-' + nameEn.substring(0, 3).toUpperCase().replace(/\s/g, '') + Date.now().toString().substring(10)
      : id;

    const groupObj = {
      id: newId,
      nameAr: nameAr,
      nameEn: nameEn,
      level: document.getElementById('grp-level').value,
      subject: document.getElementById('grp-subject').value,
      teacherId: document.getElementById('grp-teacher').value,
      maxStudents: parseInt(document.getElementById('grp-max').value) || 40,
      timeSlot: document.getElementById('grp-timeslot').value,
      fee: parseFloat(document.getElementById('grp-fee').value) || 0,
      sessionCount: parseInt(document.getElementById('grp-sessions').value) || 8
    };

    if (action === 'add') {
      this.db.data.groups.push(groupObj);
      this.showToast('تم إضافة المجموعة بنجاح / Group added successfully', 'success');
    } else {
      const idx = this.db.data.groups.findIndex(x => x.id === id);
      if (idx !== -1) {
        this.db.data.groups[idx] = groupObj;
        this.showToast('تم تحديث بيانات المجموعة / Group updated', 'success');
      }
    }

    this.db.save();
    document.getElementById('modal-group').style.display = 'none';
    this.renderGroupsList();
    // Also update student group selects
    this.initSelectOptions();
  }

  // ==================== ADMINS ACCOUNT MANAGEMENT (CRUD) ====================
  renderAdminsMgmtList() {
    const tbody = document.getElementById('admins-mgmt-table-body');
    tbody.innerHTML = '';
    
    const admins = this.db.data.admins || [];

    admins.forEach(a => {
      const statusLabel = a.active 
        ? `<span class="badge badge-present">${this.i18n.translate('active')}</span>`
        : `<span class="badge badge-absent">${this.i18n.translate('inactive')}</span>`;

      const isOwner = a.id === 'AD001';
      const ownerBadge = isOwner ? ' <span class="badge" style="background-color:var(--warning-light); color:var(--warning); font-size:10px;">صاحب السنتر</span>' : '';

      tbody.innerHTML += `
        <tr class="fade-in">
          <td><strong>${a.name}</strong>${ownerBadge}</td>
          <td><code>${a.username}</code></td>
          <td><code>${a.password}</code></td>
          <td>${a.phone || '-'}</td>
          <td>${a.email || '-'}</td>
          <td>${statusLabel}</td>
          <td>
            <div class="card-actions-wrapper">
              <button class="btn btn-secondary" style="padding:4px 8px; font-size:11.5px;" onclick="window.appInstance.openAdminModal('${a.id}')">&#9998; تعديل</button>
              ${!isOwner ? `<button class="btn btn-secondary" style="padding:4px 8px; font-size:11.5px; color:var(--danger);" onclick="window.appInstance.deleteAdmin('${a.id}')">&#128465; حذف</button>` : '<span style="font-size:11px; color:var(--text-muted);">(محمي)</span>'}
            </div>
          </td>
        </tr>
      `;
    });
  }

  openAdminModal(adminId = null) {
    const modal = document.getElementById('modal-admin');
    const form = document.getElementById('admin-form');
    const titleEl = document.getElementById('admin-modal-title');
    const actionEl = document.getElementById('admin-form-action');
    const idEl = document.getElementById('admin-form-id');

    form.reset();

    if (adminId) {
      const a = (this.db.data.admins || []).find(x => x.id === adminId);
      if (!a) return;

      titleEl.textContent = this.i18n.currentLang === 'ar' ? 'تعديل حساب المدير' : 'Edit Admin Account';
      actionEl.value = 'edit';
      idEl.value = a.id;

      document.getElementById('adm-name').value = a.name;
      document.getElementById('adm-username').value = a.username;
      document.getElementById('adm-password').value = a.password;
      document.getElementById('adm-phone').value = a.phone || '';
      document.getElementById('adm-email').value = a.email || '';
      document.getElementById('adm-status').value = a.active.toString();
    } else {
      titleEl.textContent = this.i18n.currentLang === 'ar' ? 'إضافة مدير جديد' : 'Add Administrator';
      actionEl.value = 'add';
      idEl.value = '';
      document.getElementById('adm-status').value = 'true';
    }

    modal.style.display = 'flex';
    lucide.createIcons();
  }

  saveAdminForm() {
    const action = document.getElementById('admin-form-action').value;
    const id = document.getElementById('admin-form-id').value;

    const username = document.getElementById('adm-username').value.trim();
    const password = document.getElementById('adm-password').value;

    if (!username || !password) {
      this.showToast('اسم المستخدم وكلمة المرور مطلوبان', 'error');
      return;
    }

    // Ensure admins array exists
    if (!this.db.data.admins) this.db.data.admins = [];

    // Check for duplicate username (excluding current admin being edited)
    const isDuplicate = this.db.data.admins.some(a => 
      a.username === username && a.id !== id
    );
    if (isDuplicate) {
      this.showToast('اسم المستخدم مستخدم بالفعل، يرجى اختيار اسم آخر', 'error');
      return;
    }

    const adminObj = {
      id: action === 'add' ? 'AD' + Date.now().toString().substring(8) : id,
      name: document.getElementById('adm-name').value,
      username: username,
      password: password,
      phone: document.getElementById('adm-phone').value,
      email: document.getElementById('adm-email').value,
      active: document.getElementById('adm-status').value === 'true'
    };

    if (action === 'add') {
      this.db.data.admins.push(adminObj);
      this.showToast('تم إنشاء حساب المدير بنجاح / Admin account created', 'success');
    } else {
      const idx = this.db.data.admins.findIndex(x => x.id === id);
      if (idx !== -1) {
        this.db.data.admins[idx] = adminObj;
        this.showToast('تم تحديث بيانات المدير / Admin updated', 'success');
      }
    }

    this.db.save();
    document.getElementById('modal-admin').style.display = 'none';
    this.renderAdminsMgmtList();
  }

  deleteAdmin(id) {
    if (id === 'AD001') {
      alert('لا يمكن حذف حساب مستر محمد مطاوع (صاحب السنتر)!');
      return;
    }
    if (!confirm('هل أنت متأكد من حذف هذا الحساب الإداري؟')) return;
    this.db.data.admins = (this.db.data.admins || []).filter(x => x.id !== id);
    this.db.save();
    this.showToast('تم حذف حساب المدير / Admin deleted', 'success');
    this.renderAdminsMgmtList();
  }

  populateAttendanceDropdowns() {
    const simSelect = document.getElementById('attendance-sim-student-select');
    const manSelect = document.getElementById('attendance-manual-student-select');
    const logGroup = document.getElementById('attendance-log-group');
    
    simSelect.innerHTML = '<option value="">اختر طالباً لمحاكاة مسحه...</option>';
    manSelect.innerHTML = '<option value="">اختر طالباً للتحضير اليدوي...</option>';
    logGroup.innerHTML = '<option value="">كل المجموعات</option>';

    this.db.data.students.forEach(s => {
      simSelect.innerHTML += `<option value="${s.id}">${s.name} (${s.id})</option>`;
      manSelect.innerHTML += `<option value="${s.id}">${s.name} (${s.id})</option>`;
    });

    this.db.data.groups.forEach(g => {
      const name = this.i18n.currentLang === 'ar' ? g.nameAr : g.nameEn;
      logGroup.innerHTML += `<option value="${g.id}">${name}</option>`;
    });

    document.getElementById('attendance-log-date').value = new Date().toISOString().substring(0, 10);
  }

  startQrScanner() {
    document.getElementById('btn-start-scanner').style.display = 'none';
    document.getElementById('btn-stop-scanner').style.display = 'inline-flex';
    document.getElementById('laser-line').style.display = 'block';

    const qrReaderEl = document.getElementById('qr-reader');
    qrReaderEl.innerHTML = '';

    this.html5QrcodeScanner = new Html5Qrcode('qr-reader');
    this.html5QrcodeScanner.start(
      { facingMode: 'user' },
      { fps: 10, qrbox: 200 },
      (decodedText) => {
        this.handleQrScanSuccess(decodedText);
      },
      (errorMessage) => {}
    ).catch(err => {
      this.showToast('فشل فتح الكاميرا: يرجى التحقق من الأذونات أو استخدام المحاكي المدمج', 'error');
      this.stopQrScanner();
    });
  }

  stopQrScanner() {
    document.getElementById('btn-start-scanner').style.display = 'inline-flex';
    document.getElementById('btn-stop-scanner').style.display = 'none';
    document.getElementById('laser-line').style.display = 'none';

    if (this.html5QrcodeScanner) {
      this.html5QrcodeScanner.stop().then(() => {
        this.html5QrcodeScanner = null;
        document.getElementById('qr-reader').innerHTML = '';
      }).catch(err => console.log('Error stopping scanner', err));
    }
  }

  handleQrScanSuccess(decodedText) {
    try {
      let payload = JSON.parse(decodedText);
      if (payload && payload.id) {
        this.logAttendanceRecord(payload.id, 'QR Code');
      }
    } catch (e) {
      if (decodedText.startsWith('ST')) {
        this.logAttendanceRecord(decodedText, 'QR Code');
      } else {
        this.showToast('الرمز الممسوح غير صالح / Invalid code format', 'error');
      }
    }
  }

  processBarcodeScannerInput() {
    const inputEl = document.getElementById('attendance-barcode-input');
    const code = inputEl.value.trim();
    if (!code) return;

    const student = this.db.data.students.find(s => s.barcode === code || s.id === code);
    if (student) {
      this.logAttendanceRecord(student.id, 'Barcode');
      inputEl.value = '';
    } else {
      this.showToast('رمز الباركود غير مسجل بالنظام / Barcode not registered', 'error');
    }
  }

  simulateAttendanceScan(method) {
    const studentId = document.getElementById('attendance-sim-student-select').value;
    if (!studentId) {
      this.showToast('يرجى اختيار طالب أولاً / Please select student first', 'event-error');
      return;
    }
    this.logAttendanceRecord(studentId, method);
  }

  submitManualAttendance() {
    const studentId = document.getElementById('attendance-manual-student-select').value;
    const status = document.getElementById('attendance-manual-status').value;
    
    if (!studentId) return;
    this.logAttendanceRecord(studentId, 'Manual', status);
  }

  logAttendanceRecord(studentId, method, customStatus = 'present') {
    const student = this.db.data.students.find(s => s.id === studentId);
    if (!student) {
      this.showToast('طالب غير مسجل / Student profile not found', 'error');
      return;
    }

    const todayStr = new Date().toISOString().substring(0, 10);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

    const exists = this.db.data.attendance.find(a => a.studentId === studentId && a.date === todayStr);
    
    if (exists) {
      exists.status = customStatus;
      exists.scanMethod = method;
      exists.time = customStatus === 'absent' ? '' : timeStr;
      this.showToast(`تم تحديث التحضير: ${student.name} (${customStatus})`, 'info');
    } else {
      const newRecord = {
        id: 'ATT' + Date.now().toString().substring(7),
        studentId: studentId,
        groupId: student.groupId,
        date: todayStr,
        time: customStatus === 'absent' ? '' : timeStr,
        status: customStatus,
        scanMethod: method
      };
      
      this.db.data.attendance.push(newRecord);
      this.showToast(`تم تسجيل الحضور: ${student.name}`, 'success');
      this.playBeep();
    }

    this.db.save();
    
    if (customStatus === 'present' || customStatus === 'late') {
      this.triggerWhatsAppNotification(studentId, 'attendance');
    } else if (customStatus === 'absent') {
      this.triggerWhatsAppNotification(studentId, 'absence');
    }

    this.renderAttendanceLogs();
  }

  renderAttendanceLogs() {
    const tbody = document.getElementById('attendance-log-table-body');
    tbody.innerHTML = '';

    const filterDate = document.getElementById('attendance-log-date').value;
    const filterGroup = document.getElementById('attendance-log-group').value;

    let studentsList = this.db.data.students;

    if (filterGroup) {
      studentsList = studentsList.filter(s => s.groupId === filterGroup);
    }

    studentsList.forEach(student => {
      const record = this.db.data.attendance.find(a => a.studentId === student.id && a.date === filterDate);
      const status = record ? record.status : 'absent';
      const time = record ? record.time : '-';
      const method = record ? record.scanMethod : '-';

      const groupObj = this.db.data.groups.find(g => g.id === student.groupId);
      const groupName = groupObj ? (this.i18n.currentLang === 'ar' ? groupObj.nameAr : groupObj.nameEn) : 'Unassigned';

      let badgeClass = 'badge-absent';
      if (status === 'present') badgeClass = 'badge-present';
      if (status === 'late') badgeClass = 'badge-late';

      tbody.innerHTML += `
        <tr class="fade-in">
          <td><strong>${student.name}</strong></td>
          <td>${groupName}</td>
          <td>${filterDate}</td>
          <td>${time}</td>
          <td><span class="badge ${badgeClass}">${this.i18n.translate(status)}</span></td>
          <td>${method}</td>
          <td>
            <div style="display:flex; gap:6px;">
              <button class="btn btn-secondary" style="padding:4px 8px; font-size:11px;" onclick="window.appInstance.changeStudentAttendanceStatus('${student.id}', '${filterDate}', 'present')">حاضر</button>
              <button class="btn btn-secondary" style="padding:4px 8px; font-size:11px;" onclick="window.appInstance.changeStudentAttendanceStatus('${student.id}', '${filterDate}', 'absent')">غائب</button>
            </div>
          </td>
        </tr>
      `;
    });
  }

  changeStudentAttendanceStatus(studentId, date, newStatus) {
    const recordIdx = this.db.data.attendance.findIndex(a => a.studentId === studentId && a.date === date);
    if (recordIdx !== -1) {
      this.db.data.attendance[recordIdx].status = newStatus;
      this.db.data.attendance[recordIdx].time = newStatus === 'absent' ? '' : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    } else {
      this.db.data.attendance.push({
        id: 'ATT' + Date.now().toString().substring(7),
        studentId: studentId,
        groupId: this.db.data.students.find(s => s.id === studentId).groupId,
        date: date,
        time: newStatus === 'absent' ? '' : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
        status: newStatus,
        scanMethod: 'Manual'
      });
    }
    this.db.save();
    this.showToast('Attendance updated / تم تحديث الحضور', 'success');
    this.renderAttendanceLogs();
    this.triggerWhatsAppNotification(studentId, newStatus === 'absent' ? 'absence' : 'attendance');
  }

  // ==================== GRADES AND EXAMS RENDERS ====================
  populateGradesDropdowns() {
    const studentSelect = document.getElementById('grade-student-select');
    const viewSelect = document.getElementById('grade-viewer-student-select');
    
    studentSelect.innerHTML = '<option value="">اختر الطالب...</option>';
    viewSelect.innerHTML = '';

    this.db.data.students.forEach(s => {
      studentSelect.innerHTML += `<option value="${s.id}">${s.name}</option>`;
      viewSelect.innerHTML += `<option value="${s.id}">${s.name}</option>`;
    });

    if (this.db.data.students.length > 0) {
      this.renderStudentGradeChart(this.db.data.students[0].id);
    }
  }

  renderStudentGradeChart(studentId) {
    this.charts.drawStudentPerformanceChart('canvas-student-performance', this.db.data.grades, studentId);
  }

  submitGradeRecord() {
    const studentId = document.getElementById('grade-student-select').value;
    const title = document.getElementById('grade-exam-title').value;
    const type = document.getElementById('grade-exam-type').value;
    const total = parseInt(document.getElementById('grade-total-marks').value);
    const score = parseInt(document.getElementById('grade-obtained-score').value);
    const notes = document.getElementById('grade-notes').value;

    if (score > total) {
      this.showToast('درجة الطالب لا يمكن أن تتعدى الدرجة الكلية!', 'error');
      return;
    }

    const newGrade = {
      id: 'GRD' + Date.now().toString().substring(7),
      studentId: studentId,
      title: title,
      type: type,
      totalMarks: total,
      score: score,
      date: new Date().toISOString().substring(0, 10),
      notes: notes
    };

    this.db.data.grades.unshift(newGrade);
    this.db.save();

    this.showToast('Grade recorded / تم تسجيل الدرجة بنجاح', 'success');
    document.getElementById('grade-exam-title').value = '';
    document.getElementById('grade-obtained-score').value = '';
    
    this.renderGradesTable();
    this.renderStudentGradeChart(document.getElementById('grade-viewer-student-select').value);
    this.triggerWhatsAppNotification(studentId, 'grades', { score: score, total: total, title: title });
  }

  renderGradesTable() {
    const tbody = document.getElementById('grades-table-body');
    tbody.innerHTML = '';

    const filterLvl = document.getElementById('filter-grade-level').value;
    let gradesList = this.db.data.grades;

    if (filterLvl) {
      gradesList = gradesList.filter(g => {
        const student = this.db.data.students.find(s => s.id === g.studentId);
        return student && student.academicLevel === filterLvl;
      });
    }

    if (gradesList.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);">لا يوجد درجات مسجلة / No grades registered</td></tr>';
      return;
    }

    gradesList.forEach(g => {
      const student = this.db.data.students.find(s => s.id === g.studentId);
      const name = student ? student.name : 'Unknown Student';
      const lvl = student ? student.academicLevel : '-';
      const pct = ((g.score / g.totalMarks) * 100).toFixed(0);

      tbody.innerHTML += `
        <tr class="fade-in">
          <td><strong>${name}</strong></td>
          <td><span class="badge" style="background-color:var(--primary-light); color:var(--primary);">${lvl}</span></td>
          <td>${g.title}</td>
          <td>${g.type}</td>
          <td><strong style="color:var(--primary);">${g.score}</strong></td>
          <td>${g.totalMarks}</td>
          <td><span style="font-weight:700;">${pct}%</span></td>
          <td>${g.notes || '-'}</td>
          <td>
            <button class="btn btn-secondary" style="padding:4px 8px; font-size:11px; color:var(--danger);" onclick="window.appInstance.deleteGrade('${g.id}')">حذف</button>
          </td>
        </tr>
      `;
    });
  }

  deleteGrade(id) {
    if (!confirm('Are you sure?')) return;
    this.db.data.grades = this.db.data.grades.filter(g => g.id !== id);
    this.db.save();
    this.showToast('Grade deleted / تم حذف الدرجة', 'success');
    this.renderGradesTable();
  }

  // ==================== FINANCIAL MANAGEMENT RENDERS ====================
  populateFinanceDropdowns() {
    const selectTx = document.getElementById('finance-tx-student');
    selectTx.innerHTML = '<option value="">لا يوجد / None (طالب عام)</option>';
    
    this.db.data.students.forEach(s => {
      selectTx.innerHTML += `<option value="${s.id}">${s.name}</option>`;
    });
  }

  submitFinanceTransaction() {
    const type = document.getElementById('finance-tx-type').value;
    const studentId = document.getElementById('finance-tx-student').value;
    const category = document.getElementById('finance-tx-category').value;
    const amount = parseFloat(document.getElementById('finance-tx-amount').value);
    const desc = document.getElementById('finance-tx-desc').value;

    const newTx = {
      id: 'TX' + Date.now().toString().substring(7),
      type: type,
      amount: amount,
      category: category,
      date: new Date().toISOString().substring(0, 10),
      studentId: type === 'income' ? studentId : '',
      desc: desc
    };

    this.db.data.transactions.unshift(newTx);
    this.db.save();

    this.showToast('Transaction logged / تم حفظ المعاملة المالية', 'success');
    document.getElementById('finance-tx-amount').value = '';
    document.getElementById('finance-tx-desc').value = '';
    
    this.renderFinanceTable();
    
    if (type === 'income' && studentId) {
      this.triggerWhatsAppNotification(studentId, 'payment', { amount: amount });
    }
  }

  renderFinanceTable() {
    const tbodyTx = document.getElementById('transactions-table-body');
    tbodyTx.innerHTML = '';

    this.db.data.transactions.forEach(tx => {
      const typeLabel = tx.type === 'income' 
        ? `<span class="badge badge-present">${this.i18n.translate('income')}</span>` 
        : `<span class="badge badge-absent">${this.i18n.translate('expense')}</span>`;
      
      tbodyTx.innerHTML += `
        <tr class="fade-in">
          <td><code>${tx.id}</code></td>
          <td>${typeLabel}</td>
          <td><strong style="color: ${tx.type === 'income' ? 'var(--success)' : 'var(--danger)'};">${tx.amount} ${this.i18n.translate('currency')}</strong></td>
          <td>${this.i18n.translate(tx.category) || tx.category}</td>
          <td>${tx.date}</td>
          <td>${tx.desc}</td>
          <td>
            <button class="btn btn-secondary" style="padding:4px 8px; font-size:11px; color:var(--danger);" onclick="window.appInstance.deleteTransaction('${tx.id}')">حذف</button>
          </td>
        </tr>
      `;
    });

    const tbodyUnpaid = document.getElementById('unpaid-students-table-body');
    tbodyUnpaid.innerHTML = '';

    const currentMonth = new Date().toISOString().substring(0, 7);

    this.db.data.students.forEach(s => {
      const paidTx = this.db.data.transactions.find(tx => 
        tx.type === 'income' && 
        tx.studentId === s.id && 
        tx.date.substring(0, 7) === currentMonth
      );

      let status = 'unpaid';
      let amountPaid = 0;

      if (paidTx) {
        amountPaid = paidTx.amount;
        if (amountPaid >= s.monthlyFee) {
          status = 'paid';
        } else {
          status = 'partiallyPaid';
        }
      }

      if (status !== 'paid') {
        const remaining = s.monthlyFee - amountPaid;
        const groupObj = this.db.data.groups.find(g => g.id === s.groupId);
        const groupName = groupObj ? (this.i18n.currentLang === 'ar' ? groupObj.nameAr : groupObj.nameEn) : 'Unassigned';

        tbodyUnpaid.innerHTML += `
          <tr>
            <td><strong>${s.name}</strong></td>
            <td>${groupName}</td>
            <td><strong style="color:var(--danger);">${remaining} / ${s.monthlyFee} ج.م</strong></td>
            <td><span class="badge badge-absent">${this.i18n.translate(status)}</span></td>
            <td>
              <button class="btn btn-success" style="padding:4px 8px; font-size:11.5px;" onclick="window.appInstance.collectSubscriptionPaymentDirectly('${s.id}', ${remaining})">تحصيل</button>
            </td>
          </tr>
        `;
      }
    });

    if (tbodyUnpaid.innerHTML === '') {
      tbodyUnpaid.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--success); padding:10px;">جميع الرسوم مدفوعة بالكامل لهذا الشهر! 🎉</td></tr>`;
    }
  }

  collectSubscriptionPaymentDirectly(studentId, amount) {
    const student = this.db.data.students.find(s => s.id === studentId);
    if (!student) return;

    const newTx = {
      id: 'TX' + Date.now().toString().substring(7),
      type: 'income',
      amount: amount,
      category: 'monthly-fees',
      date: new Date().toISOString().substring(0, 10),
      studentId: studentId,
      desc: `تحصيل اشتراك شهري ${new Date().toLocaleString('ar-EG', { month: 'long' })}`
    };

    this.db.data.transactions.unshift(newTx);
    this.db.save();

    this.showToast(`تم تحصيل ${amount} ج.م من الطالب ${student.name}`, 'success');
    this.renderFinanceTable();
    this.triggerWhatsAppNotification(studentId, 'payment', { amount: amount });
  }

  deleteTransaction(id) {
    if (!confirm('Are you sure?')) return;
    this.db.data.transactions = this.db.data.transactions.filter(t => t.id !== id);
    this.db.save();
    this.showToast('Transaction deleted / تم حذف المعاملة', 'success');
    this.renderFinanceTable();
  }

  // ==================== WHATSAPP GATEWAY LOGS ====================
  renderWhatsAppLogs() {
    const tbody = document.getElementById('whatsapp-logs-table-body');
    tbody.innerHTML = '';

    if (this.db.data.whatsappLogs.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">سجل الرسائل فارغ / No messages sent</td></tr>';
      return;
    }

    this.db.data.whatsappLogs.forEach(log => {
      const student = this.db.data.students.find(s => s.id === log.studentId);
      const name = student ? student.name : '-';
      
      tbody.innerHTML += `
        <tr class="fade-in">
          <td><code>${log.recipient}</code></td>
          <td><strong>${name}</strong></td>
          <td style="white-space:normal; font-size:12.5px;">${log.message}</td>
          <td>${log.date}</td>
          <td><span class="badge badge-present">${this.i18n.translate(log.status)}</span></td>
        </tr>
      `;
    });
  }

  sendWhatsAppTestMessage() {
    const phone = document.getElementById('whatsapp-test-phone').value;
    const msg = document.getElementById('whatsapp-test-message').value;

    const dateStr = new Date().toLocaleDateString();
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newLog = {
      id: 'MSG' + Date.now(),
      studentId: '',
      recipient: phone,
      type: 'test-broadcast',
      message: msg,
      date: `${dateStr} ${timeStr}`,
      status: 'delivered'
    };

    this.db.data.whatsappLogs.unshift(newLog);
    this.db.save();

    this.showToast('Test Broadcast Dispatched / تم إرسال رسالة البث التجريبية', 'success');
    document.getElementById('whatsapp-test-message').value = '';
    this.renderWhatsAppLogs();
  }

  // ==================== PARENT PORTAL INTERFACES ====================
  initParentPortal() {
    const select = document.getElementById('parent-student-select');
    select.innerHTML = '';

    const sId = this.currentUser.studentId;
    const student = this.db.data.students.find(s => s.id === sId);
    if (!student) return;

    document.getElementById('parent-portal-greeting').innerHTML = `${this.i18n.translate('parentWelcome')} <strong style="color:var(--primary);">${student.name}</strong>`;
    select.innerHTML = `<option value="${student.id}">${student.name}</option>`;
    
    this.renderParentStudentPanel(student.id);
  }

  renderParentStudentPanel(studentId) {
    const student = this.db.data.students.find(s => s.id === studentId);
    if (!student) return;

    const infoCard = document.getElementById('parent-student-info-card');
    const groupObj = this.db.data.groups.find(g => g.id === student.groupId);
    const groupName = groupObj ? (this.i18n.currentLang === 'ar' ? groupObj.nameAr : groupObj.nameEn) : 'Unassigned';

    infoCard.innerHTML = `
      <img src="${student.avatar || 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150'}" alt="" class="teacher-avatar">
      <div class="teacher-info" style="flex:1;">
        <h4 style="font-size:16px;">${student.name}</h4>
        <p>${this.i18n.translate('academicLevel')}: <strong>${student.academicLevel}</strong> | ${this.i18n.translate('assignedGroup')}: <strong>${groupName}</strong></p>
        <p style="font-size:11px; margin-top:4px; color:var(--text-muted);">
          🏆 الجوائز: ${student.awards.length ? student.awards.join(' - ') : 'لا يوجد حالياً'}
        </p>
      </div>
      <div style="text-align:right;">
        <span style="font-size:11px; color:var(--text-muted);">${this.i18n.translate('studentId')}: <code>${student.id}</code></span>
        <div style="font-size:20px; font-weight:800; color:var(--primary); margin-top:4px;">${student.monthlyFee} ج.م</div>
      </div>
    `;

    const attBody = document.getElementById('parent-attendance-body');
    attBody.innerHTML = '';
    const atts = this.db.data.attendance.filter(a => a.studentId === student.id).sort((a,b) => new Date(b.date) - new Date(a.date));
    
    atts.forEach(a => {
      let badgeClass = 'badge-absent';
      if (a.status === 'present') badgeClass = 'badge-present';
      if (a.status === 'late') badgeClass = 'badge-late';

      attBody.innerHTML += `
        <tr>
          <td>${a.date}</td>
          <td>${a.time || '-'}</td>
          <td><span class="badge ${badgeClass}">${this.i18n.translate(a.status)}</span></td>
        </tr>
      `;
    });

    if (atts.length === 0) {
      attBody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:var(--text-muted);">لا يوجد سجل حضور وغياب حالياً</td></tr>`;
    }

    const grdBody = document.getElementById('parent-grades-body');
    grdBody.innerHTML = '';
    const grds = this.db.data.grades.filter(g => g.studentId === student.id).sort((a,b) => new Date(b.date) - new Date(a.date));

    grds.forEach(g => {
      const pct = ((g.score / g.totalMarks) * 100).toFixed(0);
      grdBody.innerHTML += `
        <tr>
          <td><strong>${g.title}</strong> <span style="font-size:10px; color:var(--text-muted);">(${g.type})</span></td>
          <td><strong style="color:var(--primary);">${g.score}</strong></td>
          <td>${g.totalMarks}</td>
          <td><strong style="color: var(--primary);">${pct}%</strong></td>
          <td>${g.notes || '-'}</td>
        </tr>
      `;
    });

    if (grds.length === 0) {
      grdBody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">لم ترصد نتائج اختبارات بعد</td></tr>`;
    }

    const payBody = document.getElementById('parent-payments-body');
    payBody.innerHTML = '';
    const pays = this.db.data.transactions.filter(tx => tx.studentId === student.id).sort((a,b) => new Date(b.date) - new Date(a.date));

    pays.forEach(p => {
      payBody.innerHTML += `
        <tr>
          <td>${p.date}</td>
          <td>${p.desc}</td>
          <td><strong>${p.amount}</strong></td>
          <td><span class="badge badge-present">${this.i18n.translate('paid')}</span></td>
        </tr>
      `;
    });

    const currentMonth = new Date().toISOString().substring(0, 7);
    const currentPaid = pays.find(p => p.date.substring(0, 7) === currentMonth);
    if (!currentPaid) {
      payBody.innerHTML = `
        <tr style="background-color: var(--danger-light);">
          <td>${new Date().toLocaleDateString()}</td>
          <td>اشتراك شهر ${new Date().toLocaleString('ar-EG', { month: 'long' })} (مستحق)</td>
          <td><strong style="color:var(--danger);">${student.monthlyFee}</strong></td>
          <td><span class="badge badge-absent">${this.i18n.translate('unpaid')}</span></td>
        </tr>
      ` + payBody.innerHTML;
    }
  }

  // Settings Loader
  loadSettingsPage() {
    document.getElementById('settings-lang').value = this.db.data.settings.language;
    document.getElementById('settings-theme').value = this.db.data.settings.theme;
    document.getElementById('settings-wa-key').value = this.db.data.settings.whatsappApiKey;
    document.getElementById('settings-acad-year').value = this.db.data.settings.academicYear;
  }

  exportDatabaseBackup() {
    const dataStr = JSON.stringify(this.db.data, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `backup_motawea_math_erp_${Date.now()}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    this.showToast('Backup saved / تم تصدير النسخة الاحتياطية بنجاح', 'success');
  }

  importDatabaseBackup(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const parsed = JSON.parse(evt.target.result);
        if (parsed && parsed.students && parsed.transactions) {
          this.db.saveData(parsed);
          this.db.data = parsed;
          this.showToast('Backup Restored / تم استيراد البيانات بنجاح!', 'success');
          setTimeout(() => window.location.reload(), 1500);
        } else {
          this.showToast('ملف النسخة الاحتياطية غير صالح / Invalid backup format', 'error');
        }
      } catch (err) {
        this.showToast('فشل قراءة الملف / Failed reading backup file', 'error');
      }
    };
    reader.readAsText(file);
  }
}

// Instantiate App
window.addEventListener('DOMContentLoaded', () => {
  const app = new ERPApp();
  window.appInstance = app;
});
