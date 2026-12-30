(() => {
    'use strict';

    // غيّر العنوان لاحقًا عند نشر الـ Backend على استضافة عامة.
    const API = '/api';
    const COMMUNITY = `${API}/community`;

    const postsContainer = document.getElementById('postsContainer');
    const postForm = document.getElementById('postForm');
    const postContent = document.getElementById('postContent');
    const postImage = document.getElementById('postImage');
    const imagePreview = document.getElementById('imagePreview');
    const imagePreviewContainer = document.getElementById('imagePreviewContainer');
    const removeImageButton = document.getElementById('removeImageButton');
    const publishButton = document.getElementById('publishButton');
    const formMessage = document.getElementById('formMessage');
    const charCount = document.getElementById('charCount');
    const refreshButton = document.getElementById('refreshButton');
    const loadMoreButton = document.getElementById('loadMoreButton');

    let oldestPostId = null;
    let loadingMore = false;

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;',
            '"': '&quot;', "'": '&#39;'
        })[char]);
    }

    async function request(url, options = {}) {
        const response = await fetch(url, {
            credentials: 'include',
            ...options,
            headers: {
                ...(
                    options.body && !(options.body instanceof FormData)
                        ? { 'Content-Type': 'application/json' }
                        : {}
                ),
                ...(options.headers || {})
            }
        });

        let data;
        try { data = await response.json(); }
        catch { throw new Error('استجابة غير مفهومة من الخادم.'); }

        if (!response.ok || data.success === false) {
            const errors = {
                AUTHENTICATION_REQUIRED: 'سجّل الدخول أولًا لتنفيذ هذا الإجراء.',
                INVALID_OR_EXPIRED_SESSION: 'انتهت الجلسة. سجّل الدخول مرة أخرى.',
                POST_NOT_FOUND: 'المنشور غير موجود أو لم يعد متاحًا.',
                INVALID_POST_CONTENT: 'اكتب محتوى صالحًا للمنشور.',
                MEDIATION_NOT_ENABLED: 'الإدارة لم تفعّل الوساطة لهذا المنشور.',
                CANNOT_REQUEST_MEDIATION_ON_OWN_POST: 'لا يمكنك طلب وسيط على منشورك.',
                ACTIVE_REQUEST_ALREADY_EXISTS: 'لديك طلب وساطة سابق نشط لهذا المنشور.',
                MEDIATION_REQUEST_FAILED: 'تعذر إرسال طلب الوساطة. حاول لاحقًا.'
            };
            throw new Error(errors[data.error] || data.error || 'حدث خطأ أثناء الاتصال بالخادم.');
        }
        return data;
    }

    function dateLabel(value) {
        if (!value) return '';
        const date = new Date(String(value).replace(' ', 'T') + 'Z');
        if (Number.isNaN(date.getTime())) return escapeHTML(value);
        return date.toLocaleString('ar-EG', {
            dateStyle: 'medium',
            timeStyle: 'short'
        });
    }

    function imageURL(path) {
        if (!path) return '';
        if (/^https?:\/\//i.test(path)) return path;
        return `${API.replace(/\/api$/, '')}/${String(path).replace(/^\/+/, '')}`;
    }

    function renderAuthor(userId, username, displayName, avatarPath, compact = false) {
        const safeUsername = String(username || '').trim();
        const name = String(displayName || safeUsername || `عضو المجتمع #${userId}`);
        const initial = escapeHTML(name.charAt(0) || 'ع');
        const profileURL = safeUsername
            ? `profile.html?u=${encodeURIComponent(safeUsername)}`
            : '';

        const avatar = avatarPath
            ? `<img class="avatar-photo" src="${escapeHTML(imageURL(avatarPath))}" alt="" loading="lazy">`
            : initial;

        const content = compact
            ? `<span class="comment-author-name">${escapeHTML(name)}</span>`
            : `<div class="avatar">${avatar}</div><span class="post-author">${escapeHTML(name)}</span>`;

        if (!profileURL) return content;

        return `<a class="${compact ? 'comment-author-link' : 'post-author-link'}" href="${escapeHTML(profileURL)}">${content}</a>`;
    }

    function renderPost(post) {
        const id = Number(post.id);
        const liked = Number(post.viewer_liked) === 1;
        const image = post.image_path
            ? `<img class="post-image" src="${escapeHTML(imageURL(post.image_path))}" alt="صورة المنشور" loading="lazy">`
            : '';

        return `
            <article class="post-card" data-post-id="${id}">
                <div class="post-meta">
                    ${renderAuthor(post.user_id, post.author_username, post.author_display_name, post.author_avatar_path)}
                    <div class="post-date">${dateLabel(post.created_at)}</div>
                </div>
                <div class="post-content">${escapeHTML(post.content)}</div>
                ${image}
                <div class="post-stats">
                    <span class="likes-count">${Number(post.likes_count) || 0} إعجاب</span>
                    · <span>${Number(post.comments_count) || 0} تعليق</span>
                </div>
                <div class="post-actions">
                    <button class="action-button ${liked ? 'liked' : ''}" data-action="like" type="button">
                        ${liked ? '♥ أعجبك' : '♡ إعجاب'}
                    </button>
                    <button class="action-button" data-action="comments" type="button">التعليقات</button>
                    ${Number(post.mediation_enabled) === 1
                        ? `<button class="action-button mediation-request-button" data-action="mediation" type="button">✦ طلب وسيط</button>`
                        : ''}
                </div>
                <section class="comments" hidden>
                    <div class="comment-heading">التعليقات والردود</div>
                    <div class="comments-list">جارٍ تحميل التعليقات...</div>
                    <form class="comment-form">
                        <input name="content" maxlength="2000" placeholder="اكتب تعليقًا..." required>
                        <button type="submit">إرسال</button>
                    </form>
                    <p class="comment-message form-message"></p>
                </section>
            </article>`;
    }

    async function loadPosts(append = false) {
        if (loadingMore) return;
        loadingMore = true;
        if (!append) {
            oldestPostId = null;
            postsContainer.innerHTML = '<div class="loading-state">جارٍ تحميل المنشورات...</div>';
        }

        try {
            let url = `${COMMUNITY}?limit=20`;
            if (append && oldestPostId) url += `&beforeId=${encodeURIComponent(oldestPostId)}`;

            const data = await request(url);
            const posts = Array.isArray(data.posts) ? data.posts : [];

            if (!append) postsContainer.innerHTML = '';

            if (!posts.length && !append) {
                postsContainer.innerHTML = '<div class="empty-state">لا توجد منشورات حتى الآن. كن أول من يشارك!</div>';
            } else {
                postsContainer.insertAdjacentHTML('beforeend', posts.map(renderPost).join(''));
                if (posts.length) oldestPostId = posts[posts.length - 1].id;
            }

            loadMoreButton.hidden = posts.length < 20;
        } catch (error) {
            if (!append) {
                postsContainer.innerHTML = `<div class="empty-state">${escapeHTML(error.message)}</div>`;
            } else {
                alert(error.message);
            }
        } finally {
            loadingMore = false;
        }
    }

    postContent?.addEventListener('input', () => {
        charCount.textContent = `${postContent.value.length} / 5000`;
    });

    let previewURL = null;

    postImage?.addEventListener('change', () => {
        const file = postImage.files[0];

        if (previewURL) URL.revokeObjectURL(previewURL);
        previewURL = null;

        if (!file) {
            imagePreviewContainer.hidden = true;
            imagePreview.removeAttribute('src');
            return;
        }

        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

        if (!allowedTypes.includes(file.type)) {
            postImage.value = '';
            imagePreviewContainer.hidden = true;
            formMessage.textContent = 'نوع الصورة غير مدعوم. اختر JPEG أو PNG أو WebP.';
            formMessage.style.color = '#FB7185';
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            postImage.value = '';
            imagePreviewContainer.hidden = true;
            formMessage.textContent = 'حجم الصورة أكبر من 2MB.';
            formMessage.style.color = '#FB7185';
            return;
        }

        previewURL = URL.createObjectURL(file);
        imagePreview.src = previewURL;
        imagePreviewContainer.hidden = false;
        formMessage.textContent = '';
    });

    removeImageButton?.addEventListener('click', () => {
        postImage.value = '';
        imagePreviewContainer.hidden = true;
        imagePreview.removeAttribute('src');

        if (previewURL) URL.revokeObjectURL(previewURL);
        previewURL = null;
    });

    postForm?.addEventListener('submit', async event => {
        event.preventDefault();
        const content = postContent.value.trim();
        formMessage.textContent = '';

        const selectedImage = postImage.files[0];

        if (!content && !selectedImage) {
            formMessage.textContent = 'اكتب محتوى أو اختر صورة للمنشور.';
            return;
        }

        publishButton.disabled = true;
        publishButton.textContent = 'جارٍ النشر...';

        try {
            const formData = new FormData();
            formData.append('content', content);

            if (selectedImage) {
                formData.append('image', selectedImage);
            }

            const result = await request(COMMUNITY, {
                method: 'POST',
                body: formData
            });

            if (result.post?.id) {
                window.location.href = `post.html?id=${encodeURIComponent(result.post.id)}`;
                return;
            }

            postContent.value = '';
            postImage.value = '';
            imagePreviewContainer.hidden = true;
            imagePreview.removeAttribute('src');

            if (previewURL) URL.revokeObjectURL(previewURL);
            previewURL = null;

            charCount.textContent = '0 / 5000';
            formMessage.style.color = '#38BDF8';
            formMessage.textContent = 'تم نشر المنشور بنجاح.';
            await loadPosts(false);
        } catch (error) {
            formMessage.style.color = '#FB7185';
            formMessage.textContent = error.message;
        } finally {
            publishButton.disabled = false;
            publishButton.textContent = 'نشر المنشور';
        }
    });

    postsContainer.addEventListener('click', async event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;

        const card = button.closest('[data-post-id]');
        const postId = card?.dataset.postId;
        if (!postId) return;

        if (button.dataset.action === 'like') {
            button.disabled = true;
            const wasLiked = button.classList.contains('liked');
            try {
                await request(`${COMMUNITY}/${postId}/likes`, {
                    method: wasLiked ? 'DELETE' : 'POST'
                });
                await loadPosts(false);
            } catch (error) {
                alert(error.message);
            } finally {
                button.disabled = false;
            }
        }

        if (button.dataset.action === 'mediation') {
            button.disabled = true;
            const originalText = button.textContent;
            button.textContent = 'جارٍ إرسال الطلب...';

            try {
                await request(`${API}/mediation/requests`, {
                    method: 'POST',
                    body: JSON.stringify({ post_id: Number(postId) })
                });

                button.textContent = '✓ تم إرسال الطلب';
                button.classList.add('liked');
                alert('تم إرسال طلب الوساطة بنجاح. انتظر موافقة البائع.');
            } catch (error) {
                button.disabled = false;
                button.textContent = originalText;
                alert(error.message);
            }
            return;
        }

        if (button.dataset.action === 'comments') {
            const section = card.querySelector('.comments');
            section.hidden = !section.hidden;
            if (!section.hidden) await loadComments(card, postId);
        }

        if (button.dataset.action === 'reply') {
            const form = card.querySelector('.comment-form');
            form.dataset.parentId = button.dataset.commentId;
            form.querySelector('input').placeholder = 'اكتب ردك...';
            form.querySelector('input').focus();
        }
    });

    async function loadComments(card, postId) {
        const list = card.querySelector('.comments-list');
        list.textContent = 'جارٍ تحميل التعليقات...';

        try {
            const data = await request(`${COMMUNITY}/${postId}/comments?limit=100`);
            const comments = Array.isArray(data.comments) ? data.comments : [];

            if (!comments.length) {
                list.innerHTML = '<div class="empty-state">لا توجد تعليقات بعد.</div>';
                return;
            }

            const roots = comments.filter(comment => !comment.parent_id);
            const replies = comments.filter(comment => comment.parent_id);

            list.innerHTML = roots.map(comment => {
                const childReplies = replies.filter(reply => Number(reply.parent_id) === Number(comment.id));
                return renderComment(comment, false) +
                    childReplies.map(reply => renderComment(reply, true)).join('');
            }).join('');
        } catch (error) {
            list.textContent = error.message;
        }
    }

    function renderComment(comment, isReply) {
        return `
            <div class="comment ${isReply ? 'reply' : ''}">
                <div class="comment-user">
                    ${renderAuthor(comment.user_id, comment.author_username, comment.author_display_name, comment.author_avatar_path, true)}
                </div>
                <div class="comment-text">${escapeHTML(comment.content)}</div>
                ${!isReply ? `<button type="button" class="reply-button" data-action="reply" data-comment-id="${Number(comment.id)}">الرد</button>` : ''}
            </div>`;
    }

    postsContainer.addEventListener('submit', async event => {
        const form = event.target.closest('.comment-form');
        if (!form) return;
        event.preventDefault();

        const card = form.closest('[data-post-id]');
        const input = form.querySelector('input');
        const message = card.querySelector('.comment-message');
        const content = input.value.trim();
        if (!content) return;

        const parentId = form.dataset.parentId ? Number(form.dataset.parentId) : null;
        const submit = form.querySelector('button');
        submit.disabled = true;
        message.textContent = '';

        try {
            await request(`${COMMUNITY}/${card.dataset.postId}/comments`, {
                method: 'POST',
                body: JSON.stringify({ content, parentId })
            });
            input.value = '';
            delete form.dataset.parentId;
            input.placeholder = 'اكتب تعليقًا...';
            await loadComments(card, card.dataset.postId);
        } catch (error) {
            message.textContent = error.message;
        } finally {
            submit.disabled = false;
        }
    });

    refreshButton.addEventListener('click', () => loadPosts(false));
    loadMoreButton.addEventListener('click', () => loadPosts(true));

    loadPosts();
})();
