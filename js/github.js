/* =========================================================
   github.js — قراءة وكتابة ملفات المخزن عن طريق GitHub Contents API.
   القراءة شغالة لأي حد من غير توكن. الكتابة محتاجة توكن بصلاحية
   Contents: Read and write على المخزن ده بس.
   ========================================================= */

(function () {
  const cfg = window.SITE_CONFIG;

  function encodePath(path) {
    return String(path)
      .split('/')
      .filter(Boolean)
      .map(encodeURIComponent)
      .join('/');
  }

  function b64ToText(b64) {
    const clean = String(b64).replace(/\s/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  function textToB64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function apiError(status, body) {
    const err = new Error('github_error');
    err.status = status;
    err.body = body || null;
    if (status === 401) {
      err.message = 'التوكن غلط أو انتهت صلاحيته. اعمل مفتاح جديد وادخل بيه.';
    } else if (status === 403 || status === 429) {
      err.message = 'GitHub رفض الطلب (حد أقصى للطلبات أو صلاحية ناقصة). استنى شوية وجرّب تاني.';
    } else if (status === 404) {
      err.message = 'الملف أو المخزن مش موجود. اتأكد من اسم المخزن والمسار.';
    } else if (status === 409) {
      err.message = 'حد تاني عدّل الملف في نفس اللحظة. جرّب تاني.';
    } else if (status === 422) {
      err.message = 'البيانات اترفضت من GitHub (غالباً التوكن مالوش صلاحية كتابة على المخزن).';
    } else {
      err.message = `GitHub رجّع خطأ (${status}). جرّب تاني.`;
    }
    return err;
  }

  function fileUrl(path) {
    return `${cfg.apiBase}/repos/${cfg.owner}/${cfg.repo}/contents/${encodePath(path)}`;
  }

  function rawUrl(path) {
    return `${cfg.rawBase}/${cfg.owner}/${cfg.repo}/${cfg.branch}/${encodePath(path)}`;
  }

  function headers(token) {
    const out = { Accept: 'application/vnd.github+json' };
    if (token) out.Authorization = `Bearer ${token}`;
    return out;
  }

  /** يرجّع { text, sha } */
  async function getFile(path, token) {
    if (!cfg.owner || !cfg.repo) {
      const err = new Error('إعدادات المخزن ناقصة: اكتب owner و repo في js/site-config.js');
      err.status = 0;
      throw err;
    }
    const url = `${fileUrl(path)}?ref=${encodeURIComponent(cfg.branch)}&t=${Date.now()}`;
    let res;
    try {
      res = await fetch(url, { headers: headers(token), cache: 'no-store' });
    } catch (e) {
      const err = new Error('مشكلة في الاتصال بالنت. جرّب تاني.');
      err.status = 0;
      throw err;
    }
    if (!res.ok) throw apiError(res.status, await res.text().catch(() => ''));
    const json = await res.json();
    const text = json.content ? b64ToText(json.content) : '';
    return { text, sha: json.sha, size: json.size };
  }

  /**
   * قراءة عامة: بتحاول بالـ API، ولو الحد الأقصى للطلبات خلص
   * بترجع للملف الخام (raw) اللي بيتخزن على CDN.
   */
  async function readPublic(path) {
    try {
      const file = await getFile(path, null);
      return file;
    } catch (err) {
      if (err.status === 403 || err.status === 429 || err.status === 0) {
        const res = await fetch(`${rawUrl(path)}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw err;
        const text = await res.text();
        return { text, sha: null, viaRaw: true };
      }
      throw err;
    }
  }

  /** كتابة الملف. بترجّع sha الجديد. */
  async function putFile(path, text, sha, message, token) {
    if (!token) {
      const err = new Error('محتاج مفتاح كتابة (توكن) عشان تحفظ.');
      err.status = 401;
      throw err;
    }
    const body = {
      message: message || 'تحديث بيانات اللوحة',
      content: textToB64(text),
      branch: cfg.branch,
    };
    if (sha) body.sha = sha;

    let res;
    try {
      res = await fetch(fileUrl(path), {
        method: 'PUT',
        headers: Object.assign({ 'Content-Type': 'application/json' }, headers(token)),
        body: JSON.stringify(body),
      });
    } catch (e) {
      const err = new Error('مشكلة في الاتصال بالنت. جرّب تاني.');
      err.status = 0;
      throw err;
    }
    if (!res.ok) throw apiError(res.status, await res.text().catch(() => ''));
    const json = await res.json();
    return { sha: json.content && json.content.sha };
  }

  window.GH = {
    getFile,
    putFile,
    readPublic,
    rawUrl,
    cfg,
  };
})();
