(() => {
    'use strict';

    const API = '/api';
    const FILES = API.replace(/\/api\/?$/, '') + '/';

    const container = document.getElementById('membersContainer');
    const searchInput = document.getElementById('memberSearch');
    const searchButton = document.getElementById('searchButton');
    const refreshButton = document.getElementById('refreshMembers');

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[char]);
    }

    function imageURL(path) {
        if (!path) return '';
        if (/^https?:\/\//i.test(path)) return path;
        return FILES + String(path).replace(/^\/+/, '');
    }

    async function loadMembers() {
        container.innerHTML =
            '<div class="loading-state">جارٍ تحميل الأعضاء...</div>';

        const search = searchInput.value.trim();
        const url = `${API}/profile/members?limit=50&search=${encodeURIComponent(search)}`;

        try {
            const response = await fetch(url, { credentials: 'include' });
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(data.error || 'تعذر تحميل الأعضاء.');
            }

            const members = Array.isArray(data.members) ? data.members : [];

            if (!members.length) {
                container.innerHTML =
                    '<div class="empty-state">لم يتم العثور على أعضاء.</div>';
                return;
            }

            container.innerHTML = members.map(member => {
                const username = String(member.username || '');
                const safeUsername = /^[a-zA-Z0-9_]{3,20}$/.test(username);
                const href = safeUsername
                    ? `profile.html?u=${encodeURIComponent(username)}`
                    : '#';

                const name = escapeHTML(member.display_name || username || 'عضو');
                const avatar = member.avatar_path
                    ? `<img src="${escapeHTML(imageURL(member.avatar_path))}" alt="" loading="lazy">`
                    : `<span>${name.charAt(0)}</span>`;

                return `
                    <article class="member-card">
                        <a class="member-avatar" href="${href}">${avatar}</a>
                        <div class="member-card-info">
                            <h3><a href="${href}">${name}</a></h3>
                            <p class="member-username">@${escapeHTML(username)}</p>
                            <p class="member-bio">${escapeHTML(member.bio || 'لا توجد نبذة شخصية.')}</p>
                            <div class="member-stats">
                                <span>${Number(member.posts_count) || 0} منشور</span>
                                <span>${Number(member.comments_count) || 0} تعليق</span>
                            </div>
                            <a class="community-primary-link member-profile-link" href="${href}">
                                عرض الملف الشخصي
                            </a>
                        </div>
                    </article>`;
            }).join('');
        } catch (error) {
            container.innerHTML =
                `<div class="empty-state">${escapeHTML(error.message)}</div>`;
        }
    }

    searchButton.addEventListener('click', loadMembers);
    refreshButton.addEventListener('click', loadMembers);

    searchInput.addEventListener('keydown', event => {
        if (event.key === 'Enter') loadMembers();
    });

    loadMembers();
})();
