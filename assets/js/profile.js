(() => {
    'use strict';

    const API = '/api';
    const FILES = '/';
    const params = new URLSearchParams(location.search);
    const requestedUser = params.get('u');

    const message = document.getElementById('profileMessage');
    const editButton = document.getElementById('editButton');

    function showError(text) {
        message.textContent = text;
        message.className = 'message error';
        message.hidden = false;
    }

    function setAvatar(element, profile) {
        element.textContent = (profile.display_name || profile.username || 'A').charAt(0).toUpperCase();
        if (profile.avatar_path) {
            const image = document.createElement('img');
            image.src = FILES + profile.avatar_path;
            image.alt = 'الصورة الشخصية';
            image.onerror = () => image.remove();
            element.textContent = '';
            element.appendChild(image);
        }
    }

    async function loadProfile() {
        try {
            const endpoint = requestedUser
                ? `/profile/${encodeURIComponent(requestedUser)}`
                : '/profile/me';

            const response = await fetch(API + endpoint, { credentials: 'include' });
            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.error || 'PROFILE_LOAD_FAILED');
            }

            const p = data.profile;
            document.title = `${p.display_name} | ABYSS STORE`;
            document.getElementById('displayName').textContent = p.display_name || p.username;
            document.getElementById('username').textContent = '@' + p.username;
            document.getElementById('bio').textContent = p.bio || 'لم يضف هذا العضو نبذة شخصية بعد.';
            document.getElementById('postsCount').textContent = p.posts_count ?? 0;
            document.getElementById('commentsCount').textContent = p.comments_count ?? 0;

            const date = p.created_at ? new Date(p.created_at.replace(' ', 'T') + 'Z') : null;
            document.getElementById('joinedDate').textContent =
                date && !Number.isNaN(date.getTime())
                    ? date.toLocaleDateString('ar-EG')
                    : '—';

            setAvatar(document.getElementById('avatar'), p);

            if (!requestedUser) {
                editButton.hidden = false;
            } else {
                editButton.hidden = true;
                editButton.href = `profile.html?u=${encodeURIComponent(p.username)}`;
            }
        } catch (error) {
            if (error.message === 'AUTHENTICATION_REQUIRED') {
                showError('سجّل الدخول لعرض ملفك الشخصي.');
                return;
            }
            if (error.message === 'PROFILE_NOT_FOUND') {
                showError('هذا الملف الشخصي غير موجود.');
                return;
            }
            showError('تعذر تحميل الملف الشخصي. تأكد من تشغيل الخادم.');
        }
    }

    loadProfile();
})();
