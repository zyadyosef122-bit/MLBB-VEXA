'use strict';

document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-order-whatsapp]');
    if (!button) return;

    const orderId = button.dataset.orderWhatsapp;

    if (!/^[1-9]\d*$/.test(orderId || '')) {
        alert('رقم الطلب غير صالح.');
        return;
    }

    if (button.dataset.loading === 'true') return;

    const oldText = button.textContent;
    button.dataset.loading = 'true';
    button.disabled = true;
    button.textContent = 'جاري تجهيز واتساب...';

    try {
        const response = await fetch(
            `http://127.0.0.1:3001/api/orders/${encodeURIComponent(orderId)}`,
            {
                credentials: 'include',
                headers: { Accept: 'application/json' }
            }
        );

        const result = await response.json();
        const url = result.order?.whatsapp_url;

        if (!response.ok || !result.success) {
            throw new Error(result.error || 'ORDER_FETCH_FAILED');
        }

        if (!url) {
            throw new Error('WHATSAPP_NOT_CONFIGURED');
        }

        if (!/^https:\/\/wa\.me\/\d+\?text=/.test(url)) {
            throw new Error('INVALID_WHATSAPP_URL');
        }

        window.location.assign(url);

    } catch (error) {
        console.error('VEXA WhatsApp:', error.message);

        alert(
            error.message === 'WHATSAPP_NOT_CONFIGURED'
                ? 'رقم واتساب المسؤول غير مضبوط.'
                : 'تعذر تجهيز رابط واتساب. تأكد من تسجيل الدخول وصحة الطلب.'
        );
    } finally {
        button.dataset.loading = 'false';
        button.disabled = false;
        button.textContent = oldText;
    }
});
