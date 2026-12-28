'use strict';

(() => {
    const API = 'http://127.0.0.1:3001/api';
    const list = document.getElementById('ordersList');

    if (!list) return;

    let lastUserId = null;
    let loading = false;

    const statuses = {
        pending: 'قيد الانتظار',
        awaiting_payment: 'بانتظار الدفع',
        paid: 'تم تأكيد الدفع',
        processing: 'جارٍ تنفيذ الطلب',
        completed: 'مكتمل',
        failed: 'فشل الطلب',
        cancelled: 'ملغي',
        refunded: 'تم رد المبلغ'
    };

    function element(tag, className, value) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (value !== undefined) node.textContent = value;
        return node;
    }

    async function request(path) {
        const response = await fetch(API + path, {
            method: 'GET',
            credentials: 'include',
            headers: { Accept: 'application/json' }
        });

        let data;
        try {
            data = await response.json();
        } catch {
            throw new Error('INVALID_SERVER_RESPONSE');
        }

        if (!response.ok) {
            const error = new Error(data.error || 'REQUEST_FAILED');
            error.status = response.status;
            throw error;
        }

        return data;
    }

    function renderOrders(orders) {
        list.replaceChildren();

        if (!orders.length) {
            list.appendChild(
                element('p', '', 'لا توجد طلبات حتى الآن.')
            );
            return;
        }

        orders.forEach(order => {
            const card = element('article', 'vexa-order-card');
            const title = element(
                'h3',
                '',
                order.order_number || `طلب #${order.id}`
            );

            const product = element(
                'p',
                '',
                'الباقة: ' + (
                    order.product_name ||
                    order.product_name_snapshot ||
                    'غير محدد'
                )
            );

            const amount = element(
                'p',
                '',
                `المبلغ: ${order.amount ?? 'غير محدد'} ${order.currency || 'EGP'}`
            );

            const status = element(
                'p',
                'vexa-order-status',
                'الحالة: ' + (statuses[order.status] || order.status || 'غير محدد')
            );

            const buttons = element('div', 'vexa-order-actions');

            const details = element('button', '', 'تفاصيل الطلب');
            details.type = 'button';
            details.dataset.orderDetails = String(order.id);

            const whatsapp = element('button', '', 'التواصل عبر واتساب');
            whatsapp.type = 'button';
            whatsapp.dataset.orderWhatsapp = String(order.id);

            buttons.append(details, whatsapp);
            card.append(title, product, amount, status, buttons);
            list.appendChild(card);
        });
    }

    async function loadOrders() {
        if (loading) return;
        loading = true;

        try {
            const auth = await request('/auth/me');
            const user = auth.user;

            if (!auth.success || !user) {
                lastUserId = null;
                list.textContent = 'سجّل الدخول لعرض طلباتك.';
                return;
            }

            const data = await request('/orders');
            const orders = Array.isArray(data.orders)
                ? data.orders
                : Array.isArray(data.data)
                    ? data.data
                    : [];

            lastUserId = user.id;
            renderOrders(orders);
        } catch (error) {
            if (error.status === 401) {
                lastUserId = null;
                list.textContent = 'سجّل الدخول لعرض طلباتك.';
            } else {
                list.textContent = 'تعذّر تحميل الطلبات. حاول تحديث الصفحة.';
                console.error('VEXA ORDERS:', error);
            }
        } finally {
            loading = false;
        }
    }

    list.addEventListener('click', async event => {
        const button = event.target.closest('[data-order-details]');
        if (!button) return;

        const id = button.dataset.orderDetails;
        if (!/^\d+$/.test(id)) return;

        button.disabled = true;

        try {
            const data = await request('/orders/' + id);
            const order = data.order;

            if (!order) throw new Error('ORDER_NOT_FOUND');

            const details = [
                `رقم الطلب: ${order.order_number || order.id}`,
                `الباقة: ${order.product_name || 'غير محدد'}`,
                `Player ID: ${order.player_id || 'غير محدد'}`,
                `Zone ID: ${order.zone_id || 'غير محدد'}`,
                `المبلغ: ${order.amount ?? 'غير محدد'} ${order.currency || 'EGP'}`,
                `الحالة: ${statuses[order.status] || order.status}`,
                `وسيلة الدفع: ${order.payment_method || 'غير محدد'}`
            ];

            window.alert(details.join('\n'));
        } catch (error) {
            window.alert('تعذّر تحميل تفاصيل الطلب.');
            console.error(error);
        } finally {
            button.disabled = false;
        }
    });

    loadOrders();
    setInterval(loadOrders, 15000);

    window.VEXAOrders = {
        refresh: loadOrders
    };
})();
