(() => {
  'use strict';

  const BASE = '/api';
  const API = BASE + '/mediation';
  const COMMUNITY = BASE + '/community';
  const postId = new URLSearchParams(location.search).get('id');

  const postContainer = document.getElementById('postContainer');
  const mount = document.getElementById('mediationPanelMount');

  if (!postId || !postContainer || !mount) return;

  const labels = {
    pending_seller: 'بانتظار موافقة البائع',
    seller_rejected: 'رفض البائع الطلب',
    pending_mediator: 'بانتظار تعيين وسيط من الإدارة',
    mediator_assigned: 'تم تعيين الوسيط',
    in_progress: 'الوساطة جارية',
    completed: 'اكتملت الوساطة',
    cancelled: 'تم إلغاء الوساطة'
  };

  let post = null;
  let viewer = null;
  let panel = null;
  let status;
  let controls;
  let actionButton = null;
  let busy = false;

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'include',
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {})
      }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.success === false) {
      const errors = {
        AUTHENTICATION_REQUIRED: 'سجّل الدخول أولًا.',
        CANNOT_REQUEST_MEDIATION_ON_OWN_POST: 'لا يمكنك طلب الوساطة على منشورك.',
        ACTIVE_REQUEST_ALREADY_EXISTS: 'يوجد طلب وساطة قائم لهذا المنشور.',
        MEDIATION_NOT_ENABLED: 'الوساطة غير مفعّلة لهذا المنشور.'
      };
      throw new Error(errors[data.error] || data.error || 'تعذر تنفيذ الطلب.');
    }

    return data;
  }

  function makeButton(text, handler) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'action-button mediation-action-button';
    b.textContent = text;
    b.addEventListener('click', handler);
    return b;
  }

  function showError(error) {
    status.textContent = error.message || 'حدث خطأ غير متوقع.';
  }

  function createPanel() {
    if (panel) return;

    panel = document.createElement('section');
    panel.className = 'panel mediation-panel';
    panel.hidden = true;

    const heading = document.createElement('h2');
    heading.textContent = 'وساطة ABYSS';

    const note = document.createElement('p');
    note.className = 'mediation-note';
    note.textContent =
      'الوساطة مخصصة للخدمات والإعلانات المجتمعية المؤهلة فقط. لا ترسل كلمات المرور أو رموز التحقق أو بيانات الدفع.';

    status = document.createElement('p');
    status.className = 'mediation-status';

    controls = document.createElement('div');
    controls.className = 'mediation-controls';

    panel.append(heading, note, status, controls);
    mount.replaceChildren(panel);
  }

  function attachActionButton() {
    if (!post || Number(post.mediation_enabled) !== 1) return;

    const article = postContainer.querySelector('.post-card');
    const actions = article?.querySelector('.post-actions');
    if (!actions) return;

    if (actionButton?.isConnected && actionButton.parentElement === actions) {
      return;
    }

    actionButton = makeButton('✦ الوساطة', () => {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) refresh().catch(showError);
    });

    actions.append(actionButton);
  }

  async function refresh() {
    if (busy) return;
    busy = true;

    try {
      const mine = await request(`${API}/mine`);
      const rows = (mine.requests || []).filter(
        r => String(r.post_id) === String(postId)
      );

      controls.replaceChildren();

      if (!rows.length) {
        if (Number(viewer.id) === Number(post.user_id)) {
          status.textContent = 'هذا منشورك. لا يمكنك طلب الوساطة عليه.';
          return;
        }

        status.textContent =
          'يمكنك إرسال طلب وساطة. يجب أن يوافق البائع أولًا.';

        controls.append(makeButton('إرسال طلب وساطة', async () => {
          try {
            await request(`${API}/requests`, {
              method: 'POST',
              body: JSON.stringify({ post_id: Number(postId) })
            });
            await refresh();
          } catch (error) {
            showError(error);
          }
        }));
        return;
      }

      for (const row of rows) {
        status.textContent = labels[row.status] || row.status;

        if (row.status === 'pending_seller' &&
            row.viewer_role === 'seller') {
          controls.append(
            makeButton('موافقة البائع', () => decide(row.id, 'accept')),
            makeButton('رفض الطلب', () => decide(row.id, 'reject'))
          );
        }

        if (row.status === 'mediator_assigned' &&
            row.viewer_role === 'mediator') {
          controls.append(makeButton('قبول مهمة الوساطة', async () => {
            try {
              await request(`${API}/requests/${row.id}/mediator-decision`, {
                method: 'PATCH',
                body: JSON.stringify({ decision: 'accept' })
              });
              await refresh();
            } catch (error) {
              showError(error);
            }
          }));
        }

        if (row.status === 'in_progress') {
          if (['buyer', 'seller', 'mediator'].includes(row.viewer_role)) {
            await showChat(row.id);
          }
        }
      }
    } finally {
      busy = false;
    }
  }

  async function decide(id, decision) {
    try {
      await request(`${API}/requests/${id}/seller-decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision })
      });
      await refresh();
    } catch (error) {
      showError(error);
    }
  }

  async function showChat(id) {
    if (controls.querySelector(`[data-chat-id="${id}"]`)) return;

    const chat = document.createElement('section');
    chat.className = 'mediation-chat';
    chat.dataset.chatId = String(id);

    const heading = document.createElement('h3');
    heading.textContent = 'محادثة الوساطة';

    const messages = document.createElement('div');
    messages.className = 'mediation-messages';

    const form = document.createElement('form');
    form.className = 'mediation-chat-form';

    const input = document.createElement('input');
    input.maxLength = 2000;
    input.placeholder = 'اكتب رسالة للأطراف المصرح لهم';
    input.required = true;

    const send = document.createElement('button');
    send.type = 'submit';
    send.textContent = 'إرسال';

    form.append(input, send);
    chat.append(heading, messages, form);
    controls.append(chat);

    async function loadMessages() {
      const data = await request(`${API}/requests/${id}/messages`);
      messages.replaceChildren();

      for (const message of data.messages || []) {
        const line = document.createElement('p');
        line.textContent =
          `${message.sender_username || 'مشارك'}: ${message.message}`;
        messages.append(line);
      }
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      send.disabled = true;

      try {
        await request(`${API}/requests/${id}/messages`, {
          method: 'POST',
          body: JSON.stringify({ message: input.value.trim() })
        });
        input.value = '';
        await loadMessages();
      } catch (error) {
        showError(error);
      } finally {
        send.disabled = false;
      }
    });

    await loadMessages();
  }

  async function start() {
    const [postData, profileData] = await Promise.all([
      request(`${COMMUNITY}/${encodeURIComponent(postId)}`),
      request(`${BASE}/profile/me`)
    ]);

    post = postData.post || postData;
    viewer = profileData.profile || {};

    if (Number(post.mediation_enabled) !== 1) {
      mount.replaceChildren();
      return;
    }

    createPanel();
    attachActionButton();

    const observer = new MutationObserver(() => {
      attachActionButton();
    });

    observer.observe(postContainer, {
      childList: true,
      subtree: true
    });

    await refresh();
  }

  start().catch(error => {
    console.error('ABYSS MEDIATION:', error);
    mount.textContent = 'تعذر تحميل الوساطة: ' + error.message;
  });
})();
