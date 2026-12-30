(() => {
    'use strict';

    const API = '/api';
    const FILES = '/';
    const form = document.getElementById('profileForm');
    const message = document.getElementById('editMessage');
    const avatarFile = document.getElementById('avatarFile');
    const preview = document.getElementById('avatarPreview');
    const saveButton = document.getElementById('saveButton');
    const deleteButton = document.getElementById('deleteAvatar');

    let currentAvatar = null;

    function showMessage(text, type = 'error') {
        message.textContent = text;
        message.className = `message ${type}`;
        message.hidden = false;
    }

    function setAvatar(path, fallback = 'A') {
        currentAvatar = path || null;
        preview.textContent = fallback.charAt(0).toUpperCase();

        if (path) {
            const image = document.createElement('img');
            image.src = FILES + path;
            image.alt = 'معاينة الصورة الشخصية';
            image.onerror = () => image.remove();
            preview.textContent = '';
            preview.appendChild(image);
        }
    }

    async function request(path, options = {}) {
        const response = await fetch(API + path, {
            credentials: 'include',
            ...options
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
            throw new Error(data.error || 'REQUEST_FAILED');
        }
        return data;
    }

    async function loadProfile() {
        try {
            const data = await request('/profile/me');
            const p = data.profile;
            document.getElementById('username').value = p.username || '';
            document.getElementById('displayName').value = p.display_name || '';
            document.getElementById('bio').value = p.bio || '';
            setAvatar(p.avatar_path, p.display_name || p.username || 'A');
        } catch {
            showMessage('يجب تسجيل الدخول أولًا لتعديل الملف الشخصي.');
            form.querySelectorAll('input,textarea,button').forEach(el => el.disabled = true);
        }
    }

    avatarFile.addEventListener('change', async () => {
        const file = avatarFile.files && avatarFile.files[0];
        if (!file) return;

        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            showMessage('نوع الصورة غير مدعوم. اختر JPG أو PNG أو WEBP.');
            avatarFile.value = '';
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            showMessage('حجم الصورة أكبر من 2MB.');
            avatarFile.value = '';
            return;
        }

        const formData = new FormData();
        formData.append('image', file);

        try {
            const result = await request('/profile/me/avatar', {
                method: 'POST',
                body: formData
            });
            setAvatar(result.avatar_path, document.getElementById('displayName').value || 'A');
            showMessage('تم تحديث الصورة الشخصية بنجاح.', 'success');
        } catch (error) {
            showMessage(error.message === 'IMAGE_TOO_LARGE'
                ? 'حجم الصورة أكبر من 2MB.'
                : 'تعذر رفع الصورة. حاول مرة أخرى.');
        } finally {
            avatarFile.value = '';
        }
    });

    deleteButton.addEventListener('click', async () => {
        if (!currentAvatar) {
            showMessage('لا توجد صورة شخصية لحذفها.');
            return;
        }

        deleteButton.disabled = true;
        try {
            await request('/profile/me/avatar', { method: 'DELETE' });
            setAvatar(null, document.getElementById('displayName').value || 'A');
            showMessage('تم حذف الصورة الشخصية.', 'success');
        } catch {
            showMessage('تعذر حذف الصورة حاليًا.');
        } finally {
            deleteButton.disabled = false;
        }
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        saveButton.disabled = true;
        saveButton.textContent = 'جارٍ الحفظ...';

        const payload = {
            username: document.getElementById('username').value.trim(),
            display_name: document.getElementById('displayName').value.trim(),
            bio: document.getElementById('bio').value
        };

        try {
            await request('/profile/me', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            showMessage('تم حفظ بيانات الملف الشخصي بنجاح.', 'success');
            setTimeout(() => location.href = 'profile.html', 900);
        } catch (error) {
            const messages = {
                INVALID_USERNAME: 'اسم المستخدم يجب أن يكون من 3 إلى 20 حرفًا إنجليزيًا أو رقمًا أو _.',
                INVALID_DISPLAY_NAME: 'اكتب اسمًا ظاهرًا صحيحًا.',
                INVALID_BIO: 'النبذة يجب ألا تتجاوز 250 حرفًا.',
                USERNAME_ALREADY_EXISTS: 'اسم المستخدم مستخدم بالفعل، اختر اسمًا آخر.'
            };
            showMessage(messages[error.message] || 'تعذر حفظ البيانات. حاول مرة أخرى.');
        } finally {
            saveButton.disabled = false;
            saveButton.textContent = 'حفظ التغييرات';
        }
    });

    loadProfile();
})();
