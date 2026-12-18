/* =========================================================
   auth.js — التحقق من كلمة سر المدير وإدارة جلسة المتصفح.
   كلمة السر بتتحقق ضد bcrypt hash مخزّن في data/config.json،
   والتوكن وكلمة السر بيتخزنوا في localStorage المتصفح ده بس.
   ========================================================= */

(function () {
  const KEY = 'soony-kpi-admin-v1';
  const cfg = window.SITE_CONFIG;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.token || !parsed.password) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function save(token, password) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ token, password, at: Date.now() }));
    } catch (e) {
      /* المتصفح رافض التخزين — الجلسة هتفضل شغالة في التاب ده بس */
    }
  }

  function clear() {
    try {
      localStorage.removeItem(KEY);
    } catch (e) {
      /* ignore */
    }
  }

  async function readConfig() {
    const file = await GH.readPublic(cfg.configPath);
    let parsed;
    try {
      parsed = JSON.parse(file.text);
    } catch (e) {
      const err = new Error('ملف الإعدادات data/config.json مش صالح.');
      err.status = 0;
      throw err;
    }
    return { config: parsed, sha: file.sha };
  }

  /** دخول المدير: كلمة السر + توكن الكتابة. */
  async function login(password, token) {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) throw new Error('لازم تلصق مفتاح الكتابة (التوكن).');
    if (!window.bcrypt) throw new Error('مكتبة التحقق مش محمّلة، حدّث الصفحة.');

    const { config } = await readConfig();
    if (!config || !config.passwordHash) {
      throw new Error('ملف الإعدادات مفيهوش كلمة سر. اتأكد من data/config.json.');
    }
    if (!window.bcrypt.compareSync(String(password || ''), config.passwordHash)) {
      throw new Error('كلمة السر غلط.');
    }

    // التأكد إن التوكن شايف المخزن وبيقدر يقرأ منه
    try {
      await GH.getFile(cfg.configPath, cleanToken);
    } catch (err) {
      if (err.status === 404) {
        const e = new Error('التوكن مش شايف المخزن ده. اتأكد إنه معمول للمخزن الصح وفيه صلاحية Contents.');
        e.status = 404;
        throw e;
      }
      throw err;
    }

    save(cleanToken, String(password));
    return true;
  }

  /** استرجاع جلسة محفوظة، مع التأكد إن كلمة السر لسه صح. */
  async function restore() {
    const stored = load();
    if (!stored) return null;
    try {
      const { config } = await readConfig();
      if (!window.bcrypt || !config || !config.passwordHash) return null;
      if (!window.bcrypt.compareSync(stored.password, config.passwordHash)) {
        clear();
        return null;
      }
      return stored;
    } catch (e) {
      return null;
    }
  }

  window.AUTH = { load, save, clear, login, restore, readConfig };
})();
