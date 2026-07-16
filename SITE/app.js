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
      'KG1', 'KG2', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6',
      'الأول إعدادي', 'الثاني إعدادي', 'الثالث إعدادي', 'الأول الثانوي', 'الثاني الثانوي', 'الثالث الثانوي'
    ];

    const estLevelSelect = document.getElementById('est-level');
    const filterGradeLevelSelect = document.getElementById('filter-grade-level');
    
    if (estLevelSelect) estLevelSelect.innerHTML = '';
    if (filterGradeLevelSelect) filterGradeLevelSelect.innerHTML = '<option value="">كل المراحل / All Levels</option>';

    levels.forEach(lvl => {
      if (estLevelSelect) estLevelSelect.innerHTML += `<option value="${lvl}">${lvl}</option>`;
      if (filterGradeLevelSelect) filterGradeLevelSelect.innerHTML += `<option value="${lvl}">${lvl}</option>`;
    });

    if (estLevelSelect) {
      estLevelSelect.addEventListener('change', () => this.populateStudentGroupOptions(estLevelSelect.value));
      this.populateStudentGroupOptions(levels[0]);
    }
  }

  populateStudentGroupOptions(level) {
    const estGroupSelect = document.getElementById('est-group');
    if (!estGroupSelect) return;
    estGroupSelect.innerHTML = '';
    
    const filteredGroups = this.db.data.groups.filter(g => {
      const groupLevels = Array.isArray(g.level) ? g.level : [g.level];
      return groupLevels.includes(level);
    });
    
    if (filteredGroups.length === 0) {
      estGroupSelect.innerHTML = `<option value="">لا يوجد مجموعات لهذا الصف / No groups</option>`;
      return;
    }
    
    filteredGroups.forEach(g => {
      const name = this.i18n.currentLang === 'ar' ? g.nameAr : g.nameEn;
      estGroupSelect.innerHTML += `<option value="${g.id}">${name}</option>`;
    });
  }

  bindEvents() {
    // Parent self-registration toggle views
    const linkGotoRegister = document.getElementById('link-goto-register');
    const linkGotoLogin = document.getElementById('link-goto-login');
    const loginCard = document.getElementById('login-card');
    const registerCard = document.getElementById('register-card');

    if (linkGotoRegister) {
      linkGotoRegister.addEventListener('click', (e) => {
        e.preventDefault();
        loginCard.style.display = 'none';
        registerCard.style.display = 'block';
      });
    }

    if (linkGotoLogin) {
      linkGotoLogin.addEventListener('click', (e) => {
        e.preventDefault();
        registerCard.style.display = 'none';
        loginCard.style.display = 'block';
      });
    }

    // Parent self-registration dynamic student rows
    const btnRegAddStudent = document.getElementById('btn-reg-add-student');
    const regStudentsContainer = document.getElementById('registration-students-container');
    if (btnRegAddStudent) {
      btnRegAddStudent.addEventListener('click', () => {
        const newRow = document.createElement('div');
        newRow.className = 'student-confirmation-row';
        newRow.style = 'display: flex; gap: 10px; margin-bottom: 10px; align-items: flex-end;';
        newRow.innerHTML = `
          <div style="flex: 1;">
            <label style="font-size: 11px; color: var(--text-muted); margin-bottom: 4px; display: block;">كود الطالب</label>
            <input type="text" class="form-input reg-student-id" required placeholder="ST202601" style="padding: 8px 10px; font-size: 12.5px;">
          </div>
          <div style="flex: 1.2;">
            <label style="font-size: 11px; color: var(--text-muted); margin-bottom: 4px; display: block;">رقم موبايل الطالب المسجل</label>
            <input type="text" class="form-input reg-student-phone" required placeholder="01XXXXXXXXX" style="padding: 8px 10px; font-size: 12.5px;">
          </div>
          <button type="button" class="btn btn-danger" style="padding: 8px; margin-bottom: 0; border-radius: var(--border-radius-md); width: 36px; height: 38px; justify-content: center; display: inline-flex; align-items: center;" onclick="this.parentElement.remove()">✕</button>
        `;
        regStudentsContainer.appendChild(newRow);
      });
    }

    // Parent registration form submit
    const parentRegForm = document.getElementById('parent-registration-form');
    if (parentRegForm) {
      parentRegForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.submitParentRegistrationRequest();
      });
    }

    // Login Form Submit
    document.getElementById('login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const username = document.getElementById('login-username').value.trim();
      const password = document.getElementById('login-password').value;

      this.handleLogin(null, username, password);
    });

    // Student levels buttons tabs toggler
    const levelTabs = document.querySelectorAll('.level-btn-tab');
    levelTabs.forEach(btn => {
      btn.addEventListener('click', () => {
        levelTabs.forEach(b => {
          b.classList.remove('btn-primary', 'active');
          b.classList.add('btn-secondary');
        });
        btn.classList.remove('btn-secondary');
        btn.classList.add('btn-primary', 'active');
        
        const level = btn.getAttribute('data-level');
        if (level === 'register') {
          document.getElementById('student-registration-form-card').style.display = 'block';
          document.getElementById('students-list-view-card').style.display = 'none';
          this.resetEmbeddedStudentForm();
        } else {
          document.getElementById('student-registration-form-card').style.display = 'none';
          document.getElementById('students-list-view-card').style.display = 'block';
          this.renderStudentsListForLevel(level);
        }
      });
    });

    // Embedded student form save and cancel
    document.getElementById('embedded-student-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveEmbeddedStudentForm();
    });

    document.getElementById('btn-cancel-est').addEventListener('click', () => {
      this.resetEmbeddedStudentForm();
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
    document.getElementById('filter-student-group').addEventListener('change', () => this.renderStudentsList());
    document.getElementById('global-search').addEventListener('input', () => this.handleGlobalSearch());
    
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
      const student = this.db.data.students.find(s => s.id === e.target.value);
      if (student) {
        document.getElementById('parent-portal-greeting').innerHTML = `${this.i18n.translate('parentWelcome')} <strong style="color:var(--primary);">${student.name}</strong>`;
      }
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

    const groupObj = this.db.data.groups.find(g => g.id === student.groupId);
    const groupName = groupObj ? (this.i18n.currentLang === 'ar' ? groupObj.nameAr : groupObj.nameEn) : 'Unassigned';

    let text = '';
    const dateStr = new Date().toLocaleDateString();
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (type === 'attendance') {
      text = this.i18n.currentLang === 'ar'
        ? `السلام عليكم ورحمة الله وبركاته، نود إعلامكم بأن ابننا الطالب/ ${student.name} قد حضر اليوم حصة (${groupName}) بنجاح في تمام الساعة ${timeStr}. نتمنى له دوام التوفيق والتميز.\nأكاديمية مستر محمد مطاوع للرياضيات 🌹`
        : `Dear Parent, we would like to inform you that student ${student.name} attended today's session (${groupName}) successfully at ${timeStr}. We wish them continued success.\nMotawea Math Academy 🌹`;
    } else if (type === 'absence') {
      text = this.i18n.currentLang === 'ar'
        ? `السلام عليكم ورحمة الله وبركاته، نود إحاطتكم علماً بغياب الطالب/ ${student.name} عن حصة (${groupName}) المقررة اليوم. يرجى المتابعة والحرص على تعويض الدرس.\nمع تحيات أكاديمية مستر محمد مطاوع للرياضيات 🌹`
        : `Dear Parent, we regret to inform you that student ${student.name} was absent from today's session (${groupName}). Please follow up to ensure they catch up.\nBest regards, Motawea Math Academy 🌹`;
    } else if (type === 'grades') {
      text = this.i18n.currentLang === 'ar'
        ? `السلام عليكم ورحمة الله وبركاته، نود مشاركتكم نتيجة اختبار الطالب/ ${student.name} في (${variables.title}) لمادة الرياضيات بمجموعة (${groupName}). حصل الطالب على درجة: ${variables.score} من ${variables.total}. يتمنى له مستر محمد دوام التميز والتفوق 🌟`
        : `Dear Parent, we are pleased to share student ${student.name}'s result in (${variables.title}) for Math class (${groupName}). Score: ${variables.score}/${variables.total}. We wish them continuous excellence 🌟`;
    } else if (type === 'payment') {
      text = this.i18n.currentLang === 'ar'
        ? `السلام عليكم ورحمة الله وبركاته، تم بحمد الله استلاف مبلغ ${variables.amount} ج.م قيمة اشتراك الرياضيات للطالب/ ${student.name} بمجموعة (${groupName}). نشكركم لتعاونكم وثقتكم بنا.\nأكاديمية مستر محمد مطاوع للرياضيات 💳`
        : `Dear Parent, payment of ${variables.amount} EGP for student ${student.name} in group (${groupName}) received successfully. Thank you for your trust.\nMotawea Math Academy 💳`;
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

  // Authenticate Username/Password with automatic role detection
  handleLogin(ignoredRole, username, password) {
    // 1. Scan admins
    const admin = this.db.data.admins && this.db.data.admins.find(a => 
      a.username === username && a.password === password
    );
    
    if (admin) {
      if (!admin.active) {
        this.showToast('الحساب معطل حالياً / Account deactivated', 'error');
        return;
      }
      this.currentUser = { username: admin.username, role: 'admin', adminId: admin.id };
    }
    // 2. Scan teachers
    else {
      const teacher = this.db.data.teachers.find(t => 
        (t.username === username || t.id === username) && t.password === password
      );
      
      if (teacher) {
        if (!teacher.active) {
          this.showToast('الحساب معطل حالياً / Account deactivated', 'error');
          return;
        }
        this.currentUser = { username: teacher.id, role: 'teacher' };
      }
      // 3. Scan parents
      else {
        const parent = this.db.data.parents.find(p => 
          (p.username === username || p.id === username) && p.password === password
        );
        
        if (parent) {
          if (parent.pendingApproval) {
            this.showToast('الحساب بانتظار تأكيد الإدارة وتفعيل الحساب', 'error');
            return;
          }
          if (!parent.active) {
            this.showToast('الحساب معطل حالياً / Account deactivated', 'error');
            return;
          }
          const sIds = parent.studentIds || (parent.studentId ? [parent.studentId] : []);
          this.currentUser = { username: parent.id, role: 'parent', studentId: sIds[0] };
        } else {
          this.showToast('اسم المستخدم أو كلمة المرور غير صحيحة', 'error');
          return;
        }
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
      
      // Auto trigger payment overdue checks when admin logs in
      if (this.currentUser.role === 'admin') {
        this.checkAndSendOverdueReminders();
      }
    }
  }

  // 10 Days monthly fee overdue WhatsApp notification checks
  checkAndSendOverdueReminders() {
    const today = new Date();
    const day = today.getDate();
    // Only check if it's the 11th of the month or later (meaning 10 days of the month have passed)
    if (day < 11) return;

    const currentMonthStr = today.toISOString().substring(0, 7); // YYYY-MM
    const currentMonthName = today.toLocaleString('ar-EG', { month: 'long' });

    let reminderCount = 0;

    this.db.data.students.forEach(student => {
      // Find if student has paid for this month
      const transactions = this.db.data.transactions || [];
      const hasPaid = transactions.some(tx => 
        tx.studentId === student.id && 
        tx.type === 'income' && 
        tx.category === 'monthly-fees' && 
        tx.date.substring(0, 7) === currentMonthStr
      );

      if (!hasPaid) {
        // Check if we already sent an overdue reminder in the last 15 days to avoid spam
        const logs = this.db.data.whatsappLogs || [];
        const recentReminder = logs.find(log => 
          log.studentId === student.id && 
          log.type === 'payment-overdue' &&
          (Date.now() - new Date(log.date).getTime()) < 15 * 24 * 60 * 60 * 1000
        );

        if (!recentReminder) {
          const groupObj = this.db.data.groups.find(g => g.id === student.groupId);
          const groupName = groupObj ? (this.i18n.currentLang === 'ar' ? groupObj.nameAr : groupObj.nameEn) : 'Unassigned';
          
          let phone = student.fatherPhone || student.motherPhone || student.studentPhone;
          if (phone) {
            const msg = `السلام عليكم ورحمة الله وبركاته، نود تذكيركم بتأخر سداد اشتراك شهر ${currentMonthName} للطالب/ ${student.name} بمجموعة (${groupName}).\n\nيرجى سرعة السداد خلال أيام لتفادي تعليق حساب الطالب بالمنصة والحضور. شاكرين حسن تعاونكم معنا.\nأكاديمية مستر محمد مطاوع 🔔`;
            
            const newLog = {
              id: 'MSG' + Date.now() + Math.random().toString().substring(2, 6),
              studentId: student.id,
              recipient: phone,
              type: 'payment-overdue',
              message: msg,
              date: `${today.toLocaleDateString()} ${today.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
              status: 'sent'
            };
            
            this.db.data.whatsappLogs.unshift(newLog);
            reminderCount++;
          }
        }
      }
    });

    if (reminderCount > 0) {
      this.db.save();
      this.showToast(`🔔 تم إرسال عدد ${reminderCount} رسائل تذكير بالاشتراكات المتأخرة عبر الواتساب تلقائياً.`, 'warning');
      this.renderWhatsAppLogs();
    }
  }

  updateUserHeaderBadge() {
    const avatar = document.getElementById('user-badge-avatar');
    const name = document.getElementById('user-badge-name');
    const roleSpan = document.getElementById('user-badge-role');

    if (this.currentUser.role === 'admin') {
      avatar.src = 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=150'; // Mr. Mohamed Motawea photo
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
        if (item.classList.contains('role-parent')) {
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
      this.resetEmbeddedStudentForm();
      // Reset level buttons to register tab
      const levelTabs = document.querySelectorAll('.level-btn-tab');
      levelTabs.forEach(b => {
        b.classList.remove('btn-primary', 'active');
        b.classList.add('btn-secondary');
      });
      const regTab = document.querySelector('.level-btn-tab[data-level="register"]');
      if (regTab) {
        regTab.classList.remove('btn-secondary');
        regTab.classList.add('btn-primary', 'active');
      }
      document.getElementById('student-registration-form-card').style.display = 'block';
      document.getElementById('students-list-view-card').style.display = 'none';
    } else if (this.activeView === 'teachers-mgmt') {
      this.renderTeachersMgmtList();
    } else if (this.activeView === 'parents-mgmt') {
      this.renderPendingParentRequests();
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

    const levelFilter = this.activeStudentFilterLevel;
    const groupFilter = document.getElementById('filter-student-group').value;
    const searchVal = document.getElementById('global-search').value.toLowerCase().trim();

    let filtered = this.db.data.students;

    if (levelFilter && levelFilter !== 'register') {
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
              <button class="btn btn-secondary" style="padding:6px; border-radius:6px;" onclick="window.appInstance.editStudentInline('${student.id}')" title="Edit">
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

  resetEmbeddedStudentForm() {
    const form = document.getElementById('embedded-student-form');
    if (!form) return;
    form.reset();
    document.getElementById('est-form-action').value = 'add';
    document.getElementById('est-form-id').value = '';
    document.getElementById('student-form-heading').textContent = this.i18n.currentLang === 'ar' ? 'تسجيل ملف طالب جديد' : 'Register New Student Profile';
    document.getElementById('btn-cancel-est').style.display = 'none';
    
    // Generate default values
    document.getElementById('est-barcode').value = '9780201' + Math.floor(Math.random() * 1000000);
    document.getElementById('est-sessions').value = 8;
    document.getElementById('est-fee').value = 350;
    
    const lvlVal = document.getElementById('est-level').value;
    if (lvlVal) this.populateStudentGroupOptions(lvlVal);
  }

  renderStudentsListForLevel(level) {
    this.activeStudentFilterLevel = level;
    this.renderStudentsList();
  }

  editStudentInline(studentId) {
    const s = this.db.data.students.find(x => x.id === studentId);
    if (!s) return;

    // Switch to register tab
    const levelTabs = document.querySelectorAll('.level-btn-tab');
    levelTabs.forEach(b => {
      b.classList.remove('btn-primary', 'active');
      b.classList.add('btn-secondary');
    });
    const regTab = document.querySelector('.level-btn-tab[data-level="register"]');
    if (regTab) {
      regTab.classList.remove('btn-secondary');
      regTab.classList.add('btn-primary', 'active');
    }

    document.getElementById('student-registration-form-card').style.display = 'block';
    document.getElementById('students-list-view-card').style.display = 'none';

    document.getElementById('student-form-heading').textContent = this.i18n.currentLang === 'ar' ? `تعديل ملف الطالب: ${s.name}` : `Edit Student Profile: ${s.name}`;
    document.getElementById('est-form-action').value = 'edit';
    document.getElementById('est-form-id').value = s.id;

    document.getElementById('est-name').value = s.name;
    document.getElementById('est-avatar').value = s.avatar || '';
    document.getElementById('est-dob').value = s.dob;
    document.getElementById('est-gender').value = s.gender;
    document.getElementById('est-school').value = s.school;
    document.getElementById('est-level').value = s.academicLevel;
    
    this.populateStudentGroupOptions(s.academicLevel);
    document.getElementById('est-group').value = s.groupId;
    
    document.getElementById('est-sessions').value = s.sessionCount;
    document.getElementById('est-subtype').value = s.subscriptionType;
    document.getElementById('est-fee').value = s.monthlyFee;
    document.getElementById('est-barcode').value = s.barcode;
    document.getElementById('est-phone').value = s.studentPhone || '';
    document.getElementById('est-father-phone').value = s.fatherPhone || '';
    document.getElementById('est-mother-phone').value = s.motherPhone || '';
    document.getElementById('est-address').value = s.address || '';
    document.getElementById('est-awards').value = s.awards ? s.awards.join(', ') : '';
    document.getElementById('est-achievements').value = s.achievements ? s.achievements.join(', ') : '';
    document.getElementById('est-notes').value = s.notes || '';

    document.getElementById('btn-cancel-est').style.display = 'inline-flex';
    
    lucide.createIcons();
  }

  saveEmbeddedStudentForm() {
    const action = document.getElementById('est-form-action').value;
    const id = document.getElementById('est-form-id').value;

    const studentObj = {
      id: action === 'add' ? 'ST' + Date.now().toString().substring(6) : id,
      name: document.getElementById('est-name').value,
      dob: document.getElementById('est-dob').value,
      gender: document.getElementById('est-gender').value,
      school: document.getElementById('est-school').value,
      academicLevel: document.getElementById('est-level').value,
      subject: document.getElementById('est-level').value.includes('إعدادي') || document.getElementById('est-level').value.includes('الثانوي') ? 'Mathematics' : 'Math',
      groupId: document.getElementById('est-group').value,
      sessionCount: parseInt(document.getElementById('est-sessions').value),
      subscriptionType: document.getElementById('est-subtype').value,
      monthlyFee: parseFloat(document.getElementById('est-fee').value),
      barcode: document.getElementById('est-barcode').value,
      studentPhone: document.getElementById('est-phone').value,
      fatherPhone: document.getElementById('est-father-phone').value,
      motherPhone: document.getElementById('est-mother-phone').value,
      address: document.getElementById('est-address').value,
      notes: document.getElementById('est-notes').value,
      awards: document.getElementById('est-awards').value ? document.getElementById('est-awards').value.split(',').map(x => x.trim()) : [],
      achievements: document.getElementById('est-achievements').value ? document.getElementById('est-achievements').value.split(',').map(x => x.trim()) : [],
      avatar: document.getElementById('est-avatar').value || 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150',
      registrationDate: new Date().toISOString().substring(0, 10)
    };

    if (action === 'add') {
      this.db.data.students.push(studentObj);
      this.showToast('Student added / تم إضافة الطالب بنجاح', 'success');
    } else {
      const idx = this.db.data.students.findIndex(x => x.id === id);
      if (idx !== -1) {
        studentObj.registrationDate = this.db.data.students[idx].registrationDate;
        if (!document.getElementById('est-avatar').value) {
          studentObj.avatar = this.db.data.students[idx].avatar;
        }
        this.db.data.students[idx] = studentObj;
        this.showToast('Student updated / تم تعديل البيانات بنجاح', 'success');
      }
    }

    this.db.save();
    
    // Switch to student's level list tab
    const lvl = studentObj.academicLevel;
    const levelTabs = document.querySelectorAll('.level-btn-tab');
    levelTabs.forEach(b => {
      b.classList.remove('btn-primary', 'active');
      b.classList.add('btn-secondary');
    });
    const levelTab = document.querySelector(`.level-btn-tab[data-level="${lvl}"]`);
    if (levelTab) {
      levelTab.classList.remove('btn-secondary');
      levelTab.classList.add('btn-primary', 'active');
    }

    document.getElementById('student-registration-form-card').style.display = 'none';
    document.getElementById('students-list-view-card').style.display = 'block';
    
    this.renderStudentsListForLevel(lvl);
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
              <img src="${t.avatar || 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=150'}" style="width:32px; height:32px; border-radius:50%; object-fit:cover;">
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
      avatar: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=150',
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
    if (!tbody) return;
    tbody.innerHTML = '';
    
    const searchVal = document.getElementById('global-search').value.toLowerCase().trim();
    // Only show parents who are active or approved, not pending approval (which is shown in the requests table)
    let parents = this.db.data.parents.filter(p => !p.pendingApproval);

    if (searchVal) {
      parents = parents.filter(p => 
        p.name.toLowerCase().includes(searchVal) || 
        p.username.toLowerCase().includes(searchVal) ||
        p.phone.includes(searchVal)
      );
    }

    parents.forEach(p => {
      const sIds = p.studentIds || (p.studentId ? [p.studentId] : []);
      const studentNamesList = sIds.map(id => {
        const student = this.db.data.students.find(s => s.id === id);
        return student ? `${student.name} (${id})` : id;
      }).join(', ');

      const statusLabel = p.active 
        ? `<span class="badge badge-present">${this.i18n.translate('active')}</span>`
        : `<span class="badge badge-absent">${this.i18n.translate('inactive')}</span>`;

      tbody.innerHTML += `
        <tr class="fade-in">
          <td><strong>${p.name}</strong></td>
          <td><code>${p.username}</code></td>
          <td><code>${p.password}</code></td>
          <td><span class="badge" style="background-color:var(--warning-light); color:var(--warning); text-align:right; white-space: normal; display:inline-block; max-width: 250px;">${studentNamesList}</span></td>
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

  renderPendingParentRequests() {
    const card = document.getElementById('pending-parents-card');
    const tbody = document.getElementById('pending-parents-table-body');
    if (!card || !tbody) return;

    const pending = this.db.data.parents.filter(p => p.pendingApproval === true);
    
    if (pending.length === 0) {
      card.style.display = 'none';
      tbody.innerHTML = '';
      return;
    }

    card.style.display = 'block';
    tbody.innerHTML = '';

    pending.forEach(p => {
      // Find linked students names
      const sIds = p.studentIds || [];
      const studentDetails = sIds.map(id => {
        const s = this.db.data.students.find(x => x.id === id);
        return s ? `${s.name} (<code>${id}</code>)` : `Student ID: ${id}`;
      }).join(', ');

      tbody.innerHTML += `
        <tr class="fade-in">
          <td><strong>${p.name}</strong></td>
          <td><code>${p.phone}</code></td>
          <td>${studentDetails}</td>
          <td>
            <div class="card-actions-wrapper" style="justify-content: flex-start; gap: 8px;">
              <button class="btn btn-success" style="padding: 4px 8px; font-size: 11.5px; display: inline-flex; align-items: center; gap: 4px;" onclick="window.appInstance.approveParentRequest('${p.id}')">
                <i data-lucide="check" style="width: 14px; height: 14px;"></i> تأكيد وتفعيل
              </button>
              <button class="btn btn-danger" style="padding: 4px 8px; font-size: 11.5px; display: inline-flex; align-items: center; gap: 4px;" onclick="window.appInstance.rejectParentRequest('${p.id}')">
                <i data-lucide="x" style="width: 14px; height: 14px;"></i> رفض الطلب
              </button>
            </div>
          </td>
        </tr>
      `;
    });

    lucide.createIcons();
  }

  approveParentRequest(parentId) {
    const parent = this.db.data.parents.find(p => p.id === parentId);
    if (!parent) return;

    // Generate credentials
    const username = 'p_' + parent.phone;
    const password = Math.floor(100000 + Math.random() * 900000).toString(); // 6 digit password

    parent.username = username;
    parent.password = password;
    parent.active = true;
    parent.pendingApproval = false;

    this.db.save();

    // Get linked student names
    const sIds = parent.studentIds || [];
    const studentNames = sIds.map(id => {
      const s = this.db.data.students.find(x => x.id === id);
      return s ? s.name : id;
    }).join(' و ');

    // Send simulated WhatsApp notification
    const waMessage = `أهلاً بك يا أ. ${parent.name} في أكاديمية مطاوع للرياضيات.\nتم تأكيد وتفعيل حساب ولي الأمر الخاص بك بنجاح لمتابعة الطالب/الطلاب: (${studentNames}).\n\nبيانات الدخول الخاصة بك هي:\nاسم المستخدم: ${username}\nكلمة المرور: ${password}\n\nيمكنك تسجيل الدخول الآن لمتابعة الغياب، حضور الحصص، النتائج والاشتراكات. بالتوفيق!`;

    // Log message in DB
    const newLog = {
      id: 'MSG' + Date.now(),
      studentId: sIds[0] || '',
      recipient: parent.phone,
      type: 'account-activation',
      message: waMessage,
      date: `${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      status: 'sent'
    };
    this.db.data.whatsappLogs.unshift(newLog);
    this.db.save();

    // Trigger WhatsApp dispatch toast & alert
    this.showToast(`📱 تم تفعيل الحساب وإرسال بيانات الدخول إلى ولي الأمر بالواتساب بنجاح.`, 'success');
    alert(`🔑 تم التفعيل بنجاح!\nبيانات ولي الأمر:\nاسم المستخدم: ${username}\nكلمة المرور: ${password}\n(تم إرسالها للرقم ${parent.phone} عبر الواتساب)`);

    this.refreshActivePageData();
  }

  rejectParentRequest(parentId) {
    if (!confirm('هل أنت متأكد من رفض وحذف طلب تسجيل ولي الأمر هذا؟')) return;
    this.db.data.parents = this.db.data.parents.filter(p => p.id !== parentId);
    this.db.save();
    this.showToast('تم رفض وحذف الطلب بنجاح', 'info');
    this.refreshActivePageData();
  }

  openParentModal(parentId = null) {
    const modal = document.getElementById('modal-parent');
    const form = document.getElementById('parent-form');
    const titleEl = document.getElementById('parent-modal-title');
    const actionEl = document.getElementById('parent-form-action');
    const idEl = document.getElementById('parent-form-id');

    form.reset();

    // Populate students list checkboxes
    const checkboxesContainer = document.getElementById('p-students-checkboxes');
    if (checkboxesContainer) {
      checkboxesContainer.innerHTML = '';
      this.db.data.students.forEach(s => {
        checkboxesContainer.innerHTML += `
          <label style="display: flex; align-items: center; gap: 8px; font-weight: 500; font-size: 13px; cursor: pointer;">
            <input type="checkbox" class="parent-student-cb" value="${s.id}">
            <span>${s.name} (${s.id} - ${s.academicLevel})</span>
          </label>
        `;
      });
    }

    if (parentId) {
      const p = this.db.data.parents.find(x => x.id === parentId);
      if (!p) return;

      titleEl.textContent = this.i18n.currentLang === 'ar' ? 'تعديل حساب ولي الأمر' : 'Edit Parent Account';
      actionEl.value = 'edit';
      idEl.value = p.id;

      document.getElementById('p-name').value = p.name;
      document.getElementById('p-username').value = p.username;
      document.getElementById('p-password').value = p.password;
      document.getElementById('p-phone').value = p.phone;
      document.getElementById('p-email').value = p.email || '';
      document.getElementById('p-status').value = p.active.toString();

      // Check linked students checkboxes
      const activeSIds = p.studentIds || (p.studentId ? [p.studentId] : []);
      const checkboxes = document.querySelectorAll('.parent-student-cb');
      checkboxes.forEach(cb => {
        if (activeSIds.includes(cb.value)) {
          cb.checked = true;
        }
      });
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

    const checkedCbs = document.querySelectorAll('.parent-student-cb:checked');
    const selectedStudentIds = Array.from(checkedCbs).map(cb => cb.value);

    if (selectedStudentIds.length === 0) {
      this.showToast('يرجى تحديد طالب واحد على الأقل لربطه بولي الأمر', 'error');
      return;
    }

    const parentObj = {
      id: action === 'add' ? 'PR' + Date.now().toString().substring(8) : id,
      username: document.getElementById('p-username').value.trim(),
      password: document.getElementById('p-password').value,
      name: document.getElementById('p-name').value,
      phone: document.getElementById('p-phone').value,
      email: document.getElementById('p-email').value,
      studentIds: selectedStudentIds,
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
      
      const levelsList = Array.isArray(g.level) ? g.level.join(', ') : g.level;

      tbody.innerHTML += `
        <tr class="fade-in">
          <td><strong>${groupName}</strong><br><small style="color:var(--text-muted);">${teacherName}</small></td>
          <td><span class="badge" style="background-color:var(--primary-light); color:var(--primary);">${levelsList}</span></td>
          <td>${g.subject}</td>
          <td><code>${g.timeSlot}</code></td>
          <td><strong>${g.fee} ${this.i18n.translate('currency')}</strong></td>
          <td>${g.maxStudents}</td>
          <td><span style="font-weight:700; color:${enrolled >= g.maxStudents ? 'var(--danger)' : 'var(--success)'};">${enrolled} / ${g.maxStudents}</span></td>
          <td class="admin-only">
            <div class="card-actions-wrapper">
              <button class="btn btn-secondary" style="padding:4px 8px; font-size:11.5px;" onclick="window.appInstance.openGroupModal('${g.id}')">تعديل</button>
              <button class="btn btn-secondary" style="padding:4px 8px; font-size:11.5px; color:var(--danger);" onclick="window.appInstance.deleteGroup('${g.id}')">حذف</button>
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

    // Populate levels checkboxes
    const levels = [
      'KG1', 'KG2', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6',
      'الأول إعدادي', 'الثاني إعدادي', 'الثالث إعدادي', 'الأول الثانوي', 'الثاني الثانوي', 'الثالث الثانوي'
    ];
    const checkboxesContainer = document.getElementById('grp-levels-checkboxes');
    if (checkboxesContainer) {
      checkboxesContainer.innerHTML = '';
      levels.forEach(lvl => {
        checkboxesContainer.innerHTML += `
          <label style="display: flex; align-items: center; gap: 8px; font-weight: 500; font-size: 13px; cursor: pointer;">
            <input type="checkbox" class="group-level-cb" value="${lvl}">
            <span>${lvl}</span>
          </label>
        `;
      });
    }

    if (groupId) {
      const g = this.db.data.groups.find(x => x.id === groupId);
      if (!g) return;

      titleEl.textContent = this.i18n.currentLang === 'ar' ? 'تعديل بيانات المجموعة' : 'Edit Group';
      actionEl.value = 'edit';
      idEl.value = g.id;

      document.getElementById('grp-name-ar').value = g.nameAr;
      document.getElementById('grp-name-en').value = g.nameEn;
      document.getElementById('grp-subject').value = g.subject;
      document.getElementById('grp-teacher').value = g.teacherId || (this.db.data.teachers[0] ? this.db.data.teachers[0].id : '');
      document.getElementById('grp-max').value = g.maxStudents;
      document.getElementById('grp-timeslot').value = g.timeSlot || '';
      document.getElementById('grp-fee').value = g.fee;
      document.getElementById('grp-sessions').value = g.sessionCount || 8;

      // Check active levels checkboxes
      const activeLevels = Array.isArray(g.level) ? g.level : [g.level];
      const checkboxes = document.querySelectorAll('.group-level-cb');
      checkboxes.forEach(cb => {
        if (activeLevels.includes(cb.value)) {
          cb.checked = true;
        }
      });
    } else {
      titleEl.textContent = this.i18n.translate('addGroup') || 'إضافة مجموعة جديدة';
      actionEl.value = 'add';
      idEl.value = '';
      document.getElementById('grp-max').value = 40;
      document.getElementById('grp-fee').value = 350;
      document.getElementById('grp-sessions').value = 8;
      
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

    const checkedCbs = document.querySelectorAll('.group-level-cb:checked');
    const selectedLevels = Array.from(checkedCbs).map(cb => cb.value);

    if (selectedLevels.length === 0) {
      this.showToast('يرجى اختيار مستوى أكاديمي واحد على الأقل للمجموعة', 'error');
      return;
    }

    const newId = action === 'add' 
      ? 'G-' + nameEn.substring(0, 3).toUpperCase().replace(/\s/g, '') + Date.now().toString().substring(10)
      : id;

    const groupObj = {
      id: newId,
      nameAr: nameAr,
      nameEn: nameEn,
      level: selectedLevels,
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
    if (!select) return;
    select.innerHTML = '';

    const parent = this.db.data.parents.find(p => p.id === this.currentUser.username) || this.db.data.parents[0];
    const sIds = parent.studentIds || (parent.studentId ? [parent.studentId] : []);
    
    if (sIds.length === 0) {
      document.getElementById('parent-portal-greeting').innerHTML = `مرحباً بك ولي الأمر. لم يتم ربط طلاب بحسابك بعد.`;
      return;
    }

    let firstStudentId = sIds[0];
    let optionsHtml = '';
    
    sIds.forEach(sId => {
      const student = this.db.data.students.find(s => s.id === sId);
      if (student) {
        optionsHtml += `<option value="${student.id}">${student.name}</option>`;
      }
    });
    
    select.innerHTML = optionsHtml;
    
    const firstStudent = this.db.data.students.find(s => s.id === firstStudentId);
    if (firstStudent) {
      document.getElementById('parent-portal-greeting').innerHTML = `${this.i18n.translate('parentWelcome')} <strong style="color:var(--primary);">${firstStudent.name}</strong>`;
      this.renderParentStudentPanel(firstStudentId);
    }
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
