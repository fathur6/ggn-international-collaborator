/* ==========================================================================
   05 — Internationalisation
   English is the source language: every lookup key is the English string, so a
   missing translation degrades to readable text instead of a raw key. Only the
   languages the product actually supports are listed here.
   ========================================================================== */
(function () {
  'use strict';

  const DICT = {
    tr: {
      /* ------------------------------------------------------------- shell */
      'Command Centre': 'Yönetim Merkezi',
      'Administration': 'Yönetim',
      'Executive Dashboard': 'Yönetici Panosu',
      'Collaborations': 'İş Birlikleri',
      'Agencies / Partners': 'Kurumlar / Ortaklar',
      'Activities': 'Faaliyetler',
      'Timeline & Gantt': 'Zaman Çizelgesi ve Gantt',
      'Reports & Analytics': 'Raporlar ve Analitik',
      'Notifications': 'Bildirimler',
      'Users & Roles': 'Kullanıcılar ve Roller',
      'Master Data': 'Ana Veriler',
      'Settings': 'Ayarlar',
      'Audit Logs': 'Denetim Kayıtları',
      'Search collaboration, agency or activity…': 'İş birliği, kurum veya faaliyet arayın…',
      'Account menu': 'Hesap menüsü',
      'Toggle colour theme': 'Renk temasını değiştir',
      'Collapse sidebar': 'Kenar çubuğunu daralt',
      'Primary navigation': 'Ana gezinme',
      'Signed in': 'Oturum açıldı',
      'Sign out of this device': 'Bu cihazdan çıkış yap',
      'Identity is resolved by Google': 'Kimlik Google tarafından doğrulanır',
      'Language': 'Dil',

      /* ------------------------------------------------------- landing pages */
      'Executive Command Centre': 'Yönetici Komuta Merkezi',
      'Faculty Command Centre': 'Fakülte Komuta Merkezi',
      'PIC Workspace': 'Sorumlu Çalışma Alanı',
      'Partner Collaboration Portal': 'Ortak İş Birliği Portalı',
      'Institutional view of agreement verification, implementation progress and reporting compliance across UniSZA.':
        'UniSZA genelinde anlaşma doğrulaması, uygulama ilerlemesi ve raporlama uyumunun kurumsal görünümü.',
      'Scoped view of collaborations, activities and reporting compliance for your faculty.':
        'Fakültenize ait iş birlikleri, faaliyetler ve raporlama uyumunun kapsamlı görünümü.',
      'Activities assigned to you, their milestones and reporting obligations.':
        'Size atanan faaliyetler, kilometre taşları ve raporlama yükümlülükleri.',
      'Read-only view of collaborations between your institution and UniSZA.':
        'Kurumunuz ile UniSZA arasındaki iş birliklerinin salt okunur görünümü.',

      /* --------------------------------------------------------- page heads */
      'Timeline': 'Zaman Çizelgesi',
      'MoU/LoI validity, activity schedules, milestones and live progress. Overdue status is recalculated on every render.':
        'MoU/LoI geçerliliği, faaliyet takvimleri, kilometre taşları ve canlı ilerleme. Gecikmiş durumu her görünümde yeniden hesaplanır.',
      'Analytical view of agreement verification, implementation delivery and reporting compliance. Every table exports to CSV within your permissions.':
        'Anlaşma doğrulaması, uygulama teslimi ve raporlama uyumunun analitik görünümü. Her tablo, izinleriniz dahilinde CSV olarak dışa aktarılır.',
      'The Users worksheet is an authorisation registry keyed by institutional email, not an authentication provider. In the live deployment identity is resolved server-side from the Google session.':
        'Kullanıcılar sayfası, kurumsal e-posta ile anahtarlanan bir yetkilendirme kaydıdır; kimlik doğrulama sağlayıcısı değildir. Canlı kurulumda kimlik, sunucu tarafında Google oturumundan çözülür.',
      'Interface preferences, synchronisation, health scoring and notification thresholds. Institutional settings are stored in the Settings worksheet.':
        'Arayüz tercihleri, eşitleme, sağlık puanlaması ve bildirim eşikleri. Kurumsal ayarlar Ayarlar sayfasında saklanır.',
      'Reference records for partner institutions, faculties and the controlled vocabulary.':
        'Ortak kurumlar, fakülteler ve kontrollü sözlük için referans kayıtları.',
      'Golden records for institutions and faculties. Identifiers are permanent, so renaming never breaks a collaboration, activity or report.':
        'Kurumlar ve fakülteler için ana kayıtlar. Tanımlayıcılar kalıcıdır; yeniden adlandırma iş birliği, faaliyet veya raporu bozmaz.',
      'Append-only record of every authorised mutation. The dashboard receives the most recent events; older history stays in the AuditLogs worksheet.':
        'Yetkilendirilmiş her değişikliğin yalnızca eklenebilir kaydı. Pano en son olayları alır; eski geçmiş AuditLogs sayfasında kalır.',
      'Agencies': 'Kurumlar',
      'Agency': 'Kurum',
      'Activity': 'Faaliyet',
      'Partner Collaboration Portal · {count} institution(s)': 'Ortak İş Birliği Portalı · {count} kurum',

      /* ------------------------------------------------------------- labels */
      'Super Administrator': 'Süper Yönetici',
      'Faculty Administrator': 'Fakülte Yöneticisi',
      'Appointed PIC': 'Atanmış Sorumlu',
      'External Agency': 'Dış Kurum',
      'Super Admin': 'Süper Yönetici',
      'Faculty Admin': 'Fakülte Yöneticisi',
      'Agency Viewer': 'Kurum İzleyicisi',
      'Healthy': 'Sağlıklı',
      'Requires attention': 'Dikkat gerektiriyor',
      'Critical': 'Kritik',
      'Inactive': 'Pasif',
      'Not yet assessed': 'Henüz değerlendirilmedi',
      'Active': 'Aktif',
      'Archived': 'Arşivlendi',
      'Not set': 'Belirtilmedi',
      'Internal only': 'Yalnızca dahili',
      'Shareable externally': 'Dışa aktarılabilir',
      'Exploratory': 'Keşif',
      'Drafting': 'Taslak',
      'Pending signature': 'İmza bekliyor',
      'Reported signed': 'İmzalandı (bildirildi)',
      'Verified signed': 'İmzalandı (doğrulandı)',
      'Active implementation': 'Uygulama sürüyor',
      'Completed': 'Tamamlandı',
      'Expired': 'Süresi doldu',
      'Terminated': 'Feshedildi',
      'Not started': 'Başlamadı',
      'In progress': 'Devam ediyor',
      'At risk': 'Risk altında',
      'Overdue': 'Gecikmiş',
      'On hold': 'Beklemede',
      'Cancelled': 'İptal edildi',
      'Unverified': 'Doğrulanmadı',
      'Pending verification': 'Doğrulama bekliyor',
      'Verified': 'Doğrulandı',
      'Rejected': 'Reddedildi',
      'Memorandum of Understanding': 'Mutabakat Zaptı (MoU)',
      'Letter of Intent': 'Niyet Mektubu (LoI)',

      /* ------------------------------------------------------------ actions */
      'Add user': 'Kullanıcı ekle',
      'Edit': 'Düzenle',
      'Delete': 'Sil',
      'Save user': 'Kullanıcıyı kaydet',
      'Cancel': 'İptal',
      'Export': 'Dışa aktar',
      'Refresh': 'Yenile',
      'Retry': 'Yeniden dene',
      'Clear': 'Temizle',
      'Clear filters': 'Filtreleri temizle',
      'Add activity': 'Faaliyet ekle',
      'Submit report': 'Rapor gönder',
      'Update': 'Güncelle',
      '+ Milestone': '+ Kilometre taşı',
      'Register': 'Kayıt',
      'Print': 'Yazdır',
      'View all': 'Tümünü gör',
      'All reports': 'Tüm raporlar',
      'Access code': 'Erişim kodu',

      /* ------------------------------------------------------ sign-in screen */
      'Partner access': 'Ortak erişimi',
      'Sign in to the command centre': 'Komuta merkezine giriş',
      'Staff whose Google account the deployment recognises are signed in automatically. Everyone else confirms the address PPS registered for them.':
        'Kurulumun tanıdığı Google hesabına sahip personel otomatik olarak giriş yapar. Diğer kullanıcılar PPS tarafından kaydedilen adresi doğrular.',
      'Institutional email': 'Kurumsal e-posta',
      'Email me a code': 'Bana kod gönder',
      'I have an invitation code': 'Davet kodum var',
      'Six-digit code from the email': 'E-postadaki altı haneli kod',
      'Sign in': 'Giriş yap',
      'Use a different address': 'Farklı bir adres kullan',
      'Invitation code': 'Davet kodu',
      'Use invitation': 'Daveti kullan',
      'Back to email sign-in': 'E-posta ile girişe dön',
      'Access is limited to the collaborations and activities PPS has shared with your agency.':
        'Erişim, PPS’nin kurumunuzla paylaştığı iş birlikleri ve faaliyetlerle sınırlıdır.',
      'Code sent to {email}. It expires in ten minutes and can be used once.':
        '{email} adresine kod gönderildi. On dakika geçerlidir ve bir kez kullanılabilir.',
      'PPS issues this code for one external partner account. It can be used once and expires after seven days.':
        'Bu kod PPS tarafından tek bir dış ortak hesabı için üretilir. Bir kez kullanılabilir ve yedi gün sonra geçersiz olur.',
      'Working…': 'İşleniyor…',
      /* --------------------------------------------------------------- KPIs */
      'Partner Institutions': 'Ortak Kurumlar',
      'Verified MoUs': 'Doğrulanmış MoU',
      'Verified LoIs': 'Doğrulanmış LoI',
      'Awaiting Verification': 'Doğrulama Bekliyor',
      'No Implementation': 'Uygulama Yok',
      'Ongoing': 'Sürüyor',
      'No PIC': 'Sorumlu Yok',
      'No timeline': 'Takvim Yok',
      'Outdated reports': 'Eski Raporlar',
      'Completion': 'Tamamlanma',
      'Reporting': 'Raporlama',
      'Agreements': 'Anlaşmalar',
      'Activity Delivery by Faculty': 'Fakülteye Göre Faaliyet Teslimi',
      'Collaboration by Country': 'Ülkeye Göre İş Birliği',
      'Collaboration Health': 'İş Birliği Sağlığı',
      'Implementation Timeline': 'Uygulama Takvimi',
      'Upcoming Actions': 'Yaklaşan İşlemler',
      'Delivery snapshot': 'Teslim özeti',
      'People': 'Kişiler',
      'No faculty activity yet': 'Henüz fakülte faaliyeti yok',
      'No countries yet': 'Henüz ülke yok',
      'Nothing pending': 'Bekleyen yok',
      'No scheduled collaborations in this period': 'Bu dönemde planlanmış iş birliği yok',

      /* ------------------------------------------------------------ filters */
      'All Programmes': 'Tüm Programlar',
      'All Agreement Types': 'Tüm Anlaşma Türleri',
      'All statuses': 'Tüm durumlar',
      'All faculties': 'Tüm fakülteler',
      'All Faculties': 'Tüm Fakülteler',
      'All Status': 'Tüm Durumlar',
      'Data settings': 'Veri ayarları',
      'This Quarter': 'Bu Çeyrek',
      'This Year': 'Bu Yıl',
      'Attention': 'Dikkat',
      'Not assessed': 'Değerlendirilmedi',
      'ONGOING': 'SÜRÜYOR',
      'COMPLETED': 'TAMAMLANDI',
      'OVERDUE': 'GECİKMİŞ',
      'NO PIC': 'SORUMLU YOK',
      'NO TIMELINE': 'TAKVİM YOK',
      'OUTDATED REPORTS': 'ESKİ RAPORLAR',
      'COMPLETION': 'TAMAMLANMA',
      'REPORTING': 'RAPORLAMA',
      'To be checked by PPS': 'PPS tarafından kontrol edilecek',
      'Not counted as signed': 'İmzalanmış sayılmaz',
      'Signed, no activities': 'İmzalandı, faaliyet yok',
      'All countries': 'Tüm ülkeler',
      'All synthetic examples': 'Tüm sentetik örnekler',
      'Institutional records': 'Kurumsal kayıtlar',
      'All': 'Tümü',
      'Table': 'Tablo',
      'Calendar': 'Takvim',
      'New collaboration': 'Yeni iş birliği',
      'Open': 'Aç',
      '+ Activity': '+ Faaliyet',
      'Search agency, activity, PIC, reference…': 'Kurum, faaliyet, sorumlu veya referans arayın…',

      /* -------------------------------------------------------------- forms */
      'Full name': 'Ad soyad',
      'Email (also the user ID)': 'E-posta (aynı zamanda kullanıcı kimliği)',
      'Role': 'Rol',
      'Status': 'Durum',
      'Faculty (faculty admin / PIC)': 'Fakülte (fakülte yöneticisi / sorumlu)',
      'Agency (external agency only)': 'Kurum (yalnızca dış kurum)',
      'Activity title': 'Faaliyet başlığı',
      'Classification': 'Sınıflandırma',
      'Category': 'Kategori',
      'Faculty': 'Fakülte',
      'Progress (%)': 'İlerleme (%)',
      'Planned start': 'Planlanan başlangıç',
      'Target completion': 'Hedef tamamlanma',
      'Actual start': 'Gerçek başlangıç',
      'Actual completion': 'Gerçek tamamlanma',
      'Visibility': 'Görünürlük',
      'Source reference': 'Kaynak referansı',
      'Description': 'Açıklama',
      'Person in charge': 'Sorumlu kişi',
      'Collaboration': 'İş birliği',
      'Document title': 'Belge başlığı',
      'Document URL': 'Belge bağlantısı',
      'Save': 'Kaydet',
      'Create': 'Oluştur',
      'Save activity': 'Faaliyeti kaydet',
      'Close': 'Kapat',
      'No records': 'Kayıt yok',
      'No collaborations match the current filters': 'Mevcut filtrelerle eşleşen iş birliği yok',
      'No users registered': 'Kayıtlı kullanıcı yok',
      'No notifications': 'Bildirim yok',

      /* ------------------------------------------------------------- toasts */
      'Action failed': 'İşlem başarısız',
      'Save failed': 'Kaydetme başarısız',
      'User updated': 'Kullanıcı güncellendi',
      'User added': 'Kullanıcı eklendi',
      'Signed in': 'Giriş yapıldı',
      'Could not issue a code': 'Kod oluşturulamadı',
      'Not permitted': 'İzin yok',
      'Export ready': 'Dışa aktarma hazır',
      'Export failed': 'Dışa aktarma başarısız',
      'Could not load records': 'Kayıtlar yüklenemedi',
      'No authorised access': 'Yetkili erişim yok',
      'Settings saved': 'Ayarlar kaydedildi',
      'Verification failed': 'Doğrulama başarısız',

      'just now': 'az önce',
      '{count} min ago': '{count} dk önce',
      '{count} h ago': '{count} sa önce',
      '{count} days ago': '{count} gün önce',
      '{count} months ago': '{count} ay önce',
      '{count} years ago': '{count} yıl önce'
    }
  };

  let locale = 'en';

  function t(key, vars) {
    if (key === null || key === undefined) return '';
    const table = DICT[locale];
    let out = table && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : key;
    if (vars) {
      out = String(out).replace(/\{(\w+)\}/g, (match, name) => (vars[name] === undefined ? match : String(vars[name])));
    }
    return out;
  }

  const T = {
    t,
    languages: [{ id: 'en', label: 'EN' }, { id: 'tr', label: 'TR' }],
    current() { return locale; },
    set(next) {
      locale = next === 'tr' ? 'tr' : 'en';
      if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.setAttribute('lang', locale);
      }
      return locale;
    },
    /** Translation table for a language — used by tests and coverage checks. */
    table(language) { return DICT[language] || {}; }
  };

  window.SCCC = window.SCCC || {};
  window.SCCC.T = T;
})();
