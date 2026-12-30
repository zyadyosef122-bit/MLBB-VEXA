(() => {
    'use strict';

    const API = '/api';
    const COMMUNITY = `${API}/community`;
    const FILES = API.replace(/\/api\/?$/, '') + '/';

    const params = new URLSearchParams(window.location.search);
    const postId = params.get('id');

    const postContainer = document.getElementById('postContainer');
    const commentsList = document.getElementById('commentsList');
    const commentsCount = document.getElementById('commentsCount');
    const commentForm = document.getElementById('commentForm');
    const commentInput = document.getElementById('commentInput');
    const commentMessage = document.getElementById('commentMessage');
    const commentSubmit = document.getElementById('commentSubmit');

    let currentPost = null;
    let parentCommentId = null;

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

    function authorLink(userId, username, displayName, avatarPath) {
        const safeName = escapeHTML(displayName || username || 'عضو');
        const safeUser = /^[a-zA-Z0-9_]{3,20}$/.test(username || '');
        const href = safeUser
            ? `profile.html?u=${encodeURIComponent(username)}`
            : '#';

        const avatar = avatarPath
            ? `<img src="${escapeHTML(imageURL(avatarPath))}" alt="" loading="lazy">`
            : `<span>${safeName.charAt(0)}</span>`;

        return `
            <a class="post-author-link" href="${href}">
                <span class="avatar">${avatar}</span>
                <span class="author-identity">
                    <strong>${safeName}</strong>
                    <small>@${escapeHTML(username || userId || '')}</small>
                </span>
            </a>`;
    }

    async function request(url, options = {}) {
        const response = await fetch(url, {
            credentials: 'include',
            ...options
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            if (response.status === 401) {
                throw new Error('سجّل الدخول أولًا للتفاعل مع المنشور.');
            }
            throw new Error(data.error || 'تعذر تحميل البيانات.');
        }

        return data;
    }

    function renderPost(post) {
        const image = post.image_path
            ? `<img class="post-image" src="${escapeHTML(imageURL(post.image_path))}" alt="صورة المنشور">`
            : '';
        const liked = Number(post.viewer_liked) === 1;

        return `
            <article class="post-card" data-post-id="${Number(post.id)}">
                <div class="post-meta">
                    ${authorLink(post.user_id, post.author_username,
                        post.author_display_name, post.author_avatar_path)}
                    <div class="post-date">${escapeHTML(post.created_at || '')}</div>
                </div>
                <div class="post-content">${escapeHTML(post.content)}</div>
                ${image}
                <div class="post-stats">
                    <span id="likesCount">${Number(post.likes_count) || 0} إعجاب</span>
                    · <span>${Number(post.comments_count) || 0} تعليق</span>
                </div>
                <div class="post-actions">
                    <button class="action-button ${liked ? 'liked' : ''}"
                        id="likeButton" type="button">
                        ${liked ? '♥ أعجبك' : '♡ إعجاب'}
                    </button>
                </div>
            </article>`;
    }

    function renderComment(comment, isReply = false) {
        return `
            <div class="comment ${isReply ? 'reply' : ''}">
                <div class="comment-user">
                    ${authorLink(comment.user_id, comment.author_username,
                        comment.author_display_name, comment.author_avatar_path)}
                </div>
                <div class="comment-text">${escapeHTML(comment.content)}</div>
                ${!isReply ? `
                    <button type="button" class="reply-button"
                        data-reply-id="${Number(comment.id)}"
                        data-reply-name="${escapeHTML(comment.author_display_name || comment.author_username || '')}">
                        الرد
                    </button>` : ''}
            </div>`;
    }

    async function loadComments() {
        commentsList.textContent = 'جارٍ تحميل التعليقات...';

        try {
            const data = await request(
                `${COMMUNITY}/${encodeURIComponent(postId)}/comments?limit=100`
            );
            const comments = Array.isArray(data.comments) ? data.comments : [];

            commentsCount.textContent = `${comments.length} تعليق`;

            if (!comments.length) {
                commentsList.innerHTML =
                    '<div class="empty-state">لا توجد تعليقات بعد. كن أول من يعلّق!</div>';
                return;
            }

            const roots = comments.filter(item => !item.parent_id);
            const replies = comments.filter(item => item.parent_id);

            commentsList.innerHTML = roots.map(item => {
                const children = replies.filter(
                    reply => Number(reply.parent_id) === Number(item.id)
                );
                return renderComment(item) +
                    children.map(reply => renderComment(reply, true)).join('');
            }).join('');
        } catch (error) {
            commentsList.textContent = error.message;
        }
    }

    async function loadPost() {
        if (!postId || !/^[1-9]\d*$/.test(postId)) {
            postContainer.innerHTML =
                '<div class="empty-state">رابط المنشور غير صحيح.</div>';
            return;
        }

        try {
            const data = await request(`${COMMUNITY}/${encodeURIComponent(postId)}`);
            currentPost = data.post;

            if (!currentPost) throw new Error('المنشور غير موجود.');

            postContainer.innerHTML = renderPost(currentPost);
            await loadComments();
        } catch (error) {
            postContainer.innerHTML =
                `<div class="empty-state">${escapeHTML(error.message)}</div>`;
        }
    }


    // Full-size image viewer
    postContainer.addEventListener('click', event => {
        const image = event.target.closest('.post-image');
        if (!image) return;

        const overlay = document.createElement('div');
        overlay.className = 'abyss-image-viewer';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-label', 'عرض الصورة');

        const fullImage = document.createElement('img');
        fullImage.src = image.src;
        fullImage.alt = image.alt || 'صورة المنشور';

        const close = document.createElement('button');
        close.type = 'button';
        close.textContent = 'إغلاق';

        const remove = () => {
            overlay.remove();
            document.removeEventListener('keydown', onKey);
        };

        const onKey = e => {
            if (e.key === 'Escape') remove();
        };

        close.addEventListener('click', remove);
        overlay.addEventListener('click', e => {
            if (e.target === overlay) remove();
        });

        overlay.append(fullImage, close);
        document.body.append(overlay);
        document.addEventListener('keydown', onKey);
    });

    postContainer.addEventListener('click', async event => {
        const button = event.target.closest('#likeButton');
        if (!button || !currentPost) return;

        const wasLiked = button.classList.contains('liked');
        button.disabled = true;

        try {
            await request(`${COMMUNITY}/${postId}/likes`, {
                method: wasLiked ? 'DELETE' : 'POST'
            });
            await loadPost();
        } catch (error) {
            alert(error.message);
        } finally {
            button.disabled = false;
        }
    });

    commentsList.addEventListener('click', event => {
        const button = event.target.closest('[data-reply-id]');
        if (!button) return;

        parentCommentId = Number(button.dataset.replyId);
        commentInput.placeholder = `الرد على ${button.dataset.replyName || 'التعليق'}...`;
        commentInput.focus();
    });

    commentForm.addEventListener('submit', async event => {
        event.preventDefault();

        const content = commentInput.value.trim();
        if (!content) return;

        commentSubmit.disabled = true;
        commentMessage.textContent = '';

        const body = { content };
        if (parentCommentId) body.parentId = parentCommentId;

        try {
            await request(`${COMMUNITY}/${postId}/comments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

            commentInput.value = '';
            parentCommentId = null;
            commentInput.placeholder = 'اكتب تعليقك...';
            commentMessage.style.color = '#38BDF8';
            commentMessage.textContent = 'تم إرسال التعليق.';
            await loadPost();
        } catch (error) {
            commentMessage.style.color = '#FB7185';
            commentMessage.textContent = error.message;
        } finally {
            commentSubmit.disabled = false;
        }
    });

    loadPost();
})();
