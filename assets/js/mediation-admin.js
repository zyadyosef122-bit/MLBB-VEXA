(() => {
  'use strict';

  const API = '/api/mediation';
  const $ = id => document.getElementById(id);

  const statusNames = {
    pending_seller: 'بانتظار البائع',
    seller_rejected: 'رفض البائع',
    pending_mediator: 'بانتظار تعيين وسيط',
    mediator_assigned: 'تم تعيين الوسيط',
    in_progress: 'الوساطة جارية',
    completed: 'مكتمل',
    cancelled: 'ملغي'
  };

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  }

  async function api(path, options = {}) {
    const response = await fetch(API + path, {
      credentials: 'include',
      ...options,
      headers: {
        ...(options.body ? {'Content-Type':'application/json'} : {}),
        ...(options.headers || {})
      }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'تعذر تنفيذ الطلب');
    return data;
  }

  function notice(message, error = false) {
    const n = $('notice');
    n.textContent = message;
    n.classList.add('show');
    n.style.color = error ? '#ff8585' : 'var(--blue)';
  }

  async function loadRequests() {
    const [data, mediatorData] = await Promise.all([
      api('/admin/requests'),
      api('/admin/mediators')
    ]);

    const mediators = mediatorData.mediators || [];
    const rows = data.requests || [];

    if (!rows.length) {
      $('requests').textContent = 'لا توجد طلبات وساطة حتى الآن.';
      return;
    }

    $('requests').innerHTML = rows.map(r => {
      const canAssign = r.status === 'pending_mediator';
      const canClose = !['completed','cancelled','seller_rejected'].includes(r.status);

      const options = mediators.map(m =>
        `<option value="${esc(m.id)}">${esc(m.display_name || m.username)}</option>`
      ).join('');

      return `
        <article class="mediation-card">
          <div class="mediation-grid">
            <div>
              <strong>طلب #${esc(r.id)}</strong>
              <p class="mediation-status">${esc(statusNames[r.status] || r.status)}</p>
              <p>${esc(r.post_content)}</p>
            </div>
            <div>
              <p>المشتري: ${esc(r.buyer_username)}</p>
              <p>البائع: ${esc(r.seller_username)}</p>
              <p>الوسيط: ${esc(r.mediator_username || 'لم يتم التعيين')}</p>
              <p class="mediation-muted">${esc(r.created_at)}</p>
            </div>
          </div>
          <div class="mediation-actions">
            ${canAssign ? `
              <select id="mediator-${esc(r.id)}">
                <option value="">اختر وسيطًا</option>${options}
              </select>
              <button data-assign="${esc(r.id)}">تعيين الوسيط</button>
            ` : ''}
            ${canClose ? `
              <button data-close="completed" data-id="${esc(r.id)}">إغلاق كمكتمل</button>
              <button class="danger" data-close="cancelled" data-id="${esc(r.id)}">إلغاء الطلب</button>
            ` : ''}
          </div>
        </article>`;
    }).join('');
  }

  async function loadPosts() {
    const data = await api('/admin/posts');
    const posts = data.posts || [];

    if (!posts.length) {
      $('posts').textContent = 'لا توجد منشورات منشورة.';
      return;
    }

    $('posts').innerHTML = posts.map(p => `
      <article class="mediation-card">
        <strong>منشور #${esc(p.id)} — ${esc(p.author_username)}</strong>
        <p>${esc(p.content)}</p>
        <p class="mediation-status">
          ${Number(p.mediation_enabled) === 1 ? 'الوساطة مفعّلة' : 'الوساطة غير مفعّلة'}
        </p>
        <div class="mediation-actions">
          <button data-eligibility="${esc(p.id)}" data-enabled="${Number(p.mediation_enabled) === 1 ? '0' : '1'}">
            ${Number(p.mediation_enabled) === 1 ? 'إيقاف أهلية الوساطة' : 'تفعيل أهلية الوساطة'}
          </button>
        </div>
      </article>
    `).join('');
  }

  async function refresh() {
    $('requests').textContent = 'جارٍ تحميل الطلبات...';
    $('posts').textContent = 'جارٍ تحميل المنشورات...';
    try {
      await Promise.all([loadRequests(), loadPosts()]);
      notice('تم تحديث بيانات الوساطة.');
    } catch (error) {
      notice(error.message, true);
      $('requests').textContent = error.message;
    }
  }

  document.addEventListener('click', async event => {
    const assign = event.target.closest('[data-assign]');
    const close = event.target.closest('[data-close]');
    const eligibility = event.target.closest('[data-eligibility]');

    try {
      if (assign) {
        const id = assign.dataset.assign;
        const mediatorId = document.getElementById('mediator-' + id)?.value;
        if (!mediatorId) return notice('اختر وسيطًا أولًا.', true);

        await api(`/admin/requests/${id}/assign`, {
          method: 'PATCH',
          body: JSON.stringify({mediator_id:Number(mediatorId)})
        });
        notice('تم تعيين الوسيط.');
        await refresh();
      }

      if (close) {
        const id = close.dataset.id;
        await api(`/admin/requests/${id}/close`, {
          method: 'PATCH',
          body: JSON.stringify({status:close.dataset.close})
        });
        notice('تم تحديث حالة الطلب.');
        await refresh();
      }

      if (eligibility) {
        const id = eligibility.dataset.eligibility;
        const enabled = eligibility.dataset.enabled === '1';
        await api(`/admin/posts/${id}/eligibility`, {
          method: 'PATCH',
          body: JSON.stringify({enabled})
        });
        notice('تم تحديث أهلية المنشور.');
        await refresh();
      }
    } catch (error) {
      notice(error.message, true);
    }
  });

  $('refresh').addEventListener('click', refresh);
  refresh();
})();
