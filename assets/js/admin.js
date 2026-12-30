(() => {
'use strict';

const API = '/api';
const $ = id => document.getElementById(id);

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

async function request(path) {
    const response = await fetch(API + path, {
        credentials: 'include'
    });

    if (response.status === 401 || response.status === 403) {
        location.href = 'account.html';
        throw new Error('يلزم تسجيل الدخول بحساب مسؤول.');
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

async function overview() {
    const data = await request('/admin/overview');
    const s = data.overview || {};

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

async function members() {
    const q = encodeURIComponent($('memberSearch').value.trim());
    const data = await request('/admin/members?q=' + q);

    $('membersData').innerHTML = makeTable(
        ['ID','اسم المستخدم','الاسم الظاهر','البريد','الصلاحية','التسجيل'],
        (data.members || []).map(m => `<tr>
            <td>${esc(m.id)}</td>
            <td>${esc(m.username)}</td>
            <td>${esc(m.display_name)}</td>
            <td>${esc(m.email)}</td>
            <td>${esc(m.role)} / ${esc(m.community_role)}</td>
            <td>${esc(m.created_at)}</td>
        </tr>`)
    );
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
