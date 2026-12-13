/**
 * Hukuki metinlerin TAM üç dilli sürümleri (TR asıl metindir; EN/AR sadık çevirilerdir).
 * NOT: Metinler okulun hukuk birimince henüz onaylanmadı (config/legal.js → taslak: true, iç not).
 * Çeviride anlam farkı olursa Türkçe metin esas alınır (her dilin sonunda belirtilir).
 * Bu dosya i18n-testi kaynak taramasının dışındadır: üç dil burada bilinçli olarak yan yana durur.
 */
import { Link } from 'react-router-dom';

/* ============================== KVKK / Aydınlatma Metni ============================== */
export const KVKK = {
  tr: ({ platform, kurum }) => (
    <>
      <p>
        {platform}, {kurum} öğrencileri ve çalışanları için proje, kulüp ve etkinlik iş birliği sağlayan bir platformdur.
        Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamında verilerinizin nasıl işlendiğini açıklar.
      </p>
      <h2>1. Veri sorumlusu</h2>
      <p>Verileriniz, {kurum} adına platformu işleten veri sorumlusu tarafından işlenir.</p>
      <h2>2. İşlenen veriler</h2>
      <ul>
        <li><strong>Hesap verileri:</strong> okul e-posta adresi, ad soyad, rol (öğrenci / kulüp temsilcisi), parola (yalnızca şifrelenmiş olarak).</li>
        <li><strong>Profil verileri:</strong> fakülte, bölüm, sınıf, biyografi, yetenekler, ilgi alanları, profil ve kapak fotoğrafı, isteğe bağlı telefon, GitHub ve LinkedIn bağlantıları.</li>
        <li><strong>İçerik verileri:</strong> projeler, gönderiler (yazı, fotoğraf ve video), yorumlar, beğeniler ve kaydedilenler, başvurular, yüklediğiniz özgeçmiş (CV) dosyaları, kulüp ve etkinlik kayıtları, mesajlar ve ekip sohbeti, geri bildirimleriniz.</li>
        <li><strong>Kullanım verileri:</strong> giriş zamanı ve cihaz bilgisi (güvenlik amacıyla giriş kaydı), bildirim tercihleri ve bildirim aboneliği bilgisi, arayüz tercihleri (tema, dil).</li>
      </ul>
      <h2>3. İşleme amaçları ve hukuki sebepler</h2>
      <ul>
        <li>Üyelik ve kimlik doğrulama (e-posta doğrulama kodu), hesabın güvenliği — sözleşmenin kurulması ve ifası, meşru menfaat.</li>
        <li>Proje ekibi kurma, başvuru, mesajlaşma ve bildirim hizmetlerinin sunulması — sözleşmenin ifası.</li>
        <li>Kötüye kullanımın önlenmesi, şikâyetlerin incelenmesi, platform güvenliği — meşru menfaat, hukuki yükümlülük.</li>
        <li>Hizmetin geliştirilmesi (geri bildirimler) — meşru menfaat.</li>
      </ul>
      <h2>3a. Geri bildirimler, anonimlik ve araştırma izni</h2>
      <ul>
        <li><strong>Adınızı paylaşma (varsayılan):</strong> geri bildirim formunda “Adımı paylaş” varsayılan olarak açıktır; bu durumda adınız, bölümünüz, fakülteniz ve sınıfınız yöneticiye ve yönetici e-postasına görünür; e-posta adresiniz paylaşılmaz. “Yanıt almak istiyorum”u seçerseniz yöneticinin yanıtı size uygulama içi bildirim olarak iletilir.</li>
        <li><strong>Anonim gönderim (isteğe bağlı):</strong> “Adımı paylaş”ı kapatırsanız adınız, e-postanız ve kullanıcı kimliğiniz geri bildirimle birlikte kaydedilmez. Kötüye kullanımı önlemek (günde en fazla 5 gönderim) için yalnızca her gün değişen gizli bir anahtarla üretilmiş, geri döndürülemez bir özet tutulur; bu anahtar 2 gün içinde silinir ve özet artık kimseyle eşleştirilemez. Anonim gönderilere eklenen görseller de yükleyen kişiyle ilişkilendirilmeden saklanır.</li>
        <li><strong>İletim:</strong> geri bildiriminiz yalnızca site yöneticisine ve yönetici e-posta adresine iletilir; görseller e-postada 7 gün geçerli, kişiye özel bağlantılarla gösterilir. Diğer kullanıcılar geri bildirimleri göremez.</li>
        <li><strong>Araştırma / ders bildirisi (isteğe bağlı, açık rıza):</strong> “Anonim olarak araştırmada kullanılabilir” kutusunu işaretlerseniz mesajınız ve puanınız, adınız ve kimliğiniz olmadan akademik bir çalışmada örnek olarak kullanılabilir. İşaretlemezseniz geri bildiriminiz araştırma amaçlı dışa aktarımlara hiç dahil edilmez. Rızanızı vermemek hiçbir hizmeti etkilemez.</li>
      </ul>
      <h2>4. Verilerin kimlerle paylaşıldığı</h2>
      <p>
        Verileriniz üçüncü kişilere satılmaz. Hizmetin sunulması için yurt dışında bulunabilen altyapı sağlayıcılarından
        yararlanılır: veritabanı ve dosya depolama (Supabase), barındırma (Netlify), e-posta gönderimi ve yapay zekâ asistanı
        (asistana yazdığınız metin yanıt üretmek için sağlayıcıya iletilir). Profil bilgileriniz ve paylaştığınız projeler giriş yapmış
        diğer üyeler tarafından görülebilir; CV dosyanız yalnızca başvurduğunuz projenin sahibi tarafından görülebilir.
      </p>
      <h2>5. Saklama süresi</h2>
      <p>Verileriniz hesabınız açık olduğu sürece saklanır. <strong>Hesabımı Sil</strong> seçeneğiyle hesabınızı ve ilişkili tüm verilerinizi (projeler, mesajlar, dosyalar dahil) kalıcı olarak silebilirsiniz.</p>
      <h2>6. Haklarınız</h2>
      <p>KVKK madde 11 uyarınca verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, düzeltme, silme ve itiraz etme haklarına sahipsiniz. Profil bilgilerinizi dilediğiniz zaman değiştirebilir, hesabınızı silebilirsiniz.</p>
    </>
  ),

  en: ({ platform, kurum }) => (
    <>
      <p>
        {platform} is a platform that enables project, club and event collaboration for the students and staff of {kurum}.
        This notice explains how your data is processed under the Turkish Personal Data Protection Law No. 6698 (KVKK).
      </p>
      <h2>1. Data controller</h2>
      <p>Your data is processed by the data controller operating the platform on behalf of {kurum}.</p>
      <h2>2. Data we process</h2>
      <ul>
        <li><strong>Account data:</strong> university e-mail address, full name, role (student / club representative), password (stored only in encrypted form).</li>
        <li><strong>Profile data:</strong> faculty, department, year, bio, skills, interests, profile and cover photos, and optionally your phone number, GitHub and LinkedIn links.</li>
        <li><strong>Content data:</strong> projects, posts (text, photos and videos), comments, likes and saved items, applications, CV files you upload, club and event registrations, messages and team chat, and your feedback.</li>
        <li><strong>Usage data:</strong> sign-in time and device information (sign-in log for security purposes), notification preferences and notification subscription details, interface preferences (theme, language).</li>
      </ul>
      <h2>3. Purposes and legal grounds</h2>
      <ul>
        <li>Membership and identity verification (e-mail verification code) and account security — formation and performance of a contract, legitimate interest.</li>
        <li>Providing team building, applications, messaging and notification services — performance of a contract.</li>
        <li>Preventing abuse, reviewing reports and keeping the platform secure — legitimate interest, legal obligation.</li>
        <li>Improving the service (feedback) — legitimate interest.</li>
      </ul>
      <h2>3a. Feedback, anonymity and research consent</h2>
      <ul>
        <li><strong>Sharing your name (default):</strong> “Share my name” is on by default in the feedback form; in that case your name, department, faculty and year are visible to the administrator and the administrator’s e-mail, while your e-mail address is not shared. If you choose “I would like a reply”, the administrator’s reply reaches you as an in-app notification.</li>
        <li><strong>Anonymous submission (optional):</strong> if you turn “Share my name” off, your name, e-mail and user ID are not stored with your feedback. To prevent abuse (at most 5 submissions per day), only an irreversible hash generated with a secret key that changes daily is kept; this key is deleted within 2 days, after which the hash can no longer be linked to anyone. Images attached to anonymous feedback are also stored without being linked to the uploader.</li>
        <li><strong>Delivery:</strong> your feedback is delivered only to the site administrator and the administrator’s e-mail address; images in the e-mail are shown through personal links valid for 7 days. Other users cannot see feedback.</li>
        <li><strong>Research / course paper (optional, explicit consent):</strong> if you tick “May be used anonymously in research”, your message and rating may be used as an example in an academic study without your name or identity. If you do not tick it, your feedback is never included in research exports. Not giving consent does not affect any service.</li>
      </ul>
      <h2>4. Who we share data with</h2>
      <p>
        Your data is never sold to third parties. To provide the service we use infrastructure providers that may be located abroad:
        database and file storage (Supabase), hosting (Netlify), e-mail delivery and the AI assistant (the text you write to the assistant
        is sent to the provider to generate a reply). Your profile and the projects you share can be seen by other signed-in members;
        your CV can only be seen by the owner of the project you apply to.
      </p>
      <h2>5. Retention period</h2>
      <p>Your data is kept for as long as your account is open. With the <strong>Delete my account</strong> option you can permanently delete your account and all related data (including projects, messages and files).</p>
      <h2>6. Your rights</h2>
      <p>Under Article 11 of the KVKK you have the right to learn whether your data is processed, to request information, and to request correction, deletion or to object. You can change your profile information and delete your account at any time.</p>
      <p className="muted"><em>This is a translation provided for convenience; in case of any discrepancy, the Turkish text prevails.</em></p>
    </>
  ),

  ar: ({ platform, kurum }) => (
    <>
      <p>
        {platform} منصّة تتيح التعاون في المشاريع والأندية والفعاليات لطلاب وموظفي {kurum}.
        يوضح هذا الإشعار كيفية معالجة بياناتك وفقًا لقانون حماية البيانات الشخصية التركي رقم 6698 (KVKK).
      </p>
      <h2>1. المسؤول عن البيانات</h2>
      <p>تتم معالجة بياناتك من قِبل المسؤول عن البيانات الذي يشغّل المنصّة نيابةً عن {kurum}.</p>
      <h2>2. البيانات التي نعالجها</h2>
      <ul>
        <li><strong>بيانات الحساب:</strong> بريد الجامعة الإلكتروني، الاسم الكامل، الدور (طالب / ممثل نادٍ)، كلمة المرور (تُحفظ مشفّرة فقط).</li>
        <li><strong>بيانات الملف الشخصي:</strong> الكلية، القسم، السنة الدراسية، النبذة، المهارات، الاهتمامات، صورة الملف وصورة الغلاف، واختياريًا رقم الهاتف وروابط GitHub وLinkedIn.</li>
        <li><strong>بيانات المحتوى:</strong> المشاريع، المنشورات (نصوص وصور وفيديوهات)، التعليقات، الإعجابات والمحفوظات، الطلبات، ملفات السيرة الذاتية التي ترفعها، التسجيل في الأندية والفعاليات، الرسائل ودردشة الفريق، وملاحظاتك.</li>
        <li><strong>بيانات الاستخدام:</strong> وقت تسجيل الدخول ومعلومات الجهاز (سجل الدخول لأغراض أمنية)، تفضيلات الإشعارات وبيانات الاشتراك فيها، وتفضيلات الواجهة (السمة، اللغة).</li>
      </ul>
      <h2>3. أغراض المعالجة وأسسها القانونية</h2>
      <ul>
        <li>العضوية والتحقق من الهوية (رمز التحقق بالبريد) وأمان الحساب — إبرام العقد وتنفيذه، والمصلحة المشروعة.</li>
        <li>تقديم خدمات تكوين فرق المشاريع والطلبات والمراسلة والإشعارات — تنفيذ العقد.</li>
        <li>منع إساءة الاستخدام ومراجعة البلاغات وحماية أمان المنصّة — المصلحة المشروعة، والالتزام القانوني.</li>
        <li>تطوير الخدمة (الملاحظات) — المصلحة المشروعة.</li>
      </ul>
      <h2>3أ. الملاحظات وإخفاء الهوية وموافقة البحث</h2>
      <ul>
        <li><strong>مشاركة اسمك (افتراضيًا):</strong> خيار «مشاركة اسمي» مُفعّل افتراضيًا في نموذج الملاحظات؛ وفي هذه الحالة يظهر اسمك وقسمك وكليتك وسنتك الدراسية للمسؤول ولبريده الإلكتروني، ولا يُشارك بريدك الإلكتروني. وإذا اخترت «أرغب في تلقّي رد» يصلك رد المسؤول كإشعار داخل التطبيق.</li>
        <li><strong>الإرسال دون هوية (اختياري):</strong> إذا أطفأت «مشاركة اسمي» فلن يُحفظ اسمك ولا بريدك ولا معرّف المستخدم مع ملاحظتك. ولمنع إساءة الاستخدام (5 إرسالات كحد أقصى يوميًا) يُحتفظ فقط بملخّص لا يمكن عكسه، يُنشأ بمفتاح سري يتغير يوميًا؛ ويُحذف هذا المفتاح خلال يومين، فلا يمكن بعدها ربط الملخّص بأي شخص. كما تُحفظ الصور المرفقة بالملاحظات المجهولة دون ربطها بمن رفعها.</li>
        <li><strong>الإرسال:</strong> تصل ملاحظاتك إلى مسؤول الموقع وبريده الإلكتروني فقط؛ وتُعرض الصور في البريد عبر روابط خاصة صالحة لمدة 7 أيام. لا يمكن للمستخدمين الآخرين رؤية الملاحظات.</li>
        <li><strong>البحث / ورقة المقرر (اختياري، بموافقة صريحة):</strong> إذا وضعت علامة على «يمكن استخدامها في البحث دون هوية» فقد تُستخدم رسالتك وتقييمك مثالًا في دراسة أكاديمية دون اسمك أو هويتك. وإن لم تضع العلامة فلن تُضمَّن ملاحظتك أبدًا في أي تصدير بحثي. وعدم إعطاء الموافقة لا يؤثر على أي خدمة.</li>
      </ul>
      <h2>4. مع من نشارك البيانات</h2>
      <p>
        لا تُباع بياناتك لأي طرف ثالث. ولتقديم الخدمة نستعين بمزوّدي بنية تحتية قد يكونون خارج تركيا: قاعدة البيانات وتخزين الملفات (Supabase)،
        والاستضافة (Netlify)، وإرسال البريد الإلكتروني، والمساعد الذكي (يُرسَل النص الذي تكتبه للمساعد إلى المزوّد لتوليد الرد). يمكن للأعضاء الآخرين
        المسجّلين رؤية ملفك الشخصي والمشاريع التي تشاركها؛ أما سيرتك الذاتية فلا يراها إلا صاحب المشروع الذي تتقدم إليه.
      </p>
      <h2>5. مدة الاحتفاظ</h2>
      <p>تُحفظ بياناتك ما دام حسابك مفتوحًا. ويمكنك عبر خيار <strong>حذف حسابي</strong> حذف حسابك وجميع البيانات المرتبطة به (بما فيها المشاريع والرسائل والملفات) نهائيًا.</p>
      <h2>6. حقوقك</h2>
      <p>وفقًا للمادة 11 من قانون KVKK يحق لك معرفة ما إذا كانت بياناتك تُعالج، وطلب المعلومات، وطلب التصحيح أو الحذف، والاعتراض. ويمكنك تغيير بيانات ملفك الشخصي وحذف حسابك في أي وقت.</p>
      <p className="muted"><em>هذه ترجمة للتيسير؛ وفي حال وجود أي اختلاف يُعتمد النص التركي.</em></p>
    </>
  ),
};

/* ============================== Kullanım Şartları ============================== */
export const TERMS = {
  tr: ({ platform, kurum, plain }) => (
    <>
      <p>{platform}’nı kullanarak aşağıdaki şartları kabul etmiş olursunuz.</p>
      <h2>1. Kimler kullanabilir</h2>
      <p>Platform, {kurum} öğrenci e-posta adresi (@stu.fsm.edu.tr) olan öğrenciler içindir; yeni hesaplar yalnızca bu adresle açılır. Hesabınızın güvenliğinden siz sorumlusunuz; parolanızı kimseyle paylaşmayın.</p>
      <h2>2. Davranış kuralları</h2>
      <ul>
        <li>Başkalarına saygılı olun; hakaret, taciz, ayrımcılık, tehdit ve nefret söylemi yasaktır.</li>
        <li>Yanıltıcı, yasa dışı, telif hakkını ihlal eden veya kişisel verileri izinsiz paylaşan içerik yüklemeyin.</li>
        <li>Gönderi, yorum, fotoğraf, video ve geri bildirimlerde müstehcen, şiddet içeren, küfürlü veya 18 yaş altına uygun olmayan içerik paylaşmayın; bu tür içerikler kaldırılır.</li>
        <li>Başkası gibi davranmayın, platformu spam ya da ticari reklam için kullanmayın.</li>
        <li>Mesajlaşmayı ve ekip sohbetini yalnızca proje ve akademik iş birliği amacıyla kullanın.</li>
      </ul>
      <h2>3. İçerik ve sorumluluk</h2>
      <p>Paylaştığınız içeriğin sorumluluğu size aittir. Projelerinizdeki fikirlerin ve eserlerin hakları, aksi yazılı olarak kararlaştırılmadıkça, projeyi oluşturan kişilere aittir. Kurallara aykırı içerikler şikâyet üzerine veya yönetici incelemesiyle kaldırılabilir; tekrarlayan ihlallerde hesap kapatılabilir.</p>
      <h2>4. Hizmetin kapsamı</h2>
      <p>Platform “olduğu gibi” sunulur; kesintisiz çalışacağı garanti edilmez. Yapay zekâ asistanının yanıtları bilgilendirme amaçlıdır, hata içerebilir ve resmî bilgi yerine geçmez; önemli konularda okulun resmî kaynaklarını esas alın.</p>
      <h2>5. Hesabın kapatılması</h2>
      <p>Hesabınızı dilediğiniz zaman Ayarlar &gt; Hesap bölümündeki “Hesabımı Sil ve Çık” ile silebilirsiniz. Bu işlem geri alınamaz.</p>
      <h2>6. Değişiklikler</h2>
      <p>Şartlar güncellenebilir; önemli değişiklikler platformda duyurulur. Kişisel verilerin işlenmesi için {plain ? 'Aydınlatma Metni' : <Link to="/kvkk">Aydınlatma Metni</Link>}’ne bakın.</p>
    </>
  ),

  en: ({ platform, kurum, plain }) => (
    <>
      <p>By using {platform} you agree to the following terms.</p>
      <h2>1. Who can use it</h2>
      <p>The platform is for students of {kurum} who have a student e-mail address (@stu.fsm.edu.tr); new accounts can only be created with such an address. You are responsible for the security of your account; do not share your password with anyone.</p>
      <h2>2. Code of conduct</h2>
      <ul>
        <li>Be respectful to others; insults, harassment, discrimination, threats and hate speech are prohibited.</li>
        <li>Do not upload misleading or illegal content, content that infringes copyright, or content that shares personal data without permission.</li>
        <li>Do not share obscene, violent or profane content, or content unsuitable for people under 18, in posts, comments, photos, videos or feedback; such content will be removed.</li>
        <li>Do not impersonate others, and do not use the platform for spam or commercial advertising.</li>
        <li>Use messaging and team chat only for projects and academic collaboration.</li>
      </ul>
      <h2>3. Content and responsibility</h2>
      <p>You are responsible for the content you share. Unless otherwise agreed in writing, the rights to the ideas and works in your projects belong to the people who created the project. Content that breaks the rules may be removed following a report or an administrator review; repeated violations may lead to account closure.</p>
      <h2>4. Scope of the service</h2>
      <p>The platform is provided “as is”; uninterrupted operation is not guaranteed. The AI assistant’s answers are for information only, may contain mistakes and do not replace official information; rely on the university’s official sources for important matters.</p>
      <h2>5. Closing your account</h2>
      <p>You can delete your account at any time with “Delete my account and sign out” under Settings &gt; Account. This cannot be undone.</p>
      <h2>6. Changes</h2>
      <p>These terms may be updated; important changes will be announced on the platform. For how personal data is processed, see the {plain ? 'Privacy Notice' : <Link to="/kvkk">Privacy Notice</Link>}.</p>
      <p className="muted"><em>This is a translation provided for convenience; in case of any discrepancy, the Turkish text prevails.</em></p>
    </>
  ),

  ar: ({ platform, kurum, plain }) => (
    <>
      <p>باستخدامك {platform} فإنك توافق على الشروط التالية.</p>
      <h2>1. من يمكنه الاستخدام</h2>
      <p>المنصّة مخصّصة لطلاب {kurum} الذين لديهم بريد طلابي (@stu.fsm.edu.tr)؛ ولا تُفتح الحسابات الجديدة إلا بهذا البريد. أنت مسؤول عن أمان حسابك؛ فلا تشارك كلمة مرورك مع أحد.</p>
      <h2>2. قواعد السلوك</h2>
      <ul>
        <li>احترم الآخرين؛ يُمنع السبّ والتحرش والتمييز والتهديد وخطاب الكراهية.</li>
        <li>لا ترفع محتوى مضللًا أو غير قانوني أو ينتهك حقوق النشر أو يشارك بيانات شخصية دون إذن.</li>
        <li>لا تشارك في المنشورات أو التعليقات أو الصور أو الفيديوهات أو الملاحظات محتوى فاحشًا أو عنيفًا أو بذيئًا أو غير مناسب لمن هم دون 18 عامًا؛ وسيُزال هذا المحتوى.</li>
        <li>لا تنتحل شخصية غيرك، ولا تستخدم المنصّة للرسائل المزعجة أو الإعلانات التجارية.</li>
        <li>استخدم المراسلة ودردشة الفريق لأغراض المشاريع والتعاون الأكاديمي فقط.</li>
      </ul>
      <h2>3. المحتوى والمسؤولية</h2>
      <p>أنت مسؤول عن المحتوى الذي تشاركه. وما لم يُتفق كتابيًا على خلاف ذلك، فإن حقوق الأفكار والأعمال الواردة في مشاريعك تعود إلى منشئي المشروع. ويمكن إزالة المحتوى المخالف للقواعد بناءً على بلاغ أو مراجعة من المسؤول؛ وقد يُغلق الحساب عند تكرار المخالفات.</p>
      <h2>4. نطاق الخدمة</h2>
      <p>تُقدَّم المنصّة «كما هي»؛ ولا يُضمن عملها دون انقطاع. إجابات المساعد الذكي للمعلومات فقط، وقد تحتوي على أخطاء ولا تحلّ محل المعلومات الرسمية؛ فاعتمد على المصادر الرسمية للجامعة في الأمور المهمة.</p>
      <h2>5. إغلاق الحساب</h2>
      <p>يمكنك حذف حسابك في أي وقت عبر «احذف حسابي وسجّل الخروج» في الإعدادات &gt; الحساب. ولا يمكن التراجع عن ذلك.</p>
      <h2>6. التغييرات</h2>
      <p>قد تُحدَّث هذه الشروط؛ وسيُعلن عن التغييرات المهمة على المنصّة. ولمعرفة كيفية معالجة البيانات الشخصية راجع {plain ? 'إشعار الخصوصية' : <Link to="/kvkk">إشعار الخصوصية</Link>}.</p>
      <p className="muted"><em>هذه ترجمة للتيسير؛ وفي حال وجود أي اختلاف يُعتمد النص التركي.</em></p>
    </>
  ),
};
