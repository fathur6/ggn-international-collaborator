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
      'Not yet assigned': 'Henüz atanmadı',
      'Not an external account': 'Dış kurum değil',
      'Add user': 'Kullanıcı ekle',
      'Edit user': 'Kullanıcıyı düzenle',
      'Authorisation registry entry': 'Yetkilendirme kaydı',
      'Registering an email here does not authenticate the person. The live deployment resolves identity from the verified Google session and denies unknown accounts by default.':
        'Buraya e-posta kaydetmek kişiyi kimlik doğrulamaz. Canlı kurulum kimliği doğrulanmış Google oturumundan çözer ve bilinmeyen hesapları varsayılan olarak reddeder.',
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
      /* activity lifecycle stages and their dashboard definitions */
      'In Preparation': 'Hazırlık Aşamasında',
      'Pending Approval': 'Onay Bekliyor',
      'Approved, Not Started': 'Onaylandı, Başlamadı',
      'Not Approved': 'Onaylanmadı',
      'The team is developing the proposal, grant application, or activity plan. It has yet to be formally submitted.':
        'Ekip öneriyi, hibe başvurusunu veya faaliyet planını hazırlıyor. Henüz resmi olarak sunulmadı.',
      'The proposal or application has been formally submitted and is awaiting a decision.':
        'Öneri veya başvuru resmi olarak sunuldu ve karar bekleniyor.',
      'The activity has received formal approval, and implementation has yet to begin.':
        'Faaliyet resmi onay aldı, uygulama henüz başlamadı.',
      'The approved activity has started and implementation is underway.':
        'Onaylanan faaliyet başladı ve uygulama sürüyor.',
      'Work has been temporarily paused. The record should state the reason and the expected review or restart date.':
        'Çalışma geçici olarak durduruldu. Kayıt, nedeni ve beklenen inceleme veya yeniden başlama tarihini belirtmelidir.',
      'The agreed activity or deliverables have been completed. Final report submission can be tracked separately.':
        'Kararlaştırılan faaliyet veya çıktılar tamamlandı. Nihai rapor teslimi ayrıca izlenebilir.',
      'The approving authority declined the proposal or application.':
        'Onay makamı öneriyi veya başvuruyu reddetti.',
      'The team withdrew the proposal or decided to discontinue the activity.':
        'Ekip öneriyi geri çekti veya faaliyeti sürdürmemeye karar verdi.',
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
      'On track': 'Yolunda',
      /* partners */
      'Partners': 'Ortaklar',
      'Faculties': 'Fakülteler',
      'Faculties & Institutes': 'Fakülteler ve Enstitüler',
      'Search faculty or institute…': 'Fakülte veya enstitü ara…',
      'Track collaboration and activity progress across UniSZA faculties and institutes.': 'UniSZA fakülte ve enstitülerindeki iş birliği ve faaliyet ilerlemesini izleyin.',
      'No faculties or institutes match': 'Eşleşen fakülte veya enstitü yok',
      'View activities': 'Faaliyetleri görüntüle',
      'Proposals': 'Öneriler',
      'University': 'Üniversite',
      'Non-Government Organization (NGO)': 'Sivil Toplum Kuruluşu (STK)',
      'Other Agency': 'Diğer Kurum',
      'Partner categories': 'Ortak Kategorileri',
      'Add partner': 'Ortak ekle',
      'Common activity': 'Yaygın faaliyet',
      'Start collaboration': 'İş birliği başlat',
      'Propose activity': 'Faaliyet öner',
      'Choose the signed instrument this activity belongs to.': 'Bu faaliyetin bağlı olduğu imzalı belgeyi seçin.',
      'This partner has no signed instrument yet.': 'Bu ortağın henüz imzalı bir belgesi yok.',
      'Signed instrument': 'İmzalı belge',
      'The activity is recorded under your faculty; the instrument itself stays with its owners.':
        'Faaliyet kendi fakülteniz adına kaydedilir; belgenin kendisi sahiplerinde kalır.',
      'Start a collaboration with this partner first, then propose the activity under it.':
        'Önce bu ortakla bir iş birliği başlatın, ardından faaliyeti onun altında önerin.',
      'Unable to load collaborations': 'İş birlikleri yüklenemedi',
      'Reclassify agency categories': 'Kurum kategorilerini yeniden sınıflandır',
      'Reclassify': 'Yeniden sınıflandır',
      'Older agency types are rewritten as University, NGO or Other Agency. Nothing is deleted; running it again changes nothing.':
        'Eski kurum türleri Üniversite, STK veya Diğer Kurum olarak yeniden yazılır. Hiçbir şey silinmez; tekrar çalıştırmak bir şey değiştirmez.',
      'Agency categories updated': 'Kurum kategorileri güncellendi',
      'Reclassification failed': 'Yeniden sınıflandırma başarısız',
      '{count} record(s) changed.': '{count} kayıt değiştirildi.',
      'PPS confirms signing and approval.': 'İmza ve onayı PPS doğrular.',
      'Recorded by PPS once signed.': 'İmzalandıktan sonra PPS tarafından kaydedilir.',
      'PPS decides when a record becomes shareable.': 'Bir kaydın paylaşılabilir olacağına PPS karar verir.',
      'Choose a common activity (optional)…': 'Yaygın bir faaliyet seçin (isteğe bağlı)…',
      'Fills the title and category below. You can edit both afterwards.':
        'Aşağıdaki başlığı ve kategoriyi doldurur. İkisini de sonra düzenleyebilirsiniz.',
      'Examination / viva': 'Sınav / viva',
      '{count} partner(s)': '{count} ortak',
      '{count} partner(s) across three categories. Open a category to narrow the register.':
        '{count} ortak, üç kategoride. Kaydı daraltmak için bir kategori açın.',
      '{count} partner(s) in {category}. Choose the same button again to see every category.':
        '{category} kategorisinde {count} ortak. Tüm kategorileri görmek için aynı düğmeye tekrar basın.',
      '{count} activities': '{count} faaliyet',
      'Activity lifecycle': 'Faaliyet Yaşam Döngüsü',
      'Hover or focus a card to read what the stage means. Counts use the status recorded on each activity.':
        'Aşamanın ne anlama geldiğini okumak için kartın üzerine gelin veya klavyeyle odaklanın. Sayımlar, her faaliyette kayıtlı durumu kullanır.',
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
      '{count} registered': '{count} kayıtlı',
      '{count} reported, unverified': '{count} bildirildi, doğrulanmadı',
      'Deadline in {count} day(s)': 'Son tarih {count} gün sonra',
      'Progress report outdated ({count} days)': 'İlerleme raporu güncel değil ({count} gün)',
      'Agreement expires in {count} day(s)': 'Anlaşma {count} gün içinde sona eriyor',
      'Overdue activity': 'Gecikmiş faaliyet',
      'No progress report submitted': 'İlerleme raporu gönderilmedi',
      'Agreement awaiting verification': 'Anlaşma doğrulama bekliyor',
      'Newly assigned activity': 'Yeni atanan faaliyet',
      'Email': 'E-posta',
      'Name': 'Ad',
      'Progress': 'İlerleme',
      'Today': 'Bugün',
      'COLLABORATION / ACTIVITY': 'İŞ BİRLİĞİ / FAALİYET',
      'Demonstration data.': 'Gösterim verisi.',
      'Records marked DEMO are fictional and stored only in this browser.': 'DEMO işaretli kayıtlar kurgusaldır ve yalnızca bu tarayıcıda saklanır.',
      'All records and identities are synthetic and stored only in this browser. No institutional records are included.':
        'Tüm kayıtlar ve kimlikler sentetiktir ve yalnızca bu tarayıcıda saklanır. Kurumsal kayıt içermez.',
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

      /* -------------------------------------------------------- table heads */
      'ACTION': 'İŞLEM',
      'ACTIVITIES': 'FAALİYETLER',
      'ACTIVITY': 'FAALİYET',
      'AGE': 'YAŞ',
      'AGREEMENTS': 'ANLAŞMALAR',
      'CATEGORY': 'KATEGORİ',
      'CODE': 'KOD',
      'COLLABORATION': 'İŞ BİRLİĞİ',
      'CONTACT': 'İLETİŞİM',
      'COUNTRY': 'ÜLKE',
      'DETAIL': 'AYRINTI',
      'DONE': 'TAMAM',
      'ENTITY': 'VARLIK',
      'FACULTY': 'FAKÜLTE',
      'ID': 'KİMLİK',
      'INSTITUTION': 'KURUM',
      'LAST LOGIN': 'SON GİRİŞ',
      'LAST REPORT': 'SON RAPOR',
      'NAME': 'AD',
      'OVERDUE': 'GECİKMİŞ',
      'PIC': 'SORUMLU',
      'PROGRESS': 'İLERLEME',
      'ROLE': 'ROL',
      'SCOPE': 'KAPSAM',
      'STATUS': 'DURUM',
      'TARGET': 'HEDEF',
      'USAGE': 'KULLANIM',
      'USER': 'KULLANICI',
      'WHEN': 'ZAMAN',

      'Never': 'Hiç',
      'How identities work': 'Kimlikler nasıl çalışır',
      'NC Office and Graduate School (PPS). Full institutional access.': 'NC Ofisi ve Lisansüstü Okulu (PPS). Tam kurumsal erişim.',
      'Faculty-scoped access to collaborations, activities and reports.': 'İş birlikleri, faaliyetler ve raporlara fakülte kapsamlı erişim.',
      'Access limited to assigned collaborations and activities.': 'Atanan iş birlikleri ve faaliyetlerle sınırlı erişim.',
      'Read-only, agency-scoped access to externally shareable information.': 'Dışa aktarılabilir bilgilere salt okunur, kurum kapsamlı erişim.',
      'Each user is stored once, keyed by their institutional email. PPS can add or delete faculty users; deleting an account unlinks its live assignments but keeps every report and audit entry attributed to that email.':
        'Her kullanıcı kurumsal e-postasıyla bir kez kaydedilir. PPS fakülte kullanıcılarını ekleyebilir veya silebilir; hesap silindiğinde canlı atamaları bağlantısız kalır ancak her rapor ve denetim kaydı o e-postaya bağlı kalır.',
      /* ------------------------------------------------------------- hints */
      'Agency viewers only ever receive records marked shareable.': 'Kurum izleyicileri yalnızca paylaşılabilir olarak işaretlenmiş kayıtları alır.',
      'Drive permissions are checked separately in production.': 'Drive izinleri canlı ortamda ayrıca denetlenir.',
      'Internal reports are never returned to external accounts.': 'Dahili raporlar dış hesaplara hiçbir zaman verilmez.',
      'Leave blank when progress is unknown.': 'İlerleme bilinmiyorsa boş bırakın.',
      'Never invent a reference number.': 'Asla bir referans numarası uydurmayın.',
      'Only Implementation counts toward delivery KPIs.': 'Teslim KPI’larına yalnızca Uygulama sayılır.',
      'Only when the target must change; updates the activity target.': 'Yalnızca hedefin değişmesi gerektiğinde; faaliyet hedefini günceller.',
      'Optional: used for server-side permission checks.': 'İsteğe bağlı: sunucu tarafı izin kontrolleri için kullanılır.',
      'Potential areas described here are not implementation activities.': 'Burada açıklanan potansiyel alanlar uygulama faaliyeti değildir.',

      /* -------------------------------------------------------- empty states */
      'No activities match': 'Eşleşen faaliyet yok',
      'No activities recorded': 'Kayıtlı faaliyet yok',
      'No agencies match': 'Eşleşen kurum yok',
      'No audit entries in this view': 'Bu görünümde denetim kaydı yok',
      'No audit events match': 'Eşleşen denetim olayı yok',
      'No collaborations to assess': 'Değerlendirilecek iş birliği yok',
      'No documents attached': 'Ekli belge yok',
      'No faculties yet': 'Henüz fakülte yok',
      'Collaboration not available': 'İş birliği kullanılamıyor',
      'Master data is restricted': 'Ana veriler kısıtlı',
      'No reports recorded': 'Kayıtlı rapor yok',
      'No milestones': 'Kilometre taşı yok',
      'No records': 'Kayıt yok',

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


  /* ------------------------------------------------------ server messages */
  // Server copy is English. Rather than change the API protocol, the adapter
  // translates the message it receives: known codes first, then the recurring
  // validation patterns, otherwise the original sentence.
  const SERVER_CODES = {
    IDENTITY_UNAVAILABLE: 'Google hesabınız doğrulanamadı. UniSZA hesabınızla giriş yapın veya PPS tarafından kaydedilen adresle ortak girişini kullanın.',
    OWNER_ACCOUNT: 'Bu hesap kurulumun sahibidir. Panoyu kullanmak için kendi hesabınızla giriş yapın.',
    NOT_REGISTERED: 'Bu adres bu çalışma alanı için kayıtlı değil.',
    INACTIVE: 'Bu hesap etkin değil. Yöneticiyle iletişime geçin.',
    INVALID_ROLE: 'Bu hesabın rolü geçersiz olduğu için erişim reddedildi.',
    EXTERNAL_DISABLED: 'Dış kurum erişimi şu anda kapalı. PPS’nin EXTERNAL_ACCESS_ENABLED ayarını doğrulaması gerekiyor.',
    SIGNIN_RATE_LIMITED: 'Bu adres için çok fazla kod istendi. Bir saat sonra tekrar deneyin.',
    SIGNIN_INVALID_CODE: 'Kod doğru değil.',
    SIGNIN_EXPIRED: 'Kodun süresi doldu. Yeni bir kod isteyin.',
    SIGNIN_TOO_MANY_ATTEMPTS: 'Bu kod için çok fazla deneme yapıldı. Yeni bir kod isteyin.',
    MAIL_NOT_AUTHORISED: 'E-posta gönderimi henüz yetkilendirilmedi. PPS’nin editörde "send email" iznini onaylaması gerekiyor.',
    UNKNOWN_ENDPOINT: 'Bilinmeyen uç nokta.',
    FORBIDDEN: 'Rolünüz bu işleme izin vermiyor.'
  };

  const SERVER_EXACT = {
    'That email address is already registered.': 'Bu e-posta adresi zaten kayıtlı.',
    'Not permitted.': 'İzin yok.',
    'User not found.': 'Kullanıcı bulunamadı.',
    'Activity not found.': 'Faaliyet bulunamadı.',
    'Collaboration not found.': 'İş birliği bulunamadı.',
    'Faculty administrators require a faculty.': 'Fakülte yöneticileri için bir fakülte gereklidir.',
    'External agency accounts require an agency.': 'Dış kurum hesapları için bir kurum gereklidir.',
    'At least one active super administrator must remain.': 'En az bir etkin süper yönetici kalmalıdır.',
    'The database is busy with another update. Please retry in a moment.': 'Veritabanı başka bir güncellemeyle meşgul. Lütfen biraz sonra tekrar deneyin.',
    'No recognised settings were supplied.': 'Tanınan bir ayar gönderilmedi.',
    'Email is the user ID and cannot be changed. Deactivate this account and register a new one instead.':
      'E-posta kullanıcı kimliğidir ve değiştirilemez. Bu hesabı devre dışı bırakıp yeni bir hesap kaydedin.'
  };

  const SERVER_PATTERNS = [
    [/^(.+) is required\.$/, (m, field) => t(field) + ' zorunludur.'],
    [/^(.+) must be a valid date \(yyyy-mm-dd\)\.$/, (m, field) => t(field) + ' geçerli bir tarih olmalıdır (yyyy-aa-gg).'],
    [/^(.+) must be between 0 and 100\.$/, (m, field) => t(field) + ' 0 ile 100 arasında olmalıdır.'],
    [/^(.+) must be a number\.$/, (m, field) => t(field) + ' bir sayı olmalıdır.'],
    [/^(.+) must be (\d+) characters or fewer\.$/, (m, field, n) => t(field) + ' en fazla ' + n + ' karakter olabilir.'],
    [/^(.+) has an invalid value: (.*)$/, (m, field, value) => t(field) + ' geçersiz bir değere sahip: ' + value],
    [/^Record not found: (.*)$/, (m, id) => 'Kayıt bulunamadı: ' + id],
    [/^Setting (.+) must be a number\.$/, (m, key) => 'Ayar ' + key + ' bir sayı olmalıdır.'],
    [/^Setting (.+) must be between 0 and 100\.$/, (m, key) => 'Ayar ' + key + ' 0 ile 100 arasında olmalıdır.'],
    [/^Health weights must total 100 \(currently (.+)\)\.$/, (m, total) => 'Sağlık ağırlıkları toplamı 100 olmalıdır (şu anda ' + total + ').']
  ];

  function serverMessage(code, message) {
    const text = String(message || '');
    if (locale !== 'tr') return text;
    if (code && SERVER_CODES[code]) return SERVER_CODES[code];
    if (SERVER_EXACT[text]) return SERVER_EXACT[text];
    for (let i = 0; i < SERVER_PATTERNS.length; i++) {
      const pattern = SERVER_PATTERNS[i];
      if (pattern[0].test(text)) return text.replace(pattern[0], pattern[1]);
    }
    return text;
  }

  const T = {
    t,
    server: serverMessage,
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
