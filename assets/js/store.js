const API_BASE = 'http://127.0.0.1:3001/api';

const productsGrid = document.getElementById('productsGrid');
const ordersList = document.getElementById('ordersList');
const loginButton = document.getElementById('loginButton');
const adminPanel = document.getElementById('adminPanel');

const authModal = document.getElementById('authModal');
const authClose = document.getElementById('authClose');
const authForm = document.getElementById('authForm');
const authEmail = document.getElementById('authEmail');
const authPassword = document.getElementById('authPassword');
const authTitle = document.getElementById('authTitle');
const authDescription = document.getElementById('authDescription');
const authSubmit = document.getElementById('authSubmit');
const authSwitch = document.getElementById('authSwitch');
const authSwitchText = document.getElementById('authSwitchText');
const authMessage = document.getElementById('authMessage');

let authMode = 'login';
let currentUser = null;

function formatPrice(minor, currency = 'EGP') {
    return new Intl.NumberFormat('ar-EG', {
        style: 'currency',
        currency
    }).format(Number(minor) / 100);
}

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[char]);
}

async function apiRequest(path, options = {}) {
    return fetch(`${API_BASE}${path}`, {
        ...options,
        credentials: 'include',
        headers: {
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            ...options.headers
        }
    });
}

async function loadProducts() {
    productsGrid.innerHTML =
        '<div class="loading">جارٍ تحميل الباقات...</div>';

    try {
        const response = await apiRequest('/products');

        if (!response.ok) throw new Error('PRODUCTS_REQUEST_FAILED');

        const data = await response.json();

        if (!data.success || !Array.isArray(data.products)) {
            throw new Error('INVALID_PRODUCTS_RESPONSE');
        }

        if (!data.products.length) {
            productsGrid.innerHTML = `
                <div class="empty-state">
                    <h3>لا توجد باقات متاحة حاليًا</h3>
                    <p>سيتم إضافة الباقات عند تجهيز المتجر.</p>
                </div>
            `;
            return;
        }

        productsGrid.innerHTML = data.products.map(product => `
            <article class="product-card">
                <div class="product-icon">💎</div>
                <h3>${escapeHTML(product.name)}</h3>
                <p>${escapeHTML(product.description || 'باقة شحن Mobile Legends')}</p>
                <div class="product-price">
                    ${formatPrice(product.price_minor, product.currency)}
                </div>
                <button class="buy-button"
                    data-product-id="${Number(product.id)}"
                    type="button">
                    شراء الباقة
                </button>
            </article>
        `).join('');

    } catch (error) {
        console.error(error);
        productsGrid.innerHTML = `
            <div class="empty-state">
                تعذر تحميل الباقات. تأكد من تشغيل خادم المتجر.
            </div>
        `;
    }
}


async function loadAdminProducts() {
    const adminProductsList = document.getElementById('adminProductsList');

    if (!adminProductsList || !currentUser || currentUser.role !== 'admin') {
        return;
    }

    adminProductsList.textContent = 'جارٍ تحميل المنتجات...';

    try {
        const response = await apiRequest('/products/admin/all');

        if (!response.ok) {
            throw new Error(
                response.status === 403 ? 'ADMIN_ACCESS_REQUIRED' :
                response.status === 401 ? 'AUTHENTICATION_REQUIRED' :
                'ADMIN_PRODUCTS_REQUEST_FAILED'
            );
        }

        const data = await response.json();

        if (!data.success || !Array.isArray(data.products)) {
            throw new Error('INVALID_ADMIN_PRODUCTS_RESPONSE');
        }

        if (!data.products.length) {
            adminProductsList.innerHTML =
                '<p class="empty-state">لا توجد منتجات. يمكنك إضافة أول باقة.</p>';
            return;
        }

        adminProductsList.innerHTML = data.products.map(product => `
            <article class="admin-product">
                <div>
                    <strong>${escapeHTML(product.name)}</strong>
                    <p>SKU: ${escapeHTML(product.sku)}</p>
                    <p>${formatPrice(product.price_minor, product.currency)}</p>
                    <small>${product.active ? 'نشطة' : 'معطلة'}</small>
                    <span hidden data-product-description>${escapeHTML(product.description || '')}</span>
                    <span hidden data-product-price>${Number(product.price_minor) / 100}</span>
                </div>
                <div class="admin-product-actions">
                    ${product.active ? `
                        <button type="button" data-admin-edit="${Number(product.id)}">
                            تعديل
                        </button>
                        <button type="button" data-admin-deactivate="${Number(product.id)}">
                            تعطيل
                        </button>
                    ` : ''}
                </div>
            </article>
        `).join('');

    } catch (error) {
        console.error(error);
        adminProductsList.textContent =
            error.message === 'ADMIN_ACCESS_REQUIRED'
                ? 'ليس لديك صلاحية المسؤول.'
                : error.message === 'AUTHENTICATION_REQUIRED'
                    ? 'انتهت الجلسة. سجّل الدخول مجددًا.'
                    : 'تعذر تحميل منتجات الإدارة.';
    }
}


const productForm = document.getElementById('productForm');
const productSku = document.getElementById('productSku');
const productName = document.getElementById('productName');
const productDescription = document.getElementById('productDescription');
const productPrice = document.getElementById('productPrice');
const productSubmit = document.getElementById('productSubmit');
const adminMessage = document.getElementById('adminMessage');

productForm.addEventListener('submit', async event => {
    event.preventDefault();

    if (!currentUser || currentUser.role !== 'admin') {
        adminMessage.textContent = 'هذه العملية متاحة للمسؤول فقط.';
        return;
    }

    const price = Number(productPrice.value);
    const priceMinor = Math.round(price * 100);

    if (!Number.isFinite(price) || price < 0 ||
        !Number.isSafeInteger(priceMinor)) {
        adminMessage.textContent = 'أدخل سعرًا صحيحًا.';
        return;
    }

    const product = {
        sku: productSku.value.trim().toUpperCase(),
        name: productName.value.trim(),
        description: productDescription.value.trim(),
        price_minor: priceMinor
    };

    adminMessage.textContent = '';
    productSubmit.disabled = true;
    productSubmit.textContent = 'جارٍ إضافة الباقة...';

    try {
        const response = await apiRequest('/products', {
            method: 'POST',
            body: JSON.stringify(product)
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            const messages = {
                INVALID_PRODUCT: 'بيانات الباقة غير صالحة.',
                SKU_ALREADY_EXISTS: 'رمز الباقة مستخدم بالفعل.',
                ADMIN_ACCESS_REQUIRED: 'ليس لديك صلاحية المسؤول.',
                AUTHENTICATION_REQUIRED: 'انتهت الجلسة. سجّل الدخول مجددًا.'
            };

            adminMessage.textContent =
                messages[data.error] || 'تعذرت إضافة الباقة.';
            return;
        }

        productForm.reset();
        adminMessage.textContent = 'تمت إضافة الباقة بنجاح.';
        await Promise.all([loadProducts(), loadAdminProducts()]);

    } catch (error) {
        console.error(error);
        adminMessage.textContent = 'تعذر الاتصال بالخادم.';
    } finally {
        productSubmit.disabled = false;
        productSubmit.textContent = 'إضافة الباقة';
    }
});


document.getElementById('adminProductsList').addEventListener('click', async event => {
    const editButton = event.target.closest('[data-admin-edit]');
    const deactivateButton = event.target.closest('[data-admin-deactivate]');

    if (!editButton && !deactivateButton) return;

    if (!currentUser || currentUser.role !== 'admin') {
        adminMessage.textContent = 'هذه العملية متاحة للمسؤول فقط.';
        return;
    }

    const button = editButton || deactivateButton;
    const id = Number(button.dataset.adminEdit || button.dataset.adminDeactivate);

    if (!Number.isSafeInteger(id) || id < 1) return;

    if (deactivateButton) {
        if (!confirm('هل تريد تعطيل هذه الباقة؟ ستظل بياناتها محفوظة في الطلبات السابقة.')) return;

        button.disabled = true;

        try {
            const response = await apiRequest(`/products/${id}`, {
                method: 'DELETE'
            });
            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.error || 'DEACTIVATION_FAILED');
            }

            adminMessage.textContent = 'تم تعطيل الباقة بنجاح.';
            await Promise.all([loadProducts(), loadAdminProducts()]);
        } catch (error) {
            console.error(error);
            adminMessage.textContent = 'تعذر تعطيل الباقة.';
            await loadAdminProducts();
        }

        return;
    }

    const card = editButton.closest('.admin-product');
    const details = card?.querySelector('div');

    if (!details) return;

    const currentSku = details.querySelector('p')?.textContent.replace(/^SKU:\s*/, '') || '';
    const currentName = details.querySelector('strong')?.textContent || '';
    const currentDescription = details.querySelector('[data-product-description]')?.textContent || '';
    const currentPrice = details.querySelector('[data-product-price]')?.textContent || '0';

    const sku = prompt('رمز الباقة (SKU):', currentSku);
    if (sku === null) return;

    const name = prompt('اسم الباقة:', currentName);
    if (name === null) return;

    const description = prompt('وصف الباقة:', currentDescription);
    if (description === null) return;

    const priceText = prompt('السعر بالجنيه المصري:', currentPrice);
    if (priceText === null) return;

    const price = Number(priceText);
    const priceMinor = Math.round(price * 100);

    if (!Number.isFinite(price) || price < 0 ||
        !Number.isSafeInteger(priceMinor)) {
        adminMessage.textContent = 'السعر غير صالح.';
        return;
    }

    button.disabled = true;

    try {
        const response = await apiRequest(`/products/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({
                sku: sku.trim().toUpperCase(),
                name: name.trim(),
                description: description.trim(),
                price_minor: priceMinor
            })
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            const messages = {
                INVALID_SKU: 'رمز SKU غير صالح.',
                INVALID_NAME: 'اسم الباقة غير صالح.',
                INVALID_DESCRIPTION: 'الوصف أطول من المسموح.',
                INVALID_PRICE: 'السعر غير صالح.'
            };
            adminMessage.textContent =
                messages[data.error] || 'تعذر تحديث الباقة.';
            return;
        }

        adminMessage.textContent = 'تم تحديث الباقة بنجاح.';
        await Promise.all([loadProducts(), loadAdminProducts()]);
    } catch (error) {
        console.error(error);
        adminMessage.textContent = 'تعذر الاتصال بالخادم.';
    } finally {
        button.disabled = false;
    }
});

function openAuth() {
    authMessage.textContent = '';
    authModal.hidden = false;
    authEmail.focus();
}

function closeAuth() {
    authModal.hidden = true;
    authMessage.textContent = '';
}

function setAuthMode(mode) {
    authMode = mode;
    authMessage.textContent = '';
    authForm.reset();

    if (mode === 'register') {
        authTitle.textContent = 'إنشاء حساب جديد';
        authDescription.textContent = 'أنشئ حسابك للبدء في استخدام المتجر.';
        authSubmit.textContent = 'إنشاء الحساب';
        authSwitchText.textContent = 'لديك حساب بالفعل؟';
        authSwitch.textContent = 'تسجيل الدخول';
        authPassword.autocomplete = 'new-password';
    } else {
        authTitle.textContent = 'تسجيل الدخول';
        authDescription.textContent = 'سجّل الدخول للوصول إلى حسابك وطلباتك.';
        authSubmit.textContent = 'تسجيل الدخول';
        authSwitchText.textContent = 'ليس لديك حساب؟';
        authSwitch.textContent = 'إنشاء حساب';
        authPassword.autocomplete = 'current-password';
    }
}

function showUser(user) {
    currentUser = user;
    loginButton.textContent = 'تسجيل الخروج';

    const isAdmin = user.role === 'admin';
    adminPanel.hidden = !isAdmin;

    const roleName = isAdmin ? 'مسؤول' : 'عميل';

    ordersList.textContent =
        `مسجل الدخول: ${user.email} — الصلاحية: ${roleName}`;

    if (isAdmin) {
        loadAdminProducts();
    }
}

async function checkLogin() {
    try {
        const response = await apiRequest('/auth/me');

        if (!response.ok) {
            currentUser = null;
            adminPanel.hidden = true;
            loginButton.textContent = 'تسجيل الدخول';
            ordersList.textContent = 'سجّل الدخول لعرض طلباتك.';
            return false;
        }

        const data = await response.json();

        if (!data.success || !data.user) {
            throw new Error('INVALID_AUTH_RESPONSE');
        }

        showUser(data.user);
        return true;

    } catch (error) {
        console.error(error);
        currentUser = null;
        adminPanel.hidden = true;
        loginButton.textContent = 'تسجيل الدخول';
        ordersList.textContent = 'تعذر الاتصال بخادم الحسابات.';
        return false;
    }
}

function authErrorMessage(code) {
    const messages = {
        INVALID_EMAIL: 'البريد الإلكتروني غير صالح.',
        INVALID_PASSWORD: 'كلمة المرور يجب أن تكون بين 12 و128 حرفًا.',
        EMAIL_ALREADY_EXISTS: 'هذا البريد مسجل بالفعل. سجّل الدخول.',
        INVALID_CREDENTIALS: 'البريد أو كلمة المرور غير صحيحة.',
        TOO_MANY_ATTEMPTS: 'محاولات كثيرة. حاول لاحقًا.',
        REGISTRATION_FAILED: 'تعذر إنشاء الحساب.',
        LOGIN_FAILED: 'تعذر تسجيل الدخول.',
        ACCOUNT_NOT_FOUND: 'الحساب غير موجود.'
    };

    return messages[code] || 'حدث خطأ. حاول مرة أخرى.';
}

authForm.addEventListener('submit', async event => {
    event.preventDefault();

    const email = authEmail.value.trim().toLowerCase();
    const password = authPassword.value;

    authMessage.textContent = '';
    authSubmit.disabled = true;
    authSubmit.textContent = 'جارٍ التنفيذ...';

    try {
        if (authMode === 'register') {
            const registerResponse = await apiRequest('/auth/register', {
                method: 'POST',
                body: JSON.stringify({ email, password })
            });

            const registerData = await registerResponse.json();

            if (!registerResponse.ok || !registerData.success) {
                authMessage.textContent =
                    authErrorMessage(registerData.error);
                return;
            }
        }

        const loginResponse = await apiRequest('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        });

        const loginData = await loginResponse.json();

        if (!loginResponse.ok || !loginData.success) {
            authMessage.textContent =
                authErrorMessage(loginData.error);
            return;
        }

        const verified = await checkLogin();

        if (!verified) {
            authMessage.textContent =
                'تم تسجيل الدخول لكن تعذر التحقق من الجلسة.';
            return;
        }

        closeAuth();
        authPassword.value = '';

    } catch (error) {
        console.error(error);
        authMessage.textContent = 'تعذر الاتصال بالخادم.';
    } finally {
        authSubmit.disabled = false;
        authSubmit.textContent =
            authMode === 'register' ? 'إنشاء الحساب' : 'تسجيل الدخول';
    }
});

authSwitch.addEventListener('click', () => {
    setAuthMode(authMode === 'login' ? 'register' : 'login');
});

authClose.addEventListener('click', closeAuth);

authModal.addEventListener('click', event => {
    if (event.target === authModal) closeAuth();
});

loginButton.addEventListener('click', async () => {
    if (!currentUser) {
        openAuth();
        return;
    }

    try {
        const response = await apiRequest('/auth/logout', {
            method: 'POST'
        });

        if (!response.ok) {
            alert('تعذر تسجيل الخروج.');
            return;
        }

        currentUser = null;
        adminPanel.hidden = true;
        loginButton.textContent = 'تسجيل الدخول';
        ordersList.textContent = 'تم تسجيل الخروج.';

    } catch {
        alert('تعذر الاتصال بالخادم.');
    }
});

productsGrid.addEventListener('click', event => {
    const button = event.target.closest('[data-product-id]');
    if (!button) return;

    const productId = Number(button.dataset.productId);

    if (!Number.isSafeInteger(productId) || productId < 1) return;

    alert('نموذج الطلب سيتم تجهيزه في المرحلة التالية.');
});

loadProducts();
checkLogin();
