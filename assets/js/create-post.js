(() => {
    'use strict';

    const API = '/api';
    const COMMUNITY = `${API}/community`;

    const form = document.getElementById('createPostForm');
    const content = document.getElementById('postContent');
    const imageInput = document.getElementById('postImage');
    const preview = document.getElementById('imagePreview');
    const previewBox = document.getElementById('imagePreviewContainer');
    const removeButton = document.getElementById('removeImageButton');
    const message = document.getElementById('formMessage');
    const counter = document.getElementById('charCount');
    const submit = document.getElementById('publishButton');

    let previewURL = null;

    function showMessage(text, success = false) {
        message.textContent = text;
        message.style.color = success ? '#38BDF8' : '#FB7185';
    }

    async function request(url, options = {}) {
        const response = await fetch(url, {
            credentials: 'include',
            ...options
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            if (response.status === 401) {
                throw new Error('سجّل الدخول أولًا حتى تتمكن من النشر.');
            }
            const errors = {
                INVALID_POST_CONTENT: 'اكتب محتوى أو اختر صورة للمنشور.',
                IMAGE_TOO_LARGE: 'حجم الصورة أكبر من 2MB.',
                INVALID_IMAGE_CONTENT: 'محتوى الصورة غير صالح.',
                INVALID_IMAGE_TYPE: 'نوع الصورة غير مدعوم.'
            };
            throw new Error(errors[data.error] || data.error || 'تعذر تنفيذ الطلب.');
        }

        return data;
    }

    function clearPreview() {
        imageInput.value = '';
        previewBox.hidden = true;
        preview.removeAttribute('src');
        if (previewURL) URL.revokeObjectURL(previewURL);
        previewURL = null;
    }

    content.addEventListener('input', () => {
        counter.textContent = `${content.value.length} / 5000`;
    });

    imageInput.addEventListener('change', () => {
        if (previewURL) URL.revokeObjectURL(previewURL);
        previewURL = null;
        previewBox.hidden = true;
        preview.removeAttribute('src');

        const file = imageInput.files[0];
        if (!file) return;

        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            showMessage('اختر صورة JPEG أو PNG أو WebP.');
            imageInput.value = '';
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            showMessage('حجم الصورة أكبر من 2MB.');
            imageInput.value = '';
            return;
        }

        previewURL = URL.createObjectURL(file);
        preview.src = previewURL;
        previewBox.hidden = false;
        showMessage('');
    });

    removeButton.addEventListener('click', clearPreview);

    form.addEventListener('submit', async event => {
        event.preventDefault();

        const text = content.value.trim();
        const image = imageInput.files[0];

        if (!text && !image) {
            showMessage('اكتب محتوى أو اختر صورة للمنشور.');
            return;
        }

        const body = new FormData();
        body.append('content', text);
        if (image) body.append('image', image);

        submit.disabled = true;
        submit.textContent = 'جارٍ النشر...';

        try {
            const result = await request(COMMUNITY, {
                method: 'POST',
                body
            });

            if (!result.post?.id) {
                throw new Error('تم إرسال المنشور لكن لم يصل معرّف المنشور.');
            }

            window.location.href =
                `post.html?id=${encodeURIComponent(result.post.id)}`;
        } catch (error) {
            showMessage(error.message);
            submit.disabled = false;
            submit.textContent = 'نشر المنشور';
        }
    });
})();
