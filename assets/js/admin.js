(() => {
'use strict';

const API = '/api';
const $ = id => document.getElementById(id);
let currentUser = null;

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
}[c]));

async function request(path, options = {}) {
    const response = await fetch(API + path, {
        credentials: 'include',
        ...options,
        headers: {
            ...(options.headers || {})
        }
    });

    if (response.status === 401) {
        location.href = 'account.html';
        throw new Error('انتهت الجلسة، سجّل الدخول مرة أخرى.');
    }

    const data = await response.json();

    if (!response.ok || data.success === false) {
        throw new Error(data.error || 'تعذر تحميل البيانات');
    }

    return data;
}

function showError(error) {
    $('notice').textContent = error.message || 'حدث خطأ';
    $('notice').classList.add('show');
}

function makeTable(headers, rows) {
    if (!rows.length) return '<p>لا توجد بيانات.</p>';

    return '<div class="table-wrap"><table><thead><tr>' +
        headers.map(h => '<th>' + h + '</th>').join('') +
        '</tr></thead><tbody>' + rows.join('') +
        '</tbody></table></div>';
}

function showIdentity(identity) {
    currentUser = identity || {};

    const isOwner = Boolean(currentUser.isOwner);
    const role = isOwner ? 'OWNER' : 'ADMIN';

    $('identityBadge').innerHTML =
        `<span class="role-badge ${isOwner ? 'owner-badge' : 'admin-badge'}">
            ${role}
        </span>
        <span>${esc(currentUser.username || '')}</span>`;
}

async function overview() {
    const data = await request('/admin/overview');
    const s = data.overview || {};

    showIdentity(data.identity);

    const items = [
        ['الأعضاء', s.members],
        ['المسؤولون', s.admins],
        ['مشرفو المجتمع', s.moderators],
        ['المنشورات', s.posts],
        ['التعليقات', s.comments],
        ['البلاغات', s.reports],
        ['البلاغات المعلقة', s.pendingReports],
        ['الأحداث', s.events]
    ];

    $('stats').innerHTML = items.map(item =>
        `<div class="stat">
            <small>${item[0]}</small>
            <strong>${esc(item[1] ?? 0)}</strong>
        </div>`
    ).join('');
}

async function changeRole(button) {
    const id = button.dataset.id;
    const role = button.dataset.nextRole;

    const action = role === 'admin'
        ? 'ترقية هذا العضو إلى ADMIN'
        : 'سحب صلاحية ADMIN منه';

    if (!confirm(`هل تريد ${action}؟`)) return;

    button.disabled = true;

    try {
        await request(`/admin/members/${encodeURIComponent(id)}/role`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ role })
        });

        await members();
    } catch (error) {
        showError(error);
        button.disabled = false;
    }
}

async function members() {
    const q = encodeURIComponent($('memberSearch').value.trim());
    const data = await request('/admin/members?q=' + q);

    const rows = (data.members || []).map(m => {
        const isOwner = Boolean(m.is_owner);
        const isAdmin = m.role === 'admin';

        const badge = isOwner
            ? '<span class="role-badge owner-badge">OWNER</span>'
            : isAdmin
                ? '<span class="role-badge admin-badge">ADMIN</span>'
                : '<span class="role-badge member-badge">MEMBER</span>';

        let action = '—';

        if (currentUser?.isOwner && !isOwner) {
            const nextRole = isAdmin ? 'customer' : 'admin';
            const label = isAdmin ? 'سحب الإدارة' : 'ترقية إلى ADMIN';

            action = `<button
                class="role-action ${isAdmin ? 'demote-action' : 'promote-action'}"
                data-id="${esc(m.id)}"
                data-next-role="${nextRole}">
                ${label}
            </button>`;
        }

        return `<tr>
            <td>${esc(m.id)}</td>
            <td>${esc(m.username)}</td>
            <td>${esc(m.display_name)}</td>
            <td>${esc(m.email)}</td>
            <td>${badge}</td>
            <td>${esc(m.community_role)}</td>
            <td>${action}</td>
            <td>${esc(m.created_at)}</td>
        </tr>`;
    });

    $('membersData').innerHTML = makeTable(
        ['ID','اسم المستخدم','الاسم الظاهر','البريد','الصلاحية','إشراف المجتمع','الإجراء','التسجيل'],
        rows
    );

    $('membersData').querySelectorAll('.role-action').forEach(button => {
        button.addEventListener('click', () => changeRole(button));
    });
}

async function posts() {
    const data = await request('/admin/posts');

    $('postsData').innerHTML = makeTable(
        ['ID','الكاتب','المحتوى','الحالة','التاريخ'],
        (data.posts || []).map(p => `<tr>
            <td>${esc(p.id)}</td>
            <td>${esc(p.display_name || p.username)}</td>
            <td>${esc(p.content)}</td>
            <td>${esc(p.status)}</td>
            <td>${esc(p.created_at)}</td>
        </tr>`)
    );
}

async function reports() {
    const data = await request('/admin/reports');

    $('reportsData').innerHTML = makeTable(
        ['ID','المبلّغ','السبب','الحالة','التاريخ'],
        (data.reports || []).map(r => `<tr>
            <td>${esc(r.id)}</td>
            <td>${esc(r.reporter_username)}</td>
            <td>${esc(r.reason)}</td>
            <td>${esc(r.status)}</td>
            <td>${esc(r.created_at)}</td>
        </tr>`)
    );
}

async function events() {
    const data = await request('/events/admin');
    const list = data.events || data.items || [];

    $('eventsData').innerHTML = makeTable(
        ['ID','العنوان','النوع','الحالة','البداية'],
        list.map(e => `<tr>
            <td>${esc(e.id)}</td>
            <td>${esc(e.title)}</td>
            <td>${esc(e.event_type)}</td>
            <td>${esc(e.status)}</td>
            <td>${esc(e.starts_at)}</td>
        </tr>`)
    );
}

const loaders = {
    overview,
    members,
    posts,
    reports,
    events
};

async function openPage(name) {
    document.querySelectorAll('.page').forEach(page => {
        page.classList.toggle('active', page.id === name);
    });

    document.querySelectorAll('.nav').forEach(button => {
        button.classList.toggle('active', button.dataset.page === name);
    });

    const titles = {
        overview: 'الرئيسية',
        members: 'الأعضاء',
        posts: 'المنشورات',
        reports: 'البلاغات',
        events: 'الأحداث'
    };

    $('pageTitle').textContent = titles[name];
    $('notice').classList.remove('show');

    try {
        await loaders[name]();
    } catch (error) {
        showError(error);
    }
}

document.querySelectorAll('.nav').forEach(button => {
    button.addEventListener('click', () => {
        openPage(button.dataset.page);
    });
});

$('refresh').addEventListener('click', () => {
    const active = document.querySelector('.page.active');
    if (active) openPage(active.id);
});

let searchTimer;

$('memberSearch').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => openPage('members'), 350);
});

openPage('overview');

})();
