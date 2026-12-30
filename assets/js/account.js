(() => {
    'use strict';

    const API = '/api';

    const statusBox = document.getElementById('accountStatus');
    const authForms = document.getElementById('authForms');
    const loggedInPanel = document.getElementById('loggedInPanel');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const userEmail = document.getElementById('userEmail');

    const messages = {
        INVALID_EMAIL: 'البريد الإلكتروني غير صحيح.',
        INVALID_PASSWORD: 'كلمة المرور يجب أن تكون 12 حرفًا على الأقل.',
        EMAIL_ALREADY_EXISTS: 'هذا البريد الإلكتروني مسجل بالفعل.',
        INVALID_CREDENTIALS: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
        TOO_MANY_ATTEMPTS: 'محاولات كثيرة. انتظر قليلًا ثم حاول مجددًا.',
        AUTHENTICATION_REQUIRED: 'سجّل الدخول أولًا.',
        INVALID_OR_EXPIRED_SESSION: 'انتهت الجلسة. سجّل الدخول مرة أخرى.',
        REGISTRATION_FAILED: 'تعذر إنشاء الحساب حاليًا.',
        LOGIN_FAILED: 'تعذر تسجيل الدخول حاليًا.'
    };

    function showMessage(message, type = 'error') {
        statusBox.textContent = message;
        statusBox.className = `account-status ${type}`;
        statusBox.hidden = false;
    }

    function clearMessage() {
        statusBox.hidden = true;
        statusBox.textContent = '';
    }

    async function apiRequest(path, options = {}) {
        const response = await fetch(`${API}${path}`, {
            credentials: 'include',
            ...options,
            headers: {
                ...(options.body ? { 'Content-Type': 'application/json' } : {}),
                ...(options.headers || {})
            }
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok || data.success === false) {
            throw new Error(data.error || 'حدث خطأ في الاتصال بالخادم.');
        }

        return data;
    }

    function showLoggedIn(user) {
        authForms.hidden = true;
        loggedInPanel.hidden = false;
        userEmail.textContent = user.email || '';
        clearMessage();
    }

    function showLoggedOut() {
        authForms.hidden = false;
        loggedInPanel.hidden = true;
    }

    document.querySelectorAll('[data-tab]').forEach(button => {
        button.addEventListener('click', () => {
            document.querySelectorAll('[data-tab]').forEach(tab => {
                tab.classList.toggle('active', tab === button);
            });

            const register = button.dataset.tab === 'register';
            loginForm.hidden = register;
            registerForm.hidden = !register;
            clearMessage();
        });
    });

    loginForm.addEventListener('submit', async event => {
        event.preventDefault();

        const button = loginForm.querySelector('button[type="submit"]');
        button.disabled = true;
        button.textContent = 'جارٍ تسجيل الدخول...';
        clearMessage();

        try {
            const email = document.getElementById('loginEmail').value.trim();
            const password = document.getElementById('loginPassword').value;

            const result = await apiRequest('/auth/login', {
                method: 'POST',
                body: JSON.stringify({ email, password })
            });

            showLoggedIn(result.user);
            showMessage('تم تسجيل الدخول بنجاح. يمكنك الآن النشر في المجتمع.', 'success');
        } catch (error) {
            showMessage(messages[error.message] || error.message);
        } finally {
            button.disabled = false;
            button.textContent = 'دخول إلى الحساب';
        }
    });

    registerForm.addEventListener('submit', async event => {
        event.preventDefault();

        const button = registerForm.querySelector('button[type="submit"]');
        button.disabled = true;
        button.textContent = 'جارٍ إنشاء الحساب...';
        clearMessage();

        try {
            const email = document.getElementById('registerEmail').value.trim();
            const password = document.getElementById('registerPassword').value;

            await apiRequest('/auth/register', {
                method: 'POST',
                body: JSON.stringify({ email, password })
            });

            registerForm.reset();
            document.querySelector('[data-tab="login"]').click();
            document.getElementById('loginEmail').value = email;

            showMessage('تم إنشاء الحساب. سجّل الدخول الآن باستخدام بياناتك.', 'success');
        } catch (error) {
            showMessage(messages[error.message] || error.message);
        } finally {
            button.disabled = false;
            button.textContent = 'إنشاء الحساب';
        }
    });

    document.getElementById('logoutButton').addEventListener('click', async () => {
        try {
            await apiRequest('/auth/logout', { method: 'POST' });
            showLoggedOut();
            showMessage('تم تسجيل الخروج.');
        } catch (error) {
            showMessage(messages[error.message] || error.message);
        }
    });

    async function checkSession() {
        try {
            const result = await apiRequest('/auth/me');
            showLoggedIn(result.user);
        } catch {
            showLoggedOut();
        }
    }

    checkSession();
})();
