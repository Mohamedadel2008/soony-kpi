/* =========================================================
   site-config.js — إعدادات المكان اللي الموقع بيتكلم معاه.
   عادي متلمسش الملف ده لو الموقع على GitHub Pages باسم
   <اسم-حسابك>.github.io/<اسم-المخزن>/ ، لأن كل حاجة بتتحدد لوحدها.
   ========================================================= */

(function () {
  // bcryptjs بينزّل نفسه على window.dcodeIO.bcrypt — نوحّده في مكان واحد
  window.bcrypt = window.bcrypt || (window.dcodeIO && window.dcodeIO.bcrypt) || null;

  const host = location.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';

  // على GitHub Pages: owner = أول جزء من الدومين، repo = أول جزء من المسار
  let owner = '';
  let repo = '';
  if (/\.github\.io$/i.test(host)) {
    owner = host.replace(/\.github\.io$/i, '');
    repo = (location.pathname.split('/').filter(Boolean)[0] || '');
  }

  // على السيرفر التجريبي المحلي مش مهم اسم المخزن، بس لازم يبقى فيه قيمة
  if (isLocal) {
    owner = owner || 'local';
    repo = repo || 'local';
  }

  window.SITE_CONFIG = {
    // لو الموقع على حساب جذر (owner.github.io من غير اسم مخزن) اكتب القيمتين دول بإيدك:
    owner: owner,
    repo: repo,

    // الإدارة مقفولة مؤقتًا: مفيش تسجيل دخول ولا توكن على الموقع الحي
    adminEnabled: false,

    branch: 'main',
    dataPath: 'data/kpi.json',
    configPath: 'data/config.json',

    // على جهازك بيستخدم سيرفر تجريبي محلي، وعلى النت بيستخدم GitHub API.
    apiBase: isLocal ? location.origin + '/api' : 'https://api.github.com',
    rawBase: 'https://raw.githubusercontent.com',
    isLocal: isLocal,
  };
})();
